// scripts/beings/parts.mjs — Pièces nettes d'un être, trop fines ou trop vives pour la chair fondue (sdf.mjs) : oreilles, cornes, bois,
// griffes, dents, bec, crête, yeux. Chacune est un petit maillage fermé à part, lié à un os (ou à deux, du pied à la pointe), avec
// son étiquette de peinture (tag) et sa matière (mat : nom lu par gfx_surface.js : horn_bone, claw_dark, eye_amber…).
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

export function makeParts() {
  const L = [], X = { L,
    // Tube le long de path [[x, y, z], …] ; radii : un rayon ou [large, épais] par point ; side : direction du « large » (ellipse) ;
    // un rayon nul en bout fait une pointe. o : { seg, bone, bone2 (os de la pointe), tag, mat }
    tube(path, radii, o = {}) {
      const seg = o.seg || 6, n = path.length, pos = [], tri = [], ring = []; let side = norm(o.side || [1, 0, 0]);
      for (let i = 0; i < n; i++) {
        const t = norm(sub(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)])); let u = cross(t, cross(side, t)); if (Math.hypot(...u) < 1e-6) u = cross(t, [0, 0, 1]); u = norm(u); const v = norm(cross(t, u)); side = u;
        const r = typeof radii[i] === 'number' ? [radii[i], radii[i]] : radii[i];
        if (r[0] < 1e-6 && r[1] < 1e-6) { ring.push([pos.length / 3]); pos.push(...path[i]); continue; }
        const R = []; for (let k = 0; k < seg; k++) { const a = k / seg * Math.PI * 2, c = Math.cos(a) * r[0], s = Math.sin(a) * r[1]; R.push(pos.length / 3); pos.push(path[i][0] + u[0] * c + v[0] * s, path[i][1] + u[1] * c + v[1] * s, path[i][2] + u[2] * c + v[2] * s); } ring.push(R);
      }
      for (let i = 0; i + 1 < n; i++) { const A = ring[i], C = ring[i + 1];
        for (let k = 0; k < seg; k++) { const k1 = (k + 1) % seg;
          if (A.length > 1 && C.length > 1) tri.push(A[k], A[k1], C[k1], A[k], C[k1], C[k]); else if (A.length > 1) tri.push(A[k], A[k1], C[0]); else if (C.length > 1) tri.push(A[0], C[k1], C[k]); } }
      for (const [R, flip] of [[ring[0], 1], [ring[n - 1], 0]]) if (R.length > 1) { const c = pos.length / 3, p = flip ? path[0] : path[n - 1]; pos.push(...p); for (let k = 0; k < seg; k++) { const k1 = (k + 1) % seg; if (flip) tri.push(c, R[k1], R[k]); else tri.push(c, R[k], R[k1]); } }
      return X.add(pos, tri, { ...o, along: [path[0], path[n - 1]] });
    },
    // Boule (ellipsoïde) : c centre, r rayon ou [rx, ry, rz]
    orb(c, r, o = {}) {
      r = typeof r === 'number' ? [r, r, r] : r; const w = o.seg || 8, h = Math.max(3, (w / 2) | 0), pos = [c[0], c[1] + r[1], c[2]], tri = [];
      for (let j = 1; j < h; j++) for (let i = 0; i < w; i++) { const a = j / h * Math.PI, b = i / w * Math.PI * 2; pos.push(c[0] + Math.sin(a) * Math.cos(b) * r[0], c[1] + Math.cos(a) * r[1], c[2] + Math.sin(a) * Math.sin(b) * r[2]); }
      const bot = pos.length / 3; pos.push(c[0], c[1] - r[1], c[2]);
      for (let i = 0; i < w; i++) { const i1 = (i + 1) % w; tri.push(0, 1 + i1, 1 + i); tri.push(bot, 1 + (h - 2) * w + i, 1 + (h - 2) * w + i1);
        for (let j = 0; j < h - 2; j++) { const a = 1 + j * w + i, b = 1 + j * w + i1, d = a + w, e = b + w; tri.push(a, b, e, a, e, d); } }
      return X.add(pos, tri, o);
    },
    add(pos, tri, o = {}) { const p = { pos: Float64Array.from(pos), tri: Uint32Array.from(tri), bone: o.bone || 'Spine', bone2: o.bone2 || null, along: o.along || null, tag: o.tag || 'part', mat: o.mat || null }; orient(p); L.push(p); return p; },
    both(f) { f(1); f(-1); return X; } };
  return X;
}

function orient(p) { // triangles tournés vers l'extérieur (volume positif), normales lissées
  const { pos, tri } = p; let vol = 0;
  for (let t = 0; t < tri.length; t += 3) { const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3; vol += pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) - pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c]) + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]); }
  if (vol < 0) for (let t = 0; t < tri.length; t += 3) { const s = tri[t + 1]; tri[t + 1] = tri[t + 2]; tri[t + 2] = s; }
  p.nor = normals(pos, tri);
}

export function normals(pos, tri) {
  const nor = new Float64Array(pos.length);
  for (let t = 0; t < tri.length; t += 3) { const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3, n = cross([pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]], [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]]); for (const i of [a, b, c]) { nor[i] += n[0]; nor[i + 1] += n[1]; nor[i + 2] += n[2]; } }
  for (let i = 0; i < nor.length; i += 3) { const l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1; nor[i] /= l; nor[i + 1] /= l; nor[i + 2] /= l; }
  return nor;
}
