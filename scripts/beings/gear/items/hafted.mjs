// scripts/beings/gear/items/hafted.mjs — Haches, masses et marteaux : le fer, sa douille, ses attelles et son manche, chacun le sien.
import { item, wood, wrap, hide, ASH, OAK, DARKWOOD, LEATHER } from '../coat.mjs';
const E = 0.0028, lerp = (a, b, t) => a + (b - a) * t;
const edge = (z, y, bev = 0.032) => [z, y, E, 0, bev], body = (z, y, h = 0.014, r = 0.01) => [z, y, h, r, 0.004];
// Manche cintré : ventre vers -Z au milieu, patte évasée au bout (bois tourné à la plane).
const helve = (K, y0, y1, r, o = {}) => { const n = o.n || 5, b = o.bend ?? 0.012, path = [], rad = []; for (let i = 0; i <= n; i++) { const f = i / n; path.push([0, lerp(y0, y1, f), -b * Math.sin(f * Math.PI * 1.3) + (i === 0 ? b * 0.5 : 0)]); const k = i === 0 ? 1.16 : i === 1 ? 0.96 : 1; rad.push([r * 0.82 * k, r * 1.08 * k]); }
  const s = K.tube(path, rad, { seg: 7, side: [1, 0, 0], crease: 70, den: [0.65, 0.3], tag: 'haft', mat: 'wood', ...o }); K.mark('butt', path[0]); return s; };
const sleeve = (K, y0, y1, r, o = {}) => K.grip({ y0, y1, r: [r * 0.95, r * 1.2], swell: 0.04, ...o });
const fer = (K, y, r) => K.lathe([[0, y - 0.0075], [r * 1.12, y - 0.0065], [r * 1.12, y + 0.0065], [0, y + 0.0075]], { seg: 6, uv: 'roll', crease: 35, den: 0.6, tag: 'ferrule', mat: 'brass' });
const spikes = (K, c, r, n, h, w, skip = 0.8) => { let k = 0; for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, a = i * 2.39996, q = Math.sqrt(1 - y * y), d = [Math.cos(a) * q, y, Math.sin(a) * q]; if (d[1] < -skip) continue; K.spike([c[0] + d[0] * r * 0.92, c[1] + d[1] * r * 0.92, c[2] + d[2] * r * 0.92], d, h, w, { den: 0.78 }); k++; } return k; };
const ball = (K, y, r, o = {}) => K.lathe([[0, -r], [r * 0.5, -r * 0.87], [r * 0.87, -r * 0.5], [r, 0], [r * 0.87, r * 0.5], [r * 0.5, r * 0.87], [0, r]], { o: [0, y, 0], seg: 9, uv: 'roll', crease: 60, tag: 'head', mat: 'steel', ...o });

export default [
  item('axe', 'weapon', 192, 285, (K) => {
    helve(K, -0.2, 0.62, 0.0185); sleeve(K, -0.075, 0.06, 0.0175); fer(K, 0.505, 0.0195);
    K.plate([body(-0.036, 0.52), body(0.032, 0.522, 0.013), [0.092, 0.495, 0.009, 0.0055, 0.004], edge(0.145, 0.395, 0.014), edge(0.198, 0.392), edge(0.22, 0.478), edge(0.228, 0.57), edge(0.216, 0.655), edge(0.194, 0.7, 0.012), [0.096, 0.616, 0.009, 0.0055, 0.004], body(0.032, 0.6, 0.013), body(-0.036, 0.604)], { crease: 28, tag: 'head', mat: 'steel' });
    K.mark('edge', [[0, 0.392, 0.198], [0, 0.7, 0.194]]); K.mark('tip', [0, 0.62, 0]);
  }, { skin: { grip: wrap(0x54331f, 8) } }),

  item('francisca', 'weapon', 128, 180, (K) => {
    helve(K, -0.14, 0.335, 0.0165, { bend: 0.016, n: 4 }); fer(K, 0.242, 0.0175);
    K.plate([body(-0.026, 0.256), body(0.028, 0.26, 0.0125), [0.082, 0.226, 0.0085, 0.0055, 0.004], edge(0.142, 0.156, 0.012), edge(0.168, 0.195), edge(0.182, 0.265), edge(0.174, 0.334), edge(0.154, 0.382, 0.012), [0.082, 0.334, 0.0085, 0.0055, 0.004], body(0.028, 0.326, 0.0125), body(-0.026, 0.324)], { crease: 28, tag: 'head', mat: 'steel' });
    K.mark('edge', [[0, 0.156, 0.142], [0, 0.382, 0.154]]); K.mark('tip', [0, 0.335, 0]);
  }, { skin: { haft: wood(0x7a5836) } }),

  item('greataxe', 'weapon', 256, 620, (K) => {
    K.haft({ y0: -0.2, y1: 1.26, r: [0.019, 0.022], seg: 8, maxBand: 0.3 , den: [0.65, 0.3] }); K.lathe([[0.022, -0.215], [0.027, -0.21], [0.027, -0.185], [0.0215, -0.18]], { squash: [0.88, 1.05], seg: 8, tag: 'shoe', mat: 'steel' });
    sleeve(K, -0.1, 0.09, 0.0215); sleeve(K, 0.36, 0.52, 0.0215); fer(K, 0.955, 0.0225); K.langets({ y0: 1.0, y1: 0.74, r: 0.0185, w: 0.019 });
    const R = [[0.056, 0.978, 0.011, 0.0065, 0.004], edge(0.146, 0.885, 0.013), edge(0.22, 0.848), edge(0.256, 0.955), edge(0.266, 1.08), edge(0.256, 1.205), edge(0.22, 1.308), edge(0.146, 1.268, 0.013), [0.056, 1.182, 0.011, 0.0065, 0.004]];
    K.plate([body(0, 0.966, 0.02, 0.015), ...R, body(0, 1.194, 0.02, 0.015), ...R.slice().reverse().map(([z, ...q]) => [-z, ...q])], { crease: 28, tag: 'head', mat: 'steel' });
    K.lathe([[0.018, 1.235], [0.021, 1.25], [0.013, 1.27], [0.015, 1.285], [0, 1.36]], { seg: 6, crease: 40, tag: 'point', mat: 'steel' }); K.mark('edge', [[0, 0.848, 0.22], [0, 1.308, 0.22]]); K.mark('edge', [[0, 0.848, -0.22], [0, 1.308, -0.22]]); K.mark('grip2', [0, 0.44, 0]); K.mark('tip', [0, 1.36, 0]);
  }, { skin: { haft: wood(OAK), grip: wrap(0x3b2519, 9) } }),

  item('mace', 'weapon', 128, 690, (K) => {
    K.haft({ y0: -0.18, y1: 0.44, r: 0.0165, seg: 7, maxBand: 0.22 , den: [0.65, 0.3] }); sleeve(K, -0.13, 0.06, 0.0168, { risers: 1 }); fer(K, 0.348, 0.0185); K.lathe([[0.015, -0.195], [0.023, -0.188], [0.023, -0.176], [0.016, -0.17]], { seg: 8, tag: 'pommel', mat: 'steel' });
    K.lathe([[0.022, 0.36], [0.022, 0.368], [0.0195, 0.374], [0.0205, 0.42], [0.028, 0.43], [0.028, 0.53], [0.017, 0.546], [0.013, 0.556], [0, 0.572]], { seg: 8, uv: 'roll', crease: 45, tag: 'core', mat: 'steel' });
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; K.plate([[0.021, 0.42, 0.0055, 0.0045], [0.056, 0.426, 0.0045, 0.0028], [0.083, 0.482, 0.0036, 0.0022], [0.058, 0.536, 0.0045, 0.0028], [0.021, 0.542, 0.0055, 0.0045]], { u: [Math.sin(a), 0, Math.cos(a)], v: [0, 1, 0], bev: 0.007, tag: 'flange', mat: 'steel' }); }
    K.mark('tip', [0, 0.572, 0]); K.mark('edge', [[0, 0.426, 0.083], [0, 0.536, 0.083]]);
  }, { skin: { haft: wood(DARKWOOD) } }),

  item('club', 'weapon', 128, 380, (K) => {
    K.tube([[0, -0.1, 0.002], [0, -0.088, 0.002], [0, -0.02, 0], [0.002, 0.1, -0.006], [-0.004, 0.24, 0.004], [0.004, 0.36, 0.008], [0, 0.46, 0], [0, 0.515, -0.002], [0, 0.532, -0.002]], [[0.013, 0.014], [0.021, 0.022], [0.0165, 0.0175], [0.021, 0.023], [0.033, 0.035], [0.049, 0.052], [0.057, 0.06], [0.047, 0.05], [0.024, 0.026]], { seg: 9, side: [1, 0, 0], crease: 75, tag: 'club', mat: 'wood' }); K.mark('butt', [0, -0.1, 0.002]); K.mark('tip', [0, 0.532, 0]);
    for (const [y, a, r, q] of [[0.3, 0.4, 0.04, 0.02], [0.4, 2.5, 0.05, 0.022], [0.44, 4.4, 0.053, 0.021], [0.2, 5.4, 0.028, 0.014]]) K.lathe([[q, -0.012], [q * 0.8, q * 0.35], [q * 0.4, q * 0.55], [0, q * 0.5]], { o: [Math.cos(a) * r, y, Math.sin(a) * r], axis: [Math.cos(a), 0.25, Math.sin(a)], seg: 6, crease: 70, tag: 'knot', mat: 'wood' });
    K.grip({ y0: -0.07, y1: 0.045, r: [0.0192, 0.0205], swell: 0.02 });
  }, { skin: { club: (c, P) => { const b = P.wood(c, P.hex(0x6f5034), { rings: 60 }), w = P.sstep(0.42, 0.62, P.fbm(c.x * 26, c.y * 9, c.z * 26, 3)); return P.mix(b, P.lum(P.hex(0x3f2e20), 0.8 + 0.5 * P.fbm(c.x * 160, c.y * 40, c.z * 160, 2)), w * 0.75); }, knot: (c, P) => P.lum(P.hex(0x49331f), 0.7 + 0.6 * P.fract(Math.hypot(c.x, c.z) * 260)) } }),

  item('morningstar', 'weapon', 128, 690, (K) => {
    K.haft({ y0: -0.2, y1: 0.5, r: [0.017, 0.019], seg: 7, maxBand: 0.24 , den: [0.65, 0.3] }); sleeve(K, -0.14, 0.04, 0.0182); fer(K, 0.388, 0.0195); K.lathe([[0.023, 0.4], [0.023, 0.41], [0.02, 0.416], [0.022, 0.52], [0.032, 0.54]], { seg: 8, uv: 'roll', crease: 45, tag: 'core', mat: 'steel' }); K.langets({ y0: 0.41, y1: 0.27, r: 0.0175, w: 0.016 });
    ball(K, 0.585, 0.064); spikes(K, [0, 0.585, 0], 0.064, 17, 0.052, 0.0155); K.mark('tip', [0, 0.695, 0]);
  }, { skin: { haft: wood(OAK) } }),

  item('flail', 'weapon', 128, 800, (K) => {
    K.haft({ y0: -0.18, y1: 0.3, r: 0.0178, seg: 7, maxBand: 0.24 , den: [0.65, 0.3] }); sleeve(K, -0.14, 0.05, 0.0178, { risers: 1 }); fer(K, 0.218, 0.019); K.lathe([[0.022, 0.23], [0.0225, 0.238], [0.0195, 0.244], [0.0205, 0.298], [0.013, 0.31], [0, 0.314]], { seg: 8, uv: 'roll', crease: 45, tag: 'core', mat: 'steel' });
    for (let i = 0; i < 5; i++) { const y = 0.326 + i * 0.041, P = [], u = i & 1 ? [1, 0] : [0, 1]; for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, s = Math.sin(a) * 0.0135; P.push([u[0] * s, y + Math.cos(a) * 0.0265, u[1] * s]); } K.tube(P, [0.0044, 0.0044], { seg: 4, loop: true, perPoint: false, side: [u[1], 0, u[0]], tag: 'chain', mat: 'steel' }); }
    ball(K, 0.585, 0.055); spikes(K, [0, 0.585, 0], 0.055, 15, 0.046, 0.014); K.mark('tip', [0, 0.68, 0]);
  }, { skin: { haft: wood(DARKWOOD) } }),

  item('warhammer', 'weapon', 128, 510, (K) => {
    K.haft({ y0: -0.2, y1: 0.55, r: [0.0165, 0.019], seg: 8, maxBand: 0.25 , den: [0.65, 0.3] }); sleeve(K, -0.14, 0.05, 0.0178); fer(K, 0.288, 0.0188); K.langets({ y0: 0.5, y1: 0.3, r: 0.0172, w: 0.018 }); K.box([0, 0.522, 0], [0.048, 0.062, 0.054], { tag: 'core', mat: 'steel', crease: 30 });
    K.lathe([[0.019, 0.02], [0.021, 0.05], [0.034, 0.066], [0.036, 0.106], [0.03, 0.116], [0, 0.116]], { o: [0, 0.522, 0], axis: [0, 0, 1], side: [1, 0, 0], seg: 8, phase: 0.5, crease: 28, tag: 'head', mat: 'steel' }); for (const [x, y] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) K.spike([x * 0.014, 0.522 + y * 0.014, 0.114], [0, 0, 1], 0.014, 0.009);
    K.plate([[-0.02, 0.498, 0.016, 0.012], [-0.076, 0.506, 0.013, 0.009], [-0.132, 0.494, 0.009, 0.0045], [-0.184, 0.462, 0.0018, 0], [-0.142, 0.522, 0.01, 0.0045], [-0.082, 0.546, 0.014, 0.009], [-0.02, 0.548, 0.016, 0.012]], { bev: 0.0065, crease: 30, tag: 'beak', mat: 'steel' });
    K.lathe([[0.018, 0.548], [0.015, 0.562], [0.0165, 0.572], [0, 0.68]], { seg: 4, crease: 25, tag: 'point', mat: 'steel' }); K.mark('tip', [0, 0.68, 0]); K.mark('edge', [[0, 0.495, 0.116], [0, 0.55, 0.116]]);
  }, { skin: { haft: wood(ASH) } }),

  item('warpick', 'weapon', 128, 500, (K) => {
    helve(K, -0.2, 0.6, 0.0182, { bend: 0.008 }); sleeve(K, -0.14, 0.05, 0.0178); fer(K, 0.348, 0.0188); K.lathe([[0.025, 0.49], [0.026, 0.5], [0.024, 0.54], [0.026, 0.58], [0.025, 0.588]], { squash: [0.9, 1.1], seg: 8, uv: 'roll', crease: 45, tag: 'core', mat: 'steel' }); K.langets({ y0: 0.5, y1: 0.36, r: 0.016, w: 0.016 });
    K.plate([[0.018, 0.514, 0.014, 0.011], [0.108, 0.522, 0.012, 0.008], [0.205, 0.498, 0.0095, 0.0045], [0.285, 0.448, 0.006, 0.0025], [0.332, 0.398, 0.0014, 0], [0.295, 0.476, 0.006, 0.0025], [0.215, 0.538, 0.0095, 0.0045], [0.108, 0.568, 0.012, 0.008], [0.018, 0.57, 0.014, 0.011]], { bev: 0.0065, crease: 30, tag: 'beak', mat: 'steel' });
    K.lathe([[0.019, 0.015], [0.02, 0.05], [0.029, 0.062], [0.03, 0.09], [0, 0.092]], { o: [0, 0.541, 0], axis: [0, 0, -1], side: [1, 0, 0], seg: 6, crease: 28, tag: 'head', mat: 'steel' }); K.lathe([[0.016, 0.588], [0.015, 0.602], [0, 0.66]], { seg: 4, crease: 25, tag: 'point', mat: 'steel' });
    K.mark('tip', [0, 0.66, 0]); K.mark('edge', [[0, 0.45, 0.285], [0, 0.398, 0.332]]);
  }, { skin: { haft: wood(0x6d5034) } }),

  item('maul', 'weapon', 192, 560, (K) => {
    K.haft({ y0: -0.2, y1: 1.0, r: [0.02, 0.022], seg: 8, maxBand: 0.3 , den: [0.65, 0.3] }); sleeve(K, -0.1, 0.09, 0.021); sleeve(K, 0.32, 0.48, 0.021);
    K.lathe([[0, -0.155], [0.066, -0.155], [0.074, -0.145], [0.081, -0.05], [0.082, 0], [0.081, 0.05], [0.074, 0.145], [0.066, 0.155], [0, 0.155]], { o: [0, 1.0, 0], axis: [0, 0, 1], side: [1, 0, 0], seg: 10, crease: 40, tag: 'head', mat: 'steel' });
    for (const z of [-0.105, 0.105]) K.hoop({ c: [0, 1.0, z], axis: [0, 0, 1], r: 0.0785, w: 0.03, t: 0.006, seg: 10, tag: 'band', mat: 'iron' }); K.lathe([[0.027, 0.905], [0.029, 0.912], [0.028, 0.93]], { seg: 8, tag: 'ferrule', mat: 'brass' });
    K.mark('grip2', [0, 0.4, 0]); K.mark('tip', [0, 1.09, 0]); K.mark('edge', [[0, 0.95, 0.155], [0, 1.05, 0.155]]);
  }, { skin: { haft: wood(ASH), head: (c, P) => { const g = P.wood(c, [0.8, 0.8, 0.8], { along: 'z', rings: 70 }), e = Math.abs(c.nz) > 0.7 ? 0.8 + 0.3 * P.fract(Math.hypot(c.x, c.y - 1) * 90) : 1; return P.lum(g, e * (1 + 0.25 * P.wear(c))); } } }),

  item('staff', 'weapon', 192, 620, (K) => {
    const pth = [[0, -0.6, 0], [0, -0.5, 0.003], [0, -0.2, -0.004], [0, 0, 0], [0, 0.35, 0.006], [0, 0.7, -0.006], [0, 0.98, 0.004], [0, 1.1, 0], [0, 1.15, 0]]; K.tube(pth, [0.0185, 0.0195, 0.02, 0.019, 0.02, 0.0205, 0.0215, 0.022, 0.0185], { seg: 8, side: [1, 0, 0], crease: 70, den: [0.75, 0.32], tag: 'haft', mat: 'wood' });
    K.lathe([[0.018, 1.14], [0.028, 1.15], [0.021, 1.162], [0.036, 1.185], [0.038, 1.205], [0.026, 1.226], [0, 1.234]], { seg: 9, crease: 60, uv: 'roll', tag: 'knob', mat: 'wood' }); K.lathe([[0.0185, -0.615], [0.0225, -0.61], [0.022, -0.54], [0.0195, -0.535]], { seg: 8, tag: 'shoe', mat: 'iron' });
    sleeve(K, -0.1, 0.1, 0.0198, { risers: 2 }); sleeve(K, 0.42, 0.56, 0.02); fer(K, 1.125, 0.0225); K.mark('butt', [0, -0.615, 0]); K.mark('tip', [0, 1.234, 0]); K.mark('grip2', [0, 0.49, 0]);
  }, { skin: { haft: (c, P) => { const b = P.wood(c, P.hex(0x7d5b3a), { rings: 70, hand: true }), k = Math.abs(P.fract(c.y * 2.6 + 0.2) - 0.5) < 0.022 ? 0.45 : 1; return P.lum(b, k); }, knob: wood(0x5f4329, { rings: 120 }) } })
];
