// www/src/interact_more.js — Petits gestes envers les gens et les bêtes (CORE pur, 0 DOM/Three/aléa) : demander des nouvelles de lui,
// faire la paix après une brouille, chasser une bête d'un cri. Le reste a déjà son verbe et ne se double pas ici : offrir (family.courtNpc),
// « Quelles nouvelles ? » (npc_news), le travail (quests, boss_talk), hausser le ton (interact_social), les brigands qui hèlent (hail_hero),
// nourrir et apprivoiser (taming.js). Aucun de ces gestes ne touche au drapeau HOSTILE ni à ext.calm.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { transientOf } from './climate.js';
import { traitsOf } from './hero_traits.js';
import { addOpinion } from './npc_bonds.js';
import { beastTemper } from './beast_mood.js';
import { mettleOf } from './mettle.js';
import { strike } from './eco_hunt.js';
import { emitSound } from './npc_sense.js';
import { smallTalk } from './talk_vary.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, Q = {};
// low : en dessous, la rancune est trop vieille pour des mots ; ask : cases du cri ; shout : portée du bruit ; pack : cases où la meute suit
export const MORE = Object.freeze({ low: -60, near: 4, shout: 12, pack: 8, fear: 0.5 });
const EASY = { gentle: 9, jovial: 9, loyal: 7, pious: 7, curious: 6, dreamy: 6 }, HARD = { hot: 1, grim: 1, proud: 1 };

// Ce que le héros peut ajouter à une conversation avec i (même forme que les autres fournisseurs d'interact_npc).
export function moreNpcChoices(s, i, mode = 'root') {
  if (mode !== 'root') return [];
  const n = getNpc(s, i, N), op = (s.ext[i] || {}).op | 0, out = [{ k: 'm_chat', fam: 'know', label: 'Comment vas-tu ?' }];
  if (op < 0 && op > MORE.low && !(n.bitFlags & FL.HOSTILE)) out.push({ k: 'm_peace', fam: 'us', label: 'Faisons la paix.' });
  return out;
}

export function moreNpcChoose(s, i, k) {
  if (k === 'm_chat') return { text: smallTalk(s, i) };
  if (k !== 'm_peace') return null;
  const T = transientOf(s), seen = T.peace || (T.peace = new Map()), op = (s.ext[i] || {}).op | 0, t = traitsOf(s, i).temper.k; // une fois par jour et par personne : le reste se gagne par les actes
  if (op >= 0) return { text: 'Je ne t\'en veux pas.' };
  if (seen.get(i) === s.day) return { text: 'Tu l\'as déjà dit. Montre-le, maintenant.' };
  seen.set(i, s.day);
  if (HARD[t] && op < -25) return { text: 'Des mots. Garde-les.' };
  const v = Math.min(-op, HARD[t] ? 3 : EASY[t] || 5); addOpinion(s, i, v);
  return { text: op + v >= 0 ? 'Bon. N\'en parlons plus.' : EASY[t] ? 'Je veux bien essayer. Il faudra du temps.' : 'On verra. Je n\'oublie pas si vite.' };
}

// Bête sauvage que idx peut chasser d'un cri : ni la sienne ni celle d'un autre, ni un petit bétail.
export function canShoo(s, i, d = 0) {
  const n = getNpc(s, i, N), e = s.ext[i] || {};
  return d <= MORE.near && (n.beastVar & 3) !== 3 && !e.tamed && !e.follow && !e.boss && !(n.bitFlags & (FL.FLEE | FL.ASLEEP));
}
// idx crie sur la bête i. Tout le voisinage l'entend. Elle détale si son humeur la retenait déjà (beast_mood) ou si elle a peur (mettle) ;
// celle qui charge, qui a faim ou qui garde sa tanière ne cède pas. La meute qui la suit pense comme elle.
export function shooBeast(s, idx, i) {
  const n = getNpc(s, i, N), p = getNpc(s, idx, P);
  if (!(n.bitFlags & FL.ALIVE)) return { ok: false, text: 'Trop tard.' };
  const brave = beastTemper(s, i, n) === 2 && mettleOf(s, i).fear < MORE.fear, grp = (s.ext[i] || {}).grp;
  emitSound(s, p.gridX, p.gridY, MORE.shout, 'shout', idx);
  if (brave) return { ok: true, text: 'Ton cri ne l\'impressionne pas : la bête ne recule pas.', clip: 'war_cry' };
  strike.rout(s, i, p.gridX, p.gridY);
  if (grp !== undefined) for (let j = 0; j < s.npcCount; j++) {
    if (j === i || (s.ext[j] || {}).grp !== grp) continue;
    const q = getNpc(s, j, Q); if (q.bitFlags & FL.ALIVE && q.bitFlags & FL.BEAST && Math.max(Math.abs(q.gridX - n.gridX), Math.abs(q.gridY - n.gridY)) <= MORE.pack && beastTemper(s, j, q) !== 2) strike.rout(s, j, p.gridX, p.gridY);
  }
  return { ok: true, text: 'Ton cri porte : la bête détale.', clip: 'war_cry' };
}
