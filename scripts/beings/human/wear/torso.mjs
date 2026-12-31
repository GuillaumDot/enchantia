// scripts/beings/human/wear/torso.mjs — Habits et armures souples du buste : chacun sa coupe (longueur, manches, encolure, ourlet), sa
// matière (région) et ses garnitures. Une fiche reçoit K { b corps 'm' | 'f', lod, n(k) facettes } et rend { soft, trim, arms }.
import { BODY, SIDES, dress, isTorso, isHip, sleeve, sleeveCut, armhole, neckHole, vee, hem, frontOpen, skirt, folds, sum, ss, bump, noise1, arm } from './base.mjs';
import { coreOf } from './cut.mjs';
import { girdle, strap, buckle, studs, sheet, merge, on, mesh, V, block, reach, plate } from './trim.mjs';
const upper = (b, g, o) => dress(b.B, g, (q) => isTorso(q) || isHip(q), o);
const pip = (o, r, reg) => { const M = mesh(), u = V.norm(V.cross([0, 1, 0], o.g)), w = V.cross(o.g, u), t = V.add(o.p, o.g, 0.0055), C = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, c]) => V.add(V.add(o.p, u, a * r), w, c * r)); for (let i = 0; i < 4; i++) M.face([C[i], C[(i + 1) % 4], t], reg, 0.92); for (let i = 0; i < M.nor.length; i += 3) { const n = [M.nor[i], M.nor[i + 1], M.nor[i + 2]]; if (V.dot(n, o.g) < 0) { for (let k = 0; k < 3; k++) M.nor[i + k] = -n[k]; } } for (let i = 0; i < M.idx.length; i += 3) { const a = M.idx[i], n = V.cross(V.sub(M.pos.slice(M.idx[i + 1] * 3, M.idx[i + 1] * 3 + 3), M.pos.slice(a * 3, a * 3 + 3)), V.sub(M.pos.slice(M.idx[i + 2] * 3, M.idx[i + 2] * 3 + 3), M.pos.slice(a * 3, a * 3 + 3))); if (V.dot(n, o.g) < 0) { const s = M.idx[i + 1]; M.idx[i + 1] = M.idx[i + 2]; M.idx[i + 2] = s; } } return M; };

// Cotte de toile : ample, fendue au cou, serrée par une ceinture, ourlet évasé en plis.
export function tunic(K) {
  const b = BODY[K.b], G = upper(b, 0.018, { tag: 5 }); skirt(G, 1.0, 0.65, [b.hip[0] + 0.006, b.hip[1] + 0.006], [0.246, 0.198], { tag: 5 }); G.ball([0, 1.075, 0.004], [b.hip[0] + 0.024, 0.054, b.hip[1] + 0.024], { tag: 5, bone: 'Spine', k: 0.03 }); // blousant 2-3 cm sur la ceinture
  for (const [, s] of SIDES) sleeve(G, s, [[0, 0.062], [0.55, 0.064], [1, 0.062], [1.5, 0.052]], 0.018, { tag: 5 });
  const relief = sum(folds(7, 0.017, 0.98, 0.66, 0.4), (x, y) => (0.0045 * Math.sin(y * 65 + x * 26) - 0.005 * bump(y - 1.155, 0.028)) * ss(0.2, 0.23, Math.abs(x)) * ss(0.98, 1.05, y)), f = coreOf(G, relief);
  return { arms: true, soft: { G, tris: K.lod ? 380 : 1120, relief, open: [neckHole(b.neck), vee(1.37, 0.28), sleeveCut(1.5), hem(0.655)], rim: 0.011, weight: (x, y) => (y < 0.72 || y > 1.38 ? 2 : 1) }, trim: [girdle(f, b.belt, 0.04, { n: K.n(20), out: 0.009 }), K.lod ? null : buckle(f, b.belt, 0, 0.019, 0.025), K.lod ? null : strap(f, [[0.028, 1.0, 0.16], [0.036, 0.95, 0.17], [0.042, 0.9, 0.18]], 0.024, { n: 3, out: 0.007 })] };
}
// Gambison : piqué de gros boudins verticaux, col droit, trois attaches de cuir, jupe fendue devant et derrière, manches longues.
export function gambeson(K) {
  const b = BODY[K.b], o = { tag: 10 }, G = upper(b, 0.022, o); skirt(G, 1.0, 0.79, [b.hip[0] + 0.008, b.hip[1] + 0.008], [0.232, 0.18], o); G.cone([0, 1.44, -0.012], [0, 1.56, -0.006], b.neck + 0.016, b.neck + 0.002, { ...o, bone: 'Neck', k: 0.016 });
  for (const [, s] of SIDES) sleeve(G, s, [[0, 0.063], [0.6, 0.063], [1, 0.058], [1.9, 0.043]], 0.02, o);
  const relief = (x, y, z) => (Math.abs(x) < 0.215 || y > 1.36 ? 0.0115 * (Math.abs(Math.sin(Math.atan2(x, z + 0.004) * 9)) - 0.55) * ss(1.5, 1.42, y) : 0.006 * (Math.abs(Math.sin(y * 52)) - 0.6)), f = coreOf(G, relief), slit = (x, y) => Math.min((0.955 - y) * 0.13 - Math.abs(x), 0.955 - y);
  return { arms: true, soft: { G, tris: K.lod ? 400 : 1280, relief, open: [(x, y) => Math.min(y - 1.512, 0.12 - Math.abs(x)), sleeveCut(1.9), hem(0.795), slit], rim: 0.013, weight: (x, y) => (y > 1.0 && Math.abs(x) < 0.2 ? 1.5 : 1) }, trim: [girdle(f, b.belt, 0.034, { n: K.n(20), out: 0.007 }), ...(K.lod ? [] : [1.14, 1.24, 1.34].map((y) => strap(f, [[-0.05, y, 0.14], [0, y, 0.15], [0.05, y, 0.14]], 0.018, { n: 3, out: 0.006 })))] };
}
// Haubert : mailles minces qui blousent sur la ceinture, manches au coude évasées, ourlet en dents, col et bas de laiton.
export function mail(K) {
  const b = BODY[K.b], o = { tag: 6 }, G = upper(b, 0.013, o); skirt(G, 1.0, 0.68, [b.hip[0] - 0.002, b.hip[1] - 0.002], [0.226, 0.178], o); G.ball([0, 1.062, 0.004], [b.hip[0] + 0.007, 0.046, b.hip[1] + 0.014], { ...o, bone: 'Spine', k: 0.02 });
  for (const [, s] of SIDES) sleeve(G, s, [[0, 0.057], [0.5, 0.058], [0.92, 0.0615]], 0.013, { ...o, flare: 0.006 });
  const relief = sum(folds(7, 0.008, 0.96, 0.7, 1.1), (x, y) => 0.0035 * Math.sin(y * 46 + x * 9) * ss(1.04, 1.12, y)), f = coreOf(G, relief), teeth = (a) => 0.03 * Math.abs(((a * 14 / Math.PI) % 2 + 2) % 2 - 1);
  return { arms: true, soft: { G, tris: K.lod ? 385 : 1160, relief, open: [neckHole(b.neck + 0.003), sleeveCut(0.92, [1, -1], (a) => -0.015 * Math.abs(((a * 6 / Math.PI) % 2 + 2) % 2 - 1), 0.096), hem(0.68, teeth)], rim: 0.009, weight: (x, y) => (y < 0.76 ? 4 : 1) }, trim: [girdle(f, b.belt - 0.004, 0.038, { n: K.n(20), out: 0.009 }), K.lod ? null : buckle(f, b.belt - 0.004, 0, 0.02, 0.024), girdle((x, y, z) => Math.hypot(x, z + 0.012) - (b.neck + 0.002), 1.478, 0.016, { n: K.n(16), out: 0.008, reg: 9, c: [0, -0.012], ao: 0.85 })] };
}
// Haillons : une manche arrachée, l'autre en lambeaux, trous, ourlet déchiré, corde à la taille.
export function rags(K) {
  const b = BODY[K.b], o = { tag: 5 }, G = upper(b, 0.011, o); skirt(G, 1.0, 0.64, [b.hip[0] - 0.004, b.hip[1] - 0.004], [0.222, 0.172], o); sleeve(G, 1, [[0, 0.055], [0.55, 0.057], [0.86, 0.06]], 0.011, o); sleeve(G, -1, [[0, 0.055], [0.3, 0.056]], 0.011, o);
  const relief = sum(folds(8, 0.012, 1.0, 0.66, 2.2), (x, y, z) => 0.004 * Math.sin(y * 60 + z * 40) * ss(1.0, 1.1, y)), f = coreOf(G, relief), tear = (a) => 0.1 * noise1(a * 3.4 + 20, 3) + 0.06 * Math.abs(((a * 11 / Math.PI) % 2 + 2) % 2 - 1), hole = (c, r) => (x, y, z) => r - Math.hypot(x - c[0], (y - c[1]) * 0.7, z - c[2]), H = (y, a, r) => hole(on(f, y, a).p, r);
  return { arms: true, soft: { G, tris: K.lod ? 350 : 960, relief, open: [neckHole(b.neck + 0.012), vee(1.31, 0.34), sleeveCut(0.84, [1], (a) => 0.035 * noise1(a * 3 + 9, 1)), sleeveCut(0.22, [-1], (a) => 0.03 * noise1(a * 3 + 9, 2)), hem(0.635, tear), H(1.18, -2.6, 0.03), H(1.27, 0.75, 0.024), H(0.86, 1.3, 0.034)], rim: 0.004, weight: (x, y) => (y < 0.82 ? 3 : 1) },
    trim: [girdle(f, b.belt - 0.006, 0.02, { n: K.n(20), out: 0.011, reg: 10, bevel: 0.9 }), ...(K.lod ? [] : [strap(f, [[0.03, 1.0, 0.16], [0.045, 0.94, 0.17], [0.04, 0.88, 0.18]], 0.012, { n: 3, out: 0.008, reg: 10 }), patch(f, 1.12, -0.42, 0.036, 0.04, 10)])] };
}
const patch = (f, y, a, w, h, reg) => { const M = mesh(), N = 3, P = []; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const e = i % N && j % N ? 0.0035 : 0.0008, o = on(f, y + (j / N - 0.5) * 2 * h, a + (i / N - 0.5) * 2 * w / 0.13, e); P.push(M.v(o.p, o.g, reg, 0.86)); } for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = j * (N + 1) + i; M.quad(P[q], P[q + 1], P[q + N + 2], P[q + N + 1]); } return M; };
// Gilet : ouvert devant sur la chemise, sans manches, bordé de cuir, court.
export function vest(K) {
  const b = BODY[K.b], G = upper(b, 0.018, { tag: 5 }), f = coreOf(G), w = (y) => 0.024 + 0.05 * ss(1.2, 1.45, y) + 0.014 * ss(1.05, 0.93, y); G.cone([0, 1.03, 0], [0, 0.86, -0.004], b.hip[0] - 0.012, b.hip[0] + 0.012, { tag: 5, bone: 'Hips', s: [1.04, 1, 0.8], k: 0.03 });
  const lace = (y) => strap(f, [[-0.036, y, 0.13], [0, y - 0.008, 0.134], [0.036, y, 0.13]], 0.007, { n: 2, out: 0.007, reg: 3 });
  return { arms: false, soft: { G, tris: K.lod ? 232 : 620, open: [neckHole(b.neck + 0.006), armhole(0.066), (x, y, z) => Math.min(w(y) - Math.abs(x), z), hem(0.93)], marks: [[(x, y, z) => Math.min(w(y) + 0.016 - Math.abs(x), z), 3], [hem(0.946), 3]], rim: 0.011 }, trim: K.lod ? [] : [1.09, 1.15, 1.21].map(lace) };
}
// Tabard : deux pans longs qui tombent des épaules, flancs ouverts, ceinture et bande de couleur au bas.
export function tabard(K) {
  const b = BODY[K.b], G = upper(b, 0.022, { tag: 5 }); skirt(G, 1.0, 0.5, [b.hip[0] + 0.006, b.hip[1] + 0.012], [0.22, 0.19], { tag: 5 });
  const relief = (x, y) => 0.01 * ss(0.96, 0.55, y) * Math.sin(x * 62), f = coreOf(G, relief), w = (y) => 0.128 + 0.022 * ss(1.05, 0.5, y);
  return { arms: false, soft: { G, tris: K.lod ? 260 : 620, relief, open: [neckHole(b.neck + 0.01), (x, y) => Math.abs(x) - w(y), hem(0.505)], marks: [[hem(0.545), 9]], line: (x, y) => y < 0.93, rim: 0.005 }, trim: [girdle(f, b.belt, 0.036, { n: K.n(20), out: 0.008 }), K.lod ? null : buckle(f, b.belt, 0, 0.02, 0.023)] };
}
// Tablier : bavette et pan de devant, bretelle au cou, liens noués dans le dos, poche.
export function apron(K) {
  const b = BODY[K.b], G = upper(b, 0.028, { tag: 3 }); skirt(G, 1.0, 0.56, [b.hip[0] + 0.012, b.hip[1] + 0.022], [0.236, 0.205], { tag: 3 });
  const relief = (x, y) => 0.008 * ss(0.95, 0.6, y) * Math.sin(x * 40 + 0.6), f = coreOf(G, relief), w = (y) => (y > 1.0 ? 0.105 - 0.03 * ss(1.15, 1.36, y) + 0.055 * ss(1.08, 1.0, y) : 0.16 + 0.03 * ss(1.0, 0.7, y));
  return { arms: false, soft: { G, tris: K.lod ? 152 : 400, relief, open: [(x, y, z) => 0.012 - z, (x, y) => Math.abs(x) - w(y), (x, y) => y - 1.365, hem(0.565)], line: (x, y) => y < 0.9, rim: 0.004 },
    trim: [girdle(f, b.belt + 0.004, 0.018, { n: K.n(20), out: 0.004, reg: 9 }), ...[1, -1].map((s) => strap((x, y, z) => f(x, y, z) + 0.006, [[0.066 * s, 1.352, 0.13], [0.082 * s, 1.45, 0.08], [0.076 * s, 1.5, 0], [0.045 * s, 1.47, -0.09], [0, 1.43, -0.12]], 0.02, { n: K.n(8), reg: 9, out: 0.005 })), K.lod ? null : patch(f, 0.84, 0, 0.055, 0.045, 3)] };
}
// Robe : longue jusqu'aux pieds, manches en cloche, col roulé de drap, cordelière à pans.
export function robe(K) {
  const b = BODY[K.b], o = { tag: 5 }, G = upper(b, 0.022, o); skirt(G, 1.0, 0.05, [b.hip[0] + 0.014, b.hip[1] + 0.014], [0.315, 0.285], o); G.ball([0, 1.072, 0.004], [b.hip[0] + 0.024, 0.054, b.hip[1] + 0.024], { ...o, bone: 'Spine', k: 0.03 });
  for (const [, s] of SIDES) sleeve(G, s, [[0, 0.066], [0.6, 0.068], [1, 0.069], [1.8, 0.078]], 0.022, { ...o, flare: 0.004 });
  const R = 10, rr = b.neck + 0.02; for (let i = 0; i < R; i++) { const P = (k) => { const a = k / R * Math.PI * 2; return [Math.sin(a) * rr, 1.468 + 0.012 * -Math.cos(a) - 0.018 * bump(a % 6.28 - 0, 0.5), Math.cos(a) * rr - 0.012]; }; G.cone(P(i), P(i + 1), 0.024, 0.024, { ...o, bone: 'Neck', k: 0.01 }); }
  const relief = sum(folds(8, 0.020, 0.98, 0.16, 0.7), (x, y) => (0.005 * Math.sin(y * 50 + Math.abs(x) * 28) - 0.0045 * bump(y - 1.155, 0.028)) * ss(0.21, 0.24, Math.abs(x)) * ss(0.95, 1.0, y)), f = coreOf(G, relief);
  return { arms: true, soft: { G, h: 0.006, tris: K.lod ? 420 : 1360, relief, open: [(x, y, z) => Math.min(b.neck + 0.004 - Math.hypot(x, z + 0.012), y - 1.4), sleeveCut(1.8, [1, -1], null, 0.098), hem(0.052, (a) => 0.012 * Math.sin(a * 8 + 0.7))], marks: [[hem(0.1), 9], [sleeveCut(1.71, [1, -1], null, 0.098), 9]], rim: 0.011 },
    trim: [girdle(f, b.belt, 0.022, { n: K.n(20), out: 0.011, reg: 9, bevel: 0.9 }), ...(K.lod ? [] : [[0.03, 0.62], [0.05, 0.7]].map(([x, y]) => strap(f, [[x * 0.6, 1.0, 0.17], [x, (1 + y) / 2, 0.19], [x * 1.1, y, 0.22]], 0.013, { n: 5, out: 0.01, reg: 9, wEnd: 0.022 })))] };
}
// Armure de cuir : cuirasse moulée, deux bretelles bouclées, jupe de dix lanières, sans manches.
export function leather(K) {
  const b = BODY[K.b], G = upper(b, 0.019, { tag: 3 }), relief = (x, y, z) => (z > 0 ? -0.006 * bump(y - 1.265, 0.016) * ss(0.02, 0.05, Math.abs(x)) - 0.006 * bump(x, 0.011) * ss(1.05, 1.1, y) - 0.0045 * bump(y - 1.16, 0.012) * ss(0.12, 0.09, Math.abs(x)) : -0.006 * bump(x, 0.014)), f = coreOf(G, relief), N = K.lod ? 8 : 12, R0 = [b.hip[0] + 0.022, b.hip[1] + 0.022];
  const strip = (i) => { const a0 = (i + 0.07) / N * Math.PI * 2, a1 = (i + 0.93) / N * Math.PI * 2, L = 0.79 + 0.02 * ((i % 2) - 0.5); return sheet((u, v) => { const a = a0 + (a1 - a0) * u, y = 1.0 + (L - 1.0) * v - 0.016 * v * Math.sin(Math.PI * u), k = v; return [Math.sin(a) * (R0[0] + 0.044 * k + 0.006 * (i % 2)), y, Math.cos(a) * (R0[1] + 0.036 * k + 0.006 * (i % 2)) - 0.004]; }, { nu: K.lod ? 1 : 2, nv: 2, th: 0.007, reg: 3, out: [Math.sin((a0 + a1) / 2), 0, Math.cos((a0 + a1) / 2)], ao: (u, v) => 0.6 + 0.22 * v }); };
  return { arms: false, soft: { G, tris: K.lod ? 220 : 640, relief, open: [neckHole(b.neck + 0.022, 1.3), armhole(0.072), hem(0.985)], rim: 0.011 },
    trim: [girdle(f, b.belt + 0.002, 0.044, { n: K.n(20), out: 0.009, reg: 9, ao: 0.6 }), ...Array.from({ length: N }, (_, i) => strip(i)), ...(K.lod ? [] : [1, -1].flatMap((s) => [strap(f, [[0.092 * s, 1.33, 0.13], [0.102 * s, 1.43, 0.09], [0.1 * s, 1.5, 0], [0.098 * s, 1.42, -0.1]], 0.03, { n: 6, out: 0.007, ao: 0.62 }), block(V.add(on(f, 1.345, 0.64 * s).p, on(f, 1.345, 0.64 * s).g, 0.01), on(f, 1.345, 0.64 * s).g, [0, 1, 0], [0.018, 0.012, 0.004])]))] };
}
// Armure de peaux : une seule épaule, bras droit nu, toison épaisse, bas déchiqueté, corde.
export function hide(K) {
  const b = BODY[K.b], o = { tag: 13 }, G = upper(b, 0.021, o); skirt(G, 1.0, 0.72, [b.hip[0] + 0.008, b.hip[1] + 0.008], [0.24, 0.192], o); sleeve(G, 1, [[0, 0.066], [0.42, 0.074]], 0.024, o);
  for (const [x, y, z, r] of [[0.15, 1.47, 0.03, 0.05], [0.11, 1.5, -0.05, 0.045], [0.17, 1.44, -0.06, 0.05], [0.09, 1.46, 0.07, 0.04]]) G.ball([x, y, z], [r, r * 0.8, r], { ...o, k: 0.02 }); // toison de l'épaule
  const tuft = (x, y, z) => { const a = Math.atan2(x, z); return 0.009 * (noise1(a * 3.5 + 40, 5) * noise1(y * 11 + a * 2, 6) * 2 - 0.45) - 0.006 * (((y * 11 + 0.4 * Math.sin(a * 5)) % 1 + 1) % 1 - 0.5); }, f = coreOf(G, tuft), jag = (a) => 0.09 * noise1(a * 3.1 + 11, 8) + 0.055 * Math.abs(((a * 9 / Math.PI) % 2 + 2) % 2 - 1);
  return { arms: true, soft: { G, ...(K.lod ? { h: 0.011 } : {}), tris: K.lod ? 220 : 1080, relief: tuft, open: [neckHole(b.neck + 0.014), (x, y) => Math.min(-(x - 0.045) * 0.62 + (y - 1.43) * 0.78, y - 1.1), armhole(0.074, [-1]), sleeveCut(0.4, [1], (a) => 0.04 * noise1(a * 3 + 9, 4), 0.1), hem(0.69, jag)], rim: K.lod ? 0.008 : 0.014, weight: (x, y) => (y < 0.84 ? (K.lod ? 1.5 : 2.5) : 1) },
    trim: [girdle(f, b.belt - 0.004, 0.026, { n: K.lod ? 10 : 20, out: 0.012, reg: 3, bevel: 0.9 }), ...(K.lod ? [] : [strap(f, [[-0.13, 1.18, 0.1], [0, 1.27, 0.15], [0.13, 1.38, 0.1]], 0.024, { n: 7, out: 0.008 }), strap(f, [[0.02, 1.0, 0.17], [0.03, 0.93, 0.18], [0.02, 0.86, 0.19]], 0.014, { n: 3, out: 0.012 })])] };
}
// Armure d'écailles : rangs d'écailles de fer cousues sur cuir, qui se chevauchent du bas vers le haut, épaules comprises.
export function scale(K) {
  const b = BODY[K.b], o = { tag: 3 }, G = upper(b, 0.012, o); skirt(G, 1.0, 0.78, [b.hip[0] + 0.002, b.hip[1] + 0.002], [0.222, 0.176], o); const f = coreOf(G), M = mesh(), rows = K.lod ? 6 : 10, y1 = 1.4, y0 = 0.795, st = (y1 - y0) / rows, hole = armhole(0.063), nk = neckHole(b.neck + 0.016, 1.3);
  for (let j = 0; j < rows; j++) { const y = y0 + st * (j + 1), n = Math.round((K.lod ? 11 : 19) * (1 + 0.22 * ss(1.0, 0.8, y))), W = Math.PI / n * 1.04; for (let i = 0; i < n; i++) { const a = (i + (j % 2) * 0.5) / n * Math.PI * 2, P = (da, dy, e) => on(f, y + dy, a + da * W, e).p, q = P(0, 0, 0); if (hole(...q) > 0 || nk(...q) > 0) continue; const g = on(f, y, a).g, H = st * 1.42, n0 = V.norm(V.add(g, [0, 0.32, 0])), v = [P(-1, 0, 0.002), P(1, 0, 0.002), P(0.96, -H * 0.66, 0.012), P(0, -H, 0.0155), P(-0.96, -H * 0.66, 0.012)].map((p, k) => M.v(p, V.add(n0, V.cross([0, 1, 0], g), [-1, 1, 1, 0, -1][k] * 0.28), 6, k < 2 ? 0.6 : 0.9)); M.tri(v[0], v[4], v[1]); M.tri(v[1], v[4], v[2]); M.tri(v[4], v[3], v[2]); } }
  const caps = [1, -1].flatMap((s) => Array.from({ length: K.lod ? 2 : 3 }, (_, j) => Array.from({ length: K.lod ? 4 : 6 }, (_, i) => { const N = K.lod ? 4 : 6, L = K.lod ? 2 : 3, S = mesh('UpperArm_' + (s > 0 ? 'L' : 'R')), C = [0.173 * s, 1.415, -0.002], R = [0.076, 0.083, 0.08], p = (u, v, e) => { const th = -1.35 + 2.7 * u, ph = 1.12 - 1.12 * v; return [C[0] + s * Math.cos(th) * Math.cos(ph) * (R[0] + e), C[1] + Math.sin(ph) * (R[1] + e), C[2] + Math.sin(th) * Math.cos(ph) * (R[2] + e)]; }, u = (i + (j % 2) * 0.5) / N, w = 0.52 / N, v0 = j / L, H = 1.42 / L, q = [p(u, v0, 0.002), p(u + 2 * w, v0, 0.002), p(u + 2 * w, v0 + H * 0.66, 0.01), p(u + w, v0 + H, 0.013), p(u, v0 + H * 0.66, 0.01)], nn = V.norm(V.sub(q[3], C)), k = q.map((z, e) => S.v(z, V.add(nn, V.sub(z, q[3]), 4), 6, e < 2 ? 0.62 : 0.9)); S.tri(k[0], k[4], k[1]); S.tri(k[1], k[4], k[2]); S.tri(k[4], k[3], k[2]); return S; })).flat());
  return { arms: false, soft: { G, tris: K.lod ? 170 : 380, open: [nk, armhole(0.058), hem(0.785)], rim: 0.007 }, trim: [M, ...caps, ...[1, -1].map((s) => plate({ c: [0.17 * s, 1.413, -0.002], r: [0.075, 0.083, 0.079], frame: [[0, 0, -s], [0, 1, 0], [s, 0, 0]], u: [-Math.PI, Math.PI], v: [1.5, 0.68], nu: K.lod ? 6 : 12, nv: K.lod ? 1 : 3, th: 0.006, reg: 3, bone: 'UpperArm_' + (s > 0 ? 'L' : 'R') })), girdle(f, b.belt, 0.036, { n: K.n(20), out: 0.021 }), K.lod ? null : buckle(f, b.belt, 0, 0.02, 0.023, 0.024)] };
}
// Brigandine : drap ajusté, lames cachées que trahissent des rangs de rivets, devant fermé de trois sangles, deux pans courts.
export function brigandine(K) {
  const b = BODY[K.b], o = { tag: 5 }, G = upper(b, 0.021, o); skirt(G, 1.0, 0.84, [b.hip[0] + 0.01, b.hip[1] + 0.012], [0.218, 0.176], o); const f0 = (x, y) => (((y * 15.4) % 1) + 1) % 1, relief = (x, y) => 0.0055 * (f0(x, y) - 0.5) * ss(0.88, 0.92, y), f = coreOf(G, relief), hole = armhole(0.08), nk = neckHole(b.neck + 0.028, 1.3), S = [];
  const open = (y) => (y < 0.985 ? (0.985 - y) * 0.2 : 0), rows = K.lod ? [] : [0.865, 0.93, 1.06, 1.125, 1.19, 1.255, 1.32]; for (const y of rows) for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * Math.PI * 2, q = on(f, y, a, 0.0005); if (hole(...q.p) > 0 || nk(...q.p) > 0 || Math.abs(q.p[0]) < open(y) + 0.012) continue; S.push(pip(q, 0.0085, 6)); }
  return { arms: false, soft: { G, tris: K.lod ? 330 : 780, relief, open: [neckHole(b.neck + 0.02, 1.3), armhole(0.07), hem(0.845), (x, y) => Math.min(open(y) - Math.abs(x), 0.985 - y)], rim: 0.011 },
    trim: [...S, girdle(f, b.belt, 0.036, { n: K.n(20), out: 0.009 }), ...(K.lod ? [] : [1.1, 1.2, 1.3].flatMap((y) => [strap(f, [[-0.045, y, 0.14], [0, y, 0.15], [0.045, y, 0.14]], 0.016, { n: 3, out: 0.008 }), buckle(f, y, 0.02, 0.01, 0.012, 0.011)]))] };
}
