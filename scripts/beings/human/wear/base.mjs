// scripts/beings/human/wear/base.mjs — Patron commun : la chair du corps grossie de quelques millimètres (une pièce épouse le corps
// qu'elle habille), manches le long du bras, jupes, encolures, emmanchures, plis. Repère du corps (flesh.mjs) : la femme aussi.
import { makeBody } from '../../sdf.mjs';
import { man, woman, ADULT as J } from '../flesh.mjs';
export { J };
export const SIDES = [['L', 1], ['R', -1]];
export const BODY = { m: { B: man(), belt: 1.009, hip: [0.166, 0.128], thigh: 0.184, neck: 0.075 }, f: { B: woman(), belt: 1.022, hip: [0.158, 0.122], thigh: 0.186, neck: 0.066 } };
export const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const bump = (x, w) => Math.exp(-(x * x) / (w * w));
export const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
export const noise1 = (x, seed = 0) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i + seed * 31) * (1 - u) + hash(i + 1 + seed * 31) * u; };

// Volumes du corps retenus par ok(q), grossis de g m (nombre ou fonction du volume).
export function dress(B, g, ok, o = {}, G = makeBody({ k: 0.03, bone: 'Chest', part: 'Torso', tag: 5 })) {
  for (const q of B.P) { if (q.cut || q.clip || !ok(q)) continue; const e = typeof g === 'function' ? g(q) : g, z = { k: Math.max(q.k, 0.02), bone: q.bone, part: q.part, ...o, s: q.s }; let r; if (q.type === 'cone') r = G.cone(q.a, q.b, q.ra + e, q.rb + e, z); else r = G.ball(q.c, q.r.map((v) => v + e), z); r.M = q.M; }
  return G;
}
export const isTorso = (q) => q.part === 'Torso' && q.tag === 1, isHip = (q) => q.part === 'Torso' && q.tag === 2, isArm = (q) => q.part[0] === 'A' && q.tag === 1, isHead = (q) => q.part === 'Head', isThigh = (q) => q.part[0] === 'L' && /Upper/.test(q.bone);

// Bras : t = 0 épaule, 1 coude, 2 poignet. Point et direction.
export function arm(s, t) { const S = s > 0 ? 'L' : 'R', A = [0.183 * s, 1.41, -0.002], E = J['LowerArm_' + S], W = J['Hand_' + S], [a, b, u] = t <= 1 ? [A, E, t] : [E, W, t - 1], d = b.map((v, i) => v - a[i]), l = Math.hypot(...d); return { p: a.map((v, i) => v + d[i] * u), d: d.map((v) => v / l) }; }
// Manche : rayons [[t, r], …] jusqu'à t ; prolongée au-delà de la coupe, que sleeveCut ferme net.
export function sleeve(G, s, R, g = 0.014, o = {}) {
  const S = s > 0 ? 'L' : 'R', a = { part: 'Arm' + S, bone: 'UpperArm_' + S, tag: o.tag }, P = R.map(([t, r]) => ({ ...arm(s, t), t, r })), L = P[P.length - 1]; P.push({ p: L.p.map((v, i) => v + L.d[i] * 0.05), t: L.t + 0.2, r: L.r + (o.flare || 0) });
  G.ball([0.177 * s, 1.412, -0.001], [0.05 + g, 0.066 + g, 0.055 + g], { ...a, k: 0.034 }); for (let i = 0; i + 1 < P.length; i++) G.cone(P[i].p, P[i + 1].p, P[i].r, P[i + 1].r, { ...a, bone: P[i].t < 1 ? 'UpperArm_' + S : 'LowerArm_' + S, k: i ? 0.008 : 0.024 }); return G;
}
export const sleeveCut = (t, sides = [1, -1], jag = null, R = 0.082) => (x, y, z) => { let m = -1; for (const s of sides) { const { p, d } = arm(s, t), v = [x - p[0], y - p[1], z - p[2]], a = v[0] * d[0] + v[1] * d[1] + v[2] * d[2], r = Math.hypot(...v.map((q, i) => q - d[i] * a)); m = Math.max(m, Math.min(a + (jag ? jag(Math.atan2(v[0], v[2]), s) : 0), R - r, 0.16 - a, x * s - (t < 0.6 ? 0.11 : 0.17))); } return m; }; // continue : sans saut, la coupe reste nette
export const armhole = (r = 0.068, sides = [1, -1]) => (x, y, z) => { let m = -1; for (const s of sides) { if (x * s < 0.08 || y < 1.1) continue; const a = [0.19 * s, 1.44, -0.002], b = [0.225 * s, 1.2, -0.002], d = b.map((v, i) => v - a[i]), v = [x - a[0], y - a[1], z - a[2]], u = Math.max(-0.4, Math.min(1, (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2))); m = Math.max(m, r - Math.hypot(...v.map((q, i) => (q - d[i] * u) * (i === 2 ? 0.92 : 1)))); } return m; };
export const neckHole = (r, low = 1.36) => (x, y, z) => Math.min(r - Math.hypot(x, z + 0.012), y - low);
export const vee = (y0, k = 0.3) => (x, y, z) => Math.min((y - y0) * k - Math.abs(x), y - y0, z);
export const hem = (y0, f = null) => (x, y, z) => (y > 1.12 ? -1 : y0 - y + (f ? f(Math.atan2(x, z), x, z) : 0));
export const frontOpen = (w, y0 = 0, y1 = 9) => (x, y, z) => Math.min(w - Math.abs(x), y - y0, y1 - y, z);

// Jupe : cône aplati de la taille à l'ourlet (demi-largeur, demi-profondeur).
export function skirt(G, y0, y1, [x0, z0], [x1, z1], o = {}) { const e = 0.09, k = (y0 - y1 + e) / (y0 - y1), X1 = x0 + (x1 - x0) * k, Z1 = z0 + (z1 - z0) * k, s = [(x0 + X1) / 2 / 0.15, 1, (z0 + Z1) / 2 / 0.15], ra = 0.15 * x0 / ((x0 + X1) / 2), rb = 0.15 * X1 / ((x0 + X1) / 2); G.cone([0, y0, -0.004], [0, y1 - e, o.dz ?? -0.008], ra, rb, { bone: 'Hips', part: 'Torso', k: 0.04, ...o, s }); return G; }
export const folds = (n, amp, y0, y1, ph = 0) => (x, y, z) => { if (y > y0 || Math.abs(x) > 0.36) return 0; const a = Math.atan2(x, z), w = ss(y0, y1, y); return amp * w * (Math.sin(n * a + ph + 1.7 * Math.sin(a * 2 + ph)) * 0.7 + 0.3 * Math.sin((n * 2 + 1) * a + ph * 2)); };
export const sum = (...F) => (x, y, z) => { let s = 0; for (const f of F) s += f(x, y, z); return s; };
