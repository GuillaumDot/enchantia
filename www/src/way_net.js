// www/src/way_net.js — Ce qu'on construit sert : charrettes, rouliers, cavaliers et voyageurs à pied (pur, 0 DOM/Three/aléa).
// Une route bâtie qui coupe au court entre deux points d'une route du pays devient son tracé (PATHS[r] remplacé) ; une route bâtie d'un bourg à
// l'autre, ou d'une route à l'autre, devient un axe de plus (ROADS, PATHS, NODE), pris dès qu'il est le plus court. On ne bascule que lorsque
// personne n'est sur le bout remplacé, et jamais au prix d'une halte (coupe, mine, auberge) qu'il dessert. Un chemin où passent des
// charrettes ne s'efface plus. Les marcheurs au long cours (wr_roads.js) prennent tout chemin fini ; les gens du coin aussi (byWay, npc_path.js).
// Sauvegardé : s.w.wy.net = [[chemin, route]] (raccourci) ou [[chemin, -1, a, b]] (axe neuf), dans l'ordre : même ordre, mêmes numéros de route.
import { ROADS, SETTLEMENTS } from './settlement.js';
import { PATHS, NODE, roadLen } from './cart_road.js';
import { haltsOf } from './cart_halt.js';
import { nearestNet, walkPath } from './wr_roads.js';
import { stepPath } from './npc_path.js';
import { solidAt } from './collide.js';
import { waysOf, wayById, ptsOf } from './ways.js';

// touch : cases entre le bout bâti et l'axe d'une route ; gain, link : cases gagnées au moins (raccourci, axe neuf) ; links : axes neufs au plus ;
// near : cases jusqu'à l'entrée d'un chemin pour un marcheur ; long : détour permis ; ease : ce que coûte un pas sur le chemin, contre un pas dans l'herbe ; walk : trajet (cases) sous lequel on va tout droit
export const NETW = Object.freeze({ touch: 2, gain: 4, link: 8, links: 6, near: 4, long: 1.3, ease: 0.9, walk: 7 });
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by)), K = (x, y) => x * 65536 + y;
const BASE = PATHS.slice(), LANES = roadLen.lane.map((l) => [...l]), NB = BASE.length, TOWNS = SETTLEMENTS.filter((t) => t.r > 0);
const G = { s: null, on: 0 };

const flat = (P) => { const o = []; for (const p of P) o.push(p[0], p[1]); return o; };
const cut = (P, a, b) => P.slice(a * 2, (b + 1) * 2); // cases a à b comprises
const flip = (P) => { const o = []; for (let k = P.length - 2; k >= 0; k -= 2) o.push(P[k], P[k + 1]); return o; };
// Des bouts mis à la suite, d'un seul tenant (cases sautées comblées), sans boucle.
export function joinPaths(...parts) {
  const out = [], at = new Map(), put = (x, y) => { const k = K(x, y), j = at.get(k); if (j !== undefined) { while (out.length > j + 2) { const v = out.pop(), u = out.pop(); at.delete(K(u, v)); } return; } at.set(k, out.length); out.push(x, y); };
  for (const p of parts) for (let k = 0; k < p.length; k += 2) { const n = out.length; if (n) for (let x = out[n - 2], y = out[n - 1]; cheb(x, y, p[k], p[k + 1]) > 1;) put(x += Math.sign(p[k] - x), y += Math.sign(p[k + 1] - y)); put(p[k], p[k + 1]); }
  return out;
}
const nearest = (P, x, y, max = NETW.touch) => { let b = -1, bd = max + 1; for (let k = 0; k < P.length; k += 2) { const d = cheb(P[k], P[k + 1], x, y); if (d < bd) { bd = d; b = k / 2; } } return b; };
const sound = (s, P) => { for (let k = 0; k < P.length; k += 2) if (solidAt(s, P[k], P[k + 1]) || (k && P[k] !== P[k - 2] && P[k + 1] !== P[k - 1] && solidAt(s, P[k], P[k - 1]) && solidAt(s, P[k - 2], P[k + 1]))) return false; return true; };

// --- raccourci d'une route du pays ---
export function shortcut(s, q, r) {
  const P = PATHS[r], Q = ptsOf(q), a = Q[0], b = Q[Q.length - 1], ka = nearest(P, a[0], a[1]), kb = nearest(P, b[0], b[1]); if (ka < 0 || kb < 0) return null;
  const k0 = Math.min(ka, kb), k1 = Math.max(ka, kb), L = roadLen.lane[r], n = P.length / 2; if (k1 - k0 < Q.length + NETW.gain || k0 < L[0] || k1 >= n - L[1]) return null;
  if (haltsOf(r).some((h) => h.k > k0 && h.k < k1)) return null; // un lieu en vit
  const path = joinPaths(cut(P, 0, k0), ka < kb ? flat(Q) : flip(flat(Q)), cut(P, k1, n - 1)); return n - path.length / 2 >= NETW.gain ? { r, k0, k1, path } : null;
}

// --- axe neuf entre deux nœuds ---
function endsAt(x, y) { // d'ici, où mène-t-on ? [{ key, P : cases du nœud jusqu'ici }]
  const o = [];
  for (let r = 0; r < NB; r++) { const k = nearest(BASE[r], x, y); if (k < 0) continue; o.push({ key: ROADS[r].a, P: cut(BASE[r], 0, k) }, { key: ROADS[r].b, P: flip(cut(BASE[r], k, BASE[r].length / 2 - 1)) }); }
  if (o.length) return o; let T = null; for (const t of TOWNS) if (Math.hypot(t.x - x, t.y - y) < t.r + 5) T = t; if (!T) return o;
  for (let r = 0; r < NB; r++) for (const e of [0, 1]) if ((e ? ROADS[r].b : ROADS[r].a) === T.key) { const B = BASE[r], j = e ? B.length - 2 : 0; o.push({ key: T.key, P: [B[j], B[j + 1], ...walkPath(B[j], B[j + 1], x, y, 0, true)] }); return o; } // une porte sans route : par les rues, depuis le relais
  return o;
}
export function apart(a, b) { // cases de a à b par les routes d'aujourd'hui
  const D = { [a]: 0 }, open = [a]; while (open.length) { open.sort((p, q) => D[q] - D[p]); const k = open.pop(); if (k === b) return D[k]; for (const [r, , to] of NODE[k] || []) { const d = D[k] + roadLen(r); if (D[to] === undefined || d < D[to]) { D[to] = d; if (!open.includes(to)) open.push(to); } } }
  return 1e9;
}
export function linkOf(q, only) { // only : [a, b] déjà choisis (partie rechargée)
  const Q = flat(ptsOf(q)), A = endsAt(Q[0], Q[1]), B = endsAt(Q[Q.length - 2], Q[Q.length - 1]); let best = null, bn = 1e9;
  for (const a of A) for (const b of B) { if (a.key === b.key || (only && (a.key !== only[0] || b.key !== only[1]))) continue; const n = (a.P.length + Q.length + b.P.length) / 2; if (n < bn) { bn = n; best = [a, b]; } }
  if (!best) return null; const [a, b] = best, path = joinPaths(a.P, Q, flip(b.P)); if (!only && apart(a.key, b.key) - path.length / 2 < NETW.link) return null;
  return { a: a.key, b: b.key, path };
}

// --- brancher, débrancher ---
function setPath(s, r, path) { PATHS[r] = path; haltsOf.reset(); if (s.wt && s.wt.soil) delete s.wt.soil[r]; }
function addLink(s, L) {
  const r = PATHS.length, inl = (k) => roadLen.inLane.at(L.path[k * 2], L.path[k * 2 + 1]), n = L.path.length / 2; let a = 0, b = 0; while (a < n && inl(a)) a++; while (b < n - a && inl(n - 1 - b)) b++;
  ROADS.push({ a: L.a, b: L.b, pts: [], cells: L.path, wide: 0, way: 1 }); roadLen.lane.push([a, b]); PATHS.push(L.path); setPath(s, r, L.path);
  (NODE[L.a] || (NODE[L.a] = [])).push([r, 1, L.b]); (NODE[L.b] || (NODE[L.b] = [])).push([r, -1, L.a]); return r;
}
export function resetNet() { // les routes de l'île, comme au premier jour : un autre monde s'installe
  G.s = null; walkPath.join([]); if (!G.on) return false; G.on = 0;
  ROADS.length = PATHS.length = NB; BASE.forEach((p, r) => { PATHS[r] = p; }); roadLen.lane.length = NB; LANES.forEach((l, r) => { roadLen.lane[r] = [...l]; });
  for (const k in NODE) { const L = NODE[k].filter((e) => e[0] < NB); NODE[k].length = 0; NODE[k].push(...L); } haltsOf.reset(); return true;
}
const walks = (s) => walkPath.join([...ROADS.filter((r) => r.way).map((r) => r.cells), ...waysOf(s).filter((q) => q.d !== undefined && q.k !== 'court').map((q) => flat(ptsOf(q)))]); // un axe neuf d'abord, de bourg à bourg : ses deux bouts tiennent au réseau
export function useNet(s) { // partie neuve ou rechargée (way_life.installWays)
  resetNet(); G.s = s; const net = (s.w && s.w.wy && s.w.wy.net) || [];
  for (const e of net) { const q = wayById(s, e[0]); if (!q) continue; G.on++; if (e[1] >= 0) { const c = shortcut(s, q, e[1]); if (c) setPath(s, e[1], c.path); } else { const l = linkOf(q, [e[2], e[3]]); addLink(s, l || { a: e[2], b: e[3], path: flat(ptsOf(q)) }); } }
  for (const [, o, , at] of net.length ? riding(s) : []) if (at() >= roadLen(o())) at(roadLen(o()) - 1); // un tracé refait plus court qu'à la dernière partie
  walks(s); return net.length;
}
const inNet = (s, id) => !!(s.w && s.w.wy && s.w.wy.net && s.w.wy.net.some((e) => e[0] === id));
useNet.has = inNet;

// Tous ceux qui suivent une route : [nom, () -> route, sens, (k) -> indice (lu, ou posé)].
function riding(s) {
  const L = [], w = s.w || {};
  for (const c of w.carts || []) { L.push(['cart', () => c.r, c.d, (v) => (v === undefined ? c.k : (c.k = v))]); if (c.kb !== undefined) L.push(['side', () => c.r, c.d, (v) => (v === undefined ? c.kb : (c.kb = v))]); }
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e) for (const a of [e.walk, e.ride]) if (a) L.push(['foot', () => a[0], a[1], (v) => (v === undefined ? a[2] : (a[2] = v))]); }
  return L;
}
// Le chemin fini q rejoint le réseau s'il y sert. Retourne 'short', 'link', 'busy' (quelqu'un est sur le bout remplacé : plus tard) ou ''.
export function enlist(s, q) {
  if (G.s !== s || q.k !== 'road' || q.d === undefined || inNet(s, q.i)) return ''; const net = s.w.wy.net || [], P = ptsOf(q);
  for (let r = 0; r < NB; r++) {
    const c = shortcut(s, q, r); if (!c || !sound(s, c.path)) continue; const M = riding(s).filter((m) => m[1]() === r); if (M.some((m) => m[3]() > c.k0 - 2 && m[3]() < c.k1 + 2)) return 'busy';
    const dn = c.path.length / 2 - roadLen(r); for (const m of M) if (m[3]() >= c.k1) m[3](m[3]() + dn);
    setPath(s, r, c.path); G.on++; (s.w.wy.net = net).push([q.i, r]); s.events.push({ t: 'way_net', id: q.i, r, k: 'short', x: P[0][0], y: P[0][1], tick: s.tick }); return 'short';
  }
  if (net.filter((e) => e[1] < 0).length >= NETW.links) return ''; const L = linkOf(q); if (!L || !sound(s, L.path)) return '';
  const r = addLink(s, L); G.on++; (s.w.wy.net = net).push([q.i, -1, L.a, L.b]); walks(s); s.events.push({ t: 'way_net', id: q.i, r, k: 'link', a: L.a, b: L.b, x: P[0][0], y: P[0][1], tick: s.tick }); return 'link';
}
export function stepNet(s) { // à l'heure (way_life.stepWays) : les chemins finis qui n'ont pas encore été essayés
  if (G.s !== s) return 0; const T = s.wt.wayTry || (s.wt.wayTry = new Set()); let n = 0; for (const q of waysOf(s)) if (q.k === 'road' && q.d !== undefined && !T.has(q.i)) { const r = enlist(s, q); if (r !== 'busy') T.add(q.i); if (r) n++; } return n;
}
export const feedNet = (s, ev) => { if (G.s === s && ev.some((e) => e.t === 'way_done' || e.t === 'way_gone')) walks(s); };

// --- les gens du coin : aller par le chemin quand il y mène ---
const BOX = new WeakMap(), boxOf = (q) => { let b = BOX.get(q); if (!b) { b = [1e9, 1e9, -1e9, -1e9]; for (const [x, y] of ptsOf(q)) { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; } BOX.set(q, b); } return b; };
export function byWay(s, x, y, gx, gy) { // cases à suivre [x, y, …] ou null
  const D = cheb(x, y, gx, gy), M = NETW.near; if (D < NETW.walk) return null; let best = null, bn = D * NETW.long;
  for (const q of waysOf(s)) {
    if (q.d === undefined || q.k === 'court') continue; const b = boxOf(q); if (x < b[0] - M || y < b[1] - M || x > b[2] + M || y > b[3] + M) continue;
    const P = ptsOf(q), pick = (u, v, top, o) => { let r = -1, m = 1e9; P.forEach((p, k) => { const a = cheb(p[0], p[1], u, v), t = a + (o < 0 ? 0 : NETW.ease * Math.abs(k - o)); if (a <= top && t < m) { m = t; r = k; } }); return r; };
    let j0 = pick(gx, gy, D - 4, -1); const i0 = j0 < 0 ? -1 : pick(x, y, M, j0); if (i0 < 0) continue; j0 = pick(gx, gy, D - 4, i0); // où l'entrée et la sortie coûtent le moins de pas
    if (Math.abs(j0 - i0) < 4) continue; const n = cheb(...P[i0], x, y) + NETW.ease * Math.abs(j0 - i0) + cheb(...P[j0], gx, gy); if (n >= bn) continue; bn = n; best = [P, i0, j0];
  }
  if (!best) return null; const [P, i0, j0] = best, F = flat(i0 < j0 ? P.slice(i0, j0 + 1) : P.slice(j0, i0 + 1)); return joinPaths([x, y], i0 < j0 ? F : flip(F)).slice(2);
}
stepPath.way = (s, x, y, gx, gy) => (waysOf(s).length ? byWay(s, x, y, gx, gy) : null);
