// www/src/interiors.js — Intérieurs visitables (pur, sans Three ni état) : chaque bâtiment d'un bourg ou d'un lieu devient une
// pièce de 3x3 cases alignée sur la grille (la parcelle de town_solid.js), avec une porte sur la façade la plus proche de celle
// du modèle, un plan de meubles selon sa fonction (maison, taverne, forge, temple, caserne…) et son rang social.
// La rangée de la porte et la case centrale restent toujours libres : on circule quel que soit le plan.
// Portes des enceintes : un portail (herse) par groupe de cases TC.GATE, centré sur le passage réel de la rue.
import { SETTLEMENTS, TC, townCell } from './settlement.js';
import { SITES } from './settle_sites.js';
import { townSolid } from './town_solid.js';

const K = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0;
const hv = (x, y, k) => { let h = Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(k, 83492791); h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
export const ROOM_FR = { house: 'Maison', cottage: 'Chaumière', shack: 'Masure', manor: 'Demeure', farm: 'Ferme', cabin: 'Cabane', tavern: 'Taverne', tavern_port: 'Taverne du port', inn: 'Auberge-relais',
  smithy: 'Forge', temple: 'Temple', barracks: 'Caserne', prison: 'Geôle', bathhouse: 'Étuves', mill: 'Moulin', herbalist: 'Herboristerie', stable: 'Écurie', black_market: 'Arrière-boutique',
  workshop: 'Atelier', granary: 'Grenier', store: 'Entrepôt', barn: 'Grange', shed: 'Remise' };

// Meuble : [modèle, lx, lz, quart de tour, usage, échelle] en cases dans le repère de la pièce (lz = +1 côté porte, murs à ±1,5).
// Usage non vide = la case est prise : bed lit, seat siège (place d'un habitant), chest coffre, hearth âtre, bar comptoir,
// altar autel, forge, alch, store rangement. Usage vide = décor que l'on traverse (tapis, chandelier, chaise).
const BED = ['int_bed', -1.1, -0.95, 0, 'bed'], BED2 = ['int_bed', 1.1, -0.95, 0, 'bed'], HEARTH = ['int_hearth', 0, -1.26, 0, 'hearth'], RUG = ['int_rug', 0, 0.15, 0, ''];
const CHEST = ['int_chest', 1.05, -1.2, 0, 'chest'], TABLE = ['int_table_wood', 1.18, 0, 1, 'seat'], CHAIR = ['int_chair_wood', 0.72, 0.12, -1, ''], BENCH = ['int_bench', -1.3, 0, 1, 'seat'];
const CANDLE = ['int_candelabra', -1.36, 1.36, 0, ''], CANDLE2 = ['int_candelabra', 1.36, 1.36, 0, ''], LCHEST = ['int_chest', -1.2, 0, 1, 'chest'];
const PLANS = {
  shack: [BED, ['campfire_01', 0, -1.05, 0, 'hearth', 0.7], ['prop_crate', 1.05, -1.1, 0, 'store'], BENCH],
  cottage: [BED, HEARTH, ['prop_barrel', 1.1, -1.1, 0, 'store'], TABLE, CHAIR, LCHEST],
  house: [BED, HEARTH, CHEST, TABLE, CHAIR, BENCH, RUG],
  manor: [BED, HEARTH, ['int_bookshelf', 1.0, -1.33, 0, 'store'], TABLE, CHAIR, ['int_cupboard', -1.34, 0.3, 1, 'store'], LCHEST.map((v, i) => (i === 2 ? -0.42 : v)), RUG, CANDLE, CANDLE2],
  farm: [BED, HEARTH, ['prop_barrel', 1.1, -1.1, 0, 'store'], ['prop_crate', 0.72, -1.2, 0.3, ''], TABLE, CHAIR, LCHEST],
  cabin: [BED, HEARTH, BED2, TABLE, CHAIR, LCHEST],
  tavern: [['prop_barrel', -1.15, -1.15, 0, 'store'], ['prop_barrel_02', -0.72, -1.2, 0, ''], ['int_table_wood', 0, -0.95, 0, 'bar', 1.25], ['int_cupboard', 0, -1.36, 0, ''],
    ['int_hearth', 1.26, -1, -1, 'hearth'], TABLE, CHAIR, ['int_table_wood', -1.18, 0, 1, 'seat'], ['int_bench', -0.72, 0, 1, ''], CANDLE2],
  smithy: [['forge_master', 0, -0.98, 0, 'forge', 0.8], ['int_table_wood', -1.05, -1.2, 0, 'store'], ['prop_barrel', 1.1, -1.1, 0, 'store'], LCHEST, ['int_bench', 1.3, 0, -1, 'seat']],
  temple: [['shrine_z1', 0, -1.1, 0, 'altar', 0.9], ['int_candelabra', -1, -1.2, 0, 'store'], ['int_candelabra', 1, -1.2, 0, 'store'], BENCH, ['int_bench', 1.3, 0, -1, 'seat'], RUG, CANDLE, CANDLE2,
    ['int_chest', 1.24, -0.72, -1, 'chest', 0.8]], // le tronc des offrandes, au mur près de l'autel, scellé (lock_mech.js : sceau) ; il partage la case du candélabre : le sol libre ne change pas
  barracks: [BED, ['haystack', 0, -1.05, 0, 'bed', 0.42], BED2, ['int_bed', -1.1, 0.05, 0, 'bed'], ['int_chest', 1.25, 0.05, 3, 'chest', 0.8]], // dortoir : trois lits, une paillasse, le coffre de la chambrée (barracks.bunkFor)
  prison: [BED, ['prop_portcullis', 0, -0.52, 0, 'store', 0.95], BED2, ['int_table_wood', 1.18, 0, 1, 'seat'], CHAIR, LCHEST],
  bathhouse: [['prop_well', -1, -1, 0, 'store', 0.8], HEARTH, ['prop_well', 1, -1, 0, 'store', 0.8], ['int_bench', 1.3, 0, -1, 'seat'], BENCH, ['int_cupboard', 0, 1.36, 2, '', 0.01]],
  mill: [['prop_crate', -1.1, -1.1, 0, 'store'], ['mill', 0, -0.95, 0, 'store', 0.75], ['prop_barrel', 1.1, -1.1, 0, 'store'], ['int_bed', -1.1, 0.05, 0, 'bed'], TABLE, CHAIR],
  herbalist: [['int_bookshelf', -1, -1.33, 0, 'store'], ['int_alchemy_table', 0, -1.2, 0, 'alch'], ['int_cupboard', 1, -1.33, 0, 'store'], ['int_bed', -1.1, 0.05, 0, 'bed'], TABLE, CHAIR,
    ['mushroom_cluster_01', 1.3, 1.3, 0, '', 0.6], RUG],
  stable: [['haystack', -1.02, -1.02, 0, 'store', 0.5], ['prop_crate_02', 0, -1.15, 0, 'store'], ['prop_barrel', 1.1, -1.1, 0, 'store'], BENCH, ['haystack', 1.05, 0, 0, 'bed', 0.42]],
  black_market: [['prop_crate_02', -1.1, -1.1, 0, 'store'], ['int_table_wood', 0, -1.1, 0, 'bar'], CHEST, TABLE, CHAIR, ['prop_crate', -1.15, 0, 0.4, 'store'], RUG, ['int_candelabra', 0.6, -1.3, 0, '']]
};
PLANS.tavern_port = PLANS.inn = PLANS.tavern;
Object.assign(PLANS, { // bâtiments sans foyer (town_use.js) : établi de l'artisan, grain du bourg, marchandises, foin, bois
  workshop: [['int_table_wood', 0, -1.1, 0, 'store', 1.1], ['prop_crate', -1.15, -1.15, 0, 'store'], ['prop_barrel', 1.15, -1.15, 0, 'store'], BENCH, ['woodpile', 1.2, 0.05, 1, 'store', 0.6], CANDLE],
  granary: [['haystack', -1.05, -1.05, 0, 'store', 0.5], ['prop_crate', 0, -1.15, 0, 'store'], ['prop_barrel', 1.1, -1.1, 0, 'store'], ['prop_crate_02', -1.15, 0.05, 0.3, 'store'], ['int_bench', 1.3, 0, -1, 'seat']],
  store: [['prop_crate_02', -1.1, -1.1, 0, 'store'], ['prop_crate', 0, -1.15, 0.2, 'store'], ['prop_barrel_02', 1.1, -1.1, 0, 'store'], LCHEST, ['int_bench', 1.3, 0, -1, 'seat'], CANDLE2],
  barn: [['haystack', -1.02, -1.02, 0, 'store', 0.55], ['haystack', 1.05, -1.0, 0, 'store', 0.5], ['prop_crate', 1.15, 0.05, 0, 'store'], BENCH],
  shed: [['woodpile', -1.0, -1.1, 0, 'store', 0.7], ['prop_crate', 1.1, -1.1, 0, 'store'], ['int_bench', 1.3, 0, -1, 'seat']]
});

export const ROOMS = [];
export const GATES = [];
const CELL = new Map(), FURN = new Map(), GATE = new Map(), OUT = new Map();

function plan(r) { // meubles en coordonnées monde (cases) ; miroir gauche-droite une maison sur deux
  const [dx, dy] = r.d, th = Math.atan2(dx, dy), mir = hv(r.x, r.y, 9) < 0.5 ? -1 : 1;
  for (const [k, lx0, lz, rq, use, sc] of PLANS[r.type] || PLANS.house) {
    if (sc === 0.01) continue;
    const lx = lx0 * mir, x = r.x + lx * dy + lz * dx, y = r.y - lx * dx + lz * dy, it = { k, x, y, rot: th + rq * mir * Math.PI / 2, use, sc: sc || 1, cx: r.x + Math.round(lx) * dy + Math.round(lz) * dx, cy: r.y - Math.round(lx) * dx + Math.round(lz) * dy, room: r.id };
    r.items.push(it);
    if (use && (use === 'chest' || !FURN.has(K(it.cx, it.cy)))) FURN.set(K(it.cx, it.cy), it); // le coffre prime sur le meuble qui partage sa case
  }
}

function add(x, y, rot, type, town, tier) {
  x = Math.round(x); y = Math.round(y);
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!townSolid(x + i, y + j) || CELL.has(K(x + i, y + j))) return null; // parcelle entamée par une rue : reste un bloc plein
  const r = { id: ROOMS.length + 1, x, y, rot, type, town, tier: tier | 0, name: ROOM_FR[type] || 'Maison', d: [0, 1], in: null, out: null, items: [] };
  ROOMS.push(r);
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) CELL.set(K(x + i, y + j), r);
  return r;
}

function door(r) { // façade (4 directions) et colonne de la porte : au plus près de la porte du modèle, sur une case libre
  const fx = Math.sin(r.rot), fy = Math.cos(r.rot), px = r.x + fx * 2.4, py = r.y + fy * 2.4;
  let best = 1e9;
  for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) for (let c = -1; c <= 1; c++) {
    const ix = r.x + dx + dy * c, iy = r.y + dy - dx * c, ox = ix + dx, oy = iy + dy, tc = townCell(ox, oy);
    if (townSolid(ox, oy) || CELL.has(K(ox, oy)) || tc === TC.WALL) continue;
    const sc = Math.hypot(ox - px, oy - py) + (c ? 0.7 : 0) + (tc >= TC.ROAD ? -0.3 : 0) + (OUT.has(K(ox, oy)) ? 3 : 0); // un seuil par porte
    if (sc < best) { best = sc; r.d = [dx, dy]; r.in = [ix, iy]; r.out = [ox, oy]; r.col = c; }
  }
}

for (const t of SETTLEMENTS) {
  for (const l of t.lots) {
    const fn = l.loc || l.shop || l.use; // usage d'un bâtiment sans foyer : atelier, grenier, entrepôt… (town_use.js)
    if (fn === 'cemetery') continue; // pas de bâtiment
    add(l.x, l.y, l.rot, fn || (l.kind === 'shack' ? 'shack' : l.tier === 2 ? 'manor' : l.tier === 0 ? 'cottage' : 'house'), t.id, l.tier);
  }
  for (const f of t.farms) if (f.house) add(f.house.x, f.house.y, f.house.rot, 'farm', t.id, 0);
}
for (const t of SITES) for (const l of t.lots) { // auberge-relais, cabane des bûcherons… (les repaires restent fermés)
  if (!/^(house|tavern|stilt)/.test(l.key) || t.kind === 'bandit') continue;
  add(l.x, l.y, l.rot, /^tavern/.test(l.key) ? 'inn' : 'cabin', t.id, 1);
}
for (const r of ROOMS) { door(r); if (r.in) OUT.set(K(r.out[0], r.out[1]), r); }
for (const r of ROOMS) if (r.in) plan(r);

for (const t of SETTLEMENTS) { // portails : groupes de cases GATE de l'enceinte (8-voisinage), centre et axe radial
  if (!t.walls.length) continue;
  const R = t.r + 3, seen = new Set();
  for (let y = Math.floor(t.y - R); y <= t.y + R; y++) for (let x = Math.floor(t.x - R); x <= t.x + R; x++) {
    if (townCell(x, y) !== TC.GATE || seen.has(K(x, y))) continue;
    const cells = [], q = [[x, y]]; seen.add(K(x, y));
    while (q.length) { const [cx, cy] = q.pop(); cells.push([cx, cy]); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const k = K(cx + i, cy + j); if (!seen.has(k) && townCell(cx + i, cy + j) === TC.GATE) { seen.add(k); q.push([cx + i, cy + j]); } } }
    const gx = cells.reduce((a, c) => a + c[0], 0) / cells.length, gy = cells.reduce((a, c) => a + c[1], 0) / cells.length;
    const g = { id: GATES.length + 1, town: t.id, x: gx, y: gy, a: Math.atan2(gy - t.y, gx - t.x), cells, w: Math.min(3, Math.max(1.4, Math.sqrt(cells.length) * 1.1)) };
    GATES.push(g); for (const c of cells) GATE.set(K(c[0], c[1]), g);
  }
}

export function roomAt(x, y) { return CELL.get(K(x, y)) || null; } // pièce qui contient la case (murs compris), sinon null
export function furnAt(x, y) { return FURN.get(K(x, y)) || null; } // meuble qui occupe la case
export function gateAt(x, y) { return GATE.get(K(x, y)) || null; }
export function roomById(id) { return ROOMS[id - 1] || null; }
export function roomByOut(x, y) { return OUT.get(K(x, y)) || null; } // pièce dont (x, y) est le seuil extérieur

// Le pas (x0, y0) -> (x, y) franchit-il la porte d'une pièce ? Retourne la pièce (pas droit seuil <-> première case), sinon null.
export function doorLink(x0, y0, x, y) {
  const r = roomAt(x0, y0) || roomAt(x, y);
  if (!r || !r.in) return null;
  const a = x0 === r.in[0] && y0 === r.in[1] && x === r.out[0] && y === r.out[1], b = x === r.in[0] && y === r.in[1] && x0 === r.out[0] && y0 === r.out[1];
  return a || b ? r : null;
}

// Places des habitants : cases de lit (sommeil) ou de siège, dans l'ordre du plan ; repli = l'âtre (case jamais praticable).
export function roomSpots(r, use) { const out = []; for (const it of r.items) if (it.use === use) out.push([it.cx, it.cy]); return out; }
export function roomNook(r) { const it = r.items.find((q) => q.use === 'hearth') || r.items.find((q) => q.use && q.use !== 'bed' && q.use !== 'seat') || r.items.find((q) => q.use); return it ? [it.cx, it.cy] : [r.x, r.y]; }
// Repère de la pièce -> monde (cases), avec le même miroir que plan() : décor posé par decor.js. (nx, nz) = direction locale
// (normale d'un mur vers la pièce) rendue en angle du rendu (rotation.y : +Z du modèle tourné vers elle).
roomSpots.local = (r, lx0, lz, nx = 0, nz = 1) => {
  const [dx, dy] = r.d, mir = hv(r.x, r.y, 9) < 0.5 ? -1 : 1, lx = lx0 * mir, wx = nx * mir * dy + nz * dx, wy = -nx * mir * dx + nz * dy;
  return { x: r.x + lx * dy + lz * dx, y: r.y - lx * dx + lz * dy, rot: Math.atan2(wx, wy) };
};
