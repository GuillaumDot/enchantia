// scripts/beings/gear/items/poles.mjs — Les armes d'hast et outils de guerre des champs : lance, pique, hallebarde, vouge, fourche, faux,
// trident, javelot.
import { item, wood, wrap, ASH, OAK, DARKWOOD } from '../coat.mjs';
const E = 0.0028, edge = (z, y, bev = 0.022) => [z, y, E, 0, bev], b = (z, y, h = 0.011, r = 0.008) => [z, y, h, r, 0.004];
const shoe = (K, y, r = 0.0195) => { K.lathe([[0, y - 0.05], [r * 0.55, y - 0.03], [r * 1.12, y], [r * 1.12, y + 0.05], [r, y + 0.055]], { seg: 7, crease: 45, uv: 'roll', tag: 'shoe', mat: 'steel' }); K.mark('butt', [0, y - 0.05, 0]); };
const fer = (K, y, r) => K.lathe([[0, y - 0.0075], [r * 1.12, y - 0.0065], [r * 1.12, y + 0.0065], [0, y + 0.0075]], { seg: 6, uv: 'roll', crease: 35, den: 0.6, tag: 'ferrule', mat: 'brass' });
const leaf = (f) => 0.36 + 0.64 * Math.sin(Math.min(1, f / 0.42) * Math.PI / 2) ** 1.4;

// Faux : manche cintré de y0 à y1, deux poignées, lame en croissant vers +Z, le fil vers la main. Même forge pour l'arme et pour l'outil
// du faucheur (t_scythe : la main d'arrière tient le bout du manche).
export const scythe = (y0, y1, nibs) => (K) => {
    const h = y1 - y0, at = (f) => y0 + h * f; K.tube([[0, y0, 0], [0, at(0.15), -0.012], [0, at(0.3), 0], [0, at(0.47), 0.014], [0, at(0.68), 0.012], [0, at(0.85), -0.006], [0, y1, 0]], [0.0195, 0.0185, 0.019, 0.0192, 0.019, 0.0185, 0.0178], { seg: 7, side: [1, 0, 0], crease: 70, den: [0.72, 0.3], tag: 'haft', mat: 'wood' }); K.mark('butt', [0, y0, 0]);
    for (const [y, x, z] of nibs) { K.tube([[0, y, 0], [x * 0.4, y + 0.012, z * 0.4], [x, y + 0.018, z]], [0.012, 0.0135, 0.0145], { seg: 6, side: [0, 1, 0], tag: 'nib', mat: 'wood' }); K.hoop({ c: [0, y, 0.006], axis: [0, 1, 0], r: 0.0198, w: 0.02, t: 0.0032, seg: 7, tag: 'ring', mat: 'iron' }); }
    const N = 7, back = [], fil = []; for (let i = 0; i <= N; i++) { const t = i / N, z = 0.02 + 0.68 * t, y = y1 + 0.005 - 0.02 * t - 0.145 * t ** 2.2; back.push([z, y, 0.0052 - 0.002 * t, 0.004 - 0.0015 * t, 0.004]); if (i < N) fil.push(edge(z - 0.004, y - 0.084 * (1 - t ** 2.4) - 0.004, 0.024)); }
    K.plate([...fil, ...back.reverse()], { crease: 28, tag: 'head', mat: 'steel' }); for (const d of [0.065, 0.015]) K.hoop({ c: [0, y1 - d, 0], axis: [0, 1, 0], r: 0.0188, w: 0.015, t: 0.0036, seg: 7, tag: 'ring', mat: d > 0.03 ? 'brass' : 'iron' });
    K.mark('edge', [[0, y1 - 0.085, 0.02], [0, y1 - 0.12, 0.45]]); K.mark('edge', [[0, y1 - 0.12, 0.45], [0, y1 - 0.165, 0.7]]); K.mark('tip', [0, y1 + 0.005, 0.02]); K.mark('grip2', [nibs[0][1], nibs[0][0], nibs[0][2]]);
};
export const SCYTHE_SKIN = { haft: wood(0x86663f), nib: wood(OAK) };

export default [
  item('spear', 'weapon', 192, 540, (K) => {
    K.haft({ y0: -0.66, y1: 1.27, r: [0.019, 0.019], r1: 0.0175, seg: 7, maxBand: 0.33, den: [0.85, 0.36] }); shoe(K, -0.65, 0.019); K.grip({ y0: -0.09, y1: 0.09, r: [0.0205, 0.0205], swell: 0.04 });
    K.socket({ y0: 1.2, y1: 1.36, r0: 0.0225, r1: 0.0105, seg: 8 }); K.blade({ y0: 1.335, y1: 1.56, w: 0.068, t: 0.0145, taper: 0, tipLen: 0.13, widen: leaf, stations: 4 });
    fer(K, 1.182, 0.0185);
  }, { skin: { haft: wood(ASH) } }),

  item('pike', 'weapon', 192, 520, (K) => {
    K.haft({ y0: -1.16, y1: 2.27, r: 0.02, r1: 0.018, seg: 7, maxBand: 0.36, den: [0.85, 0.36] }); shoe(K, -1.15, 0.02); K.grip({ y0: -0.12, y1: 0.12, r: [0.0215, 0.0215], swell: 0.03 }); K.langets({ y0: 2.24, y1: 1.92, r: 0.018, w: 0.017 });
    K.socket({ y0: 2.2, y1: 2.32, r0: 0.022, r1: 0.0115, seg: 7 }); K.blade({ y0: 2.3, y1: 2.48, w: 0.039, t: 0.0165, taper: 0, tipLen: 0.13, widen: leaf, stations: 3 }); fer(K, 2.18, 0.019); K.mark('grip2', [0, -0.95, 0]);
  }, { skin: { haft: wood(0x94754c) } }),

  item('halberd', 'weapon', 192, 620, (K) => {
    K.haft({ y0: -0.56, y1: 1.33, r: 0.02, section: 'oct', maxBand: 0.34, den: [0.85, 0.36] }); shoe(K, -0.55, 0.02); K.langets({ y0: 1.1, y1: 0.8, r: 0.019, w: 0.018 }); K.box([0, 1.2, 0], [0.05, 0.175, 0.048], { tag: 'core', mat: 'steel', crease: 30 });
    K.plate([b(0.016, 1.12), [0.078, 1.105, 0.008, 0.005, 0.004], edge(0.15, 1.025, 0.012), edge(0.205, 1.01), edge(0.226, 1.1), edge(0.228, 1.195), edge(0.21, 1.285), edge(0.17, 1.34, 0.012), [0.088, 1.27, 0.008, 0.005, 0.004], b(0.016, 1.275)], { crease: 28, tag: 'head', mat: 'steel' });
    K.plate([b(-0.016, 1.138), [-0.068, 1.16, 0.008, 0.005, 0.004], [-0.115, 1.142, 0.006, 0.003, 0.004], edge(-0.184, 1.072, 0.009), [-0.142, 1.186, 0.006, 0.003, 0.004], [-0.084, 1.236, 0.008, 0.005, 0.004], b(-0.016, 1.268)], { crease: 28, tag: 'beak', mat: 'steel' });
    K.socket({ y0: 1.27, y1: 1.38, r0: 0.024, r1: 0.011, seg: 6 }); K.blade({ y0: 1.36, y1: 1.62, w: 0.043, t: 0.0165, taper: 0.1, tipLen: 0.16, stations: 3 }); fer(K, 1.095, 0.0215); K.mark('edge', [[0, 1.01, 0.205], [0, 1.34, 0.17]]); K.grip({ y0: -0.1, y1: 0.1, r: [0.0215, 0.0215], swell: 0.02 }); K.mark('grip2', [0, 0.55, 0]);
  }, { skin: { haft: wood(OAK) } }),

  item('bill', 'weapon', 192, 500, (K) => {
    K.haft({ y0: -0.56, y1: 1.2, r: 0.0195, seg: 8, maxBand: 0.33, den: [0.85, 0.36] }); shoe(K, -0.55, 0.0195); K.socket({ y0: 1.02, y1: 1.17, r0: 0.024, r1: 0.0145, seg: 8 }); fer(K, 1.008, 0.021); K.grip({ y0: -0.1, y1: 0.1, r: [0.021, 0.021], swell: 0.02 });
    K.plate([b(-0.015, 1.12, 0.01), b(0.014, 1.12, 0.01), edge(0.068, 1.19), edge(0.078, 1.3), edge(0.086, 1.385), edge(0.128, 1.432, 0.012), edge(0.182, 1.398, 0.008), edge(0.172, 1.468, 0.012), edge(0.122, 1.5), edge(0.058, 1.495), [0.014, 1.505, 0.005, 0.0025, 0.006], edge(-0.004, 1.565, 0.007), [-0.028, 1.46, 0.007, 0.0045, 0.004], [-0.03, 1.315, 0.008, 0.0055, 0.004], edge(-0.136, 1.258, 0.007), [-0.034, 1.228, 0.008, 0.0055, 0.004]], { crease: 28, tag: 'head', mat: 'steel' });
    K.mark('edge', [[0, 1.19, 0.068], [0, 1.432, 0.128]]); K.mark('tip', [0, 1.565, 0]); K.mark('grip2', [0, 0.5, 0]);
  }, { skin: { haft: wood(0x7a5836) } }),

  item('pitchfork', 'weapon', 192, 355, (K) => {
    K.haft({ y0: -0.5, y1: 1.1, r: 0.0185, seg: 7, maxBand: 0.32, den: [0.85, 0.36] }); K.socket({ y0: 1.0, y1: 1.12, r0: 0.023, r1: 0.014, seg: 7 }); fer(K, 0.988, 0.0198); const T = (z) => [[-0.026, 1.42, z * 1.02], [-0.013, 1.31, z], [0, 1.2, z * 0.97]];
    K.tube([...T(-0.142), [0, 1.145, -0.112], [0, 1.118, -0.056], [0, 1.112, 0], [0, 1.118, 0.056], [0, 1.145, 0.112], ...T(0.142).reverse()], [0, 0.0082, 0.0102, 0.0108, 0.0112, 0.012, 0.0112, 0.0108, 0.0102, 0.0082, 0], { seg: 6, side: [1, 0, 0], crease: 60, tag: 'head', mat: 'steel' });
    K.tube([[0, 1.105, 0], [0, 1.2, 0], [-0.013, 1.31, 0], [-0.026, 1.425, 0]], [0.011, 0.0102, 0.0082, 0], { seg: 6, side: [1, 0, 0], crease: 60, tag: 'head', mat: 'steel' }); K.mark('tip', [-0.026, 1.425, 0]); K.mark('grip2', [0, 0.5, 0]);
  }, { skin: { haft: wood(0x917048) } }),

  item('trident', 'weapon', 192, 620, (K) => {
    K.haft({ y0: -0.56, y1: 1.12, r: 0.0188, seg: 7, maxBand: 0.33, den: [0.85, 0.36] }); shoe(K, -0.55, 0.0188); K.socket({ y0: 1.02, y1: 1.15, r0: 0.023, r1: 0.014, seg: 7 }); fer(K, 1.008, 0.02); K.grip({ y0: -0.09, y1: 0.09, r: [0.0202, 0.0202], swell: 0.03 });
    const tine = (z, y1) => { const s = Math.sign(z) || 0; K.plate([[z - 0.0075, y1 - 0.08, 0.006, 0.0038], [z + 0.0075, y1 - 0.08, 0.006, 0.0038], [z + 0.0065, y1 - 0.056, 0.006, 0.0038], ...(s >= 0 ? [[z + 0.027, y1 - 0.07, 0.002, 0]] : []), [z, y1, 0.0015, 0], ...(s <= 0 ? [[z - 0.027, y1 - 0.07, 0.002, 0]] : []), [z - 0.0065, y1 - 0.056, 0.006, 0.0038]], { bev: 0.005, crease: 25, tag: 'barb', mat: 'steel' }); };
    K.tube([[0, 1.34, -0.118], [0, 1.24, -0.116], [0, 1.175, -0.098], [0, 1.145, -0.05], [0, 1.138, 0], [0, 1.145, 0.05], [0, 1.175, 0.098], [0, 1.24, 0.116], [0, 1.34, 0.118]], [0.0082, 0.0092, 0.01, 0.011, 0.0125, 0.011, 0.01, 0.0092, 0.0082], { seg: 6, side: [1, 0, 0], crease: 60, tag: 'head', mat: 'steel' }); K.tube([[0, 1.13, 0], [0, 1.39, 0]], [0.0115, 0.0088], { seg: 6, crease: 60, tag: 'head', mat: 'steel' });
    tine(0, 1.46); tine(0.118, 1.41); tine(-0.118, 1.41); K.mark('tip', [0, 1.46, 0]); K.mark('grip2', [0, 0.5, 0]);
  }, { skin: { haft: wood(DARKWOOD) } }),

  item('scythe', 'weapon', 192, 560, scythe(-0.5, 1.2, [[0.33, 0, -0.15], [-0.08, 0, -0.15]]), { skin: SCYTHE_SKIN }),

  item('javelin', 'weapon', 128, 350, (K) => {
    K.haft({ y0: -0.5, y1: 0.86, r: 0.0175, r1: 0.018, seg: 6, maxBand: 0.3, den: [0.75, 0.28], path: [-0.5, -0.2, 0, 0.3, 0.6, 0.86].map((y) => [0, y, 0]) }); K.socket({ y0: 0.8, y1: 0.93, r0: 0.0205, r1: 0.009, seg: 6 });
    K.plate([[-0.009, 0.92, 0.006, 0.0038], [0.009, 0.92, 0.006, 0.0038], [0.01, 0.965, 0.006, 0.0038], [0.033, 0.942, 0.002, 0], [0.023, 1.012, 0.0036, 0], [0, 1.1, 0.0015, 0], [-0.023, 1.012, 0.0036, 0], [-0.033, 0.942, 0.002, 0], [-0.01, 0.965, 0.006, 0.0038]], { bev: 0.009, crease: 25, tag: 'head', mat: 'steel' });
    K.grip({ y0: -0.06, y1: 0.06, r: [0.0192, 0.0192], swell: 0.05 }); fer(K, 0.788, 0.019); K.loopStrap([0.018, 0.045, 0], [0.018, -0.045, 0], [0.032, 0, 0], { w: 0.009, t: 0.0035, n: 4 }); K.mark('tip', [0, 1.1, 0]); K.mark('edge', [[0, 0.942, 0.033], [0, 1.1, 0]]);
  }, { skin: { haft: wood(0x9a7a4e) } })
];
