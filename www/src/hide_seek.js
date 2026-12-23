// www/src/hide_seek.js — Cache-cache (pur, 0 DOM ni aléa) : les enfants d'un bourg qui jouent dehors font une partie. L'un compte, le nez
// contre un mur ; les autres courent se cacher derrière une haie, une charrette, dans l'herbe haute, accroupis ou à plat ventre ; il
// cherche, de cachette en cachette, et ne trouve que celui que son œil trouve (perceive.noticed : la même règle que pour un voleur). Le
// premier trouvé compte à la partie suivante ; le dernier a gagné. Les autres suivent celui qui cherche en se moquant.
// Branché sur la routine par mind.driveNpc.more (act 'play'). Transitoire : s.wt.hsk (bourg -> partie).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { transientOf } from './climate.js';
import { noticed } from './perceive.js';
import { stoop, rise } from './stance.js';
import { hideNear } from './cover.js';
import { ambient } from './light.js';

const FL = MATH_CAPS.FLAGS, N = {}, K = {};
// min, max : joueurs ; count : secondes à compter ; time : secondes à chercher ; rest : minutes entre deux parties ; r : cases où l'on se cache
export const SEEK = Object.freeze({ min: 2, max: 8, count: 12, time: 150, rest: 25, r: 9, near: 3 });
const games = (s) => { const T = transientOf(s); return T.hsk || (T.hsk = {}); };
const cheb = (a, x, y) => Math.max(Math.abs(a.gridX - x), Math.abs(a.gridY - y));
const say = (s, k, i, of = -1, n = 0) => s.events.push({ t: 'seek', k, idx: i, of, n, tick: s.tick });

// La partie où joue i, ou null.
export function gameOf(s, i) { const G = s.wt && s.wt.hsk; if (!G) return null; for (const t in G) if (G[t].on && (G[t].seek === i || G[t].kids.has(i))) return G[t]; return null; }

function players(s) { // enfants dehors, en train de jouer, vus à l'instant par la routine (donc près du héros)
  const by = {}; if (!s.rt) return by;
  for (let i = 0; i < s.npcCount; i++) {
    const r = s.rt[i], e = s.ext[i]; if (!r || r.kind !== 'child' || r.act !== 'play' || r.in || s.tick - (r.seen | 0) > 20 || !e || e.town === undefined || e.follow) continue;
    const n = getNpc(s, i, N); if ((n.bitFlags & (FL.ALIVE | FL.ASLEEP)) !== FL.ALIVE || (s.react && s.react[i] && s.react[i].t > s.tick)) continue;
    (by[e.town] || (by[e.town] = [])).push(i);
  }
  return by;
}
function begin(s, t, L, last) {
  const h = hash2D(t, s.day * 1440 + (s.minute | 0), s.seed | 0) >>> 0, seek = last !== undefined && L.includes(last) ? last : L[h % L.length], q = getNpc(s, seek, N);
  const eyes = [{ x: q.gridX, y: q.gridY }], G = { on: 1, town: +t, seek, x: q.gridX, y: q.gridY, st: 'count', t: s.tick + SEEK.count * 10, end: s.tick + (SEEK.count + SEEK.time) * 10, kids: new Map(), tg: -1, first: -1, n: 0 }, taken = new Set();
  for (const i of L) {
    if (i === seek || G.kids.size >= SEEK.max - 1) continue; const n = getNpc(s, i, K); if (cheb(n, G.x, G.y) > 14) continue;
    const c = hideNear(s, i, G.x, G.y, eyes, { r: SEEK.r, min: SEEK.near, taken, spin: (h >>> 3) + i * 5, lazy: 0.05 }); if (!c) continue;
    taken.add(c.x + ',' + c.y); G.kids.set(i, { x: c.x, y: c.y, low: c.low, f: 0 });
  }
  return G.kids.size + 1 >= SEEK.min ? G : null;
}
function over(s, G) {
  for (const i of [G.seek, ...G.kids.keys()]) rise(s, i);
  let w = -1; for (const [i, k] of G.kids) if (!k.f) w = i; if (w < 0) w = G.last ?? -1;
  G.on = 0; G.rest = s.tick + SEEK.rest * 10; say(s, 'end', w, G.seek, G.n);
}

// Une fois par seconde (sneak_life.js). Rend le nombre de parties en cours.
export function stepSeek(s) {
  if (s.tick % 10 || s.playerIdx < 0 || s.combat) return 0;
  const A = games(s), P = players(s); let c = 0;
  for (const t in A) if (A[t].on && !(P[t] && P[t].includes(A[t].seek))) over(s, A[t]); // l'heure du souper, la pluie, un loup : fini de jouer
  if (s.weather === 2 || s.weather === 3 || ambient(s) < 0.6) return 0;
  for (const t in P) {
    let G = A[t]; const L = P[t];
    if (!G || !G.on) { if (L.length < SEEK.min || (G && s.tick < G.rest)) continue; const g = begin(s, t, L, G ? G.first : undefined); if (!g) { A[t] = { on: 0, rest: s.tick + 100, first: -1 }; continue; } A[t] = G = g; say(s, 'count', G.seek); }
    c++; const me = getNpc(s, G.seek, N);
    for (const i of [...G.kids.keys()]) if (!L.includes(i)) { rise(s, i); G.kids.delete(i); }
    for (const [i, k] of G.kids) { const n = getNpc(s, i, K); if (!k.f && cheb(n, k.x, k.y) === 0) stoop(s, i, k.low ? 2 : 1, 30, 'play'); }
    if (G.st === 'count') { if (s.tick >= G.t) { G.st = 'seek'; say(s, 'go', G.seek); } continue; }
    let left = 0; for (const [i, k] of G.kids) {
      if (k.f) continue; const n = getNpc(s, i, K), d = cheb(n, me.gridX, me.gridY);
      if (d > 1 && !(d <= 5 && noticed(s, G.seek, i))) { left++; continue; }
      k.f = 1; G.n++; G.last = i; if (G.first < 0) G.first = i; if (G.tg === i) G.tg = -1; rise(s, i); say(s, 'found', G.seek, i, G.n);
    }
    if (!left || s.tick > G.end) over(s, G);
  }
  return c;
}

// Où va l'enfant i pour le jeu (mind.driveNpc.more), ou null.
export function seekDrive(s, i, n, r, act) {
  if (act !== 'play') return null; const G = gameOf(s, i); if (!G) return null;
  if (i !== G.seek) { const k = G.kids.get(i); if (!k.f) return { act: 'play', tx: k.x, ty: k.y, fx: G.x, fy: G.y }; const q = getNpc(s, G.seek, K), h = hash2D(i, G.end, 7) >>> 0; return { act: 'play', tx: q.gridX + (h % 5) - 2, ty: q.gridY + ((h >>> 4) % 5) - 2 }; } // trouvé : il suit
  if (G.st === 'count') return { act: 'play', tx: G.x, ty: G.y, fx: wallBy(s, G.x, G.y), fy: wallBy.y };
  if (G.tg < 0 || (G.at && cheb(n, G.at[0], G.at[1]) <= 1)) { // la cachette suivante : la plus proche ; une fois sur deux, il regarde d'abord derrière autre chose
    let bd = 99; const was = G.tg; for (const [j, k] of G.kids) { if (k.f) continue; const d = cheb(n, k.x, k.y); if (d < bd) { bd = d; G.tg = j; } }
    if (G.tg < 0) return { act: 'play', tx: G.x, ty: G.y };
    const k = G.kids.get(G.tg), h = hash2D(i, G.n * 31 + (s.tick >> 5), 0x5ee) >>> 0, lure = G.tg !== was && h % 2 ? hideNear(s, i, n.gridX, n.gridY, [], { r: 5, near: 2, taken: new Set([k.x + ',' + k.y]), spin: h >>> 4 }) : null; G.at = lure ? [lure.x, lure.y] : [k.x, k.y];
  }
  return { act: 'play', tx: G.at[0], ty: G.at[1] };
}
function wallBy(s, x, y) { for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (s.blocked && s.blocked(x + dx, y + dy)) { wallBy.y = y + dy; return x + dx; } wallBy.y = y + 1; return x; }
wallBy.y = 0;
export const seekLines = Object.freeze({
  count: ['Un, deux, trois… quatre…', 'Je compte ! Un… deux…', 'Vingt, dix-neuf, dix-huit…'], go: ['J\'arrive !', 'Cachés ou pas, j\'arrive !', 'Je vais vous trouver !'],
  found: ['Trouvé !', 'Je t\'ai vu !', 'Ah ! Là, derrière !'], caught: ['Oh non…', 'T\'as triché !', 'T\'as regardé !'], end: ['J\'ai gagné !', 'Personne m\'a trouvé !', 'On recommence !'] });
