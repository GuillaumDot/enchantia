// scripts/beings/human/form.mjs — Du champ à la peau : maille le volume, allège, coupe net les limites de matière (un bord de manche ou
// de botte est une boucle d'arêtes, pas des dents de scie), donne à chaque triangle sa partie et sa région, calcule normales et ombre.
import { sample } from '../sdf.mjs';
import { primDist } from '../sdf.mjs';
import { surfaceNets, mainPiece } from '../nets.mjs';
import { decimate } from '../qem.mjs';

export function nearest(B, x, y, z, ok = null) { let d = 1e9, r = null; for (const q of B.P) { if (q.cut || (ok && !ok(q))) continue; const e = primDist(q, x, y, z); if (e < d) { d = e; r = q; } } return r; }

// Coupe les triangles qui franchissent f = 0 (f : sommet -> réel). Un passage trop près d'un sommet (part `snap` de l'arête) y amène le
// sommet : pas d'éclats de triangle.
export function splitAt({ pos, tri }, f, snap = 0.22) {
  const P = Array.from(pos), V = [], nv = P.length / 3, F = (i) => f(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); for (let i = 0; i < nv; i++) V[i] = F(i);
  for (let t = 0; t < tri.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = tri[t + k], b = tri[t + (k + 1) % 3]; if (a > b || V[a] * V[b] >= 0) continue;
    const u = V[a] / (V[a] - V[b]), v = u < snap ? a : u > 1 - snap ? b : -1; if (v < 0) continue; const w = v === a ? b : a, h = v === a ? u : 1 - u;
    for (let c = 0; c < 3; c++) P[v * 3 + c] += (P[w * 3 + c] - P[v * 3 + c]) * h; V[v] = 0;
  }
  const T = [], M = new Map(), mid = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; let m = M.get(k); if (m === undefined) { const t = V[a] / (V[a] - V[b]); m = P.length / 3; for (let c = 0; c < 3; c++) P.push(P[a * 3 + c] + (P[b * 3 + c] - P[a * 3 + c]) * t); V[m] = 0; M.set(k, m); } return m; };
  for (let t = 0; t < tri.length; t += 3) {
    const v = [tri[t], tri[t + 1], tri[t + 2]], s = v.map((i) => Math.sign(V[i]));
    if (!(s.includes(1) && s.includes(-1))) { T.push(...v); continue; }
    const z = s.indexOf(0); if (z >= 0) { const a = v[z], b = v[(z + 1) % 3], c = v[(z + 2) % 3], m = mid(b, c); T.push(a, b, m, a, m, c); continue; }
    let o = 0; while (!(s[o] !== s[(o + 1) % 3] && s[o] !== s[(o + 2) % 3])) o++; // le sommet seul de son côté
    const a = v[o], b = v[(o + 1) % 3], c = v[(o + 2) % 3], m = mid(a, b), n = mid(a, c); T.push(a, m, n, m, b, c, m, c, n);
  }
  const O = [], K = Float64Array.from(P); // triangles aplatis par l'accrochage : retirés
  for (let t = 0; t < T.length; t += 3) { const [a, b, c] = [T[t] * 3, T[t + 1] * 3, T[t + 2] * 3], u = [0, 1, 2].map((k) => K[b + k] - K[a + k]), v = [0, 1, 2].map((k) => K[c + k] - K[a + k]); if (Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) > 1e-9) O.push(T[t], T[t + 1], T[t + 2]); }
  return { pos: K, tri: Uint32Array.from(O) };
}
// Limite entre les volumes d'une même étiquette (key : 'part' | 'tag') et les autres : zéro là où ils sont à égale distance.
export function border(B, key, val, only = null) {
  const A = [], O = []; for (const q of B.P) if (!q.cut && (!only || only(q))) (q[key] === val ? A : O).push(q);
  const d = (L, x, y, z) => { let m = 1e3; for (const q of L) m = Math.min(m, primDist(q, x, y, z)); return m; }; return (x, y, z) => { const v = d(A, x, y, z) - d(O, x, y, z); return Math.abs(v) < 1e-9 ? 1e-9 : v; };
}

// Corps : maillage complet. o : { h pas, tris, weight, levels: [f, …] } -> { pos, tri }
export function skinOf(B, o) {
  const m = mainPiece(surfaceNets(sample(B, o.h))); let r = decimate(m, o.tris, { weight: o.weight });
  for (const f of o.levels || []) r = splitAt(r, f);
  return r;
}
export const centre = (pos, tri, t) => [0, 1, 2].map((k) => (pos[tri[t] * 3 + k] + pos[tri[t + 1] * 3 + k] + pos[tri[t + 2] * 3 + k]) / 3);
// Ombre de contact (0..1) au point p de normale n : le champ remonte moins vite que la distance quand une autre chair est proche.
export function shade(dist, x, y, z, n, r = 0.045) { let k = 0; for (const [d, w] of [[r, 0.55], [r * 2.4, 0.45]]) k += w * Math.max(0, Math.min(1, dist(x + n[0] * d, y + n[1] * d, z + n[2] * d) / d)); return k; }
