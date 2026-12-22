// scripts/beings/soft.mjs — Aperçu d'un maillage sans navigateur ni carte graphique : rendu orthographique au tampon de profondeur
// (lumière de trois quarts + ciel), couleur par sommet ou texture, plusieurs vues sur une planche, écrit en PNG (zlib de Node).
// Sert à sculpter une espèce vite, et à plusieurs en parallèle (Chromium swiftshader ne supporte pas deux rendus à la fois).
import fs from 'fs';
import zlib from 'zlib';

export function writePng(file, w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h); for (let y = 0; y < h; y++) Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(zlib.crc32(b.subarray(4, 8 + d.length)) >>> 0, 8 + d.length); return b; };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]));
  return file;
}

const VIEWS = { side: [1, 0.06, 0], front: [0, 0.06, 1], back: [0, 0.1, -1], top: [0, 1, 0.001], q34: [0.8, 0.45, 1], q34b: [-0.9, 0.5, -0.8], low: [0.7, -0.15, 1] };
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// Dessine mesh { pos, tri, nor?, col? (0..1 par sommet), uv?, tex? { w, h, data RGBA } } dans img (Uint8Array RGBA w×h), cadre (x0, y0, cw, ch).
export function draw(img, W, mesh, view, x0, y0, cw, ch, { fit = null, bg = [32, 36, 44] } = {}) {
  const { pos, tri } = mesh, nv = pos.length / 3, d = norm(VIEWS[view] || view), up = Math.abs(d[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0], rx = norm(cross(up, d)), ry = cross(d, rx);
  let nor = mesh.nor; if (!nor) { nor = new Float64Array(nv * 3); for (let t = 0; t < tri.length; t += 3) { const [a, b, c] = [tri[t] * 3, tri[t + 1] * 3, tri[t + 2] * 3], n = cross([pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]], [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]]); for (const i of [a, b, c]) { nor[i] += n[0]; nor[i + 1] += n[1]; nor[i + 2] += n[2]; } } }
  const S = new Float64Array(nv * 3); let mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9;
  for (let i = 0; i < nv; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], sx = x * rx[0] + y * rx[1] + z * rx[2], sy = x * ry[0] + y * ry[1] + z * ry[2]; S[i * 3] = sx; S[i * 3 + 1] = sy; S[i * 3 + 2] = x * d[0] + y * d[1] + z * d[2]; if (sx < mnx) mnx = sx; if (sx > mxx) mxx = sx; if (sy < mny) mny = sy; if (sy > mxy) mxy = sy; }
  const sc = fit || Math.min(cw / (mxx - mnx), ch / (mxy - mny)) * 0.9, ox = x0 + cw / 2 - (mnx + mxx) / 2 * sc, oy = y0 + ch / 2 + (mny + mxy) / 2 * sc, Z = new Float32Array(cw * ch).fill(-1e9);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const o = ((y0 + y) * W + x0 + x) * 4; img[o] = bg[0]; img[o + 1] = bg[1]; img[o + 2] = bg[2]; img[o + 3] = 255; }
  const L = norm([d[0] + rx[0] * 0.7 + ry[0] * 0.9, d[1] + rx[1] * 0.7 + ry[1] * 0.9, d[2] + rx[2] * 0.7 + ry[2] * 0.9]), tex = mesh.tex, uv = mesh.uv, col = mesh.col;
  for (let t = 0; t < tri.length; t += 3) {
    const a = tri[t], b = tri[t + 1], c = tri[t + 2], ax = ox + S[a * 3] * sc, ay = oy - S[a * 3 + 1] * sc, bx = ox + S[b * 3] * sc, by = oy - S[b * 3 + 1] * sc, cx = ox + S[c * 3] * sc, cy = oy - S[c * 3 + 1] * sc;
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.abs(area) < 1e-9) continue;
    const X0 = Math.max(x0, Math.floor(Math.min(ax, bx, cx))), X1 = Math.min(x0 + cw - 1, Math.ceil(Math.max(ax, bx, cx))), Y0 = Math.max(y0, Math.floor(Math.min(ay, by, cy))), Y1 = Math.min(y0 + ch - 1, Math.ceil(Math.max(ay, by, cy)));
    for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
      const px = x + 0.5, py = y + 0.5, w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area, w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area, w2 = 1 - w0 - w1;
      if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
      const z = w0 * S[a * 3 + 2] + w1 * S[b * 3 + 2] + w2 * S[c * 3 + 2], zi = (y - y0) * cw + (x - x0); if (z <= Z[zi]) continue; Z[zi] = z;
      let nx = w0 * nor[a * 3] + w1 * nor[b * 3] + w2 * nor[c * 3], ny = w0 * nor[a * 3 + 1] + w1 * nor[b * 3 + 1] + w2 * nor[c * 3 + 1], nz = w0 * nor[a * 3 + 2] + w1 * nor[b * 3 + 2] + w2 * nor[c * 3 + 2]; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      let r = 0.72, g = 0.7, bl = 0.68;
      if (tex && uv) { const u = w0 * uv[a * 2] + w1 * uv[b * 2] + w2 * uv[c * 2], v = w0 * uv[a * 2 + 1] + w1 * uv[b * 2 + 1] + w2 * uv[c * 2 + 1], ti = (Math.min(tex.h - 1, Math.max(0, Math.floor(v * tex.h))) * tex.w + Math.min(tex.w - 1, Math.max(0, Math.floor(u * tex.w)))) * 4; r = (tex.data[ti] / 255) ** 2.2; g = (tex.data[ti + 1] / 255) ** 2.2; bl = (tex.data[ti + 2] / 255) ** 2.2; }
      if (col) { const k = col.length === nv * 3 ? 3 : 4, cr = w0 * col[a * k] + w1 * col[b * k] + w2 * col[c * k], cg = w0 * col[a * k + 1] + w1 * col[b * k + 1] + w2 * col[c * k + 1], cb = w0 * col[a * k + 2] + w1 * col[b * k + 2] + w2 * col[c * k + 2]; if (tex && uv) { r *= cr; g *= cg; bl *= cb; } else { r = cr; g = cg; bl = cb; } }
      const lam = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]), sky = 0.5 + 0.5 * ny, li = 0.28 + 0.2 * sky + 0.75 * lam, o = (y * W + x) * 4;
      img[o] = Math.min(255, 255 * (r * li) ** (1 / 2.2)); img[o + 1] = Math.min(255, 255 * (g * li) ** (1 / 2.2)); img[o + 2] = Math.min(255, 255 * (bl * li * (0.94 + 0.1 * sky)) ** (1 / 2.2));
    }
  }
  return sc;
}

// Planche : une ligne de vues du même maillage (même échelle), écrite dans file.
export function sheet(mesh, file, { views = ['q34', 'side', 'front', 'top'], cw = 420, ch = 340, bg } = {}) {
  const W = cw * views.length, img = new Uint8Array(W * ch * 4); let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (let i = 0; i < mesh.pos.length; i += 3) for (let j = 0; j < 3; j++) { mn[j] = Math.min(mn[j], mesh.pos[i + j]); mx[j] = Math.max(mx[j], mesh.pos[i + j]); }
  const fit = Math.min(cw, ch) * 0.86 / Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]);
  views.forEach((v, i) => draw(img, W, mesh, v, i * cw, 0, cw, ch, { fit, bg }));
  return writePng(file, W, ch, img);
}
