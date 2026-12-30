// www/src/rivieres.js — Le réseau des cours d'eau, tiré du relief lui-même (pur ; génération 2 du terrain, land.landAt.gen). L'eau naît sur les
// hauteurs, descend toujours, rejoint un autre cours, un lac, le Fleuve commun ou la mer. Avant (génération 1, gardée pour les parties en cours), un ruisseau
// était la ligne de niveau d'un bruit : il commençait et finissait nulle part, tournait en rond, remontait les pentes et taillait des ravins à sec.
// Par île, une fois par graine (~0,1 s) : des points tous les CELL cases (déplacés par un bruit lent : les méandres), inondés du plus bas au plus haut
// depuis les eaux (« priority flood ») : chacun sait vers quel voisin il s'écoule, donc combien de pays il draine. Au-delà de DRAIN points, c'est un
// ruisseau ; il s'élargit à chaque affluent. Son lit suit le sol sans jamais remonter vers l'aval, dans une vallée d'autant plus large qu'elle est profonde.
//   riverOf(seed, pv)           réseau gardé (pv : 0 île PvE, 1 île PvP) : { n cours, runs [{ a, b, to }] (points a..b de la source au débouché ; to : point du cours rejoint,
//                               -1 lac ou mer, -2 le Fleuve), X, Y, W demi-largeur, E niveau du lit (élévation de land.elev), V largeur du versant }
//   riverAt(seed, x, y, out)    out.d distance à l'axe le plus proche (cases ; 1e9 : loin), out.w demi-largeur, out.e niveau du lit, out.v largeur du versant
//   riverAt.near(seed, x, y)    la dalle de la case touche-t-elle une vallée ?   riverAt.cut(h)  la hauteur h de la dernière case lue, creusée par les cours voisins
import { fleuveOf, fleuveAt } from './fleuve.js';
import { pvpOf } from './isles.js';
export const RIVER = Object.freeze({
  CELL: 8, BEND: 8, // maille du réseau ; déplacement des points (cases) : méandres
  DRAIN: 26, MIN: 5, // points drainés pour faire un ruisseau (26 x 64 cases) ; longueur minimale (points)
  W: [0.8, 0.085, 2.7], // demi-largeur : à la source, par racine de point drainé, au plus
  LOW: 0.206, DIG: 0.022, // lit en plaine (juste au-dessus des lacs, comme le Fleuve) ; creusement minimal sous le pays
  V: [6, 34, 15], // largeur du versant : au moins, par unité de profondeur, au plus
  ASH: 64, // le plateau de cendres au coeur de l'île PvP (cases) : ni source ni cours
  BANK: 9, HOME: 0.22 // berge humide (cases) ; détour autour des emplacements de principe des bourgs
});
const R = RIVER, CB = 4, TILE = 16, sm = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), OUT2 = 520 * 520; // au-delà de ce rayon, plus de terre PvE ; la terre PvP commence à 536 cases de l'origine

const NETS = [new Map(), new Map()]; let LS = -1, LN = [null, null]; // réseaux gardés par île et par graine ; LS : la dernière graine lue
export function riverOf(seed, pv = 0) {
  seed >>>= 0; if (seed !== LS) { LS = seed; LN = [NETS[0].get(seed) || null, NETS[1].get(seed) || null]; }
  if (LN[pv]) return LN[pv];
  if (!riverOf.ground) throw new Error('rivieres.js : land.js n\'est pas chargé');
  const M = NETS[pv], f = build(seed, pv, riverOf.ground); if (M.size > 31) M.clear(); M.set(seed, f);
  if (LS !== seed) { LS = seed; LN = [NETS[0].get(seed) || null, NETS[1].get(seed) || null]; } return (LN[pv] = f);
}
riverOf.ground = null; // { sol(seed, x, y) -> { e, lo } le terrain avec le Fleuve et sans les cours d'eau, noise(x, y, pas, graine) 0..1 } : posé par land.js

// Du plus bas au plus haut depuis les eaux : to[k] voisin aval, order l'ordre d'inondation (l'aval d'abord).
const D8 = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];
function flood(z, out, n) {
  const N = n * n, to = new Int32Array(N).fill(-1), lv = new Float64Array(N), done = new Uint8Array(N), order = [], H = [], less = (a, b) => lv[a] < lv[b] || (lv[a] === lv[b] && a < b);
  const push = (k) => { let i = H.length; H.push(k); while (i) { const p = (i - 1) >> 1; if (!less(k, H[p])) break; H[i] = H[p]; i = p; } H[i] = k; };
  const pop = () => { const t = H[0], k = H.pop(), m = H.length; if (m) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= m) break; if (c + 1 < m && less(H[c + 1], H[c])) c++; if (!less(H[c], k)) break; H[i] = H[c]; i = c; } H[i] = k; } return t; };
  for (let k = 0; k < N; k++) if (out[k]) { lv[k] = z[k]; done[k] = 1; push(k); }
  while (H.length) {
    const k = pop(), i = k % n, j = (k / n) | 0; order.push(k);
    for (const [a, b] of D8) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= n || y >= n) continue; const q = y * n + x; if (done[q]) continue; done[q] = 1; to[q] = k; lv[q] = Math.max(z[q] + (a && b ? 0.004 : 0), lv[k] + 1e-5); push(q); }
  }
  return { to, order };
}

function build(seed, pv, G) {
  const p = pvpOf(seed), cx = pv ? p.cx : 0, cy = pv ? p.cy : 0, HALF = pv ? 384 : 512, n = (HALF * 2) / R.CELL + 1, N = n * n, homes = pv ? [] : fleuveAt.homes, F = {};
  const PX = new Float64Array(N), PY = new Float64Array(N), z = new Float64Array(N), out = new Uint8Array(N); // out : 1 lac ou mer, 2 le Fleuve
  for (let k = 0; k < N; k++) {
    const x0 = cx - HALF + (k % n) * R.CELL, y0 = cy - HALF + ((k / n) | 0) * R.CELL, x = PX[k] = x0 + (G.noise(x0, y0, 27, seed ^ 0x71f1) - 0.5) * 2 * R.BEND, y = PY[k] = y0 + (G.noise(x0, y0, 27, seed ^ 0x3b0d) - 0.5) * 2 * R.BEND;
    const g = G.sol(seed, x, y), f = pv ? null : fleuveAt(seed, x, y, F); let h = g.e * 0.4 + g.lo * 0.6;
    if (f && f.d < 7.5) { out[k] = 2; h = f.e; } else if (g.e < 0.2) { out[k] = 1; h = 0.2; }
    else if (pv) h += R.HOME * Math.max(0, Math.min(1, (R.ASH + 12 - Math.hypot(x - cx, y - cy)) / 12));
    else for (let i = 0; i < homes.length; i += 3) { const d = Math.hypot(x - homes[i], y - homes[i + 1]) - homes[i + 2]; if (d < 12) h += R.HOME * Math.min(1, 1 - d / 12); }
    z[k] = h;
  }
  const { to, order } = flood(z, out, n), acc = new Float64Array(N), up = new Int32Array(N).fill(-1); // up : l'affluent principal
  for (let o = order.length - 1; o >= 0; o--) { const k = order[o]; if (out[k]) continue; if (!pv || Math.hypot(PX[k] - cx, PY[k] - cy) > R.ASH) acc[k] += 1; const q = to[k]; acc[q] += acc[k]; if (!out[q] && acc[k] >= R.DRAIN && (up[q] < 0 || acc[k] > acc[up[q]])) up[q] = k; }
  // Cours, de l'aval vers l'amont : le principal d'abord, puis ses affluents, qui finissent sur un de ses points.
  const at0 = new Int32Array(N).fill(-1), runs = [], X = [], Y = [], A = [], flp = pv ? [] : fleuveOf(seed).pts;
  for (const k0 of order) {
    if (out[k0] || acc[k0] < R.DRAIN || at0[k0] >= 0) continue; const C = [k0]; while (up[C[C.length - 1]] >= 0) C.push(up[C[C.length - 1]]);
    const q = to[k0]; if (C.length < (out[q] ? R.MIN - 1 : R.MIN) || (!out[q] && at0[q] < 0)) continue;
    let ex = PX[q], ey = PY[q], join = out[q] ? -out[q] : at0[q];
    if (join === -2) { let b = 1e18; for (const w of flp) { const d = (w[0] - PX[k0]) ** 2 + (w[1] - PY[k0]) ** 2; if (d < b) { b = d; ex = w[0]; ey = w[1]; } } } else if (join >= 0) { ex = X[join]; ey = Y[join]; }
    let L = [[ex, ey], ...C.map((k) => [PX[k], PY[k]])]; // du débouché à la source, adouci : ni angle droit ni escalier de la maille
    for (let t = 0; t < 2; t++) L = L.map((c, i) => (i && i < L.length - 1 ? [(L[i - 1][0] + c[0] * 2 + L[i + 1][0]) / 4, (L[i - 1][1] + c[1] * 2 + L[i + 1][1]) / 4] : c));
    const a = X.length, m = L.length - 1; // rangé de la source au débouché, deux points par maille (Catmull-Rom)
    for (let i = m; i >= 0; i--) {
      const c = L[i]; X.push(c[0]); Y.push(c[1]); A.push(i ? acc[C[i - 1]] : acc[k0]); if (i) at0[C[i - 1]] = X.length - 1;
      if (i) { const d = L[i - 1], b = L[Math.min(m, i + 1)], e = L[Math.max(0, i - 2)]; X.push((9 * (c[0] + d[0]) - b[0] - e[0]) / 16); Y.push((9 * (c[1] + d[1]) - b[1] - e[1]) / 16); A.push(acc[C[i - 1]]); }
    }
    runs.push({ a, b: X.length - 1, to: join });
  }
  const T = X.length, W = new Float64Array(T), E = new Float64Array(T), V = new Float64Array(T), sol = new Float64Array(T), cap = new Float64Array(T).fill(9), s0 = Math.sqrt(R.DRAIN);
  for (const r of runs) for (let i = r.a; i <= r.b; i++) { // demi-largeur, sol le plus bas en travers du lit
    const a = Math.max(r.a, i - 1), b = Math.min(r.b, i + 1), l = Math.hypot(X[b] - X[a], Y[b] - Y[a]) || 1, nx = -(Y[b] - Y[a]) / l * 3, ny = (X[b] - X[a]) / l * 3;
    W[i] = Math.min(R.W[2], R.W[0] + (Math.sqrt(A[i]) - s0) * R.W[1]); const g = G.sol(seed, X[i], Y[i]).lo; sol[i] = g;
    cap[i] = Math.min(G.sol(seed, X[i], Y[i]).e, g, G.sol(seed, X[i] + nx, Y[i] + ny).e + 0.012, G.sol(seed, X[i] - nx, Y[i] - ny).e + 0.012) - R.DIG;
  }
  const floor = (r) => { let q = r; while (q.to >= 0) q = runs.find((o) => o.a <= q.to && o.b >= q.to); return q.to === -2 ? Math.max(R.LOW, fleuveAt(seed, X[q.b], Y[q.b], F).e) : R.LOW; };
  for (let c = runs.length - 1; c >= 0; c--) { const r = runs[c]; let lo = 9; r.low = floor(r); for (let i = r.a; i <= r.b; i++) { lo = Math.min(lo, cap[i]); E[i] = Math.max(r.low, lo); } if (r.to >= 0) cap[r.to] = Math.min(cap[r.to], E[r.b]); } // affluents d'abord : leur eau ne remonte pas en entrant dans le cours principal
  for (const r of runs) { // la pente s'étale, puis l'affluent finit au niveau de l'eau qu'il rejoint
    const S = E.slice(r.a, r.b + 1), m = S.length, end = r.to >= 0 ? E[r.to] : r.low;
    for (let i = 0; i < m; i++) { let s = 0, c = 0; for (let j = Math.max(0, i - 3); j <= Math.min(m - 1, i + 3); j++) { s += S[j]; c++; } E[r.a + i] = Math.min(S[i], s / c); }
    const k = Math.min(5, m - 1), h = E[r.b - k]; for (let i = 0; i <= k; i++) E[r.b - k + i] = Math.min(E[r.b - k + i], h + (end - h) * sm(0, 1, i / k));
    for (let i = r.a; i <= r.b; i++) V[i] = clamp(R.V[0] + W[i] + (sol[i] - E[i]) * R.V[1], R.V[0], R.V[2]);
  }
  return index({ seed, pv, n: runs.length, runs, X: Float64Array.from(X), Y: Float64Array.from(Y), W, E, V, ox: cx - HALF - 32, oy: cy - HALF - 32, m: (HALF * 2 + 64) >> CB });
}
// Dalles de 16 cases : les biefs dont le versant ou la berge en atteint une case.
function index(f) {
  const { X, Y, W, V, m } = f, seg = [], cell = new Map(); f.R2 = new Float64Array(X.length);
  for (const r of f.runs) for (let i = r.a; i < r.b; i++) seg.push(i);
  for (const i of seg) {
    const q = Math.max(W[i] + Math.max(V[i], R.BANK), W[i + 1] + Math.max(V[i + 1], R.BANK)); f.R2[i] = q * q;
    const x0 = Math.min(X[i], X[i + 1]) - q - f.ox, x1 = Math.max(X[i], X[i + 1]) + q - f.ox, y0 = Math.min(Y[i], Y[i + 1]) - q - f.oy, y1 = Math.max(Y[i], Y[i + 1]) + q - f.oy;
    for (let cy = Math.max(0, y0 >> CB); cy <= Math.min(m - 1, y1 >> CB); cy++) for (let cx = Math.max(0, x0 >> CB); cx <= Math.min(m - 1, x1 >> CB); cx++) {
      const mx = f.ox + cx * TILE + 8, my = f.oy + cy * TILE + 8, ex = X[i + 1] - X[i], ey = Y[i + 1] - Y[i], u = clamp(((mx - X[i]) * ex + (my - Y[i]) * ey) / (ex * ex + ey * ey || 1), 0, 1);
      if (Math.hypot(mx - X[i] - ex * u, my - Y[i] - ey * u) - 11.4 > q) continue; const k = cy * m + cx; (cell.get(k) || cell.set(k, []).get(k)).push(i);
    }
  }
  f.at = new Int32Array(m * m); const list = [0]; for (const [k, l] of cell) { f.at[k] = list.length; list.push(l.length, ...l); } f.list = Int32Array.from(list); return Object.freeze(f);
}

const SD = new Float64Array(64), SW = new Float64Array(64), SV = new Float64Array(64), SE = new Float64Array(64); let SN = 0, NE = 0, NK = 1, NB = 0; // cours à portée de la case : distance, demi-largeur, versant, niveau ; N* : le plus proche
const slab = (seed, x, y) => { const pv = x * x + y * y < OUT2 ? 0 : 1, f = seed === LS && LN[pv] ? LN[pv] : riverOf(seed, pv), cx = (x - f.ox) >> CB, cy = (y - f.oy) >> CB; NET = f; return cx >= 0 && cy >= 0 && cx < f.m && cy < f.m ? f.at[cy * f.m + cx] : 0; };
let NET = null;
export function riverAt(seed, x, y, out = {}) {
  SN = 0; if (out.d !== 1e9) { out.d = 1e9; out.w = out.e = out.v = 0; }
  const o = slab(seed >>> 0, x, y); if (!o) return out;
  const f = NET, L = f.list, X = f.X, Y = f.Y; let bd = 1e18, b = -1;
  for (let q = o + 1, end = o + L[o]; q <= end && SN < 64; q++) {
    const i = L[q], ex = X[i + 1] - X[i], ey = Y[i + 1] - Y[i], px = x - X[i], py = y - Y[i]; let u = (px * ex + py * ey) / (ex * ex + ey * ey || 1); u = u < 0 ? 0 : u > 1 ? 1 : u;
    const dx = px - ex * u, dy = py - ey * u, d2 = dx * dx + dy * dy; if (d2 >= f.R2[i]) continue;
    const d = Math.sqrt(d2), w = f.W[i] + (f.W[i + 1] - f.W[i]) * u; SD[SN] = d; SW[SN] = w; SV[SN] = f.V[i] + (f.V[i + 1] - f.V[i]) * u; SE[SN] = f.E[i] + (f.E[i + 1] - f.E[i]) * u;
    if (d - w < bd) { bd = d - w; b = SN; } SN++;
  }
  if (b < 0) return out;
  out.d = SD[b]; out.w = SW[b]; out.e = NE = SE[b]; out.v = SV[b]; NK = sm(0, SV[b], bd); NB = sm(0, 3, bd); return out;
}
riverAt.near = (seed, x, y) => slab(seed >>> 0, x, y) !== 0;
riverAt.cut = (h) => { // au ras de l'eau, le cours le plus proche seul (la nappe reste plane) ; plus haut, le plus creusé des versants : aucune marche entre deux boucles
  const own = NE + (h - NE) * NK; if (SN < 2 || NB <= 0) return own; let dn = 0, up = 0;
  for (let q = 0; q < SN; q++) { const g = (h - SE[q]) * (1 - sm(SW[q], SW[q] + SV[q], SD[q])); if (g > dn) dn = g; else if (g < up) up = g; }
  return own + (h - dn - up - own) * NB;
};
