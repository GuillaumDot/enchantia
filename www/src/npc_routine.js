// www/src/npc_routine.js — Routines PNJ façon Gothic : emploi du temps jour/nuit par rôle (dormir, travailler, manger, veillée,
// ronde, garde de nuit), ancres maison / travail / feu déterministes, marche case par case dans la bulle proche du joueur.
// Pur (0 DOM/Three/aléa) : le hors-champ reste au Worker (stepOffscreenLod1). État transitoire s.rt[idx], jamais sauvegardé.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { npcRole } from './npc_look.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, O = {}, NEAR = MATH_CAPS.NEAR_M / MATH_CAPS.CELL_M;
const BUSY = FL.PLAYER | FL.COMBAT | FL.PRISON | FL.FLEE | FL.DEAD | FL.CARCASS;

// Emplois du temps : [heure de début, activité] (le décalage par PNJ évite les départs synchronisés).
const SCHED = {
  civil: [[0, 'sleep'], [6, 'wake'], [7, 'work'], [12, 'eat'], [13.5, 'work'], [18.5, 'social'], [22, 'sleep']],
  guard: [[0, 'watch'], [2, 'sleep'], [8, 'wake'], [8.5, 'patrol'], [12, 'eat'], [13, 'patrol'], [19, 'social'], [21, 'watch']],
  roamer: [[0, 'sleep'], [6, 'wake'], [6.5, 'wander'], [12, 'eat'], [13, 'wander'], [19, 'social'], [22.5, 'sleep']],
  hostile: [[0, 'sleep'], [7, 'wake'], [7.5, 'wander'], [12, 'social'], [14, 'patrol'], [19, 'social'], [23, 'sleep']],
  child: [[0, 'sleep'], [7, 'wake'], [7.5, 'play'], [12, 'eat'], [13, 'play'], [19, 'social'], [21, 'sleep']],
  beast: [[0, 'sleep'], [5, 'graze'], [21, 'sleep']]
};
const KIND = { guard: 'guard', scout: 'roamer', hunter: 'roamer', child: 'child', beast: 'beast', bandit: 'hostile', raider_bow: 'hostile', cultist: 'hostile', warlord: 'hostile' };
const SPEED = { play: 7, patrol: 11, graze: 18, wander: 13 }; // ticks par case (100 ms) : 12 ≈ 1,7 m/s
const RADIUS = { wander: 6, play: 4, graze: 5 };
const OUTDOOR = /^(work|patrol|wander|play)$/;

const h = (i, k, seed) => hash2D(i, k, seed) >>> 0;

// Activité voulue à l'heure donnée (minute 0..1439) : pure, testable.
export function scheduleAct(kind, minute, idx = 0, seed = 0, weather = 0) {
  const sh = SCHED[kind] || SCHED.civil, m = (minute + (h(idx, 91, seed) % 41) - 20 + 1440) % 1440, hr = m / 60;
  let act = sh[0][1];
  for (const [t, a] of sh) if (hr >= t) act = a;
  if ((weather === 2 || weather === 3) && OUTDOOR.test(act) && kind !== 'guard' && kind !== 'beast') act = 'shelter'; // pluie : on rentre
  if (act === 'sleep' && kind === 'hostile' && idx % 3 === 0) act = 'watch'; // un bandit sur trois veille près du feu
  return act;
}

function rtOf(s, i, n) {
  const rt = s.rt || (s.rt = []);
  if (!rt[i] || rt[i].id !== n.entityId) {
    const role = n.bitFlags & FL.BEAST ? 'beast' : npcRole(n, s.ext && s.ext[i]);
    rt[i] = { id: n.entityId, role, kind: KIND[role] || 'civil', hx: n.gridX, hy: n.gridY, act: '', tx: n.gridX, ty: n.gridY, fx: 0, fy: 0, face: 0, stuck: 0, leg: 0 };
  }
  return rt[i];
}

function fireNear(s, r) { // feu de camp le plus proche (<= 14 cases) sinon place du hameau (centre de bloc 12x12, partagé par les voisins)
  let best = null, bd = 197;
  for (const m of s.structures || []) {
    if (m.kind !== 'campfire' || m.broken) continue;
    const d = (m.x - r.hx) ** 2 + (m.y - r.hy) ** 2; if (d < bd) { bd = d; best = m; }
  }
  if (best && r.kind !== 'hostile') return [best.x, best.y];
  const bx = Math.floor(r.hx / 12) * 12 + 6, by = Math.floor(r.hy / 12) * 12 + 6;
  return r.kind === 'hostile' ? [bx + 3, by - 3] : [bx, by];
}

function free(s, x, y, self, p) {
  if (s.blocked && s.blocked(x, y, self)) return false;
  if (x === p.gridX && y === p.gridY) return false;
  for (let j = 0; j < s.npcCount; j++) {
    if (j === self) continue;
    const o = getNpc(s, j, O); if (o.gridX === x && o.gridY === y && o.bitFlags & FL.ALIVE) return false;
  }
  return true;
}

function plan(s, i, n, r, act) { // cible (tx, ty) + point regardé (fx, fy) selon l'activité
  const seed = s.seed | 0, slot = h(i, 17, seed), bucket = Math.floor(s.minute / 45);
  r.face = 0;
  if (act === 'sleep' || act === 'wake' || act === 'shelter') { r.tx = r.hx; r.ty = r.hy; return; }
  if (act === 'social' || act === 'eat' || act === 'watch') {
    const [cx, cy] = fireNear(s, r), a = ((slot % 8) / 8) * Math.PI * 2, rad = act === 'watch' ? 3 : 1 + (slot >> 3) % 2;
    r.tx = cx + Math.round(Math.cos(a) * rad); r.ty = cy + Math.round(Math.sin(a) * rad); r.fx = cx; r.fy = cy; r.face = 1; return;
  }
  if (act === 'work') {
    if (r.role === 'merchant' || r.role === 'beggar' || r.role === 'priest') { plan(s, i, n, r, 'social'); return; } // la place du hameau
    r.tx = r.hx + (slot % 7) - 3; r.ty = r.hy + ((slot >> 3) % 7) - 3; r.fx = r.tx + ((slot >> 6) & 1 ? 1 : -1); r.fy = r.ty; r.face = 1; return;
  }
  if (act === 'patrol') { // ronde entre la maison et un poste, demi-tour toutes les 40 min
    const far = Math.floor(s.minute / 40) & 1, dx = (slot % 2 ? 5 : -5), dy = ((slot >> 1) % 2 ? 4 : -4);
    r.tx = r.hx + (far ? dx : 0); r.ty = r.hy + (far ? dy : 0); return;
  }
  const R = RADIUS[act] || 4, w = h(i, bucket, seed); // flâner / jouer / brouter : nouvelle cible toutes les 45 min
  r.tx = r.hx + (w % (2 * R + 1)) - R; r.ty = r.hy + ((w >> 8) % (2 * R + 1)) - R;
}

function stepToward(s, i, n, r, p) {
  if (n.gridX === r.tx && n.gridY === r.ty) { r.stuck = 0; return false; }
  const dx = Math.sign(r.tx - n.gridX), dy = Math.sign(r.ty - n.gridY);
  const tries = dx && dy ? [[dx, dy], [dx, 0], [0, dy]] : dx ? [[dx, 0], [dx, 1], [dx, -1]] : [[0, dy], [1, dy], [-1, dy]];
  for (const [ax, ay] of tries) {
    const x = n.gridX + ax, y = n.gridY + ay;
    if (free(s, x, y, i, p)) { setNpc(s, i, { gridX: x, gridY: y }); r.stuck = 0; return true; }
  }
  if (++r.stuck > 4) { r.tx = n.gridX; r.ty = n.gridY; r.stuck = 0; } // bloqué : on s'arrête là
  return false;
}

// À appeler à chaque pas de simulation (100 ms ; 1 minute de jeu = 10 pas). Retourne le nombre de PNJ qui ont marché.
export function stepNpcRoutines(s) {
  if (s.combat || s.playerIdx < 0) return 0;
  const p = getNpc(s, s.playerIdx, P);
  let moved = 0;
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx) continue;
    const n = getNpc(s, i, N);
    // traqueur annoncé (s.th, threat.js) : c'est lui qui le déplace
    if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & BUSY || (s.th && s.th[i] && s.th[i].st >= 2)) { if (s.rt && s.rt[i]) s.rt[i].act = 'busy'; continue; }
    if (s.ext[i] && (s.ext[i].follow || s.ext[i].tamed)) continue; // compagnon : interact_beast.stepCompanions
    if (Math.abs(n.gridX - p.gridX) > NEAR || Math.abs(n.gridY - p.gridY) > NEAR) continue;
    const r = rtOf(s, i, n), act = scheduleAct(r.kind, s.minute, i, s.seed | 0, s.weather | 0);
    const bucket = Math.floor(s.minute / 45);
    if (act !== r.act || (bucket !== r.leg && RADIUS[act])) { r.act = act; r.leg = bucket; plan(s, i, n, r, act); }
    else if (act === 'patrol' && s.minute % 40 === 0 && !(s.sub | 0)) plan(s, i, n, r, act);
    const sleep = act === 'sleep' && n.gridX === r.hx && n.gridY === r.hy; // ASLEEP seulement une fois rentré (la garde de nuit reste éveillée)
    if (!!(n.bitFlags & FL.ASLEEP) !== sleep && !(n.bitFlags & FL.BEAST)) setNpc(s, i, { bitFlags: sleep ? n.bitFlags | FL.ASLEEP : n.bitFlags & ~FL.ASLEEP });
    const talking = n.bitFlags & FL.CIVIL && Math.max(Math.abs(n.gridX - p.gridX), Math.abs(n.gridY - p.gridY)) <= 1 && act !== 'sleep';
    if (talking) continue; // le joueur est à côté : on s'arrête pour lui parler (Gothic)
    if ((s.tick + i * 5) % (SPEED[act] || 12) === 0 && stepToward(s, i, getNpc(s, i, N), r, p)) moved++;
  }
  return moved;
}

// Lecture côté rendu : activité + point regardé (cases) du PNJ idx, ou null hors bulle.
export function npcActivity(s, idx) {
  const r = s.rt && s.rt[idx];
  if (!r) return null;
  const n = getNpc(s, idx, N), home = n.gridX === r.tx && n.gridY === r.ty;
  return { act: r.act, role: r.role, kind: r.kind, arrived: home, fx: r.face ? r.fx : null, fy: r.face ? r.fy : null };
}
