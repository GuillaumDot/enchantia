// scripts/beings/gear/items/ranged.mjs — Tir et jet : arc, arc long, arbalète, fronde, fouet, coup-de-poing ; carquois et ses traits.
import { item, wood, wrap, hide, ASH, OAK, DARKWOOD, LEATHER, BLACK } from '../coat.mjs';
const T2 = Math.PI * 2;
const fer = (K, y, r) => K.lathe([[0, y - 0.0075], [r * 1.12, y - 0.0065], [r * 1.12, y + 0.0065], [0, y + 0.0075]], { seg: 6, uv: 'roll', crease: 35, den: 0.6, tag: 'ferrule', mat: 'brass' });
// Trait dans le carquois : fût et trois pennes, planté en (x, z), de y0 à y1.
const shaft = (K, x, z, y0, y1, k) => { const lean = [x * 0.35, z * 0.35]; K.tube([[x * 0.6, y0, z * 0.6], [x + lean[0], y1, z + lean[1]]], [0.0034, 0.0034], { seg: 4, tag: 'shaft', mat: 'wood', den: [1, 0.4] });
  for (let i = 0; i < 3; i++) { const a = k + i * T2 / 3, f = 0.62, px = x + lean[0] * f, pz = z + lean[1] * f; K.plate([[0.002, y1 - 0.082, 0.0009], [0.013, y1 - 0.066, 0.0007], [0.014, y1 - 0.018, 0.0007], [0.002, y1 - 0.01, 0.0009]], { o: [px, 0, pz], u: [Math.cos(a), 0, Math.sin(a)], v: [0, 1, 0], tag: k & 1 ? 'pen1' : 'pen0', mat: 'cloth' }); } };
const quiver = (h, r, n, y1) => (K) => {
  K.lathe([[0, 0], [r * 0.8, 0], [r * 0.88, 0.012], [r * 0.94, h * 0.5], [r, h - 0.03], [r * 1.02, h], [r * 0.9, h], [r * 0.86, h - 0.05], [0, h - 0.05]], { seg: 10, squash: [1, 0.86], uv: 'auto', crease: 50, tag: 'body', mat: 'leather' });
  for (const y of [h * 0.16, h * 0.62, h - 0.024]) K.lathe([[r * 0.9, y - 0.014], [r * 1.05, y - 0.013], [r * 1.05, y + 0.013], [r * 0.9, y + 0.014]], { seg: 10, squash: [1, 0.86], closed: true, uv: 'roll', crease: 45, tag: 'band', mat: 'leather' });
  K.buckle([0, h * 0.62, r * 0.92], { u: [1, 0, 0], v: [0, 1, 0], w: 0.028, h: 0.034, bar: 0.004 });
  for (let i = 0; i < n; i++) { const a = i * 2.4, q = i ? 0.55 : 0; shaft(K, Math.cos(a) * r * q, Math.sin(a) * r * 0.8 * q, h - 0.09, y1 - (i % 3) * 0.016, i); } K.mark('strap', [0, h * 0.62, -r * 0.8]); };

export default [
  item('bow', 'weapon', 128, 660, (K) => {
    K.bow({ len: 1.2, brace: 0.23, w: 0.044, t: 0.028, recurve: 0.55, n: 6, seg: 6, den: [0.88, 0.42] }); K.grip({ y0: -0.065, y1: 0.065, r: [0.02, 0.018], swell: 0.08, o: [0, 0, 0] });
    for (const s of [1, -1]) { K.tube([[0, s * 0.545, -0.176], [0, s * 0.575, -0.202], [0, s * 0.605, -0.226], [0, s * 0.63, -0.222]], [0.0105, 0.0115, 0.0095, 0.0042], { seg: 6, side: [1, 0, 0], tag: 'nock', mat: 'steel' }); K.hoop({ c: [0, s * 0.082, -0.004], axis: [0, 1, -s * 0.12], r: 0.0205, w: 0.02, t: 0.003, seg: 8, tag: 'ferrule', mat: 'brass' }); K.hoop({ c: [0, s * 0.33, -0.042], axis: [0, 1, -s * 0.4], r: 0.0175, w: 0.03, t: 0.0024, seg: 7, tag: 'bind', mat: 'cord' }); }
  }, { skin: { limb: wood(0x7a4f2c, { rings: 160 }) }, points: () => ({ grip2: [0, 0, -0.23] }) }),

  item('longbow', 'weapon', 128, 455, (K) => {
    K.bow({ len: 1.86, brace: 0.2, w: 0.04, t: 0.035, recurve: 0, n: 7, seg: 7, den: [0.88, 0.4] }); K.grip({ y0: -0.075, y1: 0.075, r: [0.0195, 0.0205], swell: 0.05 });
    for (const s of [1, -1]) { K.tube([[0, s * 0.895, -0.186], [0, s * 0.93, -0.2], [0, s * 0.955, -0.206]], [0.0095, 0.0105, 0.0038], { seg: 6, side: [1, 0, 0], tag: 'nock', mat: 'horn' }); fer(K, s * 0.082, 0.0205); }
  }, { skin: { limb: (c, P) => P.mix(P.wood(c, P.hex(0xb58a52), { rings: 150 }), P.wood(c, P.hex(0x7d3f22), { rings: 150 }), P.sstep(-0.004, 0.004, -c.nz * 0.01)) }, points: () => ({ grip2: [0, 0, -0.2] }) }),

  item('crossbow', 'weapon', 192, 635, (K) => { // dessus de l'arbrier vers -Z (le pouce), clef dessous vers +Z
    const R = [[-0.3, 0.023, 0.038, 0.012], [-0.29, 0.026, 0.042, 0.012], [-0.16, 0.022, 0.028, 0.004], [-0.03, 0.023, 0.028, 0], [0.08, 0.027, 0.033, 0], [0.3, 0.026, 0.029, -0.002], [0.5, 0.023, 0.024, -0.003]];
    K.tube(R.map(([y, , , z]) => [0, y, z]), R.map(([, a, b]) => [a, b]), { section: [[1, 0.6], [0.6, 1], [-0.6, 1], [-1, 0.6], [-1, -0.75], [-0.75, -1], [0.75, -1], [1, -0.75]], side: [1, 0, 0], crease: 35, tag: 'stock', mat: 'wood', den: [1, 0.65] });
    const n = 7, p = [], r = []; for (let i = -n; i <= n; i++) { const q = i / n, a = Math.abs(q); p.push([q * 0.335, 0.465 - 0.1 * a * a - (a > 0.95 ? -0.014 : 0), -0.012]); r.push([0.0085 * (1 - 0.32 * a), 0.022 * (1 - 0.42 * a)]); } K.tube(p, r, { seg: 6, side: [0, 1, 0], crease: 60, den: [1, 0.55], tag: 'prod', mat: 'steel' });
    K.tube([[-0.328, 0.372, -0.013], [0, 0.352, -0.027], [0.328, 0.372, -0.013]], [0.0034, 0.0034, 0.0034], { seg: 4, tag: 'string', mat: 'cord' }); K.lathe([[0, -0.016], [0.017, -0.016], [0.017, 0.016], [0, 0.016]], { o: [0, 0.075, -0.022], axis: [1, 0, 0], seg: 8, crease: 40, tag: 'nut', mat: 'horn' });
    K.tube([[0, 0.055, 0.032], [0, -0.02, 0.052], [0, -0.12, 0.052], [0, -0.19, 0.058]], [[0.0055, 0.007], [0.006, 0.006], [0.007, 0.0055], [0.005, 0.0045]], { section: 'rect', side: [1, 0, 0], tag: 'tiller', mat: 'iron' });
    K.tube([[-0.018, 0.49, 0], [-0.052, 0.53, 0], [-0.047, 0.585, 0], [0, 0.6, 0], [0.047, 0.585, 0], [0.052, 0.53, 0], [0.018, 0.49, 0]], [0.006, 0.0065, 0.0065, 0.007, 0.0065, 0.0065, 0.006], { seg: 5, side: [0, 0, 1], tag: 'stirrup', mat: 'iron' });
    for (const x of [-0.018, 0.018]) K.tube([[x, 0.43, 0.024], [x * 1.6, 0.46, 0.006], [x, 0.488, -0.028]], [0.007, 0.0075, 0.007], { seg: 5, tag: 'bridle', mat: 'cord' }); K.mark('tip', [0, 0.6, 0]); K.mark('butt', [0, -0.3, 0.012]); K.mark('string', [0, 0.352, -0.027]); K.mark('grip2', [0, 0.3, 0]);
  }, { skin: { stock: (c, P) => { const g = Math.abs(c.x) < 0.005 && c.nz < -0.6 && c.y > 0.09 ? 0.42 : 1, b = P.wood(c, P.hex(0x6b4528), { rings: 110, hand: true }), k = P.sstep(0.0018, 0.0006, Math.abs(Math.abs(c.z) - 0.015)) * (Math.abs(c.nx) > 0.8 && c.y > 0.1 ? 1 : 0); return P.mix(P.lum(b, g), P.hex(0xd8c8a0), k * 0.85); } } }),

  item('sling', 'weapon', 96, 260, (K) => {
    for (const s of [1, -1]) K.tube([[0, 0.0, s * 0.005], [0, 0.18, s * 0.014], [0, 0.4, s * 0.018], [0, 0.55, s * 0.034]], [0.0042, 0.004, 0.004, 0.0045], { seg: 4, tag: 'cord', mat: 'cord', den: [1, 0.3] });
    const F = []; for (let i = 0; i <= 6; i++) { const q = i / 6 * 2 - 1, w = 0.04 * Math.sqrt(1 - 0.92 * q * q), dp = -0.022 * (1 - q * q); F.push([[w, 0.6 + q * 0.01 + dp * 0.4, q * 0.054], [0, 0.6 + 0.022 * (1 - q * q), q * 0.054], [-w, 0.6 + q * 0.01 + dp * 0.4, q * 0.054], [0, 0.595 + 0.018 * (1 - q * q), q * 0.054]]); } K.loft(F, { tag: 'pouch', mat: 'leather', crease: 60, side: [1, 0, 0] });
    K.lathe([[0, -0.022], [0.016, -0.016], [0.024, 0], [0.017, 0.015], [0, 0.021]], { o: [0, 0.612, 0], axis: [0, 0, 1], seg: 7, crease: 60, tag: 'stone', mat: 'bone' }); K.tube([[0, 0.006, 0.015], [0, -0.01, 0.013], [0, -0.024, 0], [0, -0.01, -0.013], [0, 0.006, -0.015], [0, 0.016, 0]], [0.0036, 0.0036], { perPoint: false, seg: 4, loop: true, tag: 'cord', mat: 'cord' });
    K.mark('tip', [0, 0.64, 0]); K.mark('butt', [0, -0.027, 0]);
  }, { skin: { stone: (c, P) => P.lum(P.hex(0x8f8c86), 0.75 + 0.45 * P.fbm(c.x * 120, c.y * 120, c.z * 120, 3)) }, // rangée : la fronde pliée en deux tours, pendue au passant par sa boucle
    sheath: { tris: 260, parts: (K) => { for (const [r, x] of [[0.034, -0.006], [0.028, 0.004], [0.031, 0.012]]) { const L = []; for (let i = 0; i < 10; i++) { const a = i / 10 * T2; L.push([x, 0.085 + Math.cos(a) * r * 2.3, Math.sin(a) * r]); } K.tube(L, [0.004, 0.004], { perPoint: false, seg: 3, loop: true, side: [1, 0, 0], tag: 'cord', mat: 'cord', den: [1, 0.3] }); }
      K.box([0, 0.08, -0.015], [0.028, 0.052, 0.02], { tag: 'pouch', mat: 'leather' }); K.mark('mouth', [0, 0.16, 0]); K.mark('tip', [0, 0, 0]); } } }),

  item('whip', 'weapon', 128, 620, (K) => {
    K.grip({ y0: -0.11, y1: 0.12, r: [0.0148, 0.0158], risers: 2, swell: 0.08 }); K.lathe([[0.012, -0.108], [0.0205, -0.118], [0.0175, -0.134], [0, -0.14]], { seg: 8, tag: 'pommel', mat: 'brass' }); fer(K, 0.116, 0.0162); K.mark('butt', [0, -0.14, 0]);
    const P = [[0, 0.115, 0]], R = [0.0135], N = 34; for (let i = 0; i <= N; i++) { const f = i / N, a = -Math.PI / 2 + f * T2 * 2.6, r = 0.105 - 0.028 * f; P.push([(f - 0.4) * 0.05 * Math.sin(f * 9), 0.255 + Math.sin(a) * r, Math.cos(a) * r]); R.push(0.0125 - 0.0078 * f); } K.tube(P, R, { seg: 5, side: [1, 0, 0], crease: 80, den: [0.82, 0.38], tag: 'lash', mat: 'leather' }); K.mark('tip', [0, 0.36, 0]);
  }, { skin: { lash: (c, P) => P.lum(P.leather(c, P.hex(0x3e281a)), 0.65 + 0.6 * Math.abs(Math.sin(c.v * 260 + c.s * T2 * 2))), grip: wrap(0x2e2018, 14) } }),

  item('knuckles', 'weapon', 96, 460, (K) => {
    for (const z of [-0.0365, -0.0122, 0.0122, 0.0365]) { const L = []; for (let i = 0; i < 8; i++) { const a = i / 8 * T2; L.push([0, 0.012 + Math.sin(a) * 0.0138, z + Math.cos(a) * 0.0125]); } K.tube(L, [0.0038, 0.0048], { perPoint: false, seg: 5, loop: true, side: [1, 0, 0], tag: 'ring', mat: 'steel' }); K.spike([0, 0.026, z], [0, 1, 0], 0.02, 0.0085); }
    K.tube([[0, -0.001, -0.05], [0, -0.0045, -0.02], [0, -0.0045, 0.02], [0, -0.001, 0.05]], [[0.0065, 0.005], [0.008, 0.006], [0.008, 0.006], [0.0065, 0.005]], { seg: 6, side: [1, 0, 0], tag: 'bar', mat: 'steel' }); K.mark('tip', [0, 0.046, 0]); K.mark('butt', [0, -0.01, 0]);
  }),

  item('quiver', 'bag', 128, 800, quiver(0.5, 0.062, 7, 0.66), { skin: { body: hide(0x5c3d26), band: hide(0x33241a), pen0: (c, P) => P.lum(P.hex(0xd2cabb), 0.7 + 0.4 * P.fract(c.y * 300 + Math.hypot(c.x, c.z) * 200)), pen1: (c, P) => P.lum(P.hex(0x8f2f20), 0.75 + 0.4 * P.fract(c.y * 300)) } }),
  item('quiver_bolt', 'bag', 128, 800, quiver(0.34, 0.066, 7, 0.46), { skin: { body: hide(0x46301f), band: hide(0x2a1d15), pen0: (c, P) => P.lum(P.hex(0x3b3a3a), 0.8 + 0.5 * P.fract(c.y * 300)), pen1: (c, P) => P.lum(P.hex(0x5c4a35), 0.8 + 0.4 * P.fract(c.y * 300)) } })
];
