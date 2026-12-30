// www/src/ward_watch.js — Les yeux du guet (pur, 0 DOM/Three/aléa), une fois par seconde autour du héros. Chaque guetteur de faction
// voit à sa portée (lanterne, hauteur du mur ou de la tour, braseros, chiens, vigilance ; brume et pluie la raccourcissent) : un brigand,
// un prédateur qui rôde -> l'alerte. Tout le lieu s'éveille : les gardes endormis sortent et courent sus à la menace, les habitants se
// barricadent, la herse tombe, les guetteurs du rempart tirent à l'arc sur ce qui reste dehors. Au repaire, la sentinelle qui repère
// le héros réveille la bande et l'envoie là où elle l'a vu. Un guetteur peut piquer du nez (moins dans une cité, plus chez des
// brigands) : on passe alors sans être vu, ou on le réveille en le frôlant. Le héros approché la nuit s'entend demander « Qui va là ? ».
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js'; import { realX } from './fold.js';
import { wd, wardOf, placeById, WARD, onWatch, dozing, night, raiseWard, assignWatch, wardKind } from './ward.js';
import { postOf, postsOf } from './ward_posts.js';
import { upOf, goUp, installWalls, stepWalls } from './ward_wall.js';
import { gateShut, gateOpenNow } from './ward_gate.js';
import { stepDoors, bumpDoor } from './doors.js';
import { bumpLocked } from './locks.js';
import { isPredator } from './beast_mood.js';
import { strike } from './eco_hunt.js';
import { REACT } from './npc_react.js';
import { inParty } from './relations.js';
import { ST, THREAT } from './threat.js';
import { visOf, seeRange, LIGHT } from './light.js';
import { investigate } from './patrol.js';
import { noteMethod, adaptOf, ADAPT } from './ward_adapt.js';
import { stepCheckpoint } from './gate_rule.js';
import { stepLookout } from './lookout.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {}, T = {}, P = {}, F = {}, NEAR = MATH_CAPS.NEAR_M / MATH_CAPS.CELL_M, HIDE = [0, 3, 4], POP = 16;
const cheb = (a, b) => Math.max(Math.abs(realX(a.gridX) - realX(b.gridX)), Math.abs(a.gridY - b.gridY)); // au dortoir de l'étage, on est à la caserne (fold.js)
const awake = (n) => (n.bitFlags & (FL.ALIVE | FL.ASLEEP | FL.DEAD)) === FL.ALIVE;

// Portée de vue d'un guetteur en pleine lumière (cases). up : 1 chemin de ronde, -1 tour de guet. La nuit, ce qu'il voit vraiment
// dépend de la lumière où se tient l'autre (light.js seeRange) : lune, torches, braseros des postes, lanterne qu'il porte.
export function sightOf(s, id, up = 0) {
  const w = wardOf(s, id);
  let r = WARD.see + WARD.day + (up < 0 ? WARD.tower : up ? WARD.wall : 0) + (w.u >= 2 ? 1 : 0) + Math.floor(w.v / 40); // chiens qui flairent, vigilance
  if (s.weather >= 1 && s.weather <= 3) r -= WARD.fog;
  return Math.max(3, r);
}
// Lumières du guet (pour light.js) : lanterne de chaque guetteur de faction la nuit (pas les sentinelles des brigands, qui guettent
// dans le noir) ; braseros aux portes et aux tours d'un lieu qui s'en est payé (renfort 1).
function lampsOf(s, eyes) {
  if (!night(s)) return null;
  const out = [], done = {};
  for (const i of eyes) {
    const n = getNpc(s, i, O), id = s.ext[i].town, ad = adaptOf(s, id) & ADAPT.night; if (n.bitFlags & FL.HOSTILE && !ad) continue; // repaire surpris la nuit : ses sentinelles prennent des torches
    out.push([n.gridX, n.gridY, LIGHT.lamp[0], LIGHT.lamp[1], i]);
    if (done[id] || (wardOf(s, id).u < 1 && !ad)) continue; done[id] = 1;
    for (const q of postsOf(s, id).posts) if (q.k === 'gate' || q.k === 'tower' || q.k === 'fire') out.push([q.x, q.y, LIGHT.post[0], LIGHT.post[1], -1]);
  }
  return out;
}

// Ce que le guet d'un bourg tient pour une menace : brigand éveillé, prédateur affamé ou qui serre de près. Les brigands, eux, ne
// guettent que le héros et les siens.
function menace(s, j, n, d, R) {
  if (!awake(n) || (n.ageLife & 7) < 2 || inParty(s, j)) return '';
  if (n.bitFlags & FL.HOSTILE && !(n.bitFlags & FL.BEAST)) return 'bandit';
  if (isPredator(n, s.ext[j]) && (n.hunger >= 100 || d <= R / 2)) return 'beast';
  return '';
}

sightOf.menace = menace;

// Toute la place s'éveille (dans la bulle du héros) : gardes debout et sus à la menace, habitants à l'abri, brigands au ralliement.
function rouse(s, id, tg, what) {
  const W = wd(s), R = s.react || (s.react = {}), q = getNpc(s, tg, T), p = getNpc(s, s.playerIdx, P), camp = wardOf(s, id).kind === 'camp';
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.town !== id || i === s.playerIdx || e.follow) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || cheb(n, p) > NEAR) continue;
    const guard = !camp && e.qt !== undefined, bandit = camp && n.bitFlags & FL.HOSTILE;
    if (guard || bandit) {
      delete W.doze[i]; if (n.bitFlags & FL.ASLEEP) setNpc(s, i, { bitFlags: n.bitFlags & ~FL.ASLEEP });
      const r = s.rt && s.rt[i]; if (r && r.in && e.home) { setNpc(s, i, { gridX: e.home[0], gridY: e.home[1] }); r.in = 0; r.rw = null; }
      if (bandit) W.rally[i] = { x: q.gridX, y: q.gridY, t: s.tick + (WARD.alarmT >> 1) };
      else if (what === 'body') investigate(s, i, q.gridX + (i % 3) - 1, q.gridY + ((i >> 2) % 3) - 1); // un corps : on accourt, on fouille autour
      else if (what !== 'hero' && what !== 'siege' && upOf(s, i) === undefined) R[i] = { act: 'engage', tg, t: s.tick + REACT.engageT };
    } else if (!camp && n.bitFlags & FL.CIVIL && awake(n) && !(s.rt && s.rt[i] && s.rt[i].in)) R[i] = { act: 'shelter', t: s.tick + REACT.shelterT };
  }
}

// L'ennemi contourne les murs : la place du danger (a = [x, y, qui]) suit celui qui a fait sonner, ou un autre s'il est mort ou nettement plus loin.
function follow(s, a, tg, q, t) {
  if (!a) return; const x = q.gridX, y = q.gridY;
  if (a[2] !== tg) { const o = getNpc(s, a[2], F), far = (n) => Math.hypot(n.gridX - t.x, n.gridY - t.y); if (o.bitFlags & FL.ALIVE && far(o) < far(q) + 8) return; a[2] = tg; }
  if (Math.max(Math.abs(x - a[0]), Math.abs(y - a[1])) >= 3) { a[0] = x; a[1] = y; }
}

// L'alerte au lieu id, donnée par le guetteur by contre tg. Retourne vrai si elle est nouvelle (sinon : prolongée).
export function raiseAlarm(s, id, by, tg, what) {
  const W = wd(s), fresh = !(W.al[id] > s.tick), w = wardOf(s, id);
  W.al[id] = s.tick + WARD.alarmT; if (w.bar) W.bar[id] = s.tick + WARD.barT;
  const q = getNpc(s, tg, T), A = W.at || (W.at = {}); if (!fresh) { follow(s, A[id], tg, q, placeById(id)); return false; }
  raiseWard(s, id); A[id] = [q.gridX, q.gridY, tg]; // où est le danger : le rempart y court (ward_wall.js)
  s.events.push({ t: 'ward', k: 'alarm', p: id, idx: by, tg, what, x: q.gridX, y: q.gridY, horn: w.u >= 3 || w.kind === 'hamlet', tick: s.tick });
  rouse(s, id, tg, what);
  return true;
}

function shoot(s, i, id, foes) { // un trait depuis le rempart sur la menace la plus proche restée dehors
  const n = getNpc(s, i, N), t = placeById(id), w = wardOf(s, id), R = WARD.shot + (w.u >= 3 ? 3 : 0); let tg = -1, bd = R + 1; // cor et arbalètes : +3 cases, +15 %
  for (const j of foes) { const q = getNpc(s, j, T); if (q.bitFlags & FL.COMBAT || !(q.bitFlags & FL.ALIVE)) continue; const d = cheb(n, q); if (d < bd && Math.hypot(q.gridX - t.x, q.gridY - t.y) > Math.hypot(n.gridX - t.x, n.gridY - t.y) - 1) { bd = d; tg = j; } }
  if (tg < 0) return false;
  const h = hash2D(i, s.tick, s.seed) >>> 0, hit = h % 100 < WARD.hit + w.lvl * 5 + (w.u >= 3 ? 15 : 0) - bd * 2;
  s.events.push({ t: 'ward', k: 'shot', idx: i, tg, hit, tick: s.tick });
  if (!hit) return true;
  const dead = strike(s, i, tg, WARD.dmg - 2 + (h >>> 8) % 5 + (n.level >> 2)), q = getNpc(s, tg, T);
  if (!dead && q.bitFlags & FL.BEAST && q.hp < q.maxHp * 0.6) strike.rout(s, tg, Math.round(t.x), Math.round(t.y)); // la bête blessée détale
  else if (!dead && q.hp < q.maxHp * 0.5) { const e = s.ext[tg]; if (e) e.calm = s.tick + REACT.routT / 2; (s.react || (s.react = {}))[tg] = { act: 'shelter', t: s.tick + REACT.mournT }; }
  return true;
}

function toPost(s, i, n, e) { // loin des yeux du héros, le guetteur est déjà à son poste (pas de longue marche en pleine nuit sous ses yeux)
  const q = postOf(s, i); if (!q || q.x === undefined || (n.gridX === q.x && n.gridY === q.y)) return;
  const r = s.rt && s.rt[i]; if (r) r.in = 0;
  if (q.top) { setNpc(s, i, { gridX: q.x, gridY: q.y }); if (goUp(s, i, e.town, q)) stepWalls.along(s, i); } // sa ronde est déjà en cours, quelque part sur le tour
  else if (!(s.blocked && s.blocked(q.x, q.y, i))) setNpc(s, i, { gridX: q.x, gridY: q.y });
}

// Un corps des siens à portée de vue : l'alerte, on fouille autour, et le lieu s'en souvient (ward_adapt.js).
function found(s, i, n, id, R, dead) {
  for (const j of dead) {
    const q = getNpc(s, j, T), e = s.ext[j]; if (!e || e.town !== id || cheb(n, q) > seeRange(R, visOf(s, j))) continue;
    const W = wd(s); (W.bd || (W.bd = {}))[j] = 1; noteMethod(s, id, 'kill');
    raiseAlarm(s, id, i, j, 'body'); investigate(s, i, q.gridX, q.gridY); return true;
  }
  return false;
}

function missing(s, j, eyes) { // un guetteur des siens manque à l'appel : on le dit, on va voir à son poste, le lieu s'en souvient
  const W = wd(s), id = s.ext[j].town, by = eyes.find((i) => s.ext[i].town === id); if (by === undefined || (W.bd && W.bd[j]) || s.ext[j].gib) return; // son corps est déjà trouvé
  (W.ms || (W.ms = {}))[j] = 1; const q = postOf(s, j), n = getNpc(s, j, T);
  s.events.push({ t: 'ward', k: 'missing', idx: by, tg: j, p: id, tick: s.tick }); raiseWard(s, id, 6); noteMethod(s, id, 'kill');
  investigate(s, by, q && q.x !== undefined ? q.x : n.gridX, q && q.x !== undefined ? q.y : n.gridY);
}

// Une fois par seconde (10 pas). Retourne le nombre de guetteurs éveillés dans la bulle.
export function stepWatch(s) {
  if (s.tick % 10 || s.playerIdx < 0 || s.combat) return 0;
  const W = wd(s), p = getNpc(s, s.playerIdx, P), hour = s.day * 24 + Math.floor(s.minute / 60), roll = W.hr !== hour;
  W.hr = hour;
  const eyes = [], foes = [];
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.qt === undefined || i === s.playerIdx) continue; // seuls les gens du guet ont un quart
    let n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE)) continue;
    if (cheb(n, p) > NEAR) { // hors de la bulle, mais son poste y est : il y est déjà
      const q = upOf(s, i) === undefined && !dozing(s, i) && (onWatch(s, i, n) || stepWalls.duty(s, i, n)) ? postOf(s, i) : null;
      if (!q || q.x === undefined || Math.max(Math.abs(q.x - p.gridX), Math.abs(q.y - p.gridY)) > NEAR) continue;
      toPost(s, i, n, e); n = getNpc(s, i, N); if (cheb(n, p) > NEAR) continue;
    }
    if (onWatch(s, i, n) || (upOf(s, i) !== undefined ? n.bitFlags & FL.ALIVE : cheb(n, p) > POP && stepWalls.duty(s, i, n))) { // de faction, ou en ronde de jour sur le rempart
      if (roll && night(s) && !(W.al[e.town] > s.tick)) { const w = wardOf(s, e.town), c = (WARD.doze[w.kind] | 0) * (w.u >= 2 || adaptOf(s, e.town) & ADAPT.kill ? 0 : 1) * (100 - w.v) / 100; if ((hash2D(i, hour, s.seed) >>> 0) % 100 < c) { W.doze[i] = s.tick + 200 + (hash2D(hour, i, s.seed) >>> 0) % 300; setNpc(s, i, { bitFlags: n.bitFlags | FL.ASLEEP }); } }
      if (dozing(s, i)) { if (cheb(n, p) <= 1 && p.posture % 3 === 0) { delete W.doze[i]; setNpc(s, i, { bitFlags: n.bitFlags & ~FL.ASLEEP }); s.events.push({ t: 'ward', k: 'woken', idx: i, p: e.town, tick: s.tick }); W.sus[i] = 1; } continue; }
      if (n.bitFlags & FL.ASLEEP) { if (upOf(s, i) === undefined) continue; setNpc(s, i, { bitFlags: n.bitFlags & ~FL.ASLEEP }); }
      if (cheb(n, p) > POP && upOf(s, i) === undefined && !(n.bitFlags & FL.COMBAT)) toPost(s, i, n, e);
      eyes.push(i);
    } else if (wardKind.off && !(n.bitFlags & FL.ASLEEP) && wardKind.off(s, i)) eyes.push(i); // appelé sur la place (moot_go.js), il n'est plus à son poste mais il a des yeux
  }
  s.lamps = lampsOf(s, eyes);
  if (!eyes.length) return 0;
  const dv = s.dv, HB = FL.HOSTILE | FL.BEAST, AW = FL.ALIVE | FL.ASLEEP | FL.DEAD, dead = []; // lecture brute : drapeaux et case, sans décoder la fiche
  for (let j = 0; j < s.npcCount; j++) {
    const b = j * 64, f = dv.getUint32(b + 32, true);
    if (f & FL.DEAD && !(f & (FL.ALIVE | FL.BEAST)) && dv.getUint16(b + 48, true) <= 1 && !(W.bd && W.bd[j]) && !(s.ext[j] && s.ext[j].gib) && Math.max(Math.abs(dv.getInt16(b + 4, true) - p.gridX), Math.abs(dv.getInt16(b + 6, true) - p.gridY)) <= NEAR) dead.push(j); // mort d'aujourd'hui ou d'hier
    if (roll && f & FL.DEAD && s.ext[j] && s.ext[j].qt !== undefined && dv.getUint16(b + 48, true) <= 1 && !(W.ms && W.ms[j])) (W.mi || (W.mi = [])).push(j); // à la relève : un guetteur ne répond plus
    if (!(f & HB) || (f & AW) !== FL.ALIVE || j === s.playerIdx) continue;
    if (Math.max(Math.abs(dv.getInt16(b + 4, true) - p.gridX), Math.abs(dv.getInt16(b + 6, true) - p.gridY)) <= NEAR) foes.push(j);
  }
  for (const i of eyes) {
    const n = getNpc(s, i, N), e = s.ext[i], id = e.town, u = upOf(s, i), R = sightOf(s, id, u ? (u.k < 0 || u.hi ? -1 : 1) : 0), camp = n.bitFlags & FL.HOSTILE;
    if (camp) { // sentinelle : le héros, s'il se laisse voir (accroupi, couché, dans le dos : moins loin)
      const d = cheb(n, p), r = s.rt && s.rt[i], back = r && r.face && ((p.gridX - n.gridX) * (r.fx - n.gridX) + (p.gridY - n.gridY) * (r.fy - n.gridY)) < 0;
      const Rh = Math.max(1, seeRange(R, visOf(s, s.playerIdx)) - HIDE[p.posture % 3] - (back ? 3 : 0)); // dans le noir, il faut presque lui marcher dessus
      if (d <= Rh && p.bitFlags & FL.ALIVE) W.sus[i] = Math.min(1, (W.sus[i] || 0) + (d <= 2 ? 1 : 1.6 / d));
      else if (W.sus[i]) W.sus[i] = Math.max(0, W.sus[i] - 0.25);
      if (W.sus[i] >= 1 && !(W.al[id] > s.tick)) { (s.th || (s.th = {}))[i] = { st: ST.ALERT, sus: 1, t: THREAT.warnS }; raiseAlarm(s, id, i, s.playerIdx, 'hero'); if (night(s)) noteMethod(s, id, 'night'); }
      else if (W.sus[i] >= 0.5) { if (!W.ch) { W.ch = 1; s.events.push({ t: 'ward', k: 'doubt', idx: i, p: id, tick: s.tick }); } investigate(s, i, p.gridX, p.gridY); } // « ? » : il va voir
      continue;
    }
    for (const j of foes) { const q = getNpc(s, j, T), d = cheb(n, q); if (d > R || d > seeRange(R, visOf(s, j))) continue; const what = menace(s, j, q, d, R); if (what) { raiseAlarm(s, id, i, j, what); break; } }
    found(s, i, n, id, R, dead);
    if (u && !(W.al[id] > s.tick)) stepLookout(s, i, id, u, foes, R, menace); // au-delà de la portée de l'alerte : il signale (lookout.js)
    if (u && W.al[id] > s.tick && (s.tick + i * 3) % WARD.shotT < 10) shoot(s, i, id, foes);
    if (night(s) && !(W.al[id] > s.tick) && cheb(n, p) <= Math.min(seeRange(R, visOf(s, s.playerIdx)), 6) && !(W.ck && W.ck[id] > s.tick)) { (W.ck || (W.ck = {}))[id] = s.tick + 600; s.events.push({ t: 'ward', k: 'challenge', idx: i, p: id, tick: s.tick }); } // un seul « Qui va là ? » par lieu et par heure
  }
  if (W.ch && !eyes.some((i) => W.sus[i] >= 0.5)) W.ch = 0;
  if (W.mi) { for (const j of W.mi) missing(s, j, eyes); W.mi = null; }
  return eyes.length;
}

// Branche le guet sur l'état (monde neuf ou rechargé, après installCollide et le peuplement) : quarts, chemin de ronde, herses.
export function installWard(s) {
  assignWatch(s); installWalls(s); stepDoors.shut = gateShut; stepDoors.gate = gateOpenNow; bumpDoor.locked = bumpLocked; // herses closes, portes fermées à clé la nuit (locks.js)
  return s;
}
// À chaque pas de simulation : portes et portails, la ronde sur les murs, puis (une fois par seconde) les yeux du guet.
export function stepWard(s) { stepDoors(s); if (s.combat) return 0; stepWalls(s); stepCheckpoint(s, investigate); return stepWatch(s); } // portes et portails : 2 fois par seconde (doors.js)
