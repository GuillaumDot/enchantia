// scripts/beings/human/wear/beard.mjs — Barbes et moustaches en poils (groom.mjs), sur la peau déjà assombrie par la barbe rasée peinte (sculpt/peau.mjs).
// Bouche de l'homme à 1,6036 (coins à 2,9 cm), base du nez 1,627, menton 1,556. De loin (lod 1) : un volume plein, comme les cheveux.
import { ss, noise1 } from './base.mjs';
import { makeBody } from '../../sdf.mjs';
import { crane } from '../sculpt/crane.mjs';
import { grow, roots, weave, rnd } from './groom.mjs';
import { shell, fur, H } from './hair.mjs';
import { V } from './trim.mjs';

const C = [0, 1.6, 0.02], F = (x, y, z) => crane(x, y, z), sg = (x) => (x >= 0 ? 1 : -1);
// bords (f > 0 : retiré)
const cheek = (y0, up, x0 = 0.03) => (x, y) => y - y0 - up * ss(x0, x0 + 0.034, Math.abs(x)) - 0.0016 * Math.sin(x * 190), lips = (w, h) => (x, y, z) => Math.min(1 - Math.hypot(x / w, (y - 1.6025) / h), z), back = (z0) => (x, y, z) => z0 - z - 0.35 * Math.max(0, y - 1.6), throat = (y0, up = 0.95) => (x, y, z) => y0 - y + up * Math.max(0, 0.056 - z);
const all = (open) => (x, y, z) => Math.max(...open.map((f) => f(x, y, z)));
// la joue finit en dégradé : de moins en moins de racines vers le haut
const sown = (open, n, seed, soft = 0.012) => { const e = all(open), c = open[0]; return roots(F, C, n, (x, y, z) => e(x, y, z) < -0.0006 && -c(x, y, z) / soft > rnd(Math.round(x * 9e4) + Math.round(y * 7e4) * 3) - 0.15, seed); };
const LIP = lips(0.0275, 0.0098), hang = (p, t, q) => V.add([q[0] * 2.2 * (1 - t), -1, 0.15], [0, 0, 0.5 * ss(0.05, 0.09, q[2]) * (1 - t)]);
function tash(n, L, seed, o = {}) { // moustache : du sillon vers les coins, au-dessus de la lèvre
  const ok = (x, y, z) => z > 0.05 && y < 1.6262 - 0.55 * Math.max(0, Math.abs(x) - 0.01) && y > 1.6128 - 0.3 * Math.max(0, Math.abs(x) - 0.016) && Math.abs(x) < 0.033 && Math.abs(x) > 0.0006;
  return grow(F, { roots: roots(F, [0, 1.62, 0.05], n, ok, seed), flow: (p, t, q) => [sg(q[0]) * (0.45 + 16 * Math.min(0.03, Math.abs(q[0]))), -0.62 + 0.3 * t - (o.drop || 0) * t, -0.1], len: (q, r) => L * (0.75 + 0.5 * r(1)) * (0.55 + 15 * Math.min(0.03, Math.abs(q[0]))), clear: (t, q, r) => 0.0012 + (0.0028 + 0.0016 * r(2)) * Math.min(1, t * 2.5), w: () => 0.0044, seg: 4, hug: 0.4, stiff: 0.5, fine: 1, end: (p) => p[1] < 1.6095 && Math.abs(p[0]) < 0.024, taper: (t) => 1 - 0.45 * t }, seed);
}
// poils d'un centimètre, clairsemés : la barbe courte, et le haut des joues d'une barbe longue
const stubble = (open, n, seed) => grow(F, { roots: sown(open, n, seed, 0.02), flow: hang, len: (q, r) => (0.0085 + 0.005 * ss(1.61, 1.565, q[1]) * ss(0.02, 0.06, q[2])) * (0.75 + 0.5 * r(1)), clear: (t, q, r) => 0.0006 + (0.0028 + 0.0026 * r(2)) * t, w: (q, r) => 0.0058 + 0.0016 * r(3), seg: 2, hug: 0.25, fine: 2, root: 0.72 }, seed);
function beard(K, { thick, open, X = null, far = 150, edge = 0.014, hair, more = [] }) {
  if (K.lod) return { soft: { G: shell(thick, open, X, { edge }), h: 0.006, tris: far, open, rim: 0, ao: 0.02, crumb: 30, e: 0.006, split: false }, trim: [] };
  return { soft: more, trim: [weave(hair())] };
}
export function beardFull(K) { // longue
  const X = makeBody({ ...H, k: 0.02 }); X.chain([[0, 1.578, 0.072], [0, 1.545, 0.082], [0, 1.5, 0.086]], [0.03, 0.03, 0.01], { k: 0.022, s: [1.25, 1, 0.8] }); for (const s of [1, -1]) X.cone([0.04 * s, 1.575, 0.05], [0.022 * s, 1.52, 0.074], 0.02, 0.008, { k: 0.02 });
  const open = [cheek(1.624, 0.036), lips(0.029, 0.0125), back(-0.004), throat(1.535)], top = cheek(1.611, 0.03), thin = (q) => 0.45 + 0.55 * ss(0.001, 0.016, -top(...q)); // vers le haut des joues, mèches plus courtes et plus fines
  return beard(K, { thick: (x, y) => 0.006 + 0.004 * ss(1.6, 1.56, y), open: [cheek(1.624, 0.036), lips(0.029, 0.0125), back(-0.004), throat(1.49)], X, far: 200, hair: () => [
    stubble([open[0], ...open.slice(1), (x, y, z) => 1.585 - y], 190, 17), grow(F, { roots: sown([top, ...open.slice(1)], 360, 7, 0.014), flow: (p, t, q) => V.add(hang(p, t, q), [-p[0] * 9 * t, 0, 0]), len: (q, r) => (0.018 + 0.05 * ss(1.61, 1.56, q[1]) * ss(0.0, 0.05, q[2])) * (0.75 + 0.5 * r(1)) * thin(q), clear: (t, q, r) => 0.0012 + thin(q) * (0.005 + 0.007 * ss(1.61, 1.565, q[1]) + 0.004 * r(2)) * Math.min(1, t * 2), w: (q, r) => (0.0062 + 0.002 * r(3)) * thin(q), seg: 4, stiff: 0.55, grav: 0.35, curl: [0.0018, 0.045], tent: 0, root: 0.68 }, 7), tash(44, 0.028, 8, { drop: 0.35 })] });
}
export function beardShort(K) { // taillée, un centimètre
  const open = [cheek(1.621, 0.032, 0.034), lips(0.029, 0.0125), back(0.004), throat(1.546)];
  return beard(K, { thick: (x, y) => 0.0034 + 0.0016 * ss(1.6, 1.56, y), open, more: fur(open, (x, y, z) => 0.0036 + 0.0022 * ss(1.61, 1.565, y) * ss(0.02, 0.06, z), 300, { soft: 0.02 }), hair: () => [stubble(open, 400, 9), tash(40, 0.018, 10)] });
}
export function goatee(K) { // bouc
  const X = makeBody(H); X.chain([[0, 1.572, 0.083], [0, 1.54, 0.09], [0, 1.506, 0.09]], [0.017, 0.016, 0.004], { k: 0.014 });
  const open = [(x, y) => y - 1.5895 + 0.35 * Math.max(0, Math.abs(x) - 0.006), (x) => Math.abs(x) - 0.024 - 0.0012 * Math.sin(x * 400), back(0.05), throat(1.545)];
  return beard(K, { thick: () => 0.0045, open: [(x, y) => y - 1.5865, (x) => Math.abs(x) - 0.026, back(0.05), throat(1.5)], X, far: 90, hair: () => [grow(F, { roots: sown(open, 84, 11, 0.006), flow: (p, t, q) => V.add(hang(p, t, q), [-p[0] * 26 * t, 0, 0.2]), len: (q, r) => (0.022 + 0.034 * ss(0.02, 0.004, Math.abs(q[0]))) * (0.75 + 0.5 * r(1)), clear: (t, q, r) => 0.001 + (0.005 + 0.004 * r(2)) * Math.min(1, t * 2), w: (q, r) => 0.0058 + 0.0014 * r(3), seg: 5, stiff: 0.6, grav: 0.3, curl: [0.0012, 0.05] }, 11), tash(40, 0.02, 12)] });
}
export function mustache(K) {
  const open = [(x, y) => y - 1.6262 + 0.62 * Math.max(0, Math.abs(x) - 0.01), (x, y) => 1.6125 - 0.34 * Math.max(0, Math.abs(x) - 0.018) - y, (x) => Math.abs(x) - 0.034, back(0.05)];
  return beard(K, { thick: (x) => 0.0044 - 0.0032 * ss(0.01, 0.033, Math.abs(x)), open, far: 70, edge: 0.006, hair: () => [tash(70, 0.034, 13)] });
}
