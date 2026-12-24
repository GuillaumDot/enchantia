// www/src/settle_master.js — Ce que le nom d'un pays promet, et les cols de la frontière (pur). Posé en tout dernier (settlement.js), dans
// OUTER : ni bourg, ni lieu habité, mais dessiné, clos, éclairé et porté sur la carte comme eux.
//   OUTER.passes  [{ x, y, a, b (zones), dx, dy (sens de la route), royal, road }] : là où une chaussée change de zone, hors des bourgs. Une crête
//                 suit la frontière de part et d'autre, la route la passe par un col (landform.js).
//   Porte Runique (kind 'runes') : sur la Route Royale, à l'entrée de la Z4, sinon de la Z5.
//   Monument (kind 'ruin') : un par variante de Z4 et de Z5 qui en promet un ; il porte le pôle Loot de sa zone (zone_poles.js), son histoire
//                 et sa cachette (ruin_past.js). Citadelle Engloutie : une forteresse à demi noyée ; Catacombes Royales : l'allée des rois et la
//                 crypte où l'on descend (t.crypt, mine_sites.js) ; Caldeira : un vrai cratère (landform.js) ; Pics Glaciaires : le sanctuaire.
//   OUTER.quays   [{ T (bourg), i (point du tracé du Fleuve), d, x, y }] : l'embarcadère (kind 'quay') des zones dont aucun bourg ne touche le Fleuve, et de
//                 la capitale si elle en est loin ; un sentier le relie à la route, le charroi fait le reste (river_barge.js).
// Les Mines Effondrées ont leurs vieilles mines, les Terres Foudroyées leurs bois brûlés : rien à y ajouter.
import { TC, hf, put, at, disk, pave, plant } from './settle_grid.js';
import { fitFences } from './fence_line.js';
import { probe, bank, wetAt } from './settle_land.js';
import { pondAt, townWet } from './settle_feat.js';
import { trail } from './settle_trail.js';
import { OUTER } from './settle_strait.js';
import { variantOf } from './zone_canon.js';
import { fleuveOf } from './fleuve.js';
import { layQuarries } from './settle_quarry.js';

export const MASTER = Object.freeze({ apart: 30, town: 2, shift: 14, slide: 26, mart: 125, far: 160, berth: 70, walk: 90, step: 11, half: 470 }); // cases : écart entre deux cols, marge d'un bourg, glissement du col puis de la porte le long de la route, distance au marché de sa zone (deux pôles ne se touchent pas), à la route ; un bourg à berth cases du Fleuve y a son quai ; un embarcadère à plus de walk cases de toute route n'a pas de sentier ; maille et étendue de la recherche
const TAU = Math.PI * 2, rot = (x, y) => Math.atan2(x, y);
const lay = (key, name, kind, x, y, r, zone) => { const t = { id: 900 + OUTER.places.length, key, name, kind, x, y, r, zone, amb: 0, outer: 1, lots: [], walls: [], props: [], works: [], anchors: [], flats: [] }; OUTER.places.push(t); return t; };
const P = (t, k, x, y, a = 0, sx = 1) => { if (bank(x, y) > 0) t.props.push({ k, x, y, rot: a, sx }); };

function room(c, i) { // la place libre des deux côtés de la route, à la case i ; la part du côté le plus serré
  const x = c[i * 2], y = c[i * 2 + 1], ax = c[i * 2 + 12] - c[i * 2 - 12], ay = c[i * 2 + 13] - c[i * 2 - 11], l = Math.hypot(ax, ay) || 1, dx = ax / l, dy = ay / l, F = [0, 0];
  for (const e of [0, 1]) for (let v = 4; v <= 14; v += 2) for (const u of [-5, 0, 5]) { const X = x + dx * u - dy * v * (e * 2 - 1), Y = y + dy * u + dx * v * (e * 2 - 1); if (at(X, Y) <= TC.CLEAR && !wetAt(X, Y) && bank(X, Y) > 3) F[e] += 1 / 18; }
  return { dx, dy, free: Math.min(F[0], F[1]) + (F[0] + F[1]) * 0.25, i };
}
function passes(towns, roads) { // là où chaque chaussée change de zone
  const out = []; roads.forEach((r, k) => { const c = r.cells, n = c.length >> 1; let z = probe.zone(c[0], c[1]);
    for (let i = 1; i < n; i++) {
      const x = c[i * 2], y = c[i * 2 + 1], q = probe.zone(x, y); if (q === z) continue; const a = z; z = q;
      if (Math.abs(a - q) !== 1 || towns.some((t) => t.r && Math.hypot(t.x - x, t.y - y) < t.r + MASTER.town)) continue;
      let e = null, es = -1e9; for (let s = -MASTER.shift; s <= MASTER.shift; s += 2) if (i + s > 6 && i + s < n - 7) { const g = room(c, i + s), v = g.free - Math.abs(s) * 0.012; if (v > es) { es = v; e = g; e.i = i + s; } } if (!e) continue; // le col : là où il y a la place de deux épaules
      const p = { x: c[e.i * 2], y: c[e.i * 2 + 1], a: Math.min(a, q), b: Math.max(a, q), dx: e.dx, dy: e.dy, royal: r.royal ? 1 : 0, road: k, i: e.i }, j = out.findIndex((o) => o.a === p.a && Math.hypot(o.x - p.x, o.y - p.y) < MASTER.apart);
      if (j < 0) out.push(p); else if (p.royal && !out[j].royal) out[j] = p; // deux routes côte à côte : le même col
    } });
  return out;
}

function runes(towns, roads) { // la porte runique : au plus près du col, au sec, sur un tronçon droit et libre
  const P5 = OUTER.passes.filter((p) => p.royal && p.a >= 3).sort((p, q) => p.a - q.a);
  for (const p of P5) { const c = roads[p.road].cells, n = c.length >> 1;
    for (let s = 0; s <= MASTER.slide * 2; s++) {
      const i = p.i + (s & 1 ? 1 : -1) * ((s + 1) >> 1); if (i < 8 || i > n - 9) continue; const x = c[i * 2], y = c[i * 2 + 1], ax = c[i * 2 + 12] - c[i * 2 - 12], ay = c[i * 2 + 13] - c[i * 2 - 11], l = Math.hypot(ax, ay) || 1, dx = ax / l, dy = ay / l;
      if (towns.some((t) => Math.hypot(t.x - x, t.y - y) < t.r + 6) || bank(x, y) < 9) continue; let ok = true;
      for (let v = -6; v <= 6 && ok; v++) for (const u of [-3, 0, 3]) { const X = x + dx * u - dy * v, Y = y + dy * u + dx * v, t = at(X, Y); if (wetAt(X, Y) || townWet(Math.round(X), Math.round(Y)) || (t > TC.CLEAR && t !== TC.ROAD) || (Math.abs(v) > 3 && t === TC.ROAD)) ok = false; }
      if (!ok) continue;
      const t = lay('runes', 'Porte Runique', 'runes', x, y, 3, p.b), g = Math.atan2(dy, dx), on = (u, v) => [x + dx * u - dy * v, y + dy * u + dx * v]; t.pass = p; t.dir = [dx, dy];
      for (const e of [-1, 1]) { for (let v = 2.6; v <= 6; v += 0.5) { const [X, Y] = on(0, v * e); if (at(X, Y) !== TC.ROAD) put(X, Y, TC.WALL); }
        for (const v of [3.6, 5.6]) P(t, 'castle_wall_z5', ...on(0, v * e), -g - Math.PI / 2, 2.05);
        for (const u of [-5, 5]) P(t, 'pillar_broken', ...on(u, 3.4 * e), g + u + e, 1.5); for (const u of [-2.4, 2.4]) P(t, 'brazier_ruin', ...on(u, 3 * e), 0); }
      P(t, 'castle_gate_z5', x, y, -g - Math.PI / 2, 1.5); return t;
    } }
  return null;
}

const inTown = (towns, x, y, m) => towns.some((t) => (t.x - x) ** 2 + (t.y - y) ** 2 < (t.r + m) ** 2), through = (towns, x, y, g, ford = 99) => { const n = Math.ceil(Math.hypot(g[0] - x, g[1] - y) / 3); let w = 0; for (let i = 1; i < n; i++) { const X = x + (g[0] - x) * i / n, Y = y + (g[1] - y) * i / n; if (inTown(towns, X, Y, 9) || (i > 4 && bank(X, Y) < 5) || (i > 3 && wetAt(X, Y) && ++w > ford)) return true; } return false; }; // un sentier neuf laisse aux bourgs leurs clos, leurs pâtures et leurs vergers, ne passe pas le Fleuve et ne le longe pas au ras de l'eau ; ford : mailles d'eau douce permises
let open = null; // les chaussées hors des bourgs
const near = (x, y) => { let b = null, bd = 1e9; for (let i = 0; i < open.length; i += 4) { const d = (open[i] - x) ** 2 + (open[i + 1] - y) ** 2; if (d < bd) { bd = d; b = [open[i], open[i + 1]]; } } b.d = Math.sqrt(bd); return b; };
function seat(z, M, towns, sites, roads) { // sa place : au milieu de sa zone, à l'écart des routes sans être introuvable, sur le terrain qu'il lui faut
  const half = M.half || MASTER.half, step = M.step || MASTER.step, R = M.wide; let best = null, bs = -1e9;
  for (let j = -half; j <= half; j += step) for (let i = -half; i <= half; i += step) {
    const x = Math.round(i + (hf(i, j, 0x51a) - 0.5) * step), y = Math.round(j + (hf(i, j, 0x51b) - 0.5) * step), zr = probe.raw(x, y); if (Math.abs(zr - z) > 0.34 || zr > 5.15) continue;
    if (bank(x, y) < R + 5 || [...towns, ...sites, ...OUTER.places].some((t) => Math.hypot(t.x - x, t.y - y) < (t.wide || t.r) + R + (M.near && t.r > 5 ? 26 : M.gap || 12))) continue;
    const mk = Math.min(...towns.map((t) => (t.zone === z ? Math.hypot(t.x - x, t.y - y) : 999))), g = near(x, y); if (g.d < R + 5 || g.d > MASTER.far || through(M.gap ? [] : towns, x, y, g, M.near || M.gap ? 0 : 99)) continue; let wet = 0, lo = 9, hi = -9, n = 0, shut = 0;
    for (let k = 0; k < 24 && !shut; k++) { const a = k * 2.399, d = R * Math.sqrt((k + 0.5) / 24), q = probe(x + Math.cos(a) * d, y + Math.sin(a) * d); n++; if (q.wet) wet++; lo = Math.min(lo, q.e); hi = Math.max(hi, q.e); if (at(x + Math.cos(a) * d, y + Math.sin(a) * d) > TC.CLEAR) shut = 1; }
    if (shut) continue; let cut = 0; for (let u = 0.1; u < 1; u += 0.1) if (wetAt(x + (g[0] - x) * u, y + (g[1] - y) * u)) cut++;
    const v = (M.high ? (lo + hi) * 2 : 0) - (hi - lo) * 9 - wet / n * 5 - cut * 0.7 - Math.max(0, g.d - 40) / 45 - Math.abs(zr - z) * 2 - (M.near ? Math.abs(mk - M.near) / 14 : Math.max(0, MASTER.mart - mk) / 12) - (M.gap ? Math.hypot(x, y) / 14 : 0) + hf(i, j, 0x51c) * 1.2; if (v > bs) { bs = v; best = { x, y, g }; }
  }
  return best;
}

const BUILD = {
  burnt: { name: 'Ferme Brûlée', r: 5, wide: 6, step: 5, gap: 4, half: 120, lay(t, a) { // Z1, quand rien d'autre ne s'y fouille : quatre pans noircis, une charrette, la cachette sous les gravats (ruin_past.js)
    const x = Math.cos(a), y = Math.sin(a), on = (u, v) => [t.x + x * u - y * v, t.y + y * u + x * v]; disk(t.x, t.y, 3.4, TC.TOWN); t.w = 0.95;
    P(t, 'ruin_wall_01', ...on(-2.4, 0), -a - Math.PI / 2, 1.9); for (const e of [-1, 1]) P(t, 'ruin_wall_01', ...on(-0.4, 2.3 * e), -a, e > 0 ? 1.6 : 1.1); P(t, 'palisade_burnt', ...on(2.2, 2), -a - Math.PI / 2);
    P(t, 'rubble_pile', ...on(-1.2, -1), 0.7, 0.9); P(t, 'prop_cart', ...on(3.6, -2.4), a + 0.6); P(t, 'prop_firepit_embers_ash', ...on(0.2, 0.9), 0, 1.4); P(t, 'tree_dead_01', ...on(-4, 3.2)); P(t, 'log_fallen_01', ...on(1.6, -3.6), 0.4);
  } },
  sunken: { name: 'Citadelle des Eaux Noires', r: 12, wide: 13, lay(t, a) { // une chaussée mène à la cour encore sèche ; l'eau a pris le reste, les murs en sortent
    const R = t.r - 1, x = Math.cos(a), y = Math.sin(a), n = Math.round(TAU * R / 2), off = (b) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) * R;
    disk(t.x, t.y, R + 2, TC.TOWN); for (const [b, d, r, k] of [[1.25, 6.8, 5.2, 1], [-1.25, 6.8, 5.2, 2], [2.5, 7.4, 4.8, 3], [-2.5, 7.4, 4.8, 4], [Math.PI, 7, 4.4, 5]]) pondAt(Math.round(t.x + Math.cos(a + b) * d), Math.round(t.y + Math.sin(a + b) * d), r, t.id * 8 + k);
    for (let i = 0; i < n * 3; i++) { const b = i / (n * 3) * TAU; if (off(b) > 1.8 && hf(i >> 2, 0x3b1, t.id) > 0.22) put(t.x + Math.cos(b) * R, t.y + Math.sin(b) * R, TC.WALL); }
    for (let i = 0; i < n; i++) { const b = (i + 0.5) / n * TAU, h = hf((i * 3 + 1) >> 2, 0x3b1, t.id); if (off(b) > 2.2) P(t, h < 0.22 ? 'rubble_pile' : i % 7 === 3 ? 'watchtower_z2' : i % 3 ? 'castle_wall_z5' : 'ruin_wall_01', t.x + Math.cos(b) * R, t.y + Math.sin(b) * R, -b - Math.PI / 2, h < 0.22 ? 1.2 : i % 7 === 3 ? 1 : 2.05); }
    P(t, 'castle_gate_z5', t.x + x * R, t.y + y * R, -a - Math.PI / 2, 1.5); P(t, 'statue_broken', t.x - x * 1.6, t.y - y * 1.6, rot(x, y), 1.8);
    for (const e of [-1, 1]) for (const u of [2.2, 5, 7.8]) P(t, 'pillar_broken', t.x + x * u - y * e * 2.6, t.y + y * u + x * e * 2.6, u, 1.3); P(t, 'boat_row', t.x - y * 4.6, t.y + x * 4.6, a + 0.7);
  } },
  crypts: { name: 'Crypte des Rois', r: 7, wide: 16, lay(t, a) { // l'allée des tombes, entre deux rangs, jusqu'à la bouche ouverte sous le tertre
    const x = Math.cos(a), y = Math.sin(a), on = (u, v) => [t.x + x * u - y * v, t.y + y * u + x * v]; disk(t.x, t.y, 7.2, TC.TOWN);
    for (let u = -7; u <= 7; u += 0.5) for (const v of [-1, 0, 1]) put(...on(u, v), TC.STREET);
    for (const e of [-1, 1]) { for (let u = -5; u <= 5; u += 2) for (const v of [2.6, 4.4]) if (Math.hypot(u, v) < 6.6) P(t, 'tombstone_01', ...on(u, v * e), rot(-y * -e, x * -e) + (hf(u + 9, v * 10, t.id) - 0.5) * 0.4); P(t, 'pillar_broken', ...on(-6.4, 2.3 * e), e, 1.6); P(t, 'brazier_ruin', ...on(-7.4, 2.4 * e)); }
    P(t, 'archway_stone', ...on(6.6, 0), rot(x, y), 1.4); P(t, 'statue_broken', ...on(0, 6.2), rot(y, -x), 1.5);
    const c = on(-11, 0).map(Math.round), ix = Math.abs(x) >= Math.abs(y) ? -Math.sign(x) : 0, iy = ix ? 0 : -Math.sign(y); t.crypt = [c[0], c[1], ix, iy]; t.mound = [c[0] + ix * 11, c[1] + iy * 11];
  } },
  caldera: { name: 'Le Cratère', r: 9, wide: 24, high: 1, lay(t, a) { // au fond du cratère : braises, dalles, colonnes d'une forge oubliée ; sa couronne est dans le relief (landform.js)
    t.bowl = 1; disk(t.x, t.y, 2.4, TC.PLAZA); for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) if (u * u + v * v < 6) pave(t.x + u, t.y + v);
    P(t, 'throne_z5', t.x - Math.cos(a) * 1.6, t.y - Math.sin(a) * 1.6, rot(Math.cos(a), Math.sin(a)), 1.3);
    for (let i = 0; i < 9; i++) { const b = a + (i + 0.7) * TAU / 9.4, d = 4.6 + hf(i, 0x3c2, t.id) * 3.6; P(t, i % 3 ? 'rock_large' : 'prop_firepit_embers_ash', t.x + Math.cos(b) * d, t.y + Math.sin(b) * d, b, i % 3 ? 0.7 + hf(i, 0x3c3, t.id) * 0.7 : 2); }
    for (const e of [-1, 1]) { P(t, 'pillar_broken', t.x + Math.cos(a + e * 0.8) * 3.4, t.y + Math.sin(a + e * 0.8) * 3.4, e, 1.8); P(t, 'brazier_ruin', t.x + Math.cos(a + e * 1.9) * 3, t.y + Math.sin(a + e * 1.9) * 3); }
  } },
  glacier: { name: 'Sanctuaire des Glaces', r: 8, wide: 11, high: 1, lay(t, a) { // cercle de colonnes autour d'un roi de pierre pris dans la neige
    disk(t.x, t.y, 2.6, TC.PLAZA); P(t, 'statue_broken', t.x - Math.cos(a) * 1.5, t.y - Math.sin(a) * 1.5, rot(Math.cos(a), Math.sin(a)), 2.4);
    for (let i = 0; i < 9; i++) { const b = a + (i + 1) * TAU / 10; P(t, i % 4 === 1 ? 'rubble_pile' : 'pillar_broken', t.x + Math.cos(b) * 6.4, t.y + Math.sin(b) * 6.4, b, 1.7); }
    P(t, 'archway_stone', t.x + Math.cos(a) * 6.4, t.y + Math.sin(a) * 6.4, rot(Math.cos(a), Math.sin(a)), 1.6); for (const e of [-1, 1]) P(t, 'brazier_ruin', t.x + Math.cos(a + e * 0.9) * 3.2, t.y + Math.sin(a + e * 0.9) * 3.2); P(t, 'shrine_z1', t.x - Math.cos(a) * 4, t.y - Math.sin(a) * 4, rot(Math.cos(a), Math.sin(a)));
  } }
};

function quays(towns, roads, done) { // un ponton sur la rive, du côté de la route la plus proche
  const F = fleuveOf(hf.seed).pts, far = (t) => Math.min(...F.map((p) => Math.hypot(p[0] - t.x, p[1] - t.y))), live = towns.filter((t) => t.r > 0), Q = OUTER.quays = [];
  for (let z = 1; z <= 5; z++) {
    const T = live.filter((t) => t.zone === z && (z > 1 || t.id === towns[0].id)); if (!T.length || T.some((t) => far(t) <= MASTER.berth)) continue; let b = null, bs = 1e9;
    for (let i = 3; i < F.length - 3; i++) { const [x, y] = F[i]; if (probe.zone(Math.round(x), Math.round(y)) !== z || probe(Math.round(x), Math.round(y)).sea) continue; const g = near(x, y), t = T.reduce((a, c) => (Math.hypot(c.x - x, c.y - y) < Math.hypot(a.x - x, a.y - y) ? c : a)), s = g.d + Math.hypot(t.x - x, t.y - y) * 0.25; if (s >= bs || (g.d < MASTER.walk && through(towns, x, y, g, 0))) continue;
      for (const e of [-1, 1]) { const ax = F[i + 1][0] - F[i - 1][0], ay = F[i + 1][1] - F[i - 1][1], l = Math.hypot(ax, ay) || 1, nx = -ay / l * e, ny = ax / l * e; let u = 0; while (u < 16 && bank(x + nx * u, y + ny * u) < 0.7) u += 0.5; const X = x + nx * u, Y = y + ny * u; let ok = u < 16 && (g[0] - x) * nx + (g[1] - y) * ny > 0; // la route est de ce côté
        for (let v = 0; v <= 6 && ok; v += 2) for (const w of [-3, 0, 3]) { const A = X + nx * v - ny * w, B = Y + ny * v + nx * w; if (at(A, B) > TC.CLEAR || (v > 0 && (wetAt(A, B) || bank(A, B) < 0.5))) ok = false; } if (ok && s < bs) { bs = s; b = { i, t, g, X, Y, nx, ny }; } } }
    if (!b) continue; const { X, Y, nx, ny } = b, q = lay('quai' + z, ('Embarcadère ' + (/^[AEIOUYÉ]/.test(b.t.name) ? 'd\'' : 'de ') + b.t.name).replace('de Les ', 'des '), 'quay', Math.round(X + nx * 4), Math.round(Y + ny * 4), 3, z), on = (u, v) => [X + nx * u - ny * v, Y + ny * u + nx * v];
    disk(q.x, q.y, 2.4, TC.TOWN); P(q, 'bldg_dock', X, Y, rot(nx, ny)); P(q, 'prop_barrel_02', ...on(2.6, 2)); P(q, 'prop_crate', ...on(3.4, -2.2), 0.4); P(q, 'prop_crate', ...on(4.6, -2.6), 1.1); P(q, 'prop_lantern', ...on(1.8, -1.6)); P(q, 'prop_firepit_embers_ash', ...on(5.4, 2.2));
    if (b.g.d < MASTER.walk) q.path = trail(roads, ...on(4, 0), b.g[0], b.g[1], q.id, 0); q.face = Math.atan2(ny, nx); done.push(q); Q.push({ T: b.t, i: b.i, d: Math.round(Math.hypot(b.t.x - X, b.t.y - Y)), x: q.x, y: q.y, road: Math.round(b.g.d) });
  }
}

export function layMaster(towns, sites, roads) {
  OUTER.seed = hf.seed >>> 0; open = []; const ways = [{ cells: open }]; for (const r of roads) for (let i = 0; i < r.cells.length; i += 2) if (!inTown(towns, r.cells[i], r.cells[i + 1], 14)) open.push(r.cells[i], r.cells[i + 1]); OUTER.passes = passes(towns, roads); runes(towns, roads); const done = [];
  const raise = (z, key, M) => {
    const s = M && seat(z, M, towns, sites, roads); if (!s) return;
    const t = lay(key, M.name, 'ruin', s.x, s.y, M.r, z), a = Math.atan2(s.g[1] - s.y, s.g[0] - s.x); t.face = a; M.lay(t, a);
    const d = M.r - 1; t.path = trail(ways, t.x + Math.cos(a) * d, t.y + Math.sin(a) * d, s.g[0], s.g[1], t.id, 1); for (let u = 2; u <= d + 1; u += 0.5) for (const v of [-1, 0, 1]) { const X = t.x + Math.cos(a) * u - Math.sin(a) * v, Y = t.y + Math.sin(a) * u + Math.cos(a) * v; if (at(X, Y) !== TC.PLAZA) put(X, Y, TC.STREET); } done.push(t);
  };
  for (const z of [4, 5]) { const { key } = variantOf.of(hf.seed, z); raise(z, key, BUILD[key]); }
  quays(towns, ways, done); layQuarries({ lay, P, seat, towns, sites, roads: ways, done });
  if (![...sites.filter((t) => t.kind === 'ruin' || t.kind === 'graves'), ...towns.slice(1).map((t) => t.spots && t.spots.grave).filter(Boolean)].some((q) => probe.zone(Math.round(q.x), Math.round(q.y)) === 1)) raise(1, 'burnt', BUILD.burnt);
  // le cimetière de la capitale touche son marché : il ne fait pas un pôle à lui seul
  put.free(); trail.all(done, () => {}, (x, y) => (inTown(towns, x, y, 6) ? 1 : townWet(x, y))); // le trait d'attente d'un sentier mouillé s'efface avant que le vrai se trace ; le détour ne passe pas par un bourg
  for (const t of towns) if (t.trees) t.trees = t.trees.filter(([x, y]) => { if (![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => at(x + i, y + j) >= TC.ROAD)) return true; plant.cut(x, y); return false; }); // ces sentiers arrivent les derniers : l'arbre qui les touche s'abat, la clôture s'ouvre
  fitFences([...towns, ...sites], townWet); return done;
}
