// www/src/start_sites2.js — D'autres réveils, pour qui les rêve (pur, headless, aléa = graine), toujours au pays de départ :
//   ambush  le bivouac des pillards, au bord d'une route : ils dorment, la charrette est à eux, toi aussi ;
//   inn     par terre dans la salle d'une taverne, à côté d'un mort ;        jail    la geôle, le jour du jugement ;
//   pit     parmi les tombes, laissé pour mort ;                             master  dans le foin d'une ferme, et le maître hurle ;
//   wreck   une rive, au milieu des planches ;                               blaze   devant une maison qui brûle ;
//   sewer   sous la grande cité, au pied d'une échelle ;                     mine    dans une vieille mine, derrière un éboulement.
// Comme start_sites.js : chaque générateur rend ses cases, la première qui convient est la bonne. En geôle et sous terre, la case est celle du
// jour la plus proche (le repère, les meutes tenues à distance) ; il y est conduit une fois les règles branchées (start_scene2.js).
// Q : les aides de start_sites.js (KIT) ; far = distance au bourg de départ le plus proche.
import { getCell } from './grid.js';
import { ROOMS, furnAt } from './interiors.js';
import { ugOf } from './mine_map.js';
import { mouthOf } from './mine_walk.js';
import { drainUnit } from './drain_map.js';

const CARD = [[1, 0], [-1, 0], [0, 1], [0, -1]], water = (s, x, y) => (getCell(s.grid, x, y) & 15) === 4;
const wide = (s, x, y) => { let n = 0; for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) if (water(s, x + dx, y + dy)) n++; return n; }; // assez d'eau pour qu'un bateau s'y perde
const room = (T, re) => ROOMS.filter((r) => r.in && re.test(r.type) && Math.hypot(r.x - T.x, r.y - T.y) <= T.r + 6);
function afoot(s, x, y, d, Q) { // de là, on va à la porte à pied, sans détour : pas de l'autre côté d'un rempart
  const L = [[x, y, 0]], seen = new Set([x * 8192 + y]); for (let k = 0; k < L.length && k < 160; k++) { const [a, b, n] = L[k]; if (Math.abs(a - d[0]) + Math.abs(b - d[1]) <= 1) return true; if (n < 9) for (const [u, v] of CARD) { const q = (a + u) * 8192 + b + v; if (!seen.has(q) && Q.free(s, a + u, b + v)) { seen.add(q); L.push([a + u, b + v, n + 1]); } } }
  return false;
}
function* before(s, d, Q, rng, R, more) { for (const [x, y] of Q.ring(d[0], d[1], R, rng)) if (Q.free(s, x, y) && !Q.indoors(s, x, y) && afoot(s, x, y, d, Q)) yield { x, y, look: d, ...more }; }

export const FIND2 = {
  * ambush(s, rng, lax, Q) { yield* Q.road(s, rng); },
  * inn(s, rng, lax, Q) {
    for (const T of Q.mix(Q.HOME, rng)) for (const r of Q.mix(room(T, /^(tavern|tavern_port|inn)$/), rng)) {
      const open = (x, y) => r.free.some((c) => c[0] === x && c[1] === y) && !furnAt.solid(x, y) && !(x === r.in[0] && y === r.in[1]);
      for (const [x, y] of Q.mix(r.free, rng)) { const by = open(x, y) && CARD.map(([a, b]) => [x + a, y + b]).find((c) => open(...c)); if (by) yield { x, y, town: T.id, rid: r.id, body: by, yaw: Math.atan2(r.d[0], r.d[1]) }; } // vu depuis la porte
    }
  },
  * jail(s, rng, lax, Q) { for (const T of Q.mix(Q.HOME, rng)) for (const l of T.lots) if (l.loc === 'prison') yield* before(s, l.door, Q, rng, [2, 3, 1], { town: T.id }); },
  * pit(s, rng, lax, Q) { for (const T of Q.mix(Q.HOME, rng)) for (const l of T.lots) if (l.loc === 'cemetery') yield* before(s, [Math.round(l.x), Math.round(l.y)], Q, rng, [1, 2, 3, 4], { town: T.id }); },
  * master(s, rng, lax, Q) {
    const F = []; for (const T of Q.HOME) for (const f of T.farms) if (f.hay) F.push([f, T]);
    for (const z of [1, 2]) for (const [f, T] of Q.mix(F, rng)) for (const c of before(s, f.hay, Q, rng, [1, 2, 3], { town: T.id, farm: [Math.round(f.x), Math.round(f.y)], barn: f.house ? [f.house.x, f.house.y] : f.hay })) if (Q.landZ(s, c.x, c.y) === z) yield { ...c, look: f.house ? [f.house.x, f.house.y] : f.hay, hay: 1 };
  },
  * wreck(s, rng, lax, Q) {
    const L = []; for (let k = 0; k < 500 && L.length < 40; k++) { const T = Q.HOME[k % Q.HOME.length], a = rng() * 6.2832, r = T.r + 3 + rng() * 22, x = Math.round(T.x + Math.cos(a) * r), y = Math.round(T.y + Math.sin(a) * r); if (CARD.some(([u, v]) => water(s, x + u, y + v)) && Q.free(s, x, y)) L.push([x, y, wide(s, x, y)]); }
    for (const min of [30, 18, 10]) for (const [x, y, n] of L) if (n >= min && Q.landZ(s, x, y) <= (min > 10 ? 1 : 2)) { const w = CARD.find(([u, v]) => water(s, x + u, y + v)); yield { x, y, sea: [x + w[0], y + w[1]], look: [x + w[0] * 3, y + w[1] * 3], any: 1 }; }
  },
  * blaze(s, rng, lax, Q) {
    for (const T of Q.mix(Q.HOME, rng)) for (const l of Q.mix(T.lots.filter((q) => !q.part && !q.loc && (q.kind === 'house' || q.kind === 'shack') && q.door), rng).slice(0, 8)) yield* before(s, l.door, Q, rng, [3, 4], { town: T.id, lot: T.lots.indexOf(l), look: [Math.round(l.x), Math.round(l.y)] });
  },
  * sewer(s, rng, lax, Q) { for (const T of Q.mix(Q.HOME.filter((t) => t.r > 0), rng).sort((a, b) => b.r - a.r)) { const U = drainUnit(s, T.id); if (U) for (const m of Q.mix(U.mouths, rng)) yield* before(s, [m.x, m.y], Q, rng, [1, 2], { town: T.id, mouth: m.id }); } },
  * mine(s, rng, lax, Q) {
    const L = ugOf(s).list.filter((U) => U.wild && Q.landZ(s, U.m.cave[0], U.m.cave[1]) <= 2).sort((a, b) => Q.far(a.m.cave) - Q.far(b.m.cave));
    for (const U of L) { const o = mouthOf(s, U); yield* before(s, o, Q, rng, [0, 1, 2], { mine: U.key, look: U.m.cave, any: 1 }); }
  }
};
