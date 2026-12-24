// scripts/decor/house_kit.mjs — Outils communs des bâtiments : boîte des murs de 5,76 x 5,76 m centrée (la pièce EST la parcelle de
// 3 x 3 cases), murs en anneau de 0,28 m, porte au milieu de +Z, deux matières (murs ; toit seul dans roof_detachable, origine au
// centre à hauteur de rive). Les pièces sont dessinées sur la façade +Z (u le long du mur, y, z vers le dehors) puis tournées sur les
// quatre côtés (lacet). Lu par houses, homes, crafts et public.mjs.
import { THREE, box, cyl, cone, tris } from './kit.mjs';

export const W = 2.88, T = 0.28, DW = 0.5, DH = 2.05, PI = Math.PI, SIDES = [0, PI / 2, PI, -PI / 2]; // façade +Z, flanc +X, fond -Z, flanc -X
export const C = { stone: 0x4a463e, ashlar: 0x5d584c, pale: 0x6e6657, plaster: 0x6a604f, daub: 0x726550, timber: 0x2e2015, oak: 0x56351e, board: 0x4b3a27, grey: 0x4a4438, pane: 0x14110d,
  iron: 0x23252a, thatch: 0x5e4c2e, straw: 0x75633a, slate: 0x34373e, shingle: 0x4e4026, tile: 0x5e3a2a, reed: 0x5b583c, moss: 0x38421f, soot: 0x0d0b09 };
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const lerp = (a, b, t) => add(a, mul(sub(b, a), t)), unit = (a) => mul(a, 1 / (Math.hypot(...a) || 1));
export const tint = (c, k) => new THREE.Color(c).multiplyScalar(k), mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);

// Face plane convexe en éventail, tournée vers le haut ('up') ou à l'opposé du point ref : plus d'erreur de sens.
export function face(P, ref = 'up') {
  let n = [0, 0, 0]; const c = mul(P.reduce(add), 1 / P.length), out = [];
  for (let i = 0; i < P.length; i++) n = add(n, cross(P[i], P[(i + 1) % P.length]));
  const Q = (ref === 'up' ? n[1] > 0 : dot(n, sub(c, ref)) > 0) ? P : [...P].reverse();
  for (let i = 1; i < Q.length - 1; i++) if (Math.hypot(...cross(sub(Q[i], Q[0]), sub(Q[i + 1], Q[0]))) > 1e-7) out.push([Q[0], Q[i], Q[i + 1]]);
  return out;
}
// Boîte entre deux coins, sans les faces cachées : skip parmi L R (x), D U (y), B F (z ; B = contre le mur).
export function bx(x0, x1, y0, y1, z0, z1, skip = '') {
  const p = (i) => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0], out = [];
  for (const [k, a, b, c, d] of [['F', 4, 5, 7, 6], ['B', 1, 0, 2, 3], ['R', 5, 1, 3, 7], ['L', 0, 4, 6, 2], ['U', 2, 6, 7, 3], ['D', 0, 1, 5, 4]]) if (!skip.includes(k)) out.push([p(a), p(b), p(c)], [p(a), p(c), p(d)]);
  return out;
}
// Barre (section t x w) ou perche ronde entre deux points : étais, échelles, potences, pilotis.
export function lay(g, p0, p1) { const d = new THREE.Vector3(...sub(p1, p0)); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(...lerp(p0, p1, 0.5)); return g; }
export const bar = (p0, p1, t, w = t) => lay(box(w, Math.hypot(...sub(p1, p0)), t), p0, p1), pole = (p0, p1, r0, r1 = r0, s = 6, open = true) => lay(cyl(r1, r0, Math.hypot(...sub(p1, p0)), s, open), p0, p1);

export function mk(m, MAT, ROOF, H) { // outils d'un modèle : P pose dans les murs, R dans le toit (nœud roof_detachable, origine à la rive)
  m.node('roof_detachable', [0, H, 0]);
  const put = (mat, node) => (g, col, yaw = 0, o = {}) => m.put(Array.isArray(g) ? tris(g) : g, mat, col, { jit: 0.05, rot: [0, yaw, 0], node, ...o });
  const K = { m, H, P: put(MAT), R: put(ROOF, 'roof_detachable'), r: (a, b) => m.r(a, b) }; K.X = (roof) => (roof ? K.R : K.P); return K;
}
export function shell(K, o) { // anneau de murs épais de T sur soubassement saillant (son dessus est la première marche), façade ouverte à la porte
  const { fh = 0.55, fp = 0.08, cf = C.stone, cw, y1 = K.H, zw = W } = o;
  SIDES.forEach((yaw, i) => {
    const L = i & 1 ? W : W - T, e = i & 1 ? fp : 0; // les flancs ferment les angles
    for (const [u0, u1] of i ? [[-L, L]] : [[-L, -DW], [DW, L]]) {
      K.P(bx(u0 - e, u1 + e, 0, fh, W - T, W + fp, 'D'), tint(cf, K.r(0.9, 1.1)), yaw, { jit: 0.08 });
      K.P(bx(u0, u1, fh, y1, W - T, zw, 'D'), tint(cw, K.r(0.95, 1.05)), yaw, { jit: 0.025 });
    }
  });
  K.P(bx(-DW, DW, DH, y1, W - T, zw, ''), cw, 0, { jit: 0.025 });
}
export function band(K, y0, y1, d, col, o = {}) { // ceinture saillante (lisse, sablière, bandeau, corniche) : un rebord où poser le pied, sur les quatre côtés
  const { gap = DW + 0.14, only = null, z = W } = o;
  SIDES.forEach((yaw, i) => {
    if (only && !only.includes(i)) return; const L = i & 1 ? W + d : W;
    for (const [u0, u1] of !i && y0 < DH ? [[-L, -gap], [gap, L]] : [[-L, L]]) K.P(bx(u0, u1, y0, y1, z, z + d, 'B'), tint(col, K.r(0.92, 1.08)), yaw);
  });
}
export const posts = (K, y0, y1, w, d, col) => { for (const yaw of SIDES) K.P(bx(W + d - w, W + d, y0, y1, W + d - w, W + d, 'DU'), tint(col, K.r(0.9, 1.1)), yaw); }; // poteaux corniers
export const stud = (K, yaw, u, y0, y1, col, o = {}) => K.X(o.roof)(bx(u - (o.w || 0.14) / 2, u + (o.w || 0.14) / 2, y0, y1, o.z || W, (o.z || W) + (o.d || 0.05), 'BDU'), col, yaw); // potelet
export function brace(K, yaw, u0, y0, u1, y1, col, o = {}) { // écharpe : pièce oblique plaquée au mur
  const { w = 0.13, d = 0.05, z = W, roof } = o, L = Math.hypot(u1 - u0, y1 - y0), nx = (-(y1 - y0) / L) * w / 2, ny = ((u1 - u0) / L) * w / 2, Z = z + d, mid = [(u0 + u1) / 2, (y0 + y1) / 2, z];
  const a = [u0 + nx, y0 + ny], b = [u0 - nx, y0 - ny], c = [u1 - nx, y1 - ny], e = [u1 + nx, y1 + ny], p = (q, zz) => [q[0], q[1], zz];
  K.X(roof)([...face([p(a, Z), p(b, Z), p(c, Z), p(e, Z)], mid), ...face([p(a, z), p(a, Z), p(e, Z), p(e, z)], mid), ...face([p(b, z), p(b, Z), p(c, Z), p(c, z)], mid)], col, yaw);
}
export function win(K, yaw, u, o = {}) { // fenêtre : carreau sombre, appui saillant (prise), croisée, volets ouverts ou jambages
  const { y = 1.15, w = 0.6, h = 0.6, z = W, sh = C.board, fr = C.timber, sill = fr, jamb = null, roof, head = 0, bars = 1 } = o, X = K.X(roof), a = u - w / 2, b = u + w / 2;
  X(bx(a, b, y, y + h, z, z + 0.02, 'BLRUD'), C.pane, yaw, { jit: 0.03 });
  X(bx(a - 0.09, b + 0.09, y - 0.1, y, z, z + 0.1, 'B'), sill, yaw);
  if (bars) { X(bx(u - 0.022, u + 0.022, y, y + h, z, z + 0.04, 'BUD'), fr, yaw); X(bx(a, b, y + h * 0.56, y + h * 0.56 + 0.04, z, z + 0.035, 'BLR'), fr, yaw); }
  if (head) X(bx(a - 0.09, b + 0.09, y + h, y + h + head, z, z + 0.07, 'B'), sill, yaw);
  if (jamb) for (const s of [-1, 1]) X(bx(s < 0 ? a - 0.09 : b, s < 0 ? a : b + 0.09, y, y + h, z, z + 0.05, 'BUD'), jamb, yaw);
  if (sh) for (const s of [-1, 1]) X(bx(s < 0 ? a - w / 2 - 0.03 : b, s < 0 ? a : b + w / 2 + 0.03, y - 0.02, y + h + 0.02, z, z + 0.045, 'B'), tint(sh, K.r(0.85, 1.15)), yaw, { jit: 0.1 });
}
export function door(K, o = {}) { // vantail fermé en retrait dans l'ouverture, pentures, montants, linteau saillant (prise à 2,2 m), seuil bas
  const { col = C.oak, fr = C.timber, step = C.stone, lint = 0.1, jw = 0.14, z = W } = o;
  K.P(bx(-DW, DW, 0, DH, W - 0.2, W - 0.12, 'BD'), col, 0, { jit: 0.1 });
  for (const y of [0.42, 1.52]) K.P(bx(-DW + 0.03, DW - 0.28, y, y + 0.08, W - 0.12, W - 0.1, 'B'), C.iron);
  K.P(bx(DW - 0.2, DW - 0.13, 0.98, 1.1, W - 0.12, W - 0.07, 'B'), C.iron);
  for (const s of [-1, 1]) K.P(bx(s < 0 ? -DW - jw : DW, s < 0 ? -DW : DW + jw, 0, DH, W - 0.12, z + 0.06, 'BD'), tint(fr, K.r(0.9, 1.1)));
  K.P(bx(-DW - jw - 0.06, DW + jw + 0.06, DH, DH + 0.15, W - 0.12, z + lint, 'B'), fr);
  K.P(bx(-0.8, 0.8, 0, 0.11, W, W + 0.42, 'BD'), tint(step, 1.15));
  K.m.sock('door', [0, 0, W], 180);
}
// Pan de toit en rangs qui se recouvrent : bas (A, B) vers haut (D, C), chaque rang relevé de st sur le précédent, rive épaisse de th.
// Pan de toit : chaque rang est relevé de st ; à partir du deuxième, la contremarche est VERTICALE (vue d'en haut elle ne scintille plus).
// row : pas des rangs le long de la pente (limites sur des multiples de row) ; sag : faîte affaissé de sag au milieu, le long de l'axe du faîte.
export function pan(K, col, A, B, C2, D, o = {}) {
  const { th = 0.12, yaw = 0, jit = 0.07, dark = 0.12, row = 0, sag = 0, nx = 2 } = o, st = Math.min(0.06, Math.max(0.045, o.st ?? 0.045)); let N = unit(cross(sub(B, A), sub(D, A))); if (N[1] < 0) N = mul(N, -1);
  const up = mul(N, st), far = lerp(D, C2, 0.5), drop = [0, st / Math.max(N[1], 0.3), 0];
  const Ls = Math.hypot(...sub(D, A)); let ts;
  if (row > 0) { ts = [0]; for (let k = 1; k * row < Ls - row * 0.45; k++) ts.push(k * row / Ls); ts.push(1); } else ts = Array.from({ length: (o.n || 6) + 1 }, (_, i) => i / (o.n || 6));
  const ax = Math.abs(B[0] - A[0]) >= Math.abs(B[2] - A[2]) ? 0 : 2, xs = [A[ax], B[ax], C2[ax], D[ax]], xc = (Math.min(...xs) + Math.max(...xs)) / 2, hx = Math.max(0.01, (Math.max(...xs) - Math.min(...xs)) / 2);
  const seg = sag ? nx : 1;
  for (let j = 0; j < seg; j++) {
    const u0 = j / seg, u1 = (j + 1) / seg;
    const a0 = lerp(A, B, u0), b0 = lerp(A, B, u1), c0 = lerp(D, C2, u1), d0 = lerp(D, C2, u0);
    const dn = (P, t) => sag ? [P[0], P[1] - sag * (1 - ((P[ax] - xc) / hx) ** 2) * t, P[2]] : P; // l'affaissement croît vers le faîte
    for (let i = 0; i < ts.length - 1; i++) {
      const t0 = ts[i], t1 = ts[i + 1];
      const a = dn(lerp(a0, d0, t0), t0), b = dn(lerp(b0, c0, t0), t0), d = dn(lerp(a0, d0, t1), t1), c = dn(lerp(b0, c0, t1), t1), a1 = add(a, up), b1 = add(b, up);
      const lo = i ? [sub(a1, drop), sub(b1, drop)] : !th ? [a, b] : [[a[0], a[1] - th, a[2]], [b[0], b[1] - th, b[2]]];
      K.R([...face([a1, b1, c, d]), ...face([lo[0], lo[1], b1, a1], far)], tint(col, K.r(1 - jit, 1 + jit) * (1 - dark + dark * t1)), yaw, { jit: 0.03 });
    }
  }
}
export function roll(K, P0, P1, r, col, yaw = 0, o = {}) { // boudin de faîtage ou d'arêtier le long d'une arête
  const u = unit(sub(P1, P0)), s = unit(cross(u, [0, 1, 0])), v = cross(s, u), q = (P, k, h) => add(add(P, mul(s, k * r)), mul(v, h * r)), mid = add(lerp(P0, P1, 0.5), mul(v, -r));
  K.X(!o.main)([...face([q(P0, -1, -0.3), q(P1, -1, -0.3), q(P1, 0, 1), q(P0, 0, 1)], mid), ...face([q(P0, 1, -0.3), q(P1, 1, -0.3), q(P1, 0, 1), q(P0, 0, 1)], mid),
    ...face([q(P0, -1, -0.3), q(P0, 1, -0.3), q(P0, 0, 1)], P1), ...face([q(P1, -1, -0.3), q(P1, 1, -0.3), q(P1, 0, 1)], P0)], col, yaw, { jit: 0.06 });
}
export function gableRoof(K, col, o) { // deux pans, faîte le long de X (repère tourné de yaw) : rives à ±S, pignons de -X1 à X0
  const { ye, yr, S, X0, X1 = X0, yaw = 0, rc = col, rr = 0.11, seg = 1 } = o;
  const sg = o.sag || 0, ns = sg ? Math.max(seg, 3) : seg, xm = (X0 + X1) / 2, xmid = (X0 - X1) / 2, mid = (x) => sg * Math.max(0, 1 - ((x - xmid) / xm) ** 2);
  for (const s of [1, -1]) pan(K, col, [-X1, ye, s * S], [X0, ye, s * S], [X0, yr, 0], [-X1, yr, 0], o);
  for (let i = 0; i < ns; i++) { const a = -X1 - 0.03 + (X0 + X1 + 0.06) * i / ns, b = -X1 - 0.03 + (X0 + X1 + 0.06) * (i + 1) / ns - (ns > 1 ? 0.03 : 0); roll(K, [a, yr + 0.03 - mid(a), 0], [b, yr + 0.03 - mid(b), 0], rr * (i & 1 ? 0.9 : 1), tint(rc, K.r(0.9, 1.1)), yaw); }
}
export function rake(K, yaw, u0, y0, u1, y1, z, col, o = {}) { // planche de rive le long d'un rampant de pignon
  const { w = 0.2, t = 0.07, up = 0.07 } = o, a = [u0, y0 + up, z], b = [u1, y1 + up, z];
  K.R([...face([a, b, [u1, y1 + up - w, z], [u0, y0 + up - w, z]], [(u0 + u1) / 2, (y0 + y1) / 2, z - 1]), ...face([a, b, [u1, y1 + up, z - t], [u0, y0 + up, z - t]])], col, yaw);
}
export const gable = (K, yaw, pts, z, col, o = {}) => K.X(!o.main)(face(pts.map((p) => [p[0], p[1], z]), [0, pts[0][1], z - 1]), col, yaw, { jit: 0.03 }); // pan de mur au-dessus de la sablière
// Plaque de mousse : polygone irrégulier de 7 ou 8 points, posé à 1,5 cm du toit (y = hauteur du toit en (x, z)).
export function mossPatch(K, cx, cz, rx, rz, ys, col = C.moss) {
  const n = K.r(0, 1) < 0.5 ? 7 : 8, P = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * 2 * PI + K.r(-0.2, 0.2), k = K.r(0.72, 1.15), x = cx + Math.cos(a) * rx * k, z = cz + Math.sin(a) * rz * k; P.push([x, ys(x, z) + 0.015, z]); }
  K.R(face(P), col, 0, { jit: 0.12 });
}
export function chimney(K, x, z, y0, y1, w, d, col, o = {}) { // souche de cheminée (dans le toit), couronnement, mitres
  const { pots = 0, cap = 0.07, pc = C.tile } = o;
  K.R(bx(x - w / 2, x + w / 2, y0, y1, z - d / 2, z + d / 2, 'DU'), col, 0, { jit: 0.12 });
  if (pots) K.R(bx(x - w / 2 - cap, x + w / 2 + cap, y1, y1 + 0.1, z - d / 2 - cap, z + d / 2 + cap), tint(col, 1.18));
  else { // vrai conduit creux : couronnement en rebord de 12 cm, quatre faces intérieures en suie sur 25 cm
    const x0 = x - w / 2 - cap, x1 = x + w / 2 + cap, z0 = z - d / 2 - cap, z1 = z + d / 2 + cap, rb = 0.12, hx0 = x0 + rb, hx1 = x1 - rb, hz0 = z0 + rb, hz1 = z1 - rb, yc = y1 + 0.1, yi = yc - 0.25, cc = tint(col, 1.18);
    K.R([...bx(x0, x1, y1, yc, z0, hz0, 'DB'), ...bx(x0, x1, y1, yc, hz1, z1, 'DB'), ...bx(x0, hx0, y1, yc, hz0, hz1, 'DBLR'), ...bx(hx1, x1, y1, yc, hz0, hz1, 'DBLR')], cc);
    const q = (P) => face(P, [x, (yi + yc) / 2, z]);
    K.R([...q([[hx0, yi, hz0], [hx1, yi, hz0], [hx1, yc, hz0], [hx0, yc, hz0]]), ...q([[hx1, yi, hz1], [hx0, yi, hz1], [hx0, yc, hz1], [hx1, yc, hz1]]),
      ...q([[hx0, yi, hz1], [hx0, yi, hz0], [hx0, yc, hz0], [hx0, yc, hz1]]), ...q([[hx1, yi, hz0], [hx1, yi, hz1], [hx1, yc, hz1], [hx1, yc, hz0]]),
      ], C.soot, 0, { jit: 0 });
  }
  for (let i = 0; i < pots; i++) { const px = x + (i - (pots - 1) / 2) * w * 0.55; K.R(bx(px - 0.1, px + 0.1, y1 + 0.1, y1 + 0.38, z - 0.1, z + 0.1, 'DU'), tint(pc, K.r(0.9, 1.1))); K.R(bx(px - 0.1, px + 0.1, y1, y1 + 0.35, z - 0.1, z + 0.1, 'DBFLR'), C.soot, 0, { jit: 0 }); }
}
// Lucarne à deux pans posée sur le pan de toit y = ys(z) (repère tourné de yaw), face à zf.
export function dormer(K, yaw, u, zf, ys, tp, o) {
  const { w = 0.9, h = 0.7, p = 0.9, ov = 0.1, cw, cr, y0 = ys(zf), fr = C.timber, wo = {} } = o, hw = w / 2, yd = ys(zf) + h, ydr = yd + hw * p, yl = yd - ov * p, zr = zf - (ydr - ys(zf)) / tp, ze = zf - (yl - ys(zf)) / tp, zc = zf - h / tp, zo = zf + 0.14;
  for (const s of [-1, 1]) {
    const e = u + s * (hw + ov);
    K.R([...face([[e, yl, zo], [e, yl, ze], [u, ydr, zr], [u, ydr, zo]]), ...face([[e, yl, zo], [u, ydr, zo], [u, ydr - 0.1, zo], [e, yl - 0.1, zo]], [u, yd, zf - 1])], tint(cr, K.r(0.9, 1.05)), yaw);
    K.R(face([[u + s * hw, ys(zf), zf], [u + s * hw, yd, zf], [u + s * hw, yd, zc]], [u, yd, zf - 0.3]), tint(cw, 0.85), yaw);
  }
  gable(K, yaw, [[u - hw, y0], [u + hw, y0], [u + hw, yd], [u, ydr - 0.04], [u - hw, yd]], zf, cw);
  win(K, yaw, u, { y: y0 + (yd - y0) * 0.3, w: w * 0.5, h: (yd - y0) * 0.62, z: zf, roof: 1, sh: null, fr, ...wo });
}
// Toit à quatre pans : rives à ±S (X) et ±Sz (Z), faîte de demi-longueur xr le long de X (0 : pavillon), arêtiers en boudin.
export function hipRoof(K, col, o) {
  const { ye, yr, S, Sz = S, xr = 0, rc = tint(col, 1.2), rr = 0.09 } = o;
  for (const yaw of [0, PI]) {
    pan(K, col, [-S, ye, Sz], [S, ye, Sz], [xr, yr, 0], [-xr, yr, 0], { ...o, yaw }); pan(K, col, [S, ye, Sz], [S, ye, -Sz], [xr, yr, 0], [xr, yr, 0], { ...o, yaw });
    for (const s of [-1, 1]) roll(K, [S + 0.02, ye + 0.03, s * (Sz + 0.02)], [xr, yr + 0.04, 0], rr, rc, yaw);
  }
  if (xr) roll(K, [-xr - 0.05, yr + 0.04, 0], [xr + 0.05, yr + 0.04, 0], rr * 1.1, rc);
}
export const battens = (K, yaw, y0, y1, wins, col, o = {}) => { for (let u = -2.4; u < 2.45; u += o.st || 0.48) if (!wins.some((q) => Math.abs(q - u) < (o.clear || 0.68))) stud(K, yaw, u, y0, typeof y1 === 'function' ? y1(u) : y1, tint(col, K.r(0.7, 0.92)), { w: 0.075, d: 0.035, ...o }); }; // couvre-joints d'un mur de planches
export const stones = (K, yaw, L, col, o = {}) => { for (const [u, y] of L) K.X(o.roof)(bx(u - 0.13, u + 0.13, y - 0.13, y, o.z || W, (o.z || W) + 0.07, 'B'), tint(col, K.r(0.8, 1.15)), yaw, { jit: 0.1 }); }; // boutisses : pierres qui sortent du mur (prises)
export const quoins = (K, y0, y1, col) => { for (const yaw of SIDES) for (let i = 0, y = y0; y + 0.3 < y1; i++, y += 0.47) { const a = i & 1 ? 0.56 : 0.3, b = i & 1 ? 0.3 : 0.56; K.P(bx(W + 0.04 - a, W + 0.04, y, Math.min(y1, y + 0.45), W + 0.04 - b, W + 0.04, 'DLB'), tint(col, K.r(0.88, 1.08)), yaw, { jit: 0.08 }); } }; // chaînes d'angle harpées
export function merlons(K, y0, h, z, col, o = {}) { // crénelage des quatre côtés : merlons de w, créneaux entre ; o.main : dans les murs
  const { w = 0.62, t = 0.3, n = 5 } = o, L = z, st = (2 * L - w) / (n - 1);
  for (const yaw of SIDES) for (let i = 0; i < n - 1; i++) { const u = -L + w / 2 + i * st; K.X(!o.main)(bx(u - w / 2, u + w / 2, y0, y0 + h * K.r(0.92, 1.05), z - t, z, 'D'), tint(col, K.r(0.88, 1.12)), yaw, { jit: 0.07 }); }
}
export function sign(K, u, y, col, o = {}) { // potence et enseigne perpendiculaire à la façade (au-dessus des têtes)
  K.P(bx(u - 0.03, u + 0.03, y + 0.55, y + 0.61, W, W + 0.86, 'B'), C.iron); K.P(bar([u, y + 0.2, W + 0.02], [u, y + 0.56, W + 0.4], 0.04), C.iron);
  K.P(bx(u - 0.035, u + 0.035, y, y + 0.48, W + 0.24, W + 0.8), col); if (o.mark) K.P(bx(u - 0.045, u + 0.045, y + 0.14, y + 0.34, W + 0.4, W + 0.64), o.mark, 0, { jit: 0 });
}
const archPts = (u, y, w, h, kind, n = 6) => { const r = w / 2, P = [[u - r, y], [u + r, y]], ys = y + h - (kind === 2 ? w * 0.85 : r); // plein cintre (1) ou arc brisé (2)
  if (kind === 2) { for (let i = 0; i <= n / 2; i++) { const a = (i / (n / 2)) * 1.05; P.push([u - r + w * Math.cos(a), ys + w * Math.sin(a) * 0.98]); } for (let i = n / 2 - 1; i >= 0; i--) { const a = (i / (n / 2)) * 1.05; P.push([u + r - w * Math.cos(a), ys + w * Math.sin(a) * 0.98]); } } else for (let i = 0; i <= n; i++) { const a = (i / n) * PI; P.push([u + r * Math.cos(a), ys + r * Math.sin(a)]); }
  return P; };
export function arch(K, yaw, u, y, w, h, o = {}) { // baie cintrée plaquée : encadrement, vitre (ou vantail), meneau, appui saillant (prise)
  const { kind = 1, z = W, glass = C.pane, fr = C.pale, sill = fr, b = 0.12, roof, mul: mu = 1, bars = 0, d = 0.05 } = o, X = K.X(roof), P = archPts(u, y - (sill ? 0 : 0.0), w + 2 * b, h + b, kind), mid = [u, y + h / 2, z - 1];
  X(face(P.map((p) => [...p, z + d]), mid), fr, yaw, { jit: 0.05 }); for (let i = 1; i < P.length - 1; i++) X(face([[...P[i], z], [...P[i + 1], z], [...P[i + 1], z + d], [...P[i], z + d]], [u, y + h / 2, z + d / 2]), tint(fr, 0.85), yaw);
  X(face([[...P[0], z], [...P.at(-1), z], [...P.at(-1), z + d], [...P[0], z + d]], [u, y + h / 2, z + d / 2]), tint(fr, 0.85), yaw);
  X(face(archPts(u, y, w, h, kind).map((p) => [...p, z + d + 0.012]), mid), glass, yaw, { jit: 0.05 });
  if (mu) X(bx(u - 0.03, u + 0.03, y, y + h - w * 0.2, z + d, z + d + 0.035, 'BUD'), tint(fr, 0.8), yaw);
  for (let i = 0; i < bars; i++) { const x = u - w / 2 + ((i + 0.5) * w) / bars; X(bx(x - 0.022, x + 0.022, y, y + h - (Math.abs(x - u) / w) * w * 0.6, z + d, z + d + 0.04, 'BUD'), C.iron, yaw); }
  if (sill) X(bx(u - w / 2 - b - 0.06, u + w / 2 + b + 0.06, y - 0.12, y, z, z + 0.11, 'B'), sill, yaw);
}
export const drum = (K, x, z, r0, y0, r1, y1, n, col, o = {}) => K.X(o.roof)(cyl(r1, r0, y1 - y0, n, true), col, 0, { at: [x, (y0 + y1) / 2, z], rot: [0, PI / n, 0], jit: 0.06, ...o }); // fût à n pans, ouvert aux bouts
export const spire = (K, x, z, r, y0, y1, n, col, o = {}) => K.X(!o.main)(cone(r, y1 - y0, n), col, 0, { at: [x, (y0 + y1) / 2, z], rot: [0, PI / n, 0], jit: 0.05, ...o }); // flèche, poivrière
export const wing = (K, yaws, H, ys, yr, cw, tb, X, S, ye, o = {}) => { for (const yaw of yaws) { gable(K, yaw, [[-W, H], [W, H], [W, ys(W) - 0.03], [0, yr - 0.06], [-W, ys(W) - 0.03]], W, tint(cw, 0.96)); K.R(bx(-W, W, H - 0.02, H + 0.1, W, W + 0.07, 'B'), tb, yaw); for (const s of [-1, 1]) rake(K, yaw, s * (S + 0.03), ye, 0, yr, X, tb, { w: o.w || 0.18 }); } }; // deux pignons et leurs rives
