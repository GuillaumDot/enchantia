// www/src/fright.js — La peur qui court de l'un à l'autre (pur : ni rendu, ni aléa libre). Un cri, une lame nue, un mort, un éboulement :
// chacun prend peur selon ses nerfs et sa distance, et qui s'enfuit en entraîne d'autres, même s'ils n'ont rien vu. Une peur légère fait
// regarder et reculer ; une grande fait courir à l'abri (la même fuite que devant un loup : npc_react.js) ; elle retombe toute seule.
// Les gardes et les gens d'armes tiennent, et leur calme se communique aussi.
//   scare(s, x, y, { r, v, by, why }) → combien ont pris peur (r cases, v force 0..100)     fearOf(s, i) → 0..100     nerveOf(s, i) → 0.3..1.9
// Événement : { t: 'fright', idx, by, why, how: wary|panic|calm, x, y }. Transitoire : s.wt.fri.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { transientOf } from './climate.js';
import { BODY } from './body.js';
import { traitsOf } from './hero_traits.js';
import { roomAt } from './interiors.js';
import { isFighter } from './npc_react.js';

const FL = MATH_CAPS.FLAGS, N = {}, A = {}, P = {}, OUT = FL.BEAST | FL.ASLEEP | FL.COMBAT | FL.PRISON | FL.HOSTILE | FL.GHOST;
export const FRIGHT = Object.freeze({ wary: 24, panic: 58, fade: 7, near: 30, pass: 4, share: 0.42, cap: 28, calmBy: 9, again: 60, shelter: 240 });
const NERVE = { gentle: 1.35, dreamy: 1.3, wary: 1.3, pious: 1.1, thrifty: 1.1, greedy: 1.1, sly: 1, jovial: 1, curious: 0.9, loyal: 0.85, proud: 0.8, hot: 0.7, hardy: 0.65, grim: 0.6, bold: 0.5, stoic: 0.45 };
// Ce qui effraie autour de lui : [rayon, force, raison]
export const DREAD = Object.freeze({ alarm: [7, 46, 'cry'], death: [6, 58, 'dead'], explosion: [11, 90, 'blast'], collapse: [8, 70, 'fall'], roof_fall: [8, 70, 'fall'], wildfire: [8, 60, 'fire'], cart_dash: [6, 55, 'cart'], combat_start: [9, 52, 'fight'] });
const st = (s) => { const w = transientOf(s); return w.fri || (w.fri = { m: new Map(), said: new Map() }); };
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

export function nerveOf(s, i) {
  const n = getNpc(s, i, A), e = s.ext[i] || {}, a = n.ageLife & 7; if (isFighter(n, e)) return 0.3;
  return Math.max(0.3, Math.min(1.9, (NERVE[traitsOf(s, i).temper.k] || 1) * (a < 3 ? 1.35 : a > 3 ? 1.15 : 1) * (n.intox > BODY.drunk ? 0.6 : 1) * (n.hp < n.maxHp * 0.5 ? 1.2 : 1)));
}
export function fearOf(s, i) { const q = s.wt && s.wt.fri && s.wt.fri.m.get(i); return q ? q.v : 0; }

function add(s, T, i, v, x, y, by, why, from = -1) {
  const n = getNpc(s, i, N), e = s.ext[i] || {}; if (i === s.playerIdx || !(n.bitFlags & FL.ALIVE) || n.bitFlags & OUT || e.follow || e.tamed || v < 1) return 0;
  let q = T.m.get(i); if (!q) T.m.set(i, q = { v: 0, x, y, by, why, st: 0, src: new Set() }); if (from >= 0) { if (q.src.has(from)) return 0; q.src.add(from); }
  if (v > q.v * 0.5) { q.x = x; q.y = y; q.by = by; q.why = why; } q.v = Math.min(100, q.v + v);
  const to = q.v >= FRIGHT.panic ? 2 : q.v >= FRIGHT.wary ? 1 : 0; if (to <= q.st) return 0; if (to === 2 && isFighter(n, e)) { q.v = FRIGHT.panic - 1; return 0; }
  if (to === 2) { let k = 0; for (const o of T.m.values()) if (o.st === 2) k++; if (k >= FRIGHT.cap) return 0; const R = s.react || (s.react = {}); if (R[i] && R[i].act !== 'shelter') return 0; R[i] = { act: 'shelter', t: s.tick + FRIGHT.shelter }; setNpc(s, i, { moral: Math.max(0, n.moral - 6) }); }
  q.st = to; s.events.push({ t: 'fright', idx: i, by, why, how: to === 2 ? 'panic' : 'wary', x, y, tick: s.tick }); return 1;
}

export function scare(s, x, y, o = {}) {
  const T = st(s), r = o.r ?? 7, v = o.v ?? 50, by = o.by ?? -1, p = getNpc(s, s.playerIdx, P), px = p.gridX, py = p.gridY; if (cheb(x, y, px, py) > FRIGHT.near) return 0; let k = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, N), d = cheb(n.gridX, n.gridY, x, y); if (d > r || i === by || !(n.bitFlags & FL.ALIVE) || roomAt.apart(n.gridX, n.gridY, x, y)) continue;
    k += add(s, T, i, v * (1 - d / (r + 3)) * nerveOf(s, i), x, y, by, o.why || 'cry');
  }
  return k;
}
export function feedFright(s, evs) {
  for (const e of evs) {
    if (e.t === 'unease') { if (e.k === 'flee' || e.k === 'hide' || e.k === 'back') { const n = getNpc(s, e.by, A), x = n.gridX, y = n.gridY; scare(s, x, y, { r: 4, v: e.k === 'back' ? 16 : 30, by: e.idx, why: 'steel' }); } continue; }
    const D = DREAD[e.t]; if (!D || (e.t === 'alarm' && e.kind === 'ally') || (e.t === 'death' && (e.off || e.late || (e.wit && !e.wit.length)))) continue; // un meurtre que nul n'a vu n'effraie personne
    const i = e.idx ?? e.i ?? e.d; let x = e.x, y = e.y; if (x === undefined) { const j = i >= 0 ? i : e.t === 'combat_start' ? s.playerIdx : -1; if (!(j >= 0)) continue; const n = getNpc(s, j, A); x = n.gridX; y = n.gridY; if (e.t === 'death' && n.bitFlags & FL.BEAST) continue; }
    scare(s, x, y, { r: D[0], v: D[1], by: e.by ?? -1, why: D[2] });
  }
}

// Une fois par minute de jeu : qui a peur le communique à ses voisins, un garde tout près rassure ; puis cela retombe.
export function stepFright(s, clk) {
  if (!clk) return 0; const T = st(s); if (!T.m.size) return 0; const p = getNpc(s, s.playerIdx, P), px = p.gridX, py = p.gridY, run = [];
  for (const [i, q] of T.m) {
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || cheb(n.gridX, n.gridY, px, py) > FRIGHT.near + 10) { T.m.delete(i); continue; }
    if (q.st === 2 && q.v >= FRIGHT.panic - 12) run.push([i, n.gridX, n.gridY, q]);
  }
  for (let j = 0; run.length && j < s.npcCount; j++) {
    const n = getNpc(s, j, N), x = n.gridX, y = n.gridY; if (Math.abs(x - px) > FRIGHT.near || Math.abs(y - py) > FRIGHT.near || !(n.bitFlags & FL.ALIVE)) continue;
    for (const [i, a, b, q] of run) { const d = cheb(x, y, a, b); if (i !== j && d <= FRIGHT.pass && !roomAt.apart(x, y, a, b)) add(s, T, j, q.v * FRIGHT.share * nerveOf(s, j) * (1 - d / (FRIGHT.pass + 3)), q.x, q.y, q.by, q.why, i); }
  }
  for (const [i, q] of T.m) {
    q.v -= FRIGHT.fade; if (q.v < FRIGHT.wary * 0.5 && q.st) { const was = q.st; q.st = 0; if (was === 2 && (hash2D(i, s.tick, s.seed) >>> 0) % 3 === 0) s.events.push({ t: 'fright', idx: i, by: q.by, why: q.why, how: 'calm', x: q.x, y: q.y, tick: s.tick }); }
    if (q.v <= 0) T.m.delete(i);
  }
  return run.length;
}
export function installFright(s) { if (s.taps && !s.taps.includes(feedFright)) s.taps.push(feedFright); return s; }
