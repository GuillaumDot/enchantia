// www/src/mate_voice.js — Un compagnon se mêle de ce qui se dit (pur, 0 DOM/Three/aléa). Le héros parle à un habitant : celui des siens qui est à côté
// souhaite la bienvenue à la recrue, trouve ça trop cher, connaît l'homme, s'inquiète d'une menace… (npcChoose.after ; la réponse porte aside : { idx,
// name, text }, écrit sous la réplique par ui_dialog.js). Deux compagnons se sont disputés devant lui (mate_talk.js) : il tranche en parlant à l'un des
// deux : lui donner raison, donner raison à l'autre, les renvoyer dos à dos, leur faire serrer la main. Et chacun dit, si on le lui demande, avec qui
// il s'entend. Choix « mt:* » du dialogue d'une recrue.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { personOf } from './npc_names.js';
import { traitsOf } from './hero_traits.js';
import { kinWord } from './memo_say.js';
import { mates } from './squad.js';
import { goOf } from './mate_go.js';
import { pairOf, pairAdd, pairWord, cohAdd, cohesion } from './squad_bonds.js';
import { bump } from './mate_ask.js';
import { npcChoose } from './interact_npc.js'; import { noteNews } from './talk_thread.js';
import { talkState, speak } from './mate_talk.js';
import { ASIDE, JUDGE, TIES, fitLine } from './mate_talk_lines.js';

const FL = MATH_CAPS.FLAGS, A = {}, B = {}, P = {};
export const VOICE_IN = Object.freeze({ near: 4, gap: 45, most: 2, fresh: 900, hand: 40 }); // cases de l'habitant ; pas entre deux mots ; mots par conversation ; pas ; cohésion où la poignée de main se fait d'elle-même
const KIND = [[/^(hire|come)$/, 'hire'], [/^(rob|heist|s_fight|h_fight|threat|menace|defy|cart:rob)/, 'hot'], [/^(market|trade|mp|change|tools|bt|tx)/, 'market'], [/^(news|said|lore|boast)/, 'news'], [/^(work|jb:work|m_work)/, 'work'], [/^way$/, 'way'],
  [/^(who|doing|home|past)$/, 'who'], [/^(s_court|marry|s_wed)$/, 'court'], [/^(r_alms|gift|heal)$/, 'kind']];
const AS = { 're:give': 'r_alms', 're:work': 'work', 're:little': 'news', 're:buy': 'trade' }; // ses réponses à l'accueil (talk_reply.js) valent l'ancien choix ; « Dis oui » : seulement si l'on propose un travail
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const one = (s, L, a, b) => L[(hash2D(a * 7 + b, (s.day | 0) * 24 + ((s.minute / 60) | 0), s.seed | 0) >>> 0) % L.length];

// Après chaque réponse d'un habitant (npcChoose) : { idx, name, text } si l'un des siens s'en mêle, sinon null.
export function asideOf(s, i, k, r) {
  if (!r || k === 'bt:end' || s.combat || r.combat || !(r.text || r.close)) return null; k = AS[k] || k; if (k === 'work' && r.mode !== 'quest') return null; const g = KIND.find(([re]) => re.test(k)); if (!g) return null;
  let kind = g[1]; const e = s.ext[i] || {}, T = talkState(s), D = T.aside && T.aside.i === i && s.tick - T.aside.t < VOICE_IN.fresh ? T.aside : (T.aside = { i, n: 0, t: -1e9 }); if (e.follow && kind !== 'hire') return null;
  if (D.n >= VOICE_IN.most || s.tick - D.t < VOICE_IN.gap || (!/^(hire|hot)$/.test(kind) && (hash2D(i, s.day * 24 + k.length, (s.seed | 0) + D.n) >>> 0) % 2)) return null;
  const n = getNpc(s, i, A), p = getNpc(s, s.playerIdx, P), who = mates(s).filter((m) => { if (m === i) return false; const q = getNpc(s, m, B); return !(q.bitFlags & (FL.ASLEEP | FL.BEAST)) && !goOf(s, m) && Math.min(cheb(q, n), cheb(q, p)) <= VOICE_IN.near; });
  if (!who.length) return null; const pal = who.find((m) => kinWord(s, m, i) || (s.ext[m].town !== undefined && s.ext[m].town === e.town)), m = kind === 'who' && pal !== undefined ? pal : who[(s.day + D.n + i) % who.length];
  if (k === 'news' && /Rien de (?:bien )?neuf/.test(r.text || '')) return null; // rien à commenter (npc_news.js)
  if (kind === 'who') { if (pal !== undefined) kind = 'known'; else if (D.n) return null; }
  const text = fitLine(s, one(s, ASIDE[kind], m, i), m, i); D.n++; D.t = s.tick;
  s.events.push({ t: 'mate_say', idx: m, to: kind === 'hire' || kind === 'who' ? i : s.playerIdx, k: 'aside', text, late: 1.8, quiet: r.close ? 0 : 1, tick: s.tick });
  return { idx: m, name: personOf(s, m).first, text };
}

// Les choix d'une recrue : trancher la dispute où elle est prise, et « tu t'entends avec les autres ? ».
export function voiceChoices(s, i) {
  const e = s.ext[i]; if (!e || !e.follow || getNpc(s, i, A).bitFlags & FL.BEAST) return []; const q = talkState(s).spat, out = [], add = (k, label, o) => out.push({ k: 'mt:' + k, label, ...o });
  if (q && (q.a === i || q.b === i)) { const o = q.a === i ? q.b : q.a, nm = personOf(s, o).first; add('me', 'Tu as raison.'); add('you', `C'est ${nm} qui a raison.`); add('both', 'Assez, tous les deux.'); add('hand', 'Serrez-vous la main.'); }
  if (mates.men(s).length > 1) add('ties', 'Tu t\'entends bien avec les autres ?', { low: true, fam: 'us' }); return out;
}
export function voiceChoose(s, i, k) {
  if (!k.startsWith('mt:')) return null; const a = k.slice(3), T = talkState(s), q = T.spat, me = s.playerIdx, L = (key, x, y) => fitLine(s, one(s, JUDGE[key], x, y), x, y);
  if (a === 'ties') { const R = mates.men(s).filter((m) => m !== i).slice(0, 3).map((m) => { const w = pairWord(pairOf(s, i, m)); return fitLine(s, one(s, TIES[w], i, m), i, m, { n: personOf(s, m).first }); }); return { text: R.length ? R.join(' ') : TIES.none[0] }; }
  if (!q || (q.a !== i && q.b !== i)) return { text: 'C\'est du passé, tout ça.' };
  const o = q.a === i ? q.b : q.a; T.spat = null; const then = (key) => speak(s, [[o, me, L(key, o, i)]].map((x) => x), key === 'lose' ? 'cold' : '', 'judge');
  if (a === 'both') { for (const x of [i, o]) bump(s, x, { op: -1 }); pairAdd(s, i, o, 5); then('both'); return { text: L('both', i, o), close: true }; }
  if (a === 'hand') { const ok = cohesion(s) + pairOf(s, i, o) >= VOICE_IN.hand - 10 && !(/^(proud|hot)$/.test(traitsOf(s, i).temper.k) && cohesion(s) < 60); pairAdd(s, i, o, ok ? 14 : -2); if (ok) { cohAdd(s, 2); then('hand2'); } else then('lose'); return { text: L(ok ? 'hand' : 'no', i, o), close: true }; }
  const [w, l] = a === 'me' ? [i, o] : [o, i]; bump(s, w, { op: 4, loy: 2, why: 'helped' }); bump(s, l, { op: -4, loy: -2, why: 'denied' }); pairAdd(s, w, l, -4); then(o === w ? 'win' : 'lose'); return { text: L(i === w ? 'win' : 'lose', i, o), close: true };
}

// Branché une fois (mate_answer.installMateAsk). Rien si c'est déjà fait.
export function installMateVoice() {
  noteNews.near = (s, i) => { const p = getNpc(s, s.playerIdx, P); return mates(s).filter((m) => m !== i && !(getNpc(s, m, B).bitFlags & (FL.ASLEEP | FL.BEAST)) && cheb(getNpc(s, m, B), p) <= VOICE_IN.near); }; // les siens ont entendu la nouvelle avec lui
  npcChoose.after = (s, i, k, r) => { const x = asideOf(s, i, k, r); if (x) r.aside = x; }; }
