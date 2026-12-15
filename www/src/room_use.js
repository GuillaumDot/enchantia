// www/src/room_use.js — Gestes dans une maison (pur) : ouvrir / fermer la porte depuis le seuil, dormir dans un lit libre,
// se réchauffer à l'âtre, fouiller un coffre (sous les yeux d'un habitant éveillé : un avertissement, puis c'est un vol vu), boire ou
// louer une paillasse au comptoir, prier ou se marier à l'autel (household.js), forger / préparer (ouvre l'Atelier). Contenu des coffres déterministe (graine + pièce) ;
// un coffre entamé reste vide après rechargement (s.settings.rooms, quelques octets).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { roomAt, furnAt, roomById, roomByOut } from './interiors.js';
import { isOpen, setDoor } from './doors.js';
import { sleepAt, sleepMinutes } from './camp.js'; import { warmUp } from './rest.js';
import { weddingAt, homeOf } from './household.js';
import { doorLock, chestLock, pickLock, bumpLocked } from './locks.js';

const FL = MATH_CAPS.FLAGS, N = {};
const VERB = { bed: 'Dormir', chest: 'Fouiller', hearth: 'Se réchauffer', bar: 'Commander', altar: 'Prier', forge: 'Forger', alch: 'Préparer' };
const NAME = { bed: 'Lit', chest: 'Coffre', hearth: 'Âtre', bar: 'Comptoir', altar: 'Autel', forge: 'Forge', alch: 'Table d\'alchimie' };
const PRI = { chest: 0, bed: 1, bar: 1, altar: 1, forge: 1, alch: 1, hearth: 2 };
const LOOT = { // [objet, quantité max] ; le cuivre varie de moitié
  cottage: [['bread', 2], ['copper', 8], ['herb', 2]], house: [['bread', 2], ['copper', 18], ['bandage', 1], ['torch', 1]], manor: [['copper', 70], ['bandage', 2], ['relic', 1]],
  farm: [['bread', 3], ['meat', 2], ['rope', 1], ['copper', 6]], cabin: [['plank', 3], ['rope', 1], ['meat', 1], ['copper', 5]], smithy: [['dagger_iron', 1], ['stone', 3], ['copper', 25]],
  barracks: [['arrow', 8], ['bandage', 2], ['torch', 2], ['copper', 15]], prison: [['rope', 2], ['copper', 10], ['bandage', 1]], black_market: [['relic', 1], ['copper', 90], ['dagger_iron', 1], ['lockpick', 2]]
};

function witness(s, r, idx) { // habitant éveillé dans la pièce
  for (let i = 0; i < s.npcCount; i++) {
    if (i === idx) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.ASLEEP | FL.DEAD) || !(n.bitFlags & FL.CIVIL)) continue;
    if (roomAt(n.gridX, n.gridY) === r) return i;
  }
  return -1;
}
function sleeper(s, x, y, idx) { for (let i = 0; i < s.npcCount; i++) { if (i === idx) continue; const n = getNpc(s, i, N); if (n.gridX === x && n.gridY === y && n.bitFlags & FL.ALIVE) return true; } return false; }

// Coffre de la pièce : objet vivant { inv, n0 } (fenêtre de fouille), vide s'il a déjà été entamé dans cette partie.
export function roomChest(s, rid) {
  const d = s.doors || (s.doors = { o: {}, n: 0 }), box = d.ch || (d.ch = {});
  if (box[rid]) return box[rid];
  const r = roomById(rid), inv = {}, done = (s.settings.rooms || []).includes(rid);
  if (r && !done) (LOOT[r.type] || LOOT.house).forEach(([k, q], i) => { const h = hash2D(rid * 7 + i, 91, s.seed) >>> 0, n = k === 'copper' ? Math.ceil(q / 2) + (h % (q >> 1 || 1)) : h % (q + 1); if (n > 0) inv[k] = n; });
  return (box[rid] = { inv, n0: Object.values(inv).reduce((a, b) => a + b, 0), x: r ? r.x : 0, y: r ? r.y : 0 });
}
roomChest.sync = (s) => { // coffre entamé -> mémorisé (appelé à la fermeture de la fenêtre et avant chaque nouveau geste)
  const box = s.doors && s.doors.ch; if (!box) return;
  for (const rid in box) { const b = box[rid], n = Object.values(b.inv).reduce((a, v) => a + v, 0), L = s.settings.rooms || (s.settings.rooms = []); if (n < b.n0 && !L.includes(+rid)) L.push(+rid); }
};

// Meuble utile visé au doigt en (x, y), si le héros est dans la même pièce (sinon null : simple déplacement).
function actionAt(s, p, x, y) {
  const f = furnAt(x, y), r = roomAt(p.gridX, p.gridY);
  if (!f || !r || f.room !== r.id || !VERB[f.use]) return null;
  const it = { kind: 'room', sub: f.use, label: VERB[f.use], name: NAME[f.use], rid: r.id, x, y, dist: 1 };
  if (f.use === 'bar') it.menu = barMenu(s); else if (f.use === 'altar') it.menu = altarMenu(s);
  return locked(s, it);
}
const altarMenu = (s) => { const f = (s.ext[s.playerIdx] || {}).fiance; return f != null && getNpc(s, f, N).bitFlags & FL.ALIVE ? [{ k: 'wed', label: 'Se marier' }, { k: 'pray', label: 'Prier' }] : null; }; // fiancé : la noce se dit ici
const barMenu = (s) => [{ k: 'drink', label: 'Boire une chope (3 cuivres)' }, { k: 'sleep', label: `Louer une paillasse (10 cuivres) — ${sleepMinutes(s.minute) === 480 ? '8 h' : 'jusqu\'à l\'aube'}` }];

// Coffre fermé à clé -> geste « Crocheter » (ou simple constat sans crochet) ; porte close la nuit, vue du seuil, de même.
function locked(s, it) {
  if (!it || (it.sub !== 'chest' && it.sub !== 'door')) return it;
  const r = roomById(it.rid), lvl = it.sub === 'chest' ? chestLock(s, r) : !isOpen(s, it.rid) && doorLock(s, r, it.inside);
  if (!lvl) return it;
  const has = bumpLocked.has(s, s.playerIdx);
  return Object.assign(it, { sub: 'pick', what: it.sub, lvl, label: has ? (it.sub === 'chest' ? 'Crocheter le coffre' : 'Crocheter') : 'Fermé à clé' });
}

// Geste possible pour le héros en p : porte depuis le seuil (dehors ou dedans), sinon meuble utile voisin dans la pièce.
export function findRoomAction(s, p) {
  const x = p.gridX, y = p.gridY, r = roomAt(x, y), o = r ? null : roomByOut(x, y);
  if (o) return locked(s, { kind: 'room', sub: 'door', label: isOpen(s, o.id) ? 'Fermer' : 'Ouvrir', name: o.name, rid: o.id, x: o.in[0], y: o.in[1], dist: 1 });
  if (!r || !r.in) return null;
  let best = null, bs = 99;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const f = (i || j) && furnAt(x + i, y + j); if (!f || f.room !== r.id || !VERB[f.use]) continue;
    const sc = (i && j ? 4 : 0) + PRI[f.use];
    if (sc < bs) { bs = sc; best = { kind: 'room', sub: f.use, label: VERB[f.use], name: NAME[f.use], rid: r.id, x: x + i, y: y + j, dist: 1 }; }
  }
  if (best && best.sub === 'bar') best.menu = barMenu(s); else if (best && best.sub === 'altar') best.menu = altarMenu(s);
  if (!best && x === r.in[0] && y === r.in[1] && !isOpen(s, r.id)) best = { kind: 'room', sub: 'door', label: 'Ouvrir', name: 'Porte', rid: r.id, x: r.out[0], y: r.out[1], dist: 1, inside: true };
  return locked(s, best);
}
findRoomAction.at = actionAt;

// Exécute le geste ; { ok, text, win? } — win = fenêtre à ouvrir (Atelier), le coffre passe par roomChest + fenêtre de fouille.
export function useRoom(s, idx, it, opt) {
  const r = roomById(it.rid), n = getNpc(s, idx, N); if (!r) return { ok: false, text: '' };
  roomChest.sync(s);
  if (it.sub === 'pick') return pickLock(s, idx, it.what, r.id); // serrure (locks.js) : la même règle pour tous
  if (it.sub === 'door' && !isOpen(s, r.id) && doorLock(s, r, roomAt(n.gridX, n.gridY) === r)) return { ok: false, text: 'Fermé à clé pour la nuit.' };
  if (it.sub === 'door') { const open = !isOpen(s, r.id); setDoor(s, r.id, open, r.in[0], r.in[1]); return { ok: true, text: open ? `${r.name} : la porte s'ouvre.` : 'Porte refermée.' }; }
  if (s.combat) return { ok: false, text: 'Pas le moment !' };
  if (it.sub === 'chest') {
    if (n.bitFlags & FL.PRISON) return { ok: false, text: 'Le coffre du geôlier est cadenassé.' }; // un prisonnier ne fouille pas la geôle
    if (chestLock(s, r)) return { ok: false, text: 'Le coffre est fermé à clé.' };
    const H = homeOf(s), own = (H && H.h && roomAt(H.h[0], H.h[1]) === r) || s.domains.some((q) => q.owner === idx && q.room === r.id), d = s.doors || (s.doors = { o: {}, n: 0 });
    if (!own && witness(s, r, idx) >= 0 && !(d.dare === r.id && s.tick - d.dareT < 80)) { d.dare = r.id; d.dareT = s.tick; return { ok: false, text: 'On te regarde. Touche encore à ce coffre et tout le bourg le saura.' }; }
    const b = roomChest(s, r.id); return Object.keys(b.inv).length ? { ok: true, text: '', box: b } : { ok: false, text: 'Le coffre est vide.' };
  }
  if (it.sub === 'bed') {
    if (sleeper(s, it.x, it.y, idx)) return { ok: false, text: 'Le lit est occupé.' };
    return sleepAt(s, idx, { x: n.gridX, y: n.gridY });
  }
  if (it.sub === 'bar') {
    const k = opt || 'drink', cost = k === 'sleep' ? 10 : 3;
    if ((n.copper | 0) < cost) return { ok: false, text: `Il te faut ${cost} cuivres.` };
    if (k === 'sleep') { const q = sleepAt(s, idx, { x: n.gridX, y: n.gridY }); if (q.ok) setNpc(s, idx, { copper: getNpc(s, idx, N).copper - cost }); return q; }
    setNpc(s, idx, { copper: n.copper - cost, thirst: Math.max(0, n.thirst - 120), moral: Math.min(255, n.moral + 10) });
    return { ok: true, text: 'Une chope bien fraîche. Ça va mieux.', clip: 'drink_potion' };
  }
  if (it.sub === 'hearth') { warmUp(s, idx); return { ok: true, text: n.cold > 20 ? 'La chaleur de l\'âtre chasse le froid.' : 'Tu te réchauffes à l\'âtre.', clip: 'sit_ground' }; }
  if (it.sub === 'altar' && opt === 'wed') return weddingAt(s, idx, it.x, it.y);
  if (it.sub === 'altar') {
    const d = s.doors || (s.doors = { o: {}, n: 0 });
    if (d.pray === s.day) return { ok: true, text: 'Tu te recueilles un instant.' };
    d.pray = s.day; setNpc(s, idx, { hp: Math.min(n.maxHp, n.hp + Math.ceil(n.maxHp * 0.15)), moral: Math.min(255, n.moral + 15) });
    return { ok: true, text: 'Tu pries. Tes plaies te pèsent moins.' };
  }
  return { ok: true, text: '', win: it.sub === 'forge' ? 'forge' : it.sub === 'alch' ? 'alchemy' : 'craft' }; // forge, table d'alchimie : la page de l'Atelier qui leur correspond
}
