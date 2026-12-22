// scripts/beings/nets.mjs — Peau d'un champ échantillonné (sdf.sample) : « surface nets ». Un sommet par cellule que la surface
// traverse (moyenne des passages de la surface sur ses arêtes), un quadrilatère par arête de grille traversée. Maillage fermé,
// régulier, dont les sommets sont partagés : c'est la matière première que qem.mjs allège ensuite.
export function surfaceNets({ G, n, h, o }) {
  const [nx, ny, nz] = n, sx = 1, sy = nx, sz = nx * ny, cell = new Int32Array(nx * ny * nz).fill(-1), pos = [], tri = [];
  const C = [0, sx, sy, sx + sy, sz, sx + sz, sy + sz, sx + sy + sz], CO = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const b = i + sy * j + sz * k; let m = 0;
    for (let c = 0; c < 8; c++) if (G[b + C[c]] < 0) m |= 1 << c;
    if (m === 0 || m === 255) continue;
    let x = 0, y = 0, z = 0, cnt = 0;
    for (const [a, c] of E) {
      if (((m >> a) & 1) === ((m >> c) & 1)) continue;
      const va = G[b + C[a]], vc = G[b + C[c]], t = va / (va - vc);
      x += CO[a][0] + (CO[c][0] - CO[a][0]) * t; y += CO[a][1] + (CO[c][1] - CO[a][1]) * t; z += CO[a][2] + (CO[c][2] - CO[a][2]) * t; cnt++;
    }
    cell[b] = pos.length / 3; pos.push(o[0] + (i + x / cnt) * h, o[1] + (j + y / cnt) * h, o[2] + (k + z / cnt) * h);
  }
  const quad = (a, b, c, d, flip) => { // quatre cellules autour d'une arête ; coupe par la diagonale la plus courte
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    const d2 = (p, q) => (pos[p * 3] - pos[q * 3]) ** 2 + (pos[p * 3 + 1] - pos[q * 3 + 1]) ** 2 + (pos[p * 3 + 2] - pos[q * 3 + 2]) ** 2;
    const T = d2(a, c) <= d2(b, d) ? [a, b, c, a, c, d] : [a, b, d, b, c, d];
    if (flip) tri.push(T[0], T[2], T[1], T[3], T[5], T[4]); else tri.push(...T);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const b = i + sy * j + sz * k, s0 = G[b] < 0;
    if (s0 !== (G[b + sx] < 0)) quad(cell[b - sy - sz], cell[b - sz], cell[b], cell[b - sy], !s0);
    if (s0 !== (G[b + sy] < 0)) quad(cell[b - sx - sz], cell[b - sx], cell[b], cell[b - sz], !s0);
    if (s0 !== (G[b + sz] < 0)) quad(cell[b - sx - sy], cell[b - sy], cell[b], cell[b - sx], !s0);
  }
  return { pos: Float64Array.from(pos), tri: Uint32Array.from(tri) };
}

// Ne garde que la plus grande pièce connexe (un éclat perdu loin du corps, s'il y en a).
export function mainPiece({ pos, tri }) {
  const n = pos.length / 3, par = new Int32Array(n).map((_, i) => i), f = (x) => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
  for (let t = 0; t < tri.length; t += 3) { const a = f(tri[t]); par[f(tri[t + 1])] = a; par[f(tri[t + 2])] = a; }
  const cnt = new Map(); for (let t = 0; t < tri.length; t += 3) { const r = f(tri[t]); cnt.set(r, (cnt.get(r) || 0) + 1); }
  if (cnt.size <= 1) return { pos, tri, lost: 0 };
  const best = [...cnt].sort((a, b) => b[1] - a[1])[0][0], map = new Int32Array(n).fill(-1), P = [], T = [];
  for (let t = 0; t < tri.length; t += 3) { if (f(tri[t]) !== best) continue; for (let j = 0; j < 3; j++) { const v = tri[t + j]; if (map[v] < 0) { map[v] = P.length / 3; P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); } T.push(map[v]); } }
  return { pos: Float64Array.from(P), tri: Uint32Array.from(T), lost: cnt.size - 1 };
}
