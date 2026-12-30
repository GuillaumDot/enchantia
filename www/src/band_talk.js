// www/src/band_talk.js — Parler aux brigands (pur, 0 DOM/Three ; aléa : hachage). Un brigand qu'on a calmé (péage payé, sommation
// réglée, hail.js) ou un frère de bande se laisse aborder : qui commande, pourquoi cette vie ; on peut demander à en être (au chef
// ou au lieutenant), toucher sa part du butin, quitter la bande, ou détourner un homme de la route pour qu'il vous suive. Le héros
// est un être comme les autres (band_view.js : les habitants rejoignent les bandes par choix) : ceux de sa bande ne le menacent plus
// (interact_beast.isCalm.band). Sauvegardé : s.w.hb = [bande, jour d'entrée, jour de la dernière part] (rien si le héros n'en est pas).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { worldOf } from './climate.js';
import { note } from './causes.js';
import { isCalm } from './interact_beast.js'; import { mates } from './squad.js';
import { traitsOf } from './hero_traits.js';
import { personOf } from './npc_names.js';
import { RANKS } from './outlaw_fate.js';
import { bandOf, rankOf, rankName } from './band_rank.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const TALK = Object.freeze({ fee: 20, lvl: 3, share: 10, loyal: Object.freeze(['loyal', 'proud', 'stoic']) });
const recOf = (s, i) => { const e = s.ext[i], C = s.w && s.w.cz; return e && e.grp !== undefined && C && C.g[e.grp] ? C.g[e.grp] : null; };
const isBandit = (s, i) => { const n = getNpc(s, i, N); return !!(n.bitFlags & FL.HOSTILE) && !(n.bitFlags & FL.BEAST) && (n.ageLife & 7) >= 3 && rankOf(s, i) >= 0; };
const her = (s, i) => personOf(s, i).sex === 1;
const first = (s, i) => (i >= 0 ? personOf(s, i).first : '');

// La bande du héros, ou -1.
export function heroBand(s) {
  const h = s.w && s.w.hb; if (!h) return -1;
  const C = s.w.cz; if (!C || !C.g[h[0]]) { delete s.w.hb; return -1; } // la bande n'est plus
  return h[0];
}
// Le brigand i est-il de la bande du héros ? (il ne le menace pas, isCalm.band)
export const bandMate = (s, i) => { const g = heroBand(s); return g >= 0 && !!s.ext[i] && s.ext[i].grp === g; };
isCalm.band = bandMate; bandChoices.mate = bandMate;

// Ce qu'on peut dire à un brigand calme. { only, list } comme les autres sujets d'interact_npc.
export function bandChoices(s, i, mode = 'root') {
  if (mode !== 'root' || !isBandit(s, i)) return { only: false, list: [] };
  const e = s.ext[i], mine = bandMate(s, i), lead = rankOf(s, i) <= 1, list = [{ k: 'bd:who', label: 'Qui commande ici ?' }, { k: 'bd:why', label: 'Pourquoi cette vie ?' }];
  if (!mine && heroBand(s) < 0) list.push({ k: 'bd:join', label: 'Je veux être des vôtres.' });
  if (mine) list.push({ k: 'bd:share', label: 'Ma part du butin.' }, { k: 'bd:leave', label: 'Je quitte la bande.' });
  if (!lead && !e.follow) list.push({ k: 'bd:come', label: 'Laisse tomber cette vie. Viens avec moi.' });
  if (lead && bandChoices.more) list.push(...bandChoices.more(s, i, mine)); // qui les paie, un passage à acheter (power_band.js)
  list.push({ k: 'bye', label: 'Au revoir.' });
  return { only: true, list };
}

function who(s, i) {
  const B = bandOf(s, s.ext[i].grp), n = B.ids.length, ch = her(s, B.chief) ? 'la cheffe' : 'le chef';
  if (B.chief === i) return `C'est moi qui commande ici. ${B.lt >= 0 ? first(s, B.lt) + ' me seconde' : 'Je n\'ai pas encore de second'}. Nous sommes ${n}.`;
  const lt = B.lt === i ? 'Je le seconde' : B.lt >= 0 ? `${first(s, B.lt)} le seconde` : 'Personne ne le seconde';
  return `Ici, c'est ${first(s, B.chief)} qui commande, ${ch}. ${lt}. Nous sommes ${n}.${B.lt === i ? '' : ` Moi, je suis ${rankName(s, i)}.`}`;
}

function why(s, i) {
  const e = s.ext[i], t = traitsOf(s, i).temper.k, r = recOf(s, i), late = e.bj !== undefined && s.day - e.bj < 7;
  const root = e.was ? 'La disette. Plus rien sur la table, plus de toit, alors j\'ai pris la route.'
    : e.bj !== undefined ? 'Par goût. La route paie mieux que la charrue, et personne ne me dit quoi faire.'
      : 'Je suis né du mauvais côté de la route. On ne m\'a jamais rien donné.';
  const end = t === 'greedy' ? ' Et l\'argent, il faut bien qu\'il change de mains.' : t === 'grim' ? ' Le monde est dur. Je le suis davantage.' : t === 'gentle' ? ' Je ne fais de mal qu\'à ceux qui résistent.' : t === 'loyal' ? ' La bande, c\'est ma famille maintenant.' : '';
  return root + end + (late ? ' Je n\'en suis que depuis quelques jours.' : '') + (r && (r.h | 0) >= 1 ? ' Mais en ce moment, on a faim.' : '');
}

function join(s, i, r) {
  const B = bandOf(s, s.ext[i].grp), p = getNpc(s, s.playerIdx, P);
  if (rankOf(s, i) > 1) return `Ce n'est pas moi qui décide. Va voir ${first(s, B.chief)}.`;
  if (B.ids.length >= RANKS[r.k] || (r.h | 0) >= 2) return 'On a déjà du mal à nourrir les nôtres. Reviens quand la route sera meilleure.';
  if ((p.level | 0) < TALK.lvl && (p.copper | 0) < TALK.fee) return `Tu ne sais pas te battre, et tu n'as pas un sou. Reviens avec ${TALK.fee} cuivres, ou une lame qui sait servir.`;
  if ((p.level | 0) < TALK.lvl) setNpc(s, s.playerIdx, { copper: p.copper - TALK.fee });
  r.c = (r.c | 0) + ((p.level | 0) < TALK.lvl ? TALK.fee : 0);
  worldOf(s).hb = [s.ext[i].grp, s.day, s.day];
  note(s, 'join', s.ext[i].grp, { why: 'hero', by: s.playerIdx });
  return `Bien. Tu es des nôtres. Tu prends ta part quand on a pris la nôtre, tu tiens ta langue, et tu ne trahis jamais. ${first(s, B.chief)} n'aime pas qu'on le déçoive.`;
}

function share(s, i, r) {
  const h = s.w.hb, B = bandOf(s, h[0]);
  if (h[2] === s.day) return 'Tu as eu ta part aujourd\'hui. Reviens demain.';
  if ((r.c | 0) < TALK.share) return 'La caisse est vide. Pas de rapine, pas de part.';
  const c = Math.max(1, Math.floor(r.c / (B.ids.length + 2))); r.c -= c; h[2] = s.day;
  setNpc(s, s.playerIdx, { copper: getNpc(s, s.playerIdx, P).copper + c });
  return `Tiens, ${c} cuivres. C'est ta part. Le chef a pris la sienne avant.`;
}

function leave(s, i) {
  const g = heroBand(s), B = bandOf(s, g), cruel = ['hot', 'grim', 'proud'].includes(traitsOf(s, B.chief).temper.k);
  delete s.w.hb; note(s, 'quit', g, { why: 'hero' });
  for (const j of B.ids) if (s.ext[j]) s.ext[j].calm = cruel ? 0 : s.tick + 600; // on le laisse filer, ou pas
  return cruel ? `On ne quitte pas ${first(s, B.chief)} comme ça. Tu ferais bien de courir.` : 'Comme tu veux. Mais ne remets plus les pieds ici, et oublie ce que tu as vu.';
}

function come(s, i, r) {
  const e = s.ext[i], n = getNpc(s, i, N), t = traitsOf(s, i).temper.k;
  if (mates.full(s)) return 'Tu as déjà ta troupe. Il n\'y a pas de place pour moi.';
  const tired = rankOf(s, i) === 3 || (r.h | 0) >= 1 || !!e.was;
  if (TALK.loyal.includes(t) || !tired) return t === 'loyal' ? 'Je ne trahis pas les miens. Va-t\'en.' : 'Et retourner gratter la terre pour trois sous ? Non.';
  const g = e.grp; for (const k of ['grp', 'den', 'lead', 'hearth', 'site']) delete e[k];
  e.ob = g; e.follow = 1; e.hired = s.day;
  setNpc(s, i, { faction: 0, bitFlags: n.bitFlags & ~FL.HOSTILE, loyalty: Math.max(n.loyalty, 140) });
  note(s, 'quit', g, { why: 'hero', by: i });
  return e.was ? 'Tu as raison. Je n\'étais pas fait pour ça. Je te suis.' : 'Ma foi… La route m\'a assez nourri de coups. Je te suis.';
}

// Réponse au sujet k (ou null si ce n'est pas un sujet de brigand).
export function bandChoose(s, i, k) {
  if (!k.startsWith('bd:') || !isBandit(s, i)) return null;
  const r = recOf(s, i); if (!r) return null;
  if (k === 'bd:who') return { text: who(s, i) };
  if (k === 'bd:why') return { text: why(s, i) };
  if (k === 'bd:join') return { text: heroBand(s) >= 0 ? 'Tu es déjà d\'une bande.' : s.w.mc && s.w.mc.he ? 'Une épée louée ? Finis d\'abord ton contrat.' : join(s, i, r) };
  if (k === 'bd:share') return { text: bandMate(s, i) ? share(s, i, r) : 'Ta part ? Tu n\'es pas des nôtres.' };
  if (k === 'bd:leave') return { text: bandMate(s, i) ? leave(s, i) : 'Tu n\'es pas des nôtres.', close: true };
  if (bandChoices.say) { const t = bandChoices.say(s, i, k); if (t) return t; }
  if (k === 'bd:come') return { text: come(s, i, r), close: !!s.ext[i].follow };
  return null;
}
