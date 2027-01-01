// scripts/beings/human/sculpt/mesh.mjs — Le corps sculpté, prêt pour body.mjs : ramené de sa pose en A à la pose où l'atelier maille (bras à
// 35°, jambes droites), paupières pesées, coupé net aux limites des membres et de la tête. Yeux et sourcils à part : rien ne les coupe.
import { nearest, border, splitAt } from '../form.mjs';
import { blend, at4, mul4, DEG } from '../apose.mjs';
import { readGlb, worlds } from '../../../../tools/lib/glb.mjs';
import { readCloud, top4 } from './cloud.mjs';
import { closeLids } from './lids.mjs';
import { EYE, gameBone } from './bones.mjs';
const LEG = 5, REG = { peau: 0, chemise: 1, braies: 2, cuir: 3, sourcils: 4, cheveux: 4, yeux: 10, iris: 10, pupille: 10 };
const turn = (deg, p) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, p[0] - c * p[0] + s * p[1], p[1] - s * p[0] - c * p[1], 0, 1]; };
// pose en A des fichiers confiés aux sculpteurs (pieds à plat), à une hauteur près : low
export const poseA = (J) => { const R = {}; for (const [S, s] of [['_L', 1], ['_R', -1]]) { const A = turn(DEG * s, J['UpperArm' + S]), L = turn(LEG * s, J['UpperLeg' + S]); for (const b of ['UpperArm', 'LowerArm', 'Hand']) R[b + S] = A; for (const b of ['UpperLeg', 'LowerLeg']) R[b + S] = L; R['Foot' + S] = mul4(L, turn(-LEG * s, J['Foot' + S])); } return R; };
export const gameList = (l) => { const r = {}; for (const b in l) { const g = gameBone(b); r[g] = (r[g] || 0) + l[b]; } return Object.entries(r); };

// point le plus proche d'un triangle : coordonnées barycentriques
function bary(p, a, b, c) {
  const s = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]], d = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2], ab = s(b, a), ac = s(c, a), ap = s(p, a), d1 = d(ab, ap), d2 = d(ac, ap); if (d1 <= 0 && d2 <= 0) return [1, 0, 0];
  const bp = s(p, b), d3 = d(ab, bp), d4 = d(ac, bp); if (d3 >= 0 && d4 <= d3) return [0, 1, 0]; const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const t = d1 / (d1 - d3); return [1 - t, t, 0]; }
  const cp = s(p, c), d5 = d(ab, cp), d6 = d(ac, cp); if (d6 >= 0 && d5 <= d6) return [0, 0, 1]; const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const t = d2 / (d2 - d6); return [1 - t, 0, t]; }
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const t = (d4 - d3) / (d4 - d3 + d5 - d6); return [0, 1 - t, t]; } const q = 1 / (va + vb + vc); return [1 - vb * q - vc * q, vb * q, vc * q];
}
function project(p, pos, tri) { // { t triangle, q poids des sommets }
  const at = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]; let best = 1e9, r = null;
  for (let t = 0; t < tri.length; t += 3) { const a = at(tri[t]), b = at(tri[t + 1]), c = at(tri[t + 2]); let far = false; for (let k = 0; k < 3; k++) far ||= Math.min(a[k], b[k], c[k]) - p[k] > best || p[k] - Math.max(a[k], b[k], c[k]) > best; if (far) continue; const q = bary(p, a, b, c), d = Math.hypot(...[0, 1, 2].map((k) => a[k] * q[0] + b[k] * q[1] + c[k] * q[2] - p[k])); if (d < best) { best = d; r = { t: t / 3, q }; } }
  return r;
}
export function normals(pos, tri) { // pondérées par l'aire
  const N = new Float64Array(pos.length); for (let t = 0; t < tri.length; t += 3) { const [a, b, c] = [tri[t] * 3, tri[t + 1] * 3, tri[t + 2] * 3], u = [0, 1, 2].map((k) => pos[b + k] - pos[a + k]), v = [0, 1, 2].map((k) => pos[c + k] - pos[a + k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const i of [a, b, c]) for (let k = 0; k < 3; k++) N[i + k] += n[k]; }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; for (let k = 0; k < 3; k++) N[i + k] /= l; } return N;
}

// dents du haut : un ruban courbe caché derrière la lèvre, que la mâchoire découvre en s'ouvrant (repère de repos, portées par la tête)
const TEETH = { w: 0.0165, n: 8, z: 0.0868, bend: 12, top: 1.611, low: 1.6024 };
function teeth() {
  const pos = [], nor = [], tri = [], n = TEETH.n; for (let i = 0; i <= n; i++) { const x = (i / n * 2 - 1) * TEETH.w, z = TEETH.z - TEETH.bend * x * x, l = Math.hypot(2 * TEETH.bend * x, 1); for (const y of [TEETH.low + 2 * x * x, TEETH.top]) { pos.push(x, y, z); nor.push(2 * TEETH.bend * x / l, 0, 1 / l); } if (i < n) tri.push(i * 2, i * 2 + 2, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 1); }
  const k = pos.length / 3; return { nom: 'Dents', pos, tri, nor, reg: Array(tri.length / 3).fill(10), list: Array.from({ length: k }, () => [['Head', 1]]), full: Array.from({ length: k }, () => ({ Head: 1 })) };
}

// file : le .glb rendu ; pose : aPose du corps ; J : articulations de repos ; limbs : noms des membres. Rend { pos, tri, nor, reg, list, full, face: [objet posé sur la tête, …] }
export function sculpted(file, pose, J, limbs) {
  const O = readCloud(file), g = readGlb(file), W = worlds(g), low = J.Hips[1] - W[g.json.nodes.findIndex((n) => n.name === 'Hips')][13], R = poseA(J), C = O.Corps;
  closeLids(C, { c: [EYE.c[0], EYE.c[1] - low, EYE.c[2]], r: EYE.r });
  const place = (o) => { o.g = o.w.map(gameList); const P = new Float64Array(o.pos.length); o.g.forEach((l, i) => P.set(at4(mul4(blend(pose.R, l)[0], blend(R, l)[1]), [o.pos[i * 3], o.pos[i * 3 + 1] + low, o.pos[i * 3 + 2]]), i * 3)); return P; };
  const P0 = place(C), T0 = Uint32Array.from(C.tri), old = new Map(); for (let t = 0; t < T0.length; t += 3) old.set([...T0.subarray(t, t + 3)].sort((a, b) => a - b).join(), t / 3);
  let S = { pos: P0, tri: T0 }; for (const L of [...limbs, 'Head']) S = splitAt(S, border(pose.B, 'part', L));
  const n0 = P0.length / 3, nv = S.pos.length / 3, full = [], moved = []; // un sommet né ou déplacé par une coupe prend les poids du point de peau où il tombe
  for (let i = 0; i < nv; i++) { moved[i] = i >= n0 || [0, 1, 2].some((k) => Math.abs(S.pos[i * 3 + k] - P0[i * 3 + k]) > 1e-9); if (!moved[i]) { full.push(C.w[i]); continue; } const h = project(Array.from(S.pos.subarray(i * 3, i * 3 + 3)), P0, T0), l = {}; h.q.forEach((q, k) => { for (const b in C.w[T0[h.t * 3 + k]]) l[b] = (l[b] || 0) + q * C.w[T0[h.t * 3 + k]][b]; }); full.push(top4(l)); }
  const reg = []; for (let t = 0; t < S.tri.length; t += 3) { const v = [...S.tri.subarray(t, t + 3)]; let o = v.some((i) => moved[i]) ? undefined : old.get([...v].sort((a, b) => a - b).join()); if (o === undefined) o = project([0, 1, 2].map((k) => (S.pos[v[0] * 3 + k] + S.pos[v[1] * 3 + k] + S.pos[v[2] * 3 + k]) / 3), P0, T0).t; reg.push(REG[C.mat[o]]); }
  const face = ['Yeux', 'Sourcils'].filter((k) => O[k]).map((k) => { const o = O[k], p = place(o); return { nom: k, pos: p, tri: o.tri, nor: normals(p, o.tri), reg: o.mat.map((m) => REG[m]), list: o.g, full: o.w }; });
  face.push(teeth());
  return { pos: S.pos, tri: S.tri, nor: normals(S.pos, S.tri), reg, list: full.map(gameList), full, face };
}
