// scripts/beings/human/apose.mjs — Mailler bras écartés, servir bras baissés. Bras ballants, les volumes du bras et du flanc se fondent
// jusqu'à 12 cm sous l'aisselle : bras levé, cette peau commune s'étirait en voile (chemise, tunique, mailles). On tourne donc les
// volumes du bras de DEG à l'épaule, on maille, on pèse, puis chaque sommet revient à la pose de repos par l'inverse exact du mélange
// de ses os : le squelette, les clips et la silhouette bras baissés ne changent pas. Corps (body.mjs) et habits (cut.mjs) passent par
// la même pose, donc une manche garde les poids du bras qu'elle couvre. Une coupe ou un pli, écrits bras baissés, se lisent par rest().
import { makeWeights } from './skin.mjs';
import { primDist, makeBody } from '../sdf.mjs';
export const DEG = 35;
const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1], I4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const inv4 = (m) => { // inverse d'une matrice affine 4×4 (colonnes)
  const [a, b, c, , d, e, f, , g, h, i, , x, y, z] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, D = a * A + b * B + c * C, r = [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map((v) => v / D);
  return [r[0], r[1], r[2], 0, r[3], r[4], r[5], 0, r[6], r[7], r[8], 0, -(r[0] * x + r[3] * y + r[6] * z), -(r[1] * x + r[4] * y + r[7] * z), -(r[2] * x + r[5] * y + r[8] * z), 1];
};
export const mul4 = (a, b) => { const r = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let l = 0; l < 4; l++) for (let k = 0; k < 4; k++) r[c * 4 + l] += a[k * 4 + l] * b[c * 4 + k]; return r; };
export const at4 = (m, p) => [0, 1, 2].map((k) => m[k] * p[0] + m[4 + k] * p[1] + m[8 + k] * p[2] + m[12 + k]);
// [pose de maillage ← repos, son inverse] d'un sommet, par les poids de ses os ; R : { os: matrice }, un os absent ne bouge pas
export const blend = (R, list) => { const A = new Array(16).fill(0); let s = 0; for (const [, w] of list) s += w; for (const [b, w] of list) { const m = R[b] || I4; for (let k = 0; k < 16; k++) A[k] += m[k] * w / s; } return [A, inv4(A)]; };
export const normalBack = (A, n) => { const q = [0, 1, 2].map((c) => A[c * 4] * n[0] + A[c * 4 + 1] * n[1] + A[c * 4 + 2] * n[2]), l = Math.hypot(...q) || 1; return q.map((v) => v / l); };

function turned(q, m) { // copie d'un volume, tourné autour de l'épaule (repère colonnes : q.M est en lignes)
  const d = (v) => [0, 1, 2].map((k) => m[k] * v[0] + m[4 + k] * v[1] + m[8 + k] * v[2]), o = { ...q }, M = q.M || I3, col = [0, 1, 2].map((k) => d([M[k], M[3 + k], M[6 + k]])); o.M = [0, 1, 2].flatMap((r) => col.map((c) => c[r])); o.c = at4(m, q.c);
  const ends = q.type === 'cone' ? [(o.a = at4(m, q.a)), (o.b = at4(m, q.b))] : [o.c], R = q.type === 'cone' ? Math.max(q.ra, q.rb) * Math.max(...q.s) : Math.max(...q.r);
  o.min = [0, 1, 2].map((i) => Math.min(...ends.map((e) => e[i])) - R); o.max = [0, 1, 2].map((i) => Math.max(...ends.map((e) => e[i])) + R);
  if (q.clip) o.clip = q.clip.map(([x, y, z, e]) => { const n = d([x, y, z]); return [...n, e + n[0] * m[12] + n[1] * m[13] + n[2] * m[14]]; }); return o;
}
// B : chair du corps, J : articulations bras baissés, m : échelle. Rend { B, J, W, R, flesh(G), rest(x, y, z) }
export function aPose(B, J, m = 1, deg = DEG) {
  const R = {}, Jt = { ...J }; for (const [S, s] of [['L', 1], ['R', -1]]) { const p = J['UpperArm_' + S], c = Math.cos(deg * Math.PI / 180), n = Math.sin(deg * Math.PI / 180) * s, r = [c, n, 0, 0, -n, c, 0, 0, 0, 0, 1, 0, p[0] - c * p[0] + n * p[1], p[1] - n * p[0] - c * p[1], 0, 1]; for (const b of ['UpperArm_', 'LowerArm_', 'Hand_']) { R[b + S] = r; Jt[b + S] = at4(r, J[b + S]); } }
  const flesh = (G) => { const made = makeBody(G.def); made.P.push(...G.P.map((q) => (R[q.bone] ? turned(q, R[q.bone]) : q))); return made; }, T = flesh(B), W = makeWeights(T, Jt, m, true);
  const near = {}; for (const S of ['L', 'R']) near[S] = T.P.filter((q) => !q.cut && q.part === 'Arm' + S); const trunk = T.P.filter((q) => !q.cut && !/^(Arm|Leg)/.test(q.part)), least = (L, x, y, z) => { let d = 1e9; for (const q of L) d = Math.min(d, primDist(q, x, y, z)); return d; };
  const inv = { L: inv4(R.UpperArm_L), R: inv4(R.UpperArm_R) };
  // le point bras baissés d'un point de l'espace bras écartés (part du bras : celle de skin.mjs, sans le coude : le bras tourne d'un bloc)
  const rest = (x, y, z) => { const S = x > 0 ? 'L' : 'R', A = J['UpperArm_' + S]; if (Math.abs(x) < 0.05 * m || y < 0.3 * A[1]) return [x, y, z]; const w = ss(-0.034 * m, 0.034 * m, least(trunk, x, y, z) - least(near[S], x, y, z)); if (w < 1e-3) return [x, y, z]; if (w > 0.999) return at4(inv[S], [x, y, z]); return at4(blend(R, [['UpperArm_' + S, w], ['Chest', 1 - w]])[1], [x, y, z]); };
  return { B: T, J: Jt, W, R, flesh, rest };
}
export const reachesShoulder = (G) => G.P.some((q) => !q.cut && /^UpperArm/.test(q.bone)) && G.P.some((q) => !q.cut && !/^Arm/.test(q.part));
