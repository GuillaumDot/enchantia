// scripts/beings/human/wear/plate.mjs — Armures dures et protections de membre : harnois (homme, femme), épaulières, jambières, gants.
// Chaque plaque est rigide sur son os ; seules les parties souples prennent les poids fondus du corps.
import { BODY, SIDES, dress, isTorso, isHip, armhole, neckHole, hem, arm, bump, ss, J } from './base.mjs';
import { makeBody } from '../../sdf.mjs';
import { coreOf } from './cut.mjs';
import { girdle, strap, buckle, block, lathe, plate, V, on } from './trim.mjs';
const S = (s) => (s > 0 ? 'L' : 'R');

// Harnois : plastron à arête, dossière, gorgerin, braconnière en lames qui se chevauchent, deux tassettes. La femme a sa cuirasse.
export function harness(K) {
  const b = BODY[K.b], G = dress(b.B, 0.024, isTorso, { tag: 6 }), fem = K.b === 'f'; if (fem) G.ball([0, 1.3, 0.05], [0.115, 0.08, 0.068], { tag: 6, k: 0.05 }); G.cone([0, 1.03, 0], [0, 0.94, 0], b.hip[0] - 0.012, b.hip[0] + 0.004, { tag: 6, bone: 'Spine', s: [1, 1, 0.8], k: 0.03 });
  const relief = (x, y, z) => (z > 0 ? 0.022 * bump(x, 0.022) * ss(1.02, 1.1, y) * ss(1.43, 1.36, y) + 0.004 * bump(y - (1.155 - 0.4 * Math.abs(x)), 0.009) : -0.005 * bump(x, 0.02)) - 0.004 * bump(y - 1.06, 0.008), f = coreOf(G, relief), n = K.n(20), lames = [];
  for (let i = 0; i < (K.lod ? 2 : 4); i++) { const N = K.lod ? 2 : 4, t = i / N, y = 1.025 - 0.155 * t, e = 0.016 + 0.05 * t; lames.push(lathe([[1, y], [1.02 + 0.004, y - 0.155 / N * 1.25, 6, 1]], { n, s: [b.hip[0] + e, b.hip[1] + e], c: [0, 0, -0.004], rim: 0.05, reg: 6 })); }
  const tass = SIDES.map(([L, s]) => plate({ c: [0.1 * s, 0.9, 0.0], r: [0.108, 0.17, 0.155], u: [-0.62, 0.62], v: [0.05, -0.95], nu: K.lod ? 2 : 5, nv: K.lod ? 2 : 4, th: 0.006, reg: 6, bone: 'UpperLeg_' + L }));
  const N0 = (r, y0, y1, e, g) => lathe([[r, y0, g, 1], [r + e, (y0 + y1) / 2, g], [r + e * 2.4, y1, g, 1]], { n: K.n(16), s: [1, 1], c: [0, 0, -0.012], rim: 0.006, bone: 'Neck' });
  return { arms: false, soft: { G, tris: K.lod ? 240 : 680, relief, open: [neckHole(b.neck + 0.018, 1.3), armhole(0.071), hem(1.0)], marks: K.lod ? [] : [[armhole(0.081), 9]], rim: 0.012 },
    trim: [...lames, ...tass, N0(b.neck + 0.008, 1.515, 1.44, 0.013, 6), girdle(f, b.belt + 0.022, 0.024, { n, out: 0.006, reg: 3 }), ...(K.lod ? [] : [...SIDES.map(([, s]) => strap(f, [[0.108 * s, 1.36, 0.12], [0.1 * s, 1.5, 0.0], [0.108 * s, 1.38, -0.11]], 0.022, { n: 6, out: 0.005, reg: 3 })), ...SIDES.map(([, s]) => { const o = on(f, 1.37, 0.72 * s, 0.006); return block(o.p, o.g, [0, 1, 0], [0.014, 0.012, 0.004]); })])] };
}
// Épaulières. Cuir : un dôme et une lame, sangle sur la poitrine. Fer : trois lames articulées et une garde de cou relevée.
export function spaulders(iron) {
  return (K) => {
    const b = BODY[K.b], f = coreOf(dress(b.B, 0.03, isTorso, { tag: 3 })), T = [], g = iron ? 6 : 3;
    for (const [L, s] of SIDES) {
      const c = [0.174 * s, 1.416, -0.002], fr = [[0, 0, -s], [0, 1, 0], [s, 0, 0]], P = (r, v, w, bone, e) => plate({ c, r, frame: fr, u: [-w, w], v, nu: K.lod ? 4 : 8, nv: K.lod ? 2 : 3, th: 0.007, reg: g, bone, edge: e });
      if (iron) { T.push(P([0.098, 0.088, 0.094], [1.38, 0.28], 1.6, 'UpperArm_' + L), P([0.094, 0.104, 0.090], [0.34, -0.18], 1.35, 'UpperArm_' + L), P([0.088, 0.114, 0.085], [-0.12, -0.66], 1.16, 'UpperArm_' + L)); T.push(plate({ c: [0.1 * s, 1.44, -0.005], r: [0.05, 0.11, 0.1], frame: [[0, 0, -s], [0, 1, 0], [s, 0, 0]], u: [-0.95, 0.95], v: [0.25, 0.95], nu: K.lod ? 3 : 6, nv: 2, th: 0.006, reg: 6, bone: 'Chest' })); }
      else { T.push(P([0.09, 0.094, 0.09], [1.45, 0.1], 1.6, 'UpperArm_' + L), P([0.083, 0.1, 0.083], [0.2, -0.5], 1.15, 'UpperArm_' + L, (t) => -0.12 * Math.sin(Math.PI * t))); }
      if (!K.lod) for (const a of iron ? [-0.9, 0, 0.9] : [-0.75, 0.75]) { const v = iron ? 0.36 : 0.16, r = iron ? 0.097 : 0.092, q = [Math.sin(a) * Math.cos(v), Math.sin(v), Math.cos(a) * Math.cos(v)], n = [0, 1, 2].map((i) => fr[0][i] * q[0] + fr[1][i] * q[1] + fr[2][i] * q[2]); T.push({ ...block(V.add(c, n, r), n, [0, 1, 0], [0.007, 0.007, 0.004], 6, 0.9, 0.4), bone: 'UpperArm_' + L }); }
    }
    T.push(strap(f, [[0.135, 1.42, 0.07], [0.06, 1.36, 0.14], [0, 1.335, 0.15], [-0.06, 1.36, 0.14], [-0.135, 1.42, 0.07]], 0.024, { n: K.n(10), reg: 3, out: 0.006 }), strap(f, [[0.135, 1.43, -0.07], [0.05, 1.4, -0.12], [-0.05, 1.4, -0.12], [-0.135, 1.43, -0.07]], 0.024, { n: K.n(8), reg: 3, out: 0.006 })); if (!K.lod) T.push(buckle(f, 1.335, 0, 0.013, 0.016, 0.009));
    return { arms: true, trim: T };
  };
}
// Jambières : lame de tibia à arête, genouillère en coquille, deux sangles au mollet.
export function greaves(K) {
  const T = [], M = []; for (const [L, s] of SIDES) {
    const x = 0.1 * s, G = makeBody({ part: 'Leg' + L, bone: 'LowerLeg_' + L, tag: 6 }); G.cone([x, 0.5, 0.004], [x, 0.36, -0.004], 0.072, 0.0745, { k: 0.01 }); G.cone([x, 0.36, -0.004], [x, 0.18, -0.006], 0.0745, 0.071, { k: 0.02 }); const relief = (X, y, z) => 0.009 * bump(X - x, 0.014) * (z > 0 ? 1 : 0), f = (X, y, z) => G.dist(X, y, z);
    M.push({ G, h: 0.0045, tris: K.lod ? 34 : 104, relief, open: [(X, y, z) => -0.012 - z + 0.25 * Math.max(0, 0.3 - y), (X, y) => y - 0.47, (X, y) => 0.215 - y], rim: 0.008, bone: 'LowerLeg_' + L });
    T.push(plate({ c: [x, 0.505, 0.008], r: [0.083, 0.082, 0.09], u: [-1.35, 1.35], v: [0.78, -0.72], nu: K.lod ? 4 : 7, nv: K.lod ? 2 : 4, th: 0.006, reg: 6, bone: 'LowerLeg_' + L })); if (!K.lod) T.push({ ...block([x, 0.505, 0.099], [0, 0, 1], [0, 1, 0], [0.011, 0.011, 0.005], 6, 0.9, 0.5), bone: 'LowerLeg_' + L });
    for (const y of K.lod ? [0.34] : [0.4, 0.27]) T.push({ ...strap(f, [-1.75, -2.4, -3.14, -3.9, -4.55].map((a) => [x + Math.sin(a) * 0.075, y, -0.004 + Math.cos(a) * 0.075]), 0.02, { n: K.lod ? 4 : 6, reg: 3, out: 0.005 }), bone: 'LowerLeg_' + L });
  } return { arms: false, legs: true, soft: M, trim: T };
}
// Gants : doigts pleins, manchette évasée à revers.
export function gloves(K) {
  const b = BODY[K.b], M = []; for (const [L, s] of SIDES) {
    const G = dress(b.B, 0.0035, (q) => q.bone === 'Hand_' + L, { tag: 3 }), a = arm(s, 1.72), e = arm(s, 2.02), k = K.b === 'f' ? 0.93 : 1; for (const q of G.P) q.k = 0.008; G.cone(e.p, a.p, 0.031 * k, 0.043 * k, { bone: 'LowerArm_' + L, part: 'Arm' + L, tag: 3, k: 0.012 }); G.cone(a.p, arm(s, 1.62).p, 0.043 * k, 0.05 * k, { bone: 'LowerArm_' + L, part: 'Arm' + L, tag: 3, k: 0.006 });
    const cut = (t) => (x, y, z) => { const { p, d } = arm(s, t); return -((x - p[0]) * d[0] + (y - p[1]) * d[1] + (z - p[2]) * d[2]); }; M.push({ G, h: 0.0032, tris: K.lod ? 84 : 262, open: [cut(1.72)], marks: K.lod ? [] : [[cut(1.775), 9]], rim: 0.008 });
  } return { arms: true, soft: M };
}
