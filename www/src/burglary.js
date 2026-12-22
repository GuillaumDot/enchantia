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
  const end = () => { npcPick.end(s, i); delete W.rally[i]; const c = SITES[e.town - 100]; if (c && (n.bitFlags & FL.ALIVE) && !(n.bitFlags & FL.COMBAT) && cheb(getNpc(s, s.playerIdx, P), n.gridX, n.gridY) > 12) setNpc(s, i, { gridX: Math.round(c.x), gridY: Math.round(c.y) }); tf(s).a = null; };
  if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.DEAD | FL.COMBAT) || s.tick > a.t) return end();
  if (a.st !== 'flee' && W.al[r.town] > s.tick) { a.st = 'flee'; W.rally[i] = { x: a.sp[0], y: a.sp[1], t: s.tick + 900 }; } // l'alerte sonne : il détale
  if (a.st === 'go' && cheb(n, r.out[0], r.out[1]) <= 1) a.st = 'pick';
  if (a.st === 'pick') { // il y passe le temps que demande la serrure (pick_halt.npcPick) : qui le voit peut l'interpeller
    const j = npcPick(s, i, 'door', r.id), q = j.halt || s.tick < j.until ? null : pickLock(s, i, 'door', r.id);
    if (j.halt === 'fight') return end(); // il fait face à qui l'a interpellé
    if (q) j.until = s.tick + j.d;
    if (q && q.cry >= 0) raiseAlarm(s, r.town, q.cry, i, 'bandit');
    if (q && q.picked) { npcPick.end(s, i); a.st = 'in'; a.t2 = s.tick + THIEF.stay; W.rally[i] = { x: r.x, y: r.y, t: a.t2 + 20 }; setNpc(s, i, { gridX: roomAt.x(r, r.x, 0), gridY: r.y }); }
    else if (j.halt || (q && !((e.inv || {}).lockpick > 0))) { npcPick.end(s, i); a.st = 'flee'; W.rally[i] = { x: a.sp[0], y: a.sp[1], t: s.tick + 900 }; } // interpellé, ou crochet cassé : il détale
  } else if (a.st === 'in' && s.tick >= a.t2) {
    rob(s, i, r); news(s, r, false, i); setNpc(s, i, { gridX: r.out[0], gridY: r.out[1] });
    a.st = 'flee'; W.rally[i] = { x: a.sp[0], y: a.sp[1], t: s.tick + 900 };
  } else if (a.st === 'flee' && (cheb(n, a.sp[0], a.sp[1]) <= 1 || cheb(getNpc(s, s.playerIdx, P), n.gridX, n.gridY) > NEAR)) return end();
  return a.st;
}

// Une fois par seconde (ward_watch.stepWard). raiseAlarm vient de ward_watch.js (pas d'import croisé).
export function stepBurglary(s, raiseAlarm) {
  if (s.tick % 10 || s.playerIdx < 0 || s.combat) return null;
  const T = tf(s); if (T.a) return live(s, T.a, raiseAlarm);
  const h = Math.floor(s.minute / 60), key = s.day * 24 + h;
  if (h < THIEF.h0 || h >= THIEF.h1 || T.k === key) return null;
  T.k = key; let out = null;
  const p = getNpc(s, s.playerIdx, P), chance = THIEF.base * Math.max(0, 1 - ambient(s) * THIEF.dim);
  for (const [camp, gang] of gangs(s)) {
    if (s.day - (T.d[camp] ?? -99) < THIEF.rest || (hash2D(camp, key, s.seed ^ 0x7e1) >>> 0) % 100 >= chance) continue;
    T.d[camp] = s.day;
    const r = targetOf(s, camp, key); if (!r) continue;
    const i = gang[(hash2D(key, camp, s.seed) >>> 0) % gang.length], e = s.ext[i];
    e.inv = e.inv || {}; if (!(e.inv.lockpick > 0)) e.inv.lockpick = 1; // le voleur de la bande a ses crochets
    if (cheb(p, r.out[0], r.out[1]) > NEAR + 8 || T.a) { out = far(s, i, r); continue; }
    const sp = lurk(s, i, r, p); if (!sp) { out = far(s, i, r); continue; }
    const n = getNpc(s, i, N); setNpc(s, i, { gridX: sp[0], gridY: sp[1], bitFlags: n.bitFlags & ~FL.ASLEEP });
    e.calm = s.tick + THIEF.job; // il a mieux à faire que de chercher querelle au héros (threat.isThreat)
    wd(s).rally[i] = { x: r.out[0], y: r.out[1], t: s.tick + THIEF.job };
    T.a = { i, rid: r.id, st: 'go', sp, t: s.tick + THIEF.job }; out = 'live';
  }
  return out;
}
stepBurglary.lastOf = (s, town) => (s.w && s.w.bg && s.w.bg[town]) || null; // [jour, pièce, pris] : pour les dialogues du guet
