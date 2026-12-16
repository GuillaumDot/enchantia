// www/src/decor_field.js — La carte des obstacles autour du héros (rendu seul). Pour qu'un corps, ce qu'il porte et ce qu'il tient ne
// traversent pas le décor, il faut savoir où est le décor RÉEL (pas la case de la grille : le mur, l'étal, le tonneau, le tronc tels
// que leur modèle 3D les dessine). Une fois de temps en temps, les triangles pleins autour du héros (climb_grip.eachSolid : sans les
// êtres, le sol, l'eau, l'herbe) sont coupés à la hauteur d'un corps (du genou au sommet du crâne, au-dessus du sol sous eux) et
// couchés sur une grille de 10 cm : cases pleines, avec le bas et le haut de ce qui les remplit (un auvent n'arrête pas les jambes,
// une table n'arrête pas une main levée). Deux passes donnent à chaque case sa distance au plus proche obstacle (négative dedans).
// Lire un point coûte alors quatre lectures de tableau : body_clear.js le fait pour chaque corps, main et bout d'arme, chaque image.
import * as THREE from '../vendor/three.module.min.js';
import { groundSmooth } from './loco.js';
import { eachSolid, trisOf } from './climb_grip.js';

// n : cases par côté ; cell : m ; lo / hi : tranche gardée au-dessus du sol (m) ; every : s entre deux relevés ; move : le héros s'est
// éloigné d'autant du centre (m) : on relève ; wide : cases jusqu'au bord à partir desquelles une poche vide est un lieu où l'on tient,
// pas le cœur d'un objet.
export const FIELD = Object.freeze({ n: 128, cell: 0.1, lo: 0.35, hi: 1.85, every: 3, move: 2.2, wide: 4.5 });
const BIG = 1e4, D1 = 1, D2 = Math.SQRT2, P = [], Q = [], POOL = [];
for (let i = 0; i < 8; i++) { P.push(new THREE.Vector3()); Q.push(new THREE.Vector3()); }

function clipY(src, n, dst, y, keepAbove) { // Sutherland-Hodgman contre un plan horizontal : nombre de sommets gardés
  let m = 0;
  for (let i = 0; i < n; i++) {
    const a = src[i], b = src[(i + 1) % n], ia = keepAbove ? a.y >= y : a.y <= y, ib = keepAbove ? b.y >= y : b.y <= y;
    if (ia) dst[m++].copy(a);
    if (ia !== ib) dst[m++].copy(a).lerp(b, (y - a.y) / (b.y - a.y));
  }
  return m;
}

function mark(F, ix, iz, y0, y1) {
  if (ix < 0 || iz < 0 || ix >= F.n || iz >= F.n) return;
  const k = iz * F.n + ix; if (!F.occ[k]) { F.occ[k] = 1; F.bot[k] = y0; F.top[k] = y1; } else { if (y0 < F.bot[k]) F.bot[k] = y0; if (y1 > F.top[k]) F.top[k] = y1; }
}

function raster(F, V, n) { // polygone convexe (xz du monde) : ses arêtes pas à pas, puis son intérieur ligne par ligne
  const c = F.cell; let y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < n; i++) { const v = V[i]; if (v.y < y0) y0 = v.y; if (v.y > y1) y1 = v.y; if (v.z < z0) z0 = v.z; if (v.z > z1) z1 = v.z; }
  for (let i = 0; i < n; i++) {
    const a = V[i], b = V[(i + 1) % n], len = Math.hypot(b.x - a.x, b.z - a.z), st = Math.max(1, Math.ceil(len / (c * 0.5)));
    for (let s = 0; s <= st; s++) { const t = s / st; mark(F, Math.floor((a.x + (b.x - a.x) * t - F.x0) / c), Math.floor((a.z + (b.z - a.z) * t - F.z0) / c), y0, y1); }
  }
  const r0 = Math.max(0, Math.ceil((z0 - F.z0) / c - 0.5)), r1 = Math.min(F.n - 1, Math.floor((z1 - F.z0) / c - 0.5));
  for (let r = r0; r <= r1; r++) {
    const z = F.z0 + (r + 0.5) * c; let xa = 1e9, xb = -1e9;
    for (let i = 0; i < n; i++) { const a = V[i], b = V[(i + 1) % n]; if ((a.z <= z) === (b.z <= z)) continue; const x = a.x + (b.x - a.x) * (z - a.z) / (b.z - a.z); if (x < xa) xa = x; if (x > xb) xb = x; }
    for (let ix = Math.max(0, Math.ceil((xa - F.x0) / c - 0.5)), ie = Math.min(F.n - 1, Math.floor((xb - F.x0) / c - 0.5)); ix <= ie; ix++) mark(F, ix, r, y0, y1);
  }
}

function relax(d, src, k, j, w) { const v = d[j] + w; if (v < d[k]) { d[k] = v; if (src) src[k] = src[j]; } }
function sweep(n, d, src) { // transformée de distance en deux passes (chanfrein 1 / racine de 2) ; src suit : la case pleine d'où vient la distance
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
    const k = z * n + x; if (x > 0) relax(d, src, k, k - 1, D1);
    if (z > 0) { relax(d, src, k, k - n, D1); if (x > 0) relax(d, src, k, k - n - 1, D2); if (x < n - 1) relax(d, src, k, k - n + 1, D2); }
  }
  for (let z = n - 1; z >= 0; z--) for (let x = n - 1; x >= 0; x--) {
    const k = z * n + x; if (x < n - 1) relax(d, src, k, k + 1, D1);
    if (z < n - 1) { relax(d, src, k, k + n, D1); if (x < n - 1) relax(d, src, k, k + n + 1, D2); if (x > 0) relax(d, src, k, k + n - 1, D2); }
  }
}

// L'espace libre (occ 3) : toute poche vide où un corps tient debout (une rue, une pièce, une guérite : d, en cases jusqu'au bord, y
// atteint FIELD.wide) ou que coupe le bord de la carte. Le reste (occ 2) est le cœur d'un obstacle : l'épaisseur d'un mur, un tronc creux.
function pockets(F, d) {
  const n = F.n, q = F.q, occ = F.occ, N = n * n; let a = 0, b = 0;
  const push = (k) => { if (!occ[k]) { occ[k] = 2; q[b++] = k; } };
  for (let k0 = 0; k0 < N; k0++) if (!occ[k0]) {
    const a0 = (a = b); let open = false; push(k0);
    while (a < b) { const k = q[a++], x = k % n; if (d[k] >= FIELD.wide) open = true; if (x > 0) push(k - 1); else open = true; if (x < n - 1) push(k + 1); else open = true; if (k >= n) push(k - n); else open = true; if (k < N - n) push(k + n); else open = true; }
    if (open) for (let i = a0; i < b; i++) occ[q[i]] = 3;
  }
}

// Relevé du décor autour de (cx, cz), en plusieurs images si l'on veut (runJob) : J.F = { n, cell, x0, z0, cx, cz, sd (m jusqu'au bord
// de l'obstacle, négatif dedans), bot, top (m, monde), near (case de bord la plus proche), tris }. hm : le sol (loco.groundSmooth) ;
// F est réutilisé s'il est passé ; fresh faux : les matrices de la dernière image suffisent.
export function fieldJob(ctx, cx, cz, hm, F = null, fresh = true) {
  const n = FIELD.n, c = FIELD.cell;
  if (!F) F = { n, cell: c, occ: new Uint8Array(n * n), sd: new Float32Array(n * n), din: new Float32Array(n * n), bot: new Float32Array(n * n), top: new Float32Array(n * n), near: new Int32Array(n * n), q: new Int32Array(n * n) };
  return { ctx, F, cx, cz, hm, fresh, list: [], i: 0, at: 0, ph: 0, box: new THREE.Box3() };
}

// Avance le relevé d'au plus ms millisecondes (0 : une étape) ; vrai quand la carte est prête.
export function runJob(J, ms = 1e9) {
  const F = J.F, n = F.n, c = F.cell, hm = J.hm, t0 = ms < 1e8 ? performance.now() : 0;
  if (J.ph === 0) { // les pièces du décor qui touchent la zone
    const h = n * c / 2; F.cx = J.cx; F.cz = J.cz; F.x0 = (Math.round((J.cx - h) / c) + 0.5) * c; F.z0 = (Math.round((J.cz - h) / c) + 0.5) * c; F.occ.fill(0); F.tris = 0; F.t = 0; // grille calée sur le monde (les mêmes cases d'un relevé à l'autre : personne ne bouge quand la carte se refait), décalée d'une demi-case (un mur posé au décimètre rond tombe au milieu d'une case)
    let g0 = 1e9, g1 = -1e9; for (let i = 0; i < 9; i++) { const g = hm ? groundSmooth(hm, J.cx + ((i % 3) - 1) * h, J.cz + (((i / 3) | 0) - 1) * h) : 0; if (g < g0) g0 = g; if (g > g1) g1 = g; }
    J.box.min.set(F.x0, g0 + FIELD.lo - 0.5, F.z0); J.box.max.set(F.x0 + n * c, g1 + FIELD.hi + 0.5, F.z0 + n * c);
    eachSolid(J.ctx, J.box, (g, M) => { J.list.push(g, POOL[J.list.length >> 1] ? POOL[J.list.length >> 1].copy(M) : (POOL[J.list.length >> 1] = M.clone())); }, J.fresh);
    J.ph = 1; if (ms < 1e8) return false;
  }
  if (J.ph === 1) { // leurs triangles, coupés à la hauteur d'un corps et couchés sur la grille
    const put = (a, b, cc) => {
      const g = hm ? groundSmooth(hm, (a.x + b.x + cc.x) / 3, (a.z + b.z + cc.z) / 3) : 0;
      P[0].copy(a); P[1].copy(b); P[2].copy(cc);
      let m = clipY(P, 3, Q, g + FIELD.lo, true); if (m < 3) return true;
      m = clipY(Q, m, P, g + FIELD.hi, false); if (m >= 3) { raster(F, P, m); F.tris++; } return true;
    };
    while (J.i < J.list.length) {
      J.at = trisOf(J.list[J.i], J.list[J.i + 1], J.box, put, J.at, 600); if (J.at < 0) { J.at = 0; J.i += 2; }
      if (ms < 1e8 && performance.now() - t0 > ms) return false;
    }
    J.ph = 2; if (ms < 1e8) return false;
  }
  const d = F.sd, di = F.din, near = F.near, occ = F.occ, N = n * n;
  if (J.ph === 2) { // la distance au bord, puis ce qui est un lieu et ce qui est le cœur d'un obstacle
    for (let k = 0; k < N; k++) { const o = occ[k] === 1; d[k] = o ? 0 : BIG; near[k] = o ? k : -1; }
    sweep(n, d, near); pockets(F, d); J.ph = 3; if (ms < 1e8) return false;
  }
  for (let k = 0; k < N; k++) di[k] = occ[k] === 3 ? 0 : BIG;
  sweep(n, di, null); // la profondeur dans l'obstacle
  for (let k = 0; k < N; k++) d[k] = di[k] === 0 ? (d[k] >= BIG ? BIG : d[k] * c - 0.03) : 0.07 - di[k] * c; // la surface passe quelque part dans la case de bord ; négatif dans l'obstacle
  J.ph = 4; J.list.length = 0; return true;
}
export function buildField(ctx, cx, cz, hm, F = null) { const J = fieldJob(ctx, cx, cz, hm, F); runJob(J); return J.F; } // d'un seul coup (tests, premier relevé)

// Le décor au point (x, z) : out.d (m jusqu'à l'obstacle, négatif dedans), out.gx, out.gz (sens pour s'en éloigner, unité), out.bot,
// out.top (bas et haut de cet obstacle, m monde), out.sx, out.sz (son bord le plus proche). Faux hors de la carte ou si rien n'est
// proche (d > 3 m).
export function fieldAt(F, x, z, out) {
  const c = F.cell, n = F.n, fx = (x - F.x0) / c - 0.5, fz = (z - F.z0) / c - 0.5, ix = Math.floor(fx), iz = Math.floor(fz);
  if (ix < 1 || iz < 1 || ix >= n - 2 || iz >= n - 2) return false;
  const tx = fx - ix, tz = fz - iz, k = iz * n + ix, d = F.sd, a = d[k], b = d[k + 1], e = d[k + n], f = d[k + n + 1];
  const v = (a * (1 - tx) + b * tx) * (1 - tz) + (e * (1 - tx) + f * tx) * tz; if (v > 3) return false;
  let gx = (b - a) * (1 - tz) + (f - e) * tz, gz = (e - a) * (1 - tx) + (f - b) * tx; const gl = Math.hypot(gx, gz);
  if (gl < 1e-4) { gx = d[k + 2] - d[k - 1]; gz = d[k + 2 * n] - d[k - n]; } // plateau (cœur d'un obstacle) : pente plus large
  const g2 = Math.hypot(gx, gz), kk = tz < 0.5 ? (tx < 0.5 ? k : k + 1) : (tx < 0.5 ? k + n : k + n + 1), s = F.near[kk];
  out.d = v; out.gx = g2 > 1e-6 ? gx / g2 : 0; out.gz = g2 > 1e-6 ? gz / g2 : 0; out.bot = s >= 0 ? F.bot[s] : 0; out.top = s >= 0 ? F.top[s] : 0;
  out.sx = s >= 0 ? F.x0 + ((s % n) + 0.5) * c : x; out.sz = s >= 0 ? F.z0 + (((s / n) | 0) + 0.5) * c : z;
  return true;
}
