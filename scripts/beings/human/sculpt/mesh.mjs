// scripts/beings/human/sculpt/mesh.mjs — Le corps sculpté, prêt pour body.mjs : ramené de sa pose en A à la pose où l'atelier maille (bras à
// 35°, jambes droites), paupières pesées, coupé net aux limites des membres et de la tête. Yeux et sourcils à part : rien ne les coupe.
import { nearest, border, splitAt } from '../form.mjs';
import { blend, at4, mul4 } from '../apose.mjs';
import { readCloud, top4 } from './cloud.mjs';
import { closeLids, openLids, thicken } from './lids.mjs';
import { gameBone, poseA } from './bones.mjs';
import { graftHead } from './tete.mjs';
import { bary } from './near.mjs';
const REG = { peau: 0, chemise: 1, braies: 2, cuir: 3, sourcils: 4, cheveux: 4, yeux: 10, iris: 10, pupille: 10 };
export const gameList = (l) => { const r = {}; for (const b in l) { const g = gameBone(b); r[g] = (r[g] || 0) + l[b]; } return Object.entries(r); };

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
const TEETH = { w: 0.0155, n: 8, z: -0.0028, bend: 22, top: 0.0055, low: -0.0031, of: 0.0215 };
function teeth(mo) { // mo : coin et ligne de la bouche, avancée de la lèvre ; of : le coin sur lequel les mesures sont prises
  const e = mo.x / TEETH.of, pos = [], nor = [], tri = [], n = TEETH.n; for (let i = 0; i <= n; i++) { const x = (i / n * 2 - 1) * TEETH.w, z = TEETH.z - TEETH.bend * x * x, l = Math.hypot(2 * TEETH.bend * x, 1); for (const y of [TEETH.low + 2 * x * x, TEETH.top]) { pos.push(x * e, mo.y + y * e, mo.z + z * e); nor.push(2 * TEETH.bend * x / l, 0, 1 / l); } if (i < n) tri.push(i * 2, i * 2 + 2, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 1); }
  const k = pos.length / 3; return { nom: 'Dents', pos, tri, nor, reg: Array(tri.length / 3).fill(10), list: Array.from({ length: k }, () => [['Head', 1]]), full: Array.from({ length: k }, () => ({ Head: 1 })) };
}

// file : le .glb rendu ; F : ce qu'il dit de ses os (bones.restBones) ; pose : aPose du corps ; J : articulations de repos ; limbs : noms des
// membres ; unit : taille du fichier sur celle de la fiche ; F.finish : { lids [degrés en haut, en bas] yeux plus ouverts, brow sourcils épaissis }. Rend { pos, tri, nor, reg, list, full, face: [objet posé sur la tête, …] }
export function sculpted(file, F, pose, J, limbs, unit = 1) {
  const O = readCloud(file), low = F.low, R = poseA(J), C = O.Corps; for (const k in O) O[k].pos = Float64Array.from(O[k].pos, (v) => v / unit);
  const eye = { c: [F.eye.c[0], F.eye.c[1] - low, F.eye.c[2]], r: F.eye.r, brow: 9 }, { lids, brow } = F.finish || {}, q = O.Sourcils.pos; for (let i = 0; i < q.length; i += 3) if (Math.abs(q[i] - eye.c[0]) < eye.r) eye.brow = Math.min(eye.brow, Math.hypot(q[i] - eye.c[0], q[i + 1] - eye.c[1], q[i + 2] - eye.c[2]) / eye.r);
  if (lids) openLids(C, eye, ...lids); else closeLids(C, eye); if (brow) thicken(q, brow);
  const place = (o) => { o.g = o.w.map(gameList); const P = new Float64Array(o.pos.length); o.g.forEach((l, i) => P.set(at4(mul4(blend(pose.R, l)[0], blend(R, l)[1]), [o.pos[i * 3], o.pos[i * 3 + 1] + low, o.pos[i * 3 + 2]]), i * 3)); return P; };
  const P0 = place(C), T0 = Uint32Array.from(C.tri), old = new Map(); for (let t = 0; t < T0.length; t += 3) old.set([...T0.subarray(t, t + 3)].sort((a, b) => a - b).join(), t / 3);
  let S = { pos: P0, tri: T0 }; for (const L of F.kind ? limbs : [...limbs, 'Head']) S = splitAt(S, border(pose.B, 'part', L));
  const n0 = P0.length / 3, nv = S.pos.length / 3, full = [], moved = []; // un sommet né ou déplacé par une coupe prend les poids du point de peau où il tombe
  for (let i = 0; i < nv; i++) { moved[i] = i >= n0 || [0, 1, 2].some((k) => Math.abs(S.pos[i * 3 + k] - P0[i * 3 + k]) > 1e-9); if (!moved[i]) { full.push(C.w[i]); continue; } const h = project(Array.from(S.pos.subarray(i * 3, i * 3 + 3)), P0, T0), l = {}; h.q.forEach((q, k) => { for (const b in C.w[T0[h.t * 3 + k]]) l[b] = (l[b] || 0) + q * C.w[T0[h.t * 3 + k]][b]; }); full.push(top4(l)); }
  const reg = []; for (let t = 0; t < S.tri.length; t += 3) { const v = [...S.tri.subarray(t, t + 3)]; let o = v.some((i) => moved[i]) ? undefined : old.get([...v].sort((a, b) => a - b).join()); if (o === undefined) o = project([0, 1, 2].map((k) => (S.pos[v[0] * 3 + k] + S.pos[v[1] * 3 + k] + S.pos[v[2] * 3 + k]) / 3), P0, T0).t; reg.push(REG[C.mat[o]]); }
  if (F.kind) return withHead({ pos: S.pos, tri: S.tri, full, reg }, F, O, place, pose);
  const face = ['Yeux', 'Sourcils'].filter((k) => O[k]).map((k) => { const o = O[k], p = place(o); return { nom: k, pos: p, tri: o.tri, nor: normals(p, o.tri), reg: o.mat.map((m) => REG[m]), list: o.g, full: o.w }; });
  face.push(teeth(F.mouth));
  return { pos: S.pos, tri: S.tri, nor: normals(S.pos, S.tri), reg, list: full.map(gameList), full, face };
}

// même corps, tête anatomique greffée (tete.mjs) : normales de la base là où la peau n'a pas bougé, yeux à leur nouvelle taille, cils
function withHead(B, F, O, place, pose) {
  const kid = F.kind[0] === 'c', G = graftHead(B, F, { m: kid ? 0.58 : 1, cut: F.cut }), n = G.pos.length / 3, K = new Map(), id = []; for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((c) => Math.round(G.pos[i * 3 + c] * 2e5)).join(); if (!K.has(k)) K.set(k, i); id.push(K.get(k)); }
  const N0 = normals(G.pos, G.tri.map((i) => id[i])), nor = new Float64Array(n * 3); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) nor[i * 3 + c] = N0[id[i] * 3 + c];
  const lid = (i) => Object.entries(G.full[i]).reduce((s, [b, w]) => s + (/^Eyelid/.test(b) ? w : 0), 0), e = F.eye.c, soft = new Float64Array(n); // paupière : lisse comme le globe qu'elle couvre, sans l'ombre du pli, sinon fermée elle reste noire
  for (let i = G.nb; i < n; i++) { const k = soft[i] = 0.85 * Math.min(1, lid(i) * 1.3); if (k < 0.02) continue; const s = G.pos[i * 3] > 0 ? 1 : -1, d = [G.pos[i * 3] - s * e[0], G.pos[i * 3 + 1] - e[1], G.pos[i * 3 + 2] - e[2]], r = Math.hypot(...d), v = d.map((q, c) => nor[i * 3 + c] * (1 - k) + q / r * k), l = Math.hypot(...v) || 1; for (let c = 0; c < 3; c++) nor[i * 3 + c] = v[c] / l; }
  const o = O.Yeux, e0 = F.eyeOld, e1 = F.eye, k = e1.r / e0.r * 0.972; for (let i = 0; i < o.pos.length; i += 3) { const s = o.pos[i] > 0 ? 1 : -1; o.pos[i] = s * (e1.c[0] + (o.pos[i] * s - e0.c[0]) * k); for (const c of [1, 2]) { const d = c === 1 ? F.low : 0; o.pos[i + c] = e1.c[c] - d + (o.pos[i + c] - e0.c[c] + d) * k; } }
  const p = place(o), face = [{ nom: 'Yeux', pos: p, tri: o.tri, nor: normals(p, o.tri), reg: o.mat.map((m) => REG[m]), list: o.g, full: o.w }], L = G.lash, c = F.eye.c;
  face.push({ nom: 'Cils', pos: L.pos, tri: L.tri, nor: L.pos.map((v, i) => { const j = i - (i % 3), s = L.pos[j] > 0 ? 1 : -1, d = [L.pos[j] - s * c[0], L.pos[j + 1] - c[1], L.pos[j + 2] - c[2]]; return d[i % 3] / Math.hypot(...d); }), reg: Array(L.tri.length / 3).fill(4), list: L.w.map(gameList), full: L.w, host: L.host }, teeth(F.mouth));
  // un trait à fond (traits.mjs) : de combien bougent chaque sommet de la tête et sa normale ; rien au ras du cou
  const traitOf = (name) => { const d = new Float64Array(n * 3), P = G.pos.slice(); for (let i = G.nb; i < n; i++) { const v = G.trait(i, name); if (v) for (let c = 0; c < 3; c++) P[i * 3 + c] += d[i * 3 + c] = v[c] * (1 - G.ring[i]); } const N1 = normals(P, G.tri.map((i) => id[i])), q = new Float64Array(n * 3); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) q[i * 3 + c] = (N1[id[i] * 3 + c] - N0[id[i] * 3 + c]) * (1 - soft[i]); return { d, q }; };
  return { ...G, lid, nor, list: G.full.map(gameList), face, traitOf };
}
