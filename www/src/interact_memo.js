// www/src/interact_memo.js — Ce que la mémoire ajoute au dialogue (pur, headless). En tête, les réponses à la question que l'habitant pose
// (asks.js) ; puis ce qu'il peut raconter de ce qui s'est passé par ici, ce qu'il retient du héros, ce qu'il sait (lore.js : une bête,
// un tour de main, une tanière) et ce que le héros peut lui apprendre, les héros dont on parle ici (renown.js), et pour une recrue,
// son ancien métier (mate_past.js). Qui garde une rancune trop lourde ne vend plus rien au héros (asks_do.memoPrice).
// memoChoices(s, i, mode) -> { top, list, only } ; memoChoose(s, i, k) -> { text, mode?, close? } ou null (le choix n'est pas d'ici).
import { getNpc, setNpc } from './state.js';
import { addOpinion } from './npc_bonds.js';
import { knowOf } from './kin_know.js';
import { remember, feelOf } from './memo.js';
import { talkMemory, memOfHero } from './memo_talk.js';
import { toTell } from './memo_say.js';
import { askChoices, askChoose, memoPrice } from './asks_do.js';
import { LORE, loreFor, learnLore, denFor, tellDen } from './lore.js';
import { heroesAt } from './renown.js';
import { personOf } from './npc_names.js';
import { pastOf, workOf } from './mate_past.js';

const P = {}, N = {};
export const MEMO_TALK = Object.freeze({ fee: 12, friend: 25 });
const fee = (s, i, b) => (!LORE[b][2] || feelOf(s, i, s.playerIdx) >= MEMO_TALK.friend || ((s.ext[i] || {}).op | 0) >= 40 || knowOf(s, i) >= 3 ? 0 : MEMO_TALK.fee); // un secret de métier se paie, sauf entre amis
const pending = (s, i) => (s._lk && s._lk.i === i ? s._lk.b : -1); // le savoir qu'il vient de proposer contre paiement (transitoire)

export function memoChoices(s, i, mode = 'root') {
  const me = s.playerIdx, p = getNpc(s, me, P);
  if (mode === 'lore') { const b = pending(s, i); return { only: true, top: [], list: b < 0 ? [{ k: 'back', label: 'Autre chose.' }] : [{ k: 'lore:pay', label: `Payer ${fee(s, i, b)} c`, off: p.copper < fee(s, i, b) }, { k: 'back', label: 'Non, merci.' }] }; }
  const held = memoChoices.held && memoChoices.held(s, i); if (held) return { only: true, top: [], list: held }; // prisonnier du héros (captives.js)
  if (mode !== 'root') return { top: [], list: [] };
  const a = askChoices(s, i), list = [];
  if (s.w && s.w.mo && toTell(s, i, me, s.w.mo.L)) list.push({ k: 'mem:tell', label: 'Raconte-moi ce qui s\'est passé par ici.' });
  if (memOfHero(s, i, 1).length) list.push({ k: 'mem:me', label: 'Tu te souviens de moi ?' });
  if (loreFor(s, i, me, 1).length || denFor(s, i)) list.push({ k: 'lore:ask', label: 'Que peux-tu m\'apprendre ?' });
  if (loreFor(s, me, i, 1).length && ((s.ext[i] || {}).op | 0) >= 0) list.push({ k: 'lore:give', label: 'Laisse-moi t\'apprendre quelque chose.' });
  if (heroesAt(s, p.gridX, p.gridY, 1).length) list.push({ k: 'mem:heroes', label: 'On parle de quelqu\'un, par ici ?' });
  if (pastOf(s, i)) list.push({ k: 'mate:past', label: 'Ton ancien métier te manque ?' });
  const top = a.list.slice(); for (const f of memoChoices.more) for (const c of f(s, i) || []) (c.low ? list : top).push(c); // expédition (en tête), apprentissage (avec « Autres »), life_tick
  return { top, list };
}
memoChoices.held = null; memoChoices.more = []; // f(s, i) -> [{ k, label }] mis en tête
memoChoices.more.choose = []; // f(s, i, k) -> { text, … } ou null

export function memoChoose(s, i, k) {
  const me = s.playerIdx;
  if (k === 'trade' && memoPrice(s, i) === Infinity) return { text: 'Je ne fais pas affaire avec toi. Pas après ce que tu as fait.' };
  if (k.startsWith('ans:') || k === 'favor') return askChoose(s, i, k);
  for (const f of memoChoices.more.choose || []) { const r = f(s, i, k); if (r) return r; }
  if (k === 'mem:tell') return { text: talkMemory(s, i) || 'Rien de neuf, par ici. Rien que je sache.' };
  if (k === 'mem:me') { const L = memOfHero(s, i, 2), f = feelOf(s, i, me); return { text: L.length ? `${L.join(' ')} ${f >= 20 ? 'Je ne l\'oublierai pas.' : f <= -20 ? 'Ça non plus, je ne l\'oublie pas.' : ''}`.trim() : 'Je devrais ?' }; }
  if (k === 'mem:heroes') { const p = getNpc(s, me, P), H = heroesAt(s, p.gridX, p.gridY, 2); return { text: H.length ? H.map((h) => `${personOf(s, h.i).first} ${h.ep} ${h.did}.`).join(' ') + (H[0].dark ? ' Méfie-toi.' : ' Il en faudrait d\'autres comme ça.') : 'Pas que je sache.' }; }
  if (k === 'mate:past') { const P0 = pastOf(s, i); return { text: !P0 ? 'Ma vie, c\'est la route, maintenant.' : P0.regret >= 45 ? `Tous les jours. ${workOf(P0.trade)[0].toUpperCase() + workOf(P0.trade).slice(1)}, les gens de chez moi…` : P0.regret >= 20 ? 'Un peu, le soir. Ça passe.' : 'Pas tant que ça. Avec toi, on vit des choses.' }; }
  if (k === 'lore:ask') return teachMe(s, i);
  if (k === 'lore:pay') { const b = pending(s, i), c = b >= 0 ? fee(s, i, b) : 0, p = getNpc(s, me, P); s._lk = null;
    if (b < 0 || p.copper < c) return { text: 'Pas de cuivre, pas de secret.', mode: 'root' };
    setNpc(s, me, { copper: p.copper - c }); setNpc(s, i, { copper: (getNpc(s, i, N).copper | 0) + c }); return { text: give(s, i, b), mode: 'root' }; }
  if (k === 'lore:give') {
    const b = loreFor(s, me, i, 1)[0]; if (b === undefined) return { text: 'Je crois que je sais déjà tout ça.' };
    learnLore(s, i, b, me); addOpinion(s, i, 5); remember(s, 'teach', me, i, { noWit: 1, x0: b + 1 });
    return { text: `${LORE[b][2] ? 'Je n\'y avais jamais pensé.' : 'Bon à savoir, si je le croise un jour.'} Merci. Je m'en souviendrai.` };
  }
  return null;
}
// Ce qu'il apprend au héros : la tanière qui ronge le pays d'abord, puis une bête, puis un tour de main (payant hors amis).
function teachMe(s, i) {
  const c = denFor(s, i), b = loreFor(s, i, s.playerIdx, 1)[0];
  if (c && (c.harm > 0 || b === undefined)) { tellDen(s, c); return { text: `${c.line || 'Il y a quelque chose de mauvais dans les parages.'} Je te l'ai marqué sur ta carte.` }; } // ce qui menace d'abord
  if (b === undefined) return { text: 'Je t\'ai dit tout ce que je sais.' };
  const c2 = fee(s, i, b); if (c2) { s._lk = { i, b }; return { text: `Ça, c'est un secret de métier : ${LORE[b][3]}. ${c2} cuivres, et je te le dis.`, mode: 'lore' }; }
  return { text: give(s, i, b) };
}
function give(s, i, b) { learnLore(s, s.playerIdx, b, i); remember(s, 'teach', i, s.playerIdx, { noWit: 1, x0: b + 1 }); return `${LORE[b][1]} (Savoir : ${LORE[b][3]})`; }
