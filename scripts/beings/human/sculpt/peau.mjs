// scripts/beings/human/sculpt/peau.mjs — La peau d'une tête anatomique (www/textures/humans/face_sculpt_*_albedo.webp), peinte sur la tête entière de
// la base (tetes.json, « full »), à sa place dans la texture (tete.uvOf). RVB : 0,5 = le teint de l'habitant tel quel, au-dessus plus clair, en
// dessous plus sombre ; ombre des creux (calculée), rougeurs, cernes, lèvres, grain et pores. Alpha : 1 = peau nue, moins = poils (sourcils, naissance
// des cheveux, barbe rasée) que le shader teint à la couleur des cheveux (gfx_face.js). Rien ici ne dépend d'un habitant : la texture sert à tous.
import fs from 'node:fs';
import { noise, sstep as ss } from '../../bake.mjs';
import { encodeTexture } from '../../glb.mjs';
import { heads, marks, uvOf, uvBack } from './tete.mjs';
const g = (x, s) => Math.exp(-(x * x) / (s * s)), rnd = (i) => { let h = Math.imul(i + 1, 0x9e3779b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// réglages par tête : dens sourcil (1 fourni), long des poils (m), bt arc du sourcil, red joues, lip [r, v, b], beard barbe rasée, age cernes
const LOOK = {
  m: { dens: 1.2, long: 0.0085, thick: 0.0062, arch: 0.0022, red: 0.55, lip: [0.84, 0.66, 0.69], beard: 1, bag: 1, pore: 1 }, f: { dens: 0.8, long: 0.0066, thick: 0.0036, arch: 0.0038, red: 0.5, lip: [0.92, 0.6, 0.65], beard: 0, bag: 0.6, pore: 0.55 },
  c: { dens: 0.5, long: 0.0055, thick: 0.0034, arch: 0.002, red: 0.55, lip: [0.96, 0.68, 0.72], beard: 0, bag: 0.35, pore: 0.2 }, cf: { dens: 0.48, long: 0.005, thick: 0.003, arch: 0.0026, red: 0.6, lip: [0.97, 0.66, 0.71], beard: 0, bag: 0.35, pore: 0.2 },
};

// ombre des creux (0 bouché, 1 ouvert) et courbure (positive : creux) de chaque sommet
function relief(P, N, tri, eyes) {
  const n = P.length / 3, ao = new Float64Array(n), cu = new Float64Array(n), cn = new Float64Array(n), R = 0.032, D = Array.from({ length: 56 }, (_, i) => { const u = (i + 0.5) / 56, a = i * 2.39996, r = Math.sqrt(u); return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - u)]; });
  const T = []; for (let t = 0; t < tri.length; t += 3) { const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3; T.push([P[a], P[a + 1], P[a + 2], P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2], P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]); for (const [i, j] of [[a, b], [b, c], [c, a]]) { const d = [0, 1, 2].map((k) => P[j + k] - P[i + k]), l = Math.hypot(...d) || 1; cu[i / 3] += (d[0] * N[i] + d[1] * N[i + 1] + d[2] * N[i + 2]) / l; cn[i / 3]++; cu[j / 3] -= (d[0] * N[j] + d[1] * N[j + 1] + d[2] * N[j + 2]) / l; cn[j / 3]++; } }
  for (let i = 0; i < n; i++) {
    cu[i] /= cn[i] || 1; const nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2], x = P[i * 3] + nx * 5e-4, y = P[i * 3 + 1] + ny * 5e-4, z = P[i * 3 + 2] + nz * 5e-4, L = T.filter((t) => Math.abs(t[0] - x) < R + 0.01 && Math.abs(t[1] - y) < R + 0.01 && Math.abs(t[2] - z) < R + 0.01), up = Math.abs(ny) < 0.9 ? [0, 1, 0] : [1, 0, 0], s = [up[1] * nz - up[2] * ny, up[2] * nx - up[0] * nz, up[0] * ny - up[1] * nx], sl = Math.hypot(...s), sx = s.map((v) => v / sl), q = [ny * sx[2] - nz * sx[1], nz * sx[0] - nx * sx[2], nx * sx[1] - ny * sx[0]]; let open = 0;
    for (const d of D) { const dx = sx[0] * d[0] + q[0] * d[1] + nx * d[2], dy = sx[1] * d[0] + q[1] * d[1] + ny * d[2], dz = sx[2] * d[0] + q[2] * d[1] + nz * d[2]; let hit = R;
      for (const t of L) { const px = dy * t[8] - dz * t[7], py = dz * t[6] - dx * t[8], pz = dx * t[7] - dy * t[6], det = t[3] * px + t[4] * py + t[5] * pz; if (Math.abs(det) < 1e-12) continue; const k = 1 / det, ox = x - t[0], oy = y - t[1], oz = z - t[2], u = (ox * px + oy * py + oz * pz) * k; if (u < 0 || u > 1) continue; const qx = oy * t[5] - oz * t[4], qy = oz * t[3] - ox * t[5], qz = ox * t[4] - oy * t[3], v = (dx * qx + dy * qy + dz * qz) * k; if (v < 0 || u + v > 1) continue; const h = (t[6] * qx + t[7] * qy + t[8] * qz) * k; if (h > 2e-4 && h < hit) hit = h; }
      for (const e of eyes) { const ox = x - e[0], oy = y - e[1], oz = z - e[2], b = ox * dx + oy * dy + oz * dz, c = ox * ox + oy * oy + oz * oz - e[3] * e[3], w = b * b - c; if (w > 0) { const h = -b - Math.sqrt(w); if (h > 2e-4 && h < hit) hit = h; } } open += hit >= R ? 1 : (hit / R) ** 1.3 * 0.9; }
    ao[i] = open / D.length;
  }
  return { ao, cu };
}
// poils d'un sourcil (côté gauche, x > 0) : racine, direction, longueur ; la tête du sourcil monte, le milieu file vers la tempe, la queue descend
const browY = (t, o, mk) => mk.by - 0.0035 + o.arch * Math.sin(Math.min(1, t * 1.45) * Math.PI / 2) + 0.0036 * Math.sin(Math.min(1, t * 1.3) * Math.PI * 0.75) - 0.0156 * Math.max(0, t - 0.62) ** 1.25, browT = (t, o) => o.thick * (t < 0.12 ? 0.55 + t * 3.7 : 1.05 - 0.78 * Math.pow(Math.max(0, t - 0.12) / 0.88, 1.5));
function hairs(k, o, mk, seed) {
  const L = [], x0 = 0.0118 * k, x1 = 0.0515 * k, N = Math.round(300 * o.dens);
  for (let i = 0; i < N; i++) {
    const r = (q) => rnd(seed + i * 7 + q), t = Math.pow(r(0), 0.9), v = r(1) * 2 - 1, a = (t < 0.15 ? 1.25 - t * 4.4 : 0.6 - 0.95 * (t - 0.15)) - v * 0.28 + (r(2) - 0.5) * 0.34, long = o.long * (0.6 + 0.6 * r(3)) * (1 - 0.35 * t);
    L.push([x0 + (x1 - x0) * t - Math.cos(a) * long * 0.4, browY(t, o, mk) + v * browT(t, o) * 0.55 - Math.sin(a) * long * 0.4, Math.cos(a), Math.sin(a), long, 0.00017 + 0.00011 * r(4)]);
  }
  return L;
}

export function paintSkin(kind, S = 1024) {
  const F = heads().full, H = heads().kind[kind], LP = heads().lips, P = H.full, N = H.fnor, mk = marks(kind), o = LOOK[kind], k = mk.ex / 0.0324, kid = kind[0] === 'c', { ao, cu } = relief(P, N, F.tri, [[mk.ex, 0, 0, mk.r], [-mk.ex, 0, 0, mk.r]]), uv = []; for (let i = 0; i < F.n; i++) uv.push(uvOf(F.uv[i * 2], F.uv[i * 2 + 1]));
  const D = new Uint8Array(S * S * 4), B = [hairs(k, o, mk, 11), hairs(k, o, mk, 4711)], lip = (u, v) => { const [a, b, c, d] = LP.box, s = (v - a) / (c - a) * LP.w - 0.5, t = (1 - (u - b) / (d - b)) * LP.h - 0.5; if (s < 0 || t < 0 || s > LP.w - 1 || t > LP.h - 1) return 0; const i = Math.min(LP.w - 2, s | 0), j = Math.min(LP.h - 2, t | 0), f = s - i, e = t - j, q = (x, y) => LP.m[y * LP.w + x] / 255; return (q(i, j) * (1 - f) + q(i + 1, j) * f) * (1 - e) + (q(i, j + 1) * (1 - f) + q(i + 1, j + 1) * f) * e; };
  for (let i = 0; i < S * S; i++) { D[i * 4] = D[i * 4 + 1] = D[i * 4 + 2] = 128; D[i * 4 + 3] = 255; }
  const done = new Uint8Array(S * S);
  for (let t = 0; t < F.tri.length; t += 3) {
    const v = [F.tri[t], F.tri[t + 1], F.tri[t + 2]], U = v.map((i) => [F.uv[i * 2], F.uv[i * 2 + 1]]), W = v.map((i) => uv[i]), i0 = Math.max(0, Math.floor(Math.min(...W.map((w) => w[0])) * S - 1)), i1 = Math.min(S - 1, Math.ceil(Math.max(...W.map((w) => w[0])) * S + 1)), j0 = Math.max(0, Math.floor(Math.min(...W.map((w) => w[1])) * S - 1)), j1 = Math.min(S - 1, Math.ceil(Math.max(...W.map((w) => w[1])) * S + 1)), dt = (U[1][0] - U[0][0]) * (U[2][1] - U[0][1]) - (U[2][0] - U[0][0]) * (U[1][1] - U[0][1]); if (Math.abs(dt) < 1e-12) continue;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const [a, b] = uvBack((i + 0.5) / S, (j + 0.5) / S), q1 = ((a - U[0][0]) * (U[2][1] - U[0][1]) - (U[2][0] - U[0][0]) * (b - U[0][1])) / dt, q2 = ((U[1][0] - U[0][0]) * (b - U[0][1]) - (a - U[0][0]) * (U[1][1] - U[0][1])) / dt, q0 = 1 - q1 - q2; if (q0 < -0.02 || q1 < -0.02 || q2 < -0.02 || done[j * S + i]) continue; if (q0 >= 0 && q1 >= 0 && q2 >= 0) done[j * S + i] = 1;
      const m = (A, d = 1, c = 0) => A[v[0] * d + c] * q0 + A[v[1] * d + c] * q1 + A[v[2] * d + c] * q2, x = m(P, 3, 0), y = m(P, 3, 1), z = m(P, 3, 2), ny = m(N, 3, 1), c = texel({ x, y, z, ny, nz: m(N, 3, 2), ax: Math.abs(x), ao: m(ao), cu: m(cu), jaw: m(F.jaw), lip: lip(a, b), h: B[x >= 0 ? 0 : 1] }, { mk, o, k, kid }), e = (j * S + i) * 4; for (let w = 0; w < 4; w++) D[e + w] = c[w];
    }
  }
  return { w: S, h: S, data: D };
}
function texel(q, { mk, o, k, kid }) {
  const { x, y, z, ax, ny } = q, c = [1, 1, 1], tint = (w, r, v, b) => { c[0] *= 1 + (r - 1) * w; c[1] *= 1 + (v - 1) * w; c[2] *= 1 + (b - 1) * w; }, n1 = noise(x * 90 + 7, y * 90, z * 90), n2 = noise(x * 260, y * 260 + 3, z * 260), n3 = noise(x * 1100, y * 1100, z * 1100 + 5), my = y - mk.my, face = ss(-0.075, -0.03, z), calm = 1 - 0.8 * ss(0.026, 0.045, y); // calm : front uni
  // creux et arêtes : l'ombre d'une peau est rouge, pas grise
  const shade = Math.min(1, Math.max(0.12, q.ao * 1.28)) ** calm, cv = Math.max(-0.35, Math.min(0.45, q.cu * 1.5)) * calm; for (const [i, e] of [0.62, 0.95, 1.05].entries()) c[i] *= Math.pow(shade, e) * (1 - cv * (i && cv > 0 ? 0.5 : 0.36));
  // grandes zones : front un peu jaune, milieu du visage rouge, mâchoire froide ; taches douces
  tint(0.5 * calm, 1 + (n1 - 0.5) * 0.09, 1 + (n1 - 0.5) * 0.03, 1 - (n1 - 0.5) * 0.03); tint(0.5, 1 + (n2 - 0.5) * 0.1, 1 - (n2 - 0.5) * 0.06, 1 - (n2 - 0.5) * 0.06);
  tint(ss(0.02, 0.06, y) * face, 1.02, 1.015, 0.99); const red = o.red * (0.75 + 0.5 * n2);
  tint(red * g(ax - 0.04 * k, 0.02 * k) * g(y - mk.ny * 0.75, 0.021 * k) * face, 1.1, 0.84, 0.82); tint(red * g(ax, 0.0145 * k) * g(y - mk.ny, 0.014 * k) * face, 1.1, 0.84, 0.81); tint(red * ss(0.074, 0.084, ax) * ss(0.04, 0.026, Math.abs(y + 0.018)) * ss(-0.05, -0.06, z), 1.08, 0.86, 0.84); tint(red * 0.6 * g(ax, 0.018 * k) * g(my + 0.032 * k, 0.012 * k) * face, 1.07, 0.89, 0.88);
  // œil : paupière fine et mauve, cerne, bord humide puis racine des cils
  const ex = ax - mk.ex, de = Math.hypot(ex, y, z) / mk.r, op = Math.hypot(ex * 0.82, y), up = y > 0.12 * ex - 0.001; tint(0.8 * g(op, 0.0175 * k) * (up ? 1 : 0.55) * face, 0.93, 0.83, 0.85); tint(o.bag * 0.5 * g(ex + 0.006, 0.011 * k) * g(y + 0.0135 * k + 0.12 * ex, 0.0045 * k) * face, 0.88, 0.8, 0.83); tint(0.5 * g(ax - 0.0125 * k, 0.005 * k) * g(y + 0.002, 0.008 * k), 0.9, 0.78, 0.78);
  if (z > 0 && Math.abs(ex) < 0.02 * k) { tint(1 - ss(1.035, 1.075, de), 1.06, 0.74, 0.7); tint((up ? 0.8 : 0.32) * ss(1.03, 1.06, de) * (1 - ss(1.085, up ? 1.15 : 1.12, de)), 0.3, 0.24, 0.23); }
  // lèvres : rouge, plis fins en travers, ligne sombre, lumière au milieu de celle du bas
  const li = ss(0.22, 0.86, q.lip + (n2 - 0.5) * 0.08); if (li > 0) { const fold = noise(x * 1500 + 40 * my, 3, y * 130), lw = li * (0.9 + 0.2 * n2); tint(lw, ...o.lip); tint(li * 0.5, 0.9 + 0.2 * fold, 0.87 + 0.26 * fold, 0.87 + 0.26 * fold); tint(li * (q.jaw > 0.5 ? 0 : 0.5), 0.88, 0.84, 0.85); tint(li * g(ax, 0.011 * k) * g(y - mk.dn[0], 0.0035) * 0.8, 1.14, 1.17, 1.17); }
  tint((1 - 0.6 * li) * ss(mk.mx * 1.02, mk.mx * 0.8, ax) * ss(0.013, 0.009, Math.abs(my + 0.001)) * ss(0.45, 0.05, q.nz) * face, 0.52, 0.2, 0.2); // envers de la lèvre : rose sombre, vu quand la bouche s'ouvre
  const rim = q.lip * (1 - q.lip) * 4; tint(0.35 * rim * (1 - li), 1.07, 1.05, 1.03); tint(0.75 * g(my, 0.0013) * ss(mk.mx * 1.0, mk.mx * 0.86, ax) * face, 0.55, 0.38, 0.38); tint(0.35 * g(ax - mk.mx * 0.98, 0.0022) * g(my, 0.0022) * face, 0.75, 0.62, 0.62);
  // grain : pores sur le nez, les joues, le menton ; ridules du front et du coin de l'œil, à peine
  const T = Math.min(1, g(ax, 0.02 * k) * 1.1 + 0.8 * g(ax - 0.036 * k, 0.02 * k) * g(y - mk.ny, 0.026 * k)) * face, cell = pores(x, y, z, 1150); tint(o.pore * (0.35 + 0.65 * T) * (1 - li), 1 - 0.09 * cell, 1 - 0.11 * cell, 1 - 0.11 * cell); tint(0.5 * (kid ? 0.35 : 1), 0.97 + 0.06 * n3, 0.97 + 0.06 * n3, 0.97 + 0.06 * n3);
  if (!kid) { const w = y + 0.0012 * Math.sin(x * 130 + n1 * 5), fr = ss(0.034, 0.042, y) * ss(0.075, 0.062, y) * ss(0.05, 0.03, ax) * face; tint(0.3 * fr * (Math.pow(0.5 + 0.5 * Math.sin(w * 690), 6)), 0.9, 0.86, 0.86); }
  // poils : 0 nu, 1 couvert
  let a = 0; if (z > -0.012 && y > 0.005 && y < 0.05 && ax < 0.062 * k) { let s = 0; for (const h of q.h) { const dx = ax - h[0], dy = y - h[1], t = dx * h[2] + dy * h[3]; if (t < 0 || t > h[4]) continue; const d = Math.abs(dx * h[3] - dy * h[2]), w = h[5] * (1.15 - 0.85 * t / h[4]); if (d < w * 2.2) s = 1 - (1 - s) * (1 - 0.62 * ss(w * 2.2, w * 0.5, d)); } const t = (ax - 0.0118 * k) / (0.0397 * k); a = Math.max(a, s, 0.4 * o.dens * ss(-0.03, 0.2, t) * ss(1.03, 0.7, t) * g(y - browY(Math.max(0, Math.min(1, t)), o, mk), browT(Math.max(0, Math.min(1, t)), o) * 0.72 + 0.0004)); }
  const line = 0.083 + (kid ? 0 : o.beard ? 0.006 : 0.001) * Math.exp(-(((ax - 0.041) / 0.013) ** 2)) + 0.006 * (noise(x * 60 + 9, 2, 1) - 0.5) + 0.004 * (noise(x * 420, 4, 1) - 0.5) - 0.3 * Math.max(0, ax - 0.02) - ss(0.05, 0.064, ax) * 0.012, root = noise(x * 1500, y * 260, z * 1500), behind = ss(-0.038, -0.064, z + 0.03 * ss(0.0, 0.05, y)) * ss(-0.07, -0.035, y) * (1 - ss(0.084, 0.09, ax) * ss(0.045, 0.03, Math.abs(y + 0.02))); a = Math.max(a, (0.5 + 0.28 * Math.max(ss(line + 0.002, line + 0.03, y), ss(-0.05, -0.075, z)) + 0.22 * root) * Math.max(ss(line - 0.006, line + 0.014, y) * ss(-0.06, 0.02, y), behind * ss(-0.05, -0.02, y)));
  if (o.beard) { const js = Math.abs(ax) / (0.066 * k), low = ss(0.004, -0.012, y - (mk.my + 0.013 + 0.062 * Math.max(0, js - 0.52) ** 1.25)), mus = ss(mk.my + 0.019, mk.my + 0.012, y) * ss(0.036 * k, 0.026 * k, ax), neck = ss(-0.135, -0.112, y + ss(0.03, -0.02, z) * 0.03), B = Math.max(low * ss(mk.mx * 0.55, mk.mx * 0.95, ax + Math.max(0, mk.dn[0] - 0.01 - y) * 2.5), mus * (1 - 0.55 * g(ax, 0.0035))) * neck * (1 - li) * ss(-0.06, -0.035, z), dot = pores(x + 1, y, z, 1500); a = Math.max(a, B * (0.17 + 0.5 * dot)); }
  return [c[0] * 127.5, c[1] * 127.5, c[2] * 127.5, 255 * (1 - Math.min(1, a))].map((v) => Math.max(14, Math.min(255, Math.round(v))));
}
function pores(x, y, z, f) { // semis serré : 1 au fond d'un pore
  const X = x * f, Y = y * f, Z = z * f * 0.6, i = Math.floor(X), j = Math.floor(Y), l = Math.floor(Z); let d = 9; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) { const s = Math.imul(i + a, 73856093) ^ Math.imul(j + b, 19349663) ^ Math.imul(l + c, 83492791); d = Math.min(d, Math.hypot(i + a + rnd(s) - X, j + b + rnd(s + 1) - Y, l + c + rnd(s + 2) - Z)); } return 1 - ss(0.12, 0.5, d);
}
// 1024 points pour l'adulte, vu de près en dialogue ; 512 pour l'enfant (mémoire de l'iPhone)
export function writeSkin(kind, file, S = kind[0] === 'c' ? 512 : 1024) { fs.writeFileSync(file, encodeTexture(paintSkin(kind, S), 82, true).bytes); }
