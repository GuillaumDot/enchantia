// scripts/beings/human/wear/hair.mjs — Coupes de cheveux, posées sur la vraie tête (sculpt/crane.mjs) : une calotte mince dont le bord s'efface cheveu par
// cheveu (uv : distance au bord), et par-dessus des cartes de mèches qui poussent et se peignent (groom.mjs). De loin (lod 1) : un volume plein, sans carte.
// Chaque coupe : zone des cheveux (open), épaisseur du volume de loin, volumes libres (queue, chignon), rangs de mèches. Barbes : beard.mjs.
import { ss, noise1, BODY } from './base.mjs';
import { makeBody } from '../../sdf.mjs';
import { crane } from '../sculpt/crane.mjs';
import { grow, roots, rnd, plait, weave, gradOf } from './groom.mjs';
import { V } from './trim.mjs';

export const H = { bone: 'Head', part: 'Head', tag: 4, k: 0.02 }; const C = [0, 1.695, -0.012];
const sg = (x) => (x >= 0 ? 1 : -1), top = (p) => ss(1.732, 1.775, p[1]), skull = (x, y, z) => crane(x, y, z);

// bords (f > 0 : retiré) : front et tempes, pattes, tour de l'oreille, nuque
// y0 + 12 mm : un front haut comme un tiers du visage ; rec : golfes des tempes (peau.mjs, « line », suit le même bord)
const front = (y0, side = 0.03, part = 0, rec = 0) => (x, y, z) => Math.min(y0 + 0.008 + rec * Math.exp(-(((Math.abs(x) - 0.041) / 0.013) ** 2)) - 0.3 * Math.max(0, Math.abs(x + part) - 0.02) + 0.003 * Math.sin(x * 130 + 0.7) + 0.0016 * noise1(x * 90 + 4, 3) - y, z - side - 0.24 * Math.max(0, 1.7 - y));
const ear = (r = 0.03) => (x, y, z) => r - Math.hypot((Math.abs(x) - 0.088) * 0.45, y - 1.668, (z + 0.008) * 1.2);
const nape = (y0) => (x, y) => y0 - 0.01 + 0.34 * Math.max(0, Math.abs(x) - 0.026) + 0.003 * Math.sin(x * 145) - y, burn = (y0) => (x, y, z) => Math.min(y0 - 0.012 * ss(0.028, -0.004, z) - y, z + 0.022);
const near = (open) => (x, y, z) => Math.max(...open.map((f) => f(x, y, z)));

// calotte : peau + épaisseur, nulle au bord ; volumes libres en plus (queue, chignon, longueur)
export function shell(thick, open, extra = null, o = {}) {
  const P = [...(extra ? extra.P : [])], box = makeBody(H); box.ball([0, 1.69, -0.01], [0.115, 0.125, 0.135]); const rim = near(open), edge = o.edge ?? 0.03;
  const dist = (x, y, z) => { const e = ss(0, edge, -rim(x, y, z)), s = crane(x, y, z) - (0.0012 + thick(x, y, z) * e); if (!extra) return s; const q = extra.dist(x, y, z), k = o.k ?? 0.024, h = Math.max(k - Math.abs(s - q), 0) / k; return Math.min(s, q) - h * h * k * 0.25; };
  return { P: [...box.P, ...P], bounds: (p) => { const b = makeBody(H); b.P.push(...box.P, ...P); return b.bounds(p); }, dist, dense: true };
}
// K.lod : volume plein ; sinon calotte mince (0,42 de l'épaisseur) et mèches. inner : volumes gardés de près (cœur d'un chignon)
export function cut(K, { thick, open, extra = null, inner = null, cap = 0.42, tris = 420, far = 170, edge, hair, line, weight, k, rim, tail = 0, more = [] }) { // tail : queue ou tresse, que le bord de la nuque ne coupe pas de loin
  const fade = near(rim || open); if (K.lod) return { soft: { G: shell(thick, open, extra, { edge, k }), h: 0.006, tris: far, open: tail ? open.map((f) => (x, y, z) => Math.min(f(x, y, z), extra.dist(x, y, z) - 0.004)) : open, rim: 0, weight, ao: 0.02, crumb: 30, e: 0.006, split: false }, trim: [] };
  return { soft: [{ G: shell((x, y, z) => Math.min(cap > 0.5 ? 1 : 0.0055, thick(x, y, z) * cap), open, inner, { edge, k: 0.006 }), h: 0.004, tris, open, rim: 0, weight, line, ao: 0.02, crumb: 30, e: 0.006, split: false, uvOf: (x, y, z) => [Math.max(0.001, Math.min(1, -fade(x, y, z) / 0.02)), 0] }, ...more], trim: [weave(hair())] };
}
// duvet : deux couches minces l'une sur l'autre, percées poil par poil par le shader (cheveux ras, barbe courte) ; h : hauteur
export const fur = (open, h, tris, o = {}) => [2, 4].map((l) => { const e = near(open); return { G: shell((x, y, z) => h(x, y, z) * l / 4, open, null, { edge: o.edge ?? 0.008 }), h: o.cell ?? 0.005, tris, open, rim: 0, ao: 0.02, crumb: 12, e: 0.006, split: false, uvOf: (x, y, z) => [2 * l + 0.03 + 0.87 * Math.max(0, Math.min(1, -e(x, y, z) / (o.soft ?? 0.014))), 0.01] }; });
const sown = (open, n, seed, more = null, m = 0.004) => { const e = near(open); return roots(skull, C, n, (x, y, z) => e(x, y, z) < -m && (!more || more(x, y, z)), seed); };
// épaules et cou sous les cheveux longs, et un écran devant le visage : les mèches en font le tour
const B = BODY.m.B, veil = (x, y, z) => Math.hypot(x / 0.074, (y - 1.65) / 0.1, (z - 0.085) / 0.05) * 0.05 - 0.05, body = (x, y, z) => { const c = crane(x, y, z); return y > 1.6 ? c : Math.min(c, B.dist(x, y, z) - 0.013 * ss(1.57, 1.5, y)); }, round = (x, y, z) => Math.min(body(x, y, z), veil(x, y, z));
// à partir d'une raie en x = a : vers le côté et l'arrière sur le dessus, puis vers le bas
const parted = (a, back = 0.5, down = 1) => (p, t, q) => { const s = sg(q[0] - a), u = top(p); return V.add([s * (0.35 + 0.75 * u) * (0.12 + 0.88 * ss(-0.075, -0.01, q[2])), -0.12 * u, -back * (0.35 + 0.65 * u)], [0, -1, 0], down * (1 - u)); };
const away = (w, down = 0.5) => (p) => V.add(V.norm(V.sub(p, w)), [0, -1, 0], down * (1 - top(p))), toward = (T) => (p) => V.norm(V.sub(T, p));
// jamais une mèche devant les yeux ; pattes : cheveux plus courts et plus fins devant l'oreille
const FACE = (p) => p[2] > 0.045 && Math.abs(p[0]) < 0.06 && p[1] < 1.712, lobe = (p) => Math.abs(p[0]) > 0.078 && Math.hypot(p[1] - 1.66, p[2] + 0.008) < 0.032, patte = (q) => ss(-0.022, 0.006, q[2]) * ss(1.738, 1.712, q[1]);
const flick = (r, k) => [k * (r(11) - 0.5), k * (r(12) - 0.5), k * (r(13) - 0.5)];
// naissance du front : petites mèches couchées au ras du bord
const baby = (open, flow, n, seed, L = 0.016) => { const e = near(open); return grow(skull, { roots: roots(skull, C, n, (x, y, z) => { const v = e(x, y, z); return v < 0.001 && v > -0.007 && y > 1.742; }, seed), flow, len: (q, r) => L * (0.7 + 0.6 * r(1)), clear: (t) => 0.0006 + 0.0026 * t, w: () => 0.0036, seg: 2, hug: 0.6, fine: 1, root: 0.74 }, seed); };
// le long de la raie : x = a, du front au sommet
const ridge = (a, n, z0, z1) => Array.from({ length: n * 2 }, (_, i) => { const s = i & 1 ? 1 : -1, z = z0 + (z1 - z0) * ((i >> 1) + rnd(i + 9) * 0.6) / n; let y = 1.86; for (let k = 0; k < 60; k++) { const f = crane(a + s * 0.003, y, z); if (f < 5e-4) break; y -= Math.max(3e-4, f * 0.8); } return [a + s * 0.003, y, z]; });

export function short(K) { // courts, raie à gauche, côtés dégradés
  const open = [front(1.753, 0.03, 0.02, 0.006), ear(0.03), nape(1.628), burn(1.652)], flow = (p, t, q) => V.add(parted(0.034, 0.42)(p, t, q), [0, 0, 0.75 * ss(0.02, 0.07, q[2]) * (q[0] < 0.034 ? 1 - t : 0)]);
  return cut(K, { thick: (x, y, z) => 0.006 + 0.0095 * ss(1.735, 1.79, y) + 0.004 * ss(0, 0.06, z) * ss(1.74, 1.78, y), open, far: 170, hair: () => [
    grow(skull, { roots: sown(open, 120, 11, (x, y) => y < 1.752), flow, len: (q, r) => (0.016 + 0.018 * ss(1.66, 1.75, q[1])) * (0.85 + 0.3 * r(1)) * (1 - 0.4 * patte(q)), clear: (t, q, r) => 0.0012 + (0.002 + 0.0035 * ss(1.66, 1.75, q[1]) + 0.001 * r(2)) * Math.min(1, t * 2), w: (q) => 0.0072 - 0.003 * patte(q), seg: 3, hug: 0.5, root: 0.68 }, 11),
    grow(skull, { roots: sown(open, 104, 12, (x, y) => y >= 1.742), flow, len: (q, r) => 0.056 * (0.8 + 0.4 * r(1)), clear: (t, q, r) => 0.002 + (0.0085 + 0.005 * ss(0, 0.07, q[2]) + 0.004 * r(2)) * Math.sin(Math.min(1, t * 1.7) * 1.57) * (1 - 0.3 * t), w: (q, r) => 0.0085 + 0.002 * r(3), seg: 5, stiff: 0.62, grav: 0.1, hug: 0.4 }, 12)] });
}
export function crop(K) { // ras : deux centimètres sur le dessus, cinq millimètres aux côtés
  const open = [front(1.752, 0.028, 0, 0.007), ear(0.03), nape(1.634), burn(1.655)], flow = (p) => V.add(away([0, 1.775, -0.065], 0.7)(p), [0, 0, 0.35 * top(p)]);
  return cut(K, { thick: (x, y) => 0.003 + 0.0045 * ss(1.72, 1.79, y), open, far: 140, tris: 380, more: fur(open, (x, y) => 0.0032 + 0.0035 * ss(1.72, 1.78, y), 300), hair: () => [grow(skull, { roots: sown(open, 330, 21, null, 0.002), flow, end: (p) => near(open)(...p) > -0.0005, len: (q, r) => (0.0085 + 0.011 * ss(1.72, 1.775, q[1])) * (0.8 + 0.4 * r(1)), clear: (t, q, r) => 0.0008 + (0.0026 + 0.005 * ss(1.72, 1.775, q[1]) * (0.7 + 0.5 * r(2))) * t, w: (q, r) => 0.0056 + 0.0016 * r(3), seg: 2, hug: 0.3, fine: 1, root: 0.74 }, 21)] });
}
export function wild(K) { // hirsutes : rien n'est peigné
  const open = [front(1.752, 0.036, -0.015, 0.005), ear(0.026), nape(1.606), burn(1.674)], flow = (p, t, q, r) => V.add(V.add(away([0.012, 1.782, -0.05], 0.75)(p), flick(r || (() => 0.5), 0.5)), [0, 0, 0.25 * top(p)]);
  const own = (spec, seed) => grow(round, { veto: (p) => FACE(p) || (p[2] > 0.052 && p[1] < 1.742), ...spec, flow: (p, t, q) => V.add(flow(p, t, q), [0.9 * (rnd(Math.round(q[0] * 1e5) + seed) - 0.5), 0.5 * (rnd(Math.round(q[1] * 1e5) + seed) - 0.5), 0.7 * (rnd(Math.round(q[2] * 1e5) + seed) - 0.5)]) }, seed);
  return cut(K, { thick: (x, y, z) => 0.011 + 0.01 * ss(1.72, 1.79, y) + 0.005 * ss(-0.02, -0.09, z), open, far: 180, hair: () => [
    own({ roots: sown(open, 96, 31, (x, y) => y < 1.75), len: (q, r) => 0.05 * (0.7 + 0.6 * r(1)) * (1 - 0.6 * patte(q)), clear: (t, q, r) => 0.002 + (0.007 + 0.006 * r(2)) * t * (1 - 0.6 * patte(q)), w: (q, r) => (0.0085 + 0.002 * r(3)) * (1 - 0.5 * patte(q)), seg: 4, stiff: 0.7, curl: [0.0022, 0.06] }, 31),
    own({ roots: sown(open, 120, 32, (x, y) => y >= 1.735), len: (q, r) => 0.075 * (0.7 + 0.6 * r(1)), clear: (t, q, r) => 0.003 + (0.013 + 0.009 * r(2)) * Math.min(1, t * 1.8), w: (q, r) => 0.0085 + 0.003 * r(3), seg: 6, stiff: 0.74, grav: 0.12, curl: [0.003, 0.055] }, 32)] });
}
export function curly(K) { // bouclés
  const open = [front(1.754, 0.032, 0), ear(0.026), nape(1.615), burn(1.672)], flow = away([0, 1.775, -0.045], 0.6);
  return cut(K, { thick: (x, y, z) => 0.016 + 0.008 * ss(1.7, 1.79, y) + 0.006 * (noise1(x * 75 + 3 * Math.sin(y * 110), 5) + noise1(y * 80 + 3 * Math.sin(z * 100), 6) - 1), open, far: 230, cap: 0.62, tris: 620, hair: () => [grow(round, { roots: sown(open, 250, 41), flow, len: (q, r) => (0.036 + 0.02 * ss(1.68, 1.77, q[1])) * (0.8 + 0.4 * r(1)) * (1 - 0.6 * patte(q)), clear: (t, q, r) => 0.004 + (0.009 + 0.008 * r(2)) * Math.min(1, t * 2), w: (q, r) => (0.0066 + 0.0016 * r(3)) * (1 - 0.4 * patte(q)), veto: (p) => FACE(p) || lobe(p), seg: 7, stiff: 0.6, grav: 0.1, hug: 0.3, curl: [0.0042, 0.024], tent: 0 }, 41)] });
}
export function thin(K) { // dégarni : une couronne, le dessus nu
  const open = [(x, y, z) => y - 1.722 - 0.012 * ss(0.02, -0.08, z) + 0.006 * noise1(Math.atan2(x, z) * 9, 7), (x, y, z) => z - 0.018, ear(0.028), nape(1.622), burn(1.652)], flow = (p) => [sg(p[0]) * 0.1, -0.8, -0.55];
  return cut(K, { thick: () => 0.007, open, far: 120, tris: 260, edge: 0.016, hair: () => [grow(skull, { roots: sown(open, 120, 51), flow, len: (q, r) => 0.032 * (0.75 + 0.5 * r(1)), clear: (t, q, r) => 0.001 + (0.004 + 0.003 * r(2)) * Math.min(1, t * 2), w: () => 0.0068, seg: 3, hug: 0.5 }, 51)] });
}

const LONG = [front(1.757, 0.032, 0), (x, y, z) => Math.min(1.69 - y, z - 0.004 - 0.3 * Math.max(0, 1.62 - y)), (x, y, z) => 1.235 + 0.05 * Math.abs(Math.sin(Math.atan2(x, z) * 3.5 + 0.6)) + 0.025 * noise1(x * 28 + 12, 2) - y];
const SCALP = [front(1.757, 0.032, 0), ear(0.024), nape(1.63), burn(1.656)], fall = (yEnd) => (q, r) => (1.69 - yEnd) * (0.9 + 0.16 * r(1)) + Math.max(0, q[1] - 1.69) * 1.9;
// devant le front, les mèches partent vers la tempe ; plus bas que la mâchoire : devant l'épaule pour les mèches de devant, dans le dos pour les autres, jamais en travers
const drape = (p, q) => { const k = ss(1.66, 1.56, p[1]), s = sg(q[0]), f = q[2] > -0.012 && Math.abs(q[0]) > 0.01; const v = ss(0.012, 0.05, p[2]) * ss(1.785, 1.75, p[1]); return [k * 9 * (s * (f ? 0.088 : Math.min(0.075, Math.abs(q[0]) * 1.2)) - p[0]) + 1.3 * s * v, 0, k * 7 * ((f ? 0.075 : -0.13) - p[2]) - 1.7 * v]; };
const mane = (x1, y1) => { const X = makeBody({ ...H, k: 0.03 }); for (const s of [1, -1]) X.chain([[0.074 * s, 1.705, -0.02], [0.083 * s, 1.6, -0.018], [0.092 * s, (1.6 + y1) / 2, 0.002], [x1 * s, y1, 0.02]], [0.014, 0.0165, 0.02, 0.008], { k: 0.026, s: [0.9, 1, 1.5] }); X.chain([[0, 1.69, -0.068], [0, 1.55, -0.083], [0, (1.55 + y1) / 2, -0.1], [0, y1, -0.11]], [0.066, 0.064, 0.05, 0.03], { k: 0.036, s: [1.5, 1, 0.72] }); return X; };
export function long(K) { // longs, raie au milieu, jusqu'à la poitrine
  const flow = (p, t, q) => V.add(parted(0.004, 0.62)(p, t, q), drape(p, q)), hug = (p) => 0.75 * ss(1.63, 1.69, p[1]) + 0.1, lay = (n, seed, more, o) => grow(round, { roots: sown(SCALP, n, seed, more), flow, len: fall(1.29), clear: (t, q, r) => 0.0025 + (0.006 + 0.007 * r(2)) * Math.min(1, t * 3), w: (q, r) => 0.0105 + 0.003 * r(3), seg: 9, stiff: 0.5, grav: 0.6, hug, curl: [0.0022, 0.16], tent: 0, veto: FACE, ...o }, seed);
  return cut(K, K.lod ? { thick: (x, y) => 0.0085 + 0.007 * ss(1.73, 1.79, y), open: LONG, extra: mane(0.1, 1.3), far: 260, edge: 0.034, weight: (x, y) => (y > 1.6 ? 2.5 : 1) } : { thick: (x, y) => 0.0085 + 0.007 * ss(1.73, 1.79, y), open: SCALP, hair: () => [lay(96, 61, (x, y) => y < 1.75, {}), lay(0, 64, null, { roots: ridge(0.004, 26, 0.058, -0.095), w: () => 0.0125, tent: 0.2, clear: (t, q, r) => 0.0045 + (0.0105 + 0.004 * r(2)) * Math.min(1, t * 4) }), lay(30, 65, (x, y, z) => y > 1.735 && z < -0.06, { w: () => 0.0125 }), lay(70, 62, (x, y) => y >= 1.738, { w: () => 0.0125, clear: (t, q, r) => 0.005 + (0.009 + 0.005 * r(2)) * Math.min(1, t * 3) })] });
}
const bobbed = (p, q) => { const d = drape(p, q), v = ss(0.012, 0.05, p[2]) * ss(1.785, 1.75, p[1]); return [1.3 * sg(q[0]) * v, 0, Math.min(0, d[2]) * (v > 0 ? 1 : 0)]; };
export function bob(K) { // carré à la mâchoire, frange
  const fr = (q) => q[2] > 0.028 && Math.abs(q[0]) < 0.05 && q[1] > 1.752, flow = (p, t, q) => (fr(q) ? [q[0] * 4, -0.5 * (1 - top(p)), 1] : V.add(parted(0, 0.5)(p, t, q), bobbed(p, q))), far = [front(1.757, 0.032, 0), (x, y, z) => Math.min(1.69 - y, z - 0.004), (x, y) => 1.585 + 0.006 * Math.sin(x * 120) - y];
  return cut(K, K.lod ? { thick: (x, y) => 0.011 + 0.006 * ss(1.73, 1.79, y), open: far, extra: mane(0.082, 1.59), far: 210, edge: 0.03 } : { thick: (x, y) => 0.009 + 0.006 * ss(1.73, 1.79, y), open: SCALP, hair: () => [
    grow(round, { roots: sown(SCALP, 150, 71, (...q) => !fr(q)), flow, len: fall(1.588), clear: (t, q, r) => 0.003 + (0.009 + 0.007 * r(2)) * Math.min(1, t * 2.5), w: (q, r) => 0.0105 + 0.0025 * r(3), seg: 6, stiff: 0.5, grav: 0.7, hug: (p) => 0.7 * ss(1.63, 1.69, p[1]) + 0.1, taper: (t) => 1 - 0.12 * t, veto: FACE, tent: 0 }, 71),
    grow(round, { roots: ridge(0, 20, 0.03, -0.085), flow, len: fall(1.588), clear: (t, q, r) => 0.003 + (0.012 + 0.005 * r(2)) * Math.min(1, t * 3.5), w: () => 0.011, seg: 7, stiff: 0.5, grav: 0.7, hug: (p) => 0.7 * ss(1.63, 1.69, p[1]) + 0.1, taper: (t) => 1 - 0.12 * t, veto: FACE, tent: 0 }, 74),
    grow(skull, { roots: sown(SCALP, 46, 72, (...q) => fr(q)), flow: (p, t, q) => [q[0] * 5, -0.9, 0.5 * (1 - t)], len: (q, r) => (0.066 + (0.062 - Math.min(0.062, q[2])) * 1.1 + (q[1] - 1.75) * 0.6) * (0.92 + 0.14 * r(1)), clear: (t, q, r) => 0.002 + (0.006 + 0.003 * r(2)) * Math.min(1, t * 2.5), w: (q, r) => 0.0095 + 0.002 * r(3), seg: 6, hug: 0.5, grav: 0.3, tent: 0 }, 72)] });
}

// cheveux tirés vers un point T : rangs plaqués, puis ce qui en sort (queue, chignon, tresse)
const TIGHT = (y0, part, n = 1.63) => [front(y0, 0.03, part), ear(0.03), nape(n), burn(1.69)];
const drawn = (open, T, n, seed, h = 0.0045) => grow(skull, { roots: sown(open, n, seed), flow: (p, t, q) => V.add(toward(T)(p), [0, 0.35 * (1 - t) * (q[1] > 1.7 ? 1 : 0) + (T[1] < 1.7 ? 1.6 * ss(-0.045, -0.01, p[2]) * ss(1.735, 1.7, p[1]) : 0), 0]), len: (q) => Math.hypot(...V.sub(T, q)) * 1.3, end: (p) => Math.hypot(...V.sub(T, p)) < 0.014, clear: (t, q, r) => 0.0012 + (h + 0.0022 * r(2)) * Math.min(1, t * 3), w: (q, r) => 0.0095 + 0.002 * r(3), seg: 6, stiff: 0.55, hug: 0.7, taper: (t) => 1 - 0.35 * t, tent: 0 }, seed);
const wrap = (T, ax, R, n, seed, w = 0.006) => { const a = V.norm(V.cross(ax, [0.3, 1, 0.2])), b = V.cross(ax, a), L = []; for (let i = 0; i < n; i++) L.push(grow((x, y, z) => { const v = V.sub([x, y, z], T), h = V.dot(v, ax); return Math.hypot(...V.add(v, ax, -h)) - R; }, { roots: [V.add(V.add(T, a, R), ax, (i - (n - 1) / 2) * w * 1.3)], flow: (p) => V.cross(ax, V.sub(p, T)), len: () => R * 7.2, clear: () => 0.0012 + 0.0008 * i, w: () => w, seg: 9, hug: 1, solid: 1, taper: () => 1, stiff: 0.2 }, seed + i)); return L; };
const disc = (T, ax, R, n, seed) => { const a = V.norm(V.cross(ax, [0.3, 1, 0.2])), b = V.cross(ax, a); return Array.from({ length: n }, (_, i) => { const k = Math.sqrt((i + 0.5) / n) * R, q = i * 2.4 + rnd(seed + i); return V.add(V.add(T, a, k * Math.cos(q)), b, k * Math.sin(q)); }); };
export function pony(K) { // queue
  const T = [0, 1.75, -0.122], open = TIGHT(1.757, 0.01), X = makeBody(H), I = makeBody(H); X.chain([[0, 1.752, -0.118], [0, 1.735, -0.168], [0, 1.63, -0.18], [0.006, 1.52, -0.165], [0, 1.43, -0.148]], [0.017, 0.025, 0.027, 0.021, 0.006], { k: 0.014 }); I.chain([[0, 1.752, -0.116], [0, 1.742, -0.155], [0, 1.69, -0.172]], [0.011, 0.014, 0.004], { k: 0.01 });
  return cut(K, { thick: (x, y) => 0.006 + 0.004 * ss(1.73, 1.79, y), open, extra: X, inner: I, tail: 1, far: 210, hair: () => [drawn(open, T, 140, 81), wrap([0, 1.751, -0.134], V.norm([0, -0.12, -1]), 0.0135, 2, 82), baby(open, toward(T), 50, 83, 0.02),
    grow((x, y, z) => Math.min(body(x, y, z) - 0.006, 1), { free: 1, norm: (p, t, q) => V.norm([q[0] * 90, (q[1] - 1.75) * 70 * (1 - t), -0.45 - 0.5 * t]), roots: disc([0, 1.75, -0.136], V.norm([0, -0.1, -1]), 0.012, 34, 84), flow: (p, t, q) => V.add([(q[0]) * 14, (q[1] - 1.75) * 12, -1.1 * (1 - ss(0, 0.28, t))], [0, -1, 0], 1.5 * ss(0.04, 0.3, t)), len: (q, r) => 0.33 * (0.8 + 0.3 * r(1)), clear: () => 0, w: (q, r) => 0.0105 + 0.003 * r(3), seg: 9, stiff: 0.7, grav: 0.2, curl: [0.003, 0.15] }, 84)] });
}
export function bun(K) { // chignon
  const T = [0, 1.742, -0.116], open = TIGHT(1.757, -0.01), X = makeBody(H), c = [0, 1.745, -0.137]; X.ball(c, [0.042, 0.04, 0.034], { k: 0.007 }); const I = makeBody(H); I.ball(c, [0.037, 0.036, 0.029], { k: 0.007 });
  return cut(K, { thick: (x, y) => 0.0065 + 0.006 * ss(1.73, 1.79, y), open, extra: X, inner: I, far: 180, tris: 520, hair: () => [drawn(open, T, 140, 91), baby(open, toward(T), 50, 92, 0.02),
    grow((x, y, z) => Math.hypot((x - c[0]) / 0.042, (y - c[1]) / 0.04, (z - c[2]) / 0.034) * 0.038 - 0.038, { roots: disc([0, 1.745, -0.12], [0, 0, -1], 0.04, 34, 93), flow: (p, t) => V.add(V.cross([0, 0, -1], V.norm(V.sub(p, c))), V.add([0, 0, -0.55], V.sub(c, p), 9 * t)), len: (q, r) => 0.1 * (0.8 + 0.4 * r(1)), clear: (t, q, r) => 0.0006 + 0.0035 * r(2), w: () => 0.0085, seg: 7, hug: 1, stiff: 0.3, tent: 0.3 }, 93)] });
}
export function topknot(K) { // nœud au sommet, tour rasé
  const open = [front(1.772, 0.022, 0), ear(0.036), nape(1.69), (x, y, z) => 1.716 - 0.02 * ss(0.02, -0.08, z) - y], T = [0, 1.806, -0.036], c = [0, 1.85, -0.045], X = makeBody(H); X.cone([0, 1.79, -0.03], [0, 1.832, -0.042], 0.026, 0.015, { k: 0.02 }); X.ball(c, [0.026, 0.024, 0.028], { k: 0.006 }); const I = makeBody(H); I.cone([0, 1.79, -0.03], [0, 1.832, -0.042], 0.018, 0.011, { k: 0.02 }); I.ball(c, [0.021, 0.02, 0.023], { k: 0.006 });
  const ball = (x, y, z) => Math.hypot((x - c[0]) / 0.026, (y - c[1]) / 0.024, (z - c[2]) / 0.028) * 0.026 - 0.026, side = TIGHT(1.757, 0), sides = near(side), up = near(open);
  return cut(K, { thick: () => 0.0055, open, extra: X, inner: I, far: 150, edge: 0.02, tris: 360, more: fur(side, () => 0.0022, 240), hair: () => [drawn(open, T, 84, 101, 0.006), wrap([0, 1.828, -0.041], V.norm([0, 1, -0.2]), 0.012, 2, 102, 0.005),
    grow(ball, { roots: disc([0, 1.836, -0.043], [0, 1, 0], 0.02, 26, 103), flow: (p, t) => V.add(V.cross([0, 1, 0], V.norm(V.sub(p, c))), [0, 0.6, 0]), len: (q, r) => 0.07 * (0.8 + 0.4 * r(1)), clear: (t, q, r) => 0.0006 + 0.003 * r(2), w: () => 0.0066, seg: 6, hug: 1, stiff: 0.3 }, 103),
    grow(skull, { roots: roots(skull, C, 30, (x, y, z) => sides(x, y, z) < -0.002 && up(x, y, z) > -0.004 && y > 1.7, 104), flow: (p) => [0, 0.8, -0.5], len: (q, r) => 0.012 * (0.8 + 0.4 * r(1)), clear: (t) => 0.001 + 0.002 * t, w: () => 0.0052, seg: 2, hug: 0.5, fine: 1 }, 104)] });
}
export function braid(K) { // tresse ramenée sur l'épaule
  const T = [0.012, 1.672, -0.112], open = TIGHT(1.757, 0.01), X = makeBody(H), P = [[0.012, 1.672, -0.112], [0.045, 1.6, -0.108], [0.088, 1.53, -0.072], [0.112, 1.475, 0.0], [0.108, 1.41, 0.078], [0.1, 1.32, 0.118], [0.096, 1.24, 0.128]];
  const at = (t) => { const u = t * (P.length - 1), i = Math.min(P.length - 2, Math.floor(u)), f = u - i, q = [i - 1, i, i + 1, i + 2].map((k) => P[Math.max(0, Math.min(P.length - 1, k))]); return [0, 1, 2].map((c) => 0.5 * (2 * q[1][c] + (q[2][c] - q[0][c]) * f + (2 * q[0][c] - 5 * q[1][c] + 4 * q[2][c] - q[3][c]) * f * f + (3 * q[1][c] - q[0][c] - 3 * q[2][c] + q[3][c]) * f * f * f)); };
  // posée sur le cou et l'épaule, puis lissée : la tresse pend sans coude
  let W = Array.from({ length: 41 }, (_, i) => at(i / 40)); const push = (p) => { for (let e = 0; e < 3; e++) p = V.add(p, gradOf(body, p), Math.max(0, 0.016 - body(...p))); return p; };
  for (let e = 0; e < 24; e++) { W = W.map(push); W = W.map((p, i) => (i && i < 40 ? [0, 1, 2].map((c) => p[c] * 0.4 + (W[i - 1][c] + W[i + 1][c]) * 0.3) : p)); } const NW = W.map((p) => gradOf(body, p, 0.02)), lerp = (L, t) => { const u = Math.min(39.999, Math.max(0, t) * 40), i = u | 0; return [0, 1, 2].map((c) => L[i][c] + (L[i + 1][c] - L[i][c]) * (u - i)); }; let N1 = NW; for (let e = 0; e < 10; e++) N1 = N1.map((v, i) => V.norm(V.add(V.add(v, N1[Math.max(0, i - 1)]), N1[Math.min(40, i + 1)])));
  const path = (t) => ({ p: lerp(W, t), n: V.norm(lerp(N1, t)) }); if (K.lod) X.chain(Array.from({ length: 8 }, (_, i) => path(i / 7).p), [0.018, 0.018, 0.017, 0.016, 0.015, 0.014, 0.012, 0.006], { k: 0.012 });
  return cut(K, { thick: (x, y) => 0.006 + 0.004 * ss(1.73, 1.79, y), open, extra: K.lod ? X : null, tail: 1, far: 230, hair: () => [drawn(open, T, 140, 111), baby(open, toward(T), 50, 112, 0.02), plait(path, 0.52, { r: 0.0092, k: (t) => (0.75 + 0.35 * ss(0, 0.12, t)) * (1 - 0.35 * t) }),
    grow(() => 1, { free: 1, norm: (p, t, q) => V.norm(V.add(V.sub(q, path(0.985).p), path(0.985).n, 0.006)), roots: disc(path(0.985).p, [0, -1, 0], 0.007, 9, 113), flow: () => [0, -1, 0.05], len: (q, r) => 0.05 * (0.7 + 0.5 * r(1)), clear: () => 0, w: () => 0.006, seg: 3, curl: [0.002, 0.08] }, 113)] });
}
