// www/src/spat_hero.js — Le héros est le collant (pur, 0 DOM/Three/aléa) : l'habitant excédé l'intimide (npc_spat.js) et attend sa
// réponse. Reculer (il a gagné), riposter d'une pique vraie sur lui (sa bourse, sa balafre, son âge, son métier : le texte du choix est
// la pique elle-même), ou le toiser sans un mot (ça ne marche que si le héros en impose). Selon son cran et son humeur, il a le dernier
// mot, cède, ou bouscule le héros ; ce qu'il pense du héros s'en ressent (ext.op), son moral aussi.
import { getNpc, setNpc } from './state.js';
import { traitsOf } from './hero_traits.js';
import { addOpinion } from './npc_bonds.js';
import { moodOf, jabLine, endLine } from './spat_lines.js';
import { braveOf, factOf, shove, scene } from './npc_spat.js';
import { MEET } from './npc_meet.js';

const M = {};
const OP = Object.freeze({ shove: -8, yield: -4, last: -5, back: 0 });
const STARE = ['… Bon, bon. Je n\'ai rien dit.', 'Ça va. Pas la peine de me regarder comme ça.'];

// La scène qui attend la réponse du héros : { a, line, at } ou null.
export const spatOpen = (s) => (s._sp && s._sp.h) || null;

// Les réponses du héros : reculer, riposter (la pique elle-même), le toiser.
export function spatChoices(s) {
  const h = spatOpen(s); if (!h) return null;
  const me = s.playerIdx, [f, job] = factOf(s, h.a), m = moodOf(traitsOf(s, me).temper.k);
  return [{ k: 'sp:back', label: 'D\'accord, je te laisse.' }, { k: 'sp:jab', label: '« ' + jabLine(f || m, m, h.a, me, s.day, job) + ' »' }, { k: 'sp:stare', label: 'Le toiser sans un mot.' }];
}

// La réponse du héros k : { text (sa réplique), k (back, yield, last, shove), close }.
export function spatChoose(s, k) {
  const h = spatOpen(s); if (!h) return { text: '', close: true };
  const a = h.a, me = s.playerIdx, ma = moodOf(traitsOf(s, a).temper.k), vh = braveOf(s, me, a), va = braveOf(s, a, me); s._sp.h = null;
  let r;
  if (k === 'sp:back') r = 'back';
  else if (k === 'sp:stare') r = vh >= va + 1 ? 'yield' : ma === 'hot' ? 'shove' : 'last';
  else r = ma === 'hot' && va >= 1 ? 'shove' : va < vh - 1 ? 'yield' : 'last';
  const text = r === 'back' ? endLine('won', a, me, s.day) : r === 'yield' && k === 'sp:stare' ? STARE[s.day % 2] : endLine(r, a, me, s.day);
  const Q = s._mt && s._mt.q, [f, job] = factOf(s, a), hm = moodOf(traitsOf(s, me).temper.k); // les deux répliques en bulles : la pique du héros, puis la sienne
  if (Q) { if (k === 'sp:jab') Q.push({ i: me, to: a, text: jabLine(f || hm, hm, a, me, s.day, job), t: s.tick }); Q.push({ i: a, to: me, text, t: s.tick + (k === 'sp:jab' ? MEET.reply : 0), g: scene.GEST[r] }); }
  if (r === 'shove') shove(s, a, me);
  addOpinion(s, a, OP[r]);
  if (r === 'yield') { const n = getNpc(s, a, M); setNpc(s, a, { moral: Math.max(0, (n.moral | 0) - 10) }); }
  if (s.events) s.events.push({ t: 'spat', a, b: me, k: r, line: text, hero: 1, by: k, tick: s.tick, at: Q ? s.tick : undefined });
  return { text, k: r, close: true };
}
