// scripts/beings/human/sculpt/near.mjs — Point le plus proche d'un maillage : { t triangle, q poids des trois sommets, d distance }, par une grille.
export function bary(p, a, b, c) { // coordonnées barycentriques du point du triangle le plus proche de p
  const s = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]], d = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2], ab = s(b, a), ac = s(c, a), ap = s(p, a), d1 = d(ab, ap), d2 = d(ac, ap); if (d1 <= 0 && d2 <= 0) return [1, 0, 0];
  const bp = s(p, b), d3 = d(ab, bp), d4 = d(ac, bp); if (d3 >= 0 && d4 <= d3) return [0, 1, 0]; const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const t = d1 / (d1 - d3); return [1 - t, t, 0]; }
  const cp = s(p, c), d5 = d(ab, cp), d6 = d(ac, cp); if (d6 >= 0 && d5 <= d6) return [0, 0, 1]; const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const t = d2 / (d2 - d6); return [1 - t, 0, t]; }
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const t = (d4 - d3) / (d4 - d3 + d5 - d6); return [0, 1 - t, t]; } const q = 1 / (va + vb + vc); return [1 - vb * q - vc * q, vb * q, vc * q];
}
export function nearestOn(pos, tri, ok = null) { // ok(t) : triangles retenus
  const at = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], T = []; for (let t = 0; t < tri.length / 3; t++) if (!ok || ok(t)) { const v = [0, 1, 2].map((k) => at(tri[t * 3 + k])); T.push({ t, v, lo: [0, 1, 2].map((k) => Math.min(v[0][k], v[1][k], v[2][k])), hi: [0, 1, 2].map((k) => Math.max(v[0][k], v[1][k], v[2][k])) }); }
  return (p) => { let best = 1e9, r = null; for (const o of T) { let g = 0; for (let k = 0; k < 3; k++) { const e = Math.max(o.lo[k] - p[k], p[k] - o.hi[k], 0); g += e * e; } if (g >= best) continue; const q = bary(p, ...o.v), d = (o.v[0][0] * q[0] + o.v[1][0] * q[1] + o.v[2][0] * q[2] - p[0]) ** 2 + (o.v[0][1] * q[0] + o.v[1][1] * q[1] + o.v[2][1] * q[2] - p[1]) ** 2 + (o.v[0][2] * q[0] + o.v[1][2] * q[1] + o.v[2][2] * q[2] - p[2]) ** 2; if (d < best) { best = d; r = { t: o.t, q }; } } if (r) r.d = Math.sqrt(best); return r; };
}
