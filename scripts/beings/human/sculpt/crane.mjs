// scripts/beings/human/sculpt/crane.mjs — Distance à la peau des têtes anatomiques livrées (human_base_m / _f, lues telles que le jeu les sert), dans le
// repère de l'homme : cheveux et barbes se posent sur la vraie tête, pas sur celle des volumes (wear/hair.mjs). Une grille de 5 mm par tête, calculée une fois.
//   crane(x, y, z, k = 'mf') -> m (négatif : dedans) ; 'mf' : la réunion des deux têtes (une coiffure sert à l'homme et à la femme)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readGlb, accessor } from '../../../../tools/lib/glb.mjs';
import { bary } from './near.mjs';

const DIR = fileURLToPath(new URL('../../../../www/models/', import.meta.url)), H = 0.005, O = [-0.14, 1.47, -0.17], N = [57, 76, 70], FAR = 0.06, memo = {};
function grid(k) {
  const f = `human_base_${k}.glb`, own = crane.dir && path.join(crane.dir, f), g = readGlb(own && fs.existsSync(own) ? own : path.join(DIR, f)), s = k === 'f' ? 18 / 17 : 1, n = g.json.nodes.find((q) => q.name === 'Mesh_Head'), p = g.json.meshes[n.mesh].primitives[0], P = accessor(g, p.attributes.POSITION), M = accessor(g, p.attributes.NORMAL), I = accessor(g, p.indices), R = accessor(g, p.attributes._REGION), U = accessor(g, p.attributes.TEXCOORD_0);
  const [nx, ny, nz] = N, G = new Float32Array(nx * ny * nz).fill(1e3), B = 0.02;
  for (let t = 0; t < I.length; t += 3) {
    const v = [I[t], I[t + 1], I[t + 2]]; if (v.some((i) => Math.round(R[i]) !== 0 || (U[i * 2 + 1] === 0 && U[i * 2] > 0))) continue; // ni yeux, ni cils, ni dedans de la bouche
    const q = v.map((i) => [0, 1, 2].map((c) => P[i * 3 + c] * s)), lo = [0, 1, 2].map((c) => Math.max(0, Math.ceil((Math.min(q[0][c], q[1][c], q[2][c]) - B - O[c]) / H))), hi = [0, 1, 2].map((c) => Math.min(N[c] - 1, Math.floor((Math.max(q[0][c], q[1][c], q[2][c]) + B - O[c]) / H)));
    for (let c = lo[2]; c <= hi[2]; c++) for (let b = lo[1]; b <= hi[1]; b++) for (let a = lo[0]; a <= hi[0]; a++) {
      const x = [O[0] + a * H, O[1] + b * H, O[2] + c * H], w = bary(x, ...q), d = [0, 1, 2].map((e) => x[e] - q[0][e] * w[0] - q[1][e] * w[1] - q[2][e] * w[2]), l = Math.hypot(...d), i = a + nx * (b + ny * c); if (l >= Math.abs(G[i])) continue;
      let sg = 0; for (let e = 0; e < 3; e++) sg += d[e] * (M[v[0] * 3 + e] * w[0] + M[v[1] * 3 + e] * w[1] + M[v[2] * 3 + e] * w[2]); G[i] = sg < 0 ? -l : l;
    }
  }
  for (let c = 0; c < nz; c++) for (let b = 0; b < ny; b++) { let s0 = 1; for (let a = 0; a < nx; a++) { const i = a + nx * (b + ny * c); if (G[i] < 900) s0 = Math.sign(G[i]) || 1; else G[i] = s0 * FAR; } } // loin de la peau : dedans ou dehors, sans plus
  return G;
}
function read(G, x, y, z) {
  const [nx, ny] = N, q = [(x - O[0]) / H, (y - O[1]) / H, (z - O[2]) / H].map((v, c) => Math.max(0, Math.min(N[c] - 1.001, v))), [i, j, k] = q.map(Math.floor), [a, b, c] = [q[0] - i, q[1] - j, q[2] - k], at = (e, f, g) => G[i + e + nx * (j + f + ny * (k + g))], r = (f, g) => at(0, f, g) * (1 - a) + at(1, f, g) * a;
  return (r(0, 0) * (1 - b) + r(1, 0) * b) * (1 - c) + (r(0, 1) * (1 - b) + r(1, 1) * b) * c;
}
// crane.dir : dossier où make_humans.mjs écrit (--dir) ; sans tête dedans, celles que le jeu sert
export function crane(x, y, z, k = 'mf') { let d = 9; for (const c of k) d = Math.min(d, read(memo[c] ||= grid(c), x, y, z)); return d; }
