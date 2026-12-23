// www/src/textile_talk.js — Le héros chez le tailleur, le tisserand et le teinturier (pur) : voir ce qui pend à l'étagère et l'acheter,
// commander un habit (coupe, étoffe, teinture : le tailleur ne propose que ce que le bourg sait teindre), venir le chercher, vendre un habit
// cousu soi-même ; faire reteindre ce qu'on porte ; vendre laine, lin et fil au tisserand. Mêmes prix, même stock d'étoffe et même carnet
// que pour les habitants (textile_day.js). Branché sur interact_npc comme les autres : { only, list }, puis un choix « tx:… ».
import { getNpc, setNpc, hash2D } from './state.js';
import { transientOf } from './climate.js';
import { tradeOf } from './livelihood.js';
import { townTake, townPay, stockOf } from './economy.js';
import { personOf } from './npc_names.js';
import { voiced } from './voice.js';
import { haggle } from './knack_jobs.js';
import { knackUse, KN } from './knack.js';
import { socialChoose } from './interact_social.js';
import { CUTS, WEAVES, DYES, garb, wearing, putOn, wornOf } from './textile.js';
import { shopOf, priceOf, order, deliver, dyesOf, TXD } from './textile_day.js';
import { bookLine, tomorrow } from './textile_lines.js';
import { coins } from './barter_lines.js';

const N = {}, NONE = Object.freeze({ only: false, list: [] }), PLACE = { over: 'Un habit', head: 'Une coiffe', cape: 'De quoi couvrir mes épaules' };
const RAW = { wool: ['un ballot de laine', 1, 3], flax: ['une botte de lin', 1, 3], thread: ['une bobine de fil', 0.25, 1] }; // ce qu'achète le tisserand : [mot, étoffe qu'il en tire, prix]
const TINT = { 0: 3, 1: 6, 2: 14 }, purse = (s, i) => getNpc(s, i, N).copper | 0, low = (t) => t[0].toLowerCase() + t.slice(1);
const draft = (s) => { const T = transientOf(s); return T.txq || (T.txq = {}); };
const cost = (s, i, id, code) => Math.max(2, Math.round(priceOf(s, id, code).all * haggle(s, s.playerIdx, i) * socialChoose.price(s, i)));
const mine = (s, i) => shopOf(s, i).o.find((o) => o[0] === s.playerIdx);
const cloths = (s) => { const e = s.ext[s.playerIdx], v = e.inv || {}; return Object.keys(v).filter((k) => v[k] > 0 && k.startsWith('cl_') && garb(k.slice(3))); };
const resale = (s, id, code) => Math.max(1, Math.round(priceOf(s, id, code).all * 0.55));
const seller = (s, i) => { const e = s.ext[i]; return e && e.town !== undefined && e.tx && tradeOf(s, i) === e.tx && shopOf(s, e.town) ? e.tx : ''; };

export function textileChoices(s, i, mode = 'root') {
  const t = s.playerIdx < 0 ? '' : seller(s, i), me = s.playerIdx; if (!t || !/^(root|tx)/.test(mode)) return NONE;
  const id = s.ext[i].town, X = shopOf(s, id), cu = purse(s, me), end = { k: 'tx:end', label: 'Rien de plus.' }, Q = draft(s);
  if (mode === 'root') {
    if (t === 'tailor') { const o = mine(s, id); return { only: false, list: [o && o[2] <= 0 ? { k: 'tx:get', label: `Mon habit est prêt ? — ${o[4]} c`, off: cu < o[4], fam: 'now' } : null, { k: 'tx:shop', label: 'Montre-moi tes habits.' }, o ? null : { k: 'tx:new', label: 'Couds-moi un habit.' }].filter(Boolean) }; }
    return { only: false, list: [t === 'dyer' ? { k: 'tx:dye', label: 'Teins-moi un habit.' } : { k: 'tx:raw', label: 'Tu achètes la laine, le lin ?' }] };
  }
  if (mode === 'tx-shop') return { only: true, list: [...new Set(X.r)].slice(0, 5).map((c) => ({ k: 'tx:b:' + c, label: `${garb(c).label} — ${cost(s, i, id, c)} c`, off: cu < cost(s, i, id, c) }))
    .concat(cloths(s).filter((k) => !wearing(s.ext[me], k)).slice(0, 3).map((k) => ({ k: 'tx:v:' + k.slice(3), label: `Te vendre : ${low(garb(k.slice(3)).label)} — ${resale(s, id, k.slice(3))} c`, off: purse(s, i) < resale(s, id, k.slice(3)) }))).concat(end) };
  if (mode === 'tx-raw') { const v = s.ext[me].inv || {}; return { only: true, list: Object.keys(RAW).filter((k) => v[k] > 0).map((k) => ({ k: 'tx:r:' + k, label: `Te vendre ${RAW[k][0]} — ${RAW[k][2]} c`, off: purse(s, i) < RAW[k][2] })).concat(end) }; }
  if (mode === 'tx-place') return { only: true, list: Object.keys(PLACE).map((p) => ({ k: 'tx:p:' + p, label: PLACE[p] })).concat(end) };
  if (mode === 'tx-cut') { const sx = personOf(s, me).sex | 0; return { only: true, list: Object.keys(CUTS).filter((c) => CUTS[c][1] === Q.p && (CUTS[c][4] < 0 || CUTS[c][4] === sx)).map((c) => ({ k: 'tx:c:' + c, label: `${CUTS[c][2]} — dès ${cost(s, i, id, c + '00')} c` })).concat({ k: 'tx:new', label: 'Autre chose.' }) }; }
  if (mode === 'tx-weave') return { only: true, list: WEAVES.map((w, k) => ({ k: 'tx:w:' + k, label: `De ${w[0]} — ${cost(s, i, id, Q.c + k + '0')} c` })).concat({ k: 'tx:new', label: 'Autre chose.' }) };
  if (mode === 'tx-dye' || mode === 'tx-tint') {
    const D = dyesOf(s, id), tint = mode === 'tx-tint', code = (d) => (tint ? Q.t.slice(0, 2) + d : Q.c + Q.w + d), pay = (d) => (tint ? TINT[DYES[d][2]] : cost(s, i, id, code(d)));
    return { only: true, list: (tint ? D.filter((d) => d !== Q.t[2] && d !== '0') : ['0', ...D.filter((d) => d !== '0')]).slice(0, 7).map((d) => ({ k: (tint ? 'tx:n:' : 'tx:d:') + d, label: `${DYES[d][0][0].toUpperCase() + DYES[d][0].slice(1)} — ${pay(d)} c`, off: cu < pay(d) })).concat(tint ? end : { k: 'tx:new', label: 'Autre chose.' }) };
  }
  if (mode === 'tx-which') return { only: true, list: cloths(s).slice(0, 6).map((k) => ({ k: 'tx:g:' + k.slice(3), label: garb(k.slice(3)).label })).concat(end) };
  return NONE;
}
// Réponse au choix k (« tx:… »), ou null si ce n'est pas un choix d'ici.
export function textileChoose(s, i, k) {
  if (!k.startsWith('tx:')) return null; const t = seller(s, i); if (!t) return { text: 'L\'atelier est fermé.', mode: 'root' };
  const me = s.playerIdx, id = s.ext[i].town, X = shopOf(s, id), Q = draft(s), [, act, a] = k.split(':'), h = hash2D(i, s.day * 24 + (s.minute / 60 | 0), k.length * 7) >>> 0, say = (x, mode) => ({ text: voiced(s, i, x, h), mode }), e = s.ext[me], v = e.inv || (e.inv = {});
  const pay = (c, from, to, share = 1) => { const w = Math.round(c * share); setNpc(s, from, { copper: purse(s, from) - c }); setNpc(s, to, { copper: purse(s, to) + w }); if (w < c) townPay(s, id, c - w); };
  const hand = (from, to, key, kind, c) => s.events.push({ t: 'coin', idx: from === i ? me : i, n: c, tick: s.tick }, { t: 'hand', idx: i, from, to, k: kind, key, pay: 1, tick: s.tick });
  if (act === 'end') return { text: 'Autre chose ?', mode: 'root' };
  if (act === 'shop') return say(X.r.length ? 'Regarde, touche : c\'est cousu ici, avec l\'étoffe d\'ici.' : 'L\'étagère est vide, tout part sur commande. ' + bookLine(s, X.o.filter((o) => o[2] > 0).length, stockOf(s, id, 'cloth')), 'tx-shop');
  if (act === 'raw') return say(Object.keys(RAW).some((x) => v[x] > 0) ? 'Toujours. Montre.' : 'Toujours : apporte-moi de la laine, du lin ou du fil, je paie comptant.', 'tx-raw');
  if (act === 'dye') return cloths(s).length ? say('Lequel ?', 'tx-which') : say('Apporte-moi un habit d\'étoffe. Le cuir et le fer, je n\'y touche pas.', 'root');
  if (act === 'new') { Q.p = Q.c = Q.w = ''; return mine(s, id) ? say('Une chose à la fois : ta commande est sur l\'établi.', 'root') : say('Qu\'est-ce qu\'il te faut ? ' + bookLine(s, X.o.filter((o) => o[2] > 0).length, stockOf(s, id, 'cloth')), 'tx-place'); }
  if (act === 'p' && PLACE[a]) { Q.p = a; return say('Quelle coupe ?', 'tx-cut'); }
  if (act === 'c' && CUTS[a]) { Q.c = a; return say('La toile est légère, la laine tient chaud, le drap dure et se remarque.', 'tx-weave'); }
  if (act === 'w' && Q.c && WEAVES[+a]) { Q.w = a; return say(dyesOf(s, id).some((d) => DYES[d][2]) ? 'Et la couleur ? Voilà ce que notre teinturier sait faire.' : 'Et la couleur ? Sans teinturier, je n\'ai que ce que donnent l\'écorce et la noix.', 'tx-dye'); }
  if (act === 'd' && Q.c && Q.w) { const code = Q.c + Q.w + a, c = cost(s, i, id, code), o = garb(code) && order(s, id, me, code, c); return o ? say(`Lève les bras… Bien. ${garb(code).label}, ${coins(c)} quand tu viendras ${garb(code).fem ? 'la' : 'le'} chercher. ${tomorrow(o[2])}`, 'root') : say('J\'ai déjà trop d\'ouvrage. Repasse demain.', 'root'); }
  if (act === 'g' && cloths(s).includes('cl_' + a)) { Q.t = a; return say('De quelle couleur le veux-tu ?', 'tx-tint'); }
  if (act === 'n' && Q.t && v['cl_' + Q.t] > 0 && DYES[a]) {
    const c = TINT[DYES[a][2]], from = 'cl_' + Q.t, on = wearing(e, from), code = Q.t.slice(0, 2) + a; if (purse(s, me) < c) return say('Il te manque des sous.', 'root'); if (DYES[a][2] && X.b < 1) return say('Ma cuve est épuisée. Reviens demain, le bain aura repris.', 'root');
    const day = on ? wornOf(e, true)[garb(code).at].day : s.day; pay(c, me, i, 0.5); if (DYES[a][2]) X.b = Math.max(0, X.b - 1); if (--v[from] <= 0) delete v[from]; v['cl_' + code] = (v['cl_' + code] | 0) + 1; if (on) putOn(e, code, day);
    hand(i, me, 'cl_' + code, 'buy', c); s.events.push({ t: 'equip', idx: me, slot: 'cloth', key: 'cl_' + code, tick: s.tick }); return say(`Et voilà : ${low(garb(code).label)}. Ne le lave pas avant trois jours.`, 'root');
  }
  if (act === 'get') { const o = mine(s, id); if (!o || o[2] > 0) return say('Pas encore. Repasse demain.', 'root'); if (purse(s, me) < o[4]) return say(`C'est ${coins(o[4])}. Je te le garde quelques jours.`, 'root'); deliver(s, id, o); hand(i, me, 'cl_' + o[1], 'buy', o[4]); return say(`${garb(o[1]).label}. Enfile, que je voie les épaules.`, 'root'); }
  if (act === 'b' && X.r.includes(a)) { const c = cost(s, i, id, a); if (purse(s, me) < c) return say('Il te manque des sous.', 'tx-shop'); X.r.splice(X.r.indexOf(a), 1); pay(c, me, i, 0.35); v['cl_' + a] = (v['cl_' + a] | 0) + 1; knackUse(s, me, 'haggle', KN.pts.trade); hand(i, me, 'cl_' + a, 'buy', c); return say('Il est à toi. Il te va mieux qu\'à moi.', 'tx-shop'); }
  if (act === 'v' && v['cl_' + a] > 0) { const hot = socialChoose.hot(s, i, 'cl_' + a), c = resale(s, id, a); if (hot) return { text: hot, mode: 'root' }; if (purse(s, i) < c) return say('Je n\'ai plus de quoi te payer.', 'tx-shop'); if (--v['cl_' + a] <= 0) delete v['cl_' + a]; pay(c, i, me); if (X.r.length < TXD.shelf * 2) X.r.push(a); else townTake(s, id, 'cloth', -garb(a).units / 2); hand(me, i, 'cl_' + a, 'sell', c); return say('Jolies coutures. Je le revendrai.', 'tx-shop'); }
  if (act === 'r' && RAW[a] && v[a] > 0) { const c = RAW[a][2]; if (purse(s, i) < c) return say('Plus un sou aujourd\'hui.', 'root'); if (--v[a] <= 0) delete v[a]; pay(c, i, me); X.y = Math.min(TXD.yarn * 1.5, Math.round((X.y + RAW[a][1]) * 10) / 10); hand(me, i, a, 'sell', c); return say('Belle qualité. J\'en ferai de l\'étoffe dès ce soir.', 'tx-raw'); }
  return say('Plus maintenant, non.', 'root');
}
