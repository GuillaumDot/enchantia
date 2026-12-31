// scripts/beings/human/wear/dress.mjs — Habits civils cousus par les tailleurs du monde (textile.js) : robe de femme à devant ouvert,
// surcot sans manches, houppelande, pourpoint, sarrau, froc à scapulaire ; châle et mantelet. Même contrat que torso.mjs : une fiche
// reçoit K { b corps, lod, n(k) facettes } et rend { soft, trim, arms }. Régions : 1 chemise, 3 cuir, 5 surtout, 7 cape, 8 coiffe, 9 galon.
import { BODY, SIDES, dress, isTorso, isHip, isArm, sleeve, sleeveCut, armhole, neckHole, vee, hem, skirt, folds, sum, ss, bump } from './base.mjs';
import { coreOf } from './cut.mjs';
import { girdle, strap, buckle, studs, block, horn, on, V } from './trim.mjs';
const O = { tag: 5 }, upper = (b, g, o = O) => dress(b.B, g, (q) => isTorso(q) || isHip(q), o), TAU = Math.PI * 2;
const collar = (G, b, g, y1) => G.cone([0, 1.44, -0.012], [0, y1, -0.007], b.neck + g + 0.008, b.neck + g, { ...O, bone: 'Neck', k: 0.016 });
const above = (y0, r) => (x, y, z) => Math.min(y - y0, r - Math.hypot(x, z));

// Robe de femme : corsage lacé, encolure carrée, manches au coude, longue jupe à plis ouverte devant sur le jupon.
export function gown(K) {
  const b = BODY[K.b], G = upper(b, 0.017); skirt(G, 1.01, 0.06, [b.hip[0] + 0.01, b.hip[1] + 0.01], [0.325, 0.305], O);
  for (const [, s] of SIDES) sleeve(G, s, [[0, 0.062], [0.5, 0.062], [1.02, 0.070]], 0.017, { ...O, flare: 0.007 });
  const w = (y) => 0.03 + 0.105 * ss(1.0, 0.1, y), front = (x, y, z) => Math.min(w(y) - Math.abs(x), 0.985 - y, z), lace = (x, y, z) => Math.min(0.026 + 0.03 * ss(1.02, 1.36, y) - Math.abs(x), y - 1.0, z);
  const relief = sum(folds(8, 0.021, 0.99, 0.16, 0.6), (x, y, z) => -0.007 * ss(-0.004, 0.01, front(x, y, z))), f = coreOf(G, relief);
  const tie = (y, q) => strap(f, [[-0.036 * q, y - 0.012, 0.13], [0, y, 0.134], [0.036 * q, y + 0.012, 0.13]], 0.006, { n: 2, out: 0.005, reg: 9 });
  return { arms: true, soft: { G, h: 0.006, tris: K.lod ? 430 : 1260, relief, open: [neckHole(b.neck + 0.012), (x, y, z) => Math.min(0.088 - Math.abs(x), y - 1.392, z + 0.02), sleeveCut(1.02, [1, -1], null, 0.088), hem(0.075, (a) => 0.012 * Math.sin(a * 8 + 0.6))], marks: [[lace, 1], [hem(0.112), 9], [front, 1], [sleeveCut(0.95, [1, -1], null, 0.092), 9]], rim: 0.011 },
    trim: [girdle(f, b.belt - 0.008, 0.017, { n: K.n(20), out: 0.006, reg: 9 }), ...(K.lod ? [] : [1.06, 1.12, 1.18, 1.24, 1.3].map((y, i) => tie(y, i & 1 ? 1 : -1)))] };
}
// Surcot : sans manches, emmanchures larges bordées, à mi-mollet, fendu aux flancs, ceinture basse sur les hanches.
export function surcot(K) {
  const b = BODY[K.b], G = upper(b, 0.02); skirt(G, 1.0, 0.3, [b.hip[0] + 0.008, b.hip[1] + 0.01], [0.268, 0.236], O);
  const relief = folds(8, 0.018, 0.93, 0.38, 1.4), f = coreOf(G, relief), slit = (x, y, z) => Math.min((0.72 - y) * 0.16 - Math.abs(z + 0.01), 0.72 - y);
  return { arms: false, soft: { G, h: 0.006, tris: K.lod ? 330 : 980, relief, open: [neckHole(b.neck + 0.014), vee(1.35, 0.32), armhole(0.084), hem(0.31), slit], marks: [[hem(0.352), 9], [armhole(0.1), 9], [neckHole(b.neck + 0.032, 1.42), 9]], line: (x, y) => y < 0.7, rim: 0.011 },
    trim: [girdle(f, (a) => 0.965 - 0.02 * Math.cos(a), 0.034, { n: K.n(22), out: 0.009 }), K.lod ? null : buckle(f, 0.945, 0, 0.022, 0.024), K.lod ? null : strap(f, [[0.02, 0.94, 0.17], [0.03, 0.86, 0.18], [0.03, 0.78, 0.2]], 0.024, { n: 4, out: 0.008 })] };
}
// Houppelande : grand manteau ouvert sous la ceinture, col rabattu, manches larges à revers, à mi-mollet.
export function coat(K) {
  const b = BODY[K.b], G = upper(b, 0.024); skirt(G, 1.0, 0.36, [b.hip[0] + 0.012, b.hip[1] + 0.014], [0.27, 0.234], O); collar(G, b, 0.026, 1.53); G.ball([0, 1.466, 0.004], [0.112, 0.03, 0.092], { ...O, bone: 'Chest', k: 0.02 });
  for (const [, s] of SIDES) sleeve(G, s, [[0, 0.065], [0.6, 0.062], [1, 0.058], [1.72, 0.06]], 0.02, { ...O, flare: 0.004 });
  const gap = (y) => 0.004 + 0.12 * ss(0.99, 0.36, y), chest = (y) => 0.005 + 0.062 * ss(1.24, 1.47, y), relief = sum(folds(7, 0.018, 0.97, 0.4, 2.1), (x, y) => 0.004 * Math.sin(y * 48 + Math.abs(x) * 30) * ss(0.21, 0.24, Math.abs(x)) * ss(0.98, 1.05, y)), f = coreOf(G, relief);
  const edge = (e) => (x, y, z) => Math.min((y > 1 ? chest(y) : gap(y)) + e - Math.abs(x), z), lap = (x, y, z) => Math.min(chest(y) + 0.038 - Math.abs(x), y - 1.23, z);
  return { arms: true, soft: { G, h: 0.006, tris: K.lod ? 430 : 1300, relief, open: [above(1.515, 0.16), neckHole(b.neck + 0.014, 1.44), edge(0), sleeveCut(1.72, [1, -1], null, 0.094), hem(0.37)], marks: [[lap, 9], [above(1.462, 0.13), 9], [sleeveCut(1.55, [1, -1], null, 0.094), 9], [hem(0.4), 9], [edge(0.016), 9]], line: (x, y) => y < 0.99, rim: 0.013 },
    trim: [girdle(f, b.belt, 0.04, { n: K.n(20), out: 0.01 }), K.lod ? null : buckle(f, b.belt, 0, 0.021, 0.026)] };
}
// Pourpoint : ajusté, col droit, rang de boutons, manches bouffantes au haut du bras, petites basques.
export function doublet(K) {
  const b = BODY[K.b], G = upper(b, 0.018); skirt(G, 1.0, 0.86, [b.hip[0] + 0.004, b.hip[1] + 0.006], [0.204, 0.164], O); collar(G, b, 0.012, 1.55);
  for (const [, s] of SIDES) { sleeve(G, s, [[0, 0.06], [0.42, 0.061], [0.66, 0.05], [1, 0.05], [1.88, 0.041]], 0.016, O); G.ball([0.2 * s, 1.385, -0.002], [0.053, 0.072, 0.059], { ...O, part: 'Arm' + (s > 0 ? 'L' : 'R'), bone: 'UpperArm_' + (s > 0 ? 'L' : 'R'), k: 0.02 }); }
  const rib = (x, y, z) => (Math.abs(x) < 0.205 && y > 1.0 ? 0.005 * (Math.abs(Math.sin(Math.atan2(x, z + 0.004) * 6)) - 0.6) : Math.abs(x) >= 0.205 && y > 1.27 ? 0.006 * Math.sin((z + Math.abs(x)) * 120) : 0), f = coreOf(G, rib), slit = (x, y) => Math.min((0.975 - y) * 0.16 - Math.abs(x), 0.975 - y);
  return { arms: true, soft: { G, tris: K.lod ? 400 : 1160, relief: rib, open: [above(1.512, 0.13), sleeveCut(1.88), hem(0.868), slit], marks: [[above(1.488, 0.12), 9], [hem(0.888), 9], [sleeveCut(1.8), 9], [(x, y, z) => Math.min(0.013 - Math.abs(x), y - 0.98, z), 9]], rim: 0.011 },
    trim: [girdle(f, b.belt - 0.004, 0.026, { n: K.n(20), out: 0.007 }), ...(K.lod ? [] : [buckle(f, b.belt - 0.004, 0, 0.016, 0.018), ...studs(f, [1.07, 1.125, 1.18, 1.235, 1.29, 1.345, 1.4].map((y) => [y, 0]), 0.0085, 6)])] };
}
// Sarrau : blouse de travail ample, froncée sous l'empiècement, manches bouffantes serrées au poignet, sans ceinture.
export function smock(K) {
  const b = BODY[K.b], G = upper(b, 0.022); skirt(G, 1.12, 0.56, [b.hip[0] + 0.022, b.hip[1] + 0.026], [0.262, 0.222], O);
  for (const [, s] of SIDES) sleeve(G, s, [[0, 0.062], [0.5, 0.063], [1, 0.061], [1.55, 0.057], [1.76, 0.044], [1.86, 0.043]], 0.02, O);
  const relief = sum((x, y, z) => 0.0055 * Math.sin(Math.atan2(x, z) * 26) * bump(y - 1.31, 0.075), (x, y, z) => (Math.abs(x) > 0.34 || y > 1.24 ? 0 : 0.016 * ss(1.24, 0.7, y) * (0.7 * Math.sin(Math.atan2(x, z) * 10 + 0.5) + 0.3 * Math.sin(Math.atan2(x, z) * 19 + 2)))), f = coreOf(G, relief);
  return { arms: true, soft: { G, h: 0.006, tris: K.lod ? 360 : 1120, relief, open: [neckHole(b.neck + 0.006), vee(1.34, 0.2), sleeveCut(1.86), hem(0.575)], marks: [[(x, y, z) => Math.min(y - 1.375, 0.17 - Math.abs(x), 0.3 - Math.abs(z)), 9], [sleeveCut(1.79), 9]], rim: 0.011 },
    trim: K.lod ? [] : [-1, 1].map((q) => strap(f, [[0.012 * q, 1.35, 0.14], [0.026 * q, 1.31, 0.15], [0.03 * q, 1.26, 0.16]], 0.008, { n: 3, out: 0.005, reg: 9 })) };
}
// Froc : robe droite aux pieds, scapulaire (région coiffe : même drap que la capuche) devant et derrière, ceinture de corde dessous.
export function habit(K) {
  const b = BODY[K.b], G = upper(b, 0.018); skirt(G, 1.0, 0.05, [b.hip[0] + 0.008, b.hip[1] + 0.01], [0.285, 0.262], O);
  for (const [, s] of SIDES) sleeve(G, s, [[0, 0.06], [0.6, 0.061], [1, 0.063], [1.76, 0.074]], 0.018, { ...O, flare: 0.004 });
  const pan = (x, y, z) => Math.min(0.098 + 0.012 * ss(1.0, 0.3, y) - Math.abs(x), y - 0.24, 1.6 - y), relief = sum(folds(8, 0.019, 0.95, 0.16, 0.2), (x, y, z) => 0.009 * ss(-0.003, 0.003, pan(x, y, z))), f = coreOf(G, relief), hip = (x, y, z) => Math.abs(x) - 0.09;
  const cord = (from, to) => girdle(f, b.belt, 0.02, { n: K.n(8), out: 0.008, reg: 10, bevel: 0.9, from, to });
  return { arms: true, soft: { G, h: 0.006, tris: K.lod ? 440 : 1300, relief, open: [neckHole(b.neck + 0.008, 1.4), sleeveCut(1.76, [1, -1], null, 0.108), hem(0.052, (a) => 0.011 * Math.sin(a * 8 + 0.2))], marks: [[(x, y, z) => (hip(x, y, z) > 0.03 ? -1 : pan(x, y, z)), 8]], rim: 0.011 }, trim: [cord(0.72, Math.PI - 0.72), cord(Math.PI + 0.72, TAU - 0.72)] };
}
const yoke = (b, g, k = 0.035) => dress(b.B, g, (q) => isTorso(q) || isArm(q), { tag: 7, k });
// Châle : jeté sur les épaules, pointe dans le dos, pans croisés et noués sur la poitrine, frange.
export function shawl(K) {
  const b = BODY[K.b], G = yoke(b, 0.034); G.cone([0, 1.42, -0.012], [0, 1.52, -0.02], b.neck + 0.04, b.neck + 0.03, { tag: 7, bone: 'Neck', part: 'Torso', k: 0.03 });
  const y0 = (a) => { const c = Math.abs(a); return 1.235 - 0.2 * ss(1.9, Math.PI, c) + 0.02 * Math.cos(a * 2) - 0.08 * bump(c, 0.34) + 0.012 * Math.abs((((a * 15) / Math.PI) % 2 + 2) % 2 - 1); }, relief = (x, y, z) => 0.006 * Math.sin(Math.atan2(x, z) * 9 + y * 26) + 0.004 * Math.sin(y * 60 + Math.abs(x) * 40), f = (x, y, z) => G.dist(x, y, z) - relief(x, y, z);
  const o = on(f, 1.3, 0, 0.004), tail = (q) => horn([[0.012 * q, 1.3, o.p[2]], [0.034 * q, 1.24, o.p[2] + 0.012], [0.05 * q, 1.17, o.p[2] + 0.008]], [0.012, 0.017, 0.02], { n: 5, reg: 7, flat: 0.45 });
  return { arms: true, soft: { G, h: 0.0055, tris: K.lod ? 172 : 560, relief, open: [(x, y, z) => Math.min(b.neck + 0.022 - Math.hypot(x, z + 0.012), y - 1.36), (x, y, z) => Math.min((y - 1.33) * 0.75 - Math.abs(x), y - 1.33, z), (x, y, z) => y0(Math.atan2(x, z)) - y, (x, y) => Math.abs(x) - 0.262], marks: K.lod ? [] : [[(x, y, z) => y0(Math.atan2(x, z)) + 0.022 - y, 9]], line: (x, y, z) => y < 1.3 || z > 0, rim: 0.01 },
    trim: K.lod ? [] : [block(V.add(o.p, [0, 0, 0.012]), [0, 0, 1], [0, 1, 0], [0.02, 0.017, 0.014], 7, 0.8, 0.6), tail(1), tail(-1)] };
}
// Mantelet : cape courte jusqu'aux coudes, col de fourrure, fermail.
export function capelet(K) {
  const b = BODY[K.b], G = yoke(b, 0.047, 0.045); G.cone([0, 1.4, -0.012], [0, 1.54, -0.014], b.neck + 0.05, b.neck + 0.03, { tag: 7, bone: 'Neck', part: 'Torso', k: 0.04 });
  const relief = (x, y, z) => 0.009 * Math.sin(Math.atan2(x, z) * 11 + 0.8) * ss(1.46, 1.2, y), f = (x, y, z) => G.dist(x, y, z) - relief(x, y, z), low = (a) => 1.13 + 0.02 * Math.cos(a * 2), n = K.lod ? 9 : 16, P = Array.from({ length: n + 1 }, (_, i) => { const a = -2.75 + (5.5 * i) / n; return on(f, 1.475 + 0.012 * Math.cos(a), a + Math.PI, 0.006).p; }), c = on(f, 1.425, 0, 0.008);
  return { arms: true, soft: { G, h: 0.0055, tris: K.lod ? 180 : 560, relief, open: [(x, y, z) => Math.min(b.neck + 0.02 - Math.hypot(x, z + 0.012), y - 1.36), (x, y, z) => Math.min(0.003 + 0.09 * ss(1.4, 1.13, y) - Math.abs(x), 1.42 - y, z), (x, y, z) => low(Math.atan2(x, z)) - y, (x, y) => Math.abs(x) - 0.275], marks: [[(x, y, z) => low(Math.atan2(x, z)) + 0.024 - y, 9]], line: () => true, rim: 0.012 },
    trim: [horn(P, P.map((_, i) => 0.026 + 0.005 * Math.sin(i * 2.4)), { n: K.lod ? 5 : 7, reg: 13 }), K.lod ? null : block(c.p, c.g, [0, 1, 0], [0.019, 0.019, 0.007], 9, 0.95, 0.6)] };
}
