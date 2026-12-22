// scripts/beings/gear/items/blades.mjs — Les lames : couteau, dague, scramasaxe, épée courte, épée, fauchon, sabre, épée longue, rapière,
// espadon. Chacune a sa garde, son pommeau, sa section de lame et son fourreau taillé dessus. Repère : scripts/make_gear.mjs.
import { item, scabbard, wrap, wood, hide, DARKWOOD, OAK } from '../coat.mjs';
const st = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// Garde de la main : arceau du bout de la garde au pommeau, côté tranchant.
const knuckle = (K, z, y0, y1, o = {}) => K.tube([[0, y0, z * 0.62], [0, y0 - 0.012, z], [0, (y0 + y1) / 2, z * 1.12], [0, y1 + 0.014, z * 0.72], [0, y1, z * 0.2]], [[0.004, 0.006], [0.0045, 0.0075], [0.004, 0.008], [0.004, 0.006], [0.0035, 0.004]], { seg: 6, side: [1, 0, 0], tag: 'bow', mat: 'brass', ...o });
const rivets = (c, P, ys, col) => { for (const y of ys) { const d = Math.hypot(c.y - y, c.z), [m, k] = P.rivet(d, 0.0042); if (m && Math.abs(c.nx) > 0.5) return P.mix(col, P.lum(P.hex(0xb98a3e), k), m); } return col; };

export default [
  item('knife', 'weapon', 96, 220, (K) => {
    K.blade({ y0: 0.05, y1: 0.24, w: 0.028, t: 0.0042, section: 'single', tipLen: 0.075, taper: 0.06, hold: 'back' });
    K.lathe([[0.012, 0.043], [0.014, 0.046], [0.013, 0.056]], { squash: [0.75, 1.15], seg: 8, tag: 'bolster', mat: 'brass' });
    K.tube([[0, -0.056, -0.004], [0, -0.05, -0.003], [0, -0.02, 0], [0, 0.015, 0.001], [0, 0.044, 0]], [[0.0085, 0.013], [0.0105, 0.0165], [0.0095, 0.0135], [0.0105, 0.0145], [0.0095, 0.0125]], { seg: 8, side: [1, 0, 0], tag: 'scales', mat: 'wood' }); K.mark('butt', [0, -0.056, -0.004]);
  }, { skin: { scales: (c, P) => rivets(c, P, [-0.036, 0, 0.032], P.wood(c, P.hex(OAK), { rings: 140 })) }, sheath: scabbard({ locket: 0.03, chape: 0.03, bands: [], thick: 0.014 }) }),

  item('dagger', 'weapon', 128, 360, (K) => {
    K.blade({ y0: 0.062, y1: 0.34, w: 0.034, t: 0.0075, tipLen: 0.11, taper: 0.2 }); K.guard({ y: 0.056, span: 0.105, h: 0.014, t: 0.018, droop: 0.012, end: 0.5 });
    K.grip({ y0: -0.05, y1: 0.05, r: [0.0105, 0.0135], risers: 1 }); K.pommel({ y: -0.05, r: 0.0185, type: 'pear', t: 0.015 });
  }, { sheath: scabbard({ locket: 0.03, chape: 0.045, bands: [0.06], thick: 0.016 }) }),

  item('seax', 'weapon', 128, 300, (K) => {
    K.blade({ y0: 0.06, y1: 0.46, w: 0.042, t: 0.007, section: 'single', tipLen: 0.15, taper: -0.08, hold: 'edge' });
    K.lathe([[0.013, 0.048], [0.0165, 0.052], [0.0165, 0.06], [0.013, 0.064]], { squash: [0.75, 1.3], seg: 8, tag: 'bolster', mat: 'brass' });
    K.tube([[0, -0.085, -0.006], [0, -0.076, -0.005], [0, -0.03, 0], [0, 0.02, 0.001], [0, 0.05, 0]], [[0.01, 0.015], [0.013, 0.02], [0.011, 0.0145], [0.012, 0.0165], [0.011, 0.0155]], { seg: 8, side: [1, 0, 0], tag: 'haft', mat: 'horn' }); K.mark('butt', [0, -0.085, -0.006]);
  }, { skin: { haft: (c, P) => { const g = P.fract(c.y * 70 + 0.6 * Math.sin(c.x * 90 + c.y * 40)); return P.lum(P.mix(P.hex(0xb89a70), P.hex(0x7d6242), g < 0.16 ? 0.8 : 0.1), 0.8 + 0.35 * P.fbm(c.x * 50, c.y * 50, c.z * 50, 2)); } }, sheath: scabbard({ locket: 0.04, chape: 0.05, bands: [0.09], thick: 0.016 }) }),

  item('shortsword', 'weapon', 128, 380, (K) => {
    K.blade({ y0: 0.075, y1: 0.62, w: 0.056, t: 0.0085, tipLen: 0.13, taper: 0.1, widen: (f) => 1 - 0.12 * Math.sin(Math.min(1, f * 1.6) * Math.PI), stations: 6 });
    K.lathe([[0.012, 0.055], [0.03, 0.058], [0.033, 0.066], [0.03, 0.074], [0.014, 0.076]], { squash: [0.62, 1.15], seg: 10, tag: 'guard', mat: 'wood' });
    K.grip({ y0: -0.052, y1: 0.056, r: [0.0125, 0.0155], risers: 3, tag: 'ribs', mat: 'bone' }); K.pommel({ y: -0.05, r: 0.024, type: 'ball', t: 0.02, tag: 'pommel', mat: 'wood' });
  }, { skin: { guard: wood(DARKWOOD), pommel: wood(DARKWOOD) }, sheath: scabbard({ locket: 0.05, chape: 0.06, bands: [0.12, 0.24] }) }),

  item('sword', 'weapon', 192, 440, (K) => {
    K.blade({ y0: 0.092, y1: 0.84, w: 0.052, t: 0.0068, section: 'fuller', tipLen: 0.1, taper: 0.26, stations: 4 }); K.guard({ y: 0.084, span: 0.185, h: 0.019, t: 0.02, droop: 0.012, mat: 'steel' });
    K.grip({ y0: -0.075, y1: 0.077, r: [0.0125, 0.0155] }); K.pommel({ y: -0.073, r: 0.027, type: 'wheel', t: 0.022, mat: 'steel' });
  }, { sheath: scabbard({ bands: [0.12, 0.26] }) }),

  item('falchion', 'weapon', 192, 380, (K) => {
    K.blade({ y0: 0.082, y1: 0.74, w: 0.043, t: 0.0068, section: 'single', tipLen: 0.13, taper: 0, hold: 'back', widen: (f) => 1 + 0.72 * st(0.25, 0.86, f), stations: 7 }); K.guard({ y: 0.074, span: 0.14, h: 0.017, t: 0.019, droop: -0.01 });
    K.grip({ y0: -0.062, y1: 0.068, r: [0.0125, 0.0155] }); K.pommel({ y: -0.06, r: 0.023, type: 'wheel', t: 0.02 });
  }, { skin: { grip: wrap(0x5a2f1e, 7) }, sheath: scabbard({ bands: [0.11, 0.24], chape: 0.09 }) }),

  item('sabre', 'weapon', 192, 480, (K) => {
    K.blade({ y0: 0.078, y1: 0.86, w: 0.038, t: 0.0066, section: 'single', tipLen: 0.12, taper: 0.12, curve: (f) => 0.035 * f - 0.115 * f * f, stations: 8 }); K.guard({ y: 0.07, span: 0.105, h: 0.014, t: 0.026, end: 0.6 }); knuckle(K, 0.052, 0.07, -0.064);
    K.grip({ y0: -0.062, y1: 0.066, r: [0.0115, 0.0145], risers: 2 }); K.lathe([[0.012, -0.06], [0.0165, -0.066], [0.015, -0.078], [0, -0.084]], { squash: [0.85, 1.15], seg: 8, tag: 'pommel', mat: 'brass' }); K.mark('butt', [0, -0.084, 0]);
  }, { skin: { grip: wrap(0x232026, 12), scab: hide(0x2c2526) }, sheath: { ...scabbard({ bands: [0.1, 0.27], chape: 0.12 }), tris: 330 } }),

  item('longsword', 'weapon', 192, 460, (K) => {
    K.blade({ y0: 0.142, y1: 1.1, w: 0.05, t: 0.0075, section: 'diamond', tipLen: 0.2, taper: 0.3, stations: 6 }); K.guard({ y: 0.133, span: 0.24, h: 0.018, t: 0.019, droop: 0, knob: 1.45, mat: 'steel' });
    K.grip({ y0: -0.118, y1: 0.126, r: [0.012, 0.0155], risers: 2, swell: 0.14 }); K.lathe([[0.012, 0.118], [0.0185, 0.128], [0.015, 0.142], [0.012, 0.16]], { squash: [0.7, 1.2], seg: 8, tag: 'rain', mat: 'leather' });
    K.pommel({ y: -0.115, r: 0.0235, type: 'pear', t: 0.021, mat: 'steel' }); K.mark('grip2', [0, -0.085, 0]);
  }, { skin: { grip: wrap(0x2f2620, 16) }, sheath: scabbard({ bands: [0.13, 0.3], chape: 0.1 }) }),

  item('rapier', 'weapon', 192, 640, (K) => {
    K.blade({ y0: 0.07, y1: 1.04, w: 0.021, t: 0.0078, section: 'diamond', tipLen: 0.12, taper: 0.45, stations: 5 }); K.guard({ y: 0.058, span: 0.215, h: 0.011, t: 0.011, droop: 0.01, knob: 1.8, mat: 'steel' });
    K.lathe([[0.011, 0.064], [0.034, 0.068], [0.052, 0.08], [0.059, 0.098], [0.0565, 0.099], [0.049, 0.084], [0.033, 0.073], [0.011, 0.069]], { closed: true, seg: 12, uv: 'roll', crease: 60, tag: 'cup', mat: 'steel' }); knuckle(K, 0.05, 0.056, -0.056, { mat: 'steel' });
    K.grip({ y0: -0.055, y1: 0.052, r: [0.0105, 0.013] }); K.pommel({ y: -0.054, r: 0.0185, type: 'pear', t: 0.0175, mat: 'steel' });
  }, { skin: { grip: (c, P) => P.lum(P.hex(0xb7a26a), 0.45 + 0.6 * Math.sin(P.fract(c.t * 26 + c.s) * Math.PI)), cup: (c, P) => { const a = Math.atan2(c.x, c.z), r = Math.hypot(c.x, c.z), h = P.sstep(0.5, 0.7, Math.sin(a * 8) * Math.sin(r * 260)); return P.lum(P.steel(c), 1 - 0.45 * h); }, scab: hide(0x2a1f1b) }, sheath: scabbard({ bands: [0.1, 0.25], chape: 0.09, locket: 0.05 }) }),

  item('greatsword', 'weapon', 256, 620, (K) => {
    K.blade({ y0: 0.18, y1: 1.4, w: 0.068, t: 0.0092, section: 'fuller', tipLen: 0.17, taper: 0.2, stations: 5, fuller: { to: 0.5, w: 0.3 } }); K.guard({ y: 0.168, span: 0.32, h: 0.024, t: 0.025, droop: 0.028, knob: 1.5, mat: 'steel' });
    K.tube([[0, 0.182, 0], [0, 0.19, 0], [0, 0.262, 0], [0, 0.27, 0]], [[0.0085, 0.035], [0.0095, 0.0375], [0.0095, 0.0365], [0.008, 0.034]], { seg: 8, side: [1, 0, 0], tag: 'ricasso', mat: 'leather' });
    for (const s of [1, -1]) K.plate([[s * 0.026, 0.285, 0.0045, 0.002], [s * 0.075, 0.33, 0.0025, 0], [s * 0.026, 0.335, 0.0045, 0.002]], { bev: 0.008, tag: 'flukes', mat: 'steel' });
    K.grip({ y0: -0.152, y1: 0.158, r: [0.0135, 0.0175], risers: 3, swell: 0.16 }); K.pommel({ y: -0.148, r: 0.031, type: 'wheel', t: 0.027, mat: 'steel' }); K.mark('grip2', [0, -0.11, 0]);
  }, { skin: { grip: wrap(0x3b2519, 18), ricasso: wrap(0x4a3020, 8) }, // au dos : porte-lame de cuir, la lame reste nue de part et d'autre
    sheath: { tris: 260, parts: (K) => { const R = (y, a, b) => [[0, a], [b, a * 0.6], [b, -a * 0.6], [0, -a], [-b, -a * 0.6], [-b, a * 0.6]].map(([x, z]) => [x, y, z]);
      K.loft([R(0.4, 0.038, 0.009), R(0.404, 0.042, 0.012), R(0.74, 0.04, 0.0115), R(0.744, 0.036, 0.009)], { tag: 'scab', mat: 'leather', axis: [0, 1, 0], side: [0, 0, 1], crease: 45 });
      for (const y of [0.43, 0.68]) { K.loft([R(y, 0.042, 0.012), R(y, 0.045, 0.0155), R(y + 0.034, 0.045, 0.0155), R(y + 0.034, 0.041, 0.012)], { tag: 'band', mat: 'leather', axis: [0, 1, 0], side: [0, 0, 1], crease: 40 }); K.buckle([0.017, y + 0.017, 0], { u: [0, 0, 1], v: [0, 1, 0], w: 0.034, h: 0.036, bar: 0.0045 }); }
      K.mark('mouth', [0, 0.4, 0]); K.mark('tip', [0, 0.744, 0]); } } })
];
