// www/src/bridge_plan.js — Plan des ponts (pur) : chaque passage d'une route, d'une rue ou d'un sentier sur l'eau est un ouvrage
// décrit une seule fois (rives, axe, largeur, portée, genre), lu par le relief (hauteur du tablier), la grille (berge ou pont) et le
// rendu (gfx_bridge.js), au lieu d'être deviné trois fois. Lu sur les cases tracées : le sentier d'un autre module a donc sa passerelle
// tout seul. Genres : pas de pierres (sentier, eau étroite), passerelle de planches (sentier), pont de bois à garde-corps (route),
// pont de pierre à arches (grande route près d'une ville). Un passage qui a l'eau d'un seul côté n'est pas un pont : c'est une berge
// remblayée (quay). Construit case par case, au premier usage, une fois tout tracé.
import { TC, cellAt, hf, put } from './settle_grid.js';
import { wetAt } from './settle_land.js';
import { SETTLEMENTS, ROADS } from './settlement.js';
import { STRAIT, straitOf } from './strait.js';
import { pvpOf } from './isles.js';

export const BRIDGE = Object.freeze({ STONES: 0, PLANK: 1, WOOD: 2, STONE: 3, GRAND: 4, NAME: ['gué de pierres', 'passerelle', 'pont de bois', 'pont de pierre', 'Grand Pont'], MAX: 700, STONESPAN: 7, TOWN: 26 }); // cases d'un ouvrage au plus ; portée d'un pont de pierre ; à quelle distance d'une ville
const K = (x, y) => (x + 4096) * 8192 + (y + 4096), AT = new Map(), N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], N8 = [...N4, [1, 1], [1, -1], [-1, 1], [-1, -1]];
const way = (x, y) => { const c = cellAt(x, y); return c === TC.ROAD || c === TC.STREET; };
const open = (x, y) => cellAt(x, y) < TC.TOWN && wetAt(x, y); // eau que l'on voit : un bourg a comblé la sienne
const over = (x, y) => { if (!wetAt(x, y)) return false; if (put.bed && put.bed(x, y)) return true; for (let r = 1; r <= 2; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (Math.max(Math.abs(i), Math.abs(j)) === r && open(x + i, y + j)) return true; return false; }; // case de chemin sur une eau qu'on voit à deux pas ; au milieu d'un bourg comblé : quai plein ; le Fleuve commun, lui, ne se comble jamais
const QUAY = Object.freeze({ id: -1, quay: 1, cells: [], type: -1 }); // place ou porte sur l'eau : quai plein
let LIST = null, RD = null, next = 0;
const roadAt = (x, y) => { // la route entre deux bourgs qui passe à une case d'ici, ou null
  if (!RD) { RD = new Map(); for (const r of ROADS) if (!r.way) for (let i = 0; i < r.cells.length; i += 2) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) RD.set(K(r.cells[i] + k, r.cells[i + 1] + j), r); }
  return RD.get(K(x, y)) || null;
};

// Point (x, y) rapporté à l'axe d'un ouvrage : out.s de 0 (première rive) à 1 (l'autre), out.d = écart à l'axe (cases, signé).
function along(b, x, y, out) {
  const P = b.line, n = P.length >> 1; let best = 1e9, run = 0;
  for (let i = 0; i + 1 < n; i++) {
    const ax = P[i * 2], ay = P[i * 2 + 1], ex = P[i * 2 + 2] - ax, ey = P[i * 2 + 3] - ay, L = Math.hypot(ex, ey) || 1, t = Math.max(i ? 0 : -1, Math.min(i + 2 < n ? 1 : 2, ((x - ax) * ex + (y - ay) * ey) / (L * L))), qx = x - ax - ex * t, qy = y - ay - ey * t, d = Math.hypot(qx, qy);
    if (d < best) { best = d; out.s = (run + t * L) / b.len; out.d = (ex * qy - ey * qx) / L >= 0 ? d : -d; out.nx = -ey / L; out.ny = ex / L; }
    run += L;
  }
  return out;
}

const groups = (H) => { // têtes d'un passage : les cases sèches du chemin qui le touchent, par paquets d'un seul tenant
  const out = [], left = new Map(H.map((p) => [K(p[0], p[1]), p]));
  for (const p of H) { if (!left.delete(K(p[0], p[1]))) continue; const g = [p]; for (let h = 0; h < g.length; h++) for (const [dx, dy] of N8) { const k = K(g[h][0] + dx, g[h][1] + dy), q = left.get(k); if (q) { left.delete(k); g.push(q); } } out.push(g); }
  return out;
};
const middle = (g) => { let x = 0, y = 0; for (const p of g) { x += p[0]; y += p[1]; } x /= g.length; y /= g.length; return g.reduce((b, p) => (Math.hypot(p[0] - x, p[1] - y) < Math.hypot(b[0] - x, b[1] - y) ? p : b)); };

function thread(S, r) { // le fil de la route à travers le passage : ses cases, de la rive d'avant à celle d'après (null : elle n'y passe pas, ou en sort)
  let i = 0, best = null; const c = r.cells, n = c.length >> 1, inS = (k) => S.has(K(c[k * 2], c[k * 2 + 1]));
  while (i < n) { if (!inS(i)) { i++; continue; } let j = i; while (j + 1 < n && (inS(j + 1) || (j + 2 < n && inS(j + 2)))) j++; if (!best || j - i > best[1] - best[0]) best = [i, j]; i = j + 1; }
  if (!best || best[0] < 1 || best[1] + 1 >= n) return null;
  const P = []; for (let k = best[0] - 1; k <= best[1] + 1; k++) P.push([c[k * 2], c[k * 2 + 1]]); return P;
}
const smooth = (P) => { for (let n = 0; n < 4; n++) P = P.map((p, i) => (i && i < P.length - 1 ? [(P[i - 1][0] + p[0] * 2 + P[i + 1][0]) / 4, (P[i - 1][1] + p[1] * 2 + P[i + 1][1]) / 4] : p)); const out = []; P.forEach((p, i) => { if (!(i % 2) || i === P.length - 1) out.push(p[0], p[1]); }); return out; };
function axis(S, A, B, T) { // ligne d'une rive à l'autre : droite si toutes les cases la suivent, sinon le fil du passage, adouci
  const D = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, off = S.c.reduce((m, p) => Math.max(m, Math.abs((B[0] - A[0]) * (p[1] - A[1]) - (B[1] - A[1]) * (p[0] - A[0])) / D), 0);
  if (off <= 2.3) return [A[0], A[1], B[0], B[1]]; if (T) return smooth(T);
  const from = new Map([[K(A[0], A[1]), null]]), q = [A], end = K(B[0], B[1]);
  for (let h = 0; h < q.length && !from.has(end); h++) for (const [dx, dy] of N8) { const p = [q[h][0] + dx, q[h][1] + dy], k = K(p[0], p[1]); if (!from.has(k) && (S.has(k) || k === end)) { from.set(k, q[h]); q.push(p); } }
  let P = []; for (let p = from.has(end) ? B : q[q.length - 1]; p; p = from.get(K(p[0], p[1]))) P.unshift(p);
  return smooth(P);
}

function build(x0, y0) {
  const S = new Set([K(x0, y0)]), c = [[x0, y0]], H = new Map(); S.c = c;
  for (let h = 0; h < c.length && c.length < BRIDGE.MAX; h++) for (const [dx, dy] of N8) { const x = c[h][0] + dx, y = c[h][1] + dy, k = K(x, y); if (S.has(k) || cellAt(x, y) < TC.ROAD) continue; if (way(x, y) && over(x, y)) { S.add(k); c.push([x, y]); } else if (!dx || !dy) H.set(k, [x, y]); } // tête : chemin à sec, place, porte
  const b = { id: next++, quay: 0, type: -1, cells: c.flat(), x0, y0, x1: x0, y1: y0, line: null, len: 1, span: 0, w: 1, hl: 0, hr: 0, end: 0 };
  for (const k of S) AT.set(k, b);
  const G = groups([...H.values()]).map(middle); if (!G.length) { b.quay = 1; return b; }
  let A = G[0], B = null, D = 0; for (const p of G) for (const q of G) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d > D) { D = d; A = p; B = q; } }
  if (!B) { for (const p of c) { const d = Math.hypot(p[0] - A[0], p[1] - A[1]); if (d > D) { D = d; B = p; } } b.end = 1; } // une seule rive : un ponton, ou une rive rognée
  const rd = c.map((p) => roadAt(p[0], p[1])).find(Boolean) || null, T = rd && thread(S, rd); if (T && T.length > 2) { A = T[0]; B = T[T.length - 1]; D = Math.hypot(A[0] - B[0], A[1] - B[1]) || 1; b.end = 0; }
  b.line = axis(S, A, B, T); [b.x0, b.y0] = A; [b.x1, b.y1] = B; b.len = 0; for (let i = 2; i < b.line.length; i += 2) b.len += Math.hypot(b.line[i] - b.line[i - 2], b.line[i + 1] - b.line[i - 1]);
  const o = { s: 0, d: 0, nx: 0, ny: 0 }, seen = new Set(); let both = 0, lo = 0, hi = 0, l = 9, r = 9;
  for (const [x, y] of c) {
    along(b, x, y, o); if (o.d < lo) lo = o.d; if (o.d > hi) hi = o.d; const nx = o.nx, ny = o.ny, side = [0, 0];
    for (const e of [1, -1]) for (let m = 1; m <= 6; m++) { const X = Math.round(x + nx * m * e), Y = Math.round(y + ny * m * e); if (S.has(K(X, Y))) continue; side[e > 0 ? 0 : 1] = open(X, Y) ? 1 : 0; break; }
    both += side[0] & side[1];
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const X = x + i, Y = y + j, k = K(X, Y); if (seen.has(k) || S.has(k)) continue; seen.add(k); if (!open(X, Y)) continue; along(b, X, Y, o); if (o.s * b.len < 0.3 || (o.s - 1) * b.len > -0.3) continue; if (o.d >= 0) r = Math.min(r, o.d); else l = Math.min(l, -o.d); } // l'eau la plus proche de l'axe, de chaque côté : le tablier s'arrête avant
  }
  b.quay = both === 0 || (b.end && D < 3) ? 1 : 0; b.span = Math.max(1, Math.round(b.len - (b.end ? 0 : 1))); b.w = Math.round(hi - lo) + 1;
  b.hr = Math.max(0.45, Math.min(r - 0.16, hi + 0.5)); b.hl = Math.max(0.45, Math.min(l - 0.16, 0.5 - lo));
  if (b.quay) return b;
  const city = rd && SETTLEMENTS.some((t) => (t.plan || t.style === 'stone') && Math.hypot(t.x - b.x0, t.y - b.y0) < (t.r || 0) + BRIDGE.TOWN);
  b.type = rd ? ((city || (rd.wide && b.span <= 4 && hf(b.x0, b.y0, 0xb7) < 0.4)) && !b.end && b.span <= BRIDGE.STONESPAN && b.line.length === 4 ? BRIDGE.STONE : BRIDGE.WOOD) : b.span <= 3 && !b.end ? BRIDGE.STONES : BRIDGE.PLANK;
  b.arch = b.span > 12 || b.end || b.type === BRIDGE.STONES ? 0 : b.type === BRIDGE.STONE ? Math.min(0.7, 0.15 * b.span) : Math.min(0.3, 0.05 * b.span); // dos d'âne (m) au milieu
  return b;
}

let GP; // le Grand Pont : un seul ouvrage, connu d'avance (strait.js), droit d'une île à l'autre ; sa ligne part de la porte du fort (chaussée surélevée jusqu'à la rive)
function grand(x, y) { // le Grand Pont si (x, y) est sous lui, son parapet ou l'eau qui le borde (4 cases de l'axe), sinon null
  if (GP === undefined) {
    const s = straitOf(hf.seed), len = Math.abs(s.y1 - s.a), c = []; for (let v = s.a + s.sy; v !== s.y1; v += s.sy) for (let i = -STRAIT.HALF; i <= STRAIT.HALF; i++) if (cellAt(s.x + i, v) >= TC.ROAD && wetAt(s.x + i, v)) c.push(s.x + i, v);
    GP = { id: next++, quay: 0, type: BRIDGE.GRAND, cells: c, x0: s.x, y0: s.a, x1: s.x, y1: s.y1, line: [s.x, s.a, s.x, s.y1], len, span: s.len, w: 5, hl: 2.75, hr: 2.75, end: 0, arch: Math.min(2.5, len * 0.02), bank: Math.abs(s.y0 - s.a) }; // bank : cases de la porte du fort à la rive
  }
  return Math.abs(x - GP.x0) <= 4 && (y - GP.y0) * (GP.y1 - y) > 0 ? GP : null;
}
grand.of = () => { if (GP === undefined) grand(0, 0); return GP; };

export function bridgeAt(x, y) { // ouvrage qui porte la case (quay = 1 : berge remblayée, pas un pont), ou null
  const k = K(x, y), v = AT.get(k); if (v !== undefined) return v;
  const c = cellAt(x, y), wet = c >= TC.ROAD && wetAt(x, y); if (!wet) { if (c >= TC.ROAD) AT.set(k, null); return null; }
  const g = grand(x, y); if (g && Math.abs(x - g.x0) <= STRAIT.HALF && way(x, y)) { AT.set(k, g); return g; }
  if (!way(x, y) || !over(x, y)) { AT.set(k, QUAY); return QUAY; }
  return build(x, y);
}
bridgeAt.along = along; bridgeAt.open = open; bridgeAt.grand = grand;
export function bridgesOf() { // tous les ouvrages du monde, berges comprises : [{ id, x0, y0, x1, y1, line, len, span, w, hl, hr, type, quay, end, arch, cells: [x, y, …] }]
  if (LIST) return LIST; const S = new Set([grand.of()]), p = pvpOf(hf.seed);
  for (const [cx, cy, r] of [[0, 0, 600], [p.cx, p.cy, 360]]) for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if (cellAt(x, y) >= TC.ROAD) { const b = bridgeAt(x, y); if (b && b !== QUAY) S.add(b); } // les deux îles
  return (LIST = [...S]);
}
