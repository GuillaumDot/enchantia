// scripts/beings/human/wear/hair.mjs — Cheveux et barbes, posés sur la vraie tête (sculpt/crane.mjs) : une calotte mince qui meurt à rien au bord
// (la racine est peinte dans la peau, sculpt/peau.mjs), et par-dessus des mèches effilées, rangées comme une coupe : chacune part de sa racine,
// suit le crâne, se pose sur celle du dessous et finit en pointe, plus loin que le bord de la calotte. La mèche porte sa texture (uv : en travers
// en mètres, en long 0..1) : le shader y trace les cheveux (gfx_hair.js) ; la calotte n'en porte pas (0, 0), ses cheveux rayonnent du sommet.
import { ss, noise1 } from './base.mjs';
import { makeBody } from '../../sdf.mjs';
import { crane } from '../sculpt/crane.mjs';
import { mesh, V } from './trim.mjs';

const H = { bone: 'Head', part: 'Head', tag: 4, k: 0.02 }, C = [0, 1.695, -0.012], PI = Math.PI;
const rnd = (i) => { let h = Math.imul(i + 1, 0x9e3779b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const on = (a, e, r = 0.1) => [C[0] + Math.sin(a) * Math.cos(e) * r, C[1] + Math.sin(e) * r, C[2] + Math.cos(a) * Math.cos(e) * r]; // a : tour de tête (0 devant), e : hauteur

// bords (f > 0 : retiré) : front et tempes, pattes, tour de l'oreille, nuque
const front = (top, side = 0.03, part = 0) => (x, y, z) => Math.min(top - 0.3 * Math.max(0, Math.abs(x + part) - 0.02) + 0.003 * Math.sin(x * 130 + 0.7) + 0.0016 * noise1(x * 90 + 4, 3) - y, z - side - 0.24 * Math.max(0, 1.7 - y));
const ear = (r = 0.03) => (x, y, z) => r - Math.hypot((Math.abs(x) - 0.088) * 0.45, y - 1.668, (z + 0.008) * 1.2);
const nape = (y0) => (x, y) => y0 + 0.004 * Math.sin(x * 145) - y, burn = (y0) => (x, y, z) => Math.min(y0 - 0.012 * ss(0.028, -0.004, z) - y, z + 0.022);

// calotte : peau + épaisseur, épaisseur nulle au bord ; volumes libres en plus (queue, chignon, longueur)
function shell(thick, open, extra = null, o = {}) {
  const P = [...(extra ? extra.P : [])], box = makeBody(H); box.ball([0, 1.69, -0.01], [0.115, 0.125, 0.135]); const near = (x, y, z) => Math.max(...open.map((f) => f(x, y, z))), edge = o.edge ?? 0.03;
  const dist = (x, y, z) => { const d = crane(x, y, z), e = ss(0, edge, -near(x, y, z)), s = d - (0.0012 + thick(x, y, z) * e); if (!extra) return s; const q = extra.dist(x, y, z), k = 0.024, h = Math.max(k - Math.abs(s - q), 0) / k; return Math.min(s, q) - h * h * k * 0.25; };
  return { P: [...box.P, ...P], bounds: (p) => { const b = makeBody(H); b.P.push(...box.P, ...P); return b.bounds(p); }, dist, dense: true };
}
// une mèche : pts (3 à 5 points de l'espace), largeur w, hauteur out au-dessus de la calotte, pointe ; n tronçons
function lock(F, pts, { w, out = 0.003, n = 4, id = 0, shade = 1, tip = 1, bow = 0.3, lead = 0 }) {
  const M = mesh(), cr = (t) => { const s = t * (pts.length - 1), i = Math.min(pts.length - 2, s | 0), u = s - i, p = [i - 1, i, i + 1, i + 2].map((k) => pts[Math.max(0, Math.min(pts.length - 1, k))]); return [0, 1, 2].map((c) => 0.5 * (2 * p[1][c] + (p[2][c] - p[0][c]) * u + (2 * p[0][c] - 5 * p[1][c] + 4 * p[2][c] - p[3][c]) * u * u + (3 * p[1][c] - p[0][c] - 3 * p[2][c] + p[3][c]) * u * u * u)); };
  const grad = (p) => { const h = 0.006; return V.norm([F(p[0] + h, p[1], p[2]) - F(p[0] - h, p[1], p[2]), F(p[0], p[1] + h, p[2]) - F(p[0], p[1] - h, p[2]), F(p[0], p[1], p[2] + h) - F(p[0], p[1], p[2] - h)]); };
  const put = (p, o) => { let q = p; for (let i = 0; i < 5; i++) { const d = F(...q) - o; if (Math.abs(d) < 2e-4) break; q = V.add(q, grad(q), -Math.max(-0.02, Math.min(0.02, d)) * 0.9); } return q; };
  const at = [], h = (t) => -0.0015 + (out + 0.0015) * Math.sin(Math.min(1, t * 1.5) * PI / 2) - out * 0.45 * ss(0.6, 1, t) * tip; for (let j = 0; j <= n; j++) at.push(put(cr(j / n), h(j / n)));
  const rows = [], uv = [], u0 = rnd(id * 5 + 1) * 9; for (let j = 0; j <= n; j++) {
    const t = j / n, p = at[j], g = grad(p), d = V.norm(V.sub(at[Math.min(n, j + 1)], at[Math.max(0, j - 1)])), side = V.norm(V.cross(g, d)), k = w * (0.62 + 0.38 * Math.sin(Math.min(1, t * 1.9) * PI / 2)) * (1 - 0.82 * ss(0.45, 1, t) ** 1.2) * (1 - 0.8 * lead * ss(0.3, 0, t)), a = shade * (0.56 + 0.34 * ss(0, 0.5, t) + 0.06 * t);
    if (j === n) { rows.push([M.v(p, g, 4, a)]); uv.push(u0, 1); break; } const lo = -k * bow - 0.0006;
    rows.push([[-k, lo, -0.55, 0.84], [0, 0, 0, 1], [k, lo, 0.55, 0.84]].map(([s, e, tilt, ao]) => { uv.push(u0 + s, 0.02 + 0.96 * t); return M.v(V.add(V.add(p, side, s), g, e), V.norm(V.add(g, side, tilt)), 4, a * ao); }));
  }
  for (let j = 0; j < n; j++) { const A = rows[j], B = rows[j + 1]; if (B.length === 1) { M.tri(A[0], A[1], B[0]); M.tri(A[1], A[2], B[0]); } else for (const c of [0, 1]) M.quad(A[c], A[c + 1], B[c + 1], B[c]); }
  M.uv = uv; return M;
}
// une coupe : calotte + rangs de mèches. rows : [nombre, (i, t, r) -> { pts, w, … }], r(k) tirage
const comb = (F, rows, seed) => rows.flatMap(([n, f], q) => Array.from({ length: n }, (_, i) => { const id = seed * 997 + q * 131 + i, r = (k) => rnd(id * 17 + k), o = f(i, n > 1 ? i / (n - 1) : 0.5, r); return o && lock(F, o.pts, { id, shade: 0.88 + 0.2 * r(9), ...o }); })).filter(Boolean);
function cut(K, G, open, tris, rows, o = {}) {
  const trim = K.lod || !rows ? [] : comb(G.dist, rows, o.seed || 1);
  return { soft: { G, h: K.lod ? 0.006 : 0.004, tris: K.lod ? (o.far || Math.round(tris * 0.42)) : tris, open, rim: o.rim ?? 0, weight: o.weight, line: K.lod ? null : o.line, ao: 0.02, crumb: 30, e: 0.006, split: false }, trim };
}
const both = (f) => (i, t, r) => f(i >> 1, i & 1 ? -1 : 1, r); // les mèches paires à gauche, impaires à droite
// rang de côté : de la raie (a0, e0) vers l'arrière et le bas (a1, e1)
const sweep = (a0, a1, e0, e1, w, o = {}) => both((i, s, r) => { const a = a0 + (a1 - a0) * (i + 0.35 + 0.5 * r(0)) / (o.n || 4), b = (o.back ?? 0.45) * (0.8 + 0.4 * r(1)), e = e1 - 0.14 * r(2); return { pts: [on(a * s, e0), on((a + b * 0.35) * s, e0 + (e - e0) * 0.45), on((a + b) * s, e)], w: w * (0.85 + 0.3 * r(3)), out: (o.out ?? 0.003) + 0.002 * r(4) }; });

// naissance des cheveux : des mèches fines sortent de la peau au bord du front et des tempes, et couvrent le bord de la calotte ; side : part de côté (0 vers l'arrière, 1 vers la tempe)
const rim = (a, top) => Math.asin((top - 0.3 * Math.max(0, Math.abs(Math.sin(a)) * 0.083 - 0.02) - 1.695) / 0.1);
const hairline = (n, side, top = 1.753, e1 = 0.02) => [n + 12, (i, t, r) => {
  if (i >= n) { const s = i & 1 ? -1 : 1, q = ((i - n) >> 1) / 5, e = 0.5 - (0.5 - e1) * q; return { pts: [on((1.13 - 0.05 * q) * s, e - 0.03 * r(0)), on((1.3 - 0.02 * q) * s, e + 0.02 - 0.1 * q), on((1.62 - 0.14 * q) * s, e - 0.02 - 0.22 * q)], w: 0.0075, out: 0.0022, n: 3, lead: 1, tip: 0 }; } // tempe et patte
  const a = -1.1 + 2.2 * (i + 0.6 * r(0)) / n, e = rim(a, top) - (0.055 + 0.03 * r(1)) * (0.1 + 0.9 * ss(0.06, 0.3, Math.abs(a))), b = (Math.sign(a) || 1) * side * 0.5; return { pts: [on(a, e), on(a + b * 0.3, e + 0.17), on(a + b, e + 0.36 - 0.12 * side)], w: 0.0072 + 0.002 * r(2), out: 0.0026 + 0.001 * r(3), n: 3, lead: 1, tip: 0 };
}];

export function short(K) {
  const open = [front(1.753, 0.03, 0.02), ear(0.03), nape(1.628), burn(1.652)], G = shell((x, y, z) => 0.006 + 0.0095 * ss(1.735, 1.79, y) + 0.004 * ss(0.0, 0.06, z) * ss(1.74, 1.78, y), open);
  return cut(K, G, open, 620, [
    hairline(20, 0.35), [9, (i, t, r) => { const a = 1.85 + 2.6 * t; return { pts: [on(a, 1.15), on(a * 0.97, 0.45), on(a * 0.95, -0.12 - 0.3 * r(1))], w: 0.0135, out: 0.002 }; }],
    [10, sweep(1.2, 2.3, 1.0, 0.1, 0.0115, { n: 5, back: 0.35, out: 0.0022 })], [10, sweep(0.55, 2.0, 1.25, 0.5, 0.0125, { n: 5, back: 0.5, out: 0.0038 })],
    [11, (i, t, r) => { const a = -0.95 + 1.75 * t; return { pts: [on(a * 1.3 - 0.5, 1.28), on(a * 0.9 - 0.12, 1.02), on(a * 0.9 + 0.12 + 0.12 * r(0), 0.74 - 0.05 * r(1))], w: 0.0125 + 0.003 * r(2), out: 0.0055 + 0.0025 * r(3) }; }],
  ], { seed: 1 });
}
export function wild(K) {
  const open = [front(1.752, 0.036, -0.015), ear(0.026), nape(1.606), burn(1.65)], G = shell((x, y, z) => 0.011 + 0.01 * ss(1.72, 1.79, y) + 0.005 * ss(-0.02, -0.09, z), open);
  return cut(K, G, open, 560, [hairline(18, 0.3),
    [9, (i, t, r) => { const a = 1.9 + 2.5 * t; return { pts: [on(a, 0.5), on(a + 0.1, 0.0), on(a + 0.3 * (r(0) - 0.5), -0.5 - 0.2 * r(1))], w: 0.0155, out: 0.005, n: 4, tip: 0 }; }],
    [10, sweep(1.25, 2.2, 0.95, -0.05, 0.0145, { n: 5, back: 0.3, out: 0.0055 })], [12, sweep(0.5, 2.6, 1.3, 0.35, 0.0155, { n: 6, back: 0.55, out: 0.0075 })],
    [12, (i, t, r) => { const a = -1.0 + 2.0 * t, s = r(5) - 0.5; return { pts: [on(a * 1.5 + 0.3, 1.33), on(a * 1.0 + 0.3 * s, 1.03), on(a * 0.95 + 0.5 * s, 0.68 - 0.16 * r(1))], w: 0.0135 + 0.004 * r(2), out: 0.008 + 0.004 * r(3), tip: 0.4 }; }],
  ], { seed: 2 });
}
const LONG = [front(1.757, 0.032, 0.0), (x, y, z) => Math.min(1.69 - y, z - 0.004 - 0.3 * Math.max(0, 1.62 - y)), (x, y, z) => 1.235 + 0.05 * Math.abs(Math.sin(Math.atan2(x, z) * 3.5 + 0.6)) + 0.025 * noise1(x * 28 + 12, 2) - y];
export function long(K) {
  const X = makeBody({ ...H, k: 0.03 }); for (const s of [1, -1]) X.chain([[0.074 * s, 1.705, -0.02], [0.083 * s, 1.6, -0.018], [0.092 * s, 1.475, 0.002], [0.1 * s, 1.335, 0.03]], [0.014, 0.0165, 0.02, 0.008], { k: 0.026, s: [0.9, 1, 1.5] });
  X.chain([[0, 1.69, -0.068], [0, 1.55, -0.083], [0, 1.44, -0.108], [0, 1.28, -0.118]], [0.066, 0.064, 0.05, 0.03], { k: 0.036, s: [1.5, 1, 0.72] });
  const G = shell((x, y, z) => 0.0085 + 0.007 * ss(1.73, 1.79, y), LONG.slice(0, 1), X), lay = (s, a, e, x, z, y1, w, o) => ({ pts: [on(0.07 * s, 1.28 - (0.55 - e) * 0.3, 0.11), on(a * s, e, 0.11), [x * 0.94 * s, 1.655, z - 0.012], [x * s, 1.52, z], [x * 1.1 * s, y1, z + 0.02]], n: 7, w, out: 0.003, ...o });
  return cut(K, G, LONG, 900, [hairline(24, 1, 1.757, 0.2),
    [10, both((i, s, r) => { const q = i / 4, a = 0.95 + 1.15 * q; return lay(s, a, 0.78 - 0.1 * q, 0.1 - 0.004 * i, 0.012 - 0.033 * i, 1.33 - 0.07 * r(0), 0.0155, { out: 0.0035 + 0.0016 * (4 - i) + 0.002 * r(1) }); })],
    [6, both((i, s, r) => { const a = 0.5 + 0.28 * i; return { pts: [on(0.06 * s, 1.18 - 0.02 * i, 0.11), on(a * s, 0.98, 0.11), on((a + 0.55) * s, 0.55, 0.11), on((a + 0.95) * s, 0.02, 0.1)], n: 5, w: 0.0105, out: 0.0035 + 0.0015 * r(0) }; })],
    [9, (i, t, r) => { const x = -0.082 + 0.164 * t; return { pts: [on(PI + x * 9, 1.05, 0.11), on(PI + x * 10, 0.25, 0.12), [x, 1.56, -0.15], [x * 1.08, 1.4, -0.16], [x * 1.05, 1.235 + 0.05 * r(0), -0.15]], n: 6, w: 0.0165, out: 0.0035 + 0.002 * r(1) }; }],
    [4, both((i, s, r) => ({ pts: [on((0.42 + 0.12 * i) * s, 0.72, 0.11), on((0.78 + 0.1 * i) * s, 0.45, 0.11), [(0.083 + 0.006 * i) * s, 1.64, 0.026 - 0.01 * i], [(0.083 + 0.01 * i) * s, 1.56, 0.032]], n: 5, w: 0.0052 + 0.002 * i, out: 0.0025, tip: 0 }))],
  ], { seed: 3, far: 260, edge: 0.034, weight: (x, y) => (y > 1.6 ? 2.5 : 1), line: (x, y, z) => y < 1.69 && z > -0.05 });
}
const TIGHT = (top, part, n = 1.63) => [front(top, 0.03, part), ear(0.03), nape(n), burn(1.655)];
// cheveux tirés : tout file de la ligne du front vers un point derrière la tête
const drawn = (to, n, out = 0.0022) => [n, (i, t, r) => { const a = -2.75 + 5.5 * t, e = Math.abs(a) < 0.9 ? 0.66 : Math.abs(a) < 1.75 ? 0.34 : Math.abs(a) < 2.15 ? 0.12 : -0.35, k = on(a, e), m = on(a + 0.3 * (Math.sign(a) || 1) * (Math.abs(a) < 2.2 ? 1 : 0.2), Math.abs(a) < 1.2 ? 1.0 : 0.45); return { pts: [k, m, V.add(to, [0.012 * (r(0) - 0.5), 0.014 * (r(1) - 0.5), 0.006])], w: 0.0135, out: out + 0.0014 * r(2), n: 5, tip: 0 }; }];
export function pony(K) {
  const X = makeBody(H), open = TIGHT(1.757, 0.01); X.chain([[0, 1.752, -0.118], [0, 1.735, -0.168], [0, 1.63, -0.18], [0.006, 1.52, -0.165], [0, 1.43, -0.148]], [0.017, 0.025, 0.027, 0.021, 0.006], { k: 0.014 }); const G = shell((x, y) => 0.006 + 0.004 * ss(1.73, 1.79, y), open, X);
  return cut(K, G, open, 760, [hairline(22, 0.6, 1.757), drawn([0, 1.752, -0.118], 17), [7, (i, t, r) => { const a = i / 7 * 2 * PI, c = Math.cos(a) * 0.022, s = Math.sin(a) * 0.022; return { pts: [[c * 0.6, 1.757 + s * 0.4, -0.14], [c, 1.7, -0.188 + s], [c * 1.1, 1.58, -0.178 + s], [c * 0.8, 1.42 - 0.05 * r(0), -0.15 + s * 0.6]], w: 0.011, out: 0.003, n: 6 }; }]], { seed: 4, far: 210 });
}
export function bun(K) {
  const X = makeBody(H), open = TIGHT(1.757, -0.01); X.ball([0, 1.745, -0.137], [0.042, 0.04, 0.034], { k: 0.007 }); const G = shell((x, y) => 0.0065 + 0.006 * ss(1.73, 1.79, y), open, X);
  return cut(K, G, open, 620, [hairline(22, 0.6, 1.757), drawn([0, 1.745, -0.115], 17), [8, (i, t, r) => { const a = i / 8 * 2 * PI, q = (b, k) => [Math.cos(b) * 0.042 * k, 1.745 + Math.sin(b) * 0.04 * k, -0.137 - 0.036 * Math.sqrt(Math.max(0, 1 - k * k))]; return { pts: [q(a, 1), q(a + 0.9, 0.95), q(a + 1.9, 0.6), q(a + 2.9, 0.15)], w: 0.0105, out: 0.0025, n: 5 }; }]], { seed: 5, far: 180 });
}
export function topknot(K) {
  const X = makeBody(H), open = [front(1.772, 0.022, 0), ear(0.036), nape(1.69), (x, y, z) => 1.716 - 0.02 * ss(0.02, -0.08, z) - y]; X.cone([0, 1.79, -0.03], [0, 1.832, -0.042], 0.026, 0.015, { k: 0.02 }); X.ball([0, 1.85, -0.045], [0.026, 0.024, 0.028], { k: 0.006 }); const G = shell(() => 0.0055, open, X, { edge: 0.02 });
  return cut(K, G, open, 460, [[15, (i, t, r) => { const a = -PI + 2 * PI * t; return { pts: [on(a, 0.55 - 0.2 * Math.abs(a) / PI), on(a, 1.0), [0.008 * Math.sin(a), 1.812, -0.036 + 0.008 * Math.cos(a)]], w: 0.0135, out: 0.0022, n: 4, tip: 0 }; }], [6, (i, t, r) => { const a = i / 6 * 2 * PI, q = (b, e) => [Math.sin(b) * 0.027 * Math.cos(e), 1.85 + 0.025 * Math.sin(e), -0.045 + Math.cos(b) * 0.029 * Math.cos(e)]; return { pts: [q(a, -0.6), q(a + 0.8, 0), q(a + 1.6, 0.6), q(a + 2.2, 1.3)], w: 0.009, out: 0.002, n: 4 }; }]], { seed: 6, far: 150 });
}

// Barbes : bouche de l'homme à 1,6036 (coins à 2,9 cm), base du nez 1,627, menton 1,556. La joue finit en dégradé : la barbe rasée peinte prend le relais.
const cheek = (y0, up, x0 = 0.03) => (x, y) => y - y0 - up * ss(x0, x0 + 0.034, Math.abs(x)) - 0.0016 * Math.sin(x * 190), lips = (w, h) => (x, y, z) => Math.min(1 - Math.hypot(x / w, (y - 1.6025) / h), z), back = (z0) => (x, y, z) => z0 - z - 0.35 * Math.max(0, y - 1.6), throat = (y0, up = 0.95) => (x, y, z) => y0 - y + up * Math.max(0, 0.056 - z); // sous la mâchoire, le cou reste nu
const chin = (rows) => rows.map(([n, a, y0, y1, w, out, len]) => [n, (i, t, r) => { const b = -a + 2 * a * t, x = Math.sin(b) * 0.06, z = 0.02 + Math.cos(b) * 0.062; return { pts: [[x, y0 + 0.036 * ss(0.5, 1.2, Math.abs(b)), z], [x * 0.96, (y0 + y1) / 2 + 0.014 * Math.abs(b), z + 0.004], [x * (1 - len * 6), y1 + 0.028 * Math.abs(b) - len * (1 - Math.abs(b) / (a + 0.2)) * (0.8 + 0.4 * r(0)), z * (1 - len * 1.6) + len * 0.5]], w: w * (0.85 + 0.3 * r(1)), out: out + 0.0016 * r(2), n: 4, tip: 0.3, bow: 0.4 }; }]);
const tash = (w, out, x1, y1) => [6, both((i, s, r) => ({ pts: [[0.004 * s, 1.6245 - 0.0034 * i, 0.105], [(0.014 + 0.003 * i) * s, 1.622 - 0.0035 * i, 0.1], [(x1 - 0.004 * i) * s, y1 + 0.003 * i - 0.003 * r(0), 0.085]], w, out: out + 0.001 * (2 - i), n: 4, tip: 0.2, bow: 0.5 }))];
// poils du bord de la joue : ils sortent de la peau au-dessus de la barbe et retombent dedans
const fringe = (y0, up, x0 = 0.03) => [20, both((i, s, r) => { const x = x0 - 0.006 + 0.0405 * (i + r(0) * 0.7) / 10, y = y0 + up * ss(x0, x0 + 0.034, x) + 0.004 + 0.004 * r(1), z = 0.1 - 12 * Math.max(0, x - 0.02) ** 2 * 1.6; return { pts: [[x * s, y, z], [(x + 0.0015) * s, y - 0.009, z], [(x + 0.002) * s, y - 0.019 - 0.005 * r(2), z]], w: 0.0042 + 0.0012 * r(3), out: 0.0016, n: 2, lead: 1, tip: 0 }; })];
const beard = (K, T, open, X, tris, rows, o) => { const G = shell(T, open, X, { edge: o.edge ?? 0.014 }); return cut(K, G, open, tris, rows, o); };
export function beardFull(K) {
  const X = makeBody({ ...H, k: 0.02 }); X.chain([[0, 1.578, 0.072], [0, 1.545, 0.082], [0, 1.5, 0.086]], [0.03, 0.03, 0.01], { k: 0.022, s: [1.25, 1, 0.8] }); for (const s of [1, -1]) X.cone([0.04 * s, 1.575, 0.05], [0.022 * s, 1.52, 0.074], 0.02, 0.008, { k: 0.02 });
  return beard(K, (x, y) => 0.006 + 0.004 * ss(1.6, 1.56, y), [cheek(1.624, 0.036), lips(0.029, 0.0125), back(-0.004), throat(1.49)], X, 560, [...chin([[11, 1.25, 1.585, 1.53, 0.0115, 0.003, 0.02], [9, 0.95, 1.57, 1.508, 0.011, 0.005, 0.016]]), tash(0.0052, 0.0034, 0.036, 1.599), fringe(1.624, 0.036)], { seed: 7, far: 200 });
}
export function beardShort(K) { return beard(K, (x, y) => 0.0034 + 0.0016 * ss(1.6, 1.56, y), [cheek(1.621, 0.032, 0.034), lips(0.029, 0.0125), back(0.004), throat(1.546)], null, 420, [...chin([[11, 1.15, 1.58, 1.555, 0.0095, 0.0016, 0.004]]), tash(0.0046, 0.0018, 0.034, 1.601), fringe(1.621, 0.032, 0.034)], { seed: 8, far: 150 }); }
export function goatee(K) {
  const X = makeBody(H); X.chain([[0, 1.572, 0.083], [0, 1.54, 0.09], [0, 1.506, 0.09]], [0.017, 0.016, 0.004], { k: 0.014 });
  return beard(K, () => 0.0045, [(x, y) => y - 1.5865, (x) => Math.abs(x) - 0.026, back(0.05), throat(1.5)], X, 240, [...chin([[6, 0.42, 1.579, 1.53, 0.0075, 0.0028, 0.014]]), tash(0.0042, 0.0026, 0.034, 1.6)], { seed: 9, far: 90 });
}
export function mustache(K) { const open = [(x, y) => y - 1.6262 + 0.62 * Math.max(0, Math.abs(x) - 0.01), (x, y) => 1.6125 - 0.34 * Math.max(0, Math.abs(x) - 0.018) - y, (x) => Math.abs(x) - 0.034, back(0.05)]; return beard(K, (x) => 0.0044 - 0.0032 * ss(0.01, 0.033, Math.abs(x)), open, null, 190, [tash(0.0054, 0.0042, 0.044, 1.6)], { seed: 10, far: 70, edge: 0.006 }); }
