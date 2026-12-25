// www/src/market_trip.js — Aller au marché (pur, 0 DOM/Three/aléa). Chaque foyer a son garde-manger, en parts (un repas d'une bouche) :
// le matin, quand il baisse, celui qui tient la maison (le même que pour l'eau, water_home.hhOf) va à l'étal du bourg (marchand, sinon
// fermier, chasseur, tavernier), marchande, paie et rapporte deux jours de vivres qu'il range à la maison. Aux repas, chacun y prend sa
// part (needs.js : stepNeeds.table) au lieu de payer un repas à la caisse. Rien ne sort de nulle part : les vivres sortent du stock du
// bourg (poisson, viande, pain, grain : le plus périssable d'abord) au moment de l'achat, le prix est celui d'avant (trois cuivres par
// jour pour qui gagne sa vie, un pour une bouche à charge) et va à la caisse du bourg ; la ration du jour du bourg (economy.consume)
// retire ce que les garde-manger ont déjà servi (stepEconomyDay.fed). Disette : l'étal est vide, on mange comme avant (ou pas).
// État transitoire : s.wt.pan (parts par maison), s.wt.mk (jour du dernier marché), s.wt.pe (unités servies par bourg depuis minuit).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { transientOf } from './climate.js';
import { townOf, townMeal, townPay, townTake } from './economy.js';
import { potOf } from './livelihood.js';
import { stallFor } from './mind_trade.js';
import { runStep } from './mind_verbs.js';
import { chooseGoal } from './mind_goals.js';
import { mindLine } from './mind.js';
import { homeOf } from './water_home.js';

const FL = MATH_CAPS.FLAGS, N = {}, K = {};
// days : jours de vivres d'un marché ; low : parts par bouche sous lesquelles on y va ; hours : heures du marché ; haggle : minutes à
// l'étal ; stow : minutes pour ranger ; sc : note du but (vide : + empty) ; per : parts d'une unité de vivres (un jour d'une bouche)
export const MARKET = Object.freeze({ days: 2, low: 2, hours: [7.5, 11], haggle: 6, stow: 2, sc: 52, empty: 20, per: 3 });
const SELLERS = ['merchant', 'farmer', 'hunter', 'innkeeper'], FOOD = ['fish', 'meat', 'bread', 'grain'], FREE = /^(work|wander|social|eat)$/;
const LINE = { market: 'Je vais au marché : le garde-manger est vide.', stow: 'Je rapporte les vivres à la maison.' };
const T = (s) => transientOf(s);
const pans = (s) => T(s).pan || (T(s).pan = new Map());
// Parts dans le garde-manger de la maison k (vide au premier regard : un chargement repart comme avant, au repas payé).
export const pantryOf = (s, k) => pans(s).get(k) || 0;
pantryOf.add = (s, k, n) => { pans(s).set(k, Math.max(0, (pans(s).get(k) || 0) + n)); }; // vivres venus d'un voisin (barter_day.js)

// Crochet needs.human (stepNeeds.table) : 1 s'il a pris sa part au garde-manger de sa maison (le repas est servi), 0 sinon (comme avant).
export function table(s, i, n, e, hour) {
  const H = homeOf(s, i, e); if (!H) return 0;
  const P = pans(s), v = P.get(H.k) || 0; if (v < 1) return 0;
  P.set(H.k, v - 1);
  const pe = T(s).pe || (T(s).pe = {}); pe[e.town] = (pe[e.town] || 0) + 1 / MARKET.per; // déjà sorti du stock à l'achat
  return 1;
}
// Crochet economy.stepEconomyDay (stepEconomyDay.fed) : unités de vivres déjà servies dans le bourg id depuis minuit ; remet à zéro.
export function fedToday(s, id) { const pe = T(s).pe; if (!pe || !pe[id]) return 0; const v = pe[id]; pe[id] = 0; return v; }

// Ce que coûte un jour de vivres du foyer H, et qui le paie : [[payeur, cuivres, parts]] (une ligne par bouche).
function bill(s, H) {
  const out = [];
  for (const j of H.L) {
    const n = getNpc(s, j, N), e = s.ext[j], p = potOf(s, j, n, e); // à charge : celui qui gagne paie un cuivre par jour ; sinon trois repas
    out.push(p >= 0 ? [p, 1, MARKET.per] : [j, MARKET.per, MARKET.per]);
  }
  return out;
}
function means(s, H, days) { // ce que chaque bourse du foyer peut mettre pour `days` jours : { owe: payeur -> cuivres, parts }
  const owe = new Map(); let parts = 0;
  for (const [p, c, q] of bill(s, H)) {
    const have = (getNpc(s, p, K).copper | 0) - (owe.get(p) || 0), d = Math.min(days, Math.floor(have / c)); if (d <= 0) continue;
    owe.set(p, (owe.get(p) || 0) + d * c); parts += d * q;
  }
  return { owe, parts };
}
// Acheter `days` jours de vivres pour le foyer H au bourg town : -> { parts, paid, took: { bien: unités } } (rien si l'étal est vide ou que personne n'a de quoi).
export function buyFood(s, H, town, days = MARKET.days) {
  if (!townOf(s, town) || !townMeal(s, town)) return { parts: 0, paid: 0, took: {} };
  const M = means(s, H, days), owe = M.owe; let parts = M.parts;
  let units = parts / MARKET.per, got = 0; const took = {};
  for (const k of FOOD) { while (units - got >= 1 && townTake(s, town, k, 1)) { got++; took[k] = (took[k] | 0) + 1; } } // des unités entières, le plus périssable d'abord
  if (units - got > 0) for (const k of FOOD) if (townTake(s, town, k, units - got)) { got = units; break; }
  if (got < units) { const f = got / Math.max(1e-6, units); parts = Math.floor(parts * f); for (const [p, c] of owe) owe.set(p, Math.floor(c * f)); units = got; }
  let paid = 0; for (const [p, c] of owe) { if (c <= 0) continue; setNpc(s, p, { copper: getNpc(s, p, K).copper - c }); paid += c; }
  if (paid) townPay(s, town, paid);
  return { parts, paid, took };
}
// Le même panier pris ailleurs qu'à l'étal (une charrette arrêtée : cart_flag_do.js) : `have` unités à vendre. Le foyer paie, son marché du jour est fait ;
// l'argent et les unités sont à l'appelant. -> { n: unités, parts, paid } ; buyFood.units : ce qu'il pourrait prendre, sans rien payer.
buyFood.units = (s, H, have = 99) => Math.min(have, Math.floor(means(s, H, MARKET.days).parts / MARKET.per));
buyFood.from = (s, H, have) => {
  const { owe, parts } = means(s, H, MARKET.days), n = Math.min(have, Math.floor(parts / MARKET.per)); if (n < 1) return { n: 0, parts: 0, paid: 0 };
  let paid = 0; for (const [p, c] of owe) { const v = Math.ceil(c * n * MARKET.per / parts); setNpc(s, p, { copper: getNpc(s, p, K).copper - v }); paid += v; }
  (T(s).mk || (T(s).mk = new Map())).set(H.k, s.day); return { n, parts: n * MARKET.per, paid };
};

// --- le but (chooseGoal.more) : le garde-manger baisse, celui qui tient la maison va au marché le matin ---
function market(s, i, act) {
  const h = s.minute / 60; if (!FREE.test(act) || h < MARKET.hours[0] || h > MARKET.hours[1]) return null;
  const e = s.ext[i], H = homeOf(s, i, e); if (!H || H.who !== i || e.town === undefined) return null;
  const v = pantryOf(s, H.k); if (v >= H.L.length * MARKET.low) return null;
  const M = T(s).mk || (T(s).mk = new Map()); if (M.get(H.k) === s.day || !townOf(s, e.town) || !townMeal(s, e.town)) return null; // une fois par jour ; hameau sans réserves, disette : rien à acheter
  return { k: 'market', sc: MARKET.sc + (v < 1 ? MARKET.empty : 0), S: [{ k: 'shop' }, { k: 'stow' }] };
}

// --- les gestes (runStep.more) ---
function shop(s, i, m, st, now, n, e, near) { // à l'étal : marchander, payer, charger le panier
  const R = runStep;
  if (m.tg === undefined) { m.tg = -1; for (const r of SELLERS) { m.tg = stallFor(s, i, '', e.town, r); if (m.tg >= 0) break; } }
  if (m.tg < 0) return -1;
  const o = getNpc(s, m.tg, K); if (!(o.bitFlags & FL.ALIVE)) return -1;
  const [ox, oy] = R.spot(s, m.tg), g = R.meet(s, i, m, m.tg); if (g <= 0) return g; // au comptoir s'il est à son étal (stall_life.js)
  if (R.busy(m, now, MARKET.haggle)) return 0;
  const H = homeOf(s, i, e); if (!H) return -1;
  (T(s).mk || (T(s).mk = new Map())).set(H.k, s.day);
  const b = buyFood(s, H, e.town); m.pk = b.parts; if (shop.sold) shop.sold(s, m.tg, b.took);
  s.events.push({ t: 'market_buy', idx: i, seller: m.tg, town: e.town, parts: b.parts, paid: b.paid, x: ox, y: oy, tick: s.tick });
  return b.parts > 0 ? 1 : -1;
}
function stow(s, i, m, st, now, n, e, near) { // ranger les vivres à la maison
  if (!(m.pk > 0)) return 1;
  const R = runStep, H = homeOf(s, i, e); if (!H) return -1;
  const g = R.reach(s, i, m, H.x, H.y, 1); if (g <= 0) return g;
  if (R.busy(m, now, MARKET.stow)) return 0;
  pans(s).set(H.k, pantryOf(s, H.k) + m.pk);
  s.events.push({ t: 'market_stow', idx: i, parts: m.pk, x: H.x, y: H.y, tick: s.tick }); m.pk = 0;
  return 1;
}

function line(s, i, m) { return (m.k === 'market' ? (m.pk > 0 ? LINE.stow : LINE.market) : '') || (line.prev ? line.prev(s, i, m) : ''); }

// À poser une fois (chores.installChores) : le but, les deux gestes, la parole. Sans effet la deuxième fois.
export function installMarket(s) {
  if (!chooseGoal.more.includes(market)) chooseGoal.more.push(market);
  runStep.more.shop = shop; runStep.more.stow = stow; // shop.sold(s, vendeur, took) : ce qui part de son étal (stall_life.js)
  mindLine.chain(line);
  return s;
}
