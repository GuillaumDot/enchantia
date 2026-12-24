// scripts/decor/trees.mjs — Arbres : douze individus, chacun sa silhouette. Le bois est plein (fût, pied évasé qui reste sous le
// rayon d'une case à la plus grande échelle du jeu, charpentières au-dessus de 1,9 m), le feuillage est en cartes de l'atlas (souple :
// on passe dessous et au travers, rien sous 1,9 m sauf le rideau du saule). On grimpe par deux échelles de prises opposées (chicots de
// branches cassées, loupes à dessus plat, consoles de champignons) tous les 0,5 à 0,6 m jusqu'à la fourche, où sock_perch dit où se tenir.
// Matières : une écorce « bark_* » + « leaves_mat » (nœud « leaves », bouge au vent). Teintes : écorces sombres, feuillage ombré par dessous.
import { THREE, tris } from './kit.mjs';

const TAU = 6.2832, lerp = (a, b, t) => a + (b - a) * t, cl = (v) => Math.round(Math.max(0, Math.min(255, v)));
const hexOf = (r, g, b) => (cl(r) << 16) | (cl(g) << 8) | cl(b), mul = (hex, k) => hexOf(((hex >> 16) & 255) * k, ((hex >> 8) & 255) * k, (hex & 255) * k);

// Tube à anneaux : pts [x, y, z, rayon], n pans. flat : anneaux à plat (fût : pied exactement à Y = 0) ; rad(a, i, j) : facteur du rayon
// (empattement, contreforts, bosses) ; tip : finit en pointe sur le dernier point ; cap : bout fermé à plat ; spin : vrille par anneau.
function tube(pts, n, o = {}) {
  const C = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])), L = C.length - 1, P = [], I = [], u = new THREE.Vector3(1, 0, 0), w = new THREE.Vector3(0, 0, 1), t = new THREE.Vector3();
  for (let i = 0; i <= L; i++) {
    if (o.tip && i === L) { P.push(C[i].x, C[i].y, C[i].z); break; }
    if (!o.flat) { t.copy(C[Math.min(L, i + 1)]).sub(C[Math.max(0, i - 1)]).normalize(); if (!i) { if (Math.abs(t.y) > 0.9) u.set(1, 0, 0); else u.set(0, 1, 0); } u.addScaledVector(t, -u.dot(t)).normalize(); w.crossVectors(u, t); }
    for (let j = 0; j < n; j++) { const a = (j / n) * TAU + (o.a0 || 0) + (o.spin || 0) * i, r = pts[i][3] * (o.rad ? o.rad(a, i, j) : 1), ca = Math.cos(a) * r, sa = Math.sin(a) * r; P.push(C[i].x + u.x * ca + w.x * sa, C[i].y + u.y * ca + w.y * sa, C[i].z + u.z * ca + w.z * sa); }
  }
  for (let i = 0; i < L; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + ((j + 1) % n); if (o.tip && i === L - 1) I.push(a, L * n, b); else I.push(a, a + n, b, b, a + n, b + n); }
  if (o.cap) for (let j = 1; j < n - 1; j++) I.push(L * n, L * n + j + 1, L * n + j);
  if (o.plug) for (let j = 1; j < n - 1; j++) I.push(o.plug * n, o.plug * n + j + 1, o.plug * n + j); // section pleine cachée dans le fût : la mesure d'emprise voit un tronc plein, pas un anneau
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
function shell(T, q) { // triangles libres tournés vers le dehors d'un point intérieur q
  return tris(T.map(([a, b, c]) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const d = (uy * vz - uz * vy) * ((a[0] + b[0] + c[0]) / 3 - q[0]) + (uz * vx - ux * vz) * ((a[1] + b[1] + c[1]) / 3 - q[1]) + (ux * vy - uy * vx) * ((a[2] + b[2] + c[2]) / 3 - q[2]); return d < 0 ? [a, c, b] : [a, b, c]; }));
}
function at(T, y) { // centre et rayon du fût à la hauteur y
  let i = 1; while (i < T.length - 1 && y > T[i][1]) i++;
  const a = T[i - 1], b = T[i], t = Math.max(0, Math.min(1, (y - a[1]) / (b[1] - a[1]))); return [0, 1, 2, 3].map((k) => lerp(a[k], b[k], t));
}
const last = (m, node = m.key) => m.nodes.get(node).parts.at(-1);
function paint(p, fn) { // reteinte par triangle : fn(x, y, z du centre, n° du triangle) -> facteur ou [r, v, b]
  for (let v = 0, k = 0; v < p.P.length; v += 9, k++) {
    const f = fn((p.P[v] + p.P[v + 3] + p.P[v + 6]) / 3, (p.P[v + 1] + p.P[v + 4] + p.P[v + 7]) / 3, (p.P[v + 2] + p.P[v + 5] + p.P[v + 8]) / 3, k); if (f == null) continue;
    for (let j = 0; j < 9; j++) p.C[v + j] = Math.min(1, p.C[v + j] * (f.length ? f[j % 3] : f));
  }
}
// Fût : anneaux à plat, pied évasé en L lobes (les racines plongent sur place, rien ne traîne au sol), dessus fermé = fourche où se tenir.
function bole(m, mat, col, T, n, o = {}) {
  const { L = 0, F = [], ph = 0, wob = 0.05, spin = 0, cap = true, tip = false, ao = 0.36, jit = 0.1 } = o, W = T.map(() => Array.from({ length: n }, () => 1 + m.r(-wob, wob)));
  m.put(tube(T, n, { flat: true, spin, cap, tip, plug: 1, rad: (a, i, j) => (1 + (F[i] || 0) * (0.5 + 0.5 * Math.cos(L * (j / n) * TAU + ph))) * (i ? W[i][j] : 1) }), mat, col, { smooth: true, ao, jit });
  const p = last(m);
  if (o.facet) { const cx = T.map((q) => q[0]), cz = T.map((q) => q[2]); paint(p, (x, y, z) => { // lot 4.3 : un pan sur trois plus clair, un sur trois plus sombre ; mousse côté -Z sous 80 cm
    let i = 1; while (i < T.length - 1 && y > T[i][1]) i++; const t = Math.max(0, Math.min(1, (y - T[i - 1][1]) / ((T[i][1] - T[i - 1][1]) || 1))), ox = lerp(cx[i - 1], cx[i], t), oz = lerp(cz[i - 1], cz[i], t);
    const a = (Math.atan2(z - oz, x - ox) - (o.spin || 0) * t + TAU * 2) % TAU, f = [1.13, 0.87, 1][Math.floor(a / TAU * n + 1e-6) % 3];
    if (o.moss && y < 0.8 && z - oz < -0.03) { const u = 0.7 * (1 - y / 0.8) * (0.6 + 0.4 * Math.abs(Math.sin(x * 23 + y * 9))); return [f * (1 - 0.35 * u), f * (1 + 0.12 * u), f * (1 - 0.3 * u)]; }
    return f; }); }
  return p;
}
function bough(m, mat, col, pts, n = 4, o = {}) { m.put(tube(pts, n, { tip: !o.cap, cap: !!o.cap, a0: 0.5 }), mat, col, { smooth: true, ao: 0, jit: 0.1 }); return pts.at(-1); } // charpentière, branche, éclat
// Chicot : moignon de branche cassée, relevé, au bout déchiqueté et clair ; son dessus est à la hauteur c[1] (prise de pied et de main).
function stub(m, mat, col, c, a, len = 0.2, th = 0.055, n = 4) {
  const dx = Math.cos(a), dz = Math.sin(a), r = c[3], up = m.r(0.18, 0.42), t = th * m.r(0.9, 1.15), y = c[1] - t, R = Array.from({ length: n }, () => m.r(0.72, 1.12));
  m.put(tube([[c[0] + dx * (r - 0.07), y - len * up - 0.03, c[2] + dz * (r - 0.07), t * 1.35], [c[0] + dx * (r + len), y, c[2] + dz * (r + len), t]], n, { cap: true, a0: m.r(0, TAU), rad: (q, i, j) => (i ? R[j] : 1) }), mat, col, { ao: 0, jit: 0.14 });
  paint(last(m), (x, yy, z, k) => (k >= n * 2 ? 1.55 : null)); // la cassure montre le bois clair
}
// Loupe ou console (champignon du bois mort) : coin à dessus plat collé au fût, dessus à la hauteur c[1].
function knot(m, mat, col, c, a, out = 0.14, wide = 0.26, tall = 0.2, top = 1.2) {
  const d = [Math.cos(a), Math.sin(a)], r = c[3], y = c[1], q = (ro, so, yy) => [c[0] + d[0] * ro - d[1] * so, yy, c[2] + d[1] * ro + d[0] * so];
  const A = q(r - 0.07, wide / 2, y), B = q(r - 0.07, -wide / 2, y), C = q(r + out, wide * 0.3, y - 0.012), D = q(r + out, -wide * 0.24, y - 0.012), E = q(r - 0.04, 0, y - tall), G = q(r + out * 0.62, wide * 0.03, y - tall * 0.42);
  m.put(shell([[A, C, D], [A, D, B], [C, G, D], [A, E, G], [A, G, C], [D, G, E], [D, E, B]], q(r - 0.05, 0, y - tall * 0.25)), mat, col, { ao: 0, jit: 0.12 });
  paint(last(m), (x, yy, z, k) => (k < 2 ? top : null));
}
// Échelle de prises : [hauteur du dessus, angle autour du fût, 's' chicot | 'k' loupe, saillie].
function holds(m, mat, T, list, o = {}) {
  const { col = 0x2c2015, kcol = col, n = 4, th = 0.055, top = 1.2 } = o;
  for (const [y, a, kind = 's', len] of list) { const c = at(T, y); if (kind === 's') stub(m, mat, col, c, a, len || 0.2, th, n); else knot(m, mat, kcol, c, a, len || 0.14, (len || 0.14) * 1.9, (len || 0.14) * 1.5, top); }
}
// Carte de feuillage posée par ses axes R (largeur) et U (hauteur, haut de l'image), remontée s'il le faut pour que rien ne pende sous
// `floor` (on passe sous l'arbre sans rien traverser), normales en boule autour de c0 (le houppier s'éclaire comme un volume).
const STRAND = (k) => [k / 12, 0.5, (k + 1) / 12, 1]; // un des trois brins de la case 8 (rameau pendant, barbe de mousse)
function cardB(m, cell, p, R, U, size, col, c0, floor = 1.93, uv = null) {
  m.leaf(cell, [0, 0, 0], size, [0, 0, 0], col); const q = last(m, 'leaves'); let lo = 1e9;
  if (uv) q.U.set([uv[0], uv[3], uv[2], uv[3], uv[2], uv[1], uv[0], uv[3], uv[2], uv[1], uv[0], uv[1]]); // une part de la case seulement
  for (let i = 0; i < q.P.length; i += 3) { const x = q.P[i], y = q.P[i + 1]; q.P[i] = p[0] + R[0] * x + U[0] * y; q.P[i + 1] = p[1] + R[1] * x + U[1] * y; q.P[i + 2] = p[2] + R[2] * x + U[2] * y; lo = Math.min(lo, q.P[i + 1]); }
  for (let i = 0, dy = Math.max(0, floor - lo); i < q.P.length; i += 3) { q.P[i + 1] += dy; const d = [q.P[i] - c0[0], q.P[i + 1] - c0[1] + 0.6, q.P[i + 2] - c0[2]], l = Math.hypot(d[0], d[1], d[2]) || 1; q.N[i] = d[0] / l; q.N[i + 1] = d[1] / l; q.N[i + 2] = d[2] / l; }
}
// Bouquet : cartes couchées sur une boule aplatie, tournées vers le dehors (dessus à plat = plein vu de haut, flancs debout = silhouette),
// sombres dessous et claires dessus. span [bas, haut] du houppier entier règle l'ombre ; tint [r, v, b] la nuance de l'individu.
function puff(m, c0, c, R, n, cells, o = {}) {
  const { flat = 0.72, lo = -0.42, tint = [1, 1, 1], floor = 1.93, span = [c[1] - R, c[1] + R], dark = 0.45 } = o, ph = m.r(0, TAU);
  const M = MASS; if (M) n = Math.max(3, Math.round(n * M._n));
  const size = (o.size ?? 1.2) * (M ? M._g : 1); if (M) { const C = M._C; c = [C[0] + (c[0] - C[0]) * M._k, c[1], C[2] + (c[2] - C[2]) * M._k]; }
  for (let k = 0; k < n; k++) {
    const yk = 1 - ((k + 0.5) / n) * (1 - lo), rr = Math.sqrt(1 - yk * yk), a = k * 2.39996 + ph, q = R * m.r(0.62, 0.97), p = [c[0] + Math.cos(a) * rr * q, c[1] + yk * q * flat, c[2] + Math.sin(a) * rr * q];
    const s = Math.min(1.6, R * size * m.r(0.82, 1.2)), el = Math.asin(yk) * m.r(0.7, 1) + m.r(-0.2, 0.2), yaw = a + m.r(-0.45, 0.45), ce = Math.cos(el), se = Math.sin(el), ro = m.r(0, TAU), cr = Math.cos(ro), sr = Math.sin(ro);
    const N = [Math.cos(yaw) * ce, se, Math.sin(yaw) * ce], X = [-Math.sin(yaw), 0, Math.cos(yaw)], Y = [N[1] * X[2] - N[2] * X[1], N[2] * X[0] - N[0] * X[2], N[0] * X[1] - N[1] * X[0]]; // carte tangente, tournée au hasard dans son plan
    const h = Math.max(0, Math.min(1, (p[1] - span[0]) / (span[1] - span[0]))), g = (dark + (1 - dark) * (0.35 * (0.5 + 0.5 * yk) + 0.65 * h)) * m.r(0.9, 1.06) * 255;
    cardB(m, cells[(m.rnd() * cells.length) | 0], p, [X[0] * cr + Y[0] * sr, X[1] * cr + Y[1] * sr, X[2] * cr + Y[2] * sr], [Y[0] * cr - X[0] * sr, Y[1] * cr - X[1] * sr, Y[2] * cr - X[2] * sr], [s, s], hexOf(g * tint[0] * m.r(0.95, 1.05), g * tint[1], g * tint[2] * m.r(0.93, 1.05)), c0, floor);
  }
}
// Lot 4.3 : masses de feuillage — bouquets écartés de leur centre C (facteur k), cartes un peu plus grandes (gross) pour garder la couverture.
const mass = (C, k = 1.16, gross = 1.0, nn = 1) => ({ _k: k, _g: gross, _C: C, _n: nn }); // nn : part des cartes gardée (budget de triangles)
let MASS = null;
// Lot 4.3 : rameaux nus dans le houppier, au-dessus de 2,5 m (caches l'ete, prets pour l'hiver). 3 triangles chacun.
const bareTwigs = (m, mat, col, c, n, R, y0, y1, ph = 0.3) => { for (let k = 0; k < n; k++) { const a = ph + k * 2.39996, r0 = R * (0.15 + 0.25 * ((k * 3) % 4) / 3), y = Math.max(2.55, y0 + (y1 - y0) * ((k * 5) % n) / n), L = R * (0.45 + 0.2 * ((k * 7) % 3) / 2), up = 0.25 + 0.3 * ((k * 2) % 3) / 2;
  const A = [c[0] + Math.cos(a) * r0, y, c[2] + Math.sin(a) * r0], B = [c[0] + Math.cos(a) * (r0 + L), y + L * up, c[2] + Math.sin(a) * (r0 + L)]; twig(m, mat, col, A, B, 0.03); } };
const twig = (m, mat, col, a, b, r = 0.035) => m.put(tube([[...a, r], [...b, 0]], 3, { tip: true }), mat, col, { smooth: true, ao: 0 }); // rameau nu en pointe

// Étage de résineux : k palmes d'aiguilles en étoile autour du fût (pendantes si droop > 0, relevées sinon), autant de palmes sur chant
// entre elles pour le profil, et des branches pleines courtes dessous (on s'y tient). Rien sous 1,93 m.
function tier(m, mat, col, c0, c, R, k, o = {}) {
  let { droop = 0.35, ph = 0, tint = [1, 1, 1], g0 = 215, miss = 0, spokes = 3, sr = 0.04, fins = k } = o;
  k = Math.max(2, Math.round(k * 0.75)); fins = Math.max(2, Math.round(fins * 0.75)); // lot 4.3 : un quart de palmes en moins (cases plus pleines)
  for (let i = 0; i < k + fins; i++) { if (m.rnd() < miss) continue;
    const fin = i >= k, a = ph + ((fin ? i - k + 0.5 : i) / (fin ? fins : k)) * TAU + m.r(-0.14, 0.14), L = R * m.r(0.86, 1.1) * (fin ? 0.92 : 1), d = droop + m.r(-0.08, 0.08) + (fin ? 0.12 : 0), s = Math.sin(a), q = Math.cos(a), cd = Math.cos(d), sd = Math.sin(d);
    const U = [s * cd, -sd, q * cd], g = g0 * (fin ? 0.78 : 1) * m.r(0.86, 1.06);
    cardB(m, 9, [c[0] + U[0] * L * 0.47, c[1] + U[1] * L * 0.47 - (fin ? 0.06 : 0), c[2] + U[2] * L * 0.47], fin ? [s * sd, cd, q * sd] : [q, 0, -s], U, [L * (fin ? 0.78 : 1), L], hexOf(g * tint[0], g * tint[1], g * tint[2]), c0); }
  for (let i = 0; i < spokes; i++) { const a = ph + 0.4 + (i / spokes) * TAU, L = R * 0.55; twig(m, mat, col, [c[0] + Math.sin(a) * 0.03, c[1] - 0.06, c[2] + Math.cos(a) * 0.03], [c[0] + Math.sin(a) * L, c[1] - 0.04 - L * Math.sin(droop) * 0.6, c[2] + Math.cos(a) * L], sr); }
}
const OAK = 0x5a4532, OAKD = 0x40301f, PINE = 0x50402f, PINED = 0x3f3226; // lot 4.3 : troncs lisibles
function pine(m, T, n, F, stubs, perch, tiers, o = {}) { // résineux : fût droit, chicots morts en verticilles dessous, étages vivants dessus
  const p = bole(m, 'bark_pine', PINE, T, n, { facet: true, ao: 0.15, moss: true, L: 3, F, wob: 0.03, cap: false, tip: true, ao: 0.4 }), end = T.at(-1), c0 = [0, tiers[0][0] - 1.3, 0], tint = o.tint || [1, 1, 1];
  paint(p, (x, y) => (y > perch[1] - 0.7 ? [1.32, 1.06, 0.92] : null)); // haut du fût : écorce plus rousse
  holds(m, 'bark_pine', T, stubs, { col: PINED, n: 3, th: o.th || 0.045 });
  tiers.forEach(([y, R, k], i) => { const c = at(T, y); tier(m, 'bark_pine', PINED, c0, [c[0], y, c[2]], R, k, { ...o, ph: i * 0.83 + (o.ph0 || 0), g0: lerp(o.g0 || 150, o.g1 || 232, i / (tiers.length - 1)), spokes: i ? o.spokes ?? 3 : 5, sr: i ? 0.035 : 0.05 }); });
  for (let i = 0; i < 3; i++) { const a = i * 1.05 + 0.3, s = o.spire || 0.75; cardB(m, 9, [end[0], end[1] - s * 0.42, end[2]], [Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [s * 0.75, s * 1.3], hexOf(236 * tint[0], 240 * tint[1], 232 * tint[2]), c0); } // flèche
  m.sock('perch', perch);
}

export const MODELS = {
  // Chêne large : fût droit, cinq charpentières en éventail, houppier rond et bosselé. On monte par les chicots (+X) et les loupes (-X).
  tree_oak_01: { spec: { fit: [1.16, 1.16], h: [5.8, 6.7], tris: 770, nodes: ['leaves'], socks: ['perch'] }, build(m) { MASS = mass([0, 4.4, 0], 1.14, 1.0, 0.75);
    const T = [[0, 0, 0, 0.42], [0, 0.14, 0, 0.38], [0.01, 0.45, 0, 0.345], [0.02, 1, 0.01, 0.31], [0, 1.7, 0.02, 0.29], [-0.02, 2.25, 0, 0.31], [0, 2.62, 0, 0.38]], c0 = [0, 4.4, 0], sp = [3, 6.1];
    bole(m, 'bark_oak', OAK, T, 10, { facet: true, ao: 0.15, moss: true, L: 5, F: [0.38, 0.2, 0.06] });
    holds(m, 'bark_oak', T, [[0.5, 0.15], [1.05, -0.2], [1.6, 0.2], [2.15, -0.1], [0.35, 3.3, 'k', 0.15], [0.9, 2.95], [1.45, 3.4, 'k'], [2, 3], [2.5, 3.3, 'k'], [1.25, 1.6, 'k'], [1.9, 4.7]], { col: OAKD });
    for (let k = 0; k < 5; k++) { const a = 0.5 + k * 1.257 + m.r(-0.15, 0.15), d = [Math.cos(a), Math.sin(a)], e = [Math.cos(a + 0.5), Math.sin(a + 0.5)], h = [0.25, -0.2, 0.1, -0.3, 0.2][k], R = [1.0, 0.85, 1.05, 0.8, 0.95][k];
      bough(m, 'bark_oak', mul(OAK, 0.94), [[d[0] * 0.14, 2.48, d[1] * 0.14, 0.17], [d[0] * 0.6, 3.1, d[1] * 0.6, 0.13], [e[0] * 1.1, 3.6 + h, e[1] * 1.1, 0.085], [e[0] * 1.45, 4.0 + h, e[1] * 1.45, 0]], 5);
      twig(m, 'bark_oak', OAKD, [d[0] * 0.6, 3.1, d[1] * 0.6], [Math.cos(a - 0.6) * 1.15, 3.6, Math.sin(a - 0.6) * 1.15], 0.05);
      puff(m, c0, [e[0] * 1.42, 4.05 + h, e[1] * 1.42], R, Math.round(R * 25), [0, 0, 0, 4, 4, 2], { span: sp }); }
    bough(m, 'bark_oak', mul(OAK, 0.94), [[0, 2.5, 0, 0.17], [0.1, 3.5, 0.08, 0.12], [0.2, 4.4, 0.05, 0.07], [0.15, 5.2, 0.1, 0]], 5);
    puff(m, c0, [0.15, 5.15, 0.1], 1.15, 34, [0, 0, 4, 0, 2], { span: sp, flat: 0.78 }); puff(m, c0, [-0.5, 4.5, -0.45], 0.8, 14, [0, 4, 0], { span: sp });
    bareTwigs(m, 'bark_oak', OAKD, [0, 4.3, 0], 10, 1.9, 3.6, 5.2);
    m.sock('perch', [0, 2.64, 0]);
MASS = null; } },
  // Chêne penché : le fût part de côté, deux grosses charpentières en V, houppier en deux masses décalées (l'une rousse). On monte par les
  // chicots des deux flancs (+Z, -Z) et l'on marche sur le dos du fût.
  tree_oak_02: { spec: { fit: [1.16, 1.16], h: [6.1, 7], tris: 724, nodes: ['leaves'], socks: ['perch'] }, build(m) { MASS = mass([0.4, 4.7, 0], 1.14, 1.0, 0.75);
    const T = [[0, 0, 0, 0.42], [0.01, 0.14, 0, 0.37], [0.04, 0.5, 0, 0.33], [0.11, 1, 0, 0.3], [0.24, 1.75, 0.02, 0.275], [0.38, 2.35, 0.03, 0.285], [0.5, 2.8, 0.03, 0.35]], c0 = [0.4, 4.7, 0], sp = [3.2, 6.5], B = mul(OAK, 0.95);
    bole(m, 'bark_oak', OAK, T, 9, { facet: true, ao: 0.15, moss: true, L: 3, F: [0.36, 0.2, 0.06], ph: 3.1416, wob: 0.04 });
    holds(m, 'bark_oak', T, [[0.5, 1.45], [1.05, 1.7], [1.6, 1.5], [2.15, 1.65], [2.65, 1.55, 'k'], [0.3, -1.5, 'k', 0.15], [0.8, -1.7], [1.35, -1.45], [1.9, -1.6], [2.45, -1.5, 'k'], [0.75, 3.14, 'k'], [1.55, 3.1, 'k'], [2.25, 3.2, 'k']], { col: OAKD });
    bough(m, 'bark_oak', B, [[0.55, 2.68, 0.03, 0.2], [0.95, 3.5, 0.08, 0.15], [1.35, 4.2, 0, 0.1], [1.6, 4.75, -0.05, 0]], 5);
    bough(m, 'bark_oak', B, [[0.42, 2.68, 0.03, 0.17], [-0.1, 3.5, -0.05, 0.13], [-0.6, 4.1, 0.05, 0.08], [-0.9, 4.5, 0.1, 0]], 5);
    bough(m, 'bark_oak', B, [[0.5, 2.7, 0.1, 0.12], [0.65, 3.35, 0.6, 0.08], [0.8, 3.9, 1.1, 0]], 4);
    bough(m, 'bark_oak', B, [[0.5, 2.7, -0.05, 0.12], [0.5, 3.4, -0.6, 0.08], [0.4, 3.95, -1.1, 0]], 4);
    twig(m, 'bark_oak', OAKD, [0.95, 3.5, 0.08], [1.4, 3.75, 0.7], 0.05); twig(m, 'bark_oak', OAKD, [-0.1, 3.5, -0.05], [-0.5, 3.7, -0.8], 0.05); twig(m, 'bark_oak', OAKD, [1.35, 4.2, 0], [1.85, 4.35, -0.5], 0.045);
    puff(m, c0, [1.42, 4.9, 0], 1.25, 44, [0, 0, 4, 0, 4, 2], { span: sp });
    puff(m, c0, [-0.82, 4.6, 0.1], 1.02, 30, [2, 4, 0, 0, 0], { span: sp });
    puff(m, c0, [0.8, 4.15, 1.2], 0.85, 19, [0, 4, 0, 2], { span: sp }); puff(m, c0, [0.4, 4.15, -1.2], 0.85, 19, [0, 4, 4, 0], { span: sp });
    puff(m, c0, [0.4, 5.6, 0], 0.95, 22, [0, 0, 2, 4], { span: sp, flat: 0.8 });
    bareTwigs(m, 'bark_oak', OAKD, [0.4, 4.6, 0], 10, 1.9, 3.3, 5.4, 1.1);
    m.sock('perch', [0.5, 2.82, 0.03]);
MASS = null; } },
  // Vieux chêne trapu : fût énorme et creux, fourche basse, quatre charpentières à l'horizontale, houppier sombre, large et plat d'où
  // dépassent deux têtes mortes blanchies (cime de cerf). On monte par de grosses loupes et des chicots sur trois côtés.
  tree_oak_03: { spec: { fit: [1.16, 1.16], h: [5.9, 6.7], tris: 809, nodes: ['leaves'], socks: ['perch'] }, build(m) { MASS = mass([0, 3.9, 0], 1.12, 1.0, 0.75);
    const T = [[0, 0, 0, 0.47], [0, 0.15, 0, 0.44], [0, 0.5, 0, 0.4], [0.01, 1, 0, 0.38], [0, 1.6, 0.01, 0.375], [0, 2, 0, 0.41], [0, 2.3, 0, 0.47]], c0 = [0, 3.9, 0], sp = [2.9, 5.1], B = mul(OAK, 0.82), G = 0x6b645a, lt = [0.9, 0.94, 0.88];
    const p = bole(m, 'bark_oak', mul(OAK, 0.88), T, 10, { facet: true, ao: 0.15, moss: true, L: 5, F: [0.22, 0.12, 0.04], wob: 0.025 });
    paint(p, (x, y, z, k) => (k === 2 * (2 * 10 + 2) || k === 2 * (2 * 10 + 2) + 1 || k === 2 * (3 * 10 + 2) ? 0.2 : y < 0.6 && z < 0 ? [0.85, 1.05, 0.8] : null)); // le creux (pan sombre, en ogive) ; pied moussu au nord
    holds(m, 'bark_oak', T, [[0.5, 0.1, 'k', 0.14], [1, -0.15, 's', 0.14], [1.5, 0.2, 'k', 0.14], [2, 0, 's', 0.14], [0.4, 3.3, 'k', 0.14], [0.9, 3, 's', 0.14], [1.4, 3.3, 'k', 0.14], [1.9, 3.1, 's', 0.14], [0.7, -1.5, 'k', 0.14], [1.3, -1.65, 'k', 0.14], [1.85, -1.5, 's', 0.14]], { col: mul(OAKD, 0.9), th: 0.065 });
    for (let k = 0; k < 4; k++) { const a = 0.4 + k * 1.55 + m.r(-0.12, 0.12), d = [Math.cos(a), Math.sin(a)], e = [Math.cos(a + 0.35), Math.sin(a + 0.35)];
      bough(m, 'bark_oak', B, [[d[0] * 0.2, 2.2, d[1] * 0.2, 0.2], [d[0] * 0.75, 2.85, d[1] * 0.75, 0.15], [e[0] * 1.25, 3.25, e[1] * 1.25, 0.1], [e[0] * 1.6, 3.55, e[1] * 1.6, 0]], 5);
      puff(m, c0, [e[0] * 1.42, 3.75, e[1] * 1.42], 0.95, 26, [4, 4, 0, 4, 0], { span: sp, flat: 0.58, tint: lt }); }
    bough(m, 'bark_oak', G, [[0, 2.3, 0, 0.19], [0.12, 3.5, 0.05, 0.14], [0.3, 4.8, 0, 0.085], [0.6, 6.25, -0.1, 0]], 5); // têtes mortes
    bough(m, 'bark_oak', G, [[0.2, 4.1, 0.03, 0.085], [-0.25, 5.1, 0.15, 0.05], [-0.6, 5.95, 0.3, 0]], 4); twig(m, 'bark_oak', G, [0.38, 5.2, -0.03], [1.0, 5.75, -0.4], 0.05); twig(m, 'bark_oak', G, [-0.25, 5.1, 0.15], [-0.1, 5.7, 0.7], 0.04);
    bough(m, 'bark_oak', B, [[-0.3, 2.02, 0.2, 0.11], [-0.72, 2.2, 0.5, 0.09]], 5, { cap: true }); // moignon d'une charpentière tombée
    puff(m, c0, [0, 4.25, 0], 1.3, 42, [4, 0, 4, 4, 0], { span: sp, flat: 0.52, tint: lt });
    bareTwigs(m, 'bark_oak', OAKD, [0, 3.9, 0], 10, 1.8, 3.4, 4.6, 2.0);
    m.sock('perch', [0, 2.32, 0]);
MASS = null; } },
  // Bouleau en cépée : deux fûts blancs sur une même butte de racines noires, marques sombres, houppier clair et léger. On monte entre les
  // deux fûts, un pied sur chacun : loupes noires sur leurs flancs extérieurs, puis l'enfourchure de la grosse branche.
  tree_birch_01: { spec: { fit: [1.16, 1.16], h: [6.2, 7], tris: 631, nodes: ['leaves'], socks: ['perch'] }, build(m) { MASS = mass([0, 4.6, 0], 1.1, 1.0, 0.75);
    const W = 0xbcb9ad, K = 0x26221f, c0 = [0, 4.6, 0], sp = [2.6, 6.6], cells = [2, 2, 2, 0, 2, 4];
    const A = [[-0.07, 0.15, 0.02, 0.15], [-0.12, 0.6, 0.02, 0.135], [-0.2, 1.3, 0, 0.125], [-0.27, 2, -0.02, 0.115], [-0.33, 2.9, 0, 0.1], [-0.36, 3.9, 0.04, 0.08], [-0.33, 4.9, 0.06, 0.055], [-0.28, 5.8, 0.05, 0.03], [-0.26, 6.3, 0.05, 0]];
    const Bs = [[0.08, 0.15, -0.02, 0.125], [0.14, 0.6, -0.03, 0.11], [0.24, 1.3, -0.02, 0.1], [0.33, 2, 0, 0.09], [0.45, 2.9, 0.03, 0.075], [0.6, 3.8, 0.05, 0.055], [0.72, 4.7, 0.04, 0.03], [0.78, 5.3, 0.03, 0]];
    bole(m, 'bark_birch', K, [[0, 0, 0, 0.36], [0, 0.13, 0, 0.3], [0, 0.32, 0, 0.2]], 8, { L: 4, F: [0.3, 0.15], jit: 0.14 });
    for (const [S, n] of [[A, 6], [Bs, 5]]) { m.put(tube(S, n, { tip: true }), 'bark_birch', W, { smooth: true, ao: 0.5, jit: 0.07 }); paint(last(m), (x, y) => (y < 0.55 ? 0.4 : y > 4.6 ? [0.7, 0.62, 0.55] : null)); // pied noirci, cime en brindilles brunes
      for (let y = 0.75 + m.r(0, 0.2); y < S.at(-1)[1] - 1.6; y += m.r(0.42, 0.7)) { const c = at(S, y), a = m.r(0, TAU), r = c[3] + 0.012, w = m.r(0.45, 0.8), h = m.r(0.05, 0.085), q = (da, dy) => [c[0] + Math.cos(a + da) * r, y + dy, c[2] + Math.sin(a + da) * r]; // marques noires en chevron
        m.put(tris([[q(-w, -h), q(0, h * 1.6), q(0, h * 0.4)], [q(0, h * 0.4), q(0, h * 1.6), q(w, -h)]]), 'bark_birch', K, { ao: 0, jit: 0.1 }); } }
    holds(m, 'bark_birch', A, [[0.5, 3.14, 'k', 0.13], [1.05, 3.3, 'k', 0.13], [1.6, 3, 'k', 0.13], [2.15, 3.2, 'k', 0.13], [1.3, 1.4, 'k', 0.11]], { kcol: K, top: 1.6 });
    holds(m, 'bark_birch', Bs, [[0.55, 0, 'k', 0.13], [1.1, 0.15, 'k', 0.13], [1.65, -0.15, 'k', 0.13], [2.2, 0.1, 'k', 0.13], [0.85, -1.5, 'k', 0.11]], { kcol: K, top: 1.6 });
    bough(m, 'bark_birch', mul(W, 0.8), [[-0.31, 2.5, 0, 0.075], [-0.6, 3.15, 0.1, 0.05], [-0.75, 3.85, 0.15, 0]], 4);
    bough(m, 'bark_birch', mul(W, 0.8), [[0.4, 2.55, 0.02, 0.06], [0.7, 3.1, -0.2, 0.04], [0.85, 3.6, -0.35, 0]], 3);
    bough(m, 'bark_birch', mul(W, 0.7), [[-0.35, 3.6, 0.03, 0.05], [-0.1, 4.2, -0.35, 0.03], [0.0, 4.7, -0.55, 0]], 3);
    for (const [x, y, z, R, n] of [[-0.36, 3.45, 0.05, 0.55, 11], [-0.5, 4.3, 0.1, 0.64, 13], [-0.3, 5.15, 0.05, 0.6, 12], [-0.27, 5.95, 0.05, 0.5, 11], [-0.75, 3.8, 0.15, 0.46, 9], [0.0, 4.7, -0.55, 0.45, 8], [0.5, 3.3, 0.03, 0.5, 10], [0.64, 4.1, 0.05, 0.58, 12], [0.76, 4.95, 0.04, 0.52, 11], [0.85, 3.6, -0.35, 0.42, 8]])
      puff(m, c0, [x, y, z], R, n, cells, { span: sp, flat: 0.95, size: 1.3, dark: 0.45 });
    for (let k = 0; k < 9; k++) { const a = k * 0.7 + 0.2, r = 0.4 + (k % 3) * 0.18; cardB(m, 8, [Math.cos(a) * r - 0.05 + (k % 2) * 0.35, 3.0 + (k % 4) * 0.45, Math.sin(a) * r * 0.8], [Math.cos(a + 1.2), 0, Math.sin(a + 1.2)], [0, 1, 0], [0.42, 0.95], hexOf(196, 214, 180), c0); } // rameaux pendants
    bough(m, 'bark_birch', mul(W, 0.75), [[-0.31, 2.25, 0, 0.08], [0.03, 2.3, 0.03, 0.085], [0.42, 2.34, 0, 0.055]], 5); // branche couchée entre les deux fûts : on s'y tient, une main à chacun
    bareTwigs(m, 'bark_birch', 0x6a5a4c, [-0.1, 4.6, 0], 10, 1.3, 3.4, 5.6, 0.6);
    m.sock('perch', [0.03, 2.38, 0.03]);
MASS = null; } },
  // Saule têtard : fût court et gros, tête noueuse d'où partent sept bras en arc, dôme de feuilles et rideau de rameaux pendants (souple,
  // on le traverse). On monte par les loupes du fût et l'on se tient sur la tête, à l'abri du rideau.
  tree_willow_01: { spec: { fit: [1.48, 1.48], h: [5, 5.9], tris: 700, nodes: ['leaves'], socks: ['perch'] }, build(m) { MASS = mass([0, 3.6, 0], 1.08, 1.0, 0.75);
    const T = [[0, 0, 0, 0.52], [0, 0.15, 0, 0.47], [0.02, 0.5, 0, 0.44], [0.03, 1, 0.02, 0.43], [0, 1.6, 0.02, 0.45], [-0.02, 2.05, 0, 0.5], [0, 2.35, 0, 0.56]], BK = 0x4a4230, c0 = [0, 3.6, 0], sp = [3.2, 5.2];
    const p = bole(m, 'bark_willow', BK, T, 10, { facet: true, ao: 0.15, moss: true, L: 5, F: [0.36, 0.2, 0.05], wob: 0.06, jit: 0.13 }); paint(p, (x, y, z, k) => ((k >> 1) % 2 ? 0.86 : null)); // écorce crevassée : un pan sur deux plus sombre
    holds(m, 'bark_willow', T, [[0.45, 0.1, 'k', 0.17], [0.95, -0.15], [1.45, 0.15, 'k', 0.17], [1.95, 0], [0.55, 3.25], [1.05, 3, 'k', 0.17], [1.55, 3.3], [2.05, 3.1, 'k', 0.16], [0.7, 1.6, 'k', 0.17], [1.3, 1.45, 'k', 0.17], [1.9, 1.7, 'k', 0.16]], { col: mul(BK, 0.8), th: 0.06 });
    for (let k = 0; k < 7; k++) { const a = 0.2 + k * 0.898 + m.r(-0.12, 0.12), d = [Math.cos(a), Math.sin(a)], h = m.r(-0.15, 0.15);
      bough(m, 'bark_willow', mul(BK, 1.1), [[d[0] * 0.3, 2.3, d[1] * 0.3, 0.13], [d[0] * 0.8, 3.3 + h, d[1] * 0.8, 0.095], [d[0] * 1.35, 3.9 + h, d[1] * 1.35, 0.055], [d[0] * 1.8, 3.8 + h, d[1] * 1.8, 0]], 4);
      puff(m, c0, [d[0] * 1.45, 4.0 + h, d[1] * 1.45], 0.85, 10, [0, 0, 2, 4], { span: sp, flat: 0.55, lo: -0.1 });
      for (let j = 0; j < 3; j++) { const b = a + [0, 0.42, -0.4, 0.1][j] + m.r(-0.1, 0.1), rr = [2.02, 1.85, 1.7, 1.3][j] * m.r(0.94, 1.06), hh = [2.5, 2.9, 2.1, 2.3][j] * m.r(0.8, 1.15), yaw = b + (j === 3 ? 1.5708 : m.r(-0.5, 0.5)), v = [205, 222, 190, 160][j] * m.r(0.88, 1.06), top = 4.05 + h - (rr - 1.3) * 0.25;
        cardB(m, 0, [Math.cos(b) * (rr + 0.12), top - hh / 2, Math.sin(b) * (rr + 0.12)], [-Math.sin(yaw), 0, Math.cos(yaw)], [-Math.cos(b) * 0.1, 0.995, -Math.sin(b) * 0.1], [1.05, hh], hexOf(v * 0.94, v, v * 0.88), c0, 0.85); } } // rideau : rameaux de longueurs inégales, évasés vers le bas
    bough(m, 'bark_willow', mul(BK, 1.1), [[-0.34, 2.28, -0.1, 0.12], [-0.2, 3.4, 0, 0.08], [0, 4.3, 0, 0]], 4);
    puff(m, c0, [0, 4.3, 0], 1.45, 34, [0, 2, 0, 0, 4], { span: sp, flat: 0.5, lo: -0.05 });
    bareTwigs(m, 'bark_willow', mul(BK, 1.1), [0, 3.8, 0], 10, 1.7, 3.4, 4.6, 1.7);
    m.sock('perch', [0, 2.37, 0]);
MASS = null; } },
  // Pin adulte : large pyramide aux étages pendants. Dessous, le fût nu porte ses chicots morts en verticilles : on y grimpe comme à une
  // échelle jusqu'au premier étage vivant, où cinq branches portent le grimpeur contre le fût.
  tree_pine: { spec: { fit: [1.08, 1.08], h: [4.1, 4.7], tris: 599, nodes: ['leaves'], socks: ['perch'] }, build(m) {
    pine(m, [[0, 0, 0, 0.26], [0, 0.13, 0, 0.215], [0, 0.4, 0, 0.185], [0.01, 1, 0, 0.17], [0, 1.9, 0.01, 0.15], [0, 2.9, 0, 0.11], [0, 3.8, 0, 0.06], [0, 4.45, 0, 0]], 6, [0.3, 0.12],
      [[0.5, 0.1, 's', 0.24], [1, -0.2, 's', 0.22], [1.5, 0.2, 's', 0.22], [2, -0.05, 's', 0.2], [0.5, 3.3, 's', 0.22], [1, 3, 's', 0.24], [1.5, 3.35, 's', 0.2], [2, 3.1, 's', 0.2], [0.75, 1.5, 's', 0.2], [1.3, -1.7, 's', 0.2]],
      [0.17, 2.36, 0.04], [[2.4, 1.3, 9], [2.75, 1.14, 9], [3.1, 0.97, 8], [3.42, 0.8, 8], [3.72, 0.62, 7], [3.98, 0.45, 6], [4.2, 0.3, 5]], { droop: 0.34, tint: [0.8, 0.92, 0.9] });
  } },
  // Vieux pin : haut fût nu aux nombreux chicots, une branche morte, houppier étroit et troué tout en haut, branches lasses, cime qui penche.
  // On grimpe les verticilles de chicots (cinq par côté) jusqu'au premier étage vivant.
  tree_pine_02: { spec: { fit: [1.08, 1.08], h: [5.7, 6.4], tris: 689, nodes: ['leaves'], socks: ['perch'] }, build(m) {
    const T = [[0, 0, 0, 0.3], [0, 0.13, 0, 0.25], [0, 0.45, 0, 0.215], [0.01, 1, 0, 0.2], [0.02, 2, 0, 0.18], [0, 3.2, 0.02, 0.145], [-0.03, 4.4, 0.02, 0.1], [0.0, 5.3, 0, 0.05], [0.12, 5.95, 0.02, 0]];
    pine(m, T, 6, [0.3, 0.12],
      [[0.5, 0.15, 's', 0.25], [1.05, -0.1, 's', 0.24], [1.6, 0.2, 's', 0.22], [2.15, -0.2, 's', 0.22], [2.65, 0.1, 's', 0.2], [0.5, 3.0, 's', 0.24], [1.05, 3.3, 's', 0.25], [1.6, 3.05, 's', 0.22], [2.15, 3.3, 's', 0.22], [2.65, 3.1, 's', 0.2], [0.8, 1.6, 's', 0.2], [1.85, -1.5, 's', 0.2], [2.4, 1.4, 's', 0.2]],
      [0.17, 3.12, 0.03], [[3.2, 1.05, 8], [3.6, 1.0, 8], [4.0, 0.92, 8], [4.4, 0.8, 7], [4.78, 0.66, 7], [5.12, 0.52, 6], [5.42, 0.38, 5], [5.66, 0.26, 4]], { droop: 0.62, miss: 0.14, tint: [0.7, 0.86, 0.84], g0: 140, g1: 220, th: 0.05, spire: 0.6 });
    bough(m, 'bark_pine', 0x4a433a, [[-0.1, 2.72, -0.1, 0.06], [-0.5, 2.9, -0.45, 0.04], [-0.8, 2.82, -0.75, 0]], 3); twig(m, 'bark_pine', 0x4a433a, [-0.5, 2.9, -0.45], [-0.45, 3.2, -0.85], 0.03); // branche morte
  } },
  // Jeune pin : perche fine, branches relevées, houppier court d'un vert plus clair. Fût mince mais prises quand même : petits chicots en
  // verticilles tous les demi-mètres.
  tree_pine_03: { spec: { fit: [0.9, 0.9], h: [3.1, 3.7], tris: 431, nodes: ['leaves'], socks: ['perch'] }, build(m) {
    pine(m, [[0, 0, 0, 0.17], [0, 0.13, 0, 0.14], [0, 0.45, 0, 0.12], [0, 1, 0.01, 0.11], [0.01, 1.9, 0, 0.095], [0, 2.7, 0, 0.06], [0, 3.3, 0, 0]], 6, [0.25, 0.1],
      [[0.5, 0, 's', 0.2], [1, 0.2, 's', 0.2], [1.5, -0.15, 's', 0.19], [1.95, 0.1, 's', 0.18], [0.5, 3.14, 's', 0.2], [1, 3.3, 's', 0.2], [1.5, 3, 's', 0.19], [1.95, 3.2, 's', 0.18], [1.25, 1.6, 's', 0.17]],
      [0.12, 2.2, 0.02], [[2.12, 0.95, 8], [2.4, 0.84, 8], [2.66, 0.7, 7], [2.9, 0.54, 6], [3.1, 0.38, 5]], { droop: -0.3, tint: [1, 1.05, 0.82], g0: 185, g1: 245, th: 0.036, spire: 0.62, spokes: 2 });
  } },
  // Arbre mort debout : fût gris fourchu en Y, un bras cassé net, l'autre long et nu. On monte par les consoles de champignons et les
  // chicots, et l'on se tient dans la fourche.
  tree_dead_01: { spec: { fit: [1.08, 1.08], h: [3.2, 3.7], tris: 360, socks: ['perch'] }, build(m) {
    const T = [[0, 0, 0, 0.34], [0, 0.13, 0, 0.3], [0.02, 0.5, 0, 0.255], [0.06, 1, 0.01, 0.23], [0.04, 1.6, 0, 0.215], [-0.02, 2.0, -0.01, 0.22], [0, 2.3, 0, 0.26]], D = 0x423a31, F = 0x574a38, L = mul(D, 1.06);
    const p = bole(m, 'bark_dead', D, T, 7, { L: 3.5, F: [0.3, 0.14], jit: 0.14 }); paint(p, (x, y, z, k) => ((k * 7) % 5 === 0 ? 1.25 : (k * 3) % 7 === 0 ? 0.8 : null)); // plaques où l'écorce est tombée
    holds(m, 'bark_dead', T, [[0.5, 0.1, 'k', 0.15], [1.05, -0.15], [1.6, 0.15, 'k', 0.14], [2.05, -0.1], [0.45, 3.2], [1, 3, 'k', 0.15], [1.55, 3.3], [2.0, 3.1, 'k', 0.14], [1.3, 1.5, 'k', 0.12]], { col: 0x2c2722, kcol: F, n: 3, top: 1.15 });
    bough(m, 'bark_dead', L, [[-0.06, 2.22, 0, 0.16], [-0.3, 2.85, 0.05, 0.125], [-0.42, 3.3, 0.08, 0.1]], 5, { cap: true }); twig(m, 'bark_dead', mul(D, 1.5), [-0.4, 3.26, 0.1], [-0.52, 3.62, 0.14], 0.06); // bras cassé : un éclat de bois clair
    bough(m, 'bark_dead', L, [[0.1, 2.22, 0, 0.13], [0.55, 2.75, 0.1, 0.09], [0.95, 3.0, -0.05, 0.055], [1.2, 3.42, -0.1, 0]], 4);
    bough(m, 'bark_dead', L, [[0, 2.2, -0.1, 0.085], [-0.1, 2.6, -0.55, 0.05], [0.1, 2.95, -0.9, 0]], 3);
    twig(m, 'bark_dead', D, [0.55, 2.75, 0.1], [0.75, 3.2, 0.55]); twig(m, 'bark_dead', D, [0.95, 3.0, -0.05], [1.35, 3.0, -0.4]); twig(m, 'bark_dead', D, [-0.3, 2.85, 0.05], [-0.8, 3.1, 0.3], 0.045);
    m.sock('perch', [0.02, 2.32, 0]);
  } },
  // Chicot creux : gros tronc court et noirci, ouvert d'un creux, décapité : son sommet est un puits noir bordé de trois éclats, où l'on se
  // tient ; un bras nu. Fût épais, prises des deux côtés (consoles, chicots).
  tree_dead_02: { spec: { fit: [1.0, 1.0], h: [2.6, 3.1], tris: 224, socks: ['perch'] }, build(m) {
    const T = [[0, 0, 0, 0.36], [0, 0.13, 0, 0.31], [0, 0.5, 0, 0.27], [0.02, 1, 0, 0.25], [0.03, 1.6, 0, 0.24], [0.02, 2.05, 0, 0.25], [0, 2.25, 0, 0.23]], D = 0x332d28, F = 0x55483a;
    const p = bole(m, 'bark_dead', D, T, 6, { L: 3, F: [0.28, 0.14], jit: 0.14, wob: 0.04 });
    paint(p, (x, y, z, k) => (k === 2 * (2 * 6 + 1) || k === 2 * (2 * 6 + 1) + 1 || k === 2 * (3 * 6 + 1) ? 0.15 : k >= 72 && k < 76 ? 0.2 : null)); // le creux (pan noir, en ogive) ; cœur pourri au sommet
    holds(m, 'bark_dead', T, [[0.5, 0.05], [1.05, -0.1, 'k', 0.14], [1.6, 0.1], [2.05, -0.1, 'k', 0.12], [0.45, 3.2, 'k', 0.14], [0.95, 3.05], [1.5, 3.25, 'k', 0.14], [1.95, 3.1]], { col: 0x26221e, kcol: F, n: 3, top: 1.15 });
    for (const [a, h, r] of [[0.6, 0.68, 0.1], [2.7, 0.42, 0.085], [4.6, 0.3, 0.075]]) { const x = Math.cos(a) * 0.15, z = Math.sin(a) * 0.15; bough(m, 'bark_dead', mul(D, 1.25), [[x, 2.15, z, r], [x * 1.3, 2.25 + h * 0.55, z * 1.3, r * 0.6], [x * 1.5, 2.25 + h, z * 1.5, 0]], 3); } // éclats du bord
    bough(m, 'bark_dead', D, [[0.1, 2.0, -0.14, 0.075], [0.45, 2.3, -0.4, 0.05], [0.72, 2.72, -0.52, 0]], 3); twig(m, 'bark_dead', D, [0.45, 2.3, -0.4], [0.85, 2.38, -0.2]);
    m.sock('perch', [0, 2.27, 0]);
  } },
  // Arbre tordu (aubépine des landes) : fût noueux qui serpente sur un pied large, couché par le vent vers +X, trois plateaux de feuilles
  // sombres à baies rouges. On monte par les loupes de ses nœuds, des deux côtés.
  tree_twisted_01: { spec: { fit: [1.08, 1.08], h: [3.8, 4.7], tris: 272, nodes: ['leaves'], socks: ['perch'] }, build(m) {
    const T = [[0, 0, 0, 0.36], [0.02, 0.13, 0, 0.32], [0.1, 0.45, 0.02, 0.27], [0.17, 0.85, 0.06, 0.24], [0.08, 1.25, 0.12, 0.23], [-0.1, 1.6, 0.06, 0.22], [-0.16, 1.9, -0.04, 0.22], [-0.02, 2.2, -0.08, 0.24], [0.2, 2.45, -0.05, 0.27]], BK = 0x2f2d22, c0 = [0.4, 3.1, 0], sp = [2.9, 4.1], lt = [0.88, 0.95, 0.86];
    bole(m, 'bark_twisted', BK, T, 6, { L: 3, F: [0.4, 0.22, 0.08], spin: 0.3, wob: 0.05, jit: 0.16 });
    holds(m, 'bark_twisted', T, [[0.5, 0.1, 'k', 0.13], [1.0, -0.1, 'k', 0.12], [1.5, 0.3, 'k', 0.15], [2.0, 0.1, 'k', 0.15], [0.35, 3.2, 'k', 0.14], [0.9, 3.4, 'k', 0.15], [1.45, 2.9, 'k', 0.13], [1.95, 3.1, 'k', 0.12]], { kcol: mul(BK, 0.82), top: 1.3 });
    bough(m, 'bark_twisted', BK, [[0.25, 2.4, -0.05, 0.11], [0.75, 2.8, 0.15, 0.08], [0.95, 3.2, -0.2, 0.055], [1.42, 3.3, 0.05, 0]], 3);
    bough(m, 'bark_twisted', BK, [[0.2, 2.45, -0.05, 0.1], [0.1, 3.0, 0.2, 0.07], [0.4, 3.45, 0.1, 0.04], [0.3, 3.75, -0.1, 0]], 3);
    bough(m, 'bark_twisted', BK, [[0.15, 2.4, -0.08, 0.09], [-0.35, 2.75, -0.35, 0.055], [-0.72, 3.1, -0.45, 0]], 3); twig(m, 'bark_twisted', BK, [0.75, 2.8, 0.15], [0.85, 3.1, 0.7]);
    for (const [x, y, z, R, n] of [[1.25, 3.42, 0.05, 0.8, 9], [0.3, 3.72, 0, 0.74, 8], [-0.68, 3.22, -0.45, 0.6, 6]]) puff(m, c0, [x, y, z], R, n, [4, 4, 3, 4, 0], { span: sp, flat: 0.45, size: 1.4, lo: -0.25, tint: lt, floor: 2.3 });
    bareTwigs(m, 'bark_twisted', BK, [0.3, 3.5, -0.1], 8, 1.3, 3.3, 3.9, 0.9);
    m.sock('perch', [0.2, 2.47, -0.05]);
  } },
  // Arbre noyé du marais : pied à contreforts en ailettes, fût nu, bras tordus qui retombent, cime cassée, barbes de mousse pendues aux
  // bras (souples). On monte par les chicots et les consoles jusqu'à la fourche.
  dead_tree_swamp: { spec: { fit: [1.08, 1.08], h: [4.4, 5], tris: 523, nodes: ['leaves'], socks: ['perch'] }, build(m) {
    const T = [[0, 0, 0, 0.28], [0, 0.15, 0, 0.26], [0, 0.5, 0, 0.24], [0.02, 1, 0, 0.225], [0.04, 1.7, 0.02, 0.215], [0.02, 2.3, 0, 0.215], [0, 2.65, 0, 0.26]], BK = 0x30291c, c0 = [0, 3.2, 0], L = mul(BK, 1.1);
    const p = bole(m, 'bark_swamp', BK, T, 10, { L: 5, F: [0.9, 0.75, 0.5, 0.2, 0.05], wob: 0.03, jit: 0.13 }); paint(p, (x, y) => (y < 0.42 ? [0.62, 0.76, 0.6] : null)); // laisse de l'eau : pied noirci, verdi
    holds(m, 'bark_swamp', T, [[0.55, 0.05, 's', 0.17], [1.1, -0.1, 'k', 0.14], [1.65, 0.1], [2.2, -0.05, 'k', 0.14], [0.5, 3.2, 'k', 0.13], [1, 3.05, 's', 0.18], [1.55, 3.3, 'k', 0.14], [2.1, 3.1], [1.3, 1.6, 'k', 0.13]], { col: mul(BK, 0.8), kcol: 0x3d3b28, top: 1.15 });
    const A = [[0.1, 2.6, 0, 0.13], [0.6, 3.3, 0.1, 0.09], [1.0, 3.85, -0.1, 0.055], [1.3, 3.62, -0.2, 0]], B = [[-0.1, 2.6, 0.05, 0.12], [-0.5, 3.2, 0.3, 0.085], [-0.9, 3.5, 0.6, 0.05], [-1.12, 3.25, 0.8, 0]], D = [[0, 2.6, -0.1, 0.1], [0.15, 3.1, -0.6, 0.06], [0.1, 3.3, -1.1, 0]];
    bough(m, 'bark_swamp', L, A, 4); bough(m, 'bark_swamp', L, B, 4); bough(m, 'bark_swamp', L, D, 4);
    bough(m, 'bark_swamp', L, [[0, 2.6, 0, 0.14], [-0.05, 3.5, -0.12, 0.1], [0.1, 4.2, -0.08, 0.07], [0.04, 4.55, 0, 0.055]], 5, { cap: true }); twig(m, 'bark_swamp', L, [0.06, 4.5, -0.02], [0.16, 4.74, 0.06], 0.035); // cime cassée, un éclat
    for (const [a, b] of [[[0.6, 3.3, 0.1], [0.7, 3.8, 0.6]], [[1.0, 3.85, -0.1], [1.45, 4.15, -0.4]], [[-0.5, 3.2, 0.3], [-0.9, 3.75, -0.1]], [[-0.05, 3.5, -0.12], [-0.6, 4.0, -0.5]], [[0.1, 4.2, -0.08], [0.6, 4.6, 0.2]], [[0.15, 3.1, -0.6], [0.65, 3.4, -0.85]]]) twig(m, 'bark_swamp', L, a, b);
    for (const [x, y, z, w, h, a] of [[0.6, 3.25, 0.1, 0.5, 1.2, 0.3], [1.0, 3.8, -0.1, 0.55, 1.3, 1.2], [1.25, 3.6, -0.2, 0.4, 0.9, 2.5], [-0.5, 3.15, 0.3, 0.5, 1.1, 2], [-0.9, 3.45, 0.6, 0.55, 1.2, 0.8], [-1.05, 3.25, 0.75, 0.4, 0.8, 2.9], [0.15, 3.05, -0.6, 0.5, 1.0, 0.1], [0.1, 3.25, -1.05, 0.45, 1.0, 1.6], [-0.05, 3.45, -0.12, 0.5, 1.2, 2.4], [0.7, 3.75, 0.55, 0.4, 1.0, 1], [-0.85, 3.7, -0.1, 0.4, 1.0, 0.4], [0.55, 4.5, 0.2, 0.4, 1.1, 2.2], [-0.55, 3.95, -0.45, 0.45, 1.1, 1.4], [1.4, 4.1, -0.38, 0.35, 0.9, 0.2]])
      cardB(m, 8, [x, y - h / 2 + 0.06, z], [Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [w, h], hexOf(96 * m.r(0.8, 1.1), 108 * m.r(0.85, 1.05), 84), c0); // barbes de mousse
    m.sock('perch', [0, 2.67, 0]);
  } }
};
