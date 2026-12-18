// www/src/climb_boost.js — La courte échelle (pur, headless, sans aléa ; P3 climb_boost). Devant une paroi d'au moins 2,2 m trop haute
// pour son souffle, un grimpeur de la troupe se fait hisser par un allié resté au sol, à côté de lui et au pied de la même paroi, bras
// sains et peu chargé : une recrue pour le héros (climb_use), le héros ou une autre recrue pour la recrue qui suit (climb_ai.followTrail).
// Le porteur joint les mains en étrier (0,5 s), le pied s'y pose (0,3 s), il pousse (0,4 s) : le grimpeur part de 1,5 m sans y laisser
// de souffle. climb_side.stepSide appelle stepBoost tant que c.bst > 0 ; le porteur qui s'éloigne arrête la poussée où elle en est.
// Le rendu lit c.bst (temps restant), c.bj (le porteur) : climb_fx.js (geste boost_step), boost_fx.js (le porteur en étrier).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { loadOf } from './body.js';
import { CLIMB } from './climb_site.js';

const FL = MATH_CAPS.FLAGS, N = {}, DT = 0.1, OFF = FL.BEAST | FL.COMBAT | FL.ASLEEP | FL.FLEE | FL.PRISON;
export const BOOST = Object.freeze({ gain: 1.5, min: 2.2, T: 1.2, cup: 0.5, foot: 0.3, push: 0.4, step: 0.25 });
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

// Hauteur du grimpeur t secondes après le début (m) : 0 pendant l'étrier, 0,25 le pied posé, puis la poussée jusqu'à 1,5 m.
export function boostH(t) { const B = BOOST, a = B.cup, b = a + B.foot; return t < a ? 0 : t < b ? (B.step * (t - a)) / B.foot : B.step + (B.gain - B.step) * sm((t - b) / B.push); }

// Qui peut faire la courte échelle à i devant la paroi (x, y) : son rang, ou -1. Seulement dans la troupe du héros.
export function boostBy(s, i, x, y) {
  const hero = s.playerIdx, e0 = s.ext[i]; if (i !== hero && !(e0 && e0.follow)) return -1;
  const me = getNpc(s, i, {}), on = s.up && s.up.on;
  for (let j = 0; j < s.npcCount; j++) {
    const e = s.ext[j]; if (j === i || (j !== hero && !(e && e.follow)) || (on && on[j])) continue;
    const n = getNpc(s, j, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & OFF) continue;
    if (cheb(n.gridX, n.gridY, me.gridX, me.gridY) > 1 || cheb(n.gridX, n.gridY, x, y) > 1) continue;
    if (((n.injuryFlags | 0) | ((e && e.bone) | 0)) & 3 || loadOf(n).lvl >= 2) continue; // deux bras sains, pas sous un sac trop lourd
    return j;
  }
  return -1;
}

// Le plan de grimpe (climb.climbPlan) avec 1,5 m de moins à monter : { cost, safe, cross, short }, ou null (paroi basse, descente).
export function boostPlan(p) {
  const o = p && p.site; if (!p || !p.ok || !o || o.top < BOOST.min || o.dir < 0) return null;
  const up1 = (p.cost * Math.max(0, o.top - BOOST.gain)) / o.top, M = CLIMB.margin, safe = !p.brk && up1 * M <= p.st;
  return { cost: up1, safe, cross: safe && (up1 + p.cost * CLIMB.downCost) * M <= p.st + (o.hold ? p.cost : 0), short: up1 > p.st };
}

// j hisse i, qui vient de se lancer sur la paroi (climb.startClimb : c).
export function boostStart(s, i, c, j) {
  c.bst = BOOST.T; c.bj = j; c.bt = 0; c.h = 0;
  s.events.push({ t: 'climb_boost', a: j, b: i, x: c.x, y: c.y, tick: s.tick }); return c;
}

// Un pas (100 ms) de la courte échelle : rend 1 (le pas est pris), 0 si le porteur n'est plus là.
export function stepBoost(s, i, c) {
  const n = c.bj >= 0 ? getNpc(s, c.bj, N) : null;
  if (!n || !(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.COMBAT | FL.ASLEEP) || cheb(n.gridX, n.gridY, c.x0, c.y0) > 1) { c.bst = 0; c.bj = -1; return 0; }
  c.bt += DT; c.bst = Math.max(0, BOOST.T - c.bt); c.h = Math.min(c.top - 0.05, boostH(c.bt)); if (!(c.bst > 1e-6)) { c.bst = 0; c.bj = -1; }
  return 1;
}
