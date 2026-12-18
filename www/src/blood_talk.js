// www/src/blood_talk.js — Le sang versé dans le dialogue, et son branchement au cœur (pur, 0 DOM/Three/aléa). Devant un habitant qui
// saigne, le héros peut demander « Qui t'a fait ça ? » : il nomme l'auteur (le héros le sait désormais, comme tout témoin) ou se tait
// (blood_seen.willTell : peur, famille, brigand). Le héros blessé peut dire qui l'a blessé : celui qui l'écoute le sait désormais et
// réagit comme s'il l'avait vu (le garde court sus au brigand, tance la brute ; on le plaint, ou on lui dit qu'il l'a cherché).
// installBlood(s) : l'écoute des coups (blood_who.feedBlood) et ces deux sujets (interact_memo.memoChoices.more).
import { getNpc } from './state.js';
import { tell, holds, MKEY } from './memo.js';
import { nameFor } from './memo_say.js';
import { personOf } from './npc_names.js';
import { memoChoices } from './interact_memo.js';
import { feedBlood, bloodOf } from './blood_who.js';
import { bleedsOf, willTell, seeBlood } from './blood_seen.js';
import { bloodAnswer } from './blood_lines.js';

const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
const jOf = (m) => (m[1] === MKEY.fend ? 1 : m[1] === MKEY.maul ? 0 : -1);

// Le sang du héros qu'il peut raconter à i : un coup reçu sans raison ou une morsure, d'aujourd'hui ou d'hier, que i ignore.
export function heroWound(s, i) {
  const p = s.playerIdx, m = p >= 0 ? bloodOf(s, p) : null;
  return m && m[1] !== MKEY.fend && m[2] !== i && holds(s, p, m) === 'b' && !holds(s, i, m) ? m : null;
}

// Sujets du dialogue avec i (en tête de la liste).
export function bloodChoices(s, i) {
  const p = s.playerIdx; if (p < 0 || i === p) return [];
  const out = [];
  if (bleedsOf(s, i)) { const m = bloodOf(s, i); if (!m || !holds(s, p, m)) out.push({ k: 'blood_who', label: 'Qui t\'a fait ça ?' }); }
  const m = heroWound(s, i);
  if (m) { const a = nameFor(s, p, m[2], -1), e = personOf(s, p).sex === 1 ? 'e' : ''; out.push({ k: 'blood_tell', label: m[1] === MKEY.maul ? `${cap(a)} m'a mordu${e}.` : `C'est ${a} qui m'a blessé${e}.` }); }
  return out;
}

// Exécute un sujet du sang ; null si ce n'en est pas un.
export function bloodChoose(s, i, k) {
  const p = s.playerIdx;
  if (k === 'blood_who') {
    const m = bloodOf(s, i);
    if (!m || holds(s, i, m) !== 'b') return { text: bloodAnswer(s, i, p, { a: -1, j: 0 }, 'hush') };
    const K = { m, a: m[2], j: jOf(m) };
    if (!willTell(s, i, p, m)) return { text: bloodAnswer(s, i, p, K, 'hush') };
    tell(s, i, p, m); s.events.push({ t: 'blood_told', by: i, to: p, a: m[2], tick: s.tick });
    return { text: bloodAnswer(s, i, p, K, 'told') };
  }
  if (k === 'blood_tell') {
    const m = heroWound(s, i); if (!m) return { text: 'Je sais.' };
    tell(s, p, i, m); s.events.push({ t: 'blood_told', by: p, to: i, a: m[2], tick: s.tick });
    const ev = seeBlood(s, i, p);
    return { text: ev ? ev.then || ev.line : 'Ah. Prends soin de toi.' };
  }
  return null;
}

const add = (L, f) => { if (!L.includes(f)) L.push(f); };
// Branche l'écoute et les sujets (monde neuf ou rechargé) ; sans effet la deuxième fois.
export function installBlood(s) {
  if (!s.taps) s.taps = []; add(s.taps, feedBlood);
  add(memoChoices.more, bloodChoices); add(memoChoices.more.choose, bloodChoose);
  return s;
}
