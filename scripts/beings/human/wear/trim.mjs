// scripts/beings/human/wear/trim.mjs — Garnitures et pièces dures : ceinture qui épouse l'habit, sangle, boucle, clous, timbre tourné,
// plaque d'ellipsoïde, corne. Tout est un maillage { pos, nor, idx, reg, ao, bone? } à faces tournées vers leurs normales.
export const V = { sub: (a, b) => a.map((v, i) => v - b[i]), add: (a, b, k = 1) => a.map((v, i) => v + b[i] * k), dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm: (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }, mix: (a, b, t) => a.map((v, i) => v + (b[i] - v) * t) };
const TAU = Math.PI * 2;
export const mesh = (bone) => {
  const M = { pos: [], nor: [], idx: [], reg: [], ao: [], bone,
    v(p, n, g, a = 0.8) { M.pos.push(...p); M.nor.push(...V.norm(n)); M.reg.push(g); M.ao.push(a); return M.reg.length - 1; },
    tri(a, b, c) { const P = (i) => M.pos.slice(i * 3, i * 3 + 3), N = (i) => M.nor.slice(i * 3, i * 3 + 3), n = V.cross(V.sub(P(b), P(a)), V.sub(P(c), P(a))); if (Math.hypot(...n) < 1e-11) return; const s = V.add(V.add(N(a), N(b)), N(c)); if (V.dot(n, s) < 0) M.idx.push(a, c, b); else M.idx.push(a, b, c); },
    quad(a, b, c, d) { M.tri(a, b, c); M.tri(a, c, d); },
    face(p, g, a = 0.8) { const n = V.norm(V.cross(V.sub(p[1], p[0]), V.sub(p[2], p[0]))), i = p.map((q) => M.v(q, n, g, a)); for (let k = 1; k + 1 < i.length; k++) M.idx.push(i[0], i[k], i[k + 1]); } };
  return M;
};
export const gradAt = (f, p, e = 0.004) => V.norm([0, 1, 2].map((k) => { const a = p.slice(), b = p.slice(); a[k] += e; b[k] -= e; return f(...a) - f(...b); }));
// rayon où le champ f vaut `out`, depuis l'axe (cx, y, cz) dans la direction a
export function reach(f, y, a, out = 0, c = [0, 0], far = 0.6) { const X = Math.sin(a), Z = Math.cos(a); let r0 = 0.02, r1 = far; for (let r = 0.02; r < far; r += 0.006) if (f(c[0] + X * r, y, c[1] + Z * r) > out) { r1 = r; break; } else r0 = r; for (let i = 0; i < 14; i++) { const r = (r0 + r1) / 2; if (f(c[0] + X * r, y, c[1] + Z * r) > out) r1 = r; else r0 = r; } return (r0 + r1) / 2; }

// Ceinture : anneau de hauteur hg posé sur f à la cote y(angle), épais de out, lèvres refermées vers l'habit.
export function girdle(f, y, hg, { out = 0.008, n = 22, reg = 3, c = [0, 0], from = 0, to = TAU, bevel = 0.25, ao = 0.78 } = {}) {
  const M = mesh(), Y = typeof y === 'function' ? y : () => y, full = to - from > TAU - 1e-3, k = full ? n : n + 1, R = [];
  for (let i = 0; i < k; i++) { const a = from + (to - from) * i / n, y0 = Y(a), d = [Math.sin(a), 0, Math.cos(a)], P = (dy, o) => { const r = reach(f, y0 + dy * hg, a, o, c); return [c[0] + d[0] * r, y0 + dy * hg, c[1] + d[2] * r]; };
    R.push([M.v(P(0.5, 0.0005), [0, 1, 0], reg, ao * 0.75), M.v(P(0.5 - bevel * 0.3, out), V.add(d, [0, 0.45, 0]), reg, ao), M.v(P(-0.5 + bevel * 0.3, out), V.add(d, [0, -0.45, 0]), reg, ao), M.v(P(-0.5, 0.0005), [0, -1, 0], reg, ao * 0.7)]); }
  for (let i = 0; i < n; i++) { const A = R[i], B = R[(i + 1) % k]; for (let j = 0; j < 3; j++) M.quad(A[j], B[j], B[j + 1], A[j + 1]); }
  return M;
}
// Sangle : suit les points donnés, projetés sur f ; largeur w, épaisseur out.
export function strap(f, pts, w, { out = 0.006, n = 8, reg = 3, ao = 0.76, wEnd = w, raw = false } = {}) {
  const M = mesh(), snap = (p, o) => { if (raw) return p; let q = p; for (let i = 0; i < 10; i++) { const d = f(...q) - o; if (Math.abs(d) < 2e-4) break; q = V.add(q, gradAt(f, q), -d); } return q; }, L = pts.length - 1, at = (t) => { const s = Math.min(L - 1e-6, t * L), i = Math.floor(s), u = s - i, P = (k) => pts[Math.max(0, Math.min(L, k))], [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)]; return a.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u ** 3)); };
  const C = Array.from({ length: n + 1 }, (_, i) => snap(at(i / n), 0)), R = [];
  C.forEach((p, i) => { const t = V.norm(V.sub(C[Math.min(n, i + 1)], C[Math.max(0, i - 1)])), g = raw ? V.norm([p[0], 0, p[2]]) : gradAt(f, p), s = V.norm(V.cross(t, g)), hw = (w + (wEnd - w) * i / n) / 2, E = [1, -1].map((k) => { const q = V.add(p, s, k * hw), e = snap(q, 0.0005), o = snap(q, out); return raw ? [q, V.add(q, g, out)] : [e, o]; });
    R.push([M.v(E[0][0], s, reg, ao * 0.7), M.v(E[0][1], V.add(g, s, 0.5), reg, ao), M.v(E[1][1], V.add(g, s, -0.5), reg, ao), M.v(E[1][0], s.map((v) => -v), reg, ao * 0.7)]); });
  for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) M.quad(R[i][j], R[i + 1][j], R[i + 1][j + 1], R[i][j + 1]);
  for (const i of [0, n]) { const d = V.norm(V.sub(C[i], C[i ? n - 1 : 1])), q = R[i].map((v) => M.v(M.pos.slice(v * 3, v * 3 + 3), d, reg, ao * 0.7)); M.quad(...q); }
  return M;
}
// Pavé orienté : centre p, normale g, haut u ; demi-tailles [largeur, hauteur, épaisseur] (boucle, clou, agrafe)
export function block(p, g, u, s, reg = 6, ao = 0.84, taper = 0.7) {
  const M = mesh(), n = V.norm(g), x = V.norm(V.cross(u, n)), y = V.cross(n, x), C = (a, b, c) => { const k = c > 0 ? taper : 1; return V.add(V.add(V.add(p, x, a * s[0] * k), y, b * s[1] * k), n, c * s[2]); };
  M.face([C(-1, -1, 1), C(1, -1, 1), C(1, 1, 1), C(-1, 1, 1)], reg, ao); for (const [a, b] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) M.face([C(...a, -1), C(...b, -1), C(...b, 1), C(...a, 1)], reg, ao * 0.92);
  return M;
}
export const on = (f, y, a, out = 0, c) => { const r = reach(f, y, a, out, c), q = [(c ? c[0] : 0) + Math.sin(a) * r, y, (c ? c[1] : 0) + Math.cos(a) * r]; return { p: q, g: gradAt(f, q) }; }; // point de l'habit à la cote y, angle a
export const buckle = (f, y, a, w = 0.02, hg = 0.022, out = 0.012) => { const o = on(f, y, a, out); return block(o.p, o.g, [0, 1, 0], [w, hg, 0.004], 6, 0.86, 0.8); };
export const studs = (f, list, r = 0.006, reg = 6) => list.map(([y, a]) => { const o = on(f, y, a, 0.001); return block(o.p, o.g, [0, 1, 0], [r, r, 0.0045], reg, 0.9, 0.35); });

// Tour : profil [[r, y, région?, dur?], …] de haut en bas ou l'inverse, aplati [sx, sz], centre c, incliné tilt (rad, vers l'avant) ; from/to :
// secteur ; wob(a, j) : rayon ajouté ; rim : épaisseur rabattue au dernier point. `dur` : arête vive.
export function lathe(prof, { n = 20, s = [1, 1], c = [0, 0, 0], tilt = 0, reg = 6, from = 0, to = TAU, wob = null, rim = 0.005, bone, ao = 0.82, dy = null } = {}) {
  const M = mesh(bone), full = to - from > TAU - 1e-3, k = full ? n : n + 1, ct = Math.cos(tilt), st = Math.sin(tilt), T = (p) => [c[0] + p[0], c[1] + p[1] * ct - p[2] * st, c[2] + p[1] * st + p[2] * ct], TN = (p) => [p[0], p[1] * ct - p[2] * st, p[1] * st + p[2] * ct];
  const L = prof.map(([r, y, g, hard]) => ({ r, y, g: g ?? reg, hard })), rows = [];
  if (rim > 0) { const e = L[L.length - 1]; e.hard = 1; L.push({ r: Math.max(0, e.r - rim), y: e.y + (L[0].y > e.y ? 1 : -1) * rim * 0.2, g: e.g }); } // bord rabattu vers l'intérieur
  for (let j = 0; j + 1 < L.length; j++) rows.push([j, j + 1]);
  const dir = (j) => { const a = L[j], b = L[j + 1], up = Math.sign(L[0].y - L[L.length - 1].y) || 1; return V.norm([(a.y - b.y) * up, (b.r - a.r) * up, 0]); }; // normale du segment (r, y)
  const ring = (j, seg) => { const p = L[j]; let q = dir(seg); if (!p.hard) { const o = seg === j ? j - 1 : j; if (o >= 0 && o + 1 < L.length) q = V.norm(V.add(q, dir(o))); }
    return Array.from({ length: k }, (_, i) => { const a = from + (to - from) * i / n, r = Math.max(0, p.r + (wob && p.r > 0.004 ? wob(a, j) : 0)), sx = Math.sin(a), cz = Math.cos(a); return M.v(T([sx * r * s[0], p.y + (dy ? dy(a, j) : 0), cz * r * s[1]]), TN([sx * q[0] / s[0], q[1], cz * q[0] / s[1]]), L[Math.min(j, seg)].g === p.g ? p.g : L[seg].g, ao * (rim > 0 && j === L.length - 1 ? 0.55 : 1)); }); };
  const keep = new Map(); for (const [j, jn] of rows) { const g = L[j].g, get = (q) => { const key = q + (L[q].hard ? '|' + j : '') + '|' + g; if (!keep.has(key)) keep.set(key, ring(q, j)); return keep.get(key); }, A = get(j), B = get(jn); for (let i = 0; i < n; i++) { const b = (i + 1) % k; M.quad(A[i], A[b], B[b], B[i]); } }
  return M;
}
// Plaque : morceau d'ellipsoïde (centre c, demi-axes r, base de repère U V W en lignes) entre deux latitudes et deux longitudes, bord rabattu.
export function plate({ c, r, frame = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], u, v, nu = 6, nv = 3, th = 0.005, reg = 6, bone, edge = null, ao = 0.82 }) {
  const M = mesh(bone), [X, Y, Z] = frame, P = (a, b, k = 0) => { const q = [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)], p = [0, 1, 2].map((i) => q[i] * (r[i] - k)), m = [0, 1, 2].map((i) => q[i] / r[i]), W = (e) => [0, 1, 2].map((i) => X[i] * e[0] + Y[i] * e[1] + Z[i] * e[2]); return { p: V.add(c, W(p)), n: W(m) }; };
  const g = [], ua = (i) => u[0] + (u[1] - u[0]) * i / nu, va = (j, i) => { const t = j / nv, e = edge ? edge(i / nu) : 0; return v[0] + (v[1] - v[0]) * t + e * t; };
  for (let j = 0; j <= nv; j++) g.push(Array.from({ length: nu + 1 }, (_, i) => { const q = P(ua(i), va(j, i)); return M.v(q.p, q.n, reg, ao); }));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) M.quad(g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]);
  const E = [...Array.from({ length: nu }, (_, i) => [0, i, 0, i + 1]), ...Array.from({ length: nv }, (_, j) => [j, nu, j + 1, nu]), ...Array.from({ length: nu }, (_, i) => [nv, nu - i, nv, nu - i - 1]), ...Array.from({ length: nv }, (_, j) => [nv - j, 0, nv - j - 1, 0])], mid = P((u[0] + u[1]) / 2, (v[0] + v[1]) / 2).p;
  for (const [j0, i0, j1, i1] of E) { const a = P(ua(i0), va(j0, i0)), b = P(ua(i1), va(j1, i1)), a2 = P(ua(i0), va(j0, i0), th).p, b2 = P(ua(i1), va(j1, i1), th).p, n = V.norm(V.sub(V.mix(a.p, b.p, 0.5), mid)), q = [a.p, b.p, b2, a2].map((p) => M.v(p, n, reg, ao * 0.8)); M.quad(...q); }
  return M;
}
// Tube effilé le long de points (corne, mèche, cordon) : rayons par point, n côtés ; ring(t) : ondulation du rayon
export function horn(pts, rs, { n = 7, reg = 10, bone, ao = 0.8, flat = 1 } = {}) {
  const M = mesh(bone), R = []; let u = null; pts.forEach((p, i) => { const t = V.norm(V.sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)])); u = V.norm(V.sub(u || V.cross(t, Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]), t.map((v) => v * V.dot(u || [0, 0, 0], t)))); const w = V.cross(t, u); R.push(Array.from({ length: n }, (_, k) => { const a = k / n * TAU, d = V.add(u.map((v) => v * Math.cos(a)), w, Math.sin(a) * flat); return M.v(V.add(p, d, rs[i]), d, reg, ao * (0.85 + 0.15 * i / pts.length)); })); });
  for (let i = 0; i + 1 < R.length; i++) for (let k = 0; k < n; k++) M.quad(R[i][k], R[i][(k + 1) % n], R[i + 1][(k + 1) % n], R[i + 1][k]);
  const e = pts.length - 1; if (rs[e] > 0.002) { const t = V.norm(V.sub(pts[e], pts[e - 1])), c = M.v(pts[e], t, reg, ao); for (let k = 0; k < n; k++) M.tri(R[e][k], R[e][(k + 1) % n], c); } return M;
}
// Nappe : place(u, v) -> point, u et v dans 0..1 ; bord rabattu de th vers le corps. Pour les capes, pans et capuches ouvertes.
export function sheet(place, { nu = 12, nv = 10, th = 0.007, reg = 7, regAt = null, ao = null, out = [0, 0, -1] } = {}) {
  const M = mesh(), e = 1e-3, N = (u, v) => { const n = V.norm(V.cross(V.sub(place(Math.min(1, u + e), v), place(Math.max(0, u - e), v)), V.sub(place(u, Math.min(1, v + e)), place(u, Math.max(0, v - e))))); return n; }, s0 = V.dot(N(0.5, 0.5), out) < 0 ? -1 : 1, nn = (u, v) => N(u, v).map((q) => q * s0), G = [], A = (u, v) => (ao ? ao(u, v) : 0.8), rg = (u, v) => (regAt ? regAt(u, v) : reg);
  const cell = new Map(), vtx = (i, j, r) => { const k = i + '_' + j + '_' + r; if (!cell.has(k)) cell.set(k, M.v(place(i / nu, j / nv), nn(i / nu, j / nv), r, A(i / nu, j / nv))); return cell.get(k); };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const r = rg((i + 0.5) / nu, (j + 0.5) / nv); M.quad(vtx(i, j, r), vtx(i + 1, j, r), vtx(i + 1, j + 1, r), vtx(i, j + 1, r)); }
  const E = [...Array.from({ length: nu }, (_, i) => [i, 0, i + 1, 0]), ...Array.from({ length: nv }, (_, j) => [nu, j, nu, j + 1]), ...Array.from({ length: nu }, (_, i) => [i + 1, nv, i, nv]), ...Array.from({ length: nv }, (_, j) => [0, j + 1, 0, j])], mid = place(0.5, 0.5);
  for (const [i0, j0, i1, j1] of E) { const u0 = i0 / nu, v0 = j0 / nv, u1 = i1 / nu, v1 = j1 / nv, a = place(u0, v0), b = place(u1, v1), a2 = V.add(a, nn(u0, v0), -th), b2 = V.add(b, nn(u1, v1), -th), n = V.norm(V.sub(V.mix(a, b, 0.5), mid)), r = rg(Math.max(0, Math.min(1, (u0 + u1) / 2)), Math.max(0, Math.min(1, (v0 + v1) / 2))), q = [a, b, b2, a2].map((p) => M.v(p, n, r, 0.6)); M.quad(...q); }
  return M;
}
export const merge = (...L) => L.flat(Infinity).filter(Boolean);
