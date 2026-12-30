// www/src/siege_cut.js — Ce qu'un siège coupe (pur) : autour d'un bourg serré par un ost, plus une charrette n'entre ni ne sort, les champs restent sans bras,
// la chasse, le port et la coupe s'arrêtent, les gens rentrent. La place ne vit plus que sur son grenier. Crochets posés une fois, chaînés à ceux des ponts
// rompus (bridge_state.js) et des grèves (power_camp.js).
import { SETTLEMENTS } from './settlement.js';
import { roadShut, NODE, PATHS } from './cart_road.js';
import { workRate } from './farm_haul.js';
import { stepNpcRoutines } from './npc_routine.js';
import { stepEconomyDay } from './economy.js';
import { transientOf } from './climate.js';
import { PH, ostsOf, ostAt } from './ost.js';
import { besieger } from './siege.js';

const FAR = 18;
export const serried = (s) => { const O = ostAt(s); if (!O || !O.L.length) return null; let L = null; for (const o of ostsOf(s)) if (o.ph === PH.camp) (L || (L = [])).push(o.to); return L; };
// Les cases de la route r prises dans le cercle d'un siège : [de, à] ou null (relu quand les sièges changent).
function ringOn(s, r) {
  const L = serried(s); if (!L) return null; const T = transientOf(s), key = L.join(), C = T.sgr && T.sgr.key === key ? T.sgr : (T.sgr = { key, R: new Map() }); if (!C.R.size) for (const id of L) { const t = SETTLEMENTS[id]; for (const e of NODE[t.key] || []) { const P = PATHS[e[0]], n = P.length >> 1; let a = -1, z = -1; for (let j = 0; j < n; j++) if (Math.hypot(P[j * 2] - t.x, P[j * 2 + 1] - t.y) < t.r + FAR) { if (a < 0) a = j; z = j; } if (a >= 0) C.R.set(e[0], [a, z, id]); } C.R.set(-1, [0, 0]); }
  return C.R.get(r) || null;
}
export function installCuts() {
  if (!roadShut.cut.ost) { const c0 = roadShut.cut, g0 = roadShut.gap, a0 = roadShut.any, c = (s, r, foot = 0) => c0(s, r, foot) || !!ringOn(s, r), g = (s, r, k, foot = 0, k0 = -1) => { if (g0(s, r, k, foot)) return true; const q = ringOn(s, r); return !!q && k >= q[0] && k <= q[1] && !(k0 >= q[0] && k0 <= q[1]); }; Object.assign(c, c0, { ost: 1, siege: (s, r) => { const q = ringOn(s, r); return q ? q[2] : -1; } }); Object.assign(g, g0); roadShut.cut = c; roadShut.gap = g; roadShut.any = (s) => a0(s) || !!serried(s); }
  if (!(workRate.halt || {}).ost) { const h0 = workRate.halt, h = (s, key) => (h0 ? h0(s, key) : false) || (key[0] === 'f' && !!serried(s) && !!besieger(s, parseInt(key.slice(1), 10))); Object.assign(h, h0, { ost: 1 }); workRate.halt = h; }
  if (!(stepEconomyDay.shut || {}).ost) { const f = (s, id) => !!serried(s) && !!besieger(s, id); f.ost = 1; stepEconomyDay.shut = f; }
  if (!(stepNpcRoutines.habit || {}).ost) { const H = stepNpcRoutines.habit, f = (s, i, n, act) => { const a = H ? H(s, i, n, act) : act; if (!s.w || !s.w.ost || (act !== 'work' && act !== 'wander' && act !== 'social')) return a; const e = s.ext[i]; return e && e.town !== undefined && !e.guet && (besieger(s, e.town) || (curfewOf(s, e.town) && (s.minute >= 1200 || s.minute < 360))) ? 'shelter' : a; }; f.ost = 1; for (const k in H || {}) f[k] = H[k]; stepNpcRoutines.habit = f; }
}
export const curfewOf = (s, id) => { const O = ostAt(s); return !!(O && O.oc[id]); }; // un bourg occupé vit sous couvre-feu
