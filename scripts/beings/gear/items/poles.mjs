// scripts/beings/gear/items/poles.mjs — Les armes d'hast et outils de guerre des champs : lance, pique, hallebarde, vouge, fourche, faux,
// trident, javelot.
import { item, wood, wrap, ASH, OAK, DARKWOOD } from '../coat.mjs';
const E = 0.0024, edge = (z, y, bev = 0.02) => [z, y, E, 0, bev], b = (z, y, h = 0.01, r = 0.007) => [z, y, h, r, 0.004];
const shoe = (K, y, r = 0.018) => { K.lathe([[0, y - 0.05], [r * 0.55, y - 0.03], [r * 1.12, y], [r * 1.12, y + 0.05], [r, y + 0.055]], { seg: 7, crease: 45, uv: 'roll', tag: 'shoe', mat: 'steel' }); K.mark('butt', [0, y - 0.05, 0]); };
const leaf = (f) => 0.34 + 0.66 * Math.sin(Math.min(1, f / 0.42) * Math.PI / 2) ** 1.4;

// Faux : manche cintré de y0 à y1, deux poignées, lame en croissant vers +Z, le fil vers la main. Même forge pour l'arme et pour l'outil
// du faucheur (t_scythe : la main d'arrière tient le bout du manche).
export const scythe = (y0, y1, nibs) => (K) => {
    const h = y1 - y0, at = (f) => y0 + h * f; K.tube([[0, y0, 0], [0, at(0.15), -0.012], [0, at(0.3), 0], [0, at(0.47), 0.014], [0, at(0.68), 0.012], [0, at(0.85), -0.006], [0, y1, 0]], [0.0175, 0.0165, 0.017, 0.0172, 0.017, 0.0165, 0.0155], { seg: 7, side: [1, 0, 0], crease: 70, den: [1, 0.5], tag: 'haft', mat: 'wood' }); K.mark('butt', [0, y0, 0]);
    for (const [y, x, z] of nibs) { K.tube([[0, y, 0], [x * 0.4, y + 0.012, z * 0.4], [x, y + 0.018, z]], [0.011, 0.0125, 0.0135], { seg: 6, side: [0, 1, 0], tag: 'nib', mat: 'wood' }); K.hoop({ c: [0, y, 0.006], axis: [0, 1, 0], r: 0.0178, w: 0.02, t: 0.003, seg: 7, tag: 'ring', mat: 'iron' }); }
    const N = 7, back = [], fil = []; for (let i = 0; i <= N; i++) { const t = i / N, z = 0.02 + 0.68 * t, y = y1 + 0.005 - 0.02 * t - 0.145 * t ** 2.2; back.push([z, y, 0.0045 - 0.002 * t, 0.0035 - 0.0015 * t, 0.004]); if (i < N) fil.push(edge(z - 0.004, y - 0.074 * (1 - t ** 2.4) - 0.004, 0.022)); }
    K.plate([...fil, ...back.reverse()], { crease: 28, tag: 'head', mat: 'steel' }); for (const d of [0.065, 0.015]) K.hoop({ c: [0, y1 - d, 0], axis: [0, 1, 0], r: 0.0165, w: 0.014, t: 0.0035, seg: 7, tag: 'ring', mat: 'iron' });
    K.mark('edge', [[0, y1 - 0.075, 0.02], [0, y1 - 0.11, 0.45]]); K.mark('edge', [[0, y1 - 0.11, 0.45], [0, y1 - 0.16, 0.7]]); K.mark('tip', [0, y1 + 0.005, 0.02]); K.mark('grip2', [nibs[0][1], nibs[0][0], nibs[0][2]]);
};
export const SCYTHE_SKIN = { haft: wood(0x86663f), nib: wood(OAK) };

export default [
  item('spear', 'weapon', 192, 460, (K) => {
    K.haft({ y0: -0.66, y1: 1.27, r: [0.0165, 0.0165], r1: 0.0145, seg: 7, maxBand: 0.33 }); shoe(K, -0.65, 0.0165); K.grip({ y0: -0.09, y1: 0.09, r: [0.018, 0.018], swell: 0.04 });
    K.socket({ y0: 1.2, y1: 1.36, r0: 0.0205, r1: 0.009, seg: 8 }); K.blade({ y0: 1.335, y1: 1.56, w: 0.06, t: 0.013, taper: 0, tipLen: 0.13, widen: leaf, stations: 4 });
    for (const y of [1.17, 1.185]) K.hoop({ c: [0, y, 0], axis: [0, 1, 0], r: 0.0165, w: 0.01, t: 0.003, seg: 7, tag: 'bind', mat: 'cord' });
  }, { skin: { haft: wood(ASH) } }),

  item('pike', 'weapon', 192, 440, (K) => {
    K.haft({ y0: -1.16, y1: 2.27, r: 0.0185, r1: 0.0145, seg: 7, maxBand: 0.36 }); shoe(K, -1.15, 0.0185); K.grip({ y0: -0.12, y1: 0.12, r: [0.0195, 0.0195], swell: 0.03 }); K.langets({ y0: 2.24, y1: 1.92, r: 0.0145, w: 0.015 });
    K.socket({ y0: 2.2, y1: 2.32, r0: 0.0195, r1: 0.01, seg: 7 }); K.blade({ y0: 2.3, y1: 2.48, w: 0.034, t: 0.015, taper: 0, tipLen: 0.13, widen: leaf, stations: 3 }); K.mark('grip2', [0, -0.95, 0]);
  }, { skin: { haft: wood(0x94754c) } }),

  item('halberd', 'weapon', 192, 520, (K) => {
    K.haft({ y0: -0.56, y1: 1.33, r: 0.0195, section: 'oct', maxBand: 0.34 }); shoe(K, -0.55, 0.0195); K.langets({ y0: 1.1, y1: 0.8, r: 0.018, w: 0.017 }); K.box([0, 1.2, 0], [0.047, 0.17, 0.046], { tag: 'core', mat: 'steel', crease: 30 });
    K.plate([b(0.015, 1.125), [0.07, 1.115, 0.007, 0.004, 0.004], edge(0.135, 1.045, 0.01), edge(0.182, 1.03), edge(0.2, 1.11), edge(0.202, 1.19), edge(0.186, 1.27), edge(0.152, 1.325, 0.01), [0.08, 1.262, 0.007, 0.004, 0.004], b(0.015, 1.27)], { crease: 28, tag: 'head', mat: 'steel' });
    K.plate([b(-0.015, 1.14), [-0.06, 1.16, 0.007, 0.004, 0.004], [-0.1, 1.145, 0.005, 0.002, 0.004], edge(-0.158, 1.085, 0.008), [-0.125, 1.18, 0.005, 0.002, 0.004], [-0.075, 1.228, 0.007, 0.004, 0.004], b(-0.015, 1.262)], { crease: 28, tag: 'head', mat: 'steel' });
    K.socket({ y0: 1.27, y1: 1.38, r0: 0.022, r1: 0.009, seg: 6 }); K.blade({ y0: 1.36, y1: 1.62, w: 0.036, t: 0.015, taper: 0.1, tipLen: 0.16, stations: 3 }); K.mark('edge', [[0, 1.03, 0.182], [0, 1.325, 0.152]]); K.grip({ y0: -0.1, y1: 0.1, r: [0.021, 0.021], swell: 0.02 }); K.mark('grip2', [0, 0.55, 0]);
  }, { skin: { haft: wood(OAK) } }),

  item('bill', 'weapon', 192, 420, (K) => {
    K.haft({ y0: -0.56, y1: 1.2, r: 0.0185, seg: 8, maxBand: 0.33 }); shoe(K, -0.55, 0.0185); K.socket({ y0: 1.02, y1: 1.17, r0: 0.0225, r1: 0.013, seg: 8 }); K.grip({ y0: -0.1, y1: 0.1, r: [0.0197, 0.0197], swell: 0.02 });
    K.plate([b(-0.013, 1.12, 0.009), b(0.012, 1.12, 0.009), edge(0.058, 1.19), edge(0.066, 1.3), edge(0.072, 1.385), edge(0.11, 1.43, 0.012), edge(0.158, 1.405, 0.006), edge(0.15, 1.46, 0.012), edge(0.105, 1.492), edge(0.05, 1.49), [0.012, 1.5, 0.004, 0.002, 0.006], edge(-0.004, 1.565, 0.006), [-0.024, 1.46, 0.006, 0.004, 0.004], [-0.026, 1.31, 0.007, 0.005, 0.004], edge(-0.115, 1.262, 0.006), [-0.03, 1.232, 0.007, 0.005, 0.004]], { crease: 28, tag: 'head', mat: 'steel' });
    K.mark('edge', [[0, 1.19, 0.058], [0, 1.43, 0.11]]); K.mark('tip', [0, 1.565, 0]); K.mark('grip2', [0, 0.5, 0]);
  }, { skin: { haft: wood(0x7a5836) } }),

  item('pitchfork', 'weapon', 192, 420, (K) => {
    K.haft({ y0: -0.5, y1: 1.1, r: 0.0168, seg: 7, maxBand: 0.32 }); K.socket({ y0: 1.0, y1: 1.12, r0: 0.0215, r1: 0.0125, seg: 7 }); const T = (z) => [[-0.024, 1.42, z * 1.02], [-0.012, 1.31, z], [0, 1.2, z * 0.97]];
    K.tube([...T(-0.125), [0, 1.145, -0.1], [0, 1.118, -0.05], [0, 1.112, 0], [0, 1.118, 0.05], [0, 1.145, 0.1], ...T(0.125).reverse()], [0, 0.0062, 0.0078, 0.0085, 0.009, 0.0098, 0.009, 0.0085, 0.0078, 0.0062, 0], { seg: 6, side: [1, 0, 0], crease: 60, tag: 'head', mat: 'steel' });
    K.tube([[0, 1.105, 0], [0, 1.2, 0], [-0.012, 1.31, 0], [-0.024, 1.425, 0]], [0.0085, 0.0078, 0.0062, 0], { seg: 6, side: [1, 0, 0], crease: 60, tag: 'head', mat: 'steel' }); K.mark('tip', [-0.024, 1.425, 0]); K.mark('grip2', [0, 0.5, 0]);
  }, { skin: { haft: wood(0x917048) } }),

  item('trident', 'weapon', 192, 540, (K) => {
    K.haft({ y0: -0.56, y1: 1.12, r: 0.0172, seg: 7, maxBand: 0.33 }); shoe(K, -0.55, 0.0172); K.socket({ y0: 1.02, y1: 1.15, r0: 0.0215, r1: 0.0125, seg: 7 }); K.grip({ y0: -0.09, y1: 0.09, r: [0.0185, 0.0185], swell: 0.03 });
    const tine = (z, y1) => { const s = Math.sign(z) || 0; K.plate([[z - 0.006, y1 - 0.075, 0.005, 0.003], [z + 0.006, y1 - 0.075, 0.005, 0.003], [z + 0.005, y1 - 0.055, 0.005, 0.003], ...(s >= 0 ? [[z + 0.021, y1 - 0.066, 0.0015, 0]] : []), [z, y1, 0.0012, 0], ...(s <= 0 ? [[z - 0.021, y1 - 0.066, 0.0015, 0]] : []), [z - 0.005, y1 - 0.055, 0.005, 0.003]], { bev: 0.004, crease: 25, tag: 'barb', mat: 'steel' }); };
    K.tube([[0, 1.34, -0.105], [0, 1.24, -0.104], [0, 1.175, -0.088], [0, 1.145, -0.045], [0, 1.138, 0], [0, 1.145, 0.045], [0, 1.175, 0.088], [0, 1.24, 0.104], [0, 1.34, 0.105]], [0.0062, 0.0072, 0.0082, 0.009, 0.0105, 0.009, 0.0082, 0.0072, 0.0062], { seg: 6, side: [1, 0, 0], crease: 60, tag: 'head', mat: 'steel' }); K.tube([[0, 1.13, 0], [0, 1.39, 0]], [0.0095, 0.0068], { seg: 6, crease: 60, tag: 'head', mat: 'steel' });
    tine(0, 1.46); tine(0.105, 1.41); tine(-0.105, 1.41); K.mark('tip', [0, 1.46, 0]); K.mark('grip2', [0, 0.5, 0]);
  }, { skin: { haft: wood(DARKWOOD) } }),

  item('scythe', 'weapon', 192, 520, scythe(-0.5, 1.2, [[0.33, 0, -0.15], [-0.08, 0, -0.15]]), { skin: SCYTHE_SKIN }),

  item('javelin', 'weapon', 128, 300, (K) => {
    K.haft({ y0: -0.5, y1: 0.86, r: 0.0085, r1: 0.0125, seg: 6, maxBand: 0.3, path: [-0.5, -0.2, 0, 0.3, 0.6, 0.86].map((y) => [0, y, 0]) }); K.socket({ y0: 0.8, y1: 0.93, r0: 0.0165, r1: 0.007, seg: 6 });
    K.plate([[-0.0075, 0.92, 0.005, 0.003], [0.0075, 0.92, 0.005, 0.003], [0.008, 0.965, 0.005, 0.003], [0.027, 0.945, 0.0015, 0], [0.019, 1.01, 0.003, 0], [0, 1.1, 0.0012, 0], [-0.019, 1.01, 0.003, 0], [-0.027, 0.945, 0.0015, 0], [-0.008, 0.965, 0.005, 0.003]], { bev: 0.008, crease: 25, tag: 'head', mat: 'steel' });
    K.grip({ y0: -0.06, y1: 0.06, r: [0.0135, 0.0135], swell: 0.05 }); K.loopStrap([0.012, 0.045, 0], [0.012, -0.045, 0], [0.03, 0, 0], { w: 0.008, t: 0.003, n: 4 }); K.mark('tip', [0, 1.1, 0]); K.mark('edge', [[0, 0.945, 0.027], [0, 1.1, 0]]);
  }, { skin: { haft: wood(0x9a7a4e) } })
];
