// www/src/cart_flag_do.js — Ce que répond le roulier à qui l'arrête, et ce qui passe de main en main (pur, 0 DOM/Three ; aléa = graine). Rien de
// gratuit ni de magique : la course, le pain et le godet se paient de la bourse de l'un à la caisse de la charrette ; le droit de passage va
// au bourg, le pot-de-vin au garde ; ce qu'on achète sort du chargement. Le cœur (mind_will, soul), la rancune et l'entente des bourgs font le reste.
//   answerFlag(s, c, o, h) -> { a: 'yes' | 'no' | 'rush', why, c }   settleFlag(s, c, o) -> { r (cart_flag_lines.DONE), c, g }
import { getNpc, setNpc } from './state.js';
import { goodPrice, townPay } from './economy.js';
import { willOf, affOf, favor } from './mind_will.js';
import { soulOf, sway, SOUL } from './soul.js';
import { tie, rankOf, warm, WHY } from './amity.js';
import { FEE, filterOf } from './gate_rule.js';
import { dares, canRush } from './cart_rush.js';
import { board, LIFT } from './cart_lift.js';
import { buyFood } from './market_trip.js';
import { homeOf } from './water_home.js';

const N = {}, V = {}, FOOD = [3, 2, 1, 0]; // poisson, viande, pain, grain : le plus périssable d'abord
// fare : cases par cuivre de la course ; fee : amende d'un fuyard, d'un bourg brouillé, pot-de-vin ; e : effort de la bête au-delà duquel on ne prend personne ; late : heure
// où l'on ne s'arrête plus ; dear : le roulier vend un peu plus cher que l'étal ; meal, sip : faim et soif apaisées
export const DEAL = Object.freeze({ fare: 25, fee: { esc: 12, ban: 4, bribe: 3 }, e: 0.3, late: 18, dear: 1.15, meal: 70, sip: 90 });
const xt = (s, i) => { const e = s.ext[i]; if (!e.inv) e.inv = {}; return e.inv; };
export const priceOf = (s, c, k, town) => Math.max(1, Math.round(goodPrice(s, town ?? c.own, k) * DEAL.dear));
const put = (c, k, n) => { c.g[k] -= n; if (!(c.g[k] > 0)) delete c.g[k]; };
const pay = (s, c, i, v) => { const n = getNpc(s, i, N), p = Math.min(v, n.copper | 0); if (p > 0) { setNpc(s, i, { copper: (n.copper | 0) - p }); c.c += p; } return p; }; // de sa bourse à la caisse de la charrette

// Le roulier de c répond à o = { k, i, town, gain, good }. h : son humeur du moment (0 à 99).
export function answerFlag(s, c, o, h) {
  const v = c.drv, i = o.i, W = willOf(s, v), no = (why) => ({ a: 'no', why, c: 0 }), yes = (p = 0) => ({ a: 'yes', why: '', c: p }), n = getNpc(s, i, V);
  if (o.k === 'check') return (o.m !== 'fee' || W.greed > 0.6) && dares(s, c, h) ? { a: 'rush', why: '', c: 0 } : yes(); // on ne file pas devant le guet pour rien
  const aff = affOf(s, v, i), good = soulOf(s, v) >= SOUL.good; if (aff <= -25) return no('grudge');
  if (o.k === 'hurt' || o.k === 'ride') {
    if (c.ps && c.ps.length >= LIFT.seats) return no('full');
    if (o.k === 'hurt') return W.kind > 0.25 || good || h < 50 ? yes() : no('mean');
    if (s.minute >= DEAL.late * 60) return no('late');
    if (canRush.effort(s, { ...c, ps: [...(c.ps || []), i] }, 1) > DEAL.e) return no('heavy');
    const t = (s.ext[i] || {}).town; if (t < 100 && c.own >= 0 && rankOf(tie(s, c.own, t)) === -2) return no('feud');
    if (h < W.greed * 40) return no('hurry');
    const p = Math.max(1, Math.round((o.gain | 0) / DEAL.fare)); if (W.kind >= 0.65 || aff >= 20) return yes();
    return (n.copper | 0) >= p ? yes(p) : W.kind > 0.45 || good || h < 25 ? yes() : no('broke');
  }
  if (o.k === 'beg') return W.kind > 0.45 || good || h < 25 ? yes() : no('mean');
  return h < 8 ? no('kept') : yes(o.good >= 0 ? priceOf(s, c, o.good, o.town) : 0);
}

function control(s, c, o) { // le guet a regardé sous la bâche : droit de passage, amende, ou rien
  const l = filterOf(s, o.town), due = o.m === 'fee' ? FEE[l] | 0 : DEAL.fee[o.m] | 0, p = Math.min(due, Math.max(0, Math.floor(c.c)));
  if (o.m === 'esc') delete c.eva; if (o.m === 'ban') warm(s, c.own, o.town, -1, WHY.toll, { min: -60 }); if (!due) return { r: 'ok', c: 0 };
  if (p <= 0) return { r: 'mild', c: 0 };
  c.c -= p; if (o.m === 'bribe') { setNpc(s, o.i, { copper: (getNpc(s, o.i, N).copper | 0) + p }); sway(s, o.i, 'extort'); favor(s, c.drv, o.i, -12); } else townPay(s, o.town, p);
  return { r: o.m, c: p };
}

// Le panier du foyer, pris sur la charrette au lieu de l'étal, au prix du bourg : des unités entières, le foyer paie la charrette (market_trip.buyFood.from).
const stock = (c) => FOOD.reduce((a, k) => a + Math.floor(c.g[k] || 0), 0), house = (s, i) => (s.ext[i].town === undefined ? null : homeOf(s, i, s.ext[i]));
function basket(s, c, o) {
  const H = house(s, o.i), m = s.mind && s.mind[o.i]; if (!H || !m) return null;
  const b = buyFood.from(s, H, stock(c)), g = {}; let left = b.n; if (!left) return null;
  for (const k of FOOD) { const n = Math.min(left, Math.floor(c.g[k] || 0)); if (n > 0) { put(c, k, n); g[k] = n; left -= n; } }
  c.c += b.paid; m.pk = b.parts; basket.next(m); return { r: 'buy', c: b.paid, g };
}
basket.can = (s, c, i) => { const n = stock(c), H = n >= 2 ? house(s, i) : null; return !!H && buyFood.units(s, H, n) >= 1; }; // a-t-il de quoi, et elle de quoi vendre ?
basket.next = (m) => { if (settleFlag.next) settleFlag.next(m); }; // mind.js : l'étape « au marché » est faite, il range

// L'échange se conclut.
export function settleFlag(s, c, o) {
  const i = o.i, v = c.drv, n = getNpc(s, i, V), e = s.ext[i];
  if (o.k === 'check') return control(s, c, o);
  if (o.k === 'ride' || o.k === 'hurt') {
    const p = o.c > 0 ? pay(s, c, i, o.c) : 0; board(s, c, i, o.x, o.y); favor(s, i, v, o.k === 'hurt' ? 25 : p ? 3 : 10); if (o.k === 'hurt') sway(s, v, 'help'); return { r: o.k, c: p };
  }
  const k = o.good; if (o.k === 'buy' && k < 0) return basket(s, c, o) || { r: 'none', c: 0 };
  if (!(c.g[k] >= 1)) return { r: 'none', c: 0 };
  const p = o.k === 'beg' ? 0 : pay(s, c, i, o.c); put(c, k, 1);
  if (o.k === 'buy') { const q = xt(s, i); q.bread = (q.bread | 0) + 1; if (s.mind && s.mind[i]) basket.next(s.mind[i]); return { r: 'buy', c: p, g: { [k]: 1 } }; }
  if (o.k === 'drink') setNpc(s, i, { thirst: Math.max(0, n.thirst - DEAL.sip), intox: Math.min(255, (n.intox | 0) + 12) }); else setNpc(s, i, { hunger: Math.max(0, n.hunger - DEAL.meal) }); // il mange là, debout contre la roue
  if (o.k === 'beg') { favor(s, i, v, 15); sway(s, v, 'alms'); } else favor(s, i, v, 2);
  return { r: o.k, c: p, g: { [k]: 1 }, e };
}
settleFlag.can = basket.can;
settleFlag.next = null; // (plan) -> étape suivante : posé par cart_flag.js
