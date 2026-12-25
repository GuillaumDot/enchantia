// www/src/locks.js — Serrures et crochets (pur, 0 DOM/Three/aléa). Les maisons ferment à clé la nuit (21 h -> 7 h), la geôle toujours ;
// les coffres ont leur serrure, plus ou moins forte selon la pièce ; les poternes des enceintes sont barrées. Qui a un crochet (forgeron,
// arrière-boutique, brigands) peut tenter sa chance : la Traque guide la main, la serrure résiste, le noir complet fait chercher à
// tâtons. Raté : ça grince, le crochet peut casser, les dormeurs voisins s'éveillent ; vu (lumière, light.js), c'est un vol aux yeux
// du bourg. Même règle pour le héros et pour les voleurs des repaires (burglary.js). On ouvre toujours de l'intérieur (sauf la geôle).
// Transitoire : s.lk = { d: portes crochetées, c: coffres, g: poternes (jusqu'à l'aube), cd, msg }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { roomAt, roomById, GATES } from './interiors.js';
import { SETTLEMENTS } from './settlement.js';
import { discLevel, gainXp, D } from './disciplines.js';
import { witnesses, commit, soc } from './repute.js';
import { homeOf } from './household.js';
import { lightAt, litOf } from './light.js';
import { hearNoise } from './patrol.js';
import { noteMethod, adaptOf, ADAPT } from './ward_adapt.js';
import { hasKey, awayShut } from './keys.js';
import { residents } from './owner.js';

const FL = MATH_CAPS.FLAGS, N = {}, M = {};
// Force des serrures (0 = pas de serrure) : porte et coffre, par type de pièce (interiors.js ROOM_FR).
export const DOOR_LOCK = Object.freeze({ cottage: 1, shack: 0, house: 2, manor: 4, farm: 1, cabin: 1, tavern: 0, tavern_port: 0, inn: 0, smithy: 3, temple: 0, chapel: 0, castle: 4, keep: 4,
  barracks: 4, prison: 5, bathhouse: 2, mill: 2, herbalist: 2, stable: 1, black_market: 3, workshop: 2, granary: 3, store: 3, barn: 1, shed: 1 });
export const CHEST_LOCK = Object.freeze({ cottage: 0, shack: 0, house: 1, manor: 3, farm: 0, cabin: 0, tavern: 1, tavern_port: 1, inn: 1, smithy: 2, temple: 3, chapel: 2, castle: 4, keep: 3,
  barracks: 2, prison: 3, bathhouse: 1, mill: 1, herbalist: 1, stable: 0, black_market: 4, workshop: 1, granary: 0, store: 2, barn: 0, shed: 0 });
export const GATE_LOCK = Object.freeze({ hamlet: 1, village: 2, town: 3, city: 4, fort: 4 });
export const ROYAL_LOCK = 5; // le coffre de la demeure où loge le roi (crown.js) : le plus fort de l'île
// base : chance (%) d'un apprenti sur une serrure 0 ; lvl : ce que retire chaque cran ; dark : à tâtons ; snap : casse du crochet ;
// wake : chance qu'un dormeur à 3 cases s'éveille au grincement ; cd : pas entre deux essais ; xp : par cran crocheté.
export const PICK = Object.freeze({ base: 62, lvl: 16, dark: 10, snap: 30, wake: 40, wakeR: 3, cd: 20, xp: 3, min: 6, max: 95, close: 21, open: 7 });

export const lk = (s) => s.lk || (s.lk = { d: {}, c: {}, g: {}, cd: {}, msg: 0 });
const dawnTick = (s) => s.tick + (((PICK.open * 60 - s.minute + 1440) % 1440) || 1440) * 10; // crocheté : ouvert jusqu'au matin
const shut = (s) => s.minute >= PICK.close * 60 || s.minute < PICK.open * 60;
const hasPick = (s, i) => ((s.ext[i] || {}).inv || {}).lockpick > 0;
const better = (s, town, lvl) => (lvl && adaptOf(s, town) & ADAPT.pick ? lvl + 1 : lvl); // serrures changées après deux effractions (ward_adapt.js)

// La pièce r est-elle au héros (foyer, maison achetée, chambre louée) ?
export function mine(s, r) {
  const H = homeOf(s), S = soc(s);
  return !!r && ((H && H.h && roomAt(H.h[0], H.h[1]) === r) || (S.own && roomAt(S.own[0], S.own[1]) === r) || s.domains.some((d) => d.owner === s.playerIdx && d.room === r.id));
}
// Force de la serrure qui ferme la porte de r pour who venu de dehors (inside : de dedans), 0 si elle s'ouvre. Fermée la nuit, et le jour
// quand tout le foyer est sorti (keys.awayShut) ; qui a la clé (foyer, commis, double au sac) ouvre.
export function doorLock(s, r, inside = false, who = s.playerIdx) {
  if (!r) return 0;
  const lvl = better(s, r.town, DOOR_LOCK[r.type] | 0) + (doorLock.mem && DOOR_LOCK[r.type] ? doorLock.mem(s, residents(s, r.id)) : 0); // volé, il a changé sa serrure (scars.js)
  if (!lvl || (inside && r.type !== 'prison') || lk(s).d[r.id] > s.tick || (who === s.playerIdx && mine(s, r)) || (r.type !== 'prison' && hasKey(s, who, 'door', r.id))) return 0;
  return r.type === 'prison' || shut(s) || awayShut(s, r) ? lvl : 0;
}
doorLock.why = (s, r) => (r && r.type === 'prison' ? 'jail' : shut(s) ? 'night' : 'away'); // pourquoi c'est fermé (bandeau)
doorLock.text = (s, r) => { const w = r && doorLock.slate && doorLock.slate(s, r.id), y = doorLock.why(s, r); return w ? `Fermé à clé : ${w}` : y === 'away' ? 'Fermé à clé : il n\'y a personne.' : 'Fermé à clé pour la nuit.'; }; // slate : l'ardoise d'un commerce (shop_words.js)
doorLock.stranger = (s, r) => !!r && !!(DOOR_LOCK[r.type] | 0) && (shut(s) || awayShut(s, r)); // fermée pour qui n'a pas la clé (effraction : intrude.js)
// Force de la serrure du coffre de r, 0 s'il s'ouvre (chez soi, clé en poche, déjà crocheté, ou vidé).
export function chestLock(s, r, who = s.playerIdx) {
  if (!r) return 0;
  const lvl = better(s, r.town, chestLock.royal(s, r) ? ROYAL_LOCK : CHEST_LOCK[r.type] | 0) + (doorLock.mem && CHEST_LOCK[r.type] ? doorLock.mem(s, residents(s, r.id)) : 0);
  if (!lvl || lk(s).c[r.id] > s.tick || (who === s.playerIdx && mine(s, r)) || hasKey(s, who, 'chest', r.id) || (s.settings.rooms || []).includes(r.id)) return 0;
  return lvl;
}
chestLock.royal = (s, r) => !!r && r.type === 'manor' && residents(s, r.id).some((j) => (s.ext[j] || {}).job === 'king');
export function gateLock(s, g, who = s.playerIdx) {
  if (!g || g.cells.length > 2 || lk(s).g[g.id] > s.tick || hasKey(s, who, 'gate', g.id)) return 0; // une herse ne se crochète pas : seulement les poternes ; la clé du garde l'ouvre
  const t = SETTLEMENTS[g.town]; return better(s, g.town, GATE_LOCK[t && t.kind] || 2);
}

// Chance (%) que i crochète une serrure de force lvl en (x, y) ; sk : autre savoir que la Traque (le Cercle pour un sceau, lock_mech.js).
export function pickChance(s, i, lvl, x, y, sk = discLevel(s, i, D.TRAQUE)) {
  const dark = lightAt(s, x, y) < 0.12 && !litOf(s, i);
  return Math.max(PICK.min, Math.min(PICK.max, PICK.base + sk - lvl * PICK.lvl - (dark ? PICK.dark : 0)));
}

// Grincement : les dormeurs proches peuvent s'éveiller (ceux de la pièce si on est dedans ou sur le seuil).
function creak(s, x, y, by, salt) {
  const out = [];
  for (let j = 0; j < s.npcCount; j++) {
    if (j === by) continue;
    const n = getNpc(s, j, M); if ((n.bitFlags & (FL.ALIVE | FL.ASLEEP | FL.DEAD | FL.BEAST)) !== (FL.ALIVE | FL.ASLEEP)) continue;
    if (Math.max(Math.abs(n.gridX - x), Math.abs(n.gridY - y)) > PICK.wakeR) continue;
    if ((hash2D(j, s.tick + salt, s.seed ^ 0x3a7) >>> 0) % 100 >= PICK.wake) continue;
    setNpc(s, j, { bitFlags: n.bitFlags & ~FL.ASLEEP }); if (s.wd && s.wd.doze) delete s.wd.doze[j];
    const r = s.rt && s.rt[j]; if (r) r.wk = s.tick + 300; // éveillé en sursaut : il ne se rendort pas tout de suite
    out.push(j); s.events.push({ t: 'lock', k: 'woken', idx: j, by, x: n.gridX, y: n.gridY, tick: s.tick });
  }
  hearNoise(s, x, y, out.length ? 12 : 6); // le guet entend grincer : le plus proche vient voir (patrol.js)
  return out;
}
// Vu en train de crocheter : pour le héros, un vol aux yeux du bourg ; pour un voleur des repaires, on crie au voleur (burglary.js).
function seen(s, i, x, y, town) {
  const W = witnesses(s, x, y, i); if (!W.length) return -1;
  if (i === s.playerIdx) commit(s, 'theft', x, y, { town, wit: [] });
  s.events.push({ t: 'lock', k: 'cry', idx: W[0], tg: i, x, y, tick: s.tick });
  return W[0];
}

// Tente de crocheter : what 'door' | 'chest' (id = pièce) | 'gate' (id = porte des enceintes). -> { ok, text, picked, cry, clip }
export function pickLock(s, i, what, id) {
  const L = lk(s), { r, g, x, y, town } = pickLock.at(what, id);
  const lvl = what === 'gate' ? gateLock(s, g, i) : what === 'chest' ? chestLock(s, r, i) : doorLock(s, r, false, i);
  if (!lvl) return { ok: true, picked: true, text: 'Ce n\'est pas fermé.' };
  if (!hasPick(s, i)) return { ok: false, text: 'Fermé à clé. Il te faudrait un crochet (forgeron, arrière-boutique).' };
  if (L.cd[i] > s.tick) return { ok: false, text: 'Doucement… tes doigts tremblent encore.' };
  L.cd[i] = s.tick + PICK.cd; if (i === s.playerIdx) noteMethod(s, town, 'pick');
  const salt = id * 7 + (what === 'gate' ? 3 : what === 'chest' ? 1 : 0), h = hash2D(s.tick, salt, s.seed ^ 0x10c4) >>> 0, pct = pickChance(s, i, lvl, x, y);
  if (h % 100 < pct) {
    pickLock.open(s, i, what, id, lvl, x, y);
    const w = seen(s, i, x, y, town);
    return { ok: true, picked: true, cry: w, clip: 'loot_chest', text: (what === 'chest' ? 'Clic. Le couvercle se soulève.' : what === 'gate' ? 'Le pêne cède : la poterne s\'entrouvre.' : 'Clic. La porte cède sans bruit.') + (w >= 0 ? ' « Au voleur ! »' : '') };
  }
  gainXp(s, i, D.TRAQUE, 1);
  const e = s.ext[i], snap = ((h >>> 8) % 100) < PICK.snap - (discLevel(s, i, D.TRAQUE) >> 2);
  if (snap) e.inv.lockpick--;
  s.events.push({ t: 'lock', k: 'fail', what, id, idx: i, x, y, snap, tick: s.tick });
  const woke = creak(s, x, y, i, salt), w = woke.length ? seen(s, i, x, y, town) : -1;
  return { ok: false, cry: w, clip: 'loot_chest', text: (snap ? 'Le crochet casse dans la serrure.' : `La serrure résiste (${pct} %).`) + (w >= 0 ? ' Quelqu\'un s\'est réveillé : « Au voleur ! »' : woke.length ? ' On remue, à côté…' : '') };
}

// Où est la serrure (porte : le seuil ; coffre : la pièce ; poterne ou treuil : la porte des enceintes) ; ce qui se passe quand elle cède ;
// le grincement et le témoin, pour le mini-jeu (pick_job.js) : mêmes suites que le coup de dé.
pickLock.at = (what, id) => { const g = what === 'gate' || what === 'winch' ? GATES[id - 1] : null, r = g ? null : roomById(id); return { r, g, x: g ? g.x : r ? (what === 'door' ? r.out[0] : r.x) : 0, y: g ? g.y : r ? (what === 'door' ? r.out[1] : r.y) : 0, town: g ? g.town : r ? r.town : -1 }; };
pickLock.open = (s, i, what, id, lvl, x, y, sk = D.TRAQUE) => {
  const L = lk(s), until = dawnTick(s); if (what === 'gate') L.g[id] = until; else if (what === 'chest') L.c[id] = until; else if (what === 'door') L.d[id] = until;
  gainXp(s, i, sk, PICK.xp * lvl);
  s.events.push({ t: 'lock', k: 'picked', what, id, idx: i, x, y, tick: s.tick });
};
pickLock.creak = creak; pickLock.seen = seen; pickLock.has = hasPick;

// Dans le doors.bumpDoor : la porte poussée est-elle fermée à clé pour i ? Annonce une fois par porte et par 3 s.
export function bumpLocked(s, r, i, x0, y0) {
  if (i !== s.playerIdx) return false;
  const lvl = doorLock(s, r, roomAt(x0, y0) === r); if (!lvl) return false;
  const L = lk(s); if (!(L.msg > s.tick && L.mr === r.id)) { L.msg = s.tick + 30; L.mr = r.id; s.events.push({ t: 'lock', k: 'locked', what: 'door', id: r.id, idx: i, pick: hasPick(s, i), why: doorLock.why(s, r), x: r.out[0], y: r.out[1], tick: s.tick }); }
  return true;
}
bumpLocked.has = hasPick; bumpLocked.quiet = (s, r, x0, y0) => doorLock(s, r, roomAt(x0, y0) === r) > 0; // sans rien annoncer (doors.bumpDoor.aim)

// Une fois par seconde : le héros qui rôde dans la maison d'autrui la nuit, debout ou torche au poing, peut réveiller un dormeur.
export function stepLocks(s) {
  if (s.tick % 10 || s.playerIdx < 0 || s.combat) return 0;
  const i = s.playerIdx, p = getNpc(s, i, N), r = roomAt(p.gridX, p.gridY); if (!r || !r.in || mine(s, r) || !shut(s)) return 0;
  const noise = (p.posture % 3 ? 2 : 6) + (litOf(s, i) ? 18 : 0); let k = 0; // % par seconde, par dormeur à 2 cases
  for (let j = 0; j < s.npcCount; j++) {
    if (j === i) continue;
    const n = getNpc(s, j, M); if ((n.bitFlags & (FL.ALIVE | FL.ASLEEP | FL.BEAST)) !== (FL.ALIVE | FL.ASLEEP) || roomAt(n.gridX, n.gridY) !== r) continue;
    if (Math.max(Math.abs(n.gridX - p.gridX), Math.abs(n.gridY - p.gridY)) > 2 || (hash2D(j, s.tick, s.seed ^ 0x51e) >>> 0) % 100 >= noise) continue;
    setNpc(s, j, { bitFlags: n.bitFlags & ~FL.ASLEEP }); const rt = s.rt && s.rt[j]; if (rt) rt.wk = s.tick + 300;
    s.events.push({ t: 'lock', k: 'woken', idx: j, by: i, x: n.gridX, y: n.gridY, tick: s.tick }); k++;
    noteMethod(s, r.town, 'night'); // éveillé, il réagit selon son caractère (intrude.js)
  }
  return k;
}
