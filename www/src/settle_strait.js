// www/src/settle_strait.js — Le bord du monde habité, tracé (pur : strait.js dit où, settle_grid.js tient les cases) : la chaussée
// murée qui sort de la porte du fort et devient le Grand Pont, le parvis de l'autre rive, les trois chemins qui en partent et la
// citadelle au centre de l'île PvP. Rien de tout cela n'est un bourg : ni SETTLEMENTS, ni ROADS, ni SITES. OUTER en garde la liste, lue
// par ce qui dessine, ferme les cases, éclaire et aplanit (gfx_town, town_solid, light, biome, relief, road_bed, map_data) : ni
// économie, ni royaume, ni quêtes, ni réputation, ni habitants n'y comptent rien.
//   layStrait.fort(t)  à la pose du fort : la chaussée de cinq cases, de sa porte à l'eau, puis le tablier ; deux murs la bordent
//                      jusqu'où l'on n'a plus pied : on n'y monte que par la porte.
//   layStrait(fort)    une fois les bourgs finis : murs refermés, parvis, chemins, citadelle.
//   OUTER.places [{ id, key, name, kind, x, y, r, zone, props, … }] ; OUTER.paths [{ cells, pts, wide }] ; OUTER.gates [[x, y]] (entrées de la citadelle)
import { TC, hf, put, at, disk, pave } from './settle_grid.js';
import { STRAIT, straitOf } from './strait.js';
import { elev } from './land.js';
import { fordPts, fordRoute } from './settle_ford.js';
import { layRoad } from './settle_road.js';

const TAU = Math.PI * 2, DEEP = 0.15; // élévation sous laquelle personne n'a pied (elem_water.js : 0,85 m d'eau à 0,176)
export const OUTER = { places: [], paths: [], gates: [], walls: [] };
const place = (key, name, kind, x, y, r, zone) => { const t = { id: 900 + OUTER.places.length, key, name, kind, x, y, r, zone, amb: 0, outer: 1, lots: [], walls: [], props: [], works: [], anchors: [], flats: [] }; OUTER.places.push(t); return t; };
const P = (t, k, x, y, rot = 0, sx = 1) => t.props.push({ k, x, y, rot, sx });

function sides(t, s) { // colonnes des murs : de l'enceinte jusqu'à deux rangées d'eau profonde de part et d'autre
  const rows = []; let deep = 0;
  for (let y = t.y + s.sy * (t.plan.W + 1), n = 0; n < 60 && deep < 3; y += s.sy, n++) { rows.push(y); let d = 1; for (const e of [-1, 1]) for (let i = STRAIT.SIDE; i <= STRAIT.SIDE + 2; i++) if (elev.at(hf.seed, s.x + e * i, y).e > DEEP) d = 0; deep = d && (y - s.y0) * s.sy > 0 ? deep + 1 : 0; }
  return rows;
}
layStrait.fort = (t) => {
  const s = straitOf(hf.seed), rows = sides(t, s); OUTER.walls = rows;
  for (let y = t.y + s.sy * (t.plan.W + 1); y !== s.a + s.sy; y += s.sy) for (let i = -STRAIT.HALF; i <= STRAIT.HALF; i++) put(s.x + i, y, TC.STREET);
  for (let y = s.a + s.sy; y !== s.y1; y += s.sy) for (let i = -STRAIT.HALF; i <= STRAIT.HALF; i++) put(s.x + i, y, TC.ROAD);
  for (const y of rows) for (const e of [-1, 1]) put(s.x + e * STRAIT.SIDE, y, TC.WALL);
};

const Z = new Map(), alt = (x, y) => { const k = (x + 4096) * 8192 + y + 4096; let v = Z.get(k); if (v === undefined) { const g = elev.at(hf.seed, x, y); v = g.e < 0.2 ? -g.e - 1 : g.rv ? g.e + 2 : g.e; Z.set(k, v); } return v; }; // négatif : lac ou mer ; 2 et plus : ruisseau
const cost = (x, y, px, py) => { const a = alt(x, y), b = alt(px, py); return 1 + (a < 0 ? 60 : a >= 2 ? 10 : 0) + (a >= 0 && b >= 0 ? Math.abs(a % 2 - b % 2) * 50 : 0) + (x * 7 + y * 13 & 3) * 0.02; };
function lay(pts, wide) { // chaussée de deux ou trois cases, sans pincement, accotements dégagés
  const cells = [], seen = new Set();
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-6, nx = -(q[1] - p[1]) / l, ny = (q[0] - p[0]) / l;
    for (let u = 0; u < l; u += 0.4) {
      const fx = p[0] + (q[0] - p[0]) * u / l, fy = p[1] + (q[1] - p[1]) * u / l, x = Math.round(fx), y = Math.round(fy), k = x * 8192 + y; if (!seen.has(k)) { seen.add(k); cells.push(x, y); }
      for (const o of wide ? [-1, 0, 1] : [-0.5, 0.5]) { const X = Math.round(fx + nx * o), Y = Math.round(fy + ny * o); if (at(X, Y) < TC.TOWN) put(X, Y, TC.ROAD); }
    }
  }
  for (let i = 0; i < cells.length; i += 2) for (let j = -2; j <= 2; j++) for (let o = -2; o <= 2; o++) put(cells[i] + o, cells[i + 1] + j, TC.CLEAR);
  const r = { cells, pts, wide: wide ? 1 : 0 }; layRoad.mend([r]); OUTER.paths.push(r); return r;
}

function citadel(s) { // enceinte ronde sur la plaine de cendre : une porte vers le pont, deux brèches sur les flancs ; la cour, le trône face à la porte
  const c = s.cit, R = c.r, t = place('citadelle', 'La Citadelle', 'citadel', c.x, c.y, R, 5), n = Math.round(TAU * R / 2), G = [c.a, c.a - 1.95, c.a + 1.95], off = (a, i) => Math.abs(Math.atan2(Math.sin(a - G[i]), Math.cos(a - G[i]))) * R, half = [1.7, 2.6, 2.6];
  disk(c.x, c.y, R + 3, TC.TOWN); const open = (a, k) => G.some((g, i) => off(a, i) < half[i] + k);
  for (let i = 0; i < n * 3; i++) { const a = i / (n * 3) * TAU; if (!open(a, 0)) put(c.x + Math.cos(a) * R, c.y + Math.sin(a) * R, TC.WALL); }
  for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU, tw = i % 6 === 2; if (!open(a, 0.5)) P(t, tw ? 'watchtower_z2' : 'castle_wall_z5', c.x + Math.cos(a) * R, c.y + Math.sin(a) * R, -a - Math.PI / 2, tw ? 1 : 2.05); }
  G.forEach((g, i) => { // la rue passe, large de trois cases ; aux brèches, les pans tombés à côté
    const x = Math.cos(g), y = Math.sin(g); for (let u = 4; u <= R + 3; u += 0.5) for (const o of [-1, 0, 1]) { const X = Math.round(c.x + x * u - y * o), Y = Math.round(c.y + y * u + x * o); if (at(X, Y) !== TC.WALL) put(X, Y, TC.STREET); }
    OUTER.gates.push([Math.round(c.x + x * (R + 3)), Math.round(c.y + y * (R + 3))]);
    if (i) for (const e of [-1, 1]) { P(t, 'rubble_pile', c.x + x * (R + 0.6) - y * e * 3.4, c.y + y * (R + 0.6) + x * e * 3.4, g + e, 1.1); P(t, 'ruin_wall_01', c.x + x * (R - 1.4) - y * e * 3.8, c.y + y * (R - 1.4) + x * e * 3.8, -g + e * 0.4); }
    else { P(t, 'castle_gate_z5', c.x + x * R, c.y + y * R, -g - Math.PI / 2, 1.5); for (const e of [-1, 1]) P(t, 'banner_z5', c.x + x * (R + 1.4) - y * e * 3.2, c.y + y * (R + 1.4) + x * e * 3.2, Math.atan2(x, y), 1.2); }
  });
  for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) if (x * x + y * y <= 27) { put(c.x + x, c.y + y, TC.PLAZA); pave(c.x + x, c.y + y); }
  const x = Math.cos(c.a), y = Math.sin(c.a), f = Math.atan2(x, y); P(t, 'throne_z5', c.x - x * 3.4, c.y - y * 3.4, f, 1.7);
  for (const e of [-1, 1]) { P(t, 'banner_z5', c.x - x * 4 - y * e * 1.9, c.y - y * 4 + x * e * 1.9, f, 1.4); for (const u of [-2.4, 2.6]) P(t, 'brazier_ruin', c.x + x * u - y * e * 4, c.y + y * u + x * e * 4, 0); for (const u of [-7, 7.6]) P(t, 'pillar_broken', c.x + x * u - y * e * 6.4, c.y + y * u + x * e * 6.4, u); }
  P(t, 'statue_broken', c.x + y * 8.6, c.y - x * 8.6, f + 1.5, 1.4);
  return t;
}

export function layStrait(fort) {
  const s = straitOf(hf.seed), sy = s.sy, q = s.plaza, L = OUTER.walls;
  const cause = place('chaussee', 'Le Grand Pont', 'bridge', s.x, s.y0, 8, 5), par = place('parvis', 'Parvis du Grand Pont', 'parvis', q.x, q.y, q.r + 1, 1);
  for (const y of L) for (const e of [-1, 1]) put.set(s.x + e * STRAIT.SIDE, y, TC.WALL); // la muraille du bourg a repris ses cases (settle_wall.js) : la chaussée garde les siennes
  for (let y = L[L.length - 1] + sy; (s.y1 - y) * sy > 2; y += sy) for (const e of [-1, 1]) if ((s.y1 - y) * sy < 19 || elev.at(hf.seed, s.x + e * STRAIT.SIDE, y).e > DEEP) put.set(s.x + e * STRAIT.SIDE, y, TC.WALL); // haut-fond, grève ou abords du parvis (biome.js y relève le fond) : le parapet y prend pied, on n'y descend ni n'y monte
  const bare = (x, y) => { const g = elev.at(hf.seed, x, y); return (y - s.y0) * sy >= -2 && (g.e < 0.2 || g.rv > 0); }; // passé la rive, le parapet du pont (gfx_bridge_kit.js) prend le relais : un pan de mur y pendrait dans le vide
  for (let i = 1; i < L.length; i += 2) for (const e of [-1, 1]) if (!bare(s.x + e * STRAIT.SIDE, L[i]) && !bare(s.x + e * STRAIT.SIDE, L[i - 1])) P(cause, 'castle_wall_z5', s.x + e * STRAIT.SIDE, L[i] - sy * 0.5, e > 0 ? -Math.PI / 2 : Math.PI / 2, 2.05);
  for (const e of [-1, 1]) { P(cause, 'banner_z5', s.x + e * 2.2, fort.y + sy * (fort.plan.W + 1.6), sy > 0 ? 0 : Math.PI, 1.2); P(cause, 'brazier_ruin', s.x + e * 2.1, s.y0, 0); P(par, 'brazier_ruin', s.x + e * 3.4, s.y1 + sy, 0); P(par, 'banner_z5', s.x + e * 3.4, s.y1 + sy * 2.2, sy > 0 ? Math.PI : 0, 1.2); }
  for (let y = s.y0 + sy * 14, n = 0; (s.y1 - y) * sy > 6; y += sy * 14, n++) for (const e of [-1, 1]) P(Math.abs(y - s.y0) < s.len / 2 ? cause : par, 'prop_lantern', s.x + e * 2.3, y, 0); // lanternes du tablier, par paires
  disk(q.x, q.y, q.r + 2, TC.TOWN); for (let j = -q.r; j <= q.r; j++) for (let i = -q.r; i <= q.r; i++) if (i * i + j * j <= q.r * q.r + 2) { put(q.x + i, q.y + j, TC.PLAZA); pave(q.x + i, q.y + j); }
  P(par, 'statue_broken', q.x, q.y, sy > 0 ? Math.PI : 0, 1.3);
  const t = citadel(s), c = s.cit, ring = (b, d) => [Math.round(c.x + Math.cos(c.a + b) * d), Math.round(c.y + Math.sin(c.a + b) * d)];
  const o1 = s.mouths[1], mid = [o1.x + Math.cos(o1.a) * 36, o1.y + Math.sin(o1.a) * 36], seen = (p) => Math.atan2(p[1] - c.y, p[0] - c.x), b0 = Math.atan2(Math.sin(seen(mid) - c.a), Math.cos(seen(mid) - c.a)); // le chemin du milieu garde son cap avant de tourner vers la citadelle ; les deux autres s'ouvrent de part et d'autre
  const trod = new Set(), apart = (x, y, px, py) => cost(x, y, px, py) + (trod.has((x >> 3) * 4096 + (y >> 3)) ? 26 : 0) + ((x - c.x) ** 2 + (y - c.y) ** 2 < (c.r + 8) ** 2 ? 40 : 0); // chacun garde ses distances avec les chemins déjà tracés, et l'on aborde la citadelle de face
  const kin = [], middle = () => { let best = mid, bs = -1e9; for (let d = -0.6; d < 0.65; d += 0.1) for (const u of [34, 48, 62]) { const p = [Math.round(q.x + Math.cos(o1.a + d) * u), Math.round(q.y + Math.sin(o1.a + d) * u)], a = alt(p[0], p[1]); if (a < 0 || a >= 2) continue; let n = 40; for (const g of [0.55, 0.7, 0.85, 1]) for (let h = 0; h < kin.length; h += 2) n = Math.min(n, Math.hypot(kin[h] - q.x - (p[0] - q.x) * g, kin[h + 1] - q.y - (p[1] - q.y) * g) / g); const v = n - Math.abs(d) * 9 + u * 0.12; if (v > bs) { bs = v; best = p; } } return best; }; // entre les deux autres, au plus large
  [0, 2, 1].map((i) => [s.mouths[i], i]).forEach(([m, i]) => { // du parvis au débouché, tout droit ; puis l'anneau suivant et la citadelle, au sec et sans raidillon
    const k = i === 1 ? 0 : Math.sign(Math.sin(seen([m.x, m.y]) - seen([o1.x, o1.y]))), from = [q.x + Math.cos(m.a) * (q.r - 1), q.y + Math.sin(m.a) * (q.r - 1)], out = [m.x + Math.cos(m.a) * 6, m.y + Math.sin(m.a) * 6], end = OUTER.gates[k ? (k < 0 ? 1 : 2) : 0], far = [end[0] * 2 - c.x, end[1] * 2 - c.y];
    const legs = k ? [out, ring(b0 + k * 0.52, 252), ring(k * 1.35, 120), far] : [out, middle().map(Math.round), far]; let pts = [from, [m.x, m.y], out];
    for (let j = 1; j < legs.length; j++) { const r = fordRoute(legs[j - 1], legs[j], apart, 4); pts = pts.concat((r || [legs[j - 1], legs[j]]).slice(1)); }
    pts.push(end); const c0 = lay(fordPts(pts), false).cells; for (let h = 0; h < c0.length; h += 2) if (Math.hypot(c0[h] - q.x, c0[h + 1] - q.y) > STRAIT.MOUTH) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) trod.add(((c0[h] >> 3) + a) * 4096 + (c0[h + 1] >> 3) + b); for (let h = 0; h < c0.length && h < 400; h += 8) kin.push(c0[h], c0[h + 1]);
    const x = Math.cos(m.a), y = Math.sin(m.a); for (const e of [-1, 1]) P(par, 'pillar_broken', q.x + x * (q.r + 2) - y * e * 2.2, q.y + y * (q.r + 2) + x * e * 2.2, e);
  });
  Z.clear(); return t;
}
