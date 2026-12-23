// www/src/burglary.js — Les voleurs des repaires (pur, 0 DOM/Three/aléa). Au cœur de la nuit (1 h -> 4 h), un repaire de brigands
// vivant envoie parfois l'un des siens cambrioler une maison du bourg le plus proche ; d'autant plus souvent que la nuit est noire
// (light.js : nouvelle lune, nuages). Mêmes règles que pour le héros (locks.js) : il crochète la porte avec la Traque de son rang,
// le grincement peut réveiller la maison (« Au voleur ! » -> alerte), le guet le voit s'il passe dans la lumière (ward_watch.js : un
// brigand repéré = alerte). Loin du héros, la nuit se joue en un tirage (guet, serrure) ; près de lui, le voleur marche vraiment
// jusqu'à la porte, entre, vide le coffre et repart vers le repaire avec le butin (sur lui : qui l'abat le reprend). Sauvé :
// s.w.bg { bourg: [jour, pièce, pris] } (dernier cambriolage, pour les bavardages du guet). Transitoire : s.wd.tf.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { ROOMS, roomById, roomAt } from './interiors.js';
import { wd, wardOf, wardStrength, raiseWard, WARD } from './ward.js';
import { ambient, lightAt } from './light.js';
import { doorLock, pickLock, pickChance, mine } from './locks.js';
import { npcPick } from './pick_halt.js';
import { roomChest } from './room_use.js';
import { noteMethod } from './ward_adapt.js';
import { npcCaught } from './theft_law.js';
import { send, creepOf, drop } from './infiltrate.js'; import { stoop } from './stance.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, NEAR = MATH_CAPS.NEAR_M / MATH_CAPS.CELL_M;
// base : % par heure de nuit sans lune (presque rien sous la pleine lune) ; rest : jours entre deux coups d'un même repaire ;
// reach : distance repaire -> bourg (cases) ; guard : % de prise par point de force du guet (+ vigilance) ; job, stay : pas.
export const THIEF = Object.freeze({ h0: 1, h1: 4, base: 16, dim: 2.6, rest: 4, reach: 130, guard: 4, catchMax: 75, job: 3000, stay: 150 });
const LOOT = /^(house|cottage|manor|smithy|farm|herbalist|mill|black_market)$/;
const cheb = (a, x, y) => Math.max(Math.abs(a.gridX - x), Math.abs(a.gridY - y));
const tf = (s) => { const W = wd(s); return W.tf || (W.tf = { k: -1, d: {}, a: null }); };
const bg = (s) => (s.w ? s.w.bg || (s.w.bg = {}) : {});

let BY = null; // pièces cambriolables par bourg (au premier usage)
function roomsOf(town) {
  if (!BY) { BY = new Map(); for (const r of ROOMS) if (r.in && LOOT.test(r.type)) (BY.get(r.town) || BY.set(r.town, []).get(r.town)).push(r); }
  return BY.get(town) || [];
}
// Repaires vivants -> leurs brigands (éveillés ou non).
function gangs(s) {
  const G = new Map();
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || !(e.town >= 100) || (SITES[e.town - 100] || {}).kind !== 'bandit' || e.follow) continue;
    const n = getNpc(s, i, N); if ((n.bitFlags & (FL.ALIVE | FL.DEAD | FL.HOSTILE | FL.BEAST | FL.COMBAT)) !== (FL.ALIVE | FL.HOSTILE)) continue;
    (G.get(e.town) || G.set(e.town, []).get(e.town)).push(i);
  }
  return G;
}
// Bourg visé : le plus proche du repaire (pas un carrefour), puis une maison pas encore vidée, qui n'est pas au héros.
function targetOf(s, camp, salt) {
  const c = SITES[camp - 100]; let t = null, bd = THIEF.reach;
  for (const q of SETTLEMENTS) { if (!(q.r > 0) || q.kind === 'cross') continue; const d = Math.hypot(q.x - c.x, q.y - c.y); if (d < bd) { bd = d; t = q; } }
  const done = s.settings.rooms || [], R = t ? roomsOf(t.id).filter((r) => !done.includes(r.id) && !mine(s, r)) : [];
  return R.length ? R[(hash2D(camp, salt, s.seed ^ 0xb61) >>> 0) % R.length] : null;
}
// Le butin du coffre passe au voleur ; la maison est notée vidée.
function rob(s, i, r) {
  const b = roomChest(s, r.id), e = s.ext[i] || (s.ext[i] = {}), inv = e.inv || (e.inv = {}); let c = 0;
  for (const k in b.inv) { if (k === 'copper') c += b.inv[k]; else inv[k] = (inv[k] | 0) + b.inv[k]; delete b.inv[k]; }
  roomChest.sync(s); if (!(s.settings.rooms || []).includes(r.id)) (s.settings.rooms || (s.settings.rooms = [])).push(r.id);
  if (c) setNpc(s, i, { copper: getNpc(s, i, N).copper + c });
  return c;
}
function news(s, r, caught, by) {
  bg(s)[r.town] = [s.day, r.id, caught ? 1 : 0]; if (!caught) noteMethod(s, r.town, 'pick'); // deux maisons forcées : de meilleures serrures (ward_adapt.js)
  raiseWard(s, r.town, caught ? WARD.vigil >> 1 : WARD.vigil);
  s.events.push({ t: 'ward', k: caught ? 'thief' : 'burgled', p: r.town, rid: r.id, idx: by, x: r.out[0], y: r.out[1], tick: s.tick });
}
// Case sombre et libre à 6-10 cases de la porte, hors de vue du héros, dans l'enceinte s'il y en a une.
function lurk(s, i, r, p) {
  const t = SETTLEMENTS[r.town], walled = t && t.walls && t.walls.length; let best = null, bv = 9;
  for (let d = 6; d <= 10; d += 2) for (let a = 0; a < 16; a++) {
    const x = Math.round(r.out[0] + Math.cos(a * 0.3927) * d), y = Math.round(r.out[1] + Math.sin(a * 0.3927) * d);
    if (cheb(p, x, y) < 8 || roomAt(x, y) || (walled && Math.hypot(x - t.x, y - t.y) > t.r - 2) || (s.blocked && s.blocked(x, y, i))) continue;
    const v = lightAt(s, x, y); if (v < bv) { bv = v; best = [x, y]; }
  }
  return best;
}

// Une nuit, au loin : le guet le prend, la serrure résiste, ou la maison est vidée.
function far(s, i, r) {
  const W = wardOf(s, r.town), h = hash2D(i, r.id, s.seed ^ s.day) >>> 0, dark = 1 - Math.min(1, lightAt(s, r.out[0], r.out[1]) * 2);
  const catchP = Math.min(THIEF.catchMax, wardStrength(s, r.town) * THIEF.guard + W.v) * (0.5 + 0.5 * (1 - dark));
  if (h % 100 < catchP) { news(s, r, true, i); npcCaught(s, i, r.town); return 'caught'; } // pris : même échelle que le héros (theft_law.js)
  const lvl = doorLock(s, r, false, i); if (lvl && ((h >>> 8) % 100) >= pickChance(s, i, lvl, r.out[0], r.out[1])) return 'foiled';
  rob(s, i, r); news(s, r, false, i); return 'robbed';
}

// Près du héros : le voleur va à la porte, crochète, entre, vide le coffre, repart. Fin du coup : retour au repaire.
function live(s, a, raiseAlarm) {
  const W = wd(s), i = a.i, n = getNpc(s, i, N), r = roomById(a.rid), e = s.ext[i] || {};
  const end = () => { npcPick.end(s, i); drop(s, i); delete W.rally[i]; delete e.go; if (e.town < 100) delete e.calm; const c = SITES[e.town - 100]; if (c && (n.bitFlags & FL.ALIVE) && !(n.bitFlags & FL.COMBAT) && cheb(getNpc(s, s.playerIdx, P), n.gridX, n.gridY) > 12) setNpc(s, i, { gridX: Math.round(c.x), gridY: Math.round(c.y) }); tf(s).a = null; };
  if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.DEAD | FL.COMBAT) || s.tick > a.t) return end();
  const run = () => { a.st = 'flee'; drop(s, i); delete e.go; W.rally[i] = { x: a.sp[0], y: a.sp[1], t: s.tick + 900 }; }; // il détale, par les rues
  const slip = () => { a.st = 'flee'; if (!send(s, i, a.sp[0], a.sp[1], { r: 1, time: 900, bold: 1 })) run(); }; // il repart comme il est venu, d'ombre en ombre (infiltrate.js)
  if (a.st !== 'flee' && W.al[r.town] > s.tick) run(); // l'alerte sonne
  const c = creepOf(s, i);
  if (a.st === 'go') {
    if (cheb(n, r.out[0], r.out[1]) <= 1) { a.st = 'pick'; drop(s, i, true); }
    else if (!c) return end();
    else if (c.st === 'seen') { const by = c.by, hero = by === s.playerIdx; s.events.push({ t: 'lurker', idx: i, by, x: n.gridX, y: n.gridY, tick: s.tick }); if (!hero && by >= 0) raiseAlarm(s, r.town, by, i, 'bandit'); run(); } // un passant, un garde, le héros l'a surpris dans l'ombre
    else if (c.st === 'late') { slip(); return a.st; }
  }
  if (a.st === 'pick') { stoop(s, i, 1, 30, 'thief'); // accroupi devant la serrure ; il y passe le temps que demande la serrure (pick_halt.npcPick) : qui le voit peut l'interpeller
    const j = npcPick(s, i, 'door', r.id), q = j.halt || s.tick < j.until ? null : pickLock(s, i, 'door', r.id);
    if (j.halt === 'fight') return end(); // il fait face à qui l'a interpellé
    if (q) j.until = s.tick + j.d;
    if (q && q.cry >= 0) raiseAlarm(s, r.town, q.cry, i, 'bandit');
    if (q && q.picked) { npcPick.end(s, i); a.st = 'in'; a.t2 = s.tick + THIEF.stay; setNpc(s, i, { gridX: roomAt.x(r, r.x, 0), gridY: r.y }); }
    else if (j.halt || (q && !((e.inv || {}).lockpick > 0))) { npcPick.end(s, i); run(); } // interpellé, ou crochet cassé : il détale
  } else if (a.st === 'in' && s.tick >= a.t2) {
    rob(s, i, r); news(s, r, false, i); setNpc(s, i, { gridX: r.out[0], gridY: r.out[1] });
    slip();
  } else if (a.st === 'flee') {
    if (c && c.st === 'seen') run(); // surpris en repartant : il court
    if (cheb(n, a.sp[0], a.sp[1]) <= 1 || (c && c.st === 'late') || cheb(getNpc(s, s.playerIdx, P), n.gridX, n.gridY) > NEAR) return end();
  }
  return a.st;
}

// Le voleur i s'en prend à la maison r : sous les yeux du héros pour de vrai, sinon en un calcul.
function strikeAt(s, T, i, r, p) {
  const sp = cheb(p, r.out[0], r.out[1]) > NEAR + 8 || T.a ? null : lurk(s, i, r, p), e = s.ext[i]; if (!sp) return far(s, i, r);
  const n = getNpc(s, i, N); setNpc(s, i, { gridX: sp[0], gridY: sp[1], bitFlags: n.bitFlags & ~FL.ASLEEP });
  e.calm = s.tick + THIEF.job; // il a mieux à faire que de chercher querelle au héros (threat.isThreat)
  send(s, i, r.out[0], r.out[1], { r: 1, time: THIEF.job, unseen: 1, bold: 1 });
  T.a = { i, rid: r.id, st: 'go', sp, t: s.tick + THIEF.job }; return 'live';
}
// La maison que vise un voleur du bourg : pas la sienne, ni celle du héros, ni une déjà vidée.
function localTarget(s, i, town, key) {
  const h = (s.ext[i] || {}).house, done = s.settings.rooms || [], R = roomsOf(town).filter((r) => !done.includes(r.id) && !mine(s, r) && !(h && Math.max(Math.abs(h[0] - r.x), Math.abs(h[1] - r.y)) <= 4));
  return R.length ? R[(hash2D(i, key, s.seed ^ 0xb62) >>> 0) % R.length] : null;
}

// Une fois par seconde (ward_watch.stepWard). raiseAlarm vient de ward_watch.js (pas d'import croisé).
export function stepBurglary(s, raiseAlarm) {
  if (s.tick % 10 || s.playerIdx < 0 || s.combat) return null;
  const T = tf(s); if (T.a) return live(s, T.a, raiseAlarm);
  const h = Math.floor(s.minute / 60), key = s.day * 24 + h;
  if (h < THIEF.h0 || h >= THIEF.h1 || T.k === key) return null;
  T.k = key; let out = null; const hit = (i, r) => { const q = strikeAt(s, T, i, r, p); if (out !== 'live') out = q; };
  const p = getNpc(s, s.playerIdx, P), chance = THIEF.base * Math.max(0, 1 - ambient(s) * THIEF.dim);
  for (const [camp, gang] of gangs(s)) {
    if (s.day - (T.d[camp] ?? -99) < THIEF.rest || (hash2D(camp, key, s.seed ^ 0x7e1) >>> 0) % 100 >= chance) continue;
    T.d[camp] = s.day;
    const r = targetOf(s, camp, key), i = gang[(hash2D(key, camp, s.seed) >>> 0) % gang.length], e = s.ext[i]; if (!r) continue;
    e.inv = e.inv || {}; if (!(e.inv.lockpick > 0)) e.inv.lockpick = 1; // le voleur de la bande a ses crochets
    hit(i, r);
  }
  if (stepBurglary.local) for (const [i, town] of stepBurglary.local(s, key, T.d, chance)) { const r = localTarget(s, i, town, key); if (r) hit(i, r); } // un voisin sans scrupule (pilfer_goals.js)
  return out;
}
stepBurglary.local = null; // (s, heure, dernier coup par bourg, chance) -> [[voleur, bourg]]
stepBurglary.lastOf = (s, town) => (s.w && s.w.bg && s.w.bg[town]) || null; // [jour, pièce, pris] : pour les dialogues du guet
