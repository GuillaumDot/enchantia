// www/src/drain_hide.js — Se terrer dans l'égout (pur : 0 DOM/Three ; aléa = graine). L'égout est la cachette de ceux que le bourg cherche. Le voleur
// poursuivi y plonge déjà (drain_crew.js, genre 3), les voleurs y ont l'entrée basse de leur repaire (guild_drain.js), le sans-toit y dort (genre 0) ;
// ici, genre 7 : l'habitant recherché (law_hunt.js, ext.wtd). Dès qu'il est dehors et qu'une bouche de son bourg est à portée, il descend au fond d'un
// réduit et s'y tient accroupi tout le jour : la garde qui vient le prendre chez lui au matin ne l'y trouve pas (stepHunt.hid). À minuit il remonte
// chercher de quoi tenir, et redescend avant l'aube. Seule la ronde du soir (genre 2), qui passe par les boyaux, peut tomber sur lui : alors elle
// l'arrête, comme dans la rue. La crue le chasse comme les autres. Rien de plus n'est gardé que ext.dn.
//   stepHide(s) : toutes les dix minutes (chores)      lairOf(s, U, i) -> [X, y] au fond, ou null      installHide(s)
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { underX } from './under.js';
import { DK, drainPlan } from './drain_plan.js';
import { LAYER, drainUnit } from './drain_map.js';
import { DCREW, crewOf, stepDrains } from './drain_crew.js';
import { stepHunt } from './law_hunt.js';

// out : heures où il est remonté ; max : terrés par bourg
export const DHIDE = Object.freeze({ kind: 7, out: Object.freeze([0, 4.5]), max: 3 });
const FL = MATH_CAPS.FLAGS, N = {}, K = drainPlan.K;

export function lairOf(s, U, i) { // un fond de réduit qui n'est ni un couchage ni pris
  const beds = new Set(U.plan.nooks.map(([x, y]) => K(x, y))), D = drainUnit.reg(s), T = new Set(), C = []; for (const j of crewOf(s)) { const G = s.ext[j] && s.ext[j].dn; if (G && G.length > 4) T.add(G[3] * 65536 + G[4]); }
  for (const [q, k] of U.plan.at) { const x = (q | 0) >> 16, y = (q << 16) >> 16; if (k === DK.nook && !beds.has(q) && !D.solid.has(q) && !T.has(underX(x, LAYER) * 65536 + y)) C.push([underX(x, LAYER), y]); }
  return C.length ? C[(hash2D(i, U.id, s.seed ^ 0x41d) >>> 0) % C.length] : null;
}
export function stepHide(s) {
  const W = s._wt, h = s.minute / 60; if (!W || !W.size || s.minute % 10 !== 3 || (h >= DHIDE.out[0] && h < DHIDE.out[1])) return 0; let k = 0; const end = s.day * 1440 + 1440, n0 = new Map();
  for (const j of crewOf(s)) { const G = s.ext[j] && s.ext[j].dn; if (G && G[0] === DHIDE.kind) n0.set(G[1], (n0.get(G[1]) | 0) + 1); }
  for (const i of W) {
    const e = s.ext[i], w = e && e.wtd; if (!w || e.dn || e.town === undefined || i === s.playerIdx || (n0.get(e.town) | 0) >= DHIDE.max) continue; const n = getNpc(s, i, N); if (n.bitFlags & FL.ASLEEP || !stepDrains.free(s, i, n, e)) continue;
    const U = drainUnit(s, e.town); if (!U || (stepDrains.wet && stepDrains.wet(s, U.id)) || stepDrains.near(s, U, n) > DCREW.reach) continue; const c = lairOf(s, U, i); if (!c) continue;
    stepDrains.send(s, i, n, DHIDE.kind, U.id, end, c); n0.set(U.id, (n0.get(U.id) | 0) + 1); k++;
  }
  return k;
}
export function installHide(s) { stepHunt.hid = (st, i) => { const G = st.ext[i] && st.ext[i].dn; return !!G && G[0] === DHIDE.kind; }; return s; }
