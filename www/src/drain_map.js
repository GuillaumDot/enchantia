// www/src/drain_map.js — Les égouts sur la grille (pur, 0 DOM ; aléa = graine) : la couche 3 du sous-sol (under.js), sous les mines. Chaque cité, bourg et village
// a son réseau, tiré de la graine et de ses bouches (drain_plan.js) ; la vieille galerie relie les quatre bouches du souterrain (under_road.js). Un bourg n'est
// tracé que lorsqu'on regarde dessous : le reste ne coûte rien, et rien ne se garde dans la sauvegarde. La grille demande ici ce qu'est une case
// (mine_map.ugOf.deep) : collisions, chemins, combat, sons et lumières marchent dans l'égout comme dans la rue.
//   drainUnit(s, id) -> { id, T, name, mouths [{ id, town, m, x, y, px, py, rot, gx, gy, sew, name }], plan (drain_plan) } ou null (ni hameau ni lieu-dit)
//   drainOf(s, id) -> { mouths [{ x, y, bx, by }], hall [X, y] } ou null          drainNear(s, id, x, y) -> la case de galerie libre sous (x, y), [X, y], ou null
//   mouthNear(s, x, y, r) -> la bouche de la rue la plus proche                    footAt(s, X, y) -> la bouche au-dessus de cette échelle
//   drainRoute(s, X0, y0, X1, y1) -> le chemin dessous, [x, y, x, y…] ou null       drainKind(s, X, y) -> genre de la case (DK), 0 : de la roche
import { hash2D } from './state.js';
import { vnoise } from './land.js';
import { SETTLEMENTS } from './settlement.js';
import { transientOf } from './climate.js';
import { ugOf } from './mine_map.js';
import { surfX, underX, depthOf, UNDER } from './under.js';
import { DK, DRAIN, drainPlan, roadPlan } from './drain_plan.js';
import { mouthsOf } from './under_road.js';
import { drainSpot, sewerWords } from './sewer.js';
import { stuffOf, stuffRoad } from './drain_props.js';

export const LAYER = 3, LOW = UNDER.EDGE - UNDER.W * UNDER.DEEP; // x < LOW : l'égout
const K = drainPlan.K, D8 = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]], PAD = 14, cheb = (a, b, x, y) => Math.max(Math.abs(a - x), Math.abs(b - y));
const FLOOR = (9 | (1 << 7) | (1 << 12) | (8 << 20)) >>> 0, EARTH = (FLOOR & ~15) | 1, WALL = ((3 << 10) | (3 << 12) | (1 << 20) | 3) >>> 0, OCC = 1 << 20;

const arteries = (s) => (s.w && s.w.zn ? mouthsOf(s) : []);
export const mouthShut = (s, q) => q.m !== undefined && !!(s.w && s.w.zn) && s.w.zn.a.ug[2 + q.m] !== undefined && s.w.zn.a.ug[2 + q.m] <= 0; // condamnée (under_road.shutMouth)
function reg(s) {
  const W = transientOf(s), zn = !!(s.w && s.w.zn); if (W.drn && W.drn.zn === zn && W.drn.g === s.grid) return W.drn;
  const L = SETTLEMENTS.map((T, id) => ({ T, id })).filter((q) => DRAIN.kinds[q.T.kind]).map(({ T, id }) => ({ id, T, x0: Math.floor(T.x - T.r - PAD), x1: Math.ceil(T.x + T.r + PAD), y0: Math.floor(T.y - T.r - PAD), y1: Math.ceil(T.y + T.r + PAD), u: undefined }));
  return (W.drn = { g: s.grid, zn, L, left: L.length, at: new Map(), neck: new Map(), solid: new Set(), road: null, rev: 0 });
}
const firm = (D, L) => { for (const o of L) if (o.solid) D.solid.add(K(o.x, o.y)); };
const add = (D, at) => { for (const [k, v] of at) { const o = D.at.get(k); if (o === undefined || o >= DK.old) D.at.set(k, v); } D.rev++; }; // l'égout d'un bourg l'emporte sur la vieille galerie qui le croise

function mouths(s, T, id) {
  const Z = DRAIN.kinds[T.kind], gap = Math.max(6, T.r * DRAIN.gap), name = sewerWords.title(T), L = arteries(s).filter((q) => q.sew && Math.hypot(q.x - T.x, q.y - T.y) <= T.r + 1).map((q) => ({ ...q, id: 'm' + q.m, town: id }));
  const tav = T.lots.find((l) => /tavern/.test(l.key || '') || l.loc === 'tavern'), a0 = (hash2D(id, 7, s.seed) >>> 0) % 628 / 100, want = tav ? [[tav.x, tav.y]] : []; for (let k = 0; k < 9; k++) want.push([T.x + Math.cos(a0 + k * 2.4) * T.r * 0.5, T.y + Math.sin(a0 + k * 2.4) * T.r * 0.5]);
  for (const [x, y] of want) { if (L.length >= Z.mouths) break; const q = drainSpot(s, T, x, y, (u, v) => L.every((o) => cheb(o.x, o.y, u, v) >= gap)); if (q) L.push({ ...q, id: `d${id}_${L.length}`, town: id, sew: true, name }); }
  return L;
}
function build(s, D, q) { // le réseau d'un bourg, à la première question posée sur lui
  D.left--; const T = q.T, M = mouths(s, T, q.id); if (!M.length) return (q.u = null);
  q.u = { id: q.id, T, name: sewerWords.title(T), mouths: M, plan: drainPlan(s.seed, { id: q.id, x: T.x, y: T.y, r: T.r, kind: T.kind }, M.map((m) => [m.x, m.y])) }; add(D, q.u.plan.at); q.u.stuff = stuffOf(q.u.plan, q.id, s.seed); firm(D, q.u.stuff); return q.u;
}
function road(s, D) { // la vieille galerie : un tronc, une branche par bouche ; un col par bouche, que des pierres peuvent fermer
  D.road = { L: [], line: [], necks: [], stuff: [] }; const A = arteries(s); if (A.length < 4) return; const at = (p, q, f) => [Math.round(p.x + (q.x - p.x) * f), Math.round(p.y + (q.y - p.y) * f)], a0 = at(A[0], A[1], 0.4), b0 = at(A[2], A[3], 0.5), a = aside(D, A, a0, b0, A.slice(0, 2)), b = aside(D, A, b0, a, A.slice(2));
  for (const q of D.L) if (q.u === undefined && A.some((m) => cheb(m.x, m.y, q.T.x, q.T.y) <= q.T.r + 2)) build(s, D, q); // d'abord leurs égouts : on sait où la galerie en sort
  const T = roadPlan(s.seed, a, b), P = A.map((m, i) => roadPlan(s.seed, [m.x, m.y], i < 2 ? a : b)); D.road.L = A; D.road.line = [T.line, ...P.map((p) => p.line)];
  for (const p of [T, ...P]) add(D, p.at); for (const m of A) D.at.set(K(m.x, m.y), DK.foot); A.forEach((m, i) => pinch(D, A, i));
  D.road.stuff = stuffRoad([T, ...P], s.seed, (x, y) => D.at.get(K(x, y)) === DK.room); firm(D, D.road.stuff);
}
function flood(D, m, shut, L) { // les cases qu'on gagne depuis l'échelle m, au plus court, le col shut fermé (case -> d'où l'on vient) ; L : on s'arrête à la première de ces échelles, .hit
  const Q = [[m.x, m.y]], S = new Map([[K(m.x, m.y), -1]]), G = L && new Set(L.map((o) => K(o.x, o.y))); for (let h = 0; h < Q.length; h++) { const [x, y] = Q[h], me = K(x, y); for (let d = 0; d < 4; d++) { const u = x + D8[d][0], v = y + D8[d][1], k = K(u, v), o = D.at.get(k); if (!o || o === DK.pool || S.has(k) || D.neck.get(k) === shut) continue; S.set(k, me); if (G && G.has(k)) { S.hit = k; return S; } Q.push([u, v]); } } return S;
}
// Le carrefour des deux bouches from : près de (x, y), hors des bourgs, à l'écart des quatre bouches (chaque branche a la place d'un col) ; ni son tronc vers `to` ni ses branches ne passent, autant que possible, sous un bourg ou une autre bouche.
function aside(D, A, [x, y], to, from) {
  const inn = (u, v) => D.L.some((o) => u > o.x0 && u < o.x1 && v > o.y0 && v < o.y1), run = (u, v, c, own) => { const l = Math.hypot(c[0] - u, c[1] - v), n = Math.ceil(l / 5); let k = 0; for (let i = 1; i < n; i++) { const a = u + (c[0] - u) * i / n, b = v + (c[1] - v) * i / n; if (inn(a, b)) k += 15; if (A.some((m) => m !== own && cheb(m.x, m.y, a, b) < 9)) k += 40; } return k; }; let best = [x, y], bc = 1e9;
  for (let r = 0; r <= 96; r += 8) for (let k = 0; k < (r ? 16 : 1); k++) { const u = Math.round(x + Math.cos(k * Math.PI / 8) * r), v = Math.round(y + Math.sin(k * Math.PI / 8) * r); if (inn(u, v) || A.some((m) => cheb(m.x, m.y, u, v) < 18)) continue; const c = r + run(u, v, to) + from.reduce((q, m) => q + run(u, v, [m.x, m.y], m), 0); if (c < bc) { bc = c; best = [u, v]; } }
  return best;
}
// Le col de la bouche i : là où des pierres la coupent des trois autres, au plus près d'elle et sans couper celles-ci entre elles. Si la galerie touche l'égout du bourg en plusieurs endroits, un éboulis à chacun.
function pinch(D, A, i) {
  const m = A[i], far = A.filter((o) => o !== m), linked = () => { const S = flood(D, far[0], i); return far.every((o) => S.has(K(o.x, o.y))); };
  for (let t = 0; t < 6; t++) {
    const S = flood(D, m, i, far), W = []; if (S.hit === undefined) return; for (let k = S.hit; k !== -1; k = S.get(k)) W.push([(k | 0) >> 16, (k << 16) >> 16]); W.reverse(); let c = null, tries = 0;
    for (const easy of [1, 0]) for (let n = 4; n < W.length - 4 && tries < 16 && !(c && c.ok); n += 2) {
      const [x, y] = W[n], mine = []; let bad = !clear(D, W[n]) || A.some((o) => cheb(o.x, o.y, x, y) < 4); for (let u = -2; u <= 2 && !bad; u++) for (let v = -2; v <= 2; v++) { const k = K(x + u, y + v), o = D.at.get(k); if (!(o >= DK.old)) continue; if (D.neck.has(k) || (easy && o === DK.room)) { bad = !!easy || o !== DK.room; if (bad) break; } if (!D.neck.has(k)) mine.push(k); }
      if (bad || !mine.length) continue; tries++; for (const k of mine) D.neck.set(k, i); const q = { x, y, mine, ok: linked() }; for (const k of mine) D.neck.delete(k); if (!c || q.ok) c = q;
    }
    if (!c) return; for (const k of c.mine) D.neck.set(k, i); D.road.necks.push({ m: i, x: c.x, y: c.y });
  }
}
const clear = (D, [x, y]) => { for (let u = -2; u <= 2; u++) for (let v = -2; v <= 2; v++) { const k = D.at.get(K(x + u, y + v)); if (k && k < DK.old) return false; } return true; };
function look(s, x, y) { // tout ce qui peut passer sous (x, y) est tracé
  const D = reg(s); if (!D.road) road(s, D); if (D.left) for (const q of D.L) if (q.u === undefined && x >= q.x0 && x <= q.x1 && y >= q.y0 && y <= q.y1) build(s, D, q); return D;
}
const shutNeck = (s, D, k) => { const m = D.neck.get(k); return m !== undefined && mouthShut(s, { m }); };

export const drainKind = (s, X, y) => (X < LOW && depthOf(X) === LAYER ? look(s, surfX(X), y).at.get(K(surfX(X), y)) || 0 : 0);
function cell(s, X, y) { const x = surfX(X), D = look(s, x, y), q = K(x, y), k = depthOf(X) === LAYER ? D.at.get(q) : 0; if (!k) return WALL; const v = k >= DK.old ? EARTH : FLOOR; return (k === DK.pool || D.solid.has(q) || shutNeck(s, D, q) ? v | OCC : v) >>> 0; }
const DROP = { [DK.run]: 0.55, [DK.pool]: 1.1 };
function floor(s, X, y) { const x = surfX(X), k = look(s, Math.round(x), Math.round(y)).at.get(K(Math.round(x), Math.round(y))); return 4 - (DROP[k] || 0) + (k >= DK.old || !k ? (vnoise(x, y, 7, 0x3d1) - 0.5) * 0.4 : 0); }
ugOf.deep = cell; ugOf.deepFloor = floor;

export function drainUnit(s, id) { const D = reg(s), q = D.L.find((o) => o.id === id); if (!q) return null; if (!D.road) road(s, D); return q.u === undefined ? build(s, D, q) : q.u; }
drainUnit.at = (s, X, y) => { const x = surfX(X); if (depthOf(X) !== LAYER) return null; for (const q of look(s, x, y).L) if (q.u && q.u.plan.at.has(K(x, y))) return q.u; return null; }; // l'égout de bourg où l'on se tient (null dans la vieille galerie)
drainUnit.reg = (s) => { const D = reg(s); if (!D.road) road(s, D); return D; };
drainUnit.shut = (s, X, y) => shutNeck(s, reg(s), K(surfX(X), y));
drainUnit.neck = (s, X, y, r = 1) => { const D = drainUnit.reg(s), x = surfX(X); return D.road.necks.find((q) => mouthShut(s, q) && cheb(q.x, q.y, x, y) <= r + 2) || null; }; // l'éboulis à portée de main
const foot = (q) => [underX(q.x, LAYER), q.y];
export function drainOf(s, id) { const U = drainUnit(s, id); return U && { mouths: U.mouths.map((q) => { const f = foot(q); return { x: q.x, y: q.y, bx: f[0], by: f[1] }; }), hall: [underX(U.plan.hall[0], LAYER), U.plan.hall[1]] }; }
drainOf.foot = foot;
export function drainNear(s, id, x, y) {
  const U = drainUnit(s, id), q = reg(s); if (!U) return null; let b = null, bd = 1e9;
  for (const [k, v] of U.plan.at) { if (v === DK.pool || v === DK.run || q.solid.has(k)) continue; const u = (k | 0) >> 16, w = (k << 16) >> 16, d = Math.hypot(u - x, w - y); if (d < bd) { bd = d; b = [u, w]; } }
  return b && [underX(b[0], LAYER), b[1]];
}
// Toutes les bouches autour de (x, y), au jour : celles des bourgs tout proches, et les quatre du souterrain.
export function mouthsNear(s, x, y, r) { const D = reg(s), L = []; if (x < UNDER.EDGE || !D) return L; for (const q of D.L) if (cheb(q.T.x, q.T.y, x, y) <= q.T.r + r) { const U = drainUnit(s, q.id); if (U) for (const m of U.mouths) if (cheb(m.x, m.y, x, y) <= r) L.push(m); } for (const m of arteries(s)) if (cheb(m.x, m.y, x, y) <= r && !L.some((o) => o.m === m.m)) L.push({ ...m, id: 'm' + m.m, town: -1 }); return L; }
export function mouthNear(s, x, y, r) { let b = null, bd = 1e9; for (const m of mouthsNear(s, x, y, r)) { const d = Math.hypot(m.x - x, m.y - y); if (d < bd && !mouthShut(s, m)) { bd = d; b = m; } } return b; }
export function footAt(s, X, y, r = 0) { if (depthOf(X) !== LAYER) return null; const x = surfX(X); look(s, x, y); return mouthsNear(s, x, y, r)[0] || null; }

export function drainRoute(s, X0, y0, X1, y1) { // en largeur, sans couper les coins : les boyaux sont étroits, une ligne droite n'y mène pas
  const D = look(s, surfX(X0), y0), x0 = surfX(X0), x1 = surfX(X1); look(s, x1, y1); const ok = (x, y) => { const k = K(x, y), v = D.at.get(k); return !!v && v !== DK.pool && !D.solid.has(k) && !shutNeck(s, D, k); }; if (!ok(x0, y0) || !ok(x1, y1)) return null;
  const from = new Map([[K(x1, y1), -1]]), Q = [[x1, y1]], goal = K(x0, y0);
  for (let h = 0; h < Q.length && !from.has(goal); h++) { const [x, y] = Q[h], me = K(x, y); for (const [dx, dy] of D8) { const k = K(x + dx, y + dy); if (from.has(k) || !ok(x + dx, y + dy) || (dx && dy && (!ok(x + dx, y) || !ok(x, y + dy)))) continue; from.set(k, me); Q.push([x + dx, y + dy]); } }
  if (!from.has(goal)) return null; const out = []; for (let k = from.get(goal); k !== -1; k = from.get(k)) out.push(underX((k | 0) >> 16, LAYER), (k << 16) >> 16); return out;
}
