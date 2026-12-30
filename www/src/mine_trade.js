// www/src/mine_trade.js — Les charrettes et les mines isolées (pur, 0 DOM/Three/aléa) : la filière du minerai et du charbon. Le
// roulier qui passe à l'embranchement d'une mine y monte s'il peut revendre plus cher là où il va ce que remonte le carreau (minerai,
// charbon de la houillère), ou s'il porte ce qui manque au coron (vivres, bois d'étai, outils). Dans la cour : il vend d'abord ce
// qui manque (payé par la caisse de la mine, un peu plus cher qu'au bourg : on vient jusqu'ici), puis charge sur le tas réel du
// carreau (payé à la caisse de la mine : les gages du coron en viennent). Rien ne sort de nulle part : le tas baisse, le garde-manger
// monte. Lu par cart_halt.js (offer, haltAt, haltStep).
import { goodPrice } from './economy.js';
import { MINES } from './settle_coron.js';
import { mineState, MN, goodOf } from './mine.js';

export const MT = Object.freeze({ cheap: 0.75, dear: 1.15, take: 18, give: 8, food: 50, timber: 14, tools: 3, room: 4 });
const FOOD = [1, 2, 3, 0], r1 = (v) => Math.round(v * 10) / 10; // pain, viande, poisson, grain (economy.GOODS)
const mineAt = (t) => (t && t.kind === 'mine' ? MINES.find((m) => m.site === t.id) || null : null);
const loadOf = (c) => { let n = 0; for (const k in c.g) n += c.g[k]; return n; };

// Ce que la mine du lieu t vend à l'attelage c qui va au bourg U : [[bien, unités, prix]] (vide : rien qui se revende bien là-bas).
export function mineOffer(s, c, t, U, gain = 1.2) {
  const m = mineAt(t); if (!m || !U || (mineOffer.shut && mineOffer.shut(s, t.id))) return []; // une mine en grève ne vend plus (power_camp.js)
  const S = mineState(s, m), k = goodOf(m), p = goodPrice(s, m.tutor, k) * MT.cheap, room = 36 - loadOf(c);
  if (S[MN.heap] < MT.room || room < MT.room || goodPrice(s, U.id, k) <= p * gain || c.c < p * 2) return [];
  return [[k, Math.min(MT.take, room, Math.floor(S[MN.heap])), p]];
}
// Ce que la mine du lieu t achèterait à c : [[bien, unités, prix, case de l'état]] (vivres, bois d'étai, outils qui manquent).
export function mineWants(s, c, t) {
  const m = mineAt(t); if (!m) return [];
  const S = mineState(s, m), out = []; let purse = S[MN.purse];
  const want = (k, i, top) => { if (!(c.g[k] >= 1) || S[i] >= top) return; const p = goodPrice(s, m.tutor, k) * MT.dear, n = Math.floor(Math.min(c.g[k], top - S[i], MT.give, purse / Math.max(0.1, p))); if (n > 0) { out.push([k, n, p, i]); purse -= n * p; } };
  for (const k of FOOD) want(k, MN.food, MT.food);
  want(6, MN.timber, MT.timber); want(5, MN.timber, MT.timber); want(9, MN.tools, MT.tools); // planches, rondins, pics et pelles
  return out;
}

// Dans la cour de la mine : vendre ce qui manque, puis charger le minerai. Retourne { sold, took } (unités).
export function mineDeal(s, c, t, buy) {
  const m = mineAt(t); if (!m) return { sold: 0, took: 0 };
  const S = mineState(s, m); let sold = 0, took = 0;
  for (const [k, n, p, i] of mineWants(s, c, t)) { c.g[k] -= n; if (!(c.g[k] > 0)) delete c.g[k]; S[i] = r1(S[i] + n); S[MN.purse] = r1(S[MN.purse] - n * p); c.c += n * p; sold += n; if (mineDeal.flow) mineDeal.flow(s, c, t.id, k, -n); }
  for (const [k, n0, p] of buy) { const n = Math.min(n0, Math.floor(S[MN.heap]), Math.floor(c.c / Math.max(0.1, p))); if (n <= 0) continue; c.g[k] = (c.g[k] | 0) + n; c.c -= n * p; S[MN.heap] = r1(S[MN.heap] - n); S[MN.purse] = r1(S[MN.purse] + n * p); took += n; if (mineDeal.flow) mineDeal.flow(s, c, t.id, k, n); }
  if (sold || took) { S[MN.lone] = 0; s.events.push({ t: 'mine_cart', id: c.id, mine: m.key, sold, took, x: c.x, y: c.y, tick: s.tick }); }
  return { sold, took };
}
