// www/src/artery_river.js — Ce que le Fleuve commun emporte (pur, 0 DOM/Three ; aléa = graine). Chaque bief (fleuve.js, 0 source … 8 estuaire) a
// sa souillure, 0 à 100 (s.w.zn.a.rv, un dixième). Elle vient de vrais faits : corps et carcasses dans l'eau ou sur la berge, minerai lavé par
// une mine qui travaille, feux au bord, zone corrompue. Chaque heure le courant en porte un dixième au bief d'aval (une demi-journée par bief), le
// lit en garde un peu moins : l'eau s'éclaircit en route. Jamais rien ne remonte. Au-dessous de RIVER.sick, elle ne fait de mal à personne.
//   stepRiver(s, G, Z, beat, t)    foulAt(s, x, y, pad) -> souillure de l'eau du fleuve en (x, y), 0 ailleurs (lacs, mares, rivières)
//   sipFoul(s, i, x, y, pad)       qui y boit : flux de ventre (body.catchIll), comme au puits condamné. Rend la gravité prise, 0 sinon
//   riverTowns(seed)               bourgs riverains [{ T, k (bief), i (point du tracé), d (cases du bourg à l'eau) }] ; riverSoil(s, T) : champs irrigués
// Crochets : waterNear.bad et .sip (wells.js), wetFor.foul et .sick (wild_water.js), fishCap.clear (fish_stock.js), stepEconomyDay.soil.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { getCell } from './grid.js';
import { fleuveOf, fleuveAt } from './fleuve.js';
import { SETTLEMENTS } from './settlement.js';
import { MINES } from './settle_coron.js';
import { mineRuns } from './mine.js';
import { eachBlaze } from './fire.js';
import { catchIll } from './body.js';
import { waterNear, foulWell } from './wells.js';
import { wetFor } from './wild_water.js';
import { fishCap } from './fish_stock.js';
import { znOf, ZI, BEAT } from './zone_state.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {}, r1 = (v) => Math.round(v * 10) / 10;
// flow : part qui passe au bief d'aval en une heure ; keep : ce que l'eau garde ; body, drown, mine, blaze, fire, rot : apport par heure d'un corps sur la berge, d'un corps dans l'eau (à lui seul, il rend son bief malsain en un jour ; tiré de l'eau ou pourri, elle se lave en quelques heures), d'une mine, d'une maison en
// feu, d'une case d'herbe en feu, d'un point de corruption de zone au-dessus de RIVER.rot0 (un pays vraiment gâté : la souillure du fleuve compte elle-même dans la corruption, zone_facts.js, et les deux ne doivent pas s'entretenir) ; near : cases du lit où un corps compte ; sick : elle rend malade ; bad : les bêtes la fuient, les
// puits riverains s'en ressentent ; field, well : cases du fleuve où un champ est arrosé, un puits atteint
export const RIVER = Object.freeze({ flow: 0.1, keep: 0.985, body: 0.6, drown: 3.2, mine: 0.5, blaze: 1.5, fire: 0.1, rot: 0.12, rot0: 60, near: 3, sick: 25, bad: 50, field: 40, well: 45, wash: 90, town: 100 });
const seedOf = (s) => (s.grid ? s.grid.seed : s.seed) >>> 0, rvOf = (s) => (s.w && s.w.zn ? s.w.zn.a.rv : null);

export function foulAt(s, x, y, pad = 2) { const R = rvOf(s); if (!R || x < -1024 || x > 1024 || !fleuveAt.near(seedOf(s), x, y)) return 0; fleuveAt(seedOf(s), x, y, O); return O.d <= O.w + pad ? R[O.k] : 0; }
export function sipFoul(s, i, x, y, pad = 2) { // une gorgée par jour compte : qui boit là deux fois le même jour n'y prend pas deux maux
  const f = foulAt(s, x, y, pad); if (f < RIVER.sick || (hash2D(i, s.day, s.seed ^ 0xf00e) >>> 0) % 100 >= f) return 0; const sev = f >= 60 ? 2 : 1; catchIll(s, i, 2, sev); return sev;
}
let RT = null;
export function riverTowns(seed) { // les bourgs au bord de l'eau, dans l'ordre du courant
  if (RT && RT.seed === seed) return RT.L; const F = fleuveOf(seed), L = [];
  for (const T of SETTLEMENTS) { if (!(T.r > 0)) continue; let d = 1e9, i = -1; F.pts.forEach((p, j) => { const q = Math.hypot(p[0] - T.x, p[1] - T.y); if (q < d) { d = q; i = j; } }); if (d <= RIVER.town) L.push({ T, i, d: Math.round(d), k: fleuveAt(seed, Math.round(F.pts[i][0]), Math.round(F.pts[i][1]), O).k }); }
  L.sort((a, b) => a.i - b.i); RT = { seed, L, M: null }; return L;
}
function washers(seed) { // les mines dont l'eau de lavage descend au fleuve : [mine, bief]
  riverTowns(seed); if (RT.M) return RT.M; const F = fleuveOf(seed); RT.M = [];
  for (const m of MINES) { let d = 1e9, i = -1; F.pts.forEach((p, j) => { const q = Math.hypot(p[0] - m.x, p[1] - m.y); if (q < d) { d = q; i = j; } }); if (d <= RIVER.wash) RT.M.push([m, fleuveAt(seed, Math.round(F.pts[i][0]), Math.round(F.pts[i][1]), O).k]); }
  return RT.M;
}
// Le bief que touche la case (à pad cases du chenal), ou -1.
export const reachAt = (seed, x, y, pad = RIVER.near) => { if (x < -1024 || x > 1024 || !fleuveAt.near(seed, x, y)) return -1; fleuveAt(seed, x, y, O); return O.d <= O.w + pad ? O.k : -1; };

function sources(s, Z, hour) { // ce que chaque bief reçoit en une heure
  const seed = seedOf(s), A = new Array(9).fill(0), add = (k, v) => { if (k >= 0) A[k] += v; };
  for (let i = 0; i < s.npcCount; i++) { const f = s.dv.getUint32(i * 64 + 32, true); if (f & FL.ALIVE || !(f & (FL.DEAD | FL.CARCASS))) continue; const n = getNpc(s, i, N); const k = reachAt(seed, n.gridX, n.gridY); if (k >= 0) A[k] += O.d <= O.w ? RIVER.drown : RIVER.body; }
  if (hour >= 7 && hour < 18) for (const [m, k] of washers(seed)) if (mineRuns(s, m.town) >= 1) add(k, RIVER.mine);
  eachBlaze(s, (b) => add(reachAt(seed, Math.round(b.x), Math.round(b.y), 12), RIVER.blaze));
  const F = s.grid && s.grid.active; let c = 0; if (F && F.size) for (const q of F) { if (++c > 200) break; const x = (q >>> 16) << 16 >> 16, y = (q & 0xffff) << 16 >> 16; if (((getCell(s.grid, x, y) >> 4) & 7) === 2) add(reachAt(seed, x, y, 6), RIVER.fire); }
  for (let k = 0; k < 9; k++) A[k] += Math.max(0, Z.z[fleuveAt.zone[k] - 1][ZI.ROT] - RIVER.rot0) * RIVER.rot;
  return A;
}

export function stepRiver(s, G, Z, beat, t) {
  const R = Z.a.rv; if (beat === BEAT.HOUR) {
    const A = sources(s, Z, t.hour), was = R.slice();
    for (let k = 8; k >= 0; k--) R[k] = Math.min(100, r1((was[k] * (1 - RIVER.flow) + (k ? was[k - 1] * RIVER.flow : 0)) * RIVER.keep + A[k])); // du bas vers le haut : chacun reçoit ce qu'avait l'amont
    for (let k = 0; k < 9; k++) { if (R[k] < 0.3) R[k] = 0; if (was[k] < RIVER.sick && R[k] >= RIVER.sick) znOf.tell(s, 'river', fleuveAt.zone[k], { reach: k, foul: Math.round(R[k]), on: 1 }); else if (was[k] >= RIVER.sick && R[k] < RIVER.sick) znOf.tell(s, 'river', fleuveAt.zone[k], { reach: k, foul: Math.round(R[k]), on: 0 }); }
  }
  if (beat === BEAT.DAY) for (const q of riverTowns(seedOf(s))) if (R[q.k] >= RIVER.bad && q.d <= RIVER.well && (hash2D(q.T.id, t.d, s.seed ^ 0x3e11) >>> 0) % 100 < R[q.k]) foulWell(s, Math.round(q.T.x), Math.round(q.T.y), 2); // la nappe de la rive
}
export function riverSoil(s, T) { const R = rvOf(s); if (!R) return 1; const q = riverTowns(seedOf(s)).find((o) => o.T.id === T.id); return q && q.d <= RIVER.field ? 1 - Math.max(0, R[q.k] - RIVER.sick) / 150 : 1; }

waterNear.bad = (s, x, y) => foulAt(s, x, y) >= RIVER.sick; waterNear.sip = sipFoul;
wetFor.foul = (s, w) => foulAt(s, w[0], w[1]) >= RIVER.bad;
wetFor.sick = (s, i, n) => { const f = foulAt(s, n.gridX, n.gridY, 4); if (f >= RIVER.sick) setNpc(s, i, { hp: Math.max(1, n.hp - Math.ceil(f / 12)) }); return f; };
fishCap.clear = (s, x, y) => 1 - Math.max(0, foulAt(s, x, y) - RIVER.sick / 2) / 100; // l'eau trouble porte moins de poisson, l'eau morte presque plus
