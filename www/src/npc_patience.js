// www/src/npc_patience.js — La patience d'un habitant quand le héros lui parle (pur, 0 DOM/Three/aléa). Chacun a des priorités : ce
// que son cerveau poursuit (mind.js : manger, se soigner, veiller un malade, rendre service), son ouvrage, son sommeil. Plus ça presse,
// moins il a de temps pour causer ; son caractère (hero_traits) et ce qu'il pense du héros (ext.op) allongent ou raccourcissent la
// conversation. Répéter une question, ou la même réponse, le lasse deux fois plus vite : il rappelle ce qu'il a déjà dit, puis il
// coupe court, en garde un peu de rancune et refuse de reparler pendant une heure de jeu. Ce qui le sert (commerce, quête, soins
// payés, présent, aumône, la loi) ne coûte rien : seule la causette (CHAT) use sa patience, qui revient d'un cran par 10 min de jeu.
// État transitoire s._pt (jamais sauvegardé) ; les questions déjà posées valent pour la journée.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { npcRole } from './npc_look.js';
import { traitsOf } from './hero_traits.js';
import { addOpinion } from './npc_bonds.js';

export const PATIENCE = Object.freeze({ base: 6, child: 4, max: 12, cool: 600, back: 100 }); // questions, bornes ; cool = pas de 100 ms (1 h de jeu), back = 1 cran rendu
const FL = MATH_CAPS.FLAGS, N = {};
const CHAT = /^(m_chat|m_peace|news|who|why|past|doing|way|said|r_life|r_king|r_audience|w_ask|w_trip|w_docs|s_report|h_state|rs_give|rs_press|rs_ask|vw|home|vw:\d+|vp:\d+)$/; // la causette : le reste (commerce, quête, loi) est son intérêt
const INFO = /^(m_chat|news|who|why|past|doing|way|said|r_life|r_king)$/; // ce qu'il a déjà raconté, il le résume
const URGENT = { eat: 3, heal: 3, nurse: 3, quest: 2 }; // ce qui presse dans son plan du moment (mind.js) ; tout autre plan : 1
const TEMPER = { gentle: 2, jovial: 2, curious: 2, loyal: 1, pious: 1, dreamy: 1, stoic: 1, hot: -2, grim: -2, proud: -1, wary: -1, thrifty: -1 };
const HURRY = { eat: 'Fais vite, j\'ai le ventre creux.', heal: 'Fais vite, je suis mal en point.', nurse: 'Fais vite, on m\'attend au chevet d\'un malade.',
  quest: 'Fais vite, on compte sur moi.', plan: 'Fais vite, j\'ai à faire.', work: 'Fais vite, j\'ai de l\'ouvrage.', sleep: 'Et laisse-moi dormir.', '': 'Bon. C\'est tout ?' };
const END = { eat: 'Plus tard ! J\'ai trop faim pour causer.', heal: 'Laisse-moi, je dois me faire soigner.', nurse: 'Plus tard : un malade m\'attend.',
  quest: 'Je n\'ai plus le temps, on compte sur moi. Reviens plus tard.', plan: 'J\'ai à faire. Reviens plus tard.', work: 'Bon, j\'ai de l\'ouvrage. Reviens plus tard.',
  sleep: 'Laisse-moi dormir !', '': 'Ça suffit pour aujourd\'hui. J\'ai autre chose à faire.' };
const st = (s) => s._pt || (s._pt = new Map());
const first = (t) => (t ? t.split(/(?<=[.!?…])\s/)[0] : '');

// Ce dont dispose l'habitant i pour causer : { max (questions), why (ce qui le presse : clé de HURRY / END) }.
export function patienceOf(s, i) {
  const n = getNpc(s, i, N), e = s.ext[i] || {}, r = npcRole(n, e), m = s.mind && s.mind[i], act = s.rt && s.rt[i] ? s.rt[i].act : '', op = e.op | 0;
  let p = (r === 'child' ? PATIENCE.child : PATIENCE.base) + (TEMPER[traitsOf(s, i).temper.k] || 0), why = '';
  if (m) { p -= URGENT[m.k] || 1; why = URGENT[m.k] ? m.k : 'plan'; }
  if (n.bitFlags & FL.ASLEEP || act === 'sleep') { p -= 2; why = 'sleep'; }
  else if (act === 'work' && !/^(merchant|beggar|priest)$/.test(r)) { p -= 1; why = why || 'work'; } // comptoir, aumône, temple : écouter fait partie du métier
  else if (act === 'social' || act === 'eat') p += 1; // la journée est finie : on a le temps
  p += (op >= 60 ? 3 : op >= 30 ? 2 : op <= -20 ? -2 : 0) + (e.follow === s.playerIdx ? 2 : 0); // un ami, un compagnon de route : plus de temps
  return { max: Math.max(1, Math.min(PATIENCE.max, p)), why };
}

// À l'ouverture du dialogue : null (on peut parler), ou { text } s'il refuse encore de reparler après avoir coupé court.
// Revenir tout de suite ne remet pas les compteurs à zéro : la patience revient d'un cran toutes les 10 minutes de jeu.
export function talkOpen(s, i) {
  if (s.arrest && s.arrest.by === i) return null; // le garde qui t'arrête ira au bout
  const S = st(s), P = S.get(i);
  if (P && P.until > s.tick) return { text: P.rep ? 'Je n\'ai plus rien à te dire. Va-t\'en.' : 'Encore toi ? J\'ai dit plus tard.' };
  const q = patienceOf(s, i), same = P && P.day === s.day; // les questions déjà posées dans la journée restent en mémoire
  const left = same && !P.until ? Math.min(q.max, P.left + Math.floor((s.tick - P.at) / PATIENCE.back)) : q.max;
  S.set(i, { left, why: q.why, asked: same ? P.asked : new Map(), day: s.day, until: 0, rep: 0, at: s.tick });
  return null;
}

// Un échange : k = choix du héros, run() = la réponse de l'habitant (npcChoose). Retourne la réponse, résumée, pressée ou coupée.
export function talkTurn(s, i, k, run) {
  let P = st(s).get(i); if (!P) { talkOpen(s, i); P = st(s).get(i); }
  if (!CHAT.test(k) || P.until > s.tick || (s.arrest && s.arrest.by === i)) return run();
  const c = P.asked.get(k) | 0; P.asked.set(k, c + 1); P.at = s.tick;
  P.left -= c ? 1 + c : 1; // redemander : deux fois plus lassant, puis trois…
  if (P.left <= 0) {
    P.until = s.tick + PATIENCE.cool; P.rep = c ? 1 : 0; addOpinion(s, i, c ? -3 : -1);
    if (s.events) s.events.push({ t: 'patience', idx: i, why: P.why, rep: !!c, tick: s.tick });
    return { text: c ? (traitsOf(s, i).temper.k === 'hot' ? 'Assez ! Tu me fais perdre mon temps.' : 'Tu radotes. Je t\'ai déjà tout dit.') : END[P.why] || END[''], close: true };
  }
  const r = run() || {};
  if (c && INFO.test(k) && r.text) r.text = (c > 1 ? 'Tu n\'écoutes pas, ou quoi ? ' : 'Je te l\'ai déjà dit. ') + first(r.text), s._th && (s._th.q = ''); // coupé court, il ne demande plus rien (talk_reply.js)
  else if (c && r.text && !r.close) r.text = 'Encore ? ' + r.text;
  if (P.left <= 2 && r.text && !r.close && !r.mode) r.text += ' ' + (HURRY[P.why] || HURRY['']);
  return r;
}

talkTurn.chat = (k) => CHAT.test(k); // ce choix est-il de la causette (coûte de la patience) ?

// Lecture pour l'interface et les tests : ce qui lui reste de patience (0 : il refuse de parler), ou -1 si aucune conversation.
export const patienceLeft = (s, i) => { const P = s._pt && s._pt.get(i); return !P ? -1 : P.until > s.tick ? 0 : Math.max(0, P.left); };
