// scripts/beings/bake.mjs — Peint la texture d'un être déplié (uv.mjs). Chaque texel couvert par un triangle retrouve sa place sur le
// corps (position, normale, partie) et demande sa couleur à paint(c) de l'espèce ; l'ombre de contact (aisselles, entre les pattes,
// sous la mâchoire) est mesurée dans le champ de chair et cuite avec. Les bords des nappes sont étalés de quelques texels (pas de
// liseré au filtrage). Boîte à peinture : bruits déterministes (pelage moucheté, taches, rayures), mélanges, teintes en hexadécimal.
const fr = (x) => x - Math.floor(x);
export const hash3 = (x, y, z) => { let h = Math.imul(x | 0, 0x9e3779b1) ^ Math.imul(y | 0, 0x85ebca6b) ^ Math.imul(z | 0, 0xc2b2ae35); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h ^= h >>> 12; return (h >>> 0) / 4294967296; };
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const hex = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
export function noise(x, y, z) { // bruit de valeur lissé, 0..1
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = fr(x), v = fr(y), w = fr(z), a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), c = w * w * (3 - 2 * w);
  const l = (p, q, t) => p + (q - p) * t;
  return l(l(l(hash3(X, Y, Z), hash3(X + 1, Y, Z), a), l(hash3(X, Y + 1, Z), hash3(X + 1, Y + 1, Z), a), b), l(l(hash3(X, Y, Z + 1), hash3(X + 1, Y, Z + 1), a), l(hash3(X, Y + 1, Z + 1), hash3(X + 1, Y + 1, Z + 1), a), b), c);
}
export const fbm = (x, y, z, o = 3) => { let s = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y, z); n += a; x = x * 2.03 + 11.7; y = y * 2.03 + 3.1; z = z * 2.03 + 7.9; a *= 0.5; } return s / n; };
export function spots(x, y, z) { // distance au grain le plus proche d'un semis (0 au cœur d'une tache, ~1 entre deux)
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let m = 9;
  for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const dx = X + i + hash3(X + i, Y + j, Z + k) - x, dy = Y + j + hash3(X + i + 57, Y + j, Z + k) - y, dz = Z + k + hash3(X + i, Y + j + 113, Z + k) - z, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d; }
  return Math.sqrt(m);
}

// U : maillage déplié ; paint(c) -> [r, g, b] (sRGB 0..1) avec c = { x, y, z, nx, ny, nz, part, tag } ; B : corps (ombre de contact, optionnel).
export function bake(U, paint, { B = null, ao = 0.05, aoK = 0.6, pad = 5, tags = [] } = {}) {
  const S = U.size, img = new Uint8Array(S * S * 4), done = new Uint8Array(S * S), { pos, nor, uv, tri } = U, c = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, part: 0, tag: '' };
  for (let t = 0; t < tri.length; t += 3) {
    const a = tri[t], b = tri[t + 1], d = tri[t + 2], ax = uv[a * 2] * S, ay = uv[a * 2 + 1] * S, bx = uv[b * 2] * S, by = uv[b * 2 + 1] * S, dx = uv[d * 2] * S, dy = uv[d * 2 + 1] * S, area = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
    if (Math.abs(area) < 1e-9) continue;
    c.part = U.triPart[t / 3]; c.tag = tags[c.part] || '';
    const X0 = Math.max(0, Math.floor(Math.min(ax, bx, dx)) - 1), X1 = Math.min(S - 1, Math.ceil(Math.max(ax, bx, dx)) + 1), Y0 = Math.max(0, Math.floor(Math.min(ay, by, dy)) - 1), Y1 = Math.min(S - 1, Math.ceil(Math.max(ay, by, dy)) + 1), e = 0.75 / Math.sqrt(Math.abs(area));
    for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
      const px = x + 0.5, py = y + 0.5; let w0 = ((bx - px) * (dy - py) - (by - py) * (dx - px)) / area, w1 = ((dx - px) * (ay - py) - (dy - py) * (ax - px)) / area, w2 = 1 - w0 - w1;
      if (w0 < -e || w1 < -e || w2 < -e) continue;
      const i = y * S + x, inside = w0 >= 0 && w1 >= 0 && w2 >= 0; if (done[i] === 2 || (done[i] === 1 && !inside)) continue; // le centre dans un triangle l'emporte sur un bord
      w0 = Math.max(0, w0); w1 = Math.max(0, w1); w2 = Math.max(0, w2); const ws = w0 + w1 + w2; w0 /= ws; w1 /= ws; w2 /= ws;
      c.x = w0 * pos[a * 3] + w1 * pos[b * 3] + w2 * pos[d * 3]; c.y = w0 * pos[a * 3 + 1] + w1 * pos[b * 3 + 1] + w2 * pos[d * 3 + 1]; c.z = w0 * pos[a * 3 + 2] + w1 * pos[b * 3 + 2] + w2 * pos[d * 3 + 2];
      let nx = w0 * nor[a * 3] + w1 * nor[b * 3] + w2 * nor[d * 3], ny = w0 * nor[a * 3 + 1] + w1 * nor[b * 3 + 1] + w2 * nor[d * 3 + 1], nz = w0 * nor[a * 3 + 2] + w1 * nor[b * 3 + 2] + w2 * nor[d * 3 + 2]; const nl = Math.hypot(nx, ny, nz) || 1; c.nx = nx / nl; c.ny = ny / nl; c.nz = nz / nl;
      const rgb = paint(c); let k = 1;
      if (B && ao > 0) { const d1 = B.dist(c.x + c.nx * ao, c.y + c.ny * ao, c.z + c.nz * ao), d2 = B.dist(c.x + c.nx * ao * 2.5, c.y + c.ny * ao * 2.5, c.z + c.nz * ao * 2.5); k = 1 - aoK * (1 - Math.max(0, Math.min(1, 0.5 * d1 / ao + 0.5 * d2 / (ao * 2.5)))); }
      img[i * 4] = Math.max(0, Math.min(255, rgb[0] * k * 255)); img[i * 4 + 1] = Math.max(0, Math.min(255, rgb[1] * k * 255)); img[i * 4 + 2] = Math.max(0, Math.min(255, rgb[2] * k * 255)); img[i * 4 + 3] = 255; done[i] = inside ? 2 : 1;
    }
  }
  let cur = done.map((v) => (v ? 1 : 0)), filled = 0; for (let i = 0; i < S * S; i++) filled += cur[i];
  for (let it = 0; it < pad + 2; it++) { // étale les bords
    const nx = Uint8Array.from(cur);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x; if (cur[i]) continue; let r = 0, g = 0, b = 0, n = 0;
      for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const xx = x + k, yy = y + j; if (xx < 0 || yy < 0 || xx >= S || yy >= S) continue; const o = yy * S + xx; if (cur[o]) { r += img[o * 4]; g += img[o * 4 + 1]; b += img[o * 4 + 2]; n++; } }
      if (n) { img[i * 4] = r / n; img[i * 4 + 1] = g / n; img[i * 4 + 2] = b / n; img[i * 4 + 3] = 255; nx[i] = 1; } }
    cur = nx;
  }
  let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < S * S; i++) if (cur[i]) { r += img[i * 4]; g += img[i * 4 + 1]; b += img[i * 4 + 2]; n++; }
  for (let i = 0; i < S * S; i++) if (!cur[i]) { img[i * 4] = r / n; img[i * 4 + 1] = g / n; img[i * 4 + 2] = b / n; img[i * 4 + 3] = 255; } // le vide prend la teinte moyenne (mipmaps propres)
  return { w: S, h: S, data: img, fill: filled / (S * S) };
}
