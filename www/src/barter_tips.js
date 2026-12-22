// www/src/barter_tips.js — Les tuyaux qu'on se passe (pur, 0 DOM/Three/aléa) : qui a quoi de trop, qui cherche quoi, où ça se paie mieux,
// qui ne rend pas ce qu'on lui prête. Personne ne sait tout : on retient ce qu'on a vu chez celui qu'on vient de croiser et ce qu'on
// nous a dit, avec le nom de qui et le jour. Un tuyau sert : celui à qui l'on dit « Oudin a une serpe de trop » ira le voir
// (barter_goals.js), celui à qui l'on dit que la viande vaut le double à Rochefer n'en donnera plus à bas prix, et l'on ne prête plus à
// qui ne rend pas. Un tuyau s'use : trois jours, ou dès qu'on a vu que ce n'est plus vrai.
// État transitoire : s.wt.tp (Map i -> [{ t, j, id, k, p, d, via }]) ; t : 'has' | 'need' | 'debt' | 'price' (j = bourg, p = prix).
import { getNpc } from './state.js';
import { transientOf } from './climate.js';
import { affOf } from './mind_will.js';
import { personOf } from './npc_names.js';
import { SETTLEMENTS } from './settlement.js';
import { goodPrice, marketReport, GOODS, townOf } from './economy.js';
import { tellOf } from './reserve.js';
import { askPrice, dealOf, stepLoansDay } from './barter.js';
import { WORDS, wantsOf, spareOf, meets, trader, worth } from './barter_need.js';

const N = {}, M = {};
export const TIPS = Object.freeze({ max: 7, days: 3, seen: 3, need: 40, gap: 1.3, near: 70 }); // tuyaux par tête, jours, objets retenus d'une rencontre, besoin qu'on dit, écart de prix qui se raconte, cases pour y aller
const TOWN = new Map(SETTLEMENTS.filter((t) => t.r > 0).map((t) => [t.id, t]));
const PRICED = ['bread', 'meat', 'fish', 'herb', 'log', 'hide', 'ore_iron', 'ale']; // ce dont on compare le prix d'un bourg à l'autre
const all = (s) => { const T = transientOf(s); return T.tp || (T.tp = new Map()); };
const idOf = (s, j) => getNpc(s, j, N).entityId | 0;
const good = (s, x) => s.day - x.d <= TIPS.days && (x.t === 'price' || (idOf(s, x.j) === x.id && !!(N.bitFlags & 1)));

// Ce que i sait et qui tient encore (le plus frais d'abord).
export function tipsOf(s, i) { const L = all(s).get(i); return L ? L.filter((x) => good(s, x)) : []; }
// i retient un tuyau : { t, j, k, p?, via? }. Le même, plus frais, remplace l'ancien. Rend le tuyau.
export function learnTip(s, i, o) {
  const A = all(s), L = (A.get(i) || []).filter((x) => !(x.t === o.t && x.j === o.j && x.k === o.k) && good(s, x)), x = { via: -1, ...o, id: o.t === 'price' ? 0 : idOf(s, o.j), d: s.day };
  L.unshift(x); if (L.length > TIPS.max) L.length = TIPS.max; A.set(i, L); return x;
}
export function dropTip(s, i, t, j, k) { const L = all(s).get(i); if (L) all(s).set(i, L.filter((x) => !(x.t === t && x.j === j && x.k === k))); }

// a a croisé b : il a vu ce que b avait de trop et entendu ce qu'il cherche.
export function observe(s, a, b) {
  let c = 0; for (const [k] of spareOf(s, b)) { if (c >= TIPS.seen) break; learnTip(s, a, { t: 'has', j: b, k }); c++; }
  for (const w of wantsOf(s, b)) { if (w.w < TIPS.need || c >= TIPS.seen + 2) break; learnTip(s, a, { t: 'need', j: b, k: w.k }); c++; }
  return c;
}
const reach = (s, i, j) => { const p = getNpc(s, i, N), px = p.gridX, py = p.gridY, q = getNpc(s, j, M); return Math.max(Math.abs(px - q.gridX), Math.abs(py - q.gridY)) <= TIPS.near; };
// À qui i peut s'adresser pour k, d'après ce qu'il sait (t 'has' : qui en a ; 'need' : qui en cherche) : l'ami d'abord. null si personne.
export function whoFor(s, i, t, k, not = -1) {
  let best = null, bv = -31; // jamais chez qui l'on ne peut pas voir
  for (const x of tipsOf(s, i)) { if (x.t !== t || x.j === not || x.j === i || !(x.k === k || (k === 'food' && x.k !== 'ale' && WORDS[x.k] && meets(s, i, { k }, [[x.k, 1]]))) || !trader(s, x.j) || !reach(s, i, x.j)) continue; const v = affOf(s, i, x.j); if (v > bv) { bv = v; best = x; } }
  return best;
}
export const badPayer = (s, i, j) => tipsOf(s, i).some((x) => x.t === 'debt' && x.j === j); // i a entendu que j ne rend pas

const here = (s, i) => { const n = getNpc(s, i, N); for (const T of TOWN.values()) if (Math.hypot(T.x - n.gridX, T.y - n.gridY) <= T.r + 4) return T.id; return -1; };
const priceAt = (s, id, k) => goodPrice(s, id, GOODS.indexOf(marketReport.item(k)));
// Le prix de k le plus parlant entre le bourg de i et celui où l'on est : { k, p, at, far } (at : où ça se paie mieux), ou null.
export function priceGap(s, i, h = 0) {
  const e = s.ext[i] || {}, now = here(s, i); if (now < 0 || e.town === undefined || e.town === now || !TOWN.has(e.town) || !townOf(s, now)) return null;
  const L = []; for (const k of PRICED) { const a = priceAt(s, e.town, k), b = priceAt(s, now, k); if (Math.max(a, b) / Math.min(a, b) >= TIPS.gap) L.push({ k, p: a, r: a / b, town: e.town, up: a > b }); }
  return L.length ? L[(h >>> 3) % L.length] : null;
}
// Crochet askPrice.know : qui sait le prix d'ailleurs ne vend pas trop bas ni n'achète trop haut.
function knowPrice(s, x, y, k, v) {
  const a = tipsOf(s, x).find((t) => t.t === 'price' && t.k === k), b = tipsOf(s, y).find((t) => t.t === 'price' && t.k === k);
  if (a && a.p > v) v = Math.min(v * 1.4, (v + a.p) / 2); if (b && b.p < v) v = Math.max(v * 0.7, (v + b.p) / 2);
  return v;
}

// Ce que a et b peuvent s'apprendre d'utile, là : { kind, a (qui parle), b, k, j?, x } ou null. L'auditeur retient le tuyau tout de suite.
// ask : a cherche k, b sait qui en a. need : a sait que j cherche ce que b a de trop. debt : a met b en garde. price : a vient d'ailleurs.
export function tipBetween(s, a, b, h = 0) {
  if (!trader(s, a) || !trader(s, b)) return null; const kin = affOf(s, b, a);
  for (const w of wantsOf(s, a)) { // « Tu ne saurais pas qui a une serpe ? »
    if (w.w < TIPS.need) break; if (whoFor(s, a, 'has', w.k, b)) continue; // il sait déjà où aller
    const x = kin > -20 && whoFor(s, b, 'has', w.k, a); if (x) { learnTip(s, a, { t: 'has', j: x.j, k: x.k, via: b }); return { kind: 'ask', a, b, k: x.k, j: x.j }; }
  }
  for (const [k] of spareOf(s, b)) { // « Marthe cherche des herbes, et toi tu en as. »
    const x = tipsOf(s, a).find((t) => t.t === 'need' && t.j !== b && t.j !== a && meets(s, t.j, { k: t.k }, [[k, 1]]) && trader(s, t.j)); if (!x || tipsOf(s, b).some((t) => t.t === 'need' && t.j === x.j && t.k === x.k)) continue;
    learnTip(s, b, { t: 'need', j: x.j, k: x.k, via: a }); return { kind: 'need', a, b, k, j: x.j };
  }
  const free = tellOf(s, a, 'others', b).v === 'tell';
  if (free) for (const x of tipsOf(s, a)) if (x.t === 'debt' && x.j !== b && !badPayer(s, b, x.j) && (x.j === s.playerIdx || (s.ext[x.j] || {}).town === (s.ext[b] || {}).town)) { learnTip(s, b, { t: 'debt', j: x.j, k: x.k, via: a }); return { kind: 'debt', a, b, k: x.k, j: x.j, own: x.via < 0 }; }
  const g = priceGap(s, a, h); if (g && !tipsOf(s, b).some((t) => t.t === 'price' && t.k === g.k)) { learnTip(s, b, { t: 'price', j: g.town, k: g.k, p: g.p * worth(s, b, g.k) / Math.max(0.1, priceAt(s, (s.ext[b] || {}).town ?? g.town, g.k)), via: a }); return { kind: 'price', a, b, k: g.k, town: g.town, r: g.r, up: g.up }; }
  return null;
}
// Crochets (barter_life.installBarter), idempotents : le prix d'ailleurs pèse, le mauvais payeur se sait, le prêteur fâché le dira.
export function installTips() {
  askPrice.know = knowPrice; dealOf.trust = (s, x, y) => !badPayer(s, x, y);
  stepLoansDay.tell = (s, j, i, k) => learnTip(s, j, { t: 'debt', j: i, k });
  return true;
}
