// www/src/jostle.js — Un corps parmi d'autres (pur : ni rendu, ni aléa libre). On s'efface de soi-même devant le rang, la livrée, la lame nue,
// la charge, l'âge, ou devant qui arrive en courant ; et l'on supporte d'être bousculé jusqu'à un certain point. La gêne monte à chaque coup
// d'épaule, selon le caractère, moins dans une foule serrée (on s'y attend), et retombe d'elle-même : un regard, puis un mot, puis la bourrade
// (le sanguin), le pas en arrière (le doux) ou la sommation (le garde). Le poli qui a bousculé s'excuse.
//   respectOf(s, i)      → '' | lord | law | steel | load | old : pourquoi l'on s'efface devant i
//   annoyedAt(s, i)      → { v: 0..100, by } gêne de i ; 0 si rien
// Événements : { t: 'jostle', idx, by, how: look|huff|shove|cower|warn|sorry }, { t: 'giveway', idx, by, why }. Transitoire : s.wt.jos.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { transientOf } from './climate.js';
import { BODY } from './body.js';
import { traitsOf } from './hero_traits.js';
import { npcRole } from './npc_look.js';
import { addOpinion } from './npc_bonds.js';
import { wieldWhy } from './wield.js';
import { toteOf } from './tote.js';
import { occupantAt } from './collide.js';
import { canYield, sideStep } from './crowd.js';
import { jolt, downOf } from './balance.js';

const FL = MATH_CAPS.FLAGS, N = {}, B = {}, P = {}, OUT = FL.BEAST | FL.ASLEEP | FL.COMBAT | FL.PRISON | FL.HOSTILE | FL.GHOST;
export const JOSTLE = Object.freeze({ run: 34, aside: 10, swap: 14, past: 7, fade: 6, look: 18, huff: 38, shove: 64, cool: 35, dense: 0.55, near: 24, every: 3, dash: 6, heed: 0.86, rest: 80 });
const MOOD = { hot: 1.6, proud: 1.4, grim: 1.25, bold: 1.1, wary: 1.1, greedy: 1, thrifty: 1, sly: 0.9, curious: 0.8, hardy: 0.8, loyal: 0.8, pious: 0.6, dreamy: 0.6, jovial: 0.55, gentle: 0.5, stoic: 0.45 };
const PUSHY = /^(hot|bold|proud|grim)$/, KIND = /^(gentle|jovial|loyal|pious|dreamy)$/, LORD = /^(noble|king|queen|prince|princess|mayor|lord)$/, LAW = /^(guard|soldier|knight)$/;
const st = (s) => { const w = transientOf(s); return w.jos || (w.jos = { m: new Map(), why: new Map(), gave: new Map(), hero: null }); };
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by)), roll = (s, a, b) => ((hash2D(a, b, s.seed ^ 0x705e) >>> 0) % 1000) / 1000;

export function respectOf(s, i) {
  const n = getNpc(s, i, B), e = s.ext[i] || {}; if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.BEAST | FL.GHOST)) return '';
  const w = wieldWhy(s, i); if (w === 'own' || w === 'threat') return 'steel';
  const role = npcRole(n, e); if (LORD.test(role) || e.royal || (e.crown && i === s.playerIdx)) return 'lord';
  if (LAW.test(role)) return 'law';
  if (toteOf(s, i) || (n.carryGrams | 0) > 30000) return 'load';
  return (n.ageLife & 7) === 4 ? 'old' : '';
}
const HIGH = { lord: 0.25, law: 0.6, steel: 0.7, load: 0.7, old: 0.4 };
export function annoyedAt(s, i) { const q = s.wt && s.wt.jos && s.wt.jos.m.get(i); return q && q.v > 0 ? q : null; }
function crush(s, x, y, o) { let k = 0; for (let i = 0; i < s.npcCount; i++) { if (i === o) continue; const n = getNpc(s, i, B); if (Math.abs(n.gridX - x) <= 2 && Math.abs(n.gridY - y) <= 2 && n.bitFlags & FL.ALIVE && !(n.bitFlags & FL.BEAST)) k++; } return k; }
const mine = (s, i) => { const e = s.ext[i]; return !!(e && (e.follow || e.tamed)); };

// by vient de bousculer o : sa gêne monte de v, et il répond si le seuil est passé. Rend sa réponse ('' : il ne dit rien).
export function press(s, o, by, v) {
  const n = getNpc(s, o, N); if (o === s.playerIdx || o < 0 || by < 0 || !(n.bitFlags & FL.ALIVE) || n.bitFlags & OUT || (mine(s, o) && by === s.playerIdx)) return '';
  const M = st(s).m, k = traitsOf(s, o).temper.k, why = respectOf(s, by), child = (getNpc(s, by, B).ageLife & 7) < 3; let q = M.get(o); if (!q) M.set(o, q = { v: 0, by, t: -999, lvl: 0 });
  q.v = Math.min(100, q.v + v * (MOOD[k] || 1) * (HIGH[why] || 1) * (child ? 0.4 : 1) * (crush(s, n.gridX, n.gridY, o) >= 4 ? JOSTLE.dense : 1) * (n.intox > BODY.drunk ? 1.3 : 1)); q.by = by;
  const lvl = q.v >= JOSTLE.shove ? 3 : q.v >= JOSTLE.huff ? 2 : q.v >= JOSTLE.look ? 1 : 0; if (!lvl || (lvl <= q.lvl && s.tick - q.t < JOSTLE.rest) || s.tick - q.t < JOSTLE.cool) return '';
  const role = npcRole(getNpc(s, o, N), s.ext[o] || {}), meek = !PUSHY.test(k) && n.intox <= BODY.drunk, bad = why === 'steel' || why === 'lord';
  const how = lvl === 1 ? 'look' : bad ? 'cower' : LAW.test(role) ? 'warn' : lvl === 2 ? 'huff' : (n.ageLife & 7) < 3 || (n.ageLife & 7) > 3 || meek ? (KIND.test(k) || meek ? 'cower' : 'huff') : 'shove';
  q.t = s.tick; q.lvl = lvl; s.events.push({ t: 'jostle', idx: o, by, how, tick: s.tick });
  if (by === s.playerIdx && how !== 'look') addOpinion(s, o, how === 'huff' ? -1 : -2);
  if (how === 'shove') { jolt(s, by, 1.1, { by: o, why: 'shove' }); q.v = JOSTLE.look; } // rendu : il est quitte
  else if (how === 'cower') { sideStep(s, o, by); q.v *= 0.6; }
  if (by !== s.playerIdx && lvl > 1 && how !== 'shove' && KIND.test(traitsOf(s, by).temper.k)) s.events.push({ t: 'jostle', idx: by, by: o, how: 'sorry', tick: s.tick });
  return how;
}
export function feedJostle(s, evs) { for (const e of evs) if (e.t === 'nudge') press(s, e.idx, e.by, e.run ? JOSTLE.run : JOSTLE[e.how] || JOSTLE.aside); }

// o s'efface avant qu'on ne l'atteigne : un pas de côté, s'il a vu venir. Rend vrai s'il l'a fait.
function give(s, T, o, by, why) {
  if (o < 0 || o === s.playerIdx || s.tick - (T.gave.get(o) ?? -999) < JOSTLE.rest / 2 || !canYield(s, o, by) || downOf(s, o) || (mine(s, o) && by === s.playerIdx)) return false;
  const n = getNpc(s, o, N); if (n.bitFlags & OUT || Math.abs(n.gridX) >= 1024) return false;
  T.gave.set(o, s.tick); if (roll(s, o, s.tick) > JOSTLE.heed - (n.intox > BODY.drunk ? 0.5 : 0) - (why === 'old' && !KIND.test(traitsOf(s, o).temper.k) ? 0.3 : 0)) return false; // il n'a pas vu venir
  if (!sideStep(s, o, by)) return false;
  (s.cw || (s.cw = {}))[o] = { to: by, t: s.tick | 0, w: 20 }; s.events.push({ t: 'giveway', idx: o, by, why, tick: s.tick }); return true;
}
const plain = (s, o, by) => { const a = respectOf(s, o); return !a || a === 'old' || (respectOf(s, by) === 'lord' && a !== 'lord'); }; // deux gardes ne s'effacent pas l'un devant l'autre

export function stepJostle(s, clk) {
  const T = st(s); if (s.combat || !s.rt) return 0;
  if (clk) { for (const [i, q] of T.m) { q.v -= JOSTLE.fade; if (q.v < JOSTLE.look) q.lvl = 0; if (q.v <= 0) T.m.delete(i); } T.why.clear(); if (T.gave.size > 200) T.gave.clear(); }
  if (s.tick % JOSTLE.every) return 0; let k = 0; const p = getNpc(s, s.playerIdx, P), px = p.gridX, py = p.gridY, H = T.hero || (T.hero = { x: px, y: py, t: s.tick, dx: 0, dy: 0, gap: 99 });
  if (px !== H.x || py !== H.y) { H.dx = Math.sign(px - H.x); H.dy = Math.sign(py - H.y); H.gap = (s.tick - H.t) / Math.max(1, cheb(px, py, H.x, H.y)); H.x = px; H.y = py; H.t = s.tick; }
  if (s.tick - H.t < 10 && (H.dx || H.dy) && Math.abs(px) < 1024) { // le héros avance : on s'ouvre devant qui court, porte, impose ou menace
    const why = H.gap <= JOSTLE.dash ? 'run' : respectOf(s, s.playerIdx); if (why) for (let q = 2; q <= (why === 'run' ? 3 : 2); q++) if (give(s, T, occupantAt(s, px + H.dx * q, py + H.dy * q, s.playerIdx), s.playerIdx, why)) k++;
  }
  for (let i = 0; i < s.npcCount; i++) {
    const r = s.rt[i]; if (!r || !r.path || r.in || s.tick - r.seen > 10 || i === s.playerIdx) continue; const x = getNpc(s, i, N).gridX, y = N.gridY; if (Math.abs(x - px) > JOSTLE.near || Math.abs(y - py) > JOSTLE.near) continue;
    let why = T.why.get(i); if (why === undefined) { why = N.bitFlags & FL.FLEE ? 'run' : respectOf(s, i); T.why.set(i, why); } if (!why) continue;
    for (let q = 1; q <= 2; q++) { const a = r.path[((r.pi | 0) + q) * 2], b = r.path[((r.pi | 0) + q) * 2 + 1]; if (a === undefined || cheb(a, b, x, y) < 2) continue; const o = occupantAt(s, a, b, i), w = o >= 0 && s.rt[o]; if (w && !(w.path && !w.stuck) && plain(s, o, i) && give(s, T, o, i, why)) k++; }
  }
  return k;
}
canYield.down = downOf.lies; // qui est par terre ne cède pas sa place : on le contourne
export function installJostle(s) { if (s.taps && !s.taps.includes(feedJostle)) s.taps.push(feedJostle); return s; }
