// www/src/room_use.js — Gestes dans une maison (pur) : ouvrir / fermer la porte depuis le seuil, dormir dans un lit libre,
// se réchauffer à l'âtre, fouiller un coffre (sous les yeux d'un habitant éveillé : un avertissement, puis c'est un vol vu), boire ou
// louer une paillasse au comptoir, prier ou se marier à l'autel (household.js), forger / préparer (ouvre l'Atelier). Un coffre montre les économies et les
// provisions du foyer (outfit.homeChest) : ce qu'on y prend quitte sa bourse et le stock du bourg ; entamé, il reste vide après rechargement
// (s.settings.rooms, quelques octets). La chope sort des fûts du bourg, les sous du comptoir vont à sa caisse.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { roomAt, furnAt, roomById, roomByOut } from './interiors.js';
import { isOpen, setDoor } from './doors.js';
import { sleepAt, sleepMinutes } from './camp.js'; import { warmUp } from './rest.js'; import { BED, bedMenu, useBed, rentBed } from './bed_life.js'; import { useObj, seatOf } from './obj_use.js';
import { weddingAt, homeOf } from './household.js';
import { homeChest } from './outfit.js'; import { townFor, townTake, townPay } from './economy.js';
import { doorLock, chestLock, pickLock, bumpLocked } from './locks.js';
import { knockAt, knockAnswer, knockWanted, rudeOpen } from './knock.js';
import { findStair, useStair } from './stairs.js'; import { takePurse } from './guild_find.js';

const FL = MATH_CAPS.FLAGS, N = {};
const VERB = { bed: 'Dormir', chest: 'Fouiller', hearth: 'Se réchauffer', bar: 'Commander', altar: 'Prier', forge: 'Forger', alch: 'Préparer', seat: 'S\'asseoir', gang: 'Prendre la bourse' };
const NAME = { bed: 'Lit', chest: 'Coffre', hearth: 'Âtre', bar: 'Comptoir', altar: 'Autel', forge: 'Forge', alch: 'Table d\'alchimie', seat: 'Siège', gang: 'Coffre des voleurs' };
const PRI = { chest: 0, bed: 1, bar: 1, altar: 1, forge: 1, alch: 1, gang: -2, hearth: 2, seat: 3 };

const sat = (s, i, x, y) => { for (let j = 0; j < s.npcCount; j++) { const n = getNpc(s, j, N); if (j !== i && n.gridX === x && n.gridY === y && n.bitFlags & FL.ALIVE) return true; } return false; }; // quelqu'un y est déjà
function witness(s, r, idx) { // habitant éveillé dans la pièce
  for (let i = 0; i < s.npcCount; i++) {
    if (i === idx) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.ASLEEP | FL.DEAD) || !(n.bitFlags & FL.CIVIL)) continue;
    if (roomAt.on(r, n.gridX, n.gridY)) return i; // au même niveau
  }
  return -1;
}

// Coffre de la pièce : objet vivant { inv, n0 } (fenêtre de fouille), vide s'il a déjà été entamé dans cette partie.
export function roomChest(s, rid) {
  const d = s.doors || (s.doors = { o: {}, n: 0 }), box = d.ch || (d.ch = {});
  if (box[rid]) return box[rid];
  const r = roomById(rid), done = (s.settings.rooms || []).includes(rid), inv = r && !done ? homeChest(s, rid) : {};
  return (box[rid] = { inv, n0: Object.values(inv).reduce((a, b) => a + b, 0), c0: { ...inv }, x: r ? r.x : 0, y: r ? r.y : 0 });
}
roomChest.sync = (s) => { // coffre entamé -> mémorisé (appelé à la fermeture de la fenêtre et avant chaque nouveau geste)
  const box = s.doors && s.doors.ch; if (!box) return;
  for (const rid in box) {
    const b = box[rid], n = Object.values(b.inv).reduce((a, v) => a + v, 0), L = s.settings.rooms || (s.settings.rooms = []); if (n < b.n0 && !L.includes(+rid)) L.push(+rid);
    for (const k in b.c0) { const d = b.c0[k] - (b.inv[k] | 0); if (d > 0) { homeChest.take(s, +rid, k, d); b.c0[k] -= d; } } // ce qui est sorti quitte la bourse du foyer et le stock du bourg
  }
};

// Meuble utile visé au doigt en (x, y), si le héros est dans la même pièce (sinon null : simple déplacement).
function actionAt(s, p, x, y) {
  const st = findStair.at(s, p, x, y), f = furnAt(x, y), r = roomAt(p.gridX, p.gridY); if (st) return st;
  if (!f || !r || f.room !== r.id || !VERB[f.use]) return null;
  const it = { kind: 'room', sub: f.use, label: VERB[f.use], name: NAME[f.use], rid: r.id, x, y, dist: 1 };
  if (f.use === 'bar') it.menu = barMenu(s); else if (f.use === 'altar') it.menu = altarMenu(s); else if (f.use === 'bed') it.menu = bedMenu(s, r);
  return locked(s, it);
}
const altarMenu = (s) => { const f = (s.ext[s.playerIdx] || {}).fiance; return f != null && getNpc(s, f, N).bitFlags & FL.ALIVE ? [{ k: 'wed', label: 'Se marier' }, { k: 'pray', label: 'Prier' }] : null; }; // fiancé : la noce se dit ici
const barMenu = (s) => [{ k: 'drink', label: 'Boire une chope (3 cuivres)' }, { k: 'sleep', label: `Louer une paillasse (${BED.rent} cuivres) — ${sleepMinutes(s.minute) === 480 ? '8 h' : 'jusqu\'à l\'aube'}` }];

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
  const tag = (rid) => (findRoomAction.tag ? findRoomAction.tag(s, rid) : ''); // commerce fermé : l'heure de l'ardoise (shop_words.js)
  if (o) { // porte vue du seuil (cible prioritaire : door, act_rank.js) ; chez autrui, porte close : on toque d'abord, « Ouvrir » au menu (knock.js)
    const kw = knockWanted(s, s.playerIdx, o), it = locked(s, { kind: 'room', sub: 'door', door: 1, label: isOpen(s, o.id) ? 'Fermer' : 'Ouvrir', name: o.name + tag(o.id), rid: o.id, x: o.in[0], y: o.in[1], dist: 1 });
    if (kw) { const lb = it.label; it.knock = !knockAnswer(s, s.playerIdx, o); if (it.knock) it.label = 'Toquer'; it.menu = [{ k: 'knock', label: 'Toquer' }, { k: it.sub === 'pick' ? 'pick' : 'open', label: lb }]; }
    return it;
  }
  if (!r || !r.in) return null;
  let best = null, bs = 99; const late = (p.fatigue >= 128 || s.minute >= 1200 || s.minute < 360) && useBed.free(s, s.playerIdx, r); // las, ou la nuit (20 h à 6 h), là où l'on a son lit : il passe devant (dans une petite pièce, coffre et âtre sont toujours plus près)
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const f = furnAt(x + i, y + j); if (!f || f.room !== r.id || !VERB[f.use] || furnAt.cut(x, y, x + i, y + j)) continue;
    const sc = (i && j ? 4 : i || j ? 1 : 0) + PRI[f.use] - (late && f.use === 'bed' ? 6 : 0);
    if (sc < bs) { bs = sc; best = { kind: 'room', sub: f.use, label: VERB[f.use], name: NAME[f.use], rid: r.id, x: x + i, y: y + j, dist: 1 }; }
  }
  if (best && best.sub === 'bar') { best.menu = barMenu(s); best.name += tag(r.id); } else if (best && best.sub === 'altar') best.menu = altarMenu(s); else if (best && best.sub === 'bed') best.menu = bedMenu(s, r);
  if (!best && !r.lv && x === r.in[0] && y === r.in[1] && !isOpen(s, r.id)) best = { kind: 'room', sub: 'door', door: 1, label: 'Ouvrir', name: 'Porte', rid: r.id, x: r.out[0], y: r.out[1], dist: 1, inside: true };
  return locked(s, best);
}
findRoomAction.at = actionAt;

// Exécute le geste ; { ok, text, win? } — win = fenêtre à ouvrir (Atelier), le coffre passe par roomChest + fenêtre de fouille.
export function useRoom(s, idx, it, opt) {
  const r = roomById(it.rid), n = getNpc(s, idx, N); if (!r) return { ok: false, text: '' };
  roomChest.sync(s); if (findStair.is(it)) return useStair(s, idx, it, opt); // stairs.js
  if ((it.sub === 'door' || it.what === 'door') && !it.inside && (opt === 'knock' || (!opt && it.knock))) return knockAt(s, idx, r); // sans choix (menu fermé) : toquer // on toque (knock.js)
  if (it.sub === 'pick') return pickLock(s, idx, it.what, r.id); // serrure (locks.js) : la même règle pour tous
  if (it.sub === 'door' && !isOpen(s, r.id) && doorLock(s, r, roomAt(n.gridX, n.gridY) === r)) return { ok: false, text: doorLock.text(s, r) };
  if (it.sub === 'door') { const open = !isOpen(s, r.id), rude = open && !it.inside ? rudeOpen(s, idx, r) : ''; setDoor(s, r.id, open, r.in[0], r.in[1], it.inside ? -1 : 1); return { ok: true, text: rude ? `« ${rude} »` : open ? `${r.name} : la porte s'ouvre.` : 'Porte refermée.' }; }
  if (s.combat) return { ok: false, text: 'Pas le moment !' };
  if (it.sub === 'gang') return takePurse(s, idx, r); // la bourse commune des voleurs (guild_find.js)
  if (it.sub === 'chest') {
    if (n.bitFlags & FL.PRISON) return { ok: false, text: 'Le coffre du geôlier est cadenassé.' }; // un prisonnier ne fouille pas la geôle
    if (chestLock(s, r)) return { ok: false, text: 'Le coffre est fermé à clé.' };
    const H = homeOf(s), own = (H && H.h && roomAt(H.h[0], H.h[1]) === r) || s.domains.some((q) => q.owner === idx && q.room === r.id), d = s.doors || (s.doors = { o: {}, n: 0 });
    if (!own && witness(s, r, idx) >= 0 && !(d.dare === r.id && s.tick - d.dareT < 80)) { d.dare = r.id; d.dareT = s.tick; return { ok: false, text: 'On te regarde. Touche encore à ce coffre et tout le bourg le saura.' }; }
    const b = roomChest(s, r.id); return Object.keys(b.inv).length ? { ok: true, text: '', box: b } : { ok: false, text: 'Le coffre est vide.' };
  }
  if (it.sub === 'seat') { if (sat(s, idx, it.x, it.y)) return { ok: false, text: 'La place est prise.' }; return useObj(s, idx, seatOf.thing(s, seatOf.bed(it.x, it.y)), 'sit'); }
  if (it.sub === 'bed') return useBed(s, idx, it.x, it.y, opt || 'sleep');
  if (it.sub === 'bar') {
    const k = opt || 'drink', cost = 3; if (k === 'sleep') return rentBed(s, idx, r, k, () => sleepAt(s, idx, { x: n.gridX, y: n.gridY }));
    if ((n.copper | 0) < cost) return { ok: false, text: `Il te faut ${cost} cuivres.` };
    const tid = townFor(s, { town: r.town, work: [r.x, r.y] }); // les fûts et la caisse du bourg qui fournit la salle
    if (tid >= 0 && !townTake(s, tid, 'ale', 1)) return { ok: false, text: 'Les fûts sont vides. Plus une goutte avant le prochain brassin.' };
    setNpc(s, idx, { copper: n.copper - cost, thirst: Math.max(0, n.thirst - 120), moral: Math.min(255, n.moral + 10) }); townPay(s, tid, cost);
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
