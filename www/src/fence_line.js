// www/src/fence_line.js — Clôtures, murets et enclos tracés, à la Tiny Glade (pur : settle_grid + settle_land). Une clôture n'est
// plus une suite de pièces de 4 m posées au jugé : c'est un tracé (t.fences) que chaque motif dessine (champ, pâture, verger,
// cimetière, basse-cour, jardin, enclos d'auberge), puis que fitFences ajuste au pays une fois routes et sentiers posés :
//   - poteaux à pas égal sur chaque côté, un poteau à chaque coin (les pans se rejoignent, aucun trou dans les angles) ;
//   - là où passe une route, une rue, une place, une porte ou un sentier, la clôture s'arrête sur deux poteaux de barrière (on ne
//     dessine jamais une clôture en travers d'un chemin) ; elle ne mord ni une maison, ni un rempart, ni l'eau (elle s'arrête à la rive) ;
//   - l'entrée voulue par le motif (gate) garde ses deux poteaux et son battant ouvert.
// Sortie : run.q = [x, y, f, …] poteaux (f : 1 lisse vers le poteau suivant, 2 poteau de barrière), run.leaf = [hx, hy, ax, ay] battant
// (charnière, autre poteau). Les cases sous les lisses sont pleines (town_solid.js), lues par fenceAt (grimpe : climb_site.js).
// Trois familles (run.k) : bois, pierre, haie vive ('hedge' : buissons serrés, gfx_garden.js), toutes bloquantes ; run.garden : jardin clos.
// Rendu : gfx_fence.js (bois : poteaux et lisses posés sur le relief ; pierre : pans de muret ruin_wall_01 ajustés à chaque travée).
import { TC, cellAt } from './settle_grid.js';
import { probe } from './settle_land.js';

export const FENCE = Object.freeze({ STEP: { wood: 1.05, stone: 1.75, hedge: 1.05 }, LEN: { fence_wood: 2.07, ruin_wall_01: 2.13 }, GAP: 2.4 }); // pas entre poteaux (cases) ; longueur des modèles (m) ; ouverture max d'une barrière
const KEY = (x, y) => (x + 4096) * 8192 + (y + 4096), CELLS = new Map();
const path = (c) => c >= TC.ROAD; // route, rue, place, porte de rempart : on passe
const bad = (c) => c === TC.LOT || c === TC.WALL || path(c);

// Tracé d'une clôture : pts = [[x, y], …] (cases, fractions permises) ; k 'wood' | 'stone' | 'hedge' ; gate : entrée entre le dernier et le
// premier poteau (battant ouvert) ; loop : tracé fermé.
export function fenceRun(t, pts, k = 'wood', gate = 0, loop = 0) {
  if (k === 'wood' && t.fk) k = t.fk; // le pays clôt de haies ou de pierre sèche (settle_style.js)
  const run = { k, p: pts.flatMap((q) => [q[0], q[1]]), gate: gate ? 1 : 0, loop: loop ? 1 : 0, q: null, leaf: null };
  (t.fences || (t.fences = [])).push(run); return run;
}
// Ancienne pièce posée (centre, rot de rendu, échelle) -> tracé droit de même emprise (le modèle s'étend le long de son x local).
fenceRun.piece = (t, x, y, rot, sx, k = 'wood') => {
  const L = (k === 'stone' ? FENCE.LEN.ruin_wall_01 : FENCE.LEN.fence_wood) * sx / 4, ux = Math.cos(rot) * L, uy = -Math.sin(rot) * L;
  return fenceRun(t, [[x - ux, y - uy], [x + ux, y + uy]], k);
};
// Rectangle (demi-côtés W en travers, D le long de l'axe (dx, dy)) ; gate : entrée de 2 cases au milieu du côté -D (vers le bourg).
fenceRun.rect = (t, s, W, D, gate, k = 'wood') => {
  const P = (v, u) => [s.x + s.dx * v - s.dy * u, s.y + s.dy * v + s.dx * u];
  return gate ? fenceRun(t, [P(-D, 1), P(-D, W), P(D, W), P(D, -W), P(-D, -W), P(-D, -1)], k, 1) : fenceRun(t, [P(-D, W), P(D, W), P(D, -W), P(-D, -W)], k, 0, 1);
};

function posts(run) { // poteaux à pas égal sur chaque côté, coins compris
  const p = run.p, n = p.length >> 1, out = [], step = FENCE.STEP[run.k] || 1, m = run.loop ? n : n - 1;
  for (let i = 0; i < m; i++) {
    const x0 = p[i * 2], y0 = p[i * 2 + 1], j = (i + 1) % n, x1 = p[j * 2], y1 = p[j * 2 + 1], k = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / step));
    for (let s = 0; s < k; s++) out.push(x0 + (x1 - x0) * s / k, y0 + (y1 - y0) * s / k);
  }
  if (!run.loop) out.push(p[(n - 1) * 2], p[(n - 1) * 2 + 1]);
  return out;
}

// Ce qui coupe le pan de a à b : 0 rien, 1 un chemin (barrière), 2 maison, rempart ou eau (la clôture s'arrête).
function cut(ax, ay, bx, by, wet) {
  const l = Math.hypot(bx - ax, by - ay), n = Math.max(2, Math.ceil(l / 0.2)); let r = 0;
  for (let i = 0; i <= n; i++) {
    const x = Math.round(ax + (bx - ax) * i / n), y = Math.round(ay + (by - ay) * i / n), c = cellAt(x, y);
    if (path(c)) r = 1; else if (bad(c) || wet(x, y)) return 2;
  }
  return r;
}

// Ajuste chaque tracé au pays, une fois routes, sentiers et motifs posés (settlement.js). townWet(x, y) : eau posée par les motifs
// (settle_feat.townWet) ; l'eau naturelle est lue ici (settle_land.probe : lac, mer, rivière, mares du marais et de la tourbière).
export function fitFences(places, townWet) {
  const wet = (x, y) => townWet(x, y) === 1 || probe(x, y).wet > 0;
  CELLS.clear();
  for (const t of places) for (const run of t.fences || []) {
    const P = posts(run), n = P.length >> 1, st = new Uint8Array(n), f = new Uint8Array(n), m = run.loop ? n : n - 1, ok = (i) => !st[i];
    for (let i = 0; i < n; i++) { const x = Math.round(P[i * 2]), y = Math.round(P[i * 2 + 1]), c = cellAt(x, y); st[i] = path(c) ? 1 : bad(c) || wet(x, y) ? 2 : 0; } // 1 : poteau sur un chemin
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % n, c = ok(i) && ok(j) ? cut(P[i * 2], P[i * 2 + 1], P[j * 2], P[j * 2 + 1], wet) : st[i] === 1 || st[j] === 1 ? 1 : 2;
      if (!c) f[i] |= 1; else if (c === 1) { f[i] |= 2; f[j] |= 2; } // un chemin passe : la clôture s'arrête sur deux poteaux de barrière
    }
    if (run.gate && ok(0) && ok(n - 1) && Math.hypot(P[0] - P[n * 2 - 2], P[1] - P[n * 2 - 1]) <= FENCE.GAP) { f[0] |= 2; f[n - 1] |= 2; run.leaf = [P[0], P[1], P[n * 2 - 2], P[n * 2 - 1]]; }
    const q = [];
    for (let i = 0; i < n; i++) { const prev = run.loop ? f[(i + n - 1) % n] & 1 : i && f[i - 1] & 1; if (ok(i) && (f[i] & 3 || prev)) q.push(P[i * 2], P[i * 2 + 1], f[i] & 3); }
    for (let i = 0; i < q.length; i += 3) if (q[i + 2] & 1) { const j = i + 3 < q.length ? i + 3 : 0; mark(q[i], q[i + 1], q[j], q[j + 1], run); } // cases sous les lisses
    run.q = q; if (run.leaf) for (const [x, y] of gateWay(run.leaf, (x, y) => CELLS.has(KEY(x, y)))) if (CELLS.get(KEY(x, y)) === run) CELLS.delete(KEY(x, y));
  }
  for (const t of places) if (t.fences) t.fences = t.fences.filter((r) => { for (let i = 2; i < r.q.length; i += 3) if (r.q[i] & 1) return true; return false; }); // un tracé dont il ne reste aucune travée n'est pas une clôture
  WET = wet;
}
let WET = () => false;

// Un champ que sa clôture, une maison et le rempart ferment de tous côtés : personne n'y entrerait jamais. On ouvre deux travées, au plus près
// du bourg, là où le pas mène dehors ; deux poteaux de barrière en gardent l'entrée.
// full(x, y) : ce que les maisons et les objets ferment déjà (town_solid.js, qui l'appelle avant de poser les clôtures).
fitFences.unlock = (t, fm, full) => {
  const far = Math.max(fm.w || 6, fm.dp || 6) + 7, x0 = Math.round(fm.x), y0 = Math.round(fm.y), shut = (x, y) => { const c = cellAt(x, y); return CELLS.has(KEY(x, y)) || c === TC.WALL || full(x, y) || WET(x, y); };
  const flood = () => { const seen = new Set([KEY(x0, y0)]), q = [[x0, y0]]; for (let h = 0; h < q.length; h++) { const [x, y] = q[h]; if (Math.max(Math.abs(x - x0), Math.abs(y - y0)) >= far) return null; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = KEY(x + a, y + b); if (!seen.has(k) && !shut(x + a, y + b)) { seen.add(k); q.push([x + a, y + b]); } } } return seen; };
  let inside = shut(x0, y0) ? null : flood(); if (!inside) return;
  const L = []; for (const run of t.fences) for (let i = 0; i < run.q.length; i += 3) if (run.q[i + 2] & 1) L.push({ run, i, d: Math.hypot(run.q[i] - t.x, run.q[i + 1] - t.y) + (Math.hypot(run.q[i] - x0, run.q[i + 1] - y0) > far ? 999 : 0) });
  for (const { run, i, d } of L.sort((a, b) => a.d - b.d)) {
    if (d >= 999) return; const q = run.q, was = q.slice(), n = q.length, j = (i + 3) % n, k = (i + 6) % n, two = q[j + 2] & 1; if (!run.loop && i + 3 >= n) continue;
    q[i + 2] = 2; q[j + 2] = two ? 0 : q[j + 2] | 2; if (two) q[k + 2] |= 2; redo(t, run); inside = flood(); if (!inside) { if (two) q.splice(j, 3); return; } // le poteau du milieu s'en va
    for (let a = 0; a < n; a++) q[a] = was[a]; redo(t, run);
  }
};
function redo(t, run) { // les cases sous les lisses de ce tracé, refaites (celles d'un voisin qui le croise restent)
  for (const [k, r] of CELLS) if (r === run) CELLS.delete(k);
  for (const r of t.fences) if (r === run) for (let i = 0; i < r.q.length; i += 3) if (r.q[i + 2] & 1) { const j = i + 3 < r.q.length ? i + 3 : 0; mark(r.q[i], r.q[i + 1], r.q[j], r.q[j + 1], r); }
  if (run.leaf) for (const [x, y] of gateWay(run.leaf, (x, y) => CELLS.has(KEY(x, y)))) if (CELLS.get(KEY(x, y)) === run) CELLS.delete(KEY(x, y));
}

function mark(ax, ay, bx, by, run) {
  const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.2));
  for (let i = 0; i <= n; i++) { const x = Math.round(ax + (bx - ax) * i / n), y = Math.round(ay + (by - ay) * i / n); if (!path(cellAt(x, y))) CELLS.set(KEY(x, y), run); }
}

// L'entrée d'un enclos posé de biais : arrondies à la case, ses deux poteaux se touchaient et fermaient le pas, battant pourtant ouvert.
// Rend les cases à libérer pour passer d'un côté à l'autre sans couper de coin ([] : on passe déjà) ; leaf : battant ; shut(x, y) : case fermée.
function gateWay(leaf, shut) {
  const [hx, hy, ax, ay] = leaf, l = Math.hypot(ax - hx, ay - hy) || 1, nx = (hy - ay) / l, ny = (ax - hx) / l, mx = (hx + ax) / 2, my = (hy + ay) / 2, way = [];
  for (let i = -6; i <= 6; i++) { const x = Math.round(mx + nx * i * 0.2), y = Math.round(my + ny * i * 0.2), p = way[way.length - 1]; if (p && p[0] === x && p[1] === y) continue; if (p && p[0] !== x && p[1] !== y) way.push([x, p[1]]); way.push([x, y]); }
  const [bx, by] = way[way.length - 1], q = way.slice(0, 1), seen = new Set(q.map(String)); // passe-t-on déjà, sans s'éloigner de plus de 2 cases ?
  for (let h = 0; h < q.length; h++) { const [x, y] = q[h]; if (shut(x, y)) continue; if (x === bx && y === by) return []; for (const c of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (Math.max(Math.abs(c[0] - mx), Math.abs(c[1] - my)) <= 2.5 && !seen.has(String(c))) { seen.add(String(c)); q.push(c); } }
  return way.filter(([x, y]) => shut(x, y));
}
fitFences.way = gateWay;

// Tracé ajusté qui passe sur la case (x, y), ou null.
export function fenceAt(x, y) { return CELLS.get(KEY(x, y)) || null; }
fenceAt.cells = () => [...CELLS.keys()].map((k) => [Math.floor(k / 8192) - 4096, (k % 8192) - 4096]); // pour town_solid.js et les outils
