// scripts/decor/moot.mjs — La place publique : l'estrade où l'on parle et où l'on juge (6 x 4 m, 3 cases sur 2 : moot_spot.js), la potence
// dressée la veille d'une pendaison, le poteau du pilori, la dalle d'un hameau trop serré. Façade +Z : la foule. Le plancher de
// l'estrade (0,42 m) se foule (tablier : tools/foot.mjs) ; deux marches de chaque côté ; jupe de planches jusqu'à -0,35 m,
// pour une place un peu penchée. L'orateur se tient à l'origine, l'accusé en +2, la corde en -2 : rien ne dépasse du plancher à ces endroits.
import { THREE, box, cyl, limb, slab } from './kit.mjs';

const H = Math.PI / 2, PLANK = 0x674b31, OLD = 0x6b5843, DARK = 0x38281b, IRON = 0x3e4044, STONE = 0x625e56, STONE_L = 0x78736a, HEMP = 0x8a7a58, CRIMSON = 0x6e2222, IVORY = 0x8d8576;
const tint = (c, k) => [16, 8, 0].reduce((a, s) => a | (Math.min(255, Math.round(((c >> s) & 255) * k)) << s), 0);
const B = (m, mat, col, s, at, o = {}) => m.put(box(s[0], s[1], s[2]), mat, col, { at, ...o });
const rock = (m, mat, col, r, at) => m.put(new THREE.DodecahedronGeometry(r, 0), mat, col, { at, sc: [m.r(0.9, 1.2), m.r(0.6, 0.8), m.r(0.9, 1.15)], rot: [m.r(0, 3), m.r(0, 3), m.r(0, 3)] });
const W = 'wood_board', S = 'stone_footing', Y = 0.42;

export const MODELS = {
  // Estrade : 18 planches en long, longerons apparents, jupe, deux marches par côté, garde-corps bas au fond et deux mâts à fanion.
  moot_stage: { spec: { fit: [6.9, 6], h: [3.3, 3.5], tris: 1056, minY: -0.35, nodes: ['cloth'] }, build(m) {
    const z0 = -2.95, z1 = 0.95, n = 13, w = (z1 - z0) / n;
    for (let k = 0; k < n; k++) { // planches posées en long, en deux longueurs croisées ; bouts un peu inégaux
      const z = z0 + (k + 0.5) * w, cut = k & 1 ? -0.9 : 1.1;
      for (const [a, b] of [[-2.95 - m.r(0, 0.04), cut], [cut, 2.95 + m.r(0, 0.04)]]) B(m, W, tint(k % 3 ? PLANK : OLD, m.r(0.86, 1.1)), [b - a - 0.012, 0.06, w - 0.014], [(a + b) / 2, Y - 0.03, z], { ao: 0, jit: 0.08 });
    }
    B(m, W, 0x1c140e, [5.66, 0.02, 3.76], [0, 0.09, -1], { ao: 0, jit: 0 });                                                 // le dessous, sombre entre les planches
    for (const x of [-2.9, 2.9]) B(m, W, DARK, [0.12, 0.14, 3.9], [x, Y - 0.12, -1], { ao: 0 });
    for (const z of [z0 + 0.03, z1 - 0.03]) B(m, W, DARK, [5.9, 0.14, 0.12], [0, Y - 0.12, z], { ao: 0 });
    for (let k = 0; k < 12; k++) B(m, W, tint(k & 1 ? OLD : PLANK, m.r(0.7, 0.92)), [0.46, 0.68, 0.035], [-2.62 + k * 0.476, -0.01, z1 - 0.06], { jit: 0.08 }); // jupe de face
    for (const x of [-2.86, 2.86]) for (let k = 0; k < 8; k++) B(m, W, tint(k & 1 ? OLD : PLANK, m.r(0.7, 0.9)), [0.035, 0.68, 0.46], [x, -0.01, -2.7 + k * 0.476], { jit: 0.08 });
    B(m, W, tint(OLD, 0.75), [5.7, 0.68, 0.035], [0, -0.01, z0 + 0.06]);
    for (const s of [-1, 1]) { B(m, W, PLANK, [0.44, 0.05, 1.3], [s * 3.2, 0.22, -0.6], { ao: 0.1 }); for (const z of [-1.18, -0.02]) B(m, W, DARK, [0.4, 0.56, 0.07], [s * 3.17, -0.07, z]); } // une marche de chaque côté
    for (const x of [-2.86, 2.86]) for (const z of [z1 - 0.1, z0 + 0.1]) rock(m, S, z > 0 ? STONE_L : STONE, 0.19, [x, -0.02, z]);
    for (const x of [-2.85, 0, 2.85]) B(m, W, DARK, [0.1, 0.86, 0.1], [x, Y + 0.4, z0 + 0.06], { ao: 0 });                 // garde-corps du fond
    B(m, W, DARK, [5.86, 0.09, 0.12], [0, Y + 0.84, z0 + 0.06], { ao: 0 }); B(m, W, OLD, [5.7, 0.07, 0.05], [0, Y + 0.45, z0 + 0.06], { ao: 0 });
    for (const x of [-2.85, 2.85]) { B(m, W, DARK, [0.1, 1.85, 0.1], [x, Y + 1.7, z0 + 0.06], { ao: 0 }); B(m, W, DARK, [0.06, 0.06, 0.66], [x, Y + 2.42, z0 + 0.32], { ao: 0 }); }
    m.mat('cloth_banner', { double: true, rough: 0.95 });
    m.in('cloth', () => { for (const x of [-2.85, 2.85]) { // fanions pendus à leur traverse, rouge à bande claire
      const pan = (y0, y1, c, d) => m.put(new THREE.PlaneGeometry(0.54, y0 - y1).rotateY(H), 'cloth_banner', c, { at: [x + d, (y0 + y1) / 2, z0 + 0.34], ao: 0, jit: 0.04 });
      pan(Y + 2.39, Y + 1.4, CRIMSON, 0); pan(Y + 1.86, Y + 1.72, IVORY, 0.006); pan(Y + 1.86, Y + 1.72, IVORY, -0.006);
    } });
  } },

  // Potence : un poteau, un bras, une écharpe ; la corde pend au milieu de la case, au-dessus du plancher (origine : la case de la corde, au sol).
  moot_gallows: { spec: { fit: [0.8, 1.8], h: [3.4, 3.6], tris: 436 }, build(m) {
    B(m, W, DARK, [0.2, 3.5, 0.2], [0, 1.75, -0.78]); for (const a of [-1, 1]) B(m, W, DARK, [0.1, 0.62, 0.1], [a * 0.17, Y + 0.22, -0.78], { rot: [0, 0, a * 0.62], ao: 0 });
    B(m, W, DARK, [0.17, 0.18, 1.5], [0, 3.36, -0.2], { ao: 0 }); B(m, W, OLD, [0.1, 0.86, 0.1], [0, 2.98, -0.46], { rot: [0.76, 0, 0], ao: 0 });
    const R = 'rope_hemp', L = []; m.put(cyl(0.016, 0.016, 0.9, 5), R, HEMP, { at: [0, 2.85, 0.1], ao: 0 });
    for (let k = 0; k < 3; k++) m.put(cyl(0.028, 0.028, 0.022, 6), R, HEMP, { at: [0, 3.29 + k * 0.045, 0.1], sc: [3.4, 1, 3.6], ao: 0 });
    for (let k = 0; k <= 12; k++) { const a = (k / 12) * Math.PI * 2; L.push([Math.sin(a) * 0.085, 2.3 - Math.cos(a) * 0.12, 0.1]); }
    m.put(limb(L, 0.015, 0.015, 5), R, HEMP, { ao: 0 }); m.put(cyl(0.032, 0.026, 0.12, 6), R, tint(HEMP, 0.85), { at: [0, 2.45, 0.1], ao: 0 });
  } },

  // Pilori : un poteau sur sa pierre ronde, collier de fer et chaîne, écriteau au-dessus. On s'y tient devant, dos au bois (origine).
  moot_pillory: { spec: { fit: [0.95, 2.3], h: [2.5, 2.7], tris: 544, minY: -0.06 }, build(m) {
    const z = -0.6; m.put(cyl(0.4, 0.44, 0.16, 9), S, STONE_L, { at: [0, 0.08, z], jit: 0.1 }); for (let k = 0; k < 5; k++) { const a = Math.PI + k * 0.62 - 1.24; rock(m, S, STONE, m.r(0.1, 0.15), [Math.sin(a) * 0.36, 0.09, z + Math.cos(a) * 0.34]); }
    m.put(cyl(0.13, 0.15, 2.4, 8), W, DARK, { at: [0, 1.3, z] }); m.put(cyl(0.02, 0.14, 0.1, 8), W, DARK, { at: [0, 2.53, z], ao: 0 });
    B(m, W, OLD, [0.62, 0.3, 0.035], [0, 2.18, z + 0.15], { ao: 0 }); B(m, W, 0x1d140d, [0.4, 0.025, 0.004], [0, 2.23, z + 0.17], { ao: 0, jit: 0 }); B(m, W, 0x1d140d, [0.3, 0.025, 0.004], [0, 2.14, z + 0.17], { ao: 0, jit: 0 });
    for (const y of [1.0, 1.56]) m.put(cyl(0.155, 0.155, 0.06, 8, true), 'iron_band', IRON, { at: [0, y, z], ao: 0 });
    m.put(new THREE.TorusGeometry(0.095, 0.014, 5, 10).rotateX(H), 'iron_band', IRON, { at: [0, 1.5, z + 0.25], ao: 0 });
    for (const s of [-1, 1]) { const P = [[s * 0.13, 1.02, z + 0.06], [s * 0.2, 0.9, z + 0.12], [s * 0.2, 0.86, z + 0.2]]; m.put(limb(P, 0.014, 0.014, 4), 'iron_band', IRON, { ao: 0 }); }
  } },

  // Dalle d'un hameau : au ras du sol, on s'y tient pour parler.
  moot_stone: { spec: { fit: [2.4, 2.4], h: [0.45, 0.65], tris: 176, minY: -0.32 }, build(m) {
    const P = []; for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2, r = m.r(0.98, 1.06); P.push([Math.cos(a) * r, Math.sin(a) * r * 0.93]); }
    m.put(slab(P, 0.4), S, STONE_L, { at: [0, -0.32, 0], jit: 0.08 }); for (let k = 0; k < 4; k++) { const a = 0.6 + k * 1.7; rock(m, S, STONE, m.r(0.13, 0.19), [Math.cos(a) * 0.98, 0, Math.sin(a) * 0.9]); }
  } }
};
