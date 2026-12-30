// www/src/power_flow.js — D'où vient ce qu'on mange (pur, 0 DOM/Three/aléa). Chaque marchandise garde son origine : l'attelage qui la
// charge note le lieu (c.o), celui qui l'achète l'inscrit. s.w.pw.f = { 'de>vers:bien': unités } est la mémoire des échanges, qui s'efface
// d'un dixième par jour : à rythme égal, un courant vaut dix jours de livraisons, et il reste lisible trois semaines après avoir cessé (c'est
// ainsi qu'on sait qui manque, et d'où ça venait). Rien n'est inventé : les crochets sont posés là où les stocks changent vraiment de main
// (caravan.trade, cart_halt, mine_trade, le mulet du coron, le porteur de farm_haul).
import { townOf, GOODS } from './economy.js';
import { pwOf, pwCheck, POWER } from './power.js';

export const FLOW = Object.freeze({ keep: 0.9, min: 0.6, max: 84, days: 10 }); // ce qui reste d'un jour à l'autre, en deçà c'est oublié, courants gardés, jours que vaut un courant établi
const r1 = (v) => Math.round(v * 10) / 10, key = (a, b, k) => a + '>' + b + ':' + k;
const read = (q) => { const i = q.indexOf('>'), j = q.indexOf(':'); return [+q.slice(0, i), +q.slice(i + 1, j), +q.slice(j + 1)]; };

// n unités du bien k sont passées du lieu a au lieu b.
export function flowed(s, a, b, k, n) { if (!(n > 0) || a === b || !(a >= 0) || !(b >= 0) || !s.w) return 0; const F = pwOf(s).f, q = key(a, b, k); return (F[q] = r1((F[q] || 0) + n)); }
// L'attelage c charge (n > 0) ou vend (n < 0) le bien k au lieu `at` (caravan.stepCarts.flow).
export function carted(s, c, at, k, n) {
  if (!n) return; const O = c.o || (c.o = {});
  if (n > 0) { O[k] = at; return; }
  const from = O[k]; if (from !== undefined) flowed(s, from, at, k, -n); if (!(c.g[k] > 0)) delete O[k]; if (!Object.keys(O).length) delete c.o;
}
// Un jour passe : les courants s'usent, les plus maigres s'oublient.
export function flowDay(s) {
  const F = pwOf(s).f; for (const q in F) if ((F[q] = r1(F[q] * FLOW.keep)) < FLOW.min) delete F[q];
  const L = Object.keys(F); if (L.length > FLOW.max) for (const q of L.sort((x, y) => F[x] - F[y] || (x < y ? -1 : 1)).slice(0, L.length - FLOW.max)) delete F[q];
  return Object.keys(F).length;
}
// Ce que le lieu id reçoit (into) ou envoie : [{ id: l'autre lieu, k, n: unités en dix jours }] du plus gros au plus maigre. k : un seul bien.
export function flowsOf(s, id, into = true, k = -1) {
  const F = s.w && s.w.pw && s.w.pw.f, out = []; if (!F) return out;
  for (const q in F) { const [a, b, g] = read(q); if ((into ? b : a) === id && (k < 0 || g === k)) out.push({ id: into ? a : b, k: g, n: F[q] }); }
  return out.sort((x, y) => y.n - x.n || x.id - y.id);
}
// Ce que le lieu id vend le plus au-dehors : son rôle sur l'île. -1 : il ne vend rien.
export function craftOf(s, id) { const by = {}; for (const f of flowsOf(s, id, false)) by[f.k] = (by[f.k] || 0) + f.n; let b = -1; for (const k in by) if (b < 0 || by[k] > by[b]) b = +k; return b; }
const FOOD = new Set([0, 1, 2, 3]);
// La part de ce que b tire du dehors (vivres, bois, outils, fer, charbon…) qui lui vient de a, de 0 à 1 : ce que a tient de b.
export function holdOf(s, a, b) { let own = 0, all = 0; for (const f of flowsOf(s, b)) { const w = f.n * (FOOD.has(f.k) ? 2 : f.k === 9 || f.k === 8 ? 4 : 1); all += w; if (f.id === a) own += w; } return all < 4 ? 0 : own / all; }
// Combien de jours de besoins du bien k le bourg b reçoit-il de a en dix jours (0 à 10) ?
export function daysFrom(s, a, b, k) { const t = townOf(s, b), F = pwOf(s).f[key(a, b, k)] || 0; return t && t.pop ? Math.min(FLOW.days, F / Math.max(1, t.pop * (FOOD.has(k) ? 1 : 0.1))) : 0; }

(pwCheck.more || (pwCheck.more = [])).push((s, P) => { for (const q in P.f) { const [a, b, k] = read(q); if (!(a >= 0 && b >= 0 && a < POWER.band && b < POWER.band && k >= 0 && k < GOODS.length) || !(P.f[q] > 0)) return 'courant mal formé : ' + q; } return Object.keys(P.f).length > FLOW.max * 2 ? 'trop de courants' : ''; });
