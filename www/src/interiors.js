// www/src/interiors.js — Intérieurs visitables (pur, sans Three ni état) : chaque bâtiment d'un bourg ou d'un lieu devient une
// pièce de 3x3 à 5x4 cases alignée sur la grille (la parcelle de town_solid.js, room_fit.js), avec une porte sur la façade la plus
// proche de celle du modèle, et des meubles selon sa fonction (maison, taverne, forge, temple, caserne…) posés par room_plan.js :
// la porte et la case devant elle restent libres, toutes les cases libres se rejoignent, chaque meuble utile se sert d'une case libre.
// Portes des enceintes : un portail (herse) par groupe de cases TC.GATE, centré sur le passage réel de la rue.
import { SETTLEMENTS, TC, townCell } from './settlement.js';
import { townSolid } from './town_solid.js';
import { LOTS, shapeOf, cellsOf, modelFor } from './room_fit.js';
import { planRoom } from './room_plan.js';
import { footOf, footDiscs, cellShut } from './foot.js';

const K = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0;
const hv = (x, y, k) => { let h = Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(k, 83492791); h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
export const ROOM_FR = { house: 'Maison', cottage: 'Chaumière', shack: 'Masure', manor: 'Demeure', farm: 'Ferme', cabin: 'Cabane', tavern: 'Taverne', tavern_port: 'Taverne du port', inn: 'Auberge-relais',
  smithy: 'Forge', temple: 'Temple', barracks: 'Caserne', prison: 'Geôle', bathhouse: 'Étuves', mill: 'Moulin', herbalist: 'Herboristerie', stable: 'Écurie', black_market: 'Arrière-boutique',
  workshop: 'Atelier', granary: 'Grenier', store: 'Entrepôt', barn: 'Grange', shed: 'Remise' };

// Taille et façade de chaque pièce : room_fit.js (W x D cases, porte côté rue) ; meubles : room_plan.js (allée libre, chaque meuble utile
// atteignable). r : { id, x, y (centre des trois premières rangées), w, dp, d (vers la porte), col, in, out, cells, free, items, hy }.
export const ROOMS = [];
export const GATES = [];
const CELL = new Map(), FURN = new Map(), SOLID = new Set(), GATE = new Map(), OUT = new Map(), R_DISC = 1.5;

function plan(r) { // meubles en coordonnées monde (cases) ; miroir gauche-droite une maison sur deux
  const [dx, dy] = r.d, th = Math.atan2(dx, dy), mir = hv(r.x, r.y, 9) < 0.5 ? -1 : 1, W = (lx, lz) => [r.x + lx * dy + lz * dx, r.y - lx * dx + lz * dy];
  for (const q of planRoom(r, mir)) {
    const lx = q.px * mir, [x, y] = W(lx, q.pz), [cx, cy] = W(q.lx * mir, q.lz), it = { k: q.k, x, y, rot: th + q.rq * mir * Math.PI / 2, use: q.use, sc: q.sc || 1, cx, cy, room: r.id };
    if (q.tx !== undefined) { const [tx, ty] = W(q.tx * mir, q.tz); it.face = Math.atan2(tx - x, ty - y); } // assis : tourné vers sa table
    r.items.push(it);
    if (q.use) FURN.set(K(cx, cy), it);
  }
  const discs = r.items.map((it) => (footOf(it.k) ? footDiscs(it.k, it.x, it.y, it.rot, it.sc, it.sc) : null)), D = [];
  const share = (nx, ny) => { if (CELL.get(K(nx, ny)) !== r) return -1; let n = 0; for (const Q of discs) if (Q) n += cellShut.share(Q, nx, ny); return n; };
  for (const [cx, cy] of r.cells) {
    const k = K(cx, cy), it = FURN.get(k); D.length = 0;
    if (it && !footOf(it.k)) { SOLID.add(k); continue; }
    for (const Q of discs) if (Q) for (let i = 0; i < Q.length; i += 3) if (Math.abs(Q[i] - cx * 2) < R_DISC + Q[i + 2] && Math.abs(Q[i + 1] - cy * 2) < R_DISC + Q[i + 2]) D.push(Q[i], Q[i + 1], Q[i + 2]);
    if (D.length && cellShut.close(D, cx, cy, share)) SOLID.add(k);
  }
  r.free = r.cells.filter((c) => !FURN.has(K(c[0], c[1])));
}

function add(L, sh) {
  const { x, y } = L;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!townSolid(x + i, y + j) || CELL.has(K(x + i, y + j))) return null; // parcelle entamée par une rue : reste un bloc plein
  const big = sh.w > 3 || sh.dp > 3, cells = cellsOf(x, y, sh.d, sh.w, sh.dp).map((c) => [c[0], c[1]]);
  if (big && cells.some((c) => CELL.has(K(c[0], c[1])))) return null;
  const r = { id: ROOMS.length + 1, x, y, rot: L.rot, type: L.type, town: L.town, tier: L.tier | 0, name: ROOM_FR[L.type] || 'Maison', d: sh.d, w: sh.w, dp: sh.dp, in: null, out: null, items: [], cells, free: [], key: L.key };
  ROOMS.push(r);
  for (const c of cells) CELL.set(K(c[0], c[1]), r);
  return r;
}

function door(r) { // façade et colonne de la porte : au plus près de la porte du modèle, sur une case libre ; grande pièce : côté rue seulement
  const fx = Math.sin(r.rot), fy = Math.cos(r.rot), px = r.x + fx * 2.4, py = r.y + fy * 2.4, hw = (r.w - 1) >> 1, big = r.w > 3 || r.dp > 3, d0 = r.d;
  let best = 1e9;
  for (const [dx, dy] of big ? [d0] : [[0, 1], [1, 0], [0, -1], [-1, 0]]) for (let c = -hw; c <= hw; c++) {
    const ix = r.x + dx + dy * c, iy = r.y + dy - dx * c, ox = ix + dx, oy = iy + dy, tc = townCell(ox, oy);
    if (townSolid(ox, oy) || CELL.has(K(ox, oy)) || tc === TC.WALL) continue;
    const sc = Math.hypot(ox - px, oy - py) + (c ? 0.7 : 0) + (tc >= TC.ROAD ? -0.3 : 0) + (OUT.has(K(ox, oy)) ? 3 : 0); // un seuil par porte
    if (sc < best) { best = sc; r.d = [dx, dy]; r.in = [ix, iy]; r.out = [ox, oy]; r.col = c; }
  }
  if (!r.in) r.d = d0;
}

LOTS.forEach((L, i) => add(L, shapeOf(i)));
for (const r of ROOMS) { door(r); if (r.in) OUT.set(K(r.out[0], r.out[1]), r); }
for (const r of ROOMS) if (r.in) plan(r);
for (const r of ROOMS) { const m = modelFor(r); r.hy = m.sy; } // hauteur du modèle dessiné (toits : climb_site.js)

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
furnAt.solid = (x, y) => SOLID.has(K(x, y)); // case vraiment fermée par l'emprise d'un meuble (foot.js)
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
