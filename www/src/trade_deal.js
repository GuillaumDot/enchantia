// www/src/trade_deal.js — Le compte d'une affaire avec le héros (pur, 0 DOM/Three/aléa) : ce que l'habitant met en vente, ce que le héros
// peut céder, chacun à son prix, et la balance entre les deux. On pose ce qu'on prend et ce qu'on donne, et seule la différence se paie.
// Mêmes prix, mêmes refus et mêmes règles que « Commercer » (interact_npc.js) chez un marchand, que le troc (barter_talk.js) chez un
// voisin ; rien ici ne change le monde, sauf strike (l'affaire conclue) et refuse (il dit non, et s'en souvient jusqu'au soir).
//   shelves(s, i)          { shop, stall, his: [rang], mine: [rang] } ; rang : { k, n, p (prix d'un), tag (1 rare ici, -1 en abondance),
//                          cap (ce qu'il en prend au plus), want (il en cherche), no (raison de son refus) }
//   tally(s, i, B, V)      B = { take: { objet: n }, give: { objet: n } } -> { take, give, net, pay, short, lost, fair, nt, ng, ok }
//   strike(s, i, B)        conclut : { ok, text, T }
import { getNpc, setNpc, hash2D } from './state.js';
import { npcRole } from './npc_look.js';
import { barterTrade } from './locations.js';
import { marketValue } from './economy.js';
import { npcChoose } from './interact_npc.js';
import { socialChoose } from './interact_social.js';
import { barterChoose, barterChoices } from './barter_talk.js';
import { BARTER, doDeal } from './barter.js';
import { spareOf, wantsOf, meets, wordsOf, isTool } from './barter_need.js';
import { count, coins, some } from './barter_lines.js';
import { whyNot, refuseLine, said, REFUSE } from './refuse.js';
import { stallOf, tending } from './stall_keep.js';
import { waresOf } from './stall_goods.js';
import { kitOf } from './outfit.js';
import { isCloth, wearing } from './textile.js';
import { WEAPON_MATRIX, ARMOR_MATRIX } from './data_gear.js';
import { craftGear } from './crafting.js';
import { itemInfo } from './inventory.js'; import { isBag, wornBag } from './bags.js'; import { fitsWith } from './bag_fit.js';
import { knackUse, KN } from './knack.js';
import { knackFeat } from './knack_trial.js';
import { voiced } from './voice.js';

const N = {}, E0 = Object.freeze({});
// rare, plenty : écart au prix de référence à partir duquel on le signale ; least : valeur sous laquelle un objet ne se vend pas ;
// learn : objets qui comptent, au plus, pour le métier de marchandeur ; feat : vente d'un seul objet qui vaut épreuve ; warm : estime
// gagnée au plus quand le héros cède à perte ; work : façon du forgeron, sur le prix du métal ; metal : lingots sans prix de référence
export const DEAL = Object.freeze({ rare: 1.25, plenty: 0.8, least: 2, learn: 5, feat: 100, warm: 6, work: 1.25, metal: Object.freeze({ ingot_bronze: 7, ingot_silver: 60, ingot_starsteel: 150, leather: 5 }) });
const HIDE = /^(copper|key|deed|letter|quest)/, SHUT = /^(copper|key|deed|letter|book|note|map|quest|wr_)/; // ce que le héros ne vend pas ; ce qu'un habitant n'étale pas
const inv = (s, i) => (s.ext[i] || E0).inv || E0, purse = (s, i) => getNpc(s, i, N).copper | 0,
  value = (k) => { // une arme, une armure valent leur métal et la façon (la référence générale leur donne deux cuivres à toutes)
    const c = (WEAPON_MATRIX[k] || ARMOR_MATRIX[k]) && craftGear.cost(k); if (!c) return k.startsWith('helm_') ? (itemInfo(k).mat === 'iron' ? 15 : 4) : barterTrade.valueOf(k);
    let v = 0; for (const m in c) v += (DEAL.metal[m] ?? barterTrade.valueOf(m)) * c[m]; return Math.max(3, Math.round(v * DEAL.work));
  };
const lent = (e, k) => (e.lz && e.lz[k] !== undefined ? 1 : 0) + (e.ln || []).reduce((a, r) => a + (r[2] === k ? r[3] : 0), 0); // loué, emprunté : à rendre
const worn = (e, k) => (e.gear && Object.values(e.gear).includes(k)) || (isCloth(k) && wearing(e, k)) || (isBag(k) && wornBag(e) === k) ? 1 : 0; // le sac qu'on porte ne se vend pas (bags.js)
const tag = (s, i, k) => { const v = value(k), r = marketValue(s, i, k, v) / v; return r >= DEAL.rare ? 1 : r <= DEAL.plenty ? -1 : 0; };
const how = (shop) => (shop ? 'buy' : 'offer');

// Ce qu'il met en vente : [[objet, n]]. L'étal tel qu'on le voit ; sinon ce qu'il a de trop. Chez un marchand, aussi ce qu'on lui a déjà vendu.
function hisGoods(s, i, shop, S) {
  const v = shop ? npcChoose.market.shop(s, i) : inv(s, i), e = s.ext[i], W = S && waresOf(s, S.id), L = (W && W.who === i ? W.L : spareOf(s, i)).map((x) => [x[0], x[1]]), seen = new Set(L.map((x) => x[0]));
  if (shop) {
    const st = npcChoose.market.STOCK[npcRole(getNpc(s, i, N), e)], kit = (kitOf(s, i) || E0).inv || E0;
    for (const k in v) { const q = (v[k] | 0) - (isBag(k) && !e.nosac && !e.bg ? 0 : worn(e, k)) - lent(e, k) - (k in st ? 0 : kit[k] | 0); if (!seen.has(k) && q > 0 && (k in st || !wordsOf(k))) L.push([k, q]); }
  }
  return L.filter(([k, n]) => n > 0 && !SHUT.test(k));
}
// Combien il en prendrait encore : de quoi garnir l'étal, ou de quoi suffire à un particulier.
function capOf(s, i, k, n, shop, w) {
  const have = inv(s, i)[k] | 0, st = shop && npcChoose.market.STOCK[npcRole(getNpc(s, i, N), s.ext[i])];
  return Math.min(n, Math.max(1, w ? w.n : 0, shop ? whyNot.shelf(st, k) - have : isTool(k) ? 1 : w ? w.n : REFUSE.held - have));
}

export function shelves(s, i) {
  const me = s.playerIdx, P = barterChoose.price, M = npcChoose.market, shop = P.shopOf(s, i), S0 = stallOf(s, i), S = S0 && tending(s, i, S0) ? S0 : null, e = s.ext[me] || E0;
  const his = hisGoods(s, i, shop, S).map(([k, n]) => ({ k, n, p: shop ? M.buyPrice(s, i, k, value(k)) : P.buyAt(s, i, k), tag: tag(s, i, k) }));
  const W = wantsOf(s, i).filter((w) => !w.swap), mine = [];
  for (const k in e.inv || E0) {
    const n = (e.inv[k] | 0) - worn(e, k) - lent(e, k); if (n <= 0 || HIDE.test(k) || value(k) < (shop ? DEAL.least : 1)) continue;
    const w = W.find((x) => meets(s, i, x, [[k, 1]])) || null, base = shop ? M.sellPrice(s, i, k, value(k)) : P.sellAt(s, i, k, w ? w.w : 0), p = shop && w ? Math.max(base, P.sellAt(s, i, k, w.w)) : base;
    const no = isCloth(k) || (!shop && !wordsOf(k) && !w) ? 'useless' : whyNot(s, i, k, how(shop)) || (said(s, i, k) ? 'idle' : ''); // un habit se vend au tailleur
    mine.push({ k, n, p, tag: tag(s, i, k), want: !!w, no, cap: no ? 0 : capOf(s, i, k, n, shop, w) });
  }
  mine.sort((a, b) => !!a.no - !!b.no || b.want - a.want || b.p - a.p || (a.k < b.k ? -1 : 1));
  return { shop, stall: !!S, his, mine };
}

const sum = (L, o) => { let v = 0, n = 0; for (const r of L) { const q = o[r.k] | 0; v += r.p * q; n += q; } return [v, n]; };
// La balance : net > 0, le héros doit la différence ; net < 0, c'est l'autre. short : cuivres qui manquent au héros ; lost : ce que
// l'autre ne peut pas payer (le héros cède pour sa bourse) ; fair : entre voisins, un troc à peu près juste se fait sans l'appoint.
export function tally(s, i, B, V = shelves(s, i)) {
  const me = purse(s, s.playerIdx), him = purse(s, i), [take, nt] = sum(V.his, B.take), [give, ng] = sum(V.mine, B.give), net = take - give, T = { take, give, net, nt, ng, pay: net, short: 0, lost: 0, fair: false, ok: nt + ng > 0 };
  if (net > me) { T.fair = !V.shop && ng > 0 && give >= take * BARTER.fair; if (T.fair) T.pay = me; else { T.short = net - me; T.ok = false; } }
  if (-net > him) { T.pay = him ? -him : 0; T.lost = -net - him; if (!nt && !him) T.ok = false; } // pour rien du tout : non, ce serait un don
  return T;
}

const top = (L, o) => { let b = null; for (const r of L) if (o[r.k] > 0 && (!b || r.p * o[r.k] > b.p * o[b.k])) b = r; return b && b.k; };
const YES = ['Marché conclu.', 'Tope là.', 'Affaire faite.', 'Ça me va.'], put = (o, k, n) => { o[k] = (o[k] | 0) + n; if (!(o[k] > 0)) delete o[k]; };
function words(s, i, B, T, V, h) { // sa phrase quand l'affaire est faite : ce qui vient de changer de mains, et au prix de quoi
  const yes = YES[h % YES.length], a = top(V.his, B.take), b = top(V.mine, B.give), q = (k, o) => (wordsOf(k) ? count(k, o[k]) : null), cap = (t) => t[0].toUpperCase() + t.slice(1);
  if (T.lost) return T.pay ? `C'est tout ce que j'ai sur moi, ${coins(-T.pay)}. Je m'en souviendrai.` : 'Je te devrai bien ça. Merci.';
  if (a && b) { const x = q(b, B.give), y = q(a, B.take), one = Object.values(B.take).filter(Boolean).length + Object.values(B.give).filter(Boolean).length === 2; return (one && x && y ? `${cap(x)} contre ${y}${T.pay ? `, et ${coins(Math.abs(T.pay))} pour l'appoint` : ''}. ` : T.pay ? `Et ${coins(Math.abs(T.pay))} pour l'appoint. ` : 'On est quittes. ') + yes; }
  if (a) return (T.nt === 1 && q(a, B.take) ? `${cap(q(a, B.take))} pour ${coins(T.pay)}. ` : `Ça fait ${coins(T.pay)}. `) + yes;
  return `${cap(coins(-T.pay))}, tiens. ` + (V.mine.some((r) => r.want && B.give[r.k]) && wordsOf(b) ? `Je cherchais ${some(b)}, justement.` : yes);
}

export function strike(s, i, B) {
  const me = s.playerIdx, V = shelves(s, i), T = tally(s, i, B, V), h = hash2D(i, s.day * 1440 + (s.minute | 0), 0x7ade) >>> 0, no = (text, x = {}) => ({ ok: false, text: voiced(s, i, text, h), T, ...x });
  const his = (k) => V.his.find((r) => r.k === k), mine = (k) => V.mine.find((r) => r.k === k), tk = Object.keys(B.take).filter((k) => B.take[k] > 0), gk = Object.keys(B.give).filter((k) => B.give[k] > 0);
  if (tk.some((k) => !his(k) || his(k).n < B.take[k]) || gk.some((k) => !mine(k) || mine(k).no || mine(k).cap < B.give[k])) return no('Plus maintenant, non. Regarde ce qu\'il me reste.', { stale: true });
  if (!T.ok) return no(T.short ? `Il te manque ${coins(T.short)}.` : T.ng ? 'Je n\'ai plus un sou. Prends-moi quelque chose en échange.' : 'Alors, qu\'est-ce qui te ferait plaisir ?');
  for (const k of gk) { const hot = socialChoose.hot(s, i, k); if (hot) return { ok: false, text: hot, T, hot: k }; } // butin volé ici : reconnu
  const swap = {}; for (const k of gk) swap[k] = -B.give[k]; for (const k of tk) swap[k] = (swap[k] | 0) + B.take[k]; if (tk.length && !fitsWith(s, me, swap)) return no('Tu n\'as plus la place, ton sac déborde.', { full: true });
  const e = s.ext[i], mi = s.ext[me].inv, one = (o, L) => L.reduce((a, k) => a + o[k], 0);
  for (const k of tk) doDeal.move(s, i, me, k, B.take[k]);
  for (const k of gk) if (V.shop) { put(mi, k, -B.give[k]); put(e.inv, k, B.give[k]); } else doDeal.move(s, me, i, k, B.give[k]); // sur l'étal, prêt à être revendu ; chez un voisin, pour s'en servir
  wornBag.clear(s.ext[me]); for (const k of tk) wornBag.gain(s.ext[me], k); if (T.pay) { const c = purse(s, me), d = purse(s, i); setNpc(s, me, { copper: c - T.pay }); setNpc(s, i, { copper: d + T.pay }); s.events.push({ t: 'coin', idx: i, tick: s.tick }); }
  const a = top(V.his, B.take), b = top(V.mine, B.give);
  if (a && b) s.events.push({ t: 'barter', a: i, b: me, give: a, gn: B.take[a], take: b, tn: B.give[b], tick: s.tick });
  else s.events.push({ t: 'hand', idx: i, from: a ? i : me, to: a ? me : i, k: a ? 'buy' : 'sell', key: a || b, pay: T.pay ? 1 : 0, tick: s.tick }); // un seul geste, l'objet qui compte le plus
  knackUse(s, me, 'haggle', KN.pts.trade * Math.min(DEAL.learn, one(B.take, tk) + one(B.give, gk))); if (!T.lost && gk.some((k) => mine(k).p >= DEAL.feat)) knackFeat(s, me, 'haggle');
  if (strike.on) strike.on(s, i); // commerce avec l'ennemi d'un ami (power_hero.dealt)
  if (T.lost) e.op = Math.max(-100, Math.min(100, (e.op | 0) + Math.min(DEAL.warm, T.lost)));
  return { ok: true, text: voiced(s, i, words(s, i, B, T, V, h), h), T };
}
// Il n'en veut pas, et dit pourquoi ; ce qu'il a refusé reste refusé jusqu'au soir.
strike.refuse = (s, i, r, shop) => {
  const why = r.no || 'idle'; if (!said(s, i, r.k)) { said.no(s, i, r.k); s.events.push({ t: 'refuse', a: s.playerIdx, b: i, what: shop ? 'sale' : 'offer', k: r.k, why, tick: s.tick }); }
  return voiced(s, i, refuseLine(s, i, r.k, why, hash2D(i, r.k.length * 31 + (s.minute | 0), s.seed | 0) >>> 0, how(shop)), 7);
};
// Ce qui ne se pèse pas : prêter, emprunter, donner à qui en a besoin -> { k: choix de barter_talk, key, label }.
shelves.extra = (s, i) => barterChoices(s, i, 'barter').list.filter((c) => /^bt:[edp]:/.test(c.k)).map((c) => ({ k: c.k, key: c.k.slice(5), label: c.label }));
