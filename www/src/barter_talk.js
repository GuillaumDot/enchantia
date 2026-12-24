// www/src/barter_talk.js — Troquer avec un habitant (pur, 0 DOM/Three/aléa) : le héros demande à n'importe qui ce qu'il a de trop et ce
// qu'il cherche, et fait affaire aux mêmes règles que les habitants entre eux (barter.js) : troc, achat, vente, outil emprunté ou prêté,
// pain donné à qui a faim. Un outil emprunté se rend ; gardé trop longtemps, le bourg le saura. Celui à qui le héros prête le lui rapporte
// (barter_goals.js). « Qui vend quoi, par ici ? » : ce qu'il a vu et entendu (barter_tips.js), et le logis de l'intéressé sur la carte.
// Branché sur interact_npc comme les autres fournisseurs : { only, list }, puis un choix 'bt:…'.
import { getNpc, hash2D } from './state.js';
import { transientOf } from './climate.js';
import { affOf } from './mind_will.js';
import { haggle } from './knack_jobs.js';
import { knackUse, KN } from './knack.js';
import { personOf } from './npc_names.js';
import { npcRole } from './npc_look.js';
import { voiced } from './voice.js';
import { tellOf } from './reserve.js';
import { homeAt } from './quest_home.js';
import { addMapPin } from './explore.js';
import { npcChoose } from './interact_npc.js';
import { socialChoose } from './interact_social.js';
import { BARTER, askPrice, dealOf, doDeal, loansOf, repay } from './barter.js';
import { NEED, wordsOf, wantsOf, spareOf, meets, worth, trader, isFood, isTool } from './barter_need.js';
import { tipsOf, priceGap } from './barter_tips.js';
import { some, your, count, coins, tipLines } from './barter_lines.js';
import { whyNot, refuseLine, said } from './refuse.js';

const N = {}, NONE = Object.freeze({ only: false, list: [] }), ANY = Object.freeze({ k: 'food', n: 1, w: 10 }), MOST = 3;
const cap = (t) => t[0].toUpperCase() + t.slice(1), purse = (s, i) => getNpc(s, i, N).copper | 0;
const its = (k) => your(k).replace(/^t/, 's'), my = (k) => your(k).replace(/^t/, 'm'); // « sa serpe », « ma pioche »

// Ce que le héros peut céder : son sac, moins ce qu'il porte, loue ou a emprunté : [[objet, n]].
export function heroSpare(s) {
  const e = s.ext[s.playerIdx] || {}, inv = e.inv || {}, worn = new Set(Object.values(e.gear || {})), out = [];
  for (const k in inv) { if (!wordsOf(k)) continue; const q = inv[k] - (worn.has(k) ? 1 : 0) - (e.lz && e.lz[k] !== undefined ? 1 : 0) - (e.ln || []).reduce((a, r) => a + (r[2] === k ? r[3] : 0), 0); if (q > 0) out.push([k, q]); }
  return out.sort((a, b) => worth(s, s.playerIdx, b[0]) - worth(s, s.playerIdx, a[0]));
}
const buyAt = (s, i, k, n = 1) => Math.max(1, Math.round(askPrice(s, i, s.playerIdx, k, n) * socialChoose.price(s, i))); // l'accueil du bourg compte
const shopOf = (s, i) => !!npcChoose.market.STOCK[npcRole(getNpc(s, i, N), s.ext[i])]; // un marchand, une échoppe : ses prix à lui
const sellAt = (s, i, k, w = 0, n = 1) => { const v = Math.max(1, Math.round(worth(s, i, k) * haggle(s, i, s.playerIdx) * (0.85 + affOf(s, i, s.playerIdx) / 500 + w / 400) * n)); return shopOf(s, i) ? Math.min(v, npcChoose.market.buyPrice(s, i, k) * n) : v; }; // jamais plus que ce qu'il en demande lui-même
const pitchAt = (s, i, k) => (shopOf(s, i) ? npcChoose.market.sellPrice(s, i, k) : sellAt(s, i, k)); // ce qu'il n'a pas demandé : au prix où une échoppe rachète
const canLend = (s, x, y) => affOf(s, x, y) >= BARTER.friend && ((s.ext[y] || {}).ln || []).length < BARTER.loans && !(dealOf.trust && !dealOf.trust(s, x, y));

// Les affaires possibles là, tout de suite : [{ k, label, off? }] (trocs, dons, prêts, achats, ventes).
function offers(s, i) {
  const me = s.playerIdx, L = spareOf(s, i), W = wantsOf(s, i).filter((w) => !w.swap), mine = heroSpare(s), out = [], shop = shopOf(s, i);
  let c = 0; for (const [k, q] of L) {
    if (c >= MOST || isTool(k)) continue;
    for (const w of [...W, ANY]) {
      const F = mine.filter((x) => x[0] !== k), m = w === ANY ? F.find((x) => isFood(x[0])) : meets(s, i, w, F); if (!m || isTool(m[0])) continue;
      const z = askPrice.swap(Math.min(q, 2), buyAt(s, i, k), Math.min(m[1], 4), sellAt(s, i, m[0], w.w)); if (!z) continue;
      out.push({ k: `bt:x:${k}:${z.a}:${m[0]}:${z.b}`, label: `Troquer ${count(m[0], z.b)} contre ${count(k, z.a)}` }); c++; break;
    }
  }
  for (const w of W) { const m = w.w >= NEED.urgent && meets(s, i, w, mine); if (m) out.push({ k: 'bt:d:' + m[0], label: `Lui donner ${count(m[0])}` }); }
  const tl = L.find((x) => isTool(x[0])); if (tl && canLend(s, i, me)) out.push({ k: 'bt:e:' + tl[0], label: `Emprunter ${its(tl[0])}` });
  for (const w of W) if (isTool(w.k) && mine.some((x) => x[0] === w.k) && ((s.ext[i].ln || []).length < BARTER.loans)) out.push({ k: 'bt:p:' + w.k, label: `Lui prêter ${my(w.k)}` });
  if (shop) out.push({ k: 'trade', label: 'Voir ce que tu vends' }); else for (const [k] of L.slice(0, npcChoose.wares && npcChoose.wares(s, i) ? MOST * 2 : MOST)) out.push({ k: 'bt:b:' + k, label: `Acheter ${count(k)} — ${buyAt(s, i, k)} c`, off: purse(s, me) < buyAt(s, i, k) });
  const sold = new Set(); for (const w of W) { const m = meets(s, i, w, mine); if (!m || sold.has(m[0]) || sold.size >= MOST) continue; sold.add(m[0]); const p = sellAt(s, i, m[0], w.w); out.push({ k: 'bt:v:' + m[0], label: `Lui vendre ${count(m[0])} — ${p} c`, off: purse(s, i) < p }); }
  if (mine.length) out.push({ k: 'bt:o', label: 'Te proposer autre chose' });
  return out;
}
// Ce que le héros lui propose sans qu'il l'ait demandé : à lui d'en vouloir ou non (refuse.js) ; ce qu'il a refusé reste grisé jusqu'au soir.
const PITCH = 6, pitch = (s, i) => heroSpare(s).slice(0, PITCH).map(([k]) => { const no = said(s, i, k), p = pitchAt(s, i, k); return { k: 'bt:o:' + k, label: `${cap(count(k))} — ${no ? 'non merci' : p + ' c'}`, off: no || purse(s, i) < p }; });
// Les choix du dialogue avec i : à la racine (demander, rendre, réclamer), ou les affaires (mode 'barter').
export function barterChoices(s, i, mode = 'root') {
  const me = s.playerIdx; if (me < 0) return NONE;
  if (mode === 'barter') return { only: true, list: offers(s, i).concat({ k: 'bt:end', label: 'Rien de plus.' }) };
  if (mode === 'pitch') return { only: true, list: pitch(s, i).concat({ k: 'bt:end', label: 'Rien de plus.' }) };
  if (mode !== 'root') return NONE;
  const list = [];
  for (const r of loansOf(s, me)) if (r[0] === i) list.push({ k: 'bt:r:' + r[2], label: `Te rendre ${r[2] === 'copper' ? 'tes ' + coins(r[3]) : your(r[2])}`, fam: 'now' });
  for (const r of loansOf(s, i)) if (r[0] === me) list.push({ k: 'bt:c:' + r[2], label: `Rends-moi ${my(r[2])}.` });
  if (trader(s, i)) list.push(...(shopOf(s, i) ? [] : [{ k: 'bt:ask', label: 'Tu as quelque chose à échanger ?' }]), { k: 'bt:tip', label: 'Qui vend quoi, par ici ?' });
  return { only: false, list };
}

const listOf = (L) => (L.length > 1 ? L.slice(0, -1).join(', ') + ' et ' + L[L.length - 1] : L[0]);
function intro(s, i) { // ce qu'il a de trop, ce qu'il cherche
  const L = spareOf(s, i).slice(0, MOST).map(([k, q]) => count(k, Math.min(q, 16))), W = [...new Set(wantsOf(s, i).filter((w) => !w.swap).slice(0, 2).map((w) => some(w.k)))];
  return (L.length ? `J'ai ${listOf(L)} de trop. ` : '') + (W.length ? `${L.length ? 'Et je' : 'Je'} cherche ${listOf(W)}.` : L.length ? 'Fais-moi une offre.' : '');
}
// Ce qu'il sait d'utile au héros : d'abord qui cherche ce que le héros a en sac, puis qui a quoi, le prix d'ailleurs, le mauvais payeur.
function tip(s, i, h) {
  const have = heroSpare(s), J = (x) => x.j !== s.playerIdx && x.j !== i, L = tipsOf(s, i), mine = (x) => have.some(([k]) => meets(s, x.j, { k: x.k }, [[k, 1]]));
  const A = [...L.filter((x) => x.t === 'need' && J(x) && mine(x)), ...L.filter((x) => x.t === 'has' && J(x)), ...L.filter((x) => x.t === 'need' && J(x) && !mine(x))];
  if (tellOf(s, i, 'others').v === 'tell') A.push(...L.filter((x) => x.t === 'debt' && J(x)));
  const g = priceGap(s, i, h); if (g) A.push({ t: 'price', x: g });
  if (!A.length) return 'Rien que tu ne saches déjà. Repasse un jour de marché.';
  const T = transientOf(s), M = T.bq || (T.bq = {}), x = A[(M[i] = ((M[i] ?? -1) + 1)) % A.length]; // chaque question en tire un autre
  if (x.t === 'price') return tipLines(s, { kind: 'price', a: i, b: i, j: -1, k: x.x.k, town: x.x.town, r: x.x.r, up: x.x.up }, h).line;
  if (x.t === 'debt') return tipLines(s, { kind: 'debt', a: i, b: i, j: x.j, k: x.k, own: x.via < 0 }, h).line;
  const nm = personOf(s, x.j).first, at = homeAt(s, x.j); let end = '';
  if (at) { if (!(s.pins || []).some((p) => p.x === at[0] && p.y === at[1])) addMapPin(s, at[0], at[1], 0, 'Chez ' + nm); end = ' (marqué sur ta carte)'; }
  return (x.t === 'need' ? `${nm} cherche ${some(x.k)}.${mine(x) ? ' Tu en as, je crois ?' : ''}` : `${nm} a ${some(x.k)} de trop. Va voir de ma part.`) + end;
}
const YES = ['Marché conclu.', 'Tope là.', 'Affaire faite.', 'Ça me va.'];
const warm = (s, i, d) => { const e = s.ext[i]; e.op = Math.max(-100, Math.min(100, (e.op | 0) + d)); };

function propose(s, i, k, h, say) { // il prend, au prix du voisin, ou il dit pourquoi pas
  const me = s.playerIdx, p = pitchAt(s, i, k), how = shopOf(s, i) ? 'buy' : 'offer', hot = socialChoose.hot(s, i, k); if (hot) return { text: hot, mode: 'root' };
  if (!heroSpare(s).some((x) => x[0] === k) || purse(s, i) < p) return say('Plus maintenant, non.', 'pitch');
  const why = said(s, i, k) ? 'idle' : whyNot(s, i, k, how); if (why) { said.no(s, i, k); s.events.push({ t: 'refuse', a: me, b: i, what: 'offer', k, why, tick: s.tick }); return say(refuseLine(s, i, k, why, h, how), 'pitch'); }
  doDeal(s, { v: 'sell', x: me, y: i, k, n: 1, c: p, w: 0 }); knackUse(s, me, 'haggle', KN.pts.trade); return say(`Va pour ${coins(p)}. ${YES[h % YES.length]}`, 'pitch');
}
// Réponse au choix k ('bt:…'), ou null si ce n'est pas un choix d'ici.
export function barterChoose(s, i, k) {
  if (!k.startsWith('bt:')) return null;
  const me = s.playerIdx, [, act, key, n1, key2, n2] = k.split(':'), h = hash2D(i, s.day * 24 + (s.minute / 60 | 0), k.length * 7) >>> 0, say = (t, mode = 'barter') => ({ text: voiced(s, i, cap(t), h), mode });
  if (act === 'end') return { text: 'Autre chose ?', mode: 'root' };
  if (act === 'r') { const r = loansOf(s, me).find((x) => x[0] === i && x[2] === key); return say(r && repay(s, me, r) ? 'Merci. Je savais que je pouvais compter sur toi.' : 'Tu ne l\'as pas sur toi.', 'root'); }
  if (act === 'c') { const r = loansOf(s, i).find((x) => x[0] === me && x[2] === key); return say(r && repay(s, i, r) ? 'Tiens, et merci encore.' : 'Je ne l\'ai plus… Je suis désolé.', 'root'); }
  if (affOf(s, i, me) <= BARTER.foe) return say('Avec toi ? Passe ton chemin.', 'root');
  if (act === 'tip') return say(tip(s, i, h), 'root');
  if (act === 'ask') { const t = intro(s, i); return t ? say(t) : say('Rien à échanger aujourd\'hui, et il ne me manque rien.', heroSpare(s).length ? 'barter' : 'root'); }
  if (act === 'o') return key ? propose(s, i, key, h, say) : say('Montre toujours.', 'pitch');
  const c = offers(s, i).find((x) => x.k === k); if (!c || c.off) return say('Plus maintenant, non.'); // la journée a passé, ou la bourse est vide
  const hot = /^[xvd]$/.test(act) && socialChoose.hot(s, i, act === 'x' ? key2 : key); if (hot) return { text: hot, mode: 'root' }; // butin volé ici : reconnu
  const W = wantsOf(s, i).filter((w) => !w.swap), w = (W.find((x) => meets(s, i, x, [[key, 1]])) || { w: 0 }).w;
  if (act === 'x') { doDeal(s, { v: 'swap', x: i, y: me, k: key, n: +n1, k2: key2, n2: +n2, w: 0 }); knackUse(s, me, 'haggle', KN.pts.trade); return say(YES[h % YES.length]); }
  if (act === 'b') { const p = buyAt(s, i, key); doDeal(s, { v: 'sell', x: i, y: me, k: key, n: 1, c: p, w: 0 }); knackUse(s, me, 'haggle', KN.pts.trade); return say(`${count(key)} pour ${coins(p)}. ${YES[h % YES.length]}`); }
  if (act === 'v') { const p = sellAt(s, i, key, w); doDeal(s, { v: 'sell', x: me, y: i, k: key, n: 1, c: p, w }); knackUse(s, me, 'haggle', KN.pts.trade); return say(`${coins(p)}, tiens. J'en cherchais, justement.`); }
  if (act === 'e') { doDeal(s, { v: 'lend', x: i, y: me, k: key, n: 1, w: 0 }); return say('Prends, mais rapporte-moi ça dans la semaine. On parle, ici.'); }
  if (act === 'p') { doDeal(s, { v: 'lend', x: me, y: i, k: key, n: 1, w }); warm(s, i, 4); return say('Vrai ? Je te rapporte ça dès que l\'ouvrage est fait.'); }
  doDeal(s, { v: 'gift', x: me, y: i, k: key, n: 1, w }); warm(s, i, 6); return say('Je ne l\'oublierai pas. Merci.');
}
barterChoose.price = { shopOf, buyAt, sellAt, pitchAt }; // les mêmes prix à la balance (trade_deal.js)
