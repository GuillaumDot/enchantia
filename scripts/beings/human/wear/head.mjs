// scripts/beings/human/wear/head.mjs — Coiffes : capuches et camail (souples, du crâne aux épaules), casques de fer (tournés ou battus),
// chapeaux. Le crâne du corps est la forme : une coiffe s'y pose à quelques millimètres.
import { BODY, dress, isTorso, isArm, ss, noise1, hash, folds, sum } from './base.mjs';
import { makeBody } from '../../sdf.mjs';
import { girdle, strap, block, horn, lathe, sheet, on, V, reach, mesh } from './trim.mjs';
const BRASS = [0.5, 0.31, 0.08], GOLD = [0.78, 0.5, 0.1], C = [0, 1.695, 0], TAU = Math.PI * 2;
// Crâne lissé (sans nez ni oreilles), grossi de g.
export function skull(g, o = {}, face = true) { const G = makeBody({ bone: 'Head', part: 'Head', tag: 8, k: 0.03, ...o }); G.ball([0, 1.699, -0.013], [0.083 + g, 0.1015 + g, 0.108 + g]); G.ball([0, 1.727, 0.032], [0.075 + g, 0.06 + g, 0.062 + g]); G.ball([0, 1.68, -0.008], [0.09 + g, 0.034 + g, 0.03 + g], { k: 0.024 }); if (face) G.ball([0, 1.645, 0.034], [0.07 + g, 0.078 + g, 0.064 + g]); return G; }
const oval = (y0, w, h, z0, p = 2) => (x, y, z) => Math.min((1 - Math.pow(Math.pow(Math.abs(x) / w, p) + Math.pow(Math.abs(y - y0) / h, p), 1 / p)) * Math.min(w, h), z - z0);
const mantle = (G, b, g, o) => dress(b.B, g, (q) => isTorso(q) || isArm(q), o, G), low = (y0, f) => (x, y, z) => y0 - y + (f ? f(Math.atan2(x, z)) : 0);

// Capuche : pointe tombante derrière, gorge ouverte, pèlerine courte.
export function hood(K) {
  const b = BODY[K.b], G = skull(0.026); G.chain([[0, 1.76, -0.05], [0, 1.795, -0.125], [0, 1.765, -0.185]], [0.075, 0.05, 0.016], { k: 0.04 }); G.cone([0, 1.44, -0.014], [0, 1.64, -0.016], b.neck + 0.034, b.neck + 0.026, { bone: 'Neck', part: 'Torso', k: 0.04 }); mantle(G, b, 0.034, { tag: 8, k: 0.035 });
  const face = oval(1.655, 0.071, 0.113, 0.0), relief = (x, y, z) => 0.006 * Math.sin(Math.atan2(x, z) * 8 + y * 14) * ss(1.6, 1.45, y);
  return { arms: true, soft: { G, h: 0.0045, tris: K.lod ? 170 : 500, relief, open: [face, low(1.335, (a) => 0.018 * Math.cos(a * 2))], marks: K.lod ? [] : [[oval(1.655, 0.084, 0.127, 0.0), 9]], line: (x, y, z) => z > -0.03 && y > 1.52, rim: 0.007 } };
}
// Coule : capuche profonde qui cache le visage dans l'ombre, longue pèlerine à plis.
export function cowl(K) {
  const b = BODY[K.b], G = skull(0.036); G.ball([0, 1.705, 0.05], [0.112, 0.132, 0.108], { k: 0.04 }); G.cone([0, 1.75, -0.07], [0, 1.72, -0.15], 0.07, 0.035, { k: 0.04 }); G.cone([0, 1.42, -0.014], [0, 1.62, -0.006], b.neck + 0.05, b.neck + 0.04, { bone: 'Neck', part: 'Torso', k: 0.05 }); mantle(G, b, 0.038, { tag: 8, k: 0.04 }); G.ball([0, 1.47, 0.07], [0.085, 0.045, 0.06], { bone: 'Chest', part: 'Torso', k: 0.04 }); // le drap s'amasse sous le menton
  const relief = sum((x, y, z) => 0.009 * Math.sin(Math.atan2(x, z) * 9 + 1) * ss(1.52, 1.34, y), (x, y) => 0.004 * Math.sin(y * 95) * ss(1.4, 1.46, y) * ss(1.58, 1.52, y));
  return { arms: true, soft: { G, h: 0.005, tris: K.lod ? 180 : 540, relief, open: [oval(1.68, 0.083, 0.128, 0.095), low(1.285, (a) => 0.03 * Math.cos(a * 2) + 0.008 * Math.sin(a * 9))], marks: K.lod ? [] : [[low(1.302, (a) => 0.03 * Math.cos(a * 2) + 0.008 * Math.sin(a * 9)), 9]], line: (x, y, z) => z > 0.0 && y > 1.52, rim: 0.012 } };
}
// Camail : mailles serrées au crâne, ovale du visage, bavette sur les épaules, bandeau de cuir.
export function coif(K) {
  const b = BODY[K.b], G = skull(0.011, { tag: 11 }); G.cone([0, 1.44, -0.012], [0, 1.62, -0.006], b.neck + 0.018, b.neck + 0.008, { bone: 'Neck', part: 'Torso', k: 0.03 }); mantle(G, b, 0.024, { tag: 11, k: 0.03 }); const f = (x, y, z) => G.dist(x, y, z), teeth = (a) => 0.02 * Math.abs(((a * 10 / Math.PI) % 2 + 2) % 2 - 1);
  return { arms: true, soft: { G, h: 0.0045, tris: K.lod ? 180 : 500, open: [oval(1.665, 0.06, 0.083, 0.0, 2.4), low(1.385, teeth)], rim: 0.005 }, trim: [{ ...girdle(f, (a) => 1.752 - 0.018 * (1 - Math.cos(a)), 0.02, { n: K.n(18), out: 0.005, reg: 3 }), bone: 'Head' }] };
}
// Bassinet : timbre en ogive battu d'une pièce, visage ouvert, camail lacé au bord.
export function bascinet(K) {
  const b = BODY[K.b], G = skull(0.017, { tag: 6 }); G.cone([0, 1.735, -0.02], [0, 1.868, -0.055], 0.1, 0.008, { k: 0.05 }); const f = (x, y, z) => G.dist(x, y, z), face = oval(1.645, 0.066, 0.104, 0.0, 2.6), A = makeBody({ tag: 11, k: 0.03, bone: 'Neck', part: 'Torso' }); A.cone([0, 1.42, -0.012], [0, 1.66, -0.004], b.neck + 0.03, 0.102, { s: [1, 1, 1.08] }); mantle(A, b, 0.027, { tag: 11, k: 0.03 }); const nails = [];
  if (!K.lod) for (const a of [-2.7, -2.1, -1.55, 1.55, 2.1, 2.7]) { const o = on(f, 1.605, a, 0.001); nails.push({ ...block(o.p, o.g, [0, 1, 0], [0.006, 0.006, 0.004], 6, 0.92, 0.4), bone: 'Head' }); }
  return { arms: true, soft: [{ G, h: 0.004, tris: K.lod ? 110 : 330, open: [face, low(1.59)], marks: K.lod ? [] : [], rim: 0.006, bone: 'Head' }, { G: A, h: 0.005, tris: K.lod ? 90 : 240, open: [oval(1.67, 0.064, 0.1, 0.0, 2.6), (x, y) => y - 1.612, low(1.375, (a) => 0.016 * Math.abs(((a * 9 / Math.PI) % 2 + 2) % 2 - 1))], rim: 0.005 }], trim: nails };
}
const dome = (top, y0, n, p = 1) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n * Math.PI / 2; return [Math.pow(Math.sin(t), p), y0 + (top - y0) * Math.cos(t)]; });
const head = (m) => ({ ...m, bone: 'Head' }), ell = (sx, sz, cz) => (x, y, z) => (Math.hypot(x / sx, (z - cz) / sz) - 1) * Math.min(sx, sz);
// Heaume : baril à fond plat, fente des yeux, croix de laiton, trous d'aération d'un côté.
export function greathelm(K) {
  const s = [0.108, 0.13], c = [0, 0, 0.003], f = ell(s[0], s[1], c[2]), n = K.n(20), T = [lathe([[0, 1.872], [0.6, 1.868], [0.9, 1.856, 6, 1], [1, 1.79], [1, 1.665, 6, 1], [0.985, 1.6], [0.9, 1.535]], { n, s, c, reg: 6, rim: 0.06 })], dark = (a, y, w, h) => { const o = on(f, y, a, -0.0015, [0, c[2]]); return block(o.p, o.g, [0, 1, 0], [w, h, 0.0025], 3, 0.04, 0.95); };
  for (const q of [1, -1]) T.push(dark(0.3 * q, 1.697, 0.03, 0.0058)); T.push(...[strap(f, [[0, 1.79, 0.135], [0, 1.7, 0.135], [0, 1.62, 0.133]], 0.022, { n: 3, out: 0.006, reg: 10 }), girdle(f, 1.728, 0.018, { n, out: 0.005, reg: 10, c: [0, c[2]] })].map((m) => ({ ...m, rgb: BRASS }))); if (!K.lod) { T.push(girdle(f, 1.671, 0.014, { n, out: 0.004, reg: 6, c: [0, c[2]] })); for (let i = 0; i < 6; i++) T.push(dark(0.42 + (i % 3) * 0.2, 1.645 - Math.floor(i / 3) * 0.022, 0.0052, 0.0052)); }
  return { trim: T.map(head) };
}
// Calotte : bol bas, bandeau riveté, arête de renfort.
export function skullcap(K) {
  const s = [0.0965, 0.12], c = [0, 0, -0.01], f = (x, y, z) => Math.hypot(x / s[0], (y - 1.722) / 0.102, (z - c[2]) / s[1]) * 0.1 - 0.1, n = K.n(20), T = [lathe([...dome(1.824, 1.722, K.lod ? 3 : 5), [1.035, 1.721, 6, 1], [1.045, 1.697, 6, 1]], { n, s, c, reg: 6, rim: 0.05, dy: (a, j) => (j ? -0.01 * (1 - Math.cos(a)) * 0.5 : 0) })];
  T.push(strap(f, [[0, 1.725, 0.112], [0, 1.8, 0.065], [0, 1.824, -0.01], [0, 1.795, -0.085], [0, 1.715, -0.13]], 0.02, { n: K.n(8), out: 0.005, reg: 6 })); if (!K.lod) for (let i = 0; i < 10; i++) { const a = (i + 0.5) / 10 * TAU, d = [Math.sin(a) / s[0], 0, Math.cos(a) / s[1]]; T.push(block([Math.sin(a) * s[0] * 1.045, 1.709 - 0.005 * (1 - Math.cos(a)), c[2] + Math.cos(a) * s[1] * 1.045], d, [0, 1, 0], [0.005, 0.005, 0.0035], 9, 0.92, 0.4)); } return { trim: T.map(head) };
}
// Casque à nasal : cône à quatre quartiers, bandeau, barre de nez.
export function nasal(K) {
  const s = [0.0985, 0.122], c = [0, 0, -0.01], n = K.lod ? 12 : 24, T = [lathe([[0, 1.868], [0.16, 1.852], [0.46, 1.812], [0.76, 1.766], [0.95, 1.726], [1.0, 1.712, 6, 1], [1.045, 1.711, 6, 1], [1.05, 1.685, 6, 1]], { n, s, c, reg: 6, rim: 0.05, wob: (a, j) => (j < 5 ? 0.05 * Math.pow(Math.abs(Math.cos(a * 2)), 10) : 0) })], y = [1.712, 1.68, 1.638], z = [0.119, 0.127, 0.13];
  T.push(sheet((u, v) => { const i = Math.min(1, Math.floor(v * 2)), t = v * 2 - i, w = 0.0105 + 0.006 * ss(0.4, 1, v), X = (u - 0.5) * 2; return [X * w, y[i] + (y[i + 1] - y[i]) * t, z[i] + (z[i + 1] - z[i]) * t - 0.004 * X * X]; }, { nu: 2, nv: 3, th: 0.006, reg: 6, out: [0, 0, 1] })); return { trim: T.map(head) };
}
// Chapel de fer : timbre bas et large bord en pente, arête.
export function kettle(K) {
  const s = [0.0985, 0.12], c = [0, 0, -0.008], n = K.n(24); return { trim: [lathe([...dome(1.836, 1.738, K.lod ? 3 : 5), [1.02, 1.722, 6, 1], [1.5, 1.7], [1.86, 1.672, 6, 1], [1.8, 1.666, 6, 1], [1.0, 1.708]], { n, s, c, reg: 6, rim: 0, wob: (a, j) => 0.02 * (j < 5 ? Math.pow(Math.abs(Math.cos(a)), 14) : 0) }), lathe([[1.03, 1.742, 9, 1], [1.045, 1.733, 9], [1.04, 1.72, 9, 1]], { n, s, c, reg: 9, rim: 0.01 })].map(head) };
}
// Casque à cornes : bol à croisillon, garde-joues de cuir, deux cornes annelées.
export function horned(K) {
  const s = [0.1, 0.122], c = [0, 0, -0.01], f = (x, y, z) => Math.hypot(x / s[0], (y - 1.724) / 0.11, (z - c[2]) / s[1]) * 0.1 - 0.1, n = K.n(20), T = [lathe([...dome(1.834, 1.724, K.lod ? 3 : 5), [1.04, 1.723, 6, 1], [1.05, 1.694, 6, 1]], { n, s, c, reg: 6, rim: 0.05 }), strap(f, [[0, 1.725, 0.114], [0, 1.808, 0.065], [0, 1.834, -0.01], [0, 1.803, -0.085], [0, 1.72, -0.132]], 0.022, { n: K.n(8), out: 0.006, reg: 9 })], H = [];
  for (const q of [1, -1]) { const P = [[0.088, 1.765, 0], [0.122, 1.775, 0.004], [0.162, 1.795, 0.012], [0.19, 1.838, 0.022], [0.195, 1.888, 0.034], [0.18, 1.93, 0.046]].map((p) => [p[0] * q, p[1], p[2]]); H.push(horn(P, [0.027, 0.0255, 0.0225, 0.0175, 0.011, 0.0025], { n: K.lod ? 5 : 8, reg: 10 })); T.push(horn([P[0], V.mix(P[0], P[1], 0.75)], [0.033, 0.0305], { n: K.lod ? 6 : 10, reg: 9 })); }
  return { trim: [...T.map(head), ...H.map((m) => ({ ...m, bone: 'Head', mat: 1, rgb: [0.5, 0.4, 0.25] }))] };
}
// Chapeau de paille : calotte ronde, large bord ondulé, ruban.
export function straw(K) {
  const s = [0.106, 0.125], c = [0, 0, -0.008], n = K.n(26), w = (a, j) => (j >= 5 ? 0.09 * Math.sin(a * 3 + 1) * (j === 6 || j === 7 ? 1 : 0) : 0), dy = (a, j) => (j >= 6 && j <= 7 ? 0.014 * Math.sin(a * 2 + 0.6) + 0.007 * Math.sin(a * 5) : 0), rgb = [0.46, 0.33, 0.12];
  return { trim: [{ ...lathe([[0, 1.868], [0.5, 1.862], [0.84, 1.838], [0.98, 1.79], [1.03, 1.752], [1.08, 1.737], [2.55, 1.704, 10, 1], [2.52, 1.697, 10, 1], [1.02, 1.727]], { n, s, c, reg: 10, rim: 0, wob: w, dy }), rgb }, lathe([[1.035, 1.782, 3, 1], [1.06, 1.767, 3], [1.085, 1.742, 3, 1]], { n, s, c, reg: 3, rim: 0.01 })].map(head) };
}
// Bonnet de cuir : quatre quartiers cousus, oreillettes, cordons.
export function cap(K) {
  const G = skull(0.0185, {}, true), line = (x, y, z) => { const a = Math.abs(Math.atan2(x, z)); return (1.738 - 0.112 * Math.exp(-((a - 1.68) ** 2) / 0.16) - 0.075 * ss(1.9, 2.7, a)) - y; }, relief = (x, y, z) => 0.0035 * Math.exp(-(Math.sin(2 * Math.atan2(x, z + 0.012)) ** 2) / 0.01), T = [];
  G.ball([0.012, 1.778, 0.045], [0.074, 0.037, 0.058], { k: 0.03 }); // la mèche du front tient dessous
  if (!K.lod) { T.push(block([0, 1.815, -0.013], [0, 1, 0], [0, 0, 1], [0.009, 0.009, 0.006], 3, 0.8, 0.7)); for (const q of [1, -1]) T.push(horn([[0.092 * q, 1.64, 0.003], [0.082 * q, 1.59, 0.03], [0.07 * q, 1.535, 0.05]], [0.0035, 0.0035, 0.003], { n: 4, reg: 3 })); }
  return { soft: { G, h: 0.004, tris: K.lod ? 150 : 370, relief, open: [line], marks: K.lod ? [] : [[(x, y, z) => line(x, y, z) + 0.011, 3]], rim: 0.007 }, trim: T };
}
// Bandana : toile tendue sur le crâne, nœud et deux pans à la nuque.
export function bandana(K) {
  const G = skull(0.0075, {}, false), line = (x, y, z) => { const a = Math.abs(Math.atan2(x, z)); return 1.748 - 0.07 * ss(0.5, 2.6, a) - y; }, relief = (x, y, z) => 0.0028 * Math.sin((y - 1.7) * 210 + Math.abs(Math.atan2(x, z)) * 5) * ss(1.79, 1.74, y), T = [block([0, 1.683, -0.129], [0, 0, -1], [0, 1, 0], [0.017, 0.013, 0.011], 8, 0.75, 0.6)];
  for (const [q, l] of [[1, 0.12], [-1, 0.095]]) for (const o of [[0, 0, -1], [0, 0, 1]]) T.push(sheet((u, v) => [(0.012 + 0.024 * v) * q + (u - 0.5) * (0.018 + 0.022 * v), 1.68 - l * v, -0.136 - 0.02 * Math.sin(v * 2.4) - 0.004 * u - (o[2] < 0 ? 0.002 : 0)], { nu: 1, nv: K.lod ? 1 : 3, th: 0, reg: 8, out: o }));
  return { soft: { G, h: 0.004, tris: K.lod ? 120 : 300, relief, open: [line], rim: 0.005 }, trim: T };
}
// Bonnet de fourrure : gros bourrelet de toison, calotte de peau.
export function fur(K) {
  const G = skull(0.017, { tag: 3 }, false), n = K.lod ? 11 : 20, P = Array.from({ length: n + 1 }, (_, i) => { const a = i / n * TAU; return [Math.sin(a) * 0.099, 1.752 - 0.022 * (1 - Math.cos(a)) * 0.5, -0.012 + Math.cos(a) * 0.12]; }), R = P.map((_, i) => 0.027 + 0.008 * hash((i % n) + 5));
  return { soft: { G, h: 0.0045, tris: K.lod ? 70 : 170, open: [(x, y) => 1.752 - y], rim: 0 }, trim: [horn(P, R, { n: K.lod ? 5 : 8, reg: 10, flat: 1.15 })] };
}
// Cercle d'or : bandeau fin qui monte au front, pierre.
export function circlet(K) {
  const G = skull(0.013, {}, false), f = G.dist, Y = (a) => 1.752 - 0.012 * (1 - Math.cos(a)) + 0.012 * Math.exp(-(Math.atan2(Math.sin(a), Math.cos(a)) ** 2) / 0.05), o = on(f, 1.768, 0, 0.006);
  return { trim: [{ ...girdle(f, Y, 0.016, { n: K.n(26), out: 0.0055, reg: 10, ao: 0.86 }), rgb: GOLD }, { ...block(V.add(o.p, [0, -0.004, 0]), o.g, [0, 1, 0], [0.0095, 0.0125, 0.006], 10, 0.7, 0.8), rgb: GOLD }, { ...block(V.add(o.p, [0, -0.004, 0.005]), o.g, [0, 1, 0], [0.0062, 0.0088, 0.005], 10, 1, 0.55), rgb: [0.42, 0.02, 0.03] }] };
}
