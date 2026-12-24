// www/src/bed_life.js — Le lit de chacun (pur, 0 DOM/Three/aléa). Un habitant a le sien : son rang dans son foyer (owner.residents, les adultes
// d'abord), sa couchette au dortoir (barracks.bunkFor) ; le foyer plus nombreux que les lits dort par terre, sur une case libre. Il y va à pied
// et s'y endort par la routine de tous (npc_routine, room_walk.pickSpot.own) ; un bruit le réveille à l'instant où il part (npc_sense.emitSound).
// Le héros : chez lui (ou avec la clé qu'on lui prête) le lit est à lui ; à l'auberge il se loue, payé à la caisse du bourg ; chez autrui, un
// habitant éveillé le refuse. Dormir, faire la sieste, s'allonger : la même règle que pour un lit bâti ou un banc (obj_use.js, ext.on).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { roomAt, roomSpots } from './interiors.js';
import { sleepMinutes } from './camp.js';
import { residents } from './owner.js';
import { mine } from './locks.js';
import { bunkFor } from './barracks.js';
import { townFor, townPay } from './economy.js';
import { useObj, seatOf, usersOf } from './obj_use.js';
import { pickSpot, roomStay } from './room_walk.js';
import { emitSound } from './npc_sense.js';

const FL = MATH_CAPS.FLAGS, N = {};
export const BED = Object.freeze({ rent: 10, napRent: 4 }); // une nuit, une sieste à l'auberge (cuivres)
const INN = /^(tavern|tavern_port|inn)$/;
const bedsOf = (rm) => rm.beds || (rm.beds = roomSpots.all(rm, 'bed')); // ceux de tous les niveaux, le rez-de-chaussée d'abord

// Le lit de i dans la pièce rm : [x, y] ou [x, y, niveau] ; [] : il est d'ici, mais tous les lits sont à d'autres (par terre) ; null : pas d'ici.
export function ownBed(s, i, rm) {
  const g = ownBed.guest ? ownBed.guest(s, i, rm) : null; if (g) return g; // client de l'auberge : le lit qu'il loue (inn_stay.js)
  const b = bunkFor(s, i, rm); if (b) return b;
  if (rm.type === 'barracks' || rm.type === 'prison') return null;
  const L = residents(s, rm.id), k = L.indexOf(i), B = bedsOf(rm); if (k < 0 || !B.length) return null;
  return B[k] || [];
}
ownBed.guest = null; pickSpot.own = ownBed; emitSound.woke = roomStay.look; // réveillé à l'étage par un bruit, il descend voir
pickSpot.busy = (s, x, y) => usersOf(s, seatOf.bed(x, y)).length > 0; // le héros allongé là (sa case reste celle d'à côté)

export function bedMenu(s, r) {
  const mins = sleepMinutes(s.minute), inn = r && INN.test(r.type), p = (c) => (inn ? ` (${c} cuivres)` : '');
  return [{ k: 'sleep', label: (mins === 480 ? 'Dormir 8 h' : 'Dormir jusqu\'à l\'aube') + p(BED.rent) }, { k: 'nap', label: 'Sieste, 3 h' + p(BED.napRent) }, { k: 'lie', label: 'S\'allonger' }];
}

function witness(s, r, i) { // habitant éveillé dans la pièce, qui n'est pas des siens
  for (let j = 0; j < s.npcCount; j++) {
    const n = getNpc(s, j, N); if (j === i || !(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.ASLEEP | FL.DEAD | FL.BEAST) || !(n.bitFlags & FL.CIVIL) || (s.ext[j] || {}).follow) continue;
    if (roomAt.on(r, n.gridX, n.gridY)) return true; // au même niveau
  }
  return false;
}

// Louer un couchage de l'auberge r : payé seulement si l'on a vraiment dormi. sleep() : { ok, text… } (camp.sleepAt, obj_use.useObj).
export function rentBed(s, i, r, k, sleep) {
  const cost = k === 'nap' ? BED.napRent : BED.rent;
  if ((getNpc(s, i, N).copper | 0) < cost) return { ok: false, text: `Il te faut ${cost} cuivres.` };
  const q = sleep(); if (!q.ok) return q;
  setNpc(s, i, { copper: Math.max(0, getNpc(s, i, N).copper - cost) }); townPay(s, townFor(s, { town: r.town, work: [r.x, r.y] }), cost);
  return q;
}

// i se sert du lit de la case (x, y) d'une pièce : k = sleep | nap | lie. { ok, text, sleep? }
export function useBed(s, i, x, y, k = 'sleep') {
  const r = roomAt(x, y), o = seatOf.thing(s, seatOf.bed(x, y)); if (!r || !o) return { ok: false, text: 'Plus rien ici.' };
  const e = s.ext[i] || {}, go = () => useObj(s, i, o, k);
  for (let j = 0; j < s.npcCount; j++) { const n = getNpc(s, j, N); if (j !== i && j !== e.spouse && n.gridX === x && n.gridY === y && n.bitFlags & FL.ALIVE) return { ok: false, text: 'Le lit est occupé.' }; }
  if (INN.test(r.type)) return k === 'lie' ? go() : rentBed(s, i, r, k, go);
  if (!useBed.free(s, i, r) && witness(s, r, i)) return { ok: false, text: 'Ce n\'est pas ton lit, et l\'on te regarde.' };
  return go();
}
// i a-t-il droit à un lit de la pièce r : chez lui, avec la clé, à l'auberge, à son dortoir, dans sa geôle ?
useBed.free = (s, i, r) => { const e = s.ext[i] || {}, J = s.soc && s.soc.jail; return INN.test(r.type) || !!(J && J.rid === r.id && i === s.playerIdx) || mine(s, r) || (e.kl || []).includes(r.id) || (r.type === 'barracks' && (e.unit !== undefined || !!e.guet)); };
