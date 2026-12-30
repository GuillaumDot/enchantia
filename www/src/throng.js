// www/src/throng.js — On s'attroupe, on tend la main (pur : ni rendu, ni aléa libre). Quelqu'un tombe, deux hommes s'empoignent, une charrette
// verse : les curieux des environs viennent faire cercle à deux ou trois cases, regardent, commentent, puis repartent un par un ; le craintif
// et l'occupé passent leur chemin. À qui est par terre, le bon cœur le plus proche tend la main (celui qui l'a bousculé d'abord) ; à défaut on rit.
//   gather(s, x, y, { why, by, n, t }) → l'attroupement ou null (n curieux au plus, t minutes)    throngAt(s, x, y) → l'attroupement là, ou null
//   throngJob(s, i) → sa conduite tant qu'il regarde ou relève quelqu'un (npc_routine.drive)      lendHand(s, o, by) → qui vient relever o, ou -1
// Événements : { t: 'throng', how: in|out, idx, x, y, why }, { t: 'uphand', idx, to, how: go|up|mock }. Transitoire : s.wt.thg.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { transientOf } from './climate.js';
import { traitsOf } from './hero_traits.js';
import { addOpinion } from './npc_bonds.js';
import { occupantAt } from './collide.js';
import { roomAt } from './interiors.js';
import { getCell } from './grid.js';
import { stepNpcRoutines } from './npc_routine.js';
import { downOf } from './balance.js';
import { fearOf } from './fright.js';
import { barJob } from './bar_act.js';
import { traceJob } from './traces.js';

const FL = MATH_CAPS.FLAGS, N = {}, B = {}, P = {}, OUT = FL.BEAST | FL.ASLEEP | FL.COMBAT | FL.PRISON | FL.HOSTILE | FL.GHOST | FL.FLEE;
export const THRONG = Object.freeze({ max: 2, near: 24, see: 12, n: 9, t: 14, cool: 900, apart: 9, walk: 90, hand: 5, stay: 60, laugh: 4 });
const NOSY = { curious: 0.95, jovial: 0.75, hot: 0.65, bold: 0.65, sly: 0.5, greedy: 0.4, gentle: 0.4, loyal: 0.4, dreamy: 0.35, proud: 0.35, hardy: 0.35, grim: 0.3, pious: 0.3, wary: 0.2, stoic: 0.2, thrifty: 0.2 };
const HEART = { gentle: 0.95, loyal: 0.85, pious: 0.85, jovial: 0.65, hardy: 0.6, bold: 0.55, curious: 0.5, dreamy: 0.4, stoic: 0.4, thrifty: 0.35, wary: 0.3, hot: 0.25, grim: 0.25, proud: 0.15, greedy: 0.15, sly: 0.1 }, WAG = /^(jovial|sly|hot|proud|curious)$/;
const st = (s) => { const w = transientOf(s); return w.thg || (w.thg = { L: [], on: new Map(), help: new Map(), last: [] }); };
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by)), roll = (s, a, b) => ((hash2D(a, b, s.seed ^ 0x7409) >>> 0) % 1000) / 1000;
const poke = (s, i) => { const r = s.rt && s.rt[i]; if (r) { r.act = ''; r.path = null; r.stuck = 0; } };
// Il voit la place et peut y aller à peu près droit : au plus un coin à contourner, sinon le détour le mènerait ailleurs.
function direct(s, ax, ay, bx, by) { const n = cheb(ax, ay, bx, by); let c = 0; for (let k = 1; k < n; k++) if (s.blocked && s.blocked(Math.round(ax + ((bx - ax) * k) / n), Math.round(ay + ((by - ay) * k) / n)) && ++c > 1) return false; return true; }
const child = (n) => (n.ageLife & 7) < 3;

// Libre de venir voir ? Présent, debout, sans tâche commandée ni peur.
function idle(s, i, T) {
  const r = s.rt[i], e = s.ext[i] || {}; if (!r || i === s.playerIdx || r.in || r.dv || /^(drill|moot|watch)$/.test(r.act) || s.tick - r.seen > 20 || (r.halt && r.halt.t > s.tick) || T.on.has(i) || T.help.has(i)) return false;
  const n = getNpc(s, i, N); return !!(n.bitFlags & FL.ALIVE) && !(n.bitFlags & OUT) && !e.follow && e.cart === undefined && !e.ride && !e.tote && !(s.react && s.react[i]) && !downOf(s, i) && fearOf(s, i) < 20 && !barJob(s, i) && !traceJob(s, i) && !(s.wd && s.wd.up && s.wd.up[i] !== undefined);
}
// Une place du cercle : ni mur, ni chaussée de charrettes, ni seuil, ni déjà prise.
function spots(s, x, y, T) {
  const L = [], held = new Set(); for (const [, q] of T.on) held.add(q.x * 4096 + q.y); const f = (a, b) => (s.cellAt ? s.cellAt(a, b) : getCell(s.grid, a, b)) & 15;
  for (const r of [2, 3]) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) {
    if (Math.max(Math.abs(a), Math.abs(b)) !== r || (r === 3 && Math.abs(a) === 3 && Math.abs(b) === 3)) continue; const cx = x + a, cy = y + b;
    if (held.has(cx * 4096 + cy) || (s.blocked && s.blocked(cx, cy)) || f(cx, cy) === 4) continue;
    let shut = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (s.blocked && s.blocked(cx + dx, cy + dy)) shut++; if (shut > 1) continue; // un couloir, un seuil : il le boucherait
    L.push([cx, cy, r]);
  }
  return L;
}
export function throngAt(s, x, y) { const T = s.wt && s.wt.thg; return (T && T.L.find((g) => cheb(g.x, g.y, x, y) <= 3)) || null; }

export function gather(s, x, y, o = {}) {
  const T = st(s), p = getNpc(s, s.playerIdx, P), why = o.why || 'fall'; if (!s.rt || s.combat || Math.abs(x) >= 1024 || cheb(x, y, p.gridX, p.gridY) > THRONG.near) return null;
  const was = throngAt(s, x, y); if (was) { was.end = Math.max(was.end, s.tick + (o.t ?? THRONG.t) * 10); return was; }
  T.last = T.last.filter((q) => s.tick - q[2] < THRONG.cool); if (T.L.length >= THRONG.max || T.last.some((q) => cheb(q[0], q[1], x, y) < THRONG.apart && q[3] === why)) return null;
  const S = spots(s, x, y, T), C = []; if (S.length < 4) return null;
  for (let i = 0; i < s.npcCount; i++) {
    if (!s.rt[i] || i === o.by || i === o.of) continue; const n = getNpc(s, i, N), d = cheb(n.gridX, n.gridY, x, y); if (d > THRONG.see || !idle(s, i, T) || !direct(s, n.gridX, n.gridY, x, y)) continue;
    const r = s.rt[i], v = (NOSY[traitsOf(s, i).temper.k] ?? 0.35) + (child(n) ? 0.3 : 0) - (/^(work|serve|drill|patrol)$/.test(r.act) ? 0.3 : 0) - d * 0.025 + (o.k || 0); if (v > 0.22 + roll(s, i, s.tick) * 0.4) C.push([v, i, n.gridX, n.gridY]);
  }
  if (C.length < 2) return null; C.sort((a, b) => b[0] - a[0]);
  const g = { x, y, why, end: s.tick + (o.t ?? THRONG.t) * 10, who: [] }; T.L.push(g); T.last.push([x, y, s.tick, why]);
  for (const [, i, nx, ny] of C.slice(0, Math.min(o.n ?? THRONG.n, S.length - 2))) { // chacun prend la place libre la plus proche de lui
    let b = -1, bd = 99; for (let k = 0; k < S.length; k++) { const d = Math.hypot(S[k][0] - nx, S[k][1] - ny) + (S[k][2] - 2) * 0.6; if (d < bd) { bd = d; b = k; } } if (b < 0) break;
    const [cx, cy] = S.splice(b, 1)[0]; T.on.set(i, { g, x: cx, y: cy, end: g.end + Math.round(roll(s, i, 5) * 60), go: s.tick + THRONG.walk, at: 0 }); g.who.push(i); poke(s, i);
  }
  return g;
}

// Qui relève o : celui qui l'a renversé s'il a du cœur, sinon le meilleur cœur tout près. Celui qui est par terre attend la main tendue.
export function lendHand(s, o, by = -1) {
  const T = st(s), n = getNpc(s, o, B), x = n.gridX, y = n.gridY; if (!s.rt || s.combat || !downOf.lies(s, o)) return -1; let b = -1, bv = 0.62, bd = 0, wag = -1;
  for (let i = 0; i < s.npcCount; i++) {
    const q = getNpc(s, i, N), d = cheb(q.gridX, q.gridY, x, y); if (d > THRONG.hand || i === o || !idle(s, i, T) || !direct(s, q.gridX, q.gridY, x, y)) continue; const k = traitsOf(s, i).temper.k, a = q.ageLife & 7;
    const v = (HEART[k] ?? 0.4) + (i === by ? 0.35 : 0) - d * 0.05 - (a < 3 ? 0.4 : a > 3 ? 0.2 : 0) + roll(s, i, s.tick) * 0.3; if (v > bv) { bv = v; b = i; bd = d; } else if (WAG.test(k) && d <= THRONG.laugh && wag < 0) wag = i;
  }
  if (b < 0) { const p = getNpc(s, s.playerIdx, P); if (o !== s.playerIdx && cheb(p.gridX, p.gridY, x, y) <= 3) downOf.wait(s, o, 45); if (wag >= 0) s.events.push({ t: 'uphand', idx: wag, to: o, how: 'mock', tick: s.tick }); return -1; }
  T.help.set(b, { o, end: s.tick + 24 + bd * 13, at: 0 }); downOf.wait(s, o, 18 + bd * 13); poke(s, b); s.events.push({ t: 'uphand', idx: b, to: o, how: 'go', tick: s.tick }); return b;
}
// i relève o maintenant (PNJ arrivé, ou le héros) : il est debout plus vite, et s'en souvient.
export function raise(s, i, o) { if (!downOf.lies(s, o)) return false; downOf.up(s, o, i); if (o !== s.playerIdx) addOpinion(s, o, i === s.playerIdx ? 6 : 0); s.events.push({ t: 'uphand', idx: i, to: o, how: 'up', tick: s.tick }); return true; }

export function throngJob(s, i) {
  const T = s.wt && s.wt.thg; if (!T) return null; const h = T.help.get(i), q = h || T.on.get(i); if (!q) return null;
  if (!h) return { act: 'gawk', tx: q.x, ty: q.y, fx: q.g.x, fy: q.g.y, verb: 'gawk' };
  const n = getNpc(s, h.o, N), x = n.gridX, y = n.gridY, me = getNpc(s, i, B); if (cheb(me.gridX, me.gridY, x, y) <= 1) return { act: 'gawk', tx: me.gridX, ty: me.gridY, fx: x, fy: y, verb: 'help' };
  let b = [x, y], bd = 99; for (let c = -1; c <= 1; c++) for (let a = -1; a <= 1; a++) { if ((!a && !c) || (s.blocked && s.blocked(x + a, y + c)) || occupantAt(s, x + a, y + c, i) >= 0) continue; const d = Math.hypot(x + a - me.gridX, y + c - me.gridY); if (d < bd) { bd = d; b = [x + a, y + c]; } }
  return { act: 'gawk', tx: b[0], ty: b[1], fx: x, fy: y, verb: 'help' };
}

export function feedThrong(s, evs) {
  for (const e of evs) {
    if (e.t === 'tumble' && e.how === 'fall') { const n = getNpc(s, e.idx, B); if (n.bitFlags & (FL.BEAST | FL.COMBAT)) continue; const h = lendHand(s, e.idx, e.by); if (roll(s, e.idx, s.tick) < 0.5) gather(s, e.x, e.y, { why: 'fall', by: h, of: e.idx, n: 4, t: 7 }); }
    else if (e.t === 'fray' && e.k === 'start') gather(s, e.x, e.y, { why: 'fight', by: e.a, of: e.b, t: 25, k: 0.15 });
    else if (e.t === 'spat' && /^(shove|threat)$/.test(e.k)) { const n = getNpc(s, e.a, B); gather(s, n.gridX, n.gridY, { why: 'row', by: e.a, of: e.b, n: 5, t: 9 }); }
    else if (e.t === 'cart_wreck') { const n = e.x === undefined && e.idx >= 0 ? getNpc(s, e.idx, B) : null, x = n ? n.gridX : e.x, y = n ? n.gridY : e.y; if (x !== undefined) gather(s, Math.round(x), Math.round(y), { why: 'cart', n: 7, t: 20 }); }
    else if (e.t === 'death' && !e.off && !e.late && e.idx >= 0 && (!e.wit || e.wit.length)) { const n = getNpc(s, e.idx, B); if (!(n.bitFlags & FL.BEAST) && Math.abs(n.gridX) < 1024) st(s).last.push([n.gridX, n.gridY, s.tick - THRONG.cool + 120, 'later']), (st(s).due || (st(s).due = [])).push([n.gridX, n.gridY, s.tick + 110]); } // on n'approche qu'une fois la peur passée
  }
}
const drop = (s, T, i, how) => { const q = T.on.get(i); T.on.delete(i); poke(s, i); if (how && q && q.at) s.events.push({ t: 'throng', how, idx: i, x: q.g.x, y: q.g.y, why: q.g.why, tick: s.tick }); };

export function stepThrong(s) {
  const T = s.wt && s.wt.thg; if (!T || s.tick % 3) return 0;
  if (s.combat) { for (const i of [...T.on.keys()]) drop(s, T, i, ''); T.help.clear(); T.L.length = 0; return 0; }
  for (const [i, h] of [...T.help]) {
    const n = getNpc(s, i, N), a = n.gridX, b = n.gridY, bad = n.bitFlags & OUT || !(n.bitFlags & FL.ALIVE) || s.tick > h.end || downOf(s, i); if (!bad && h.at) { if (s.tick - h.at > 16) { T.help.delete(i); poke(s, i); } continue; }
    const o = getNpc(s, h.o, B); if (bad || !downOf.lies(s, h.o)) { T.help.delete(i); poke(s, i); continue; } if (cheb(a, b, o.gridX, o.gridY) <= 1) { h.at = s.tick; raise(s, i, h.o); }
  }
  for (const [i, q] of [...T.on]) {
    const n = getNpc(s, i, N), here = n.gridX === q.x && n.gridY === q.y; if (n.bitFlags & OUT || !(n.bitFlags & FL.ALIVE) || fearOf(s, i) >= 24 || (s.react && s.react[i]) || s.tick > q.end || (!q.at && s.tick > q.go)) { drop(s, T, i, s.tick > q.end ? 'out' : ''); continue; }
    if (q.at && !here) { const d = cheb(n.gridX, n.gridY, q.g.x, q.g.y); if (d >= 2 && d <= 4) { q.x = n.gridX; q.y = n.gridY; } else if (occupantAt(s, q.x, q.y, i) >= 0) { const c = spots(s, q.g.x, q.g.y, T).sort((u, v) => cheb(u[0], u[1], n.gridX, n.gridY) - cheb(v[0], v[1], n.gridX, n.gridY))[0]; if (c) { q.x = c[0]; q.y = c[1]; } } } // un passant l'a poussé : il reste où il est, ou reprend une place du cercle
    if (!q.at && (here || (s.tick > q.go - THRONG.walk + 40 && cheb(n.gridX, n.gridY, q.g.x, q.g.y) <= 4))) { q.at = s.tick; if (!here) { q.x = n.gridX; q.y = n.gridY; } s.events.push({ t: 'throng', how: 'in', idx: i, x: q.g.x, y: q.g.y, why: q.g.why, tick: s.tick }); }
  }
  for (let k = T.L.length - 1; k >= 0; k--) if (s.tick > T.L[k].end + 70) T.L.splice(k, 1);
  if (T.due && T.due.length && s.tick >= T.due[0][2]) { const [x, y] = T.due.shift(); gather(s, x, y, { why: 'dead', n: 7, t: 30, k: 0.1 }); }
  return T.on.size;
}
export function installThrong(s) {
  const D = stepNpcRoutines.drive; if (!D || !D.gawk) { const f = (s2, i, n, r, act) => (barJob(s2, i) || traceJob(s2, i) ? null : throngJob(s2, i)) || (D ? D(s2, i, n, r, act) : null); if (D) Object.assign(f, D); f.gawk = 1; stepNpcRoutines.drive = f; }
  if (s.taps && !s.taps.includes(feedThrong)) s.taps.push(feedThrong); return s;
}
