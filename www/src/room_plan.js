// www/src/room_plan.js — Aménagement d'une pièce de W x D cases (pur) : on y circule et chaque meuble se sert. Le plan d'un type
// (maison, taverne, forge, temple…) est une liste de souhaits rangés par importance ; chaque meuble cherche sa place le long des murs
// (coins du fond, mur du fond, côtés, coins de la façade) ou au milieu (tables des grandes salles), puis on vérifie avant de le poser :
// les cases libres restent toutes reliées à la porte (4-voisinage), la porte et la case devant elle restent libres, et chaque meuble
// utile (lit, siège, coffre, âtre, comptoir, autel, forge, table d'alchimie, rangement) garde une case libre et atteignable à côté de
// lui, de face de préférence. Sinon le meuble va ailleurs, ou n'est pas posé. Les sièges entourent leur table, tournés vers elle.
// planRoom(r) -> items [{ k, x, y, rot, use, sc, cx, cy, room, face }] ; face : angle du rendu de celui qui s'en sert (assis, couché, debout).
import { FOOT_DATA } from './foot_data.js';
import { hallPlan } from './hall_plan.js';

const hv = (x, y, k) => { let h = Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(k, 83492791); h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
// Souhait : [modèle, usage, places (C coin du fond, B mur du fond, S côté, F coin de façade, M milieu), échelle, sièges autour (tables)].
// Usage vide = décor qu'on traverse (tapis, chandelier) ; 'table' = meuble plein qui ne se sert pas (on s'assied autour).
const W = (k, use, at, sc = 1, n = 0) => [k, use, at, sc, n];
const BED = W('int_bed', 'bed', 'CS'), HEARTH = W('int_hearth', 'hearth', 'BS'), CHEST = W('int_chest', 'chest', 'SCF'), RUG = W('int_rug', '', 'R'), CANDLE = W('int_candelabra', '', 'F');
const TABLE = (n) => W('int_table_wood', 'table', 'MS', 1, n), BENCH = W('int_bench', 'seat', 'S'), PEW = W('int_pew', 'seat', 'S', 0.9), CUP = W('int_cupboard', 'store', 'SBF'), BARREL = W('prop_barrel', 'store', 'CFS');
const CRATE = W('prop_crate', 'store', 'CFS'), BOOKS = W('int_bookshelf', 'store', 'SB');
export const PLANS = {
  shack: [BED, W('campfire_01', 'hearth', 'BS', 0.7), CRATE, BENCH],
  cottage: [BED, HEARTH, CHEST, TABLE(2), BARREL, RUG], // le coffre du foyer avant le second lit (vol, clés : maisons vivantes)
  house: [BED, HEARTH, CHEST, TABLE(3), BED, CUP, RUG],
  manor: [BED, HEARTH, CHEST, TABLE(4), BED, BOOKS, CUP, RUG, CANDLE, CANDLE],
  farm: [BED, HEARTH, CHEST, TABLE(3), BED, BARREL, CRATE],
  cabin: [BED, HEARTH, CHEST, TABLE(2), BED],
  tavern: [W('int_bar', 'bar', 'B'), BED, HEARTH, TABLE(4), W('prop_barrel', 'store', 'C'), TABLE(4), TABLE(3), W('prop_barrel_02', 'store', 'CF'), W('int_cupboard', 'store', 'SF'), CANDLE], // la salle d'abord : comptoir, le lit de l'aubergiste, qui se loue quand il est debout (bed_life.js), l'âtre, une table
  smithy: [W('forge_master', 'forge', 'BS', 0.8), W('int_table_wood', 'store', 'CS'), BENCH, BARREL, CHEST],
  temple: [W('int_altar', 'altar', 'B', 0.9), W('int_chest', 'chest', 'BSC', 0.8), PEW, PEW, BENCH, BENCH, W('int_candelabra', 'store', 'C'), W('int_candelabra', 'store', 'C'), RUG, CANDLE, CANDLE],
  barracks: [BED, BED, BED, W('int_straw_bed', 'bed', 'CS'), CHEST, W('int_cupboard', 'store', 'BS'), TABLE(2), W('prop_barricade', '', 'F', 0.5)], // dortoir : trois lits, une paillasse, le coffre de la chambrée (barracks.bunkFor)
  prison: [BED, BED, W('prop_portcullis', 'store', 'B', 0.95), TABLE(1), CHEST],
  bathhouse: [W('prop_well', 'store', 'C', 0.8), HEARTH, W('prop_well', 'store', 'C', 0.8), BENCH, BENCH],
  mill: [W('mill', 'store', 'B', 0.75), CRATE, BARREL, BED, TABLE(1)],
  herbalist: [W('int_alchemy_table', 'alch', 'BS'), BOOKS, CUP, BED, TABLE(2), W('mushroom_cluster_01', '', 'F', 0.6), RUG],
  stable: [W('haystack', 'store', 'C', 0.8), W('prop_crate_02', 'store', 'BS'), BARREL, W('int_straw_bed', 'bed', 'CS'), BENCH],
  black_market: [W('prop_crate_02', 'store', 'C'), W('int_table_wood', 'bar', 'B'), CHEST, TABLE(1), CRATE, RUG, W('int_candelabra', '', 'F')],
  workshop: [W('int_table_wood', 'store', 'B', 1.1), CRATE, BARREL, BENCH, W('woodpile', 'store', 'SF', 0.6), CANDLE],
  granary: [W('haystack', 'store', 'C', 0.8), CRATE, BARREL, W('prop_crate_02', 'store', 'SF'), BENCH],
  store: [W('prop_crate_02', 'store', 'C'), CRATE, BENCH, W('prop_barrel_02', 'store', 'CF'), CHEST, CANDLE],
  barn: [W('haystack', 'store', 'C', 0.8), W('haystack', 'store', 'C', 0.8), CRATE, BENCH],
  shed: [W('woodpile', 'store', 'CS', 0.7), CRATE, BENCH]
};
// Ce que le rang du bourg ajoute (r.grade, room_profile.js), après le plan et seulement s'il reste de la place : [grade minimal, meuble].
const BANNER = W('banner_z5', '', 'BC', 0.7), ANVIL = W('forge_anvil', 'forge', 'SC', 0.9);
PLANS.more = {
  house: [[2, BOOKS], [2, CANDLE], [3, CANDLE]], manor: [[2, BED], [3, BANNER], [3, BOOKS]], farm: [[1, CUP]], cabin: [[1, CUP]],
  tavern: [[1, BED], [1, CANDLE], [2, BED], [3, BANNER]], // d'autres lits à louer
  smithy: [[0, ANVIL], [1, CRATE], [2, W('prop_barricade', '', 'F', 0.5)]],
  temple: [[1, BOOKS], [2, BENCH], [2, BENCH]], barracks: [[2, BED], [2, BANNER], [3, BED]]
};
Object.freeze(PLANS);
const ALIAS = { tavern_port: 'tavern', inn: 'tavern' };
export const USES = Object.freeze(['bed', 'seat', 'chest', 'hearth', 'bar', 'altar', 'forge', 'alch', 'store']); // ce qui se sert (table : on s'assied autour)
const GAP = 0.02; // jeu entre un meuble et son mur (cases)

// Dos du modèle (cases) : distance de son origine à sa face arrière (-Z), et demi-largeur (X), mesurées (foot_data.js).
const back = (k, sc) => { const f = FOOT_DATA[k]; return f ? (-f[2] * sc) / 2 : 0.25; };
const half = (k, sc) => { const f = FOOT_DATA[k]; return f ? (Math.max(-f[0], f[1]) * sc) / 2 : 0.3; };
const RQ = (nx, nz) => (nz > 0 ? 0 : nx > 0 ? 1 : nx < 0 ? -1 : 2); // quart de tour qui tourne la face +Z du modèle vers (nx, nz)

// Plan de la pièce r (r.w x r.dp, porte en r.col, miroir mir) en repère local (lx le long de la façade, lz = 1 rangée de la porte).
export function planRoom(r, mir = 1) {
  const drawn = r.hall && hallPlan(r); if (drawn) return drawn; // grande salle : son plan est dessiné (hall_plan.js), jamais retourné
  const hw = (r.w - 1) >> 1, z0 = 2 - r.dp, door = [(r.col | 0) * mir, 1], cells = [];
  for (let lz = z0; lz <= 1; lz++) for (let lx = -hw; lx <= hw; lx++) cells.push([lx, lz]);
  const key = (x, z) => (x + 8) * 32 + (z + 8), inR = (x, z) => x >= -hw && x <= hw && z >= z0 && z <= 1;
  const full = new Map(), keep = new Set([key(door[0], door[1]), key(door[0], 0)]), placed = []; // cases prises -> meuble ; la porte et la case devant elle
  const ok = () => { // cases libres reliées à la porte ; chaque meuble utile a une case libre atteignable (8-voisinage, de face si possible)
    const seen = new Set([key(door[0], door[1])]), q = [door];
    while (q.length) { const [x, z] = q.pop(); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + dx, b = z + dz, k = key(a, b); if (inR(a, b) && !full.has(k) && !seen.has(k)) { seen.add(k); q.push([a, b]); } } }
    if (seen.size !== cells.length - full.size || seen.size < Math.max(4, Math.round(cells.length * 0.42))) return false; // assez de place pour circuler
    for (const it of placed) if (it.use && it.use !== 'table' && !accessOf(it, seen)) return false;
    return true;
  };
  const accessOf = (it, seen) => { let best = null; for (const [dx, dz] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const a = it.lx + dx, b = it.lz + dz; if (seen.has(key(a, b))) { best = [a, b]; break; } } return best; };
  const slots = (at) => { // places candidates, dans l'ordre de la préférence de chaque lettre
    const out = [];
    for (const c of at) {
      if (c === 'C') { for (const x of hv(r.x, r.y, 31) < 0.5 ? [-hw, hw] : [hw, -hw]) out.push([x, z0, 0, 1]); }
      else if (c === 'B') { for (let i = 0; i < hw; i++) for (const x of i ? [-i, i] : [0]) out.push([x, z0, 0, 1]); }
      else if (c === 'S') { for (let z = z0 + 1; z < 1; z++) for (const x of [-hw, hw]) out.push([x, z, x < 0 ? 1 : -1, 0]); }
      else if (c === 'F') { for (const x of [-hw, hw]) out.push([x, 1, 0, -1]); }
      else if (c === 'M' && hw > 1) { for (let z = z0 + 1; z < 1; z++) for (let x = -hw + 1; x < hw; x++) out.push([x, z, 0, 1]); } // milieu : grandes salles seulement
    }
    return out;
  };
  const drop = (it) => { placed.splice(placed.indexOf(it), 1); full.delete(key(it.lx, it.lz)); };
  const put = (k, use, sc, lx, lz, nx, nz, px, pz, rq, loose) => { const it = { k, use, sc, lx, lz, px, pz, rq }; placed.push(it); if (use) full.set(key(lx, lz), it); if (!loose && !ok()) { drop(it); return null; } return it; }; // loose : vérifié avec ses sièges
  const kind = ALIAS[r.type] || (PLANS[r.type] ? r.type : 'house'), more = (PLANS.more[kind] || []).filter((q) => (r.grade | 0) >= q[0]).map((q) => q[1]);
  for (const [k, use, at, sc, n] of [...PLANS[kind], ...more]) {
    if (at === 'R') { placed.push({ k, use, sc: Math.min(1.6, 1 + (r.w - 3) * 0.2), lx: 0, lz: (z0 + 1) / 2, px: 0, pz: (z0 + 1) / 2 + 0.1, rq: 0 }); continue; } // tapis : au milieu de la salle
    for (const [lx, lz, nx, nz] of slots(at)) {
      if (full.has(key(lx, lz)) || keep.has(key(lx, lz)) || (!use && placed.some((q) => q.lx === lx && q.lz === lz))) continue;
      const mid = !nx && !nz || (at.includes('M') && lz > z0 && lz < 1 && Math.abs(lx) < hw), corner = Math.abs(lx) === hw && (lz === z0 || lz === 1);
      const bk = 0.5 - back(k, sc) - GAP, sd = corner && nz ? Math.max(0, 0.5 - half(k, sc) - GAP) * Math.sign(lx) : 0; // contre le mur ; dans un coin, contre le côté aussi
      const px = mid ? lx : lx - nx * bk + sd, pz = mid ? lz : lz - nz * bk, it = put(k, use, sc, lx, lz, nx, nz, px, pz, mid ? (hw > 1 ? 1 : 0) : RQ(nx, nz), n > 0);
      if (!it) continue;
      if (n) { const ss = seats(it, n); if (!ss.length) { drop(it); continue; } } // une table sans siège possible (ou qui mure un coin) : ailleurs
      break;
    }
  }
  function seats(t, n) { // sièges autour de la table, tournés vers elle (chaises au milieu, banc contre un mur) : le plus grand jeu qui laisse la salle praticable
    const cand = [];
    for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const a = t.lx + dx, b = t.lz + dz; if (inR(a, b) && !full.has(key(a, b)) && !keep.has(key(a, b))) cand.push([a, b, dx, dz]); }
    let best = [], bn = -1;
    for (let m = 1; m < 1 << cand.length; m++) {
      const pick = cand.filter((c, q) => m >> q & 1); if (pick.length > n || pick.length <= bn) continue;
      const out = pick.map(([a, b, dx, dz]) => { const it = put(Math.abs(a) === hw && dx ? 'int_bench' : 'int_chair_wood', 'seat', 1, a, b, -dx, -dz, a - dx * 0.18, b - dz * 0.18, RQ(-dx, -dz), 1); it.tx = t.px; it.tz = t.pz; return it; });
      const good = ok(); out.forEach(drop); if (good) { best = pick; bn = pick.length; }
    }
    return best.map(([a, b, dx, dz]) => { const it = put(Math.abs(a) === hw && dx ? 'int_bench' : 'int_chair_wood', 'seat', 1, a, b, -dx, -dz, a - dx * 0.18, b - dz * 0.18, RQ(-dx, -dz), 1); it.tx = t.px; it.tz = t.pz; return it; });
  }
  return placed;
}
planRoom.free = (r, items) => { // cases libres de la pièce (repère monde), pour circuler et se servir
  const out = []; for (const c of r.cells) if (!items.some((it) => it.use && it.cx === c[0] && it.cy === c[1])) out.push([c[0], c[1]]);
  return out;
};
