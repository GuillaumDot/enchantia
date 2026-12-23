// www/src/refuse_life.js — Les refus, dans la vie de tous les jours (pur, 0 DOM/Three/aléa) : qui a sa part à vendre la propose à qui il
// croise, et l'autre décline s'il n'en veut pas ; on n'écoute pas un tuyau qu'on connaît ou dont on n'a que faire ; l'étal plein ne
// reprend plus rien ; la nouvelle d'ailleurs n'intéresse pas tout le monde ; et tout cela vaut pour le héros (vente, cadeau, embauche,
// nouvelle). Les raisons et les mots : refuse.js. Événement { t: 'refuse', a: qui propose, b: qui refuse, what: offer|tip|news|sale, k, why }.
import { getNpc, hash2D } from './state.js';
import { transientOf } from './climate.js';
import { npcChoose } from './interact_npc.js';
import { newsChoose } from './interact_news.js';
import { npcSell } from './mind_trade.js';
import { runStep } from './mind_verbs.js';
import { cross } from './npc_cross.js';
import { SETTLEMENTS } from './settlement.js';
import { aP } from './npc_story.js';
import { personOf } from './npc_names.js';
import { spareOf, shareOf, trader } from './barter_need.js';
import { tipsOf } from './barter_tips.js';
import { some, the, cry } from './barter_lines.js';
import { whyNot, refuseLine, deaf, deafNews, deafHire, said } from './refuse.js'; import { stockShop } from './economy.js';

const N = {}, J = {};
export const SPURN = Object.freeze({ again: 240, near: 4, gone: 3 }); // minutes entre deux refus de la même bouche ; cases d'où l'on répond à un crieur ; objets en trop qui partent par nuit
const clock = (s) => s.day * 1440 + (s.minute | 0), pick = (L, h) => L[(h >>> 0) % L.length], cap = (t) => t[0].toUpperCase() + t.slice(1);
const que = (nm) => (/^([AEIOUÉÈÊÎ]|Yv|Ys)/.test(nm) ? 'qu\'' : 'que ') + nm;
const calm = (s, a, b) => { const T = transientOf(s), M = T.nw2 || (T.nw2 = new Map()), now = clock(s); if (now - (M.get(a) ?? -9999) < SPURN.again || now - (M.get(b) ?? -9999) < SPURN.again) return false; M.set(a, now); M.set(b, now); return true; };
const tell = (s, a, b, k, why, what, line, h, how) => { cross.say(s, a, b, { k: 'no', line, reply: refuseLine(s, b, k, why, h >>> 4, how) }, h); s.events.push({ t: 'refuse', a, b, what, k, why, tick: s.tick }); return 1; };

// a croise b, et rien n'a changé de mains : il lui propose sa part du jour, ou lui passe un tuyau dont b n'a que faire. 1 si b a dit non.
export function spurn(s, a, b, h = 0) {
  if (!trader(s, a) || !trader(s, b)) return 0;
  for (const [x, y] of (h >>> 5) & 1 ? [[b, a], [a, b]] : [[a, b], [b, a]]) {
    const sh = shareOf(s, x), L = spareOf(s, x).filter(([k]) => sh[k] > 0); if (!L.length) continue;
    const k = L[(h >>> 8) % L.length][0], why = whyNot(s, y, k, 'offer'); if (!why || !calm(s, x, y)) continue;
    return tell(s, x, y, k, why, 'offer', pick([`${cap(some(k))}, ça te dirait ?`, `J'ai ${some(k)} à vendre. Tu en veux ?`, `Tu prendrais bien ${some(k)} ? Je te fais un prix.`], h), h, 'offer');
  }
  if ((h >>> 12) & 1) return 0;
  for (const [x, y] of [[a, b], [b, a]]) {
    const q = tipsOf(s, x).find((t) => (t.t === 'has' || t.t === 'need') && t.j !== y && t.j !== s.playerIdx); if (!q) continue;
    const why = deaf(s, y, q); if (!why || !calm(s, x, y)) continue; const nm = personOf(s, q.j).first, w = q.k === 'food' ? 'de quoi manger' : some(q.k);
    return tell(s, x, y, q.k, why, 'tip', q.t === 'has' ? `Tu sais ${que(nm)} a ${w} de trop ?` : `Tu sais ${que(nm)} cherche ${w} ?`, h, 'offer');
  }
  return 0;
}
// Le vendeur i crie k ; quelqu'un qui passe tout près et n'en veut pas le lui dit. Rend l'indice de qui a répondu, ou -1.
export function hawk(s, i, k, h = 0) {
  const n = getNpc(s, i, N), x = n.gridX, y = n.gridY;
  for (let j = 0; j < s.npcCount; j++) {
    if (j === i || j === s.playerIdx) continue; const o = getNpc(s, j, J); if (Math.max(Math.abs(o.gridX - x), Math.abs(o.gridY - y)) > SPURN.near || (s.mind && s.mind[j]) || !trader(s, j)) continue;
    const r = s.rt && s.rt[j]; if (!r || r.in || r.halt || /^(sleep|busy|serve|drill|haul)$/.test(r.act || '')) continue;
    const why = whyNot(s, j, k, 'offer'); if (!why || !calm(s, i, j)) continue;
    tell(s, i, j, k, why, 'offer', cry(k, h), h, 'offer'); return j;
  }
  return -1;
}

// --- face au héros ---
const H = (s, i, k) => hash2D(i, k.length * 31 + (s.minute | 0), s.seed | 0) >>> 0;
const hero = {
  sell(s, i, k) { const why = whyNot(s, i, k, 'buy'); if (!why) return ''; said.no(s, i, k); s.events.push({ t: 'refuse', a: s.playerIdx, b: i, what: 'sale', k, why, tick: s.tick }); return refuseLine(s, i, k, why, H(s, i, k), 'buy'); },
  off: (s, i, k) => said(s, i, k),
  clear(s, i, st) { const v = s.ext[i].inv; for (const k in v) if (v[k] >= whyNot.shelf(st, k) && !/^(arrow|bolt)$/.test(k)) { stockShop(s, i, { [k]: 2 }); if (v[k] >= whyNot.shelf(st, k)) v[k] -= SPURN.gone; } }, // chaque nuit, ce dont une échoppe déborde s'écoule : au bourg, sinon par les colporteurs ; elle en reprendra
  gift(s, i, L) { let no = ''; for (const k of L) { const why = whyNot(s, i, k, 'gift'); if (!why) return { k }; no = no || refuseLine(s, i, k, why, H(s, i, k)); } return { k: '', no }; }, // le premier présent qui lui plaît, sinon pourquoi pas
  hire(s, i, pay) { const why = deafHire(s, i, pay); return why ? refuseLine(s, i, '', why, H(s, i, 'hire')) : ''; }
};
// La nouvelle t dite à i par le héros : '' s'il écoute, sinon sa réponse (il ne la répétera pas ; un autre le fera peut-être).
function heard(s, i, t) {
  const n = getNpc(s, i, N), at = SETTLEMENTS.find((q) => q.id === t.at), here = !at || Math.hypot(at.x - n.gridX, at.y - n.gridY) < (at.r || 0) + 12, why = deafNews(s, i, t, here); if (!why) return '';
  said.no(s, i, 'n:' + t.i); return refuseLine(s, i, '', why, H(s, i, 'news'));
}
const later = (s, i, t) => said(s, i, 'n:' + t.i);

// À poser une fois par monde (barter_life.installBarter). Idempotent.
export function installRefusals() {
  npcSell.full = (s, b, k) => whyNot(s, b, k, 'buy'); npcChoose.no = hero; newsChoose.deaf = heard; newsChoose.told = later;
  runStep.no = (s, a, b, k, why) => { const h = H(s, a, k); return calm(s, a, b) ? tell(s, a, b, k, why, 'sale', `Tu me reprendrais ${some(k)} ?`, h, 'buy') : 0; };
  runStep.hawk = hawk;
  cross.deaf = (s, a, b, t) => { const e = s.ext[b] || {}, at = SETTLEMENTS.find((q) => q.id === t.at), why = deafNews(s, b, t, !at || at.id === e.town); if (!why) return ''; s.events.push({ t: 'refuse', a, b, what: 'news', k: '', why, tick: s.tick }); return refuseLine(s, b, '', why, H(s, b, 'news')); };
}
