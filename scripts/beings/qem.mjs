// scripts/beings/qem.mjs — Allègement d'un maillage fermé par fusion d'arêtes (erreur quadrique, Garland et Heckbert) : on fusionne
// d'abord l'arête dont la disparition déforme le moins la surface ; les zones plates perdent leurs triangles, les courbes (museau,
// pattes, oreilles) les gardent. weight(x, y, z) > 1 protège une zone (la tête). Une fusion qui retournerait un triangle ou pincerait
// la surface (deux feuillets collés) est refusée. rim > 0 : le maillage a des bords (habit coupé) ; ils gardent leur tracé. Déterministe.
class Heap { // tas binaire sur (coût, id) ; les entrées périmées sont écartées à la sortie
  constructor() { this.c = []; this.i = []; }
  push(c, i) { const C = this.c, I = this.i; let k = C.length; C.push(c); I.push(i); while (k > 0) { const p = (k - 1) >> 1; if (C[p] <= c) break; C[k] = C[p]; I[k] = I[p]; k = p; } C[k] = c; I[k] = i; }
  pop() {
    const C = this.c, I = this.i, top = I[0], c = C.pop(), i = I.pop(), n = C.length; if (!n) return top;
    let k = 0; for (;;) { let m = 2 * k + 1; if (m >= n) break; if (m + 1 < n && C[m + 1] < C[m]) m++; if (C[m] >= c) break; C[k] = C[m]; I[k] = I[m]; k = m; } C[k] = c; I[k] = i; return top;
  }
  get size() { return this.c.length; }
}

export function decimate({ pos, tri }, target, { weight = null, reg = 1e-7, rim = 0 } = {}) {
  const nv = pos.length / 3, nt = tri.length / 3, P = Float64Array.from(pos), F = Int32Array.from(tri), live = new Uint8Array(nt).fill(1), vf = Array.from({ length: nv }, () => []);
  const Q = new Float64Array(nv * 10), stamp = new Int32Array(nv), W = new Float64Array(nv).fill(1);
  const fn = (t, o) => { // normale (non normée) du triangle t
    const a = F[t * 3] * 3, b = F[t * 3 + 1] * 3, c = F[t * 3 + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    o[0] = uy * vz - uz * vy; o[1] = uz * vx - ux * vz; o[2] = ux * vy - uy * vx; return o;
  };
  const n0 = [0, 0, 0], n1 = [0, 0, 0];
  for (let t = 0; t < nt; t++) {
    fn(t, n0); const l = Math.hypot(n0[0], n0[1], n0[2]); if (l < 1e-14) { live[t] = 0; continue; }
    const a = n0[0] / l, b = n0[1] / l, c = n0[2] / l, i = F[t * 3] * 3, d = -(a * P[i] + b * P[i + 1] + c * P[i + 2]), q = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d];
    for (let j = 0; j < 3; j++) { const v = F[t * 3 + j]; vf[v].push(t); for (let k = 0; k < 10; k++) Q[v * 10 + k] += q[k]; }
  }
  if (weight) for (let v = 0; v < nv; v++) W[v] = weight(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
  const bord = new Uint8Array(nv); if (rim) { // bord : un plan de plus, dressé sur l'arête, retient son tracé
    const M = new Map(); for (let t = 0; t < nt; t++) if (live[t]) for (let j = 0; j < 3; j++) { const a = F[t * 3 + j], b = F[t * 3 + (j + 1) % 3], k = Math.min(a, b) * nv + Math.max(a, b); M.set(k, M.has(k) ? null : [t, a, b]); }
    for (const e of M.values()) { if (!e) continue; const [t, a, b] = e; bord[a] = bord[b] = 1; fn(t, n0); const x = P[b * 3] - P[a * 3], y = P[b * 3 + 1] - P[a * 3 + 1], z = P[b * 3 + 2] - P[a * 3 + 2], m = [y * n0[2] - z * n0[1], z * n0[0] - x * n0[2], x * n0[1] - y * n0[0]], l = Math.hypot(...m); if (l < 1e-16) continue; const [A, B, C] = m.map((v) => v / l), D = -(A * P[a * 3] + B * P[a * 3 + 1] + C * P[a * 3 + 2]), r = [A * A, A * B, A * C, A * D, B * B, B * C, B * D, C * C, C * D, D * D]; for (const v of [a, b]) for (let k = 0; k < 10; k++) Q[v * 10 + k] += r[k] * rim; }
  }
  const E = [], heap = new Heap(), q = new Float64Array(10);
  const err = (x, y, z) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
  const push = (u, v) => { // meilleure place du sommet fusionné et coût
    for (let k = 0; k < 10; k++) q[k] = Q[u * 10 + k] + Q[v * 10 + k];
    const ux = P[u * 3], uy = P[u * 3 + 1], uz = P[u * 3 + 2], vx = P[v * 3], vy = P[v * 3 + 1], vz = P[v * 3 + 2], mx = (ux + vx) / 2, my = (uy + vy) / 2, mz = (uz + vz) / 2, len2 = (ux - vx) ** 2 + (uy - vy) ** 2 + (uz - vz) ** 2;
    const det = q[0] * (q[4] * q[7] - q[5] * q[5]) - q[1] * (q[1] * q[7] - q[5] * q[2]) + q[2] * (q[1] * q[5] - q[4] * q[2]);
    let x = mx, y = my, z = mz, e = err(mx, my, mz);
    if (Math.abs(det) > 1e-10) {
      const bx = -q[3], by = -q[6], bz = -q[8];
      const ox = (bx * (q[4] * q[7] - q[5] * q[5]) - q[1] * (by * q[7] - q[5] * bz) + q[2] * (by * q[5] - q[4] * bz)) / det;
      const oy = (q[0] * (by * q[7] - q[5] * bz) - bx * (q[1] * q[7] - q[5] * q[2]) + q[2] * (q[1] * bz - by * q[2])) / det;
      const oz = (q[0] * (q[4] * bz - by * q[5]) - q[1] * (q[1] * bz - by * q[2]) + bx * (q[1] * q[5] - q[4] * q[2])) / det;
      if ((ox - mx) ** 2 + (oy - my) ** 2 + (oz - mz) ** 2 < len2 * 2.25) { const eo = err(ox, oy, oz); if (eo < e) { x = ox; y = oy; z = oz; e = eo; } }
    }
    const eu = err(ux, uy, uz), ev = err(vx, vy, vz);
    if (eu < e) { x = ux; y = uy; z = uz; e = eu; } if (ev < e) { x = vx; y = vy; z = vz; e = ev; }
    E.push({ u, v, x, y, z, su: stamp[u], sv: stamp[v] }); heap.push((Math.max(0, e) + reg * len2) * Math.max(W[u], W[v]), E.length - 1);
  };
  const seen = new Set();
  for (let t = 0; t < nt; t++) if (live[t]) for (let j = 0; j < 3; j++) { const a = F[t * 3 + j], b = F[t * 3 + (j + 1) % 3], u = Math.min(a, b), v = Math.max(a, b), k = u * nv + v; if (!seen.has(k)) { seen.add(k); push(u, v); } }
  seen.clear();
  let faces = 0; for (let t = 0; t < nt; t++) faces += live[t];
  const nb = (v, S) => { S.clear(); for (const t of vf[v]) if (live[t]) for (let j = 0; j < 3; j++) { const w = F[t * 3 + j]; if (w !== v) S.add(w); } return S; }, Su = new Set(), Sv = new Set();
  while (faces > target && heap.size) {
    const e = E[heap.pop()], { u, v } = e; if (stamp[u] !== e.su || stamp[v] !== e.sv) continue;
    nb(u, Su); nb(v, Sv); let common = 0; for (const w of Su) if (Sv.has(w)) common++;
    if (common !== (rim && bord[u] && bord[v] ? 1 : 2)) continue; // la fusion collerait deux feuillets (deux bords : seulement le long du bord)
    let ok = true;
    for (const w of [u, v]) { if (!ok) break; for (const t of vf[w]) { // un triangle se retournerait-il ?
      if (!live[t]) continue; const a = F[t * 3], b = F[t * 3 + 1], c = F[t * 3 + 2]; if ((a === u || b === u || c === u) && (a === v || b === v || c === v)) continue;
      fn(t, n0); const sx = P[w * 3], sy = P[w * 3 + 1], sz = P[w * 3 + 2]; P[w * 3] = e.x; P[w * 3 + 1] = e.y; P[w * 3 + 2] = e.z; fn(t, n1); P[w * 3] = sx; P[w * 3 + 1] = sy; P[w * 3 + 2] = sz;
      const l0 = Math.hypot(n0[0], n0[1], n0[2]), l1 = Math.hypot(n1[0], n1[1], n1[2]);
      if (l1 < 1e-13 || (n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2]) < 0.25 * l0 * l1) { ok = false; break; }
    } }
    if (!ok) continue;
    P[v * 3] = e.x; P[v * 3 + 1] = e.y; P[v * 3 + 2] = e.z; for (let k = 0; k < 10; k++) Q[v * 10 + k] += Q[u * 10 + k]; W[v] = Math.max(W[u], W[v]); bord[v] |= bord[u];
    for (const t of vf[u]) { if (!live[t]) continue; const i = t * 3;
      if (F[i] === v || F[i + 1] === v || F[i + 2] === v) { live[t] = 0; faces--; continue; }
      for (let j = 0; j < 3; j++) if (F[i + j] === u) F[i + j] = v; vf[v].push(t); }
    vf[u] = []; vf[v] = vf[v].filter((t) => live[t]); stamp[u] = -1; stamp[v]++;
    for (const w of nb(v, Sv)) push(Math.min(v, w), Math.max(v, w));
  }
  const map = new Int32Array(nv).fill(-1), OP = [], OT = [];
  for (let t = 0; t < nt; t++) { if (!live[t]) continue; for (let j = 0; j < 3; j++) { const w = F[t * 3 + j]; if (map[w] < 0) { map[w] = OP.length / 3; OP.push(P[w * 3], P[w * 3 + 1], P[w * 3 + 2]); } OT.push(map[w]); } }
  return { pos: Float64Array.from(OP), tri: Uint32Array.from(OT) };
}
