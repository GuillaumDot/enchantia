// www/src/traces.js — Ce que les gens laissent derrière eux (pur : ni rendu, ni aléa libre). Une chope vide sur la table ou sur le banc, un os
// après le repas, une cruche brisée et sa flaque quand un homme tombe. L'étourdi et l'ivrogne laissent tout en plan, le soigneux ramasse ; un
// voisin, une servante, le tavernier finissent par ranger, un chien prend l'os, la pluie lave la flaque où l'on glisse. Rien n'est sauvegardé :
// près du héros seulement, TRACE.cap au plus ; ce qu'il a laissé loin derrière lui, quelqu'un l'a rangé.
//   leaveTrace(s, k, x, y, by) k : mug | bone | shard | spill ; tracesOf(s) → [{ id, k, x, y (cases, à la fraction), cx, cy, h (m), rot, t, by, room }]
//   traceJob(s, i) → le travail de qui va ramasser (npc_routine.drive) ; takeTrace(s, i, id) : ramassé. Événements : trace { idx, k, x, y },
//   tidy { idx, k, how: take|eat, x, y }.
import { footOf } from './foot.js';
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { transientOf } from './climate.js';
import { BODY } from './body.js';
import { traitsOf } from './hero_traits.js';
import { tradeOf } from './livelihood.js';
import { roomAt } from './interiors.js';
import { occupantAt } from './collide.js';
import { stepNpcRoutines } from './npc_routine.js';
import { footing } from './balance.js';
import { barJob } from './bar_act.js';

const FL = MATH_CAPS.FLAGS, N = {}, B = {}, P = {}, OFF = FL.BEAST | FL.HOSTILE | FL.COMBAT | FL.ASLEEP | FL.PRISON | FL.FLEE | FL.GHOST;
export const TRACE = Object.freeze({ cap: 36, near: 24, far: 40, go: 9, meal: 8, talk: 25, wait: 6, job: 220, dry: 45, keep: 4, slip: 0.4 });
const LAX = { jovial: 0.55, hot: 0.6, sly: 0.6, bold: 0.5, grim: 0.5, greedy: 0.4, dreamy: 0.6, thrifty: 0.08, pious: 0.1, gentle: 0.15, loyal: 0.2, stoic: 0.25 }, NEAT = /^(innkeeper|servant|homemaker|home|host|sorter|groom|baker|cook)$/, LICK = /dog|pig|fox|rat|boar|wolf|cat/;
const st = (s) => { const w = transientOf(s); return w.litter || (w.litter = { L: [], n: 0, had: new Map(), jobs: new Map() }); };
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by)), roll = (s, a, b) => ((hash2D(a, b, s.seed ^ 0x7ace) >>> 0) % 1000) / 1000;
export const tracesOf = (s) => (s.wt && s.wt.litter ? s.wt.litter.L : []);

// Combien celui-ci laisse traîner (0 il range toujours, 1 jamais), et combien il a le goût de ranger ce que d'autres laissent.
export function laxOf(s, i) {
  const n = getNpc(s, i, N), a = n.ageLife & 7; return Math.max(0, Math.min(1, (LAX[traitsOf(s, i).temper.k] ?? 0.35) + (a < 3 ? 0.2 : 0) + (n.intox > BODY.drunk ? 0.35 : 0)));
}
laxOf.neat = (s, i) => { const n = getNpc(s, i, N), a = n.ageLife & 7; return (NEAT.test(tradeOf(s, i, n, s.ext[i] || {})) ? 0.55 : 0) + 0.65 - laxOf(s, i) - (a < 3 ? 0.25 : 0) - (n.fatigue > BODY.bad ? 0.3 : 0); };

export function leaveTrace(s, k, x, y, by = -1, o = {}) {
  const T = st(s), h = hash2D(x * 7 + T.n, y, s.seed ^ 0x51d3) >>> 0, cx = Math.round(x), cy = Math.round(y);
  if (T.L.filter((q) => q.cx === cx && q.cy === cy).length >= TRACE.keep) return null;
  if (T.L.length >= TRACE.cap) T.L.shift();
  const q = { id: ++T.n, k, x: x + ((h % 100) / 100 - 0.5) * (o.sp ?? 0.6), y: y + (((h >>> 8) % 100) / 100 - 0.5) * (o.sp ?? 0.6), cx, cy, h: o.h || 0, rot: ((h >>> 16) % 628) / 100, t: s.tick, by, room: o.room ?? -1 };
  T.L.push(q); s.events.push({ t: 'trace', idx: by, k, x: cx, y: cy, tick: s.tick }); return q;
}
export function takeTrace(s, i, id, how = 'take') {
  const T = st(s), j = T.L.findIndex((q) => q.id === id); if (j < 0) return null;
  const [q] = T.L.splice(j, 1); if (i >= 0) s.events.push({ t: 'tidy', idx: i, k: q.k, how, x: q.cx, y: q.cy, to: q.by, in: q.room >= 0 ? 1 : 0, tick: s.tick }); return q;
}
footing.spill = (s, x, y) => { for (const q of tracesOf(s)) if (q.k === 'spill' && q.cx === x && q.cy === y) return TRACE.slip; return 0; };

const seesHero = (s, x, y) => { const p = getNpc(s, s.playerIdx, P); return cheb(x, y, p.gridX, p.gridY) <= TRACE.near; };
function onTable(s, i) { // la chope reste sur la table la plus proche de lui, dans la salle
  const n = getNpc(s, i, N), rm = Math.abs(n.gridX) < 1024 ? roomAt(n.gridX, n.gridY) : null; if (!rm || !seesHero(s, n.gridX, n.gridY)) return;
  let b = null, bd = 2.6; for (const q of rm.items) if ((q.use === 'table' || q.use === 'bar') && q.k !== 'prop_barrel_02') { const d = Math.hypot(q.x - n.gridX, q.y - n.gridY); if (d < bd) { bd = d; b = q; } }
  if (b) leaveTrace(s, 'mug', b.x, b.y, i, { sp: /barrel/.test(b.k) ? 0.16 : 0.34, h: onTable.h(b), room: rm.id });
}
onTable.h = (q) => { const f = footOf.any(q.k); return 0.05 + (f && f.seat ? f.seat * (q.sc || 1) * (q.sy || 1) : 0.8); }; // le dessus du modèle (foot_data.js), plancher compris

// Écoute du cœur (s.taps) : une chope bue en salle, un homme qui tombe avec sa cruche.
export function feedTraces(s, evs) {
  for (const e of evs) {
    if (e.t === 'tavern' && e.k === 'cup' && e.n > 1) onTable(s, e.idx); // la première est encore dans sa main
    else if (e.t === 'tumble' && e.how === 'fall') {
      const r = s.rt && s.rt[e.idx], n = getNpc(s, e.idx, N); if (n.bitFlags & FL.BEAST || !seesHero(s, e.x, e.y) || !(n.intox > BODY.drunk || (r && /^(social|eat|drink)$/.test(r.act)))) continue;
      leaveTrace(s, 'shard', e.x + e.dx * 0.3, e.y + e.dy * 0.3, e.idx); leaveTrace(s, 'spill', e.x + e.dx * 0.3, e.y + e.dy * 0.3, e.idx, { sp: 0.2 });
    }
  }
}

// Une minute de plus : qui vient de finir de manger ou de boire dehors laisse quelque chose, ou l'emporte.
function finish(s, T, i, n, r) {
  const act = !r.in && /^(eat|social)$/.test(r.act) && n.gridX === r.tx && n.gridY === r.ty ? r.act : '', h = T.had.get(i);
  if (h && h.act === act) { h.n++; h.x = n.gridX; h.y = n.gridY; return; }
  T.had.delete(i); if (act) T.had.set(i, { act, n: 1, x: n.gridX, y: n.gridY });
  if (!h || h.n < (h.act === 'eat' ? TRACE.meal : TRACE.talk) || roll(s, i, s.day * 24 + Math.floor(s.minute / 60)) >= laxOf(s, i)) return;
  leaveTrace(s, h.act === 'eat' && roll(s, i, s.day + 77) < 0.55 ? 'bone' : 'mug', h.x, h.y, i);
}
// Qui ira ramasser q : le plus soigneux de ceux qui sont là, sans rien de pressé. Le plus près d'abord, à goût égal.
function hireFor(s, T, q) {
  let b = -1, bs = 0.42; const beast = q.k === 'bone';
  for (let i = 0; i < s.npcCount; i++) {
    const r = s.rt[i]; if (!r || i === s.playerIdx || r.in || s.tick - r.seen > 20 || T.jobs.has(i) || r.dv || (r.halt && r.halt.t > s.tick)) continue;
    const n = getNpc(s, i, N), d = cheb(n.gridX, n.gridY, q.cx, q.cy); if (d > TRACE.go || !(n.bitFlags & FL.ALIVE)) continue;
    if (n.bitFlags & FL.BEAST) { const e = s.ext[i] || {}; if (beast && LICK.test(e.kind || '') && !(n.bitFlags & (FL.ASLEEP | FL.COMBAT)) && d <= 6) return i; continue; }
    if (n.bitFlags & OFF || !/^(social|play|work|serve|rest|eat|wander)$/.test(r.act) || barJob(s, i)) continue;
    const v = laxOf.neat(s, i) + (i === q.by ? -0.4 : 0) - d * 0.03 - (r.act === 'work' || r.act === 'serve' ? (d > 5 ? 0.6 : 0.2) : 0) + roll(s, i, q.id) * 0.2; if (v > bs) { bs = v; b = i; }
  }
  return b;
}
const W8 = [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];
function beside(s, q, i) { // la case d'où il se baisse : la plus proche de lui
  const n = getNpc(s, i, B); let b = null, bd = 99; for (const [a, c] of W8) { const x = q.cx + a, y = q.cy + c, d = Math.hypot(x - n.gridX, y - n.gridY); if (d < bd && !(s.blocked && s.blocked(x, y)) && occupantAt(s, x, y, i) < 0) { bd = d; b = [x, y]; } } return b;
}
const poke = (s, i) => { const r = s.rt && s.rt[i]; if (r) { r.act = ''; r.path = null; r.stuck = 0; } };
export function traceJob(s, i) { const j = s.wt && s.wt.litter && s.wt.litter.jobs.get(i); return j ? { act: 'work', tx: j.x, ty: j.y, fx: j.fx, fy: j.fy, verb: 'tidy' } : null; }

export function installTraces(s) {
  const D = stepNpcRoutines.drive; if (!D || !D.tidy) { const f = (s2, i, n, r, act) => (barJob(s2, i) ? null : traceJob(s2, i)) || (D ? D(s2, i, n, r, act) : null); if (D) Object.assign(f, D); f.tidy = 1; stepNpcRoutines.drive = f; }
  if (s.taps && !s.taps.includes(feedTraces)) s.taps.push(feedTraces); return s;
}
export function stepTraces(s, clk) {
  const T = st(s); if (s.combat || !s.rt) return;
  if (T.jobs.size && !(s.tick % 5)) for (const [i, j] of [...T.jobs]) {
    const n = getNpc(s, i, N), q = T.L.find((o) => o.id === j.id), here = q && cheb(n.gridX, n.gridY, j.x, j.y) === 0;
    if (q && !here && s.tick < j.end && !(n.bitFlags & (OFF & ~FL.BEAST)) && n.bitFlags & FL.ALIVE) continue;
    if (here && !j.at) { j.at = s.tick; if (s.tick < j.end) continue; } // il se baisse : une demi-seconde
    if (here) takeTrace(s, i, j.id, n.bitFlags & FL.BEAST ? 'eat' : 'take'); T.jobs.delete(i); poke(s, i);
  }
  if (!clk) return;
  const p = getNpc(s, s.playerIdx, P), px = p.gridX, py = p.gridY, rain = (s.weather | 0) === 2 || (s.weather | 0) === 3;
  for (let i = 0; i < s.npcCount; i++) { const r = s.rt[i]; if (!r || i === s.playerIdx || s.tick - r.seen > 20) { T.had.delete(i); continue; } const n = getNpc(s, i, N); if (n.bitFlags & OFF || cheb(n.gridX, n.gridY, px, py) > TRACE.near) { T.had.delete(i); continue; } finish(s, T, i, n, r); }
  if (!T.L.length) return;
  const taken = new Set([...T.jobs.values()].map((j) => j.id)); let hired = 0;
  for (const q of [...T.L]) {
    const age = (s.tick - q.t) / 10, far = cheb(q.cx, q.cy, px, py) > TRACE.far; if (taken.has(q.id)) continue;
    if ((far && age > 10) || age > 1440 || (q.k === 'spill' && age > (rain && q.room < 0 ? 5 : TRACE.dry))) { takeTrace(s, -1, q.id); continue; }
    if (q.room >= 0) { if (age > TRACE.wait * 3 && (s.minute | 0) % 4 === 0 && !hired) { const k = keeperIn(s, q); if (k >= 0) { takeTrace(s, k, q.id); hired = 1; } } continue; } // en salle, le tavernier passe entre les tables
    if (hired || age < TRACE.wait || q.k === 'spill') continue;
    const i = hireFor(s, T, q), c = i >= 0 ? beside(s, q, i) : null; if (c) { T.jobs.set(i, { id: q.id, x: c[0], y: c[1], fx: q.cx, fy: q.cy, end: s.tick + TRACE.job }); poke(s, i); hired = 1; }
  }
}
function keeperIn(s, q) {
  for (let i = 0; i < s.npcCount; i++) { const r = s.rt[i]; if (!r || !r.in || s.tick - r.seen > 20) continue; const n = getNpc(s, i, N); if (cheb(n.gridX, n.gridY, q.cx, q.cy) > 7 || n.bitFlags & OFF) continue; const rm = roomAt(n.gridX, n.gridY); if (rm && rm.id === q.room && NEAT.test(tradeOf(s, i, n, s.ext[i] || {}))) return i; }
  return -1;
}
