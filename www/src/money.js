// www/src/money.js — La monnaie a un poids (pur, 0 DOM/Three/aléa). 100 cuivres = 1 argent, 100 argents = 1 or. Les pièces pèsent
// (cuivre 4 g, argent 5 g, or 7 g) : une bourse de 400 cuivres, c'est 1,6 kg qui tinte à chaque pas et s'entend de plus loin.
// Un marchand change la mitraille en argent ou en or contre 2 % ; les grosses pièces se cassent toutes seules quand on paie.
// La valeur reste dans NpcHotState.copper (tout le jeu compte en cuivres) ; seul le détail des pièces du héros est gardé : s.w.purse = [argent, or].
import { getNpc, setNpc } from './state.js';
import { worldOf } from './climate.js';

const N = {};
export const COIN = Object.freeze({ silver: 100, gold: 10000, grams: Object.freeze([4, 5, 7]), fee: 2, heavy: 800 });
const big = (s) => worldOf(s).purse || (worldOf(s).purse = [0, 0]);

// Détail de la bourse : { total, c, a, o (pièces de cuivre, d'argent, d'or), grams }. Le héros porte les pièces qu'il a vraiment ;
// pour les autres on suppose la monnaie la mieux rangée. Casse les grosses pièces si la valeur a baissé depuis la dernière fois.
export function purseOf(s, idx = s.playerIdx) {
  const total = getNpc(s, idx, N).copper; let a, o;
  if (idx === s.playerIdx) {
    const b = big(s); let over = b[0] * COIN.silver + b[1] * COIN.gold - total;
    while (over > 0 && b[0] > 0) { b[0]--; over -= COIN.silver; } // on a payé : l'argent d'abord, puis l'or (rendu en argent)
    while (over > 0 && b[1] > 0) { b[1]--; b[0] += 99; over -= COIN.silver; }
    a = b[0]; o = b[1];
  } else { o = Math.floor(total / COIN.gold); a = Math.floor((total - o * COIN.gold) / COIN.silver); }
  const c = total - a * COIN.silver - o * COIN.gold;
  return { total, c, a, o, grams: c * COIN.grams[0] + a * COIN.grams[1] + o * COIN.grams[2] };
}
export const coinGrams = (s, idx) => (idx === s.playerIdx || getNpc(s, idx, N).copper > 0 ? purseOf(s, idx).grams : 0);
// « 2 or, 14 argent, 5 cuivres » (les zéros sont omis ; 0 -> « pas un cuivre »).
export function coinText(v) {
  const o = Math.floor(v / COIN.gold), a = Math.floor((v % COIN.gold) / COIN.silver), c = v % COIN.silver, out = [];
  if (o) out.push(o + ' or'); if (a) out.push(a + ' argent'); if (c) out.push(c + (c > 1 ? ' cuivres' : ' cuivre'));
  return out.join(', ') || 'pas un cuivre';
}
// La bourse tinte-t-elle ? (plus de COIN.heavy grammes de pièces : on s'entend venir, threat.js)
export const jingles = (s, idx = s.playerIdx) => idx >= 0 && coinGrams(s, idx) > COIN.heavy;

// Changer sa mitraille chez un marchand : tout le cuivre en argent, l'argent en or par centaines, 2 % de change (minimum 1 cuivre).
// Retourne { ok, fee, saved (grammes en moins), reason } ; `pay(fee)` reçoit le change (caisse du bourg).
export function changeCoins(s, idx, pay) {
  const p = purseOf(s, idx); if (idx !== s.playerIdx || p.c < COIN.silver + 5) return { ok: false, reason: 'small' };
  const fee = Math.max(1, Math.round(p.c * COIN.fee / 100)), b = big(s), g0 = p.grams;
  setNpc(s, idx, { copper: p.total - fee }); if (pay) pay(fee);
  b[0] += Math.floor((p.c - fee) / COIN.silver);
  if (b[0] >= 120) { const n = Math.floor((b[0] - 20) / 100); b[0] -= n * 100; b[1] += n; } // on garde vingt pièces d'argent pour les achats courants
  const q = purseOf(s, idx);
  s.events.push({ t: 'coin', idx, tick: s.tick });
  return { ok: true, fee, saved: g0 - q.grams, purse: q };
}
