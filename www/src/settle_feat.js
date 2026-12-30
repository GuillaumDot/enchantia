// www/src/settle_feat.js — Ce qui donne son identité à chaque bourg (pur, ZÉRO import hors settle_grid) : mare ou bief du moulin,
// bassin du port (quai, barques, filets qui sèchent), verger en rangs, pâture close, chantier de coupe, carreau de mine,
// tour de guet à l'entrée, étang des pilotis. Chaque élément cherche une place libre au bord du bourg (ni champ, ni route),
// s'y relie par un sentier et laisse un repère t.spots[clé] = [x, y] (postes de travail pour la vie des PNJ et du bétail).
// townWet(x, y) : 1 = eau, 2 = arbre de verger (lu par grid.genCell) — indépendant de la graine, comme les bourgs.
import { TC, hf, put, at, disk, track, planted } from './settle_grid.js';
import { bestSpot, bank } from './settle_land.js';
import { fenceRun } from './fence_line.js'; import { settleStyle } from './settle_style.js';
import { pathFrom } from './settle_path.js';

const WET = new Map(), K = (x, y) => (x + 4096) * 8192 + (y + 4096);
export function townWet(x, y) { const v = WET.get(K(x, y)) | 0; return v === 3 || !v ? (planted(x, y) ? 2 : 0) : v; } // 2 : verger ou arbre de place (settle_grid.plant)

const P = (t, k, x, y, rot = 0, sx = 1) => t.props.push({ k, x, y, rot, sx });
function free(x, y, R) { // disque entièrement libre : ni parcelle, ni champ, ni route ou accotement, ni eau déjà posée, ni lit du fleuve
  const far = bank.clear(x, y, R, 1);
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    if (dx * dx + dy * dy > R * R) continue; const c = at(x + dx, y + dy);
    if ((c !== 0 && c !== TC.TOWN) || WET.has(K(x + dx, y + dy)) || planted(x + dx, y + dy) || (!far && bank(x + dx, y + dy) < 1)) return false;
  }
  return true;
}
function spot(t, R, a0, d0, kind, tie = 0.03, near = Infinity) { // meilleure place libre autour du bourg pour ce motif : le pays décide (settle_land.fit), a0 départage
  const c = [], hill = kind === 'high' && put.brook; let ok = !hill; // un château ne se bâtit ni sur un ruisseau ni sur un lac : au sec, un peu plus loin s'il le faut (terrain 2)
  for (let deep = 7.5; deep <= 30 && (!ok || deep === 7.5); deep *= 2) for (let i = 0; i < 32; i++) {
    const a = a0 + (i & 1 ? -1 : 1) * ((i + 1) >> 1) * 0.2;
    for (let d = deep > 7.5 ? d0 + deep / 2 + 2.5 : d0; d <= d0 + deep; d += 2.5) { const x = Math.round(t.x + Math.cos(a) * d), y = Math.round(t.y + Math.sin(a) * d); if (bank(x, y) < near && free(x, y, R + 1)) { const wet = hill && hill(x, y, R + 1); c.push({ x, y, a, pen: i * tie + (d - d0) * 0.12 + (wet ? 8 : 0) }); if (!wet) ok = true; } }
  }
  const b = bestSpot(kind, c, R, t.id); if (!b) return null;
  for (let dy = -R - 1; dy <= R + 1; dy++) for (let dx = -R - 1; dx <= R + 1; dx++) WET.set(K(b.x + dx, b.y + dy), 3); // 3 = emprise réservée
  return { x: b.x, y: b.y, a: b.a, dx: Math.cos(b.a), dy: Math.sin(b.a) };
}
function link(t, s, R, wall, k = '') { // sentier de l'élément à la rue, la porte ou la route la plus proche (settle_path.js) ; l'ancien tracé direct réserve la place pendant la pose
  let g = [t.x + s.dx * (t.r - 1), t.y + s.dy * (t.r - 1)];
  if (wall) { let bd = 1e9; for (const q of t.gates) { const d = Math.hypot(q.x - s.x, q.y - s.y); if (d < bd) { bd = d; g = [q.x, q.y]; } } }
  const x = s.x - s.dx * (R + 0.5), y = s.y - s.dy * (R + 0.5); const n = k === 'grave' ? R - 1.5 : R + 0.5; // le cimetière : passé la porte, pour qu'elle reste ouverte
  pathFrom.ask(t, s.x - s.dx * n, s.y - s.dy * n, { k }, () => track(g[0], g[1], x, y, t.id * 13 + R));
}
function water(s, R, seed) { const n = Math.ceil(R) + 1; for (let dy = -n; dy <= n; dy++) for (let dx = -n; dx <= n; dx++) if (Math.hypot(dx, dy) <= R * (0.82 + hf(Math.round(Math.atan2(dy, dx) * 3), seed, 7) * 0.26)) WET.set(K(s.x + dx, s.y + dy), 1); }
function bankward(t) { let a = 0, b = 1e9; for (let i = 0; i < 24; i++) { const q = i * 0.2618, d = bank(t.x + Math.cos(q) * (t.r + 9), t.y + Math.sin(q) * (t.r + 9)); if (d < b) { b = d; a = q; } } return a; } // un port du fleuve creuse son bassin de ce côté
function channel(s) { // le bassin s'ouvre sur le Fleuve commun, s'il est à côté : un chenal de trois cases ; rend sa première case dans le lit, ou null
  let x = s.x, y = s.y, f = bank(x, y); if (!(f < 16)) return null; const C = [];
  for (let i = 0; i < 24 && f > -0.5; i++) { let b = f, bx = x, by = y; for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const q = bank(x + k, y + j); if (q < b - 0.01) { b = q; bx = x + k; by = y + j; } } if (bx === x && by === y) return null; x = bx; y = by; f = b; C.push(x, y); if (at(x, y) > TC.TOWN) return null; }
  if (f >= 0) return null; for (let i = 0; i < C.length; i += 2) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const X = C[i] + k, Y = C[i + 1] + j; if (at(X, Y) <= TC.TOWN && bank(X, Y) > 0) { WET.set(K(X, Y), 1); put(X, Y, TC.TOWN); } }
  return [x, y];
}
const fence = (t, s, w, d, gate, k = 'wood') => fenceRun.rect(t, s, w / 2 + 0.4, d / 2 + 0.4, gate, k); // enclos rectangulaire (w x d cases, axe = direction du bourg), entrée côté bourg ; k : bois ou vieux mur (fence_line.js)

const BUILD = {
  pond(t, a0, wall) { // mare du village (bief si le moulin est là) : banc, tronc, linge au bord
    const mill = t.lots.find((l) => l.loc === 'mill'), s = spot(t, 3, mill ? Math.atan2(mill.y - t.y, mill.x - t.x) : a0, t.r + (wall ? 9 : 4), 'water', mill ? 0.12 : 0.03); if (!s) return null;
    disk(s.x, s.y, 4.5, TC.TOWN); water(s, 3, t.id); link(t, s, 3.5, wall, 'pond');
    P(t, 'int_bench', s.x - s.dx * 4.2, s.y - s.dy * 4.2, Math.atan2(s.dx, s.dy)); P(t, 'log_fallen_01', s.x - s.dy * 4, s.y + s.dx * 4, s.a);
    return s;
  },
  harbor(t, a0, wall) { // bassin : quai côté bourg, barque au mouillage, filets et tonneaux de salaison
    const tav = t.lots.find((l) => l.loc === 'tavern_port'), s = (bank(t.x, t.y) < t.r + 30 && spot(t, 5, bankward(t), t.r + 6, 'shore', 0.2, 16)) || spot(t, 5, tav ? Math.atan2(tav.y - t.y, tav.x - t.x) : a0, t.r + 6, 'shore', tav ? 0.06 : 0.03); if (!s) return null;
    disk(s.x, s.y, 7, TC.TOWN); water(s, 5, t.id); const m = channel(s); if (m) s.mouth = m; link(t, s, 5.5, wall, 'harbor');
    const qx = s.x - s.dx * 5.6, qy = s.y - s.dy * 5.6; disk(qx - s.dx * 1.2 - s.dy * 1.4, qy - s.dy * 1.2 + s.dx * 1.4, 0.8, TC.TOWN); disk(qx, qy, 1.6, TC.PLAZA); // quai en terre battue, remblayé jusque sous la lanterne
    P(t, 'boat_row', s.x + s.dy * 2, s.y - s.dx * 2, s.a + 0.6); P(t, 'boat_row', s.x - s.dx * 1.5 - s.dy * 2.6, s.y - s.dy * 1.5 + s.dx * 2.6, s.a - 1.1);
    for (const sd of [-1, 1]) P(t, 'laundry_line', qx - s.dy * sd * 3.4, qy + s.dx * sd * 3.4, s.a); // filets qui sèchent
    P(t, 'prop_barrel_02', qx - s.dy * 1.6, qy + s.dx * 1.6); P(t, 'prop_crate', qx + s.dy * 1.6 - s.dx * 0.6, qy - s.dx * 1.6 - s.dy * 0.6, 0.5); P(t, 'prop_lantern', qx - s.dx * 1.2 - s.dy * 1.4, qy - s.dy * 1.2 + s.dx * 1.4);
    s.quay = [Math.round(qx), Math.round(qy)]; return s;
  },
  dock(t) { // ponton + barque sur l'eau du bourg (port ou étang des pilotis), là où gfx_build n'en pose pas déjà
    const s = t.spots.harbor || t.spots.stilts; if (!s) return null;
    const R = s.R || 5; P(t, 'bldg_dock', s.x - s.dx * (R - 0.4), s.y - s.dy * (R - 0.4), Math.atan2(s.dx, s.dy)); P(t, 'boat_barque', s.x + s.dy * 1.2, s.y - s.dx * 1.2, s.a + 0.3);
    return null;
  },
  stilts(t, a0, wall) { // étang noir bordé de cabanes sur pilotis, pontons, barques : le village vit de la tourbière
    const s = spot(t, 4, a0, t.r + 5, 'water'); if (!s) return null;
    disk(s.x, s.y, 7.5, TC.TOWN); water(s, 4, t.id); link(t, s, 4.5, wall, 'stilts'); s.R = 4;
    for (let i = 0; i < 4; i++) { const a = s.a + Math.PI + (i - 1.5) * 0.75, x = s.x + Math.cos(a) * 6.2, y = s.y + Math.sin(a) * 6.2; if (at(x, y) <= TC.TOWN) P(t, 'stilt_hut', x, y, Math.atan2(-Math.cos(a), -Math.sin(a)), 0.82); }
    P(t, 'boat_row', s.x - s.dy * 2.2, s.y + s.dx * 2.2, s.a + 1); P(t, 'dead_tree_swamp', s.x + s.dx * 5.4, s.y + s.dy * 5.4, s.a); P(t, 'prop_lantern', s.x - s.dx * 5 + s.dy * 1.5, s.y - s.dy * 5 - s.dx * 1.5);
    return s;
  },
  orchard(t, a0, wall) { // verger : arbres en rangs réguliers dans leur enclos (le rang de devant laisse l'entrée libre : deux troncs en biais la fermaient), charrette de récolte devant l'entrée
    const s = spot(t, 4, a0, t.r + (wall ? 9 : 5), 'orchard'); if (!s) return null;
    disk(s.x, s.y, 5, TC.TOWN); link(t, s, 4, wall, 'orchard');
    for (let v = -2; v <= 2; v += 2) for (let u = -3; u <= 3; u += 2) if (v > -2 || Math.abs(u) > 2) WET.set(K(Math.round(s.x + s.dx * v - s.dy * u), Math.round(s.y + s.dy * v + s.dx * u)), 2);
    fence(t, s, 8, 6, 1); P(t, 'prop_cart', s.x - s.dx * 4.6 + s.dy * 2.2, s.y - s.dy * 4.6 - s.dx * 2.2, s.a + 0.4); P(t, 'prop_crate', s.x - s.dx * 4.4 - s.dy * 2.2, s.y - s.dy * 4.4 + s.dx * 2.2); // charrette et caisse devant l'entrée
    return s;
  },
  pasture(t, a0, wall) { // pâture close : meule, abreuvoir, barrière côté bourg
    const s = spot(t, 4, a0, t.r + (wall ? 9 : 5), 'pasture'); if (!s) return null;
    disk(s.x, s.y, 5, TC.TOWN); link(t, s, 3.6, wall, 'pasture'); fence(t, s, 7, 6, 1);
    P(t, 'haystack', s.x + s.dx * 1.6 + s.dy * 1.8, s.y + s.dy * 1.6 - s.dx * 1.8, s.a); P(t, 'prop_barrel_02', s.x - s.dx * 1.4 - s.dy * 2, s.y - s.dy * 1.4 + s.dx * 2);
    return s;
  },
  lumber(t, a0, wall) { // chantier de coupe : piles de bois, grumes, souches, charrette
    const s = spot(t, 3, a0, t.r + 4, 'wood'); if (!s) return null;
    disk(s.x, s.y, 3.4, TC.YARD); link(t, s, 3, wall, 'lumber');
    for (let i = 0; i < 3; i++) { const a = s.a + 1 + i * 1.5; P(t, 'woodpile', s.x + Math.cos(a) * 2.2, s.y + Math.sin(a) * 2.2, -a); }
    for (let i = 0; i < 5; i++) { const a = s.a + 0.3 + i * 1.26; P(t, i % 2 ? 'log_fallen_01' : 'stump_01', s.x + Math.cos(a) * 4.6, s.y + Math.sin(a) * 4.6, a * 3); }
    P(t, 'prop_cart_02', s.x - s.dx * 1.6 + s.dy * 0.8, s.y - s.dy * 1.6 - s.dx * 0.8, s.a);
    return s;
  },
  mine(t, a0, wall) { // carreau de mine : entrée de galerie face au bourg, filons, wagonnet, déblais, lanternes
    const s = spot(t, 4, a0, t.r + (wall ? 9 : 5), 'rock'); if (!s) return null;
    disk(s.x, s.y, 4.6, TC.YARD); link(t, s, 4, wall, 'mine'); s.cave = [Math.round(s.x + s.dx * 2.6), Math.round(s.y + s.dy * 2.6)]; // la bouche de la galerie (mine.js : piqueurs)
    P(t, 'cave_entrance', s.x + s.dx * 2.6, s.y + s.dy * 2.6, Math.atan2(-s.dx, -s.dy));
    ['ore_iron', 'ore_coal', 'ore_copper', 'ore_iron'].forEach((k, i) => { const a = s.a + (i < 2 ? 1 : -1) * (1.5 + (i & 1) * 0.6); P(t, k, s.x + Math.cos(a) * 3.6, s.y + Math.sin(a) * 3.6, a); });
    P(t, 'prop_cart_02', s.x - s.dx * 1.2, s.y - s.dy * 1.2, s.a + Math.PI / 2); P(t, 'rubble_pile', s.x - s.dx * 2.6 + s.dy * 2.6, s.y - s.dy * 2.6 - s.dx * 2.6, 1, 0.8);
    for (const sd of [-1, 1]) P(t, 'prop_lantern', s.x + s.dx * 0.6 - s.dy * sd * 2.4, s.y + s.dy * 0.6 + s.dx * sd * 2.4); P(t, 'prop_crate_02', s.x - s.dx * 2.8 - s.dy * 2, s.y - s.dy * 2.8 + s.dx * 2);
    if (t.frame) settleStyle.frame(t, P, s); return s;
  },
  watch(t) { // tour de guet et bannière à l'entrée principale
    const g = t.gates[0]; if (!g) return null;
    let x = 0, y = 0, ok = false; // premier emplacement libre le long de la route, d'un côté ou de l'autre
    for (let i = 0; i < 8 && !ok; i++) { const u = 1 + (i >> 1) * 1.5, sd = i & 1 ? -1 : 1; x = g.x + Math.cos(g.a) * u - Math.sin(g.a) * 4.6 * sd; y = g.y + Math.sin(g.a) * u + Math.cos(g.a) * 4.6 * sd; ok = free(Math.round(x), Math.round(y), 1); }
    if (!ok) return null;
    disk(x, y, 1.6, TC.TOWN); P(t, 'watchtower_z2', x, y, Math.atan2(Math.sin(g.a), -Math.cos(g.a))); P(t, 'banner_z5', x - Math.sin(g.a) * 1.8, y + Math.cos(g.a) * 1.8, Math.atan2(Math.cos(g.a), Math.sin(g.a)));
    return { x: Math.round(x), y: Math.round(y) };
  }
};

export function pondAt(x, y, R, seed) { water({ x, y }, R, seed); } // étang d'un lieu de regroupement (settle_camps.js)

// Outils des motifs voisins (settle_kits.js) : place libre choisie par le pays, sentier, clôture, eau, arbre, case sans eau ni arbre.
layoutFeats.h = { spot, link, fence, water, tree: (x, y) => WET.set(K(Math.round(x), Math.round(y)), 2), dry: (x, y) => { const v = WET.get(K(Math.round(x), Math.round(y))) | 0; return v !== 1 && v !== 2 && bank(x, y) > 1; } };
const LEVEL = { pond: 3, harbor: 5, stilts: 4 }; // une eau tient sur un sol de niveau : replat propre au motif (t.flats : biome.js, relief.js)
const keep = (t, f, s) => { if (!s) return null; t.spots[f] = s; if (LEVEL[f]) t.flats.push([s.x, s.y, LEVEL[f] + 3, LEVEL[f] + 1, ...(s.mouth ? [s.mouth] : [])]); return s; }; // mouth : un bassin ouvert sur le fleuve en prend le niveau (relief.js)
layoutFeats.add = (t, f, a0, wall) => { const s = keep(t, f, BUILD[f](t, a0, wall)); if (s) t.feat = [...(t.feat || []), f]; return s; }; // motif ajouté par le pays : compté comme les autres (économie, métiers)

export function layoutFeats(towns, KIND) {
  for (const t of towns) {
    t.spots = {};
    (t.feat || []).forEach((f, i) => {
      const a0 = (t.gates[0] ? t.gates[0].a : 0) + Math.PI * (0.55 + i * 0.62) + hf(t.id, i, 41) * 0.5; // à l'écart de la route principale
      keep(t, f, BUILD[f](t, a0, !!KIND[t.key].wall));
    });
  }
}
