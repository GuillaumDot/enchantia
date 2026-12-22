// scripts/decor/perch.mjs — Où l'on se tient en haut d'un modèle (sock_perch) : le point tient-il un corps accroupi ? Sert à l'atelier
// (make_decor.mjs : un perchoir posé dans une branche ou à côté du toit est ramené au meilleur appui voisin) et au contrôle
// (tools/foot.mjs --perch).
import { glb, tris, socks } from '../../tools/lib/glb.mjs';
const r2 = (v) => Math.round(v * 100) / 100;

export function clip(poly, y, keepAbove) { // Sutherland-Hodgman contre le plan horizontal y
  const out = [], inS = (p) => (keepAbove ? p[1] >= y : p[1] <= y);
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], ia = inS(a), ib = inS(b);
    if (ia) out.push(a);
    if (ia !== ib) { const t = (y - a[1]) / (b[1] - a[1]); out.push([a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t]); }
  }
  return out;
}
// Le perchoir tient-il un corps accroupi ? Sous le point : la matière la plus haute à moins de 0,35 m au-dessus et 0,6 au-dessous ; autour : la distance
// de l'axe du corps à la matière, entre 0,3 et 1 m au-dessus des pieds. Cherche aussi le meilleur point voisin (pas de 5 cm, 1,1 m autour).
const near2 = (px, pz, A, B) => { const dx = B[0] - A[0], dz = B[2] - A[2], l = dx * dx + dz * dz, k = l > 0 ? Math.max(0, Math.min(1, ((px - A[0]) * dx + (pz - A[2]) * dz) / l)) : 0; return Math.hypot(A[0] + dx * k - px, A[2] + dz * k - pz); };
export function under(T, x, z, y0, y1) { let b = -1e9; for (const [p, q, r] of T) { const d = (q[2] - r[2]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[2] - r[2]); if (Math.abs(d) < 1e-9) continue; const u = ((q[2] - r[2]) * (x - r[0]) + (r[0] - q[0]) * (z - r[2])) / d, v = ((r[2] - p[2]) * (x - r[0]) + (p[0] - r[0]) * (z - r[2])) / d; if (u < 0 || v < 0 || u + v > 1) continue; const y = u * p[1] + v * q[1] + (1 - u - v) * r[1]; if (y > b && y >= y0 && y <= y1) b = y; } return b; }
export function free(T, x, z, y) { let b = 9; for (const t of T) { const p = clip(clip(t, y + 0.3, true), y + 1, false); if (!p.length) continue; let i = 0; for (let k = 0; k < p.length; k++) { const A = p[k], B = p[(k + 1) % p.length]; b = Math.min(b, near2(x, z, A, B)); const cr = (B[0] - A[0]) * (z - A[2]) - (B[2] - A[2]) * (x - A[0]); i += Math.sign(cr); } if (Math.abs(i) === p.length) return 0; } return b; }
export function perchOf(file) {
  const g = glb(file), so = socks(g).perch; if (!so) return null; const T = tris(g).filter((t) => !t.soft), [x, y, z] = so, L = T.filter((t) => [0, 2].every((a) => { const c = a ? z : x; return Math.min(t[0][a], t[1][a], t[2][a]) < c + 1.8 && Math.max(t[0][a], t[1][a], t[2][a]) > c - 1.8; }) && Math.max(t[0][1], t[1][1], t[2][1]) > y - 1 && Math.min(t[0][1], t[1][1], t[2][1]) < y + 2);
  const h = under(L, x, z, y - 0.6, y + 0.35), out = { x, y, z, dy: h < -9 ? null : r2(y - h), free: r2(free(L, x, z, h < -9 ? y : h)), best: null }; if (out.dy !== null && Math.abs(out.dy) < 0.1 && out.free >= 0.18) return out;
  let b = -9; for (let dx = -1.1; dx <= 1.11; dx += 0.05) for (let dz = -1.1; dz <= 1.11; dz += 0.05) { const q = under(L, x + dx, z + dz, y - 0.7, y + 0.7); if (q < -9) continue; const f = Math.min(0.32, free(L, x + dx, z + dz, q)); let flat = 0; for (const [a, c] of [[0.09, 0], [-0.09, 0], [0, 0.09], [0, -0.09]]) flat += Math.abs(under(L, x + dx + a, z + dz + c, q - 0.3, q + 0.3) - q) < 0.12 ? 1 : 0; const w = f * 3 + flat * 0.12 - Math.hypot(dx, dz) * 0.15 - Math.abs(q - y) * 0.25; if (w > b) { b = w; out.best = [r2(x + dx), r2(q), r2(z + dz), r2(f), flat]; } }
  return out;
}
// Un bâtiment se grimpe de partout : pour chacune des 8 cases du tour (cases de 2 m, rang par rang de -Z à +Z, sans le milieu), l'endroit du
// toit où tenir accroupi, le plus bas qui soit dégagé (la rive, le pignon, le flanc du clocher). [x, y, z] par case, [0, 0, 0] : nulle part.
export const ROOF_CELLS = [[-2, -2], [0, -2], [2, -2], [-2, 0], [2, 0], [-2, 2], [0, 2], [2, 2]];
export function roofOf(T, so = null) { // so : le perchoir du modèle (balcon, galerie), quand il est de ce côté et plus bas
  return ROOF_CELLS.map(([cx, cz]) => {
    const N = T.filter((t) => [cx, cz].every((c, k) => { const a = k * 2; return Math.min(t[0][a], t[1][a], t[2][a]) < c + 1.4 && Math.max(t[0][a], t[1][a], t[2][a]) > c - 1.4; })); let b = -99, o = [0, 0, 0]; if (so && Math.abs(so[0] - cx) <= 1.5 && Math.abs(so[2] - cz) <= 1.6) { o = so.slice(0, 3).map(r2); b = 0.6 - (so[1] - 3) * 0.5; }
    for (let dx = -0.8; dx <= 0.81; dx += 0.2) for (let dz = -0.8; dz <= 0.81; dz += 0.2) {
      const x = cx + dx, z = cz + dz, q = under(N, x, z, 2, 40); if (q < 2) continue; const f = Math.min(0.3, free(N, x, z, q)); if (f < 0.15) continue;
      const w = f * 2 - (q - 3) * 0.5 - (Math.abs(dx) + Math.abs(dz)) * 0.05; if (w > b) { b = w; o = [r2(x), r2(q), r2(z)]; }
    }
    return o;
  });
}
