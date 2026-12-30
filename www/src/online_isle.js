// www/src/online_isle.js — L'île en ligne (pur) : la même pour tous (graine commune, île PvP d'au-delà du Grand Pont), à la même heure
// (celle de l'horloge du monde réel), et vide d'habitants : chaque téléphone simule son monde, deux loups ne seraient jamais au même endroit.
// Seuls les joueurs y marchent. La partie solo n'est ni lue ni écrite : s.net dit « en ligne » à tout le jeu (sim_core, main, collide…).
//   makeIsle(pass, { now, salt, id }) -> état prêt à jouer    s.net = { ids: Map id -> indice, id (le mien), now, duel, ask, say }
//   isleRules(s) · isleTick(s)    les règles et le pas de 100 ms propres à l'île (appelés par sim_core.installSim et simTick)
//   peerIn(s, id, pass, x, y) · peerGo(s, id, cases, posture, court, net) · peerOut(s, id) · peerOf(s, i) -> id ou null
import { MATH_CAPS } from './data_world.js';
import { createWorldState, dispatchIntent, getNpc, setNpc, hash2D } from './state.js';
import { getCell } from './grid.js';
import { installCollide, blockedAt } from './collide.js';
import { onPvp } from './isles.js';
import { straitOf } from './strait.js';
import { readPass } from './online_pass.js';
import { zoneGraph } from './zone_graph.js';
import { stepClimbWorld, installClimb } from './climb_ai.js';
import { stepCarrySim } from './carry_sim.js';
import { duelTick, duelLeft } from './online_duel.js';

export const ISLE = Object.freeze({ SEED: 7, FAR: -2000, STEP: [1, 1.6, 2.4], RUN: 0.5, LAG: 5, JUMP: 14, DAY: 960, NIGHT: 120, DAWN: 330, HP: 100 }); // graine de l'île ; case des absents ; s par case (debout, accroupi, couché ; en courant) ; cases de retard qui font presser, puis sauter ; s réelles d'un jour et d'une nuit ; minute de l'aube
const FL = MATH_CAPS.FLAGS, N = {}, P = {}, cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

// L'heure de l'île, la même sur tous les téléphones : seize minutes de jour, deux de nuit, toujours l'été (la neige et la glace gardent une mémoire, pas nous).
export function isleClock(s, ms) {
  const T = Math.max(0, ms) / 1000, L = ISLE.DAY + ISLE.NIGHT, d = Math.floor(T / L), t = T - d * L, m0 = s.minute;
  const day = 1440 - 480, m = ISLE.DAWN + (t < ISLE.DAY ? t / ISLE.DAY * day : day + (t - ISLE.DAY) / ISLE.NIGHT * 480); // 480 min de nuit passées en deux minutes
  s.minute = Math.floor(m) % 1440; s.sub = Math.floor((m % 1) * 10); s.season = 0; s.day = 1 + (d + (m >= 1440 ? 1 : 0)) % MATH_CAPS.DAYS_SUMMER;
  s.weather = [0, 0, 0, 1, 0, 2, 0, 0][(hash2D(d, 0x51e, s.seed) >>> 0) % 8]; return s.minute !== m0 ? 1 : 0;
}

export function landing(s, salt = 0) { // une case libre du parvis, chacun la sienne autant que possible
  const c = straitOf(s.seed).plaza;
  for (let k = 0; k < 400; k++) { const h = hash2D(salt + k, 0x1a4d, s.seed) >>> 0, r = 2 + (h % 100) / 100 * (c.r - 2) + (k >> 6), a = (h >>> 8) % 628 / 100, x = Math.round(c.x + Math.cos(a) * r), y = Math.round(c.y + Math.sin(a) * r); if (onPvp(s.seed, x, y) && !blockedAt(s, x, y, s.playerIdx)) return [x, y]; }
  return [c.x, c.y];
}

export function makeIsle(pass, { now = () => 0, salt = 0, id = '' } = {}) {
  const s = createWorldState(ISLE.SEED); s.net = { ids: new Map(), free: [], q: [], now, id, salt, duel: null, ask: null, say: null }; installCollide(s, getCell);
  const i = dispatchIntent(s, { type: 'spawn', npc: { faction: 0, bitFlags: FL.PLAYER, zone: 1 } }), at = landing(s, salt);
  readPass.wear(s, i, pass); s.ext[i].nosac = 1; setNpc(s, i, { gridX: at[0], gridY: at[1] }); isleClock(s, now()); return s;
}

const SHORE = (s) => (x, y, self) => { // le décor, les êtres, et la mer : on ne quitte pas l'île ; hors duel, les joueurs se croisent sans se gêner
  if (!onPvp(s.seed, x, y)) return true;
  return blockedAt(s, x, y, self);
};
export function isleRules(s) { // les seules règles branchées : le corps du héros et le relief ; ni habitants, ni bourgs, ni saisons
  if (!s.taps) s.taps = []; s.blocked = SHORE(s); installClimb(s); zoneGraph.stamp(s, s.playerIdx); return s;
}
export function isleTick(s) {
  s.tick++; const clk = isleClock(s, s.net.now()); stepClimbWorld(s); stepCarrySim(s, clk); stepPeers(s, 0.1); duelTick(s, s.net.now());
  if (clk && !s.combat) { const n = getNpc(s, s.playerIdx, N); if (n.hunger | n.thirst | n.fatigue | n.cold) setNpc(s, s.playerIdx, { hunger: 0, thirst: 0, fatigue: 0, cold: 0 }); } // ni faim ni froid ici
  return clk;
}

export const peerOf = (s, i) => (s.net && s.ext[i] && s.ext[i].peer) || null;
export function peerIn(s, id, pass, x, y) { // un joueur arrive : une place d'être, reprise si quelqu'un est parti
  const T = s.net; if (T.ids.has(id)) return T.ids.get(id); const again = T.free.length > 0;
  const i = again ? T.free.pop() : dispatchIntent(s, { type: 'spawn', npc: { faction: 0, bitFlags: FL.CIVIL, gridX: ISLE.FAR, gridY: ISLE.FAR } }); if (i < 0) return -1;
  readPass.wear(s, i, pass); s.ext[i].peer = id; s.ext[i].kw = 1; if (!onPvp(s.seed, x, y)) [x, y] = landing(s, i);
  setNpc(s, i, { gridX: x, gridY: y, bitFlags: FL.CIVIL | FL.ALIVE }); T.ids.set(id, i); T.q[i] = { c: [], t: 0, run: 0 };
  if (again) s.events.push({ t: 'spawn', idx: i, again: 1, tick: s.tick }); return i;
}
export function peerOut(s, id) {
  const T = s.net, i = T.ids.get(id); if (i === undefined) return -1; duelLeft(s, id); T.ids.delete(id); T.free.push(i); T.q[i] = null;
  s.ext[i].peer = null; setNpc(s, i, { bitFlags: 0, gridX: ISLE.FAR, gridY: ISLE.FAR }); return i;
}
export function peerGo(s, id, cells, post, run, jump) { // son chemin, case par case, tel qu'il l'a marché ; ce qui sort de l'île n'existe pas
  const i = s.net.ids.get(id), q = i === undefined ? null : s.net.q[i]; if (!q) return false;
  for (let k = 0; k < cells.length; k += 2) if (onPvp(s.seed, cells[k], cells[k + 1])) q.c.push(cells[k], cells[k + 1]);
  if (jump && q.c.length > 2) q.c = q.c.slice(-2); if (q.c.length === cells.length) q.t = Math.max(0, (run ? ISLE.RUN : ISLE.STEP[post % 3]) - 0.3); // il se remet en marche presque tout de suite
  q.run = run; q.post = post; return true;
}
function stepPeers(s, dt) { // chacun avance à son pas ; en retard, il presse ; très en retard ou d'un bond, il est là d'un coup
  for (const [, i] of s.net.ids) {
    const q = s.net.q[i]; if (!q || !q.c.length) continue; if (s.net.duel && s.net.duel.other === i) { q.c.length = 0; continue; } // en duel, ses pas viennent du duel
    const n = getNpc(s, i, P), late = q.c.length / 2; if (n.posture !== q.post) setNpc(s, i, { posture: q.post });
    if (cheb(n.gridX, n.gridY, q.c[0], q.c[1]) > 2 || late > ISLE.JUMP) { const x = q.c[q.c.length - 2], y = q.c[q.c.length - 1], far = cheb(n.gridX, n.gridY, x, y) > 2; q.c.length = 0; setNpc(s, i, { gridX: x, gridY: y }); if (far) s.events.push({ t: 'peer_jump', idx: i, tick: s.tick }); continue; }
    q.pace = (q.run ? ISLE.RUN : ISLE.STEP[q.post % 3]) * (late > ISLE.LAG ? 0.6 : late > 2 ? 0.85 : 1);
    if ((q.t += dt) < q.pace) continue; q.t = q.t - q.pace > q.pace ? 0 : q.t - q.pace; setNpc(s, i, { gridX: q.c.shift(), gridY: q.c.shift() });
  }
}
isleTick.pace = (s, i) => { const q = s.net && s.net.q[i]; return q && q.pace ? q.pace : 1; };
