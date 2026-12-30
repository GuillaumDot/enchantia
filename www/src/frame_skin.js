// www/src/frame_skin.js — La peau d'un bâtiment, découpée pièce par pièce (pur, 0 DOM/Three/aléa). Les triangles du vrai modèle sont tranchés aux
// limites des tronçons et des cases (frame.js) : chaque panneau de mur, chaque assise de pierre, chaque pan de couverture et la porte sont un morceau
// du modèle fini. Une maison bâtie pièce par pièce devient donc exactement la maison que l'on connaît, et une brèche s'y ouvre à sa place.
// Un point : [x, y, z, nx, ny, nz, r, g, b, a, s0, s1, s2, s3] (m, repère local du bâtiment ; s : atlas du décor, gfx_decor_tex.js).
import { frameOf } from './frame.js';
import { splitLeaf } from './door_leaf.js';
import { GREAT } from './room_fit.js';

export const V = 14; // nombres par point
const lerp = (a, b, k) => { const o = new Array(V); for (let i = 0; i < V; i++) o[i] = a[i] + (b[i] - a[i]) * k; o[10] = a[10]; return o; };
// Coupe un polygone par le plan « axe ax = at » : [côté bas, côté haut] (null : rien de ce côté).
export function slice(P, ax, at) {
  let lo = 0, hi = 0; for (const p of P) { if (p[ax] < at - 1e-5) lo++; else if (p[ax] > at + 1e-5) hi++; } if (!hi) return [P, null]; if (!lo) return [null, P];
  const A = [], B = []; for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[(i + 1) % P.length], a = p[ax] - at, b = q[ax] - at; if (a <= 0) A.push(p); if (a >= 0) B.push(p);
    if ((a < 0 && b > 0) || (a > 0 && b < 0)) { const m = lerp(p, q, a / (a - b)); A.push(m); B.push(m); }
  }
  return [A.length > 2 ? A : null, B.length > 2 ? B : null];
}
function cuts(P, ax, L) { let o = [P]; for (const at of L) { const n = []; for (const p of o) for (const q of slice(p, ax, at)) if (q) n.push(q); o = n; } return o; }
const mid = (P, k) => { let v = 0; for (const p of P) v += p[k]; return v / P.length; };

// meshes : [{ pos, nrm, col (4 par point) ou null, surf ou null, idx, roof, m (matrice 4x4 du nœud, colonnes) }] ; sc : [sx, sy, sz] du modèle posé.
// Retourne { wall, roof } : pour chacun { v (points à plat, triés par pièce), at: Map(pièce -> [premier point, nombre]) }.
export function skinOf(F, meshes, sc) {
  const B = { wall: new Map(), roof: new Map() }, side = (n) => Array.from({ length: n - 1 }, (_, i) => 2 * (i + 1) - n), CX = side(F.w), CZ = side(F.dp), [sx, sy, sz] = sc;
  const push = (G, i, P) => { let a = G.get(i); if (!a) G.set(i, a = []); for (let k = 1; k + 1 < P.length; k++) a.push(...P[0], ...P[k], ...P[k + 1]); };
  for (const M of meshes) {
    const n = M.pos.length / 3, m = M.m, pts = new Array(n), L = M.roof ? null : splitLeaf(M.pos, M.nrm, null, M.idx, splitLeaf.at(GREAT[F.k])), keep = L ? new Set() : null; if (L) for (let i = 0; i < L.wall.length; i += 3) keep.add(L.wall[i] + ':' + L.wall[i + 1] + ':' + L.wall[i + 2]);
    for (let i = 0; i < n; i++) {
      const x = M.pos[i * 3], y = M.pos[i * 3 + 1], z = M.pos[i * 3 + 2], a = M.nrm[i * 3], b = M.nrm[i * 3 + 1], c = M.nrm[i * 3 + 2], q = [a / sx, b / sy, c / sz], l = Math.hypot(...q) || 1;
      pts[i] = [(m[0] * x + m[4] * y + m[8] * z + m[12]) * sx, (m[1] * x + m[5] * y + m[9] * z + m[13]) * sy, (m[2] * x + m[6] * y + m[10] * z + m[14]) * sz, q[0] / l, q[1] / l, q[2] / l, ...(M.col ? [M.col[i * 4], M.col[i * 4 + 1], M.col[i * 4 + 2], M.col[i * 4 + 3]] : [1, 1, 1, 1]), ...(M.surf ? [M.surf[i * 4], M.surf[i * 4 + 1], M.surf[i * 4 + 2], M.surf[i * 4 + 3]] : [0, 0, 0, 0])];
    }
    for (let i = 0; i + 2 < M.idx.length; i += 3) {
      const T = [pts[M.idx[i]], pts[M.idx[i + 1]], pts[M.idx[i + 2]]];
      if (M.roof) { for (const P of cuts(T, 0, CX)) for (const Q of cuts(P, 2, CZ)) push(B.roof, F.off.roof + roofCell(F, mid(Q, 0), mid(Q, 2)), Q); continue; }
      if (keep && !keep.has(M.idx[i] + ':' + M.idx[i + 1] + ':' + M.idx[i + 2])) { push(B.wall, F.off.door, T); continue; }
      const x = mid(T, 0), z = mid(T, 2), front = F.dp - Math.abs(z) <= F.w - Math.abs(x); // la façade ou le fond, sinon un pignon
      for (const P of cuts(T, front ? 0 : 2, front ? CX : CZ)) {
        const px = mid(P, 0), pz = mid(P, 2), s = frameOf.slot(F, front ? px : Math.sign(x) * F.w, front ? Math.sign(z) * F.dp : pz);
        if (!F.stone) push(B.wall, F.off.wall + s, P); else for (const Q of cuts(P, 1, [F.eave / 2])) push(B.wall, (mid(Q, 1) < F.eave / 2 ? F.off.post : F.off.wall) + s, Q);
      }
    }
  }
  const flat = (G) => { let n = 0; for (const a of G.values()) n += a.length; const v = new Float32Array(n), at = new Map(); let o = 0; for (const [i, a] of [...G].sort((p, q) => p[0] - q[0])) { v.set(a, o); at.set(i, [o / V, a.length / V]); o += a.length; } return { v, at }; };
  return { wall: flat(B.wall), roof: flat(B.roof) };
}
function roofCell(F, x, z) { const c = (v, m) => Math.max(0, Math.min(m - 1, Math.floor(v))), i = c((x + F.w) / 2, F.w), j = c((F.dp - z) / 2, F.dp); return F.axis ? j * F.A + i : i * F.A + j; }
skinOf.cell = roofCell;

// Ce qu'on dessine de la peau pour l'état a : les pièces absentes n'y sont pas ; une pièce brisée est trouée ; une pièce réparée est plus claire.
// soot : pièce -> noirci (0 à 1). Retourne { pos, nrm, col, surf } prêts pour la carte graphique.
export function wearSkin(F, S, a, soot = null) {
  let n = 0; for (const [i, [, c]] of S.at) if (a[i]) n += c; const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), col = new Float32Array(n * 4), surf = new Float32Array(n * 4); let k = 0;
  for (const [i, [o, c]] of S.at) {
    const st = a[i]; if (!st) continue; const g = soot ? 1 - 0.8 * (soot(i) || 0) : 1, fr = st === 2 ? 1.35 : 1;
    for (let t = 0; t < c; t += 3) {
      const b = (o + t) * V; if (st === 1 && hole(i, S.v, b)) continue;
      for (let j = 0; j < 3; j++, k++) { const p = b + j * V, v = S.v; for (let q = 0; q < 3; q++) { pos[k * 3 + q] = v[p + q]; nrm[k * 3 + q] = v[p + 3 + q]; col[k * 4 + q] = Math.min(1, v[p + 6 + q] * g * (fr - (q === 2 ? (fr - 1) * 0.6 : 0))); surf[k * 4 + q] = v[p + 10 + q]; } col[k * 4 + 3] = v[p + 9]; surf[k * 4 + 3] = v[p + 13]; }
    }
  }
  return { n: k, pos: pos.subarray(0, k * 3), nrm: nrm.subarray(0, k * 3), col: col.subarray(0, k * 4), surf: surf.subarray(0, k * 4) };
}
const hole = (i, v, b) => { const x = v[b] + v[b + V] + v[b + 2 * V], y = v[b + 1] + v[b + V + 1] + v[b + 2 * V + 1], z = v[b + 2] + v[b + V + 2] + v[b + 2 * V + 2]; return (((Math.floor(x * 0.9 + 90) * 73 ^ Math.floor(y * 0.9 + 90) * 151 ^ Math.floor(z * 0.9 + 90) * 199 ^ i * 37) >>> 0) % 100) < 48; };
