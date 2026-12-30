// www/src/fleuve.js — Le Fleuve commun de l'île PvE (pur, ZÉRO import : land.js le lit à chaque case). Une seule courbe par graine : source
// dans les hauteurs de la Z5, vallée à travers Z4, Z3, Z2, passage en Z1 à 25-60 cases de l'origine, puis Z2, Z3, Z4, Z5 de l'autre
// côté jusqu'à la mer (estuaire). Ni la source ni l'embouchure ne regardent l'île PvP (plus de 40° d'écart) : le grand pont a sa place.
//   fleuveOf(seed)              tracé gardé : { pts [[x, y], …] tous les 5 cases de la source à la mer, len (cases), src et mouth { x, y },
//                               kt : abscisse t où commence chaque bief (10 bornes, 0 … 1), flips : points de l'axe hors de la zone du bief }
//   fleuveAt(seed, x, y, out)   out.d distance à l'axe (cases ; 1e9 à plus de RANGE), out.w demi-largeur du chenal, out.t 0 source … 1
//                               embouchure, out.k bief 0..8 (Z5 source, Z4, Z3, Z2, Z1, Z2', Z3', Z4', Z5' estuaire), out.e niveau du lit
//                               (élévation de land.elev, ne remonte jamais vers l'aval), out.v largeur du versant (berge douce ou gorge ; la case est dans la vallée si d < w + v), out.s la rive (1 ou -1)
//   fleuveAt.near(seed, x, y)   la dalle de la case touche-t-elle le fleuve ? (faux : il est à plus de RANGE cases)
//   fleuveAt.cut(h)             la hauteur h de la case lue au dernier appel, creusée (ou comblée, dans un lac) par tous les biefs dont le versant
//                               l'atteint : dans une boucle, deux biefs se la partagent, et ne prendre que le plus proche taillait une marche entre eux
//   fleuveAt.reaches            9 biefs ; fleuveAt.zone[k] : zone du bief k
// Le chenal (d < w) est une eau vive profonde : code 2 aux bits 17-19 de la case (grid.js), elle gèle l'hiver et n'a pas de gué.
// Tracé : NC courbes candidates tirées de la graine (direction, côté du passage, méandres), notées sur ce qu'elles traversent : zones
// dans l'ordre, loin des emplacements de principe des bourgs (HOMES, recopiés de settlement.js, un test les compare), peu de lacs, le
// moins de terre à creuser. land.js prête son terrain brut une fois pour toutes (fleuveOf.ground) : ce module reste sans import.
// Loin du fleuve : une lecture dans une grille de dalles de 16 cases, rien d'autre (land.elev appelle fleuveAt des millions de fois).
export const FLEUVE = Object.freeze({
  RANGE: 40, // distance à l'axe au-delà de laquelle la case est « loin »
  NEAR: 25, FAR: 60, // passage en Z1 : distance à l'origine (cases)
  AWAY: 40, // écart minimal (degrés) de la source et de l'embouchure avec la direction de l'île PvP
  W: [1.25, 2.1, 3.25, 5.4], // demi-largeur : source, entrée de la Z2, Z1, embouchure (chenal de 2-3, 4, 6-7 puis 10-12 cases)
  LOW: 0.206, // lit en plaine : juste au-dessus de l'eau des lacs et de la mer (0,2) : un chenal ne se confond pas avec un lac
  SPAN: 22 // largeur maximale d'un versant de la vallée
});
// SALT : choisi sur 60 essais, celui qui déplace le moins de bourgs et de lieux des graines 7, 5, 4242, 99 et 123 (les changer refait les pays).
const SALT = 0x517e, NC = 112, STEP = 5, HALF = 560, CB = 4, N = (HALF * 2) >> CB, TAU = Math.PI * 2;
const ZK = Object.freeze([5, 4, 3, 2, 1, 2, 3, 4, 5]);
const HOMES = [58, 50, 24, 24, 100, 11, 126, 78, 16, 108, 18, 6, 16, 22, 3, -62, -58, 11, -150, 104, 7, -208, -200, 16, 70, -170, 7, 30, 196, 16, -118, -8, 6, -44, 30, 3, 178, 160, 6]; // x, y, rayon
const sm = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
function rnd(seed, n) { // 0..1, même hachage que state.hash2D (recopié : zéro import)
  let h = (seed ^ SALT ^ Math.imul(n + 1, 0x27d4eb2d)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Une candidate : deux arcs (source -> passage près de l'origine -> mer) échantillonnés tous les STEP, puis des méandres en travers.
function curve(seed, c, ang) {
  const r = (i) => rnd(seed, c * 16 + i), a = ang + (46 + r(0) * 268) * Math.PI / 180, b = a + Math.PI + (r(1) - 0.5) * 1.5;
  const off = Math.abs(Math.atan2(Math.sin(b - ang), Math.cos(b - ang))) * 180 / Math.PI; if (off < 46) return null; // l'embouchure non plus ne regarde pas l'île PvP
  const S = [Math.cos(a) * 470, Math.sin(a) * 470], E = [Math.cos(b) * 535, Math.sin(b) * 535], cx = E[0] - S[0], cy = E[1] - S[1], cl = Math.hypot(cx, cy), ux = cx / cl, uy = cy / cl;
  const p = (30 + r(2) * 22) * (r(3) < 0.5 ? -1 : 1), M = [-uy * p, ux * p], P = [];
  for (const [A, B, t0, t1] of [[S, M, 0.35, 1], [M, E, 1, 0.35]]) { // Hermite : au passage, la direction source -> mer
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]), tw = (r(A === S ? 4 : 5) - 0.5) * 0.9, dx = (B[0] - A[0]) / L, dy = (B[1] - A[1]) / L, qx = dx * Math.cos(tw) - dy * Math.sin(tw), qy = dx * Math.sin(tw) + dy * Math.cos(tw);
    const T0 = A === S ? [qx * L * t0 * 2, qy * L * t0 * 2] : [ux * L, uy * L], T1 = B === M ? [ux * L, uy * L] : [qx * L * t1 * 2, qy * L * t1 * 2];
    for (let i = A === S ? 0 : 1; i <= 80; i++) { const u = i / 80, u2 = u * u, u3 = u2 * u, h0 = 2 * u3 - 3 * u2 + 1, h1 = u3 - 2 * u2 + u, h2 = 3 * u2 - 2 * u3, h3 = u3 - u2; P.push([A[0] * h0 + T0[0] * h1 + B[0] * h2 + T1[0] * h3, A[1] * h0 + T0[1] * h1 + B[1] * h2 + T1[1] * h3]); }
  }
  const len = (Q) => { let s = 0; for (let i = 1; i < Q.length; i++) s += Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]); return s; };
  const even = (Q) => { const L = len(Q), n = Math.round(L / STEP), out = [Q[0]]; let i = 1, s = 0; for (let k = 1; k < n; k++) { const t = L * k / n; for (;;) { const d = Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]); if (s + d >= t || i === Q.length - 1) { const u = d ? (t - s) / d : 0; out.push([Q[i - 1][0] + (Q[i][0] - Q[i - 1][0]) * u, Q[i - 1][1] + (Q[i][1] - Q[i - 1][1]) * u]); break; } s += d; i++; } } out.push(Q[Q.length - 1]); return out; };
  const B0 = even(P), L = (B0.length - 1) * STEP, f1 = r(6) * TAU, f2 = r(7) * TAU, l1 = 78 + r(8) * 34, l2 = 44 + r(9) * 16;
  const Q = B0.map((q, i) => { // méandres : courts et serrés dans les hauteurs, amples en plaine, effacés à la source et à la mer
    const a0 = B0[Math.max(0, i - 1)], b0 = B0[Math.min(B0.length - 1, i + 1)], l = Math.hypot(b0[0] - a0[0], b0[1] - a0[1]) || 1, s = i * STEP, far = Math.hypot(q[0], q[1]);
    const A = (5 + 8 * sm(360, 170, far)) * sm(0, 60, s) * sm(0, 90, L - s) * (0.7 + 0.3 * sm(20, 90, far)), o = A * (Math.sin(f1 + s * TAU / l1) + 0.45 * Math.sin(f2 + s * TAU / l2));
    return [q[0] - (b0[1] - a0[1]) / l * o, q[1] + (b0[0] - a0[0]) / l * o];
  });
  return even(Q);
}

// Note d'une candidate (plus bas = mieux), bornée à la partie utile : de la source (point le plus haut de la Z5) au rivage.
function rate(seed, Q, G, top) {
  const n = Q.length, Z = Q.map((q) => G.zone(seed, q[0], q[1])); let m = 0; for (let i = 1; i < n; i++) if (Z[i] < Z[m]) m = i;
  let i0 = m, i1 = m; while (i0 > 0 && Z[i0] < 4.62) i0--; let up = -1; for (let i = i0; i > 0 && Z[i] > 4.62 && Z[i] < 5.02 && i0 - i < 14; i--) { const e = G.sol(seed, Q[i][0], Q[i][1]); if (i0 - i > 2 && e > up) { up = e; i0 = i; } }
  while (i1 < n - 1 && Z[i1] < G.coast) i1++;
  if (Z[m] > top || i0 < 1 || i1 >= n - 1 || Z[i0] < 4.55) return null;
  let near = 1e18, flips = 0, bad = 0, lake = 0, dig = 0, deep = 0, flat = 0, run = 1; const K = new Uint8Array(n);
  for (let i = i0, z = 5; i <= m; i++) { z = Math.min(z, Math.round(Math.min(5.49, Z[i]))); if (Math.round(Math.min(5.49, Z[i])) !== z) flips++; K[i] = 5 - z; }
  for (let i = m, z = 1; i <= i1; i++) { z = Math.max(z, Math.round(Math.min(5.49, Z[i]))); if (Math.round(Math.min(5.49, Z[i])) !== z) flips++; K[i] = i === m ? 4 : 3 + z; }
  for (let i = i0; i <= i1; i++) { const q = Q[i], d = q[0] * q[0] + q[1] * q[1]; if (d < near) near = d; } near = Math.sqrt(near); if (near < FLEUVE.NEAR + 1 || near > FLEUVE.FAR - 1) return null;
  for (let j = 0; j < HOMES.length; j += 3) { const hx = HOMES[j], hy = HOMES[j + 1]; let d = 1e18; for (let i = i0; i <= i1; i++) { const q = Q[i], dx = q[0] - hx, dy = q[1] - hy, v = dx * dx + dy * dy; if (v < d) d = v; } d = Math.sqrt(d); bad += Math.max(0, HOMES[j + 2] + 9 - d); if (j === 3 && d < 32) bad -= 4; } // un bourg n'est pas dans le lit ; Gué-du-Moulin aime sa rivière
  for (let i = i0; i <= i1; i += 2) { const e = G.sol(seed, Q[i][0], Q[i][1]); if (e < 0.2 && Z[i] < G.coast - 0.3) lake++; run = Math.min(run, Math.max(FLEUVE.LOW, e)); dig += e - run; deep = Math.max(deep, e - run); if (run <= FLEUVE.LOW) flat++; }
  return { Q, K, i0, i1, m, flips, note: flips * 25 + bad * 3 + lake * 2.2 + dig * 1.6 + Math.max(0, deep - 0.4) * 40 + flat * 0.12 };
}

const FM = new Map(); let LS = -1, LF = null; // fleuves gardés par graine ; LS, LF : la dernière graine lue (chemin court)
export function fleuveOf(seed) {
  seed >>>= 0; if (seed === LS) return LF; let f = FM.get(seed);
  if (!f) { if (!fleuveOf.ground) throw new Error('fleuve.js : land.js n\'est pas chargé'); f = build(seed, fleuveOf.ground); if (FM.size > 63) FM.clear(); FM.set(seed, f); }
  LS = seed; LF = f; return f;
}
fleuveOf.forget = () => { FM.clear(); LS = -1; LF = null; }; // l'autre génération du terrain a son propre fleuve (essais)
fleuveOf.ground = null; // { angle(seed) direction de l'île PvP, zone(seed, x, y) coordonnée de bord, sol(seed, x, y) élévation sans le fleuve, coast } : posé par land.js

function build(seed, G) {
  const ang = G.angle(seed); let best = null;
  for (const top of [1.42, 1.495]) if (!best) for (let c = 0; c < NC || (!best && c < NC * 6); c++) { const Q = curve(seed, c, ang), r = Q && rate(seed, Q, G, top); if (r && (!best || r.note < best.note)) best = r; } // 1,495 : une graine sur 2 500 a une Z1 trop petite pour qu'un tracé en approche autant le coeur ; il la traverse au bord
  const { Q, K, i0, i1, m } = best, n = i1 - i0 + 1, X = new Float64Array(n), Y = new Float64Array(n), T = new Float64Array(n), W = new Float64Array(n), E = new Float64Array(n), V = new Float64Array(n), KK = new Uint8Array(n), g = new Float64Array(n), S = FLEUVE;
  for (let i = 0; i < n; i++) { X[i] = Q[i0 + i][0]; Y[i] = Q[i0 + i][1]; KK[i] = K[i0 + i]; if (i) T[i] = T[i - 1] + Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1]); }
  const len = T[n - 1], tz = (k) => { for (let i = 0; i < n; i++) if (KK[i] >= k) return T[i] / len; return 1; }, kt = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(tz), t2 = kt[3], t1 = T[m - i0] / len; kt.push(1);
  let lo = 0.85; const run = new Float64Array(n);
  for (let i = 0; i < n; i++) { // niveau du lit : sous le terrain le plus bas à 8 cases de part et d'autre, jamais plus haut qu'en amont
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), l = Math.hypot(X[b] - X[a], Y[b] - Y[a]) || 1, nx = -(Y[b] - Y[a]) / l, ny = (X[b] - X[a]) / l;
    g[i] = G.sol(seed, X[i], Y[i]); lo = Math.max(S.LOW, Math.min(lo, g[i] - 0.02, G.sol(seed, X[i] + nx * 8, Y[i] + ny * 8) - 0.01, G.sol(seed, X[i] - nx * 8, Y[i] - ny * 8) - 0.01)); run[i] = lo;
  }
  for (let i = 0; i < n; i++) {
    const t = T[i] / len, w = t < t2 ? S.W[0] + (S.W[1] - S.W[0]) * t / t2 : t < t1 ? S.W[1] + (S.W[2] - S.W[1]) * (t - t2) / (t1 - t2) : S.W[2] + (S.W[3] - S.W[2]) * ((t - t1) / (1 - t1)) ** 1.5;
    let s = 0, c = 0; for (let j = Math.max(0, i - 5); j <= Math.min(n - 1, i + 5); j++) { s += run[j]; c++; } // la pente s'étale : pas de marche là où le pays tombe
    E[i] = Math.min(run[i], s / c); T[i] = t; W[i] = w * (1 + 0.1 * Math.sin(i * 0.9 + rnd(seed, 9001) * TAU) * sm(0, 0.1, t)); 
  }
  const steep = (i) => sm(3.3, 4.2, G.zone(seed, X[i], Y[i])), dp = (i) => Math.max(0, g[i] - E[i]);
  for (let i = 0; i < n; i++) { let d = 0, c = 0; for (let j = Math.max(0, i - 3); j <= Math.min(n - 1, i + 3); j++) { d += dp(j); c++; } const q = steep(i); V[i] = clamp((9 + d / c * 40) * (1 - q) + (5 + d / c * 10) * q, 5, S.SPAN); }
  // dalles : pour chacune, les seuls segments qui peuvent être les plus proches d'une de ses cases (à RANGE au plus), ou la creuser
  const at = new Int32Array(N * N), list = [0], half = (1 << CB) / 2, hd = half * Math.SQRT2, dist = (i, x, y) => { const ex = X[i + 1] - X[i], ey = Y[i + 1] - Y[i], u = clamp(((x - X[i]) * ex + (y - Y[i]) * ey) / (ex * ex + ey * ey), 0, 1); return Math.hypot(x - X[i] - ex * u, y - Y[i] - ey * u); };
  const R = new Float64Array(n); for (let i = 0; i + 1 < n; i++) R[i] = Math.max(W[i] + V[i], W[i + 1] + V[i + 1]) ** 2; // portée du versant de chaque segment, au carré
  const cand = new Map(); for (let i = 0; i + 1 < n; i++) for (let cy = (Y[i] + HALF - S.RANGE - STEP) >> CB; cy <= (Y[i] + HALF + S.RANGE + STEP) >> CB; cy++) for (let cx = (X[i] + HALF - S.RANGE - STEP) >> CB; cx <= (X[i] + HALF + S.RANGE + STEP) >> CB; cx++) if (cx >= 0 && cy >= 0 && cx < N && cy < N) { const k = cy * N + cx; (cand.get(k) || cand.set(k, []).get(k)).push(i); }
  for (const [k, l] of cand) { const x = (k % N) * 16 + half - HALF, y = ((k / N) | 0) * 16 + half - HALF, D = l.map((i) => dist(i, x, y)), m0 = Math.min(...D); if (m0 - hd > S.RANGE) continue; const keep = l.filter((i, j) => D[j] - hd <= Math.max(Math.min(S.RANGE, m0 + hd), Math.sqrt(R[i]))); at[k] = list.length; list.push(keep.length, ...keep); }
  const pt = (i) => Object.freeze({ x: Math.round(X[i]), y: Math.round(Y[i]) });
  return Object.freeze({ seed, pts: Object.freeze(Array.from(X, (x, i) => Object.freeze([x, Y[i]]))), len, src: pt(0), mouth: pt(n - 1), kt: Object.freeze(kt), flips: best.flips, note: best.note, X, Y, T, W, E, V, R, K: KK, at, list: Int32Array.from(list) });
}

const SD = new Float64Array(96), SU = new Float64Array(96), SK = new Float64Array(96), SE = new Float64Array(96), REACH = 6 + FLEUVE.SPAN; let SN = 0, NE = 0, NK = 1, NB = 0; // segments de la dalle : distance (au carré), place sur le segment ; puis ceux dont le versant atteint la case : part du pays gardée, niveau du lit ; N* : le plus proche, et la part des autres
export function fleuveAt(seed, x, y, out = {}) {
  const f = (seed >>>= 0) === LS ? LF : fleuveOf(seed), cx = (x + HALF) >> CB, cy = (y + HALF) >> CB;
  SN = 0; if (out.d !== 1e9) { out.d = 1e9; out.w = out.t = out.k = out.e = out.v = out.s = 0; } // déjà « loin » : rien à réécrire
  if (cx < 0 || cy < 0 || cx >= N || cy >= N) return out;
  let o = f.at[cy * N + cx]; if (!o) return out;
  const L = f.list, X = f.X, Y = f.Y, o0 = o + 1; let bd = FLEUVE.RANGE * FLEUVE.RANGE, bi = -1, bu = 0, bs = 0;
  for (const end = o + L[o]; o++ < end;) {
    const i = L[o], ex = X[i + 1] - X[i], ey = Y[i + 1] - Y[i], px = x - X[i], py = y - Y[i]; let u = (px * ex + py * ey) / (ex * ex + ey * ey); u = u < 0 ? 0 : u > 1 ? 1 : u;
    const dx = px - ex * u, dy = py - ey * u, d = dx * dx + dy * dy; if (d < bd) { bd = d; bi = i; bu = u; bs = ex * py - ey * px; } SD[o - o0] = d; SU[o - o0] = u;
  }
  if (bi < 0) return out;
  const j = bi + 1, v = 1 - bu; out.d = Math.sqrt(bd); out.w = f.W[bi] * v + f.W[j] * bu; out.t = f.T[bi] * v + f.T[j] * bu; out.k = f.K[bu < 0.5 ? bi : j]; out.e = f.E[bi] * v + f.E[j] * bu; out.v = f.V[bi] * v + f.V[j] * bu; out.s = bs < 0 ? -1 : 1;
  NE = out.e; NK = sm(out.w, out.w + out.v, out.d); if (bd >= REACH * REACH || out.d <= out.w) return out;
  NB = sm(out.w, out.w + 5, out.d);
  let far = out.v + out.w - out.d; for (let q = 0; q < o - o0; q++) { const i = L[o0 + q]; if (SD[q] >= f.R[i]) continue; const u = SU[q], z = 1 - u, d = Math.sqrt(SD[q]), w = f.W[i] * z + f.W[i + 1] * u, s = f.V[i] * z + f.V[i + 1] * u; if (d >= w + s) continue; if (w + s - d > far) far = w + s - d; SK[SN] = sm(w, w + s, d); SE[SN++] = f.E[i] * z + f.E[i + 1] * u; }
  out.v = far + out.d - out.w; return out;
}
fleuveAt.near = (seed, x, y) => { const f = seed === LS ? LF : fleuveOf(seed), cx = (x + HALF) >> CB, cy = (y + HALF) >> CB; return cx >= 0 && cy >= 0 && cx < N && cy < N && f.at[cy * N + cx] !== 0; };
fleuveAt.cut = (h) => {
  const own = NE + (h - NE) * NK; if (!SN) return own; // au ras de l'eau, le bief le plus proche seul : la nappe reste plane d'une rive à l'autre
  let dn = 0, up = 0; for (let q = 0; q < SN; q++) { const g = (h - SE[q]) * (1 - SK[q]); if (g > dn) dn = g; else if (g < 0) up = Math.max(up, (NE - h) * (1 - SK[q])); }
  return own + (h - dn + up - own) * NB;
};
fleuveAt.reaches = 9; fleuveAt.zone = ZK; fleuveAt.homes = HOMES;
