// www/src/greet_peer.js — Deux habitants qui se connaissent se saluent en se croisant (pur : 0 DOM/Three/aléa, cœur headless ; rendu :
// greet_fx.js). Parents, amis, gens du même métier, voisins, et celui qui doit à l'autre le respect (son suzerain, plus haut que lui) :
// l'un salue, l'autre répond un instant après. Rivaux : pas de signe, l'un fixe, l'autre détourne la tête. Étrangers : rien. Tout sort de
// la paire et de la demi-journée : le matin et l'après-midi ne se ressemblent pas, mais rien n'est au hasard.
import { hash2D } from './state.js';
import { bondOf } from './npc_bonds.js';
import { tradeOf } from './livelihood.js';
import { liegeOf } from './fealty.js';
import { presenceOf } from './presence.js';
import { greetFor } from './gesture.js';

const NOPT = {}, HAIL = { kin: ['wave', 'hand_heart', 'raise_hand', 'wave_big'], friend: ['wave', 'raise_hand', 'wave_big'], mate: ['raise_hand', 'wave_low', 'nod_slow'], neighbour: ['raise_hand', 'wave_low', 'nod_slow', 'wave'] };
export const halfDay = (s) => (s.day | 0) * 2 + (s.minute >= 720 ? 1 : 0);
// b est-il au-dessus de a ? Son suzerain (fealty), ou d'un rang bien plus haut (presence : le roi 1, le maire 0,78, le prêtre 0,55).
function above(s, a, b) {
  const L = liegeOf(s, a); if (L && L.j === b && L.k !== 'spouse' && L.k !== 'parent') return true;
  const A = presenceOf(s, a), B = presenceOf(s, b); return !!(A && B && B.status >= 0.5 && B.status - A.status >= 0.25);
}
// null, ou { bond, by, to (qui commence, qui répond), g, r (leurs gestes), lag (s avant la réponse), cold ('stare' | 'away', rivaux) }.
// o : { walkA, walkB (en marche : rien qui prenne les jambes) }. Les mains prises se règlent au rendu (hands_free.fitGesture).
export function peerGreet(s, a, b, o = NOPT) {
  const bond = bondOf(s, a, b), hd = halfDay(s), x = hash2D(Math.min(a, b), Math.max(a, b), (s.seed | 0) ^ (hd * 7919)) >>> 0, lag = 0.3 + ((x >>> 4) % 31) / 100, first = x & 1 ? a : b, last = first === a ? b : a;
  if (bond === 'rival') return { bond, by: first, to: last, g: null, r: null, lag, cold: x & 2 ? 'stare' : 'away' };
  const up = above(s, a, b) ? 1 : above(s, b, a) ? -1 : 0; if (bond === 'stranger' && !up) return null;
  const by = up > 0 ? a : up < 0 ? b : first, to = by === a ? b : a, wBy = by === a ? o.walkA : o.walkB;
  if (up) return { bond, by, to, g: greetFor.pick(wBy ? greetFor.list.vow : greetFor.list.bow, x >>> 9), r: 'nod_slow', lag };
  const t = bond === 'neighbour' ? tradeOf(s, a) : '', mate = t && !/^(child|beggar|site)$/.test(t) && t === tradeOf(s, b);
  if (bond === 'neighbour' && !mate && x % 3 === 0) return null; // simples voisins : pas à chaque demi-journée
  const L = HAIL[mate ? 'mate' : bond], g = greetFor.pick(L, x >>> 9); return { bond, by, to, g, r: greetFor.pick(L, x >>> 17, g), lag };
}
greetFor.peer = peerGreet;
