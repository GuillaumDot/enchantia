// scripts/beings/human/wear/hair.mjs — Cheveux et barbes : la masse colle au crâne ou à la mâchoire, les mèches en sortent ; le bord suit
// la ligne du front, dégage l'oreille et la bouche.
import { BODY, dress, isHead, ss, noise1 } from './base.mjs';
import { skull } from './head.mjs';
import { makeBody } from '../../sdf.mjs';
import { horn, mesh, V } from './trim.mjs';

const H = { tag: 4 }, strands = (n, amp) => (x, y, z) => { const a = Math.atan2(x, z + 0.012); return amp * (Math.sin(a * n + 3 * Math.sin(y * 22)) * 0.6 + 0.4 * Math.sin(a * n * 2.3 + y * 40)); };
// visage dégagé : front (hauteur top, pointe ou raie), tempes devant l'oreille
const face = (top = 1.762, side = 0.03, part = 0) => (x, y, z) => Math.min(top - 0.3 * Math.max(0, Math.abs(x + part) - 0.02) + 0.004 * Math.sin(x * 105 + 0.6) - y, z - side - 0.25 * Math.max(0, 1.7 - y));
const ear = (r = 0.03) => (x, y, z) => r - Math.hypot((Math.abs(x) - 0.095) * 0.5, y - 1.672, (z + 0.004) * 1.25), nape = (y0) => (x, y) => y0 + 0.006 * Math.sin(x * 190) - y, burn = (y0) => (x, y, z) => Math.min(y0 - y, z + 0.022); // burn : pas de mèche sur la joue
// Tête nue des deux corps : la mèche garde au moins `min` au-dessus de la peau, et son bord (sur `edge` m) descend jusqu'à elle.
const bare = {}, scalp = (all) => (bare[all] ||= ['m', 'f'].map((k) => dress(BODY[k].B, 0, isHead, {}, makeBody({ bone: 'Head', part: 'Head', tag: 4, k: 0.02 }))));
const cut = (G, K, tris, o = {}) => {
  const rl = o.relief || strands(17, 0.0032), edge = o.edge ?? 0.02, min = o.min ?? 0.005, grow = o.grow ?? 0.012, low = o.low ?? 1.672, H2 = scalp('mf'), near = (x, y, z) => Math.max(...o.open.map((f) => f(x, y, z)));
  const relief = (x, y, z) => { const d = G.dist(x, y, z), k = Math.min(H2[0].dist(x, y, z), H2[1].dist(x, y, z)), e = ss(-edge, 0, near(x, y, z)), r = Math.max(rl(x, y, z), Math.min(grow, d - k + min) - 0.06 * ss(low + 0.02, low - 0.02, y)); return r + (Math.min(grow, d - k + 0.002) - r) * e; };
  return { soft: { G, h: 0.004, tris: K.lod ? (o.lodTris ?? Math.round(tris * 0.42)) : tris, ...(K.lod && o.lodH ? { h: o.lodH } : {}), relief, open: o.open, rim: o.rim ?? 0.005, weight: o.weight, line: o.line, ao: 0.02, crumb: 30 }, trim: o.trim || [] };
};

export function short(K) { const G = skull(0.013, H, false); G.ball([0.03, 1.775, 0.052], [0.05, 0.028, 0.045], { k: 0.03 }); G.cone([0, 1.67, -0.062], [0, 1.622, -0.05], 0.054, 0.042, { k: 0.03 }); return cut(G, K, 400, { open: [face(1.76, 0.03, 0.02), ear(0.032), nape(1.632), burn(1.668)] }); }
// Mèche plate couchée le long du crâne : projette chaque point sur la peau du crâne (S.dist = 0) et décale de 1,4 à 3,6 cm max.
const flatLock = (S, lod, { a0, e0, a1, e1, w0, w1, out0, out1, ao0 = 0.72, ao1 = 0.92 }) => {
  const M = mesh(), C = [0, 1.695, -0.012], nv = lod ? 3 : 5;
  const surf = (a, e, out) => {
    const ce = Math.cos(e), d = [Math.sin(a) * ce, Math.sin(e), Math.cos(a) * ce];
    let r = 0.085;
    for (let k = 0; k < 10; k++) { const p = V.add(C, d, r), val = S(p[0], p[1], p[2]); r -= val * 0.85; }
    const p = V.add(C, d, r + out), h = 0.003;
    const g = V.norm([S(p[0] + h, p[1], p[2]) - S(p[0] - h, p[1], p[2]), S(p[0], p[1] + h, p[2]) - S(p[0], p[1] - h, p[2]), S(p[0], p[1], p[2] + h) - S(p[0], p[1], p[2] - h)]);
    return { p, n: g };
  };
  const rows = [];
  for (let j = 0; j <= nv; j++) {
    const t = j / nv, s = t * t * (3 - 2 * t);
    const a = a0 + (a1 - a0) * s, e = e0 + (e1 - e0) * t - 0.04 * Math.sin(t * Math.PI);
    const out = out0 + (out1 - out0) * Math.sin(t * Math.PI * 0.78);
    const w = (w0 * (1 - t) + w1 * t) * (1 - 0.65 * t * t);
    const ctr = surf(a, e, out);
    const nxt = surf(a + (a1 - a0) * 0.08, e + (e1 - e0) * 0.08 - 0.01, out);
    const tang = V.norm(V.sub(nxt.p, ctr.p));
    const side = V.norm(V.cross(tang, ctr.n));
    const ao = ao0 + (ao1 - ao0) * t;
    if (lod) {
      const pL = V.add(ctr.p, side, -w), pR = V.add(ctr.p, side, w);
      rows.push([M.v(pL, ctr.n, 4, ao * 0.88), M.v(pR, ctr.n, 4, ao * 0.88)]);
    } else {
      const arch = 0.0045 * (1 - 0.5 * t);
      const pL = V.add(V.add(ctr.p, side, -w), ctr.n, -arch * 0.6);
      const pM = V.add(ctr.p, ctr.n, arch);
      const pR = V.add(V.add(ctr.p, side, w), ctr.n, -arch * 0.6);
      const nL = V.norm(V.add(ctr.n, side, -0.35)), nR = V.norm(V.add(ctr.n, side, 0.35));
      rows.push([M.v(pL, nL, 4, ao * 0.82), M.v(pM, ctr.n, 4, ao), M.v(pR, nR, 4, ao * 0.82)]);
    }
  }
  for (let j = 0; j < nv; j++) {
    if (lod) {
      M.quad(rows[j][0], rows[j][1], rows[j + 1][1], rows[j + 1][0]);
    } else {
      M.quad(rows[j][0], rows[j][1], rows[j + 1][1], rows[j + 1][0]);
      M.quad(rows[j][1], rows[j][2], rows[j + 1][2], rows[j + 1][1]);
    }
  }
  return M;
};

export function wild(K) {
  // Calotte lisse près du crâne + 16 mèches plates qui se chevauchent, couchées à 2–3,6 cm hors du crâne (aucun piquant).
  const G = skull(0.013, H, false);
  G.cone([0, 1.665, -0.068], [0, 1.60, -0.072], 0.060, 0.042, { k: 0.035 });
  const S = scalp('mf')[0].dist;
  // 16 mèches en 3 étages chevauchants (a = azimut depuis +Z face, e = élévation rad depuis centre crâne)
  const specs = [
    // Étage 1 : nuque et côtés bas (6 mèches, 1,6 -> 2,5 cm)
    { a0:  2.85, e0: 0.20, a1:  2.95, e1: -0.62, w0: 0.028, w1: 0.015, out0: 0.016, out1: 0.025 },
    { a0: -2.85, e0: 0.20, a1: -2.95, e1: -0.62, w0: 0.028, w1: 0.015, out0: 0.016, out1: 0.025 },
    { a0:  2.35, e0: 0.26, a1:  2.52, e1: -0.54, w0: 0.027, w1: 0.014, out0: 0.016, out1: 0.026 },
    { a0: -2.35, e0: 0.26, a1: -2.52, e1: -0.54, w0: 0.027, w1: 0.014, out0: 0.016, out1: 0.026 },
    { a0:  1.88, e0: 0.34, a1:  2.12, e1: -0.36, w0: 0.025, w1: 0.013, out0: 0.016, out1: 0.025 },
    { a0: -1.88, e0: 0.34, a1: -2.12, e1: -0.36, w0: 0.025, w1: 0.013, out0: 0.016, out1: 0.025 },
    // Étage 2 : couronne moyenne et tempes couchées vers l'arrière (6 mèches, 1,8 -> 3,0 cm)
    { a0:  1.10, e0: 0.72, a1:  1.68, e1: -0.02, w0: 0.026, w1: 0.014, out0: 0.018, out1: 0.029 },
    { a0: -1.10, e0: 0.72, a1: -1.68, e1: -0.02, w0: 0.026, w1: 0.014, out0: 0.018, out1: 0.029 },
    { a0:  1.70, e0: 0.76, a1:  2.22, e1: -0.14, w0: 0.028, w1: 0.015, out0: 0.018, out1: 0.030 },
    { a0: -1.70, e0: 0.76, a1: -2.22, e1: -0.14, w0: 0.028, w1: 0.015, out0: 0.018, out1: 0.030 },
    { a0:  2.55, e0: 0.78, a1:  2.76, e1: -0.22, w0: 0.030, w1: 0.016, out0: 0.018, out1: 0.030 },
    { a0: -2.55, e0: 0.78, a1: -2.76, e1: -0.22, w0: 0.030, w1: 0.016, out0: 0.018, out1: 0.030 },
    // Étage 3 : sommet et mèches frontales rejetées sur les côtés/arrière (4 mèches, 2,0 -> 3,3 cm, front dégagé)
    { a0:  0.42, e0: 0.96, a1:  1.22, e1:  0.34, w0: 0.026, w1: 0.014, out0: 0.019, out1: 0.031 },
    { a0: -0.46, e0: 0.96, a1: -1.26, e1:  0.32, w0: 0.026, w1: 0.014, out0: 0.019, out1: 0.031 },
    { a0:  0.95, e0: 1.18, a1:  2.15, e1:  0.36, w0: 0.030, w1: 0.016, out0: 0.020, out1: 0.031 },
    { a0: -0.95, e0: 1.18, a1: -2.15, e1:  0.36, w0: 0.030, w1: 0.016, out0: 0.020, out1: 0.031 },
  ];
  const trim = specs.map((s) => flatLock(S, K.lod, s));
  return cut(G, K, 220, { lodTris: 72, lodH: 0.007, open: [face(1.758, 0.036), ear(0.028), nape(1.615), burn(1.662)], relief: strands(16, 0.0024), trim });
}
export function long(K) {
  // Couronne + 7 mèches inégales aux bouts effilés (plus de rideau coupé net)
  const G = skull(0.015, H, false), o = { k: 0.03 };
  G.ball([0, 1.775, 0.03], [0.07, 0.032, 0.062], o);
  // Mèches latérales avant (effilées)
  for (const s of [1, -1]) {
    G.chain([[0.072 * s, 1.715, -0.014], [0.078 * s, 1.60, -0.010], [0.090 * s, 1.465, 0.012], [0.098 * s, 1.335 + (s > 0 ? 0.025 : -0.01), 0.046]], [0.019, 0.022, 0.026, 0.007], { k: 0.026 });
  }
  // Masse haute du dos jusqu'aux épaules
  G.chain([[0, 1.685, -0.070], [0, 1.545, -0.085], [0, 1.445, -0.112]], [0.074, 0.066, 0.056], { k: 0.036, s: [1.45, 1, 0.78] });
  // 5 mèches arrière inégales aux bouts effilés (7 au total avec les 2 latérales)
  const backLocks = [
    [-0.082, 1.325, -0.105, 0.028, 0.006],
    [-0.044, 1.268, -0.122, 0.030, 0.007],
    [ 0.002, 1.245, -0.128, 0.032, 0.007],
    [ 0.046, 1.288, -0.120, 0.029, 0.006],
    [ 0.084, 1.345, -0.102, 0.026, 0.006],
  ];
  for (const [bx, yEnd, zEnd, rMid, rTip] of backLocks) {
    G.chain([[bx * 0.72, 1.52, -0.092], [bx * 0.92, 1.41, zEnd * 0.95], [bx, yEnd, zEnd]], [rMid * 1.15, rMid, rTip], { k: 0.022, s: [1.15, 1, 0.72] });
  }
  const hemLock = (x, y, z) => 1.235 + 0.055 * Math.abs(Math.sin(Math.atan2(x, z) * 3.5 + 0.6)) + 0.025 * noise1(x * 28 + 12, 2) - y;
  return cut(G, K, 760, { lodTris: 260, lodH: 0.0075, weight: (x, y) => (y > 1.6 ? 3 : 1), edge: 0.034, line: K.lod ? null : (x, y, z) => y < 1.69 && z > -0.05, open: [face(1.768, 0.036), (x, y, z) => Math.min(1.68 - y, z - 0.012 - 0.35 * Math.max(0, 1.56 - y), 0.068 - Math.abs(x)), hemLock], relief: strands(15, 0.004) });
}
export function pony(K) { const G = skull(0.011, H, false); G.cone([0, 1.7, -0.06], [0, 1.75, -0.125], 0.06, 0.026, { k: 0.04 }); G.chain([[0, 1.757, -0.13], [0, 1.735, -0.175], [0, 1.63, -0.183], [0.006, 1.52, -0.165], [0, 1.44, -0.15]], [0.021, 0.029, 0.033, 0.026, 0.004], { k: 0.012 }); return cut(G, K, 560, { open: [face(1.766, 0.03), ear(0.032), nape(1.632), burn(1.668)], relief: (x, y, z) => (z > -0.14 ? 0.0028 * Math.sin(Math.atan2(x, y - 1.75) * 16) : 0.003 * Math.sin(Math.atan2(x, z + 0.175) * 6)), trim: [horn([[0, 1.752, -0.128], [0, 1.756, -0.143]], [0.026, 0.026], { n: K.lod ? 6 : 9, reg: 3 })] }); }
export function bun(K) { const G = skull(0.012, H, false); G.ball([0, 1.77, 0.025], [0.075, 0.034, 0.066], { k: 0.03 }); G.ball([0, 1.745, -0.137], [0.045, 0.043, 0.036], { k: 0.007 }); return cut(G, K, 500, { open: [face(1.768, 0.03), ear(0.03), nape(1.635), burn(1.668)], relief: (x, y, z) => (z > -0.125 ? 0.0028 * Math.sin(Math.atan2(x, y - 1.75) * 15) : 0.004 * Math.sin(Math.atan2(x, y - 1.745) * 3 + Math.hypot(x, y - 1.745) * 170)), trim: [horn([[0, 1.75, -0.108], [0.002, 1.748, -0.119]], [0.035, 0.034], { n: K.lod ? 7 : 11, reg: 3 })] }); }
export function topknot(K) { const G = skull(0.0095, H, false); G.cone([0, 1.79, -0.03], [0, 1.835, -0.042], 0.04, 0.018, { k: 0.03 }); G.ball([0, 1.855, -0.045], [0.029, 0.027, 0.031], { k: 0.006 }); G.cone([0, 1.86, -0.05], [0.01, 1.85, -0.105], 0.018, 0.003, { k: 0.01 }); return cut(G, K, 460, { open: [face(1.77, 0.0), (x, y, z) => 1.733 - 0.028 * ss(0.02, -0.1, z) - y], relief: (x, y, z) => 0.0028 * Math.sin(Math.atan2(x, z + 0.035) * 19), trim: [horn([[0, 1.828, -0.04], [0, 1.838, -0.0425]], [0.022, 0.022], { n: K.lod ? 6 : 9, reg: 3 })] }); }

// Barbes : la face du corps grossie, bornée par la pommette, la bouche et la gorge.
const jaw = (K, g) => dress(BODY[K.b].B, g, (q) => isHead(q) && q.min[1] < 1.66, H, makeBody({ bone: 'Head', part: 'Head', tag: 4, k: 0.02 })), top = (y0, up, x0 = 0.03) => (x, y) => y - y0 - up * ss(x0, x0 + 0.035, Math.abs(x)), mouth = (w, h) => (x, y, z) => Math.min((1 - Math.hypot(x / w, (y - 1.604) / h)) * h, z - 0.06), back = (z0) => (x, y, z) => z0 - z;
export function beardFull(K) { const G = jaw(K, 0.0085); G.chain([[0, 1.6, 0.066], [0, 1.55, 0.086], [0, 1.485, 0.092]], [0.05, 0.044, 0.008], { k: 0.022 }); for (const s of [1, -1]) G.cone([0.045 * s, 1.585, 0.045], [0.026 * s, 1.51, 0.082], 0.028, 0.006, { k: 0.02 }); for (const s of [1, -1]) G.chain([[0.004 * s, 1.632, 0.108], [0.03 * s, 1.622, 0.098], [0.048 * s, 1.596, 0.08]], [0.009, 0.0095, 0.004], { k: 0.006 }); return cut(G, K, 370, { open: [top(1.64, 0.045), mouth(0.022, 0.0085), back(0.012)], low: 1.5, edge: 0.014, relief: (x, y, z) => 0.0035 * Math.sin(x * 210 + 2 * Math.sin(y * 60)) }); }
export function beardShort(K) { return cut(jaw(K, 0.0045), K, 260, { open: [top(1.622, 0.048, 0.036), mouth(0.03, 0.013), back(0.018), (x, y, z) => Math.min(1.5815 - y, 0.062 - z)], relief: (x, y) => 0.0015 * Math.sin(x * 260 + y * 90), rim: 0.004, min: 0.0035, low: 1.5, edge: 0.012 }); }
export function goatee(K) { const G = jaw(K, 0.006); G.chain([[0, 1.585, 0.082], [0, 1.545, 0.093], [0, 1.5, 0.094]], [0.022, 0.02, 0.004], { k: 0.016 }); return cut(G, K, 210, { open: [(x, y) => y - 1.592, (x) => Math.abs(x) - 0.031, back(0.05)], low: 1.5, edge: 0.01, relief: (x) => 0.0022 * Math.sin(x * 260) }); }
export function mustache(K) { const G = makeBody({ bone: 'Head', part: 'Head', tag: 4, k: 0.004 }); for (const s of [1, -1]) G.chain([[0.002 * s, 1.632, 0.103], [0.022 * s, 1.627, 0.1], [0.042 * s, 1.61, 0.086], [0.053 * s, 1.612, 0.077]], [0.0085, 0.0098, 0.0062, 0.0022], { k: 0.006 }); return { soft: { G, h: 0.0022, tris: K.lod ? 60 : 130, relief: (x) => 0.0008 * Math.sin(x * 330), all: true, ao: 0.01, rim: 0 } }; }
