// www/src/settle_kits.js — Motifs de construction que le pays décide (pur : settle_grid, settle_land, settle_feat). Après les
// bourgs, leurs routes et ce que leur nom promet (settle_feat.js), chaque bourg regarde autour de lui dans CETTE partie :
//   le pays offre   forêt à sa porte -> coupe de bois ; prés -> pâture ; coteau tiède -> verger ; pas d'eau à portée -> mare creusée
//   bûcheron        à la coupe, côté forêt : cabane en lisière, scierie de long ou meule de charbonnier
//   élevage         à la pâture : bergerie au fond de l'enclos, étable et basse-cour sur le flanc, abreuvoir creusé si l'eau est loin
//   cimetière       au sec sur une hauteur : oratoire et enclos de bois (hameau), chapelle et vieux mur (village), grand
//                   cimetière à arche et ifs hors les murs (ville, cité) ; arbres morts en pays de tourbe
//   château         la cité : enceinte, porte, donjon et logis sur la butte qui la domine ; le fort : donjon dans ses murs
// Sortie : t.works [{ k, x, y, rot, sx, kit }] bâtiments de travail (emprise 3x3 : town_solid.js, gfx_town.js), t.kits { motif:
// variante }, t.env [motifs ajoutés par le pays], t.spots.grave / castle (repères pour les voisins), t.flats [x, y, rayon, emprise]
// replats des motifs qui veulent un sol de niveau (biome.js, relief.js). Aucun rôle de bourg n'est retiré.
import { TC, hf, put, at, disk, freeRect, fillRect } from './settle_grid.js';
import { around, probe } from './settle_land.js';
import { LAND } from './land.js';
import { layoutFeats } from './settle_feat.js';
import { fenceRun } from './fence_line.js';
import { pathFrom } from './settle_path.js';

const TAU = Math.PI * 2, O = {}, H = layoutFeats.h;
const face = (dx, dy) => Math.atan2(dx, dy); // rot d'un bâtiment ou d'un décor dont la façade regarde vers (dx, dy)
const P = (t, k, x, y, rot = 0, sx = 1) => { if (at(x, y) <= TC.YARD && H.dry(x, y)) t.props.push({ k, x, y, rot, sx }); }; // jamais dans une rue, une maison ou l'eau
function work(t, k, x, y, rot, kit) { // bâtiment de travail : 3x3 cases pleines sur un sol libre et sec, dégagé autour ; le modèle les remplit (room_fit.modelFor.block)
  x = Math.round(x); y = Math.round(y);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (at(x + dx, y + dy) > TC.TOWN || !H.dry(x + dx, y + dy)) return null;
  if (kit !== 'castle' && put.brook && put.brook(x, y, 2)) return null; // ni dans un ruisseau ni les pieds dans un lac (terrain 2) ; le motif a son repli
  fillRect(x, y, 2, TC.TOWN); fillRect(x, y, 1, TC.LOT);
  if (kit !== 'castle') pathFrom.ask(t, x + Math.sin(rot) * 2, y + Math.cos(rot) * 2, { k: kit }); // un sentier jusqu'à sa porte (settle_path.js)
  const w = { k, x, y, rot, kit }; t.works.push(w); return w;
}

function env(t, k, wall) { // ce que le pays offre en plus de ce que le nom du bourg promet (une chose, deux pour une ville)
  const o = around(t.x, t.y, t.r + 3, t.r + 14, O, 2, 16), c = probe(t.x, t.y), sp = t.spots, n = o.n, c2 = [];
  if (!sp.lumber && o.forest / n > 0.3) c2.push(['lumber', o.forest / n * 2]);
  if (!sp.pasture && o.meadow / n > 0.4) c2.push(['pasture', o.meadow / n]);
  if (!sp.orchard && c.t > 0.55 && o.rock / n < 0.2 && o.bog / n < 0.3) c2.push(['orchard', c.t]);
  if (!sp.pond && !sp.harbor && !sp.stilts && o.wet / n < 0.04) c2.push(['pond', 0.45]);
  c2.forEach((q, i) => { q[1] += hf(t.id, 0x61, i) * 0.6; }); c2.sort((a, b) => b[1] - a[1]);
  t.env = [];
  for (const [f] of c2.slice(0, k.plan ? 2 : 1)) {
    const a0 = (t.gates[0] ? t.gates[0].a : 0) + Math.PI * (0.4 + t.env.length * 0.9) + hf(t.id, 0x62, t.env.length) * Math.PI;
    if (layoutFeats.add(t, f, a0, wall)) t.env.push(f);
  }
}

function logger(t, s) { // bûcheron : ce qui se bâtit à la coupe, du côté de la forêt (s.dx, s.dy s'éloigne du bourg)
  const v = Math.floor(hf(t.id, 0x41, 1) * 3), bx = s.x + s.dx * 5.6, by = s.y + s.dy * 5.6, nx = -s.dy, ny = s.dx;
  if (v === 0 && work(t, 'bldg_cabin', bx, by, face(-s.dx, -s.dy), 'logger')) {
    P(t, 'woodpile', bx + nx * 2.7, by + ny * 2.7, s.a); P(t, 'stump_01', bx - nx * 2.5 - s.dx * 1.2, by - ny * 2.5 - s.dy * 1.2); return 'cabane';
  }
  if (v === 1) { // scierie de long : deux grumes sur chevalets, planches en caisse
    for (const sd of [-0.8, 0.8]) P(t, 'log_fallen_01', bx + nx * sd * 1.2 - s.dx, by + ny * sd * 1.2 - s.dy, s.a + Math.PI / 2);
    P(t, 'prop_crate_02', bx + nx * 2.6 - s.dx, by + ny * 2.6 - s.dy, s.a); P(t, 'woodpile', bx - nx * 2.8 - s.dx, by - ny * 2.8 - s.dy, s.a); return 'scierie';
  }
  disk(bx, by, 1.5, TC.YARD); P(t, 'campfire_01', bx, by); P(t, 'rubble_pile', bx + nx * 1.9, by + ny * 1.9, s.a, 0.7); P(t, 'woodpile', bx - nx * 2, by - ny * 2, s.a + 1); // meule de charbonnier
  return 'charbon';
}

function herd(t, s) { // élevage : l'enclos (7 x 6, barrière côté bourg) reçoit ses bâtiments selon la graine et l'eau du pays
  const v = Math.floor(hf(t.id, 0x42, 1) * 3), nx = -s.dy, ny = s.dx, sd = hf(t.id, 0x42, 2) < 0.5 ? 1 : -1;
  if (v === 0 && work(t, 'bldg_stable', s.x + s.dx * 5.8, s.y + s.dy * 5.8, face(-s.dx, -s.dy), 'herd')) {
    P(t, 'haystack', s.x + s.dx * 5.6 + nx * sd * 3, s.y + s.dy * 5.6 + ny * sd * 3, s.a); return 'bergerie';
  }
  if (v === 1 && work(t, 'bldg_barn', s.x + nx * sd * 6.4, s.y + ny * sd * 6.4, face(-nx * sd, -ny * sd), 'herd')) { // étable sur le flanc, basse-cour devant elle
    const cx = s.x + nx * sd * 6.4 - s.dx * 3.4, cy = s.y + ny * sd * 6.4 - s.dy * 3.4;
    const Q = (v, u) => [cx + s.dx * v + nx * u, cy + s.dy * v + ny * u]; fenceRun(t, [Q(1, -1.5), Q(-1.4, -1.5), Q(-1.4, 1.5), Q(1, 1.5)]); // basse-cour ouverte sur l'étable
    P(t, 'prop_crate', cx, cy, s.a + 0.5); return 'étable';
  }
  const o = around(s.x, s.y, 5, 12, O, 2, 12), wx = Math.round(s.x - nx * sd * 6.5), wy = Math.round(s.y - ny * sd * 6.5);
  if (o.wet / o.n < 0.05 && freeRect(wx, wy, 2) && H.dry(wx, wy)) { disk(wx, wy, 2.6, TC.TOWN); H.water({ x: wx, y: wy }, 1.4, t.id + 5); t.flats.push([wx, wy, 4, 2]); return 'abreuvoir'; } // l'eau est loin : on la creuse
  P(t, 'haystack', s.x - nx * sd * 5.2, s.y - ny * sd * 5.2, s.a + 0.6); P(t, 'prop_barrel', s.x - s.dx * 4.4 + nx * sd * 2.2, s.y - s.dy * 4.4 + ny * sd * 2.2); return 'enclos';
}

function grave(t, k, wall, a0) { // cimetière au sec sur une hauteur, tourné vers le bourg : sa taille et sa clôture disent qui y repose
  const big = !!k.plan, vil = t.kind === 'village', R = big ? 4 : 3, s = H.spot(t, R, a0, t.r + (wall ? 9 : 5), 'high'); if (!s) return null;
  const b = probe(s.x, s.y).b, sad = b === LAND.MARSH || b === LAND.BOG || b === LAND.HEATH, nx = -s.dy, ny = s.dx, home = face(-s.dx, -s.dy);
  disk(s.x, s.y, R + 1.6, TC.TOWN); H.link(t, s, R + 0.5, wall, 'grave');
  H.fence(t, s, R * 2, R * 2, 1, big || vil ? 'stone' : 'wood'); // vieux muret de pierre ou enclos de bois, entrée côté bourg
  for (let v = -R + 1.2, j = 0; v <= R - 2.2; v += 1.7, j++) for (let u = -R + 1; u <= R - 1; u += 1.5) { // rangs de tombes, allée au milieu
    if (Math.abs(u) < 0.8 || hf(t.id * 7 + j, Math.round(u * 10), 0x43) < 0.18) continue;
    P(t, 'tombstone_01', s.x + s.dx * v + nx * u, s.y + s.dy * v + ny * u, home + (hf(j, Math.round(u * 10), t.id) - 0.5) * 0.5);
  }
  const ex = s.x + s.dx * (R - 0.9), ey = s.y + s.dy * (R - 0.9); // le fond de l'enclos : chapelle, oratoire ou monument
  if (vil && work(t, 'bldg_chapel', s.x + s.dx * (R + 3), s.y + s.dy * (R + 3), home, 'grave')) s.chapel = 1; else P(t, 'shrine_z1', ex, ey, home, big ? 1.5 : 1.15);
  if (big) { P(t, 'archway_stone', s.x - s.dx * (R + 0.4), s.y - s.dy * (R + 0.4), home); if (hf(t.id, 0x44) < 0.5) P(t, 'statue_broken', s.x + nx * (R - 1.4), s.y + ny * (R - 1.4), home); }
  for (const u of [-1, 1]) { const x = s.x + s.dx * (R - 0.6) + nx * u * (R - 0.8), y = s.y + s.dy * (R - 0.6) + ny * u * (R - 0.8); if (sad) P(t, u > 0 ? 'tree_dead_02' : 'dead_tree_swamp', x, y, u); else if (big || vil) H.tree(x, y); } // ifs du fond, ou arbres morts
  t.flats.push([s.x, s.y, R + 3, R + 1]); s.R = R; return s;
}

function castle(t, a0) { // château de la cité : sur la butte qui domine, enceinte ronde, porte vers la ville, donjon et logis
  const R = 5, s = H.spot(t, R + 1, a0, t.r + 12, 'high', 0.02); if (!s) return null;
  const n = Math.round(TAU * R / 2), g = s.a + Math.PI, off = (a) => Math.abs(((a - g) % TAU + TAU * 1.5) % TAU - Math.PI); // g : cap de la porte, vers la ville
  disk(s.x, s.y, R + 2.4, TC.TOWN);
  for (let i = 0; i < n * 3; i++) { const a = (i / (n * 3)) * TAU; if (off(a) > 1.5 / R) put(s.x + Math.cos(a) * R, s.y + Math.sin(a) * R, TC.WALL); }
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + TAU / n / 2, x = s.x + Math.cos(a) * R, y = s.y + Math.sin(a) * R;
    if (off(a) > 2.1 / R) t.props.push({ k: i % 4 === 1 ? 'watchtower_z2' : 'castle_wall_z5', x, y, rot: -a - Math.PI / 2, sx: i % 4 === 1 ? 1 : 2.05 });
  }
  const gx = s.x + Math.cos(g) * R, gy = s.y + Math.sin(g) * R;
  t.props.push({ k: 'castle_gate_z5', x: gx, y: gy, rot: -g - Math.PI / 2, sx: 1.15 });
  for (let u = 0; u <= R + 2.4; u += 0.5) put(s.x + Math.cos(g) * u, s.y + Math.sin(g) * u, TC.STREET); // de la cour à la porte, puis le sentier de la ville
  H.link(t, { ...s, x: gx + Math.cos(g) * 2.4 - s.dx * 0.5, y: gy + Math.sin(g) * 2.4 - s.dy * 0.5 }, 0, true, 'castle');
  disk(s.x, s.y, 1, TC.PLAZA);
  const q = Math.round(Math.atan2(s.dy, s.dx) / (Math.PI / 4)), dg = q & 1, ux = Math.round(Math.cos(q * Math.PI / 4)), uy = Math.round(Math.sin(q * Math.PI / 4)), d = dg ? 2 : 3; // cour sur la grille : 8 caps, les bâtiments tiennent dans l'enceinte quel que soit le cap de la butte
  work(t, 'bldg_castle', s.x + ux * d, s.y + uy * d, face(-ux, dg ? 0 : -uy), 'castle'); // donjon au fond de la cour
  work(t, 'bldg_manor', s.x - uy * d, s.y + ux * d, face(uy, dg ? 0 : -ux), 'castle'); // logis
  const l = Math.hypot(ux, uy); s.dx = ux / l; s.dy = uy / l;
  for (const u of [-1, 1]) t.props.push({ k: 'banner_z5', x: gx + Math.cos(g) * 1.3 - Math.sin(g) * u * 1.7, y: gy + Math.sin(g) * 1.3 + Math.cos(g) * u * 1.7, rot: face(Math.cos(g), Math.sin(g)), sx: 1 });
  t.props.push({ k: 'brazier_ruin', x: s.x + s.dy * 2, y: s.y - s.dx * 2, rot: 0, sx: 1 }, { k: 'prop_well', x: s.x + s.dy * 3.2 + s.dx * 1.6, y: s.y - s.dx * 3.2 + s.dy * 1.6, rot: 0, sx: 1 });
  t.flats.push([s.x, s.y, R + 3, R + 1]); s.R = R; s.gate = [Math.round(gx), Math.round(gy)]; s.keep = [s.x + ux * d, s.y + uy * d]; return s;
}

function keep(t) { // donjon du fort : la plus haute place libre dans ses murs
  let best = null, bh = -1;
  for (let y = Math.ceil(t.y - t.r + 2); y <= t.y + t.r - 2; y++) for (let x = Math.ceil(t.x - t.r + 2); x <= t.x + t.r - 2; x++) {
    if (Math.hypot(x - t.x, y - t.y) > t.r - 2.6 || !freeRect(x, y, 1)) continue;
    const e = probe(x, y).e + hf(x, y, 0x45) * 0.002; if (e > bh) { bh = e; best = [x, y]; }
  }
  return best && work(t, 'bldg_castle', best[0], best[1], face(t.x - best[0], t.y - best[1]), 'castle') ? { x: best[0], y: best[1], keep: best } : null;
}

export function layoutKits(towns, KIND) {
  for (const t of towns) {
    t.works = []; t.kits = {}; t.env = [];
    if (t.kind === 'cross') continue;
    const k = KIND[t.key], wall = !!k.wall, a0 = (t.gates[0] ? t.gates[0].a : 0) + Math.PI * (0.8 + hf(t.id, 0x46) * 0.9), sp = t.spots;
    env(t, k, wall);
    if (sp.lumber) t.kits.logger = logger(t, sp.lumber);
    if (sp.pasture) t.kits.herd = herd(t, sp.pasture);
    const holy = t.locs.includes('cemetery') ? 0 : k.plan || hf(t.id, 0x47) < 0.72;
    if (holy) { const s = grave(t, k, wall, a0); if (s) { sp.grave = s; t.kits.grave = k.plan ? 'cimetière' : s.chapel ? 'chapelle' : 'oratoire'; } }
    if (t.kind === 'city') { const s = castle(t, a0 + Math.PI * 0.7); if (s) { sp.castle = s; t.kits.castle = 'château'; } }
    else if (wall && !k.plan) { const s = keep(t); if (s) { sp.castle = s; t.kits.castle = 'donjon'; } }
  }
}
