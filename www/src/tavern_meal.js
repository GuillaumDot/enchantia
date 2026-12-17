// www/src/tavern_meal.js — Manger à la taverne (pur, 0 DOM/Three/aléa). Qui vit seul ne fait pas la soupe pour lui : certains midis et
// la plupart des soirs, il va s'attabler à la taverne de son bourg, commande le plat du jour, le paie au tavernier (la caisse du bourg,
// au même prix qu'un repas d'avant) et ressort. Même chemin que les soirs de chope (habits.js, npc_routine : l'acte 'drink' mène au
// seuil, entre, assoit, ressort) : on enveloppe ses crochets sans y toucher. Loin du héros, rien ne bouge et le repas se paie comme
// avant (needs.js) : le prix et les vivres sont les mêmes. État : r.dine (attablé pour manger), r.ate (repas déjà servi).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { ROOMS, roomSpots, roomNook } from './interiors.js';
import { occupied } from './npc_path.js';
import { townMeal, townPay } from './economy.js';
import { tradeOf } from './livelihood.js';
import { NEEDS } from './needs.js';
import { stepNpcRoutines } from './npc_routine.js';
import { homeOf } from './water_home.js';

const FL = MATH_CAPS.FLAGS, N = {};
// lunch / supper : [début, fin] de l'attablée (le plat se sert avant l'heure du repas de needs.js : 12 h, 19 h) ; days : jours sur 7 ;
// cost : cuivres du plat ; hungry : faim qui fait commander ; mug : la soif que la chope du repas étanche
export const DINE = Object.freeze({ lunch: [11.4, 12.6], supper: [18, 19.6], days: [3, 5], cost: 1, hungry: 20, mug: 30 });
const SWAP = /^(work|social|eat|wander)$/;
let TAV = null;
const tavernOf = (town) => { if (!TAV) { TAV = new Map(); for (const r of ROOMS) if (/^tavern/.test(r.type) && r.in && !TAV.has(r.town)) TAV.set(r.town, r); } return TAV.get(town) || null; };

// L'habitant i mange-t-il à la taverne ? -> la pièce, ou null. Un adulte qui vit seul dans un bourg qui a sa taverne (pas le tavernier).
export function dinerOf(s, i) {
  const e = s.ext[i]; if (!e || e.town === undefined || e.site !== undefined || e.follow || e.go || e.cart !== undefined) return null;
  const n = getNpc(s, i, N); if (n.bitFlags & (FL.BEAST | FL.HOSTILE | FL.PLAYER) || (n.ageLife & 7) < 3) return null;
  const H = homeOf(s, i, e); if (!H || H.L.length !== 1 || tradeOf(s, i, n, e) === 'innkeeper') return null;
  return tavernOf(e.town);
}
// À cette minute du jour `day`, i est-il attendu à la taverne pour manger ? -> 'lunch' | 'supper' | ''.
export function dinesAt(s, i, m = s.minute, day = s.day) {
  const h = m / 60, k = h >= DINE.lunch[0] && h < DINE.lunch[1] ? 0 : h >= DINE.supper[0] && h < DINE.supper[1] ? 1 : -1; if (k < 0) return '';
  const id = getNpc(s, i, N).entityId | 0, d = (hash2D(id, day * 2 + k, (s.seed | 0) ^ 0xD1E) >>> 0) % 7; if (d >= DINE.days[k]) return '';
  if ((getNpc(s, i, N).copper | 0) < DINE.cost || !dinerOf(s, i)) return '';
  return k ? 'supper' : 'lunch';
}

// Crochet npc_routine.habit (posé par-dessus celui des soirs de chope) : à l'heure du plat, il prend le chemin de la taverne.
function dineAct(s, i, n, act) {
  const a = dineAct.prev ? dineAct.prev(s, i, n, act) : act;
  return a !== 'drink' && SWAP.test(a) && dinesAt(s, i) ? 'drink' : a;
}
// Crochet npc_routine.tavern : entrer s'attabler, manger (une fois par repas), ressortir à la fin de l'attablée ; sinon les chopes.
function dineStep(s, i, n, r, act) {
  const P = dineStep.prev;
  if (r.in === 2 && r.dine) {
    if (act === 'drink' && dinesAt(s, i)) { eat(s, i, r); return true; }
    r.dine = 0; // le repas fini : les chopes (si c'est son soir), sinon la porte
    if (P && P(s, i, n, r, act)) return true;
    const q = r.tvo; if (q && !occupied(s, q[0], q[1], i)) { setNpc(s, i, { gridX: q[0], gridY: q[1] }); r.in = 0; r.tvo = null; }
    return r.in === 2;
  }
  if (r.in !== 2 && act === 'drink' && dinesAt(s, i)) {
    const tv = dinerOf(s, i); if (!tv) return false;
    if (Math.max(Math.abs(n.gridX - tv.out[0]), Math.abs(n.gridY - tv.out[1])) > 1) return false; // en chemin
    let c = roomNook(tv); for (const q of roomSpots(tv, 'seat')) if (!occupied(s, q[0], q[1], i)) { c = q; break; }
    setNpc(s, i, { gridX: c[0], gridY: c[1] }); r.in = 2; r.tvo = tv.out; r.dine = 1; r.cups = 0; r.cupT = s.tick;
    s.events.push({ t: 'tavern', idx: i, k: 'dine', tick: s.tick });
    return true;
  }
  return P ? P(s, i, n, r, act) : false;
}
dineStep.plan = (s, i, r) => {
  if (dinesAt(s, i)) { const tv = dinerOf(s, i); if (tv) { r.tx = tv.out[0]; r.ty = tv.out[1]; r.fx = tv.in[0]; r.fy = tv.in[1]; r.face = 1; return true; } }
  return dineStep.prev && dineStep.prev.plan ? dineStep.prev.plan(s, i, r) : false;
};

// Le plat du jour : payé au tavernier (caisse du bourg), une fois par repas, s'il a faim et qu'il y a de quoi servir.
function eat(s, i, r) {
  const key = s.day * 2 + (s.minute / 60 >= 15 ? 1 : 0); if (r.ate === key) return;
  const n = getNpc(s, i, N), e = s.ext[i]; r.ate = key;
  if (n.hunger <= DINE.hungry || (n.copper | 0) < DINE.cost || !townMeal(s, e.town)) return;
  townPay(s, e.town, DINE.cost);
  setNpc(s, i, { copper: n.copper - DINE.cost, hunger: Math.max(0, n.hunger - NEEDS.meal), thirst: Math.max(0, (n.thirst | 0) - DINE.mug), moral: Math.min(255, (n.moral | 0) + 2) });
  s.events.push({ t: 'tavern', idx: i, k: 'meal', tick: s.tick });
}

// À poser une fois (chores.installChores), après les soirs de chope (sneak_tick) : sans effet la deuxième fois.
export function installDine(s) {
  const R = stepNpcRoutines;
  if (R.habit !== dineAct) { dineAct.prev = R.habit || null; R.habit = dineAct; }
  if (R.tavern !== dineStep) { dineStep.prev = R.tavern || null; R.tavern = dineStep; }
  return s;
}
