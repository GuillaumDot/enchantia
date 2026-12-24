// scripts/beings/human/wear/hats.mjs — Coiffes de drap et de lin cousues par les tailleurs (textile.js) : voile, béguin, chaperon à
// bourrelet, chapeau de feutre à plume, bonnet de laine à pointe. Même contrat que head.mjs ; toutes à la région 8 (couleur de coiffe).
import { BODY, dress, isTorso, isArm, ss, bump } from './base.mjs';
import { skull } from './head.mjs';
import { girdle, strap, block, horn, lathe, sheet, on, V } from './trim.mjs';
const TAU = Math.PI * 2, tipped = (m) => ({ ...m, bone: 'Head' }), oval = (y0, w, h, z0) => (x, y, z) => Math.min((1 - Math.hypot(x / w, (y - y0) / h)) * Math.min(w, h), z - z0);
const face = oval(1.652, 0.074, 0.107, 0.0);

// Voile : pans larges et lisses, 3-4 grands plis derrière les épaules, ourlet de 1,5 cm, bande sous le menton.
export function veil(K) {
  const b = BODY[K.b], G = skull(0.02, { tag: 8 });
  G.cone([0, 1.7, -0.045], [0, 1.35, -0.080], 0.102, 0.165, { bone: 'Neck', part: 'Torso', k: 0.055, s: [1.08, 1, 0.74] });
  dress(b.B, 0.032, (q) => isTorso(q) || isArm(q), { tag: 8, k: 0.038 }, G);
  // 3-4 grands plis lisses uniquement derrière les épaules (jamais de stries fines type cheveux)
  const relief = (x, y, z) => {
    const a = Math.atan2(x, z), backW = ss(0.95, 1.85, Math.abs(a));
    return 0.010 * Math.sin(a * 4 + 0.35) * backW * ss(1.66, 1.40, y);
  };
  const front = (x, y, z) => Math.min(z + 0.018 - 0.05 * ss(1.6, 1.42, y), 1.602 - y);
  const low = (a) => 1.39 - 0.08 * ss(1.4, Math.PI, Math.abs(a)) + 0.008 * Math.cos(a * 3);
  const f = (x, y, z) => G.dist(x, y, z);
  const skin = skull(0.002).dist;
  const trim = [
    tipped(girdle(f, (a) => 1.757 - 0.02 * (1 - Math.cos(a)), 0.016, { n: K.n(20), out: 0.005, reg: 9 })),
    // Bande de lin sous le menton (guimpe)
    ...(K.lod ? [] : [1, -1].map((q) => strap(skin, [[0.086 * q, 1.665, 0.008], [0.076 * q, 1.615, 0.032], [0.046 * q, 1.578, 0.058], [0.002 * q, 1.565, 0.068]], 0.018, { n: 4, out: 0.005, reg: 8 }))),
  ];
  return {
    arms: true,
    soft: { G, h: K.lod ? 0.0075 : 0.0055, tris: K.lod ? 150 : 410, relief, open: [face, front, (x, y, z) => low(Math.atan2(x, z)) - y, (x, y) => Math.abs(x) - 0.21], marks: K.lod ? [] : [[(x, y, z) => low(Math.atan2(x, z)) + 0.015 - y, 9]], line: (x, y, z) => y < 1.66, rim: 0.015 },
    trim,
  };
}
// Béguin : coiffe de lin serrée, liée sous le menton.
export function biggin(K) {
  const G = skull(0.0145, {}, true), line = (x, y, z) => { const a = Math.abs(Math.atan2(x, z)); return 1.752 - 0.128 * ss(0.7, 1.55, a) - 0.02 * ss(1.9, 2.8, a) - y; }, seam = (x) => 0.0035 * Math.exp(-(x * x) / 0.00006), T = [], skin = skull(0.001).dist;
  if (!K.lod) for (const q of [1, -1]) T.push(strap(skin, [[0.085 * q, 1.648, 0.012], [0.074 * q, 1.61, 0.03], [0.045 * q, 1.578, 0.055], [0.002 * q, 1.567, 0.066]], 0.011, { n: 5, out: 0.004, reg: 8 }));
  return { soft: { G, h: 0.004, tris: K.lod ? 140 : 340, relief: seam, open: [line], marks: K.lod ? [] : [[(x, y, z) => line(x, y, z) + 0.009, 9]], rim: 0.005 }, trim: T };
}
// Chaperon : gros bourrelet de drap, crête froncée d'un côté, cornette qui tombe sur l'épaule.
export function chaperon(K) {
  const G = skull(0.018, { tag: 8 }, false), n = K.lod ? 12 : 22, P = Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * TAU; return [Math.sin(a) * 0.101, 1.757 - 0.018 * (1 - Math.cos(a)) * 0.5, -0.012 + Math.cos(a) * 0.12]; }), R = P.map((_, i) => 0.0335 + 0.0035 * Math.sin((i / n) * TAU * 7));
  const X = -1, tail = (o) => sheet((u, v) => { const y = 1.75 - 0.33 * v; return [X * (0.106 + 0.034 * Math.sin(v * 1.7) + 0.012 * Math.sin(u * 7)), y, -0.045 + 0.075 * u + 0.05 * v + 0.006 * Math.sin(v * 9)]; }, { nu: 2, nv: K.lod ? 3 : 6, th: 0, reg: 8, out: o });
  const crest = horn([[X * 0.02, 1.79, 0.03], [X * 0.055, 1.832, 0.0], [X * 0.085, 1.822, -0.04], [X * 0.108, 1.775, -0.052]], [0.034, 0.042, 0.034, 0.016], { n: K.lod ? 5 : 8, reg: 8, flat: 0.55 });
  return { soft: { G, h: 0.0045, tris: K.lod ? 70 : 170, open: [(x, y) => 1.755 - y], rim: 0 }, trim: [horn(P, R, { n: K.lod ? 5 : 8, reg: 8, flat: 1.05 }), crest, tail([X, 0, 0]), tail([-X, 0, 0])] };
}
// Chapeau de feutre : calotte pincée, large bord relevé d'un côté, ruban et plume.
export function felt(K) {
  const s = [0.105, 0.125], c = [0, 0, -0.008], n = K.n(26), dy = (a, j) => (j >= 6 && j <= 7 ? 0.05 * bump(((a - TAU / 4 + Math.PI) % TAU) - Math.PI, 0.75) - 0.012 * Math.cos(a) : j <= 1 ? -0.016 * bump(Math.sin(a), 0.5) * j : 0), T = [lathe([[0, 1.868, 8], [0.55, 1.882, 8], [0.86, 1.872, 8], [0.96, 1.82, 8], [1.03, 1.756, 8], [1.09, 1.74, 8], [1.95, 1.724, 8, 1], [1.93, 1.716, 8, 1], [1.02, 1.728, 8]], { n, s, c, reg: 8, rim: 0, dy }), lathe([[1.0, 1.793, 9, 1], [1.055, 1.776, 9], [1.085, 1.752, 9, 1]], { n, s, c, reg: 9, rim: 0.01 })];
  if (!K.lod) for (const o of [[1, 0, 0], [-1, 0, 0]]) T.push({ ...sheet((u, v) => [0.112 + 0.016 * Math.sin(v * 2.6), 1.772 + 0.115 * Math.sin(v * 1.75) + (u - 0.5) * 0.034 * Math.sin(Math.PI * Math.min(1, v * 0.86 + 0.14)), 0.03 - 0.21 * v], { nu: 2, nv: 6, th: 0, reg: 10, out: o }), rgb: [0.34, 0.27, 0.18] });
  return { trim: T.map(tipped) };
}
// Bonnet de laine : ourlet roulé, longue pointe qui retombe sur la nuque et le côté.
export function tuque(K) {
  const G = skull(0.0175, {}, false); G.chain([[0, 1.8, -0.04], [0.03, 1.812, -0.115], [0.062, 1.745, -0.158], [0.075, 1.672, -0.15]], [0.075, 0.056, 0.036, 0.02], { k: 0.035 });
  const line = (x, y, z) => 1.747 - 0.05 * ss(0.8, 2.6, Math.abs(Math.atan2(x, z))) - y, relief = (x, y, z) => 0.0022 * Math.sin(Math.atan2(x, z) * 34), n = K.lod ? 11 : 20, f = G.dist, P = Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * TAU, y = 1.75 - 0.05 * ss(0.8, 2.6, Math.min(a, TAU - a)); return on(f, y, a, 0.002).p; });
  return { soft: { G, h: 0.0045, tris: K.lod ? 120 : 330, relief, open: [line], rim: 0.004 }, trim: [horn(P, P.map(() => 0.0135), { n: K.lod ? 4 : 6, reg: 8 }), ...(K.lod ? [] : [horn([[0.077, 1.675, -0.15], [0.08, 1.655, -0.15], [0.08, 1.632, -0.149]], [0.008, 0.017, 0.012], { n: 6, reg: 9 })])] };
}
