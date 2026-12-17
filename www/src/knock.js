// www/src/knock.js — Toquer avant d'entrer chez autrui (pur). Le héros (porte d'une maison qui n'est pas la sienne : « Toquer » d'abord,
// « Ouvrir » au menu) ou un PNJ (visite, enfant sans clé) frappe ; celui qui est dedans répond selon le lien, l'heure, son caractère et
// ce qu'il pense du visiteur : « Entrez ! » (il ouvre, déverrouille : le visiteur est invité, pas d'intrusion, même la nuit), un refus
// (entrer quand même fait de lui un intrus : intrude.js), ou personne ne répond (maison vide, tout le monde dort). Ouvrir sans toquer une
// maison habitée froisse ceux qui sont dedans. Transitoire : s.kn = { [rid]: { by, ans, who, t } } (rien dans la sauvegarde).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { roomAt } from './interiors.js';
import { setDoor, isOpen } from './doors.js';
import { opinionOf, addOpinion, bondOf } from './npc_bonds.js';
import { traitsOf } from './hero_traits.js';
import { residents } from './owner.js';
import { lk, mine, doorLock } from './locks.js';
import { PRIVATE, hasKey } from './keys.js';

const FL = MATH_CAPS.FLAGS, N = {};
// keep : pas pendant lesquels une invitation ou un refus vaut (5 min) ; open : pas où l'hôte laisse la porte déverrouillée ;
// rude : opinion perdue par qui voit entrer sans qu'on ait frappé ; warm / cold : opinion qui ouvre d'office / ferme d'office ; wake : un sur wake réveille.
export const KNOCK = Object.freeze({ keep: 3000, open: 600, rude: -4, warm: 20, cold: -20, wake: 3 });
const OPEN = /^(jovial|curious|gentle|dreamy|greedy|pious|loyal|bold|proud)$/, SHUT = /^(wary|grim|sly|stoic|thrifty|hot)$/;
export const KNOCK_SAY = Object.freeze({
  in: ['Entrez !', 'C\'est ouvert, entrez donc.', 'Entrez, entrez.', 'Ah, c\'est toi. Entre.'],
  no: ['Passez votre chemin !', 'On ne reçoit personne.', 'Allez-vous-en !', 'Pas aujourd\'hui.'],
  late: ['Qui frappe à cette heure ? Revenez demain.', 'Il fait nuit ! Allez-vous-en.', 'On dort, ici !'],
  none: ['Personne ne répond.', 'Pas un bruit derrière la porte.'],
  rude: ['On frappe avant d\'entrer !', 'Hé ! On ne toque plus ?', 'Vous êtes chez moi, là !']
});
const kn = (s) => s.kn || (s.kn = {});
const night = (s, r) => doorLock.why(s, r) === 'night';
const pick = (L, a, b) => L[(hash2D(a, b, 0x6b6e) >>> 0) % L.length];

// Ceux de la pièce r (vivants, hors combat), éveillés d'abord ; sauf by.
function inRoom(s, r, by) {
  const up = [], down = [];
  for (let i = 0; i < s.npcCount; i++) {
    if (i === by || i === s.playerIdx) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.DEAD | FL.COMBAT) || roomAt(n.gridX, n.gridY) !== r) continue;
    (n.bitFlags & FL.ASLEEP ? down : up).push(i);
  }
  return up.concat(down);
}

// Doit-on toquer chez r ? Maison d'habitation qui n'est pas celle de by (ni où il a sa clé prêtée), porte close.
export function knockWanted(s, by, r) {
  if (!r || !r.in || !PRIVATE.test(r.type) || isOpen(s, r.id)) return false;
  if (by === s.playerIdx) return !mine(s, r) && !((s.ext[by] || {}).kl || []).includes(r.id);
  return !residents(s, r.id).includes(by);
}

// Réponse de la maison r à by : { ans: 'in' | 'no' | 'late' | 'none', who } (who : celui qui répond, -1 si personne).
export function answerOf(s, r, by) {
  const L = inRoom(s, r, by); if (!L.length) return { ans: 'none', who: -1 };
  const j = L[0], up = !(getNpc(s, j, N).bitFlags & FL.ASLEEP), h = hash2D(j, s.day | 0, by * 31 + r.id) >>> 0;
  if (!up && h % KNOCK.wake) return { ans: 'none', who: -1 }; // tout le monde dort : on n'entend pas toujours
  const hero = by === s.playerIdx, bond = hero ? '' : bondOf(s, j, by), lives = residents(s, r.id).includes(by);
  const op = hero ? opinionOf(s, j) : bond === 'kin' ? 60 : bond === 'friend' ? 40 : bond === 'rival' ? -30 : 0;
  if (lives || op >= KNOCK.warm) return { ans: 'in', who: j }; // les siens, les amis, qui l'on estime
  if (op <= KNOCK.cold) return { ans: 'no', who: j };
  if (night(s, r) || !up) return { ans: 'late', who: j }; // la nuit, la porte reste close aux autres
  const t = traitsOf(s, j).temper.k;
  return { ans: OPEN.test(t) ? 'in' : SHUT.test(t) ? 'no' : h % 2 ? 'in' : 'no', who: j };
}

// by toque à la porte de r : réponse, ligne dite, porte ouverte et déverrouillée par l'hôte s'il invite. { ok, ans, who, text }
export function knockAt(s, by, r) {
  const a = answerOf(s, r, by), line = pick(KNOCK_SAY[a.ans], r.id, s.tick / 600 | 0);
  kn(s)[r.id] = { by, ans: a.ans, who: a.who, t: s.tick };
  if (a.ans === 'in') { lk(s).d[r.id] = Math.max(lk(s).d[r.id] | 0, s.tick + KNOCK.open); setDoor(s, r.id, true, r.in[0], r.in[1]); } // l'hôte vient ouvrir
  if (s.events) s.events.push({ t: 'knock', idx: by, rid: r.id, ans: a.ans, who: a.who, line, x: r.out[0], y: r.out[1], tick: s.tick });
  const hero = by === s.playerIdx;
  return { ok: true, ans: a.ans, who: a.who, text: hero ? (a.who < 0 ? `Tu toques. ${line}` : `Tu toques. « ${line} »`) : line, clip: 'post_notice' };
}

// Dernière réponse que by a eue chez r, encore valable : 'in' | 'no' | 'late' | 'none' | ''.
export function knockAnswer(s, by, r) { const k = r && s.kn && s.kn[r.id]; return k && k.by === by && s.tick - k.t <= KNOCK.keep ? k.ans : ''; }

// Le héros ouvre (porte, ou en la poussant) : sans avoir frappé, dans une maison habitée et éveillée, ceux qui le voient sont froissés.
export function rudeOpen(s, by, r) {
  if (!knockWanted(s, by, r) || knockAnswer(s, by, r)) return '';
  const up = inRoom(s, r, by).filter((j) => !(getNpc(s, j, N).bitFlags & FL.ASLEEP)); if (!up.length) return '';
  if (by === s.playerIdx) for (const j of up) addOpinion(s, j, KNOCK.rude);
  const line = pick(KNOCK_SAY.rude, r.id, s.tick / 600 | 0);
  if (s.events) s.events.push({ t: 'knock', idx: by, rid: r.id, ans: 'rude', who: up[0], line, x: r.out[0], y: r.out[1], tick: s.tick });
  return line;
}

// Crochet intrude.stepIntrusion : invité après avoir toqué (même la nuit), ou entré malgré un refus (intrus, même le jour).
export function knockGuest(s, r, guest) { const a = knockAnswer(s, s.playerIdx, r); return a === 'in' ? true : a === 'no' || a === 'late' ? false : guest; }

// Crochet npc_routine.knock : un PNJ devant une porte où il doit toquer reçoit la fonction qui toque (room_walk.roomEnter), sinon null.
const ask = (st, j, rm) => knockAt(st, j, rm).ans;
export function npcKnock(s, i, r) { return knockWanted(s, i, r) || (!isOpen(s, r.id) && residents(s, r.id).includes(i) && !hasKey(s, i, 'door', r.id)) ? ask : null; } // sans clé, l'enfant toque chez lui
