// scripts/decor/textile.mjs — Les postes des métiers de l'étoffe, devant l'atelier (town_solid.dress) : métier à tisser de haute lisse,
// cuves du teinturier et ses écheveaux, table de coupe du tailleur et son mannequin. Façade +Z : c'est de là qu'on y travaille (sock use).
import { box, cyl, cone, ball, limb, tris, quad } from './kit.mjs';

const OAK = 0x5e4430, DARK = 0x38281b, OLD = 0x6b5843, PALE = 0x86704a, HEMP = 0x8a7a58, LINEN = 0x9a8f76, IRON = 0x565a60, STONE = 0x625e56;
const RED = 0x7a3024, BLUE = 0x34486c, GREEN = 0x4c5e3c, GOLD = 0x8a6a30;
const tint = (c, k) => (Math.min(255, Math.round(((c >> 16) & 255) * k)) << 16) | (Math.min(255, Math.round(((c >> 8) & 255) * k)) << 8) | Math.min(255, Math.round((c & 255) * k));
const B = (m, mat, col, s, at, o = {}) => m.put(box(s[0], s[1], s[2]), mat, col, { at, ...o });
const sheet = (P) => { const T = []; for (let j = 0; j < P.length - 1; j++) for (let i = 0; i < P[j].length - 1; i++) T.push([P[j + 1][i], P[j + 1][i + 1], P[j][i + 1]], [P[j + 1][i], P[j][i + 1], P[j][i]]); return tris(T); }; // rangs de haut en bas
const roll = (m, col, r, l, at, rot = [0, 0, Math.PI / 2]) => { m.put(cyl(r, r, l, 9), 'cloth', col, { at, rot, smooth: true, jit: 0.05 }); };

export const MODELS = {
  // Métier de haute lisse : deux montants, l'ensouple en haut (fil), l'ensoupleau en bas (étoffe faite, roulée), la chaîne tendue entre
  // les deux, les baguettes de lisse, le peigne ; un panier de pelotes au pied, une navette posée sur la traverse.
  prop_loom: { spec: { fit: [2.1, 1.25], h: [2.05, 2.3], tris: 900, socks: ['use'] }, build(m) {
    const W = 'wood_loom', C = 'cloth'; m.mat(C, { double: true, rough: 0.95 });
    for (const s of [-1, 1]) {
      B(m, W, OAK, [0.12, 2.12, 0.13], [s * 0.86, 1.06, 0]); B(m, W, DARK, [0.14, 0.1, 0.95], [s * 0.86, 0.05, -0.05]);      // montant, semelle
      B(m, W, DARK, [0.08, 0.7, 0.07], [s * 0.86, 0.36, -0.24], { rot: [0.62, 0, 0] });                                      // jambe de force
      m.put(cyl(0.05, 0.05, 0.12, 6), W, OLD, { at: [s * 0.96, 1.86, 0.02], rot: [0, 0, Math.PI / 2], ao: 0 });               // tête d'ensouple
      B(m, W, OLD, [0.03, 0.34, 0.03], [s * 1.0, 1.86, 0.02], { rot: [0.5 * s, 0, 0], ao: 0 });
    }
    B(m, W, OAK, [1.86, 0.1, 0.12], [0, 2.1, 0]); m.put(cyl(0.075, 0.075, 1.6, 9), W, PALE, { at: [0, 1.86, 0.02], rot: [0, 0, Math.PI / 2], ao: 0 });
    m.put(cyl(0.09, 0.09, 1.34, 9), C, LINEN, { at: [0, 1.86, 0.02], rot: [0, 0, Math.PI / 2], ao: 0 });                     // le fil, enroulé
    roll(m, RED, 0.12, 1.36, [0, 0.42, 0.04]); m.put(cyl(0.05, 0.05, 1.66, 8), W, OAK, { at: [0, 0.42, 0.04], rot: [0, 0, Math.PI / 2] });
    for (let i = 0; i < 21; i++) B(m, C, tint(HEMP, m.r(0.9, 1.15)), [0.014, 0.92, 0.006], [-0.65 + i * 0.065, 1.38, 0.1 - (i % 2) * 0.05], { ao: 0, jit: 0.02 }); // la chaîne
    const web = (y0, y1, col, z = 0.12) => m.put(sheet([[[-0.67, y1, z], [0, y1, z + 0.006], [0.67, y1, z]], [[-0.67, y0, z], [0, y0, z + 0.006], [0.67, y0, z]]]), C, col, { ao: 0, jit: 0.04 });
    web(0.46, 0.66, RED); web(0.66, 0.7, GOLD); web(0.7, 0.8, RED); web(0.8, 0.83, GOLD); web(0.83, 0.93, RED);                 // l'étoffe qui monte, rayée
    for (const y of [1.3, 1.46]) B(m, W, PALE, [1.52, 0.035, 0.045], [0, y, 0.15], { ao: 0 });                                   // baguettes de lisse
    B(m, W, OLD, [1.48, 0.07, 0.03], [0, 1.0, 0.15], { ao: 0 });                                                              // le peigne
    for (const s of [-1, 1]) B(m, W, DARK, [0.07, 0.05, 0.3], [s * 0.8, 1.38, 0.1], { ao: 0 });
    m.put(cyl(0.2, 0.15, 0.2, 9, true), 'straw_basket', 0x6a5535, { at: [0.56, 0.1, 0.42] }); m.put(cyl(0.15, 0.15, 0.02, 9), 'straw_basket', 0x4a3a24, { at: [0.56, 0.03, 0.42] });
    for (const [x, z, y, c] of [[0.5, 0.38, 0.2, RED], [0.63, 0.44, 0.2, GOLD], [0.54, 0.51, 0.19, LINEN]]) m.put(ball(0.085, 7, 5), C, c, { at: [x, y, z], smooth: true });
    m.put(ball(0.02, 6, 4), W, PALE, { at: [-0.5, 1.045, 0.17], sc: [5, 0.9, 1.2], ao: 0 });
    m.sock('use', [0, 0, 0.72], 180);
  } },
  // Teinturerie : la grande cuve de guède sur son foyer de pierres, le cuvier de garance à côté, la perche où gouttent les écheveaux.
  prop_dye_vat: { spec: { fit: [2.5, 1.5], h: [1.85, 2.15], tris: 1100, socks: ['use'] }, build(m) {
    const W = 'wood_vat', S = 'stone_soot', I = 'iron', C = 'cloth'; m.mat(C, { double: true, rough: 0.9 }); m.mat('embers', { emissive: [0.6, 0.16, 0.03] });
    const vat = (x, z, r, y0, h, dye, n) => {
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; B(m, W, tint(OLD, m.r(0.8, 1.12)), [(2 * Math.PI * r) / n + 0.004, h, 0.045], [x + Math.sin(a) * r, y0 + h / 2, z + Math.cos(a) * r], { rot: [0, a, 0], jit: 0.04 }); } // douves
      for (const t of [0.16, 0.8]) m.put(cyl(r / Math.cos(Math.PI / n) + 0.028, r / Math.cos(Math.PI / n) + 0.028, 0.045, n, true), I, IRON, { at: [x, y0 + h * t, z] });
      m.put(cyl(r - 0.01, r - 0.01, 0.02, n), 'water_dye', dye, { at: [x, y0 + h * 0.86, z], ao: 0, jit: 0.03 });
    };
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.2; if (Math.cos(a) > 0.85) continue; m.put(ball(0.14, 6, 4), S, tint(STONE, m.r(0.75, 1.05)), { at: [-0.45 + Math.sin(a) * 0.45, 0.126, -0.1 + Math.cos(a) * 0.45], sc: [1.15, 0.9, 0.95], rot: [0, a, 0] }); }
    m.put(cyl(0.34, 0.38, 0.04, 9), 'embers', 0x7a2a0c, { at: [-0.45, 0.04, -0.1], ao: 0, jit: 0.2 });
    vat(-0.45, -0.1, 0.52, 0.2, 0.68, 0x24365c, 14); vat(0.62, 0.12, 0.34, 0, 0.56, 0x7a2a20, 11);
    for (const [x, z] of [[-1.12, -0.52], [1.08, -0.52]]) { B(m, W, OAK, [0.09, 1.96, 0.09], [x, 0.98, z]); B(m, W, DARK, [0.12, 0.08, 0.5], [x, 0.04, z]); }
    m.put(limb([[-1.2, 1.93, -0.52], [0, 1.88, -0.52], [1.16, 1.93, -0.52]], 0.035, 0.03, 6), W, PALE, { ao: 0 });
    let k = 0; for (const [x, c, w, d] of [[-0.88, BLUE, 0.17, 0.62], [-0.62, tint(BLUE, 1.35), 0.17, 0.56], [-0.34, RED, 0.2, 0.64], [-0.06, 0x9a5a34, 0.17, 0.5], [0.24, GOLD, 0.19, 0.6], [0.52, GREEN, 0.17, 0.55], [0.8, 0x5a3450, 0.18, 0.62]]) { // écheveaux tordus
      const y = 1.9, z = -0.52, q = k++ % 2 ? 0.02 : -0.02;
      m.put(sheet([[[x - w / 2, y + 0.03, z], [x, y + 0.045, z + 0.05], [x + w / 2, y + 0.03, z]], [[x - w / 2, y - d * 0.55, z + 0.02], [x + q, y - d * 0.55, z + 0.08], [x + w / 2, y - d * 0.55, z + 0.02]], [[x - w * 0.32, y - d, z + 0.02 + q], [x + q, y - d * 1.05, z + 0.06], [x + w * 0.32, y - d, z + 0.02 - q]]]), C, c, { ao: 0, jit: 0.07 });
    }
    m.put(limb([[-0.18, 0.5, 0.0], [-0.28, 1.0, 0.18], [-0.36, 1.42, 0.34]], 0.024, 0.02, 5), W, PALE, { ao: 0 });               // la perche, dans la cuve
    m.put(sheet([[[-0.86, 0.9, 0.3], [-0.6, 0.91, 0.42], [-0.36, 0.9, 0.44]], [[-0.88, 0.6, 0.36], [-0.61, 0.56, 0.48], [-0.35, 0.62, 0.5]]]), C, 0x2c4068, { jit: 0.06 }); // un pan qui déborde
    m.sock('use', [-0.35, 0, 0.98], 180);
  } },
  // Tailleur : la table de coupe sur tréteaux (patron, ciseaux, pièces roulées dessous), le mannequin de paille en tunique épinglée.
  prop_tailor: { spec: { fit: [2.4, 1.2], h: [1.6, 1.85], tris: 900, socks: ['use'] }, build(m) {
    const W = 'wood_table', C = 'cloth', I = 'iron'; m.mat(C, { double: true, rough: 0.95 }); m.mat(I, { metal: 0.8, rough: 0.45 });
    for (const x of [-0.98, 0.22]) for (const s of [-1, 1]) B(m, W, DARK, [0.06, 0.88, 0.06], [x, 0.42, s * 0.19], { rot: [s * 0.22, 0, 0] });
    for (const x of [-0.98, 0.22]) B(m, W, OAK, [0.07, 0.06, 0.6], [x, 0.8, 0]);
    for (let i = 0; i < 4; i++) B(m, W, tint(PALE, m.r(0.8, 1.02)), [1.56, 0.045, 0.165], [-0.38, 0.85, -0.255 + i * 0.17]);
    m.put(sheet([[[-1.0, 0.882, -0.26], [-0.55, 0.886, -0.28], [-0.1, 0.882, -0.24]], [[-1.02, 0.886, 0.1], [-0.55, 0.89, 0.1], [-0.08, 0.884, 0.12]], [[-1.02, 0.882, 0.37], [-0.56, 0.884, 0.38], [-0.1, 0.88, 0.37]], [[-1.03, 0.62, 0.43], [-0.56, 0.56, 0.45], [-0.09, 0.64, 0.42]]]), C, BLUE, { ao: 0, jit: 0.05 }); // l'étoffe étalée
    m.put(quad([-0.8, 0.9, 0.18], [-0.4, 0.9, 0.24], [-0.34, 0.9, -0.12], [-0.72, 0.9, -0.18]), C, LINEN, { ao: 0 });             // le patron
    for (const s of [-1, 1]) { B(m, I, IRON, [0.018, 0.01, 0.2], [0.06 + s * 0.012, 0.885, 0.06], { rot: [0, s * 0.12, 0], ao: 0 }); m.put(cyl(0.035, 0.035, 0.012, 7), I, tint(IRON, 0.7), { at: [0.06 + s * 0.035, 0.885, 0.2], ao: 0 }); }
    m.put(ball(0.05, 6, 4), C, RED, { at: [0.24, 0.9, -0.12], ao: 0 }); m.put(cyl(0.03, 0.03, 0.09, 7), C, GOLD, { at: [0.28, 0.92, 0.12], ao: 0 });
    roll(m, RED, 0.095, 1.05, [-0.4, 0.3, 0.05]); roll(m, GREEN, 0.09, 1.0, [-0.42, 0.29, -0.15]); roll(m, GOLD, 0.085, 0.94, [-0.36, 0.45, -0.05]); B(m, W, OAK, [1.3, 0.04, 0.42], [-0.38, 0.19, -0.03]);
    const X = 0.8, Z = 0.02; m.put(cone(0.2, 0.1, 7), W, DARK, { at: [X, 0.05, Z] }); m.put(cyl(0.03, 0.035, 0.75, 6), W, OLD, { at: [X, 0.42, Z] });          // mannequin
    const body = [[0.3, 0.62], [0.26, 0.86], [0.17, 1.02], [0.19, 1.2], [0.2, 1.32], [0.13, 1.42], [0.055, 1.46]], N = 10, ring = ([r, y]) => Array.from({ length: N + 1 }, (_, i) => { const a = -(i / N) * Math.PI * 2, f = y < 0.7 && i % 2 ? 1.12 : 1; return [X + Math.sin(a) * r * 1.12 * f, y, Z + Math.cos(a) * r * 0.82 * f]; });
    m.put(sheet(body.slice().reverse().map(ring)), C, 0x7c4a30, { jit: 0.05 }); m.put(cyl(0.05, 0.055, 0.1, 7), W, PALE, { at: [X, 1.5, Z], ao: 0 }); m.put(ball(0.05, 6, 4), W, PALE, { at: [X, 1.58, Z], ao: 0 });
    m.put(cyl(0.2, 0.2, 0.05, 10, true), 'leather', 0x3a2618, { at: [X, 1.02, Z], sc: [1.02, 1, 0.78], ao: 0 });
    for (const s of [-1, 1]) m.put(limb([[X + s * 0.2, 1.33, Z], [X + s * 0.31, 1.18, Z + 0.02], [X + s * 0.33, 0.98, Z + 0.05]], 0.075, 0.06, 6), C, 0x7c4a30, { ao: 0, jit: 0.05 });
    for (const [x, y] of [[-0.06, 1.28], [0.02, 1.16], [0.07, 0.84]]) m.put(ball(0.012, 4, 3), I, 0xb8b4a8, { at: [X + x, y, Z + 0.185 + (y < 1 ? 0.05 : 0)], ao: 0 }); // épingles
    m.sock('use', [-0.4, 0, 0.72], 180);
  } }
};
