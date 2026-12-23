// www/src/stall_goods.js — Ce qu'il y a sur le comptoir (pur, 0 DOM/Three/aléa). Rien de peint : l'étal montre ce que son vendeur a
// vraiment à vendre. Chez le marchand, ce qu'il a sorti le matin des réserves du bourg (interact_npc.shop : pain, étoffes, outils ; ici
// poisson et viande) et ce qu'il a racheté dans la journée ; chez celui qui vend sa part, ce qu'il a de trop (barter_need.spareOf).
// Chaque vente en retire. Un foyer qui fait ses vivres (market_trip.buyFood) est servi sur l'étal, le bourg rend l'équivalent ; quand il
// en manque, le marchand rachète au bourg de quoi regarnir, au prix de gros, tant que les réserves le permettent.
//   waresOf(s, id)   { who, shop, L: [[objet, n], …], d } du plus fourni au moins fourni (d change avec le contenu), ou null : personne
// État transitoire : s.wt.stF = Map étal -> { t: dernière minute où il a regarni, k: { objet: unités dues par le bourg } }.
import { getNpc, setNpc } from './state.js';
import { transientOf } from './climate.js';
import { townOf, townPay, townTake, stockShop, marketReport, GOODS } from './economy.js';
import { npcChoose } from './interact_npc.js';
import { spareOf, worth } from './barter_need.js';
import { keeperAt } from './stall_keep.js';
import { stallAt } from './stall_site.js';

const N = {};
// fresh : vivres frais sortis chaque matin ; again : minutes avant d'en ressortir un ; keep : unités de chaque bien laissées au bourg par
// objet sorti ; gross : prix de gros (part de la valeur) ; purse : cuivres gardés ; most : sortes d'objets montrées
export const WARES = Object.freeze({ fresh: { fish: 4, meat: 3 }, again: 10, keep: 3, gross: 0.65, purse: 6, most: 8 });
const HIDE = /^(copper|key|deed|letter|book|note|map|quest)/, NONE = Object.freeze({});
const inv = (s, i) => (s.ext[i] || NONE).inv || NONE, now = (s) => s.day * 1440 + (s.minute | 0);
const book = (s, id) => { const T = transientOf(s), M = T.stF || (T.stF = new Map()); let F = M.get(id); if (!F) M.set(id, F = { t: 0, k: {} }); return F; };
const goods = (s, t, k) => { const w = townOf(s, t), g = GOODS.indexOf(marketReport.item(k)); return w && g >= 0 ? w.g[g] / marketReport.units(k) : 0; }; // combien de k les réserves du bourg donneraient

// Le marchand i déballe (une fois par jour) : son étal, puis les vivres frais si le bourg en a de reste.
function unpack(s, i, id) {
  const e = s.ext[i], first = e.shopDay !== s.day; npcChoose.market.shop(s, i); if (!first || e.shopDay !== s.day) return;
  const S = stallAt(s, id); if (!S) return; book(s, id).t = now(s);
  for (const k in WARES.fresh) { const n = Math.min(WARES.fresh[k], Math.floor(goods(s, S.t, k) / WARES.keep)); if (n > 0) stockShop(s, i, { [k]: n }); }
}
const sig = (o) => { let d = 0; for (const k in o) d = (d * 33 + (o[k] | 0) * 7 + k.length * 31 + k.charCodeAt(0)) | 0; return d; };
export function waresOf(s, id) {
  const i = keeperAt(s, id); if (i < 0) return null; const shop = keeperAt.shop(s, id); if (shop) unpack(s, i, id);
  const T = transientOf(s), C = T.stV || (T.stV = new Map()), v = inv(s, i), d = sig(v), at = now(s) >> 2, c = C.get(id); if (c && c.who === i && c.d === d && c.at === at) return c; // relu : rien n'a bougé
  const L = [], seen = new Set(); for (const x of spareOf(s, i)) { L.push(x); seen.add(x[0]); }
  if (shop) for (const k in npcChoose.market.STOCK.merchant) if (!seen.has(k) && (v[k] | 0) > 0) L.push([k, v[k] | 0]); // ce qui ne se troque pas entre voisins : flèches, fil, aiguilles
  const out = { who: i, shop, at, d, L: L.filter(([k]) => !HIDE.test(k)).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)) }; C.set(id, out); return out;
}

// Un foyer a fait ses vivres chez i : took = { objet: unités prises aux réserves } ; ce qu'il y en a sur l'étal part dans son panier, et
// les réserves gardent d'autant. Rend le nombre d'objets partis du comptoir.
export function foodSold(s, id, i, took) {
  const S = stallAt(s, id), v = s.ext[i].inv, F = book(s, id); let c = 0; if (!S || !v) return 0;
  for (const g in took) {
    const k = g === 'grain' ? 'wheat' : g, u = marketReport.units(k), n = Math.min(v[k] | 0, Math.floor(took[g] / u)); if (n <= 0) continue;
    v[k] -= n; if (!v[k]) delete v[k]; townTake(s, S.t, g, -n * u); F.k[k] = (F.k[k] | 0) + n; c += n;
  }
  return c;
}
// Le marchand derrière son comptoir regarnit, un objet à la fois : d'abord ce que le bourg lui doit, sinon à ses frais. Rend l'objet ou ''.
foodSold.again = (s, id, i) => {
  const S = stallAt(s, id), F = book(s, id), v = s.ext[i].inv; if (!S || !v || now(s) - F.t < WARES.again) return ''; F.t = now(s);
  const want = { ...npcChoose.market.STOCK.merchant, ...WARES.fresh }; let best = '', bl = 1;
  for (const k in want) { const r = (v[k] | 0) / want[k]; if (r < bl && r <= 0.5 && goods(s, S.t, k) >= WARES.keep * ((v[k] | 0) + 1)) { bl = r; best = k; } }
  if (!best) return '';
  const due = F.k[best] | 0, c = due > 0 ? 0 : Math.max(1, Math.round(worth(s, i, best) * WARES.gross)), n = getNpc(s, i, N); if (c && (n.copper | 0) < c + WARES.purse) return '';
  if (!stockShop(s, i, { [best]: (v[best] | 0) + 1 })) return '';
  if (due > 0) F.k[best] = due - 1; else { setNpc(s, i, { copper: n.copper - c }); townPay(s, S.t, c); }
  return best;
};
