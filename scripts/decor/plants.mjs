// scripts/decor/plants.mjs — Plantes et sol de forêt : buissons, fougère, herbes, roseaux, nénuphars, champignons, cultures, champs,
// souches, tronc couché, tas de bûches. Ce qu'on traverse (feuilles, herbes, tiges) est fait de cartes de l'atlas veg_leaf_atlas :
// souple, rien de plein entre 0,12 et 1,8 m, au plus une terre ou une feuille sous 0,12 m. Ce qui est plein (souche, tronc, bûches)
// est bas, ramassé, centré, avec un dessus plat où poser les deux pieds et s'asseoir.
import { THREE, cyl, tris } from './kit.mjs';

const TAU = Math.PI * 2, EPS = 0.004; // EPS : marge dans la case de l'atlas (pas de bavure de la voisine)
const sstep = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const lcg = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647; // aléa partagé par plusieurs clés (le même sol sous les trois stades)
const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();

// Ruban de l'atlas de feuilles : suit pts du pied à la pointe, large de w (nombre, ou une largeur par point), dans la case `cell`
// (uv = part de la case [u0, u1, v0, v1], v0 en haut). Teinte du pied (lo) à la pointe, k = éclat de la carte. Normales vers le haut
// et le dehors de l'axe c, ou en boule autour de c (ball) : la carte est éclairée comme la touffe entière ; flat y mêle la normale de
// la carte (brins droits : les deux faces prennent la lumière, aucune n'est noire). La face avant regarde le ciel.
function ribbon(m, cell, pts, w, o = {}) {
  const { col = 0xffffff, node = 'leaves', uv = [0, 1, 0, 1], side = null, lo = 0.5, c = [0, 0, 0], ball = false, out = 0.4, flat = 0, up = 1, k = 1, keep = false } = o;
  const n = pts.length - 1, V = pts.map((p) => new THREE.Vector3(...p)), d = V[n].clone().sub(V[0]), s = side ? new THREE.Vector3(...side) : new THREE.Vector3(d.z, 0, -d.x);
  if (s.lengthSq() < 1e-9) s.set(1, 0, 0); s.normalize(); if (!keep && s.clone().cross(V[1].clone().sub(V[0])).y < -1e-6) s.negate();
  const tall = cell >= 8, cu = (cell % 4) / 4, cv = tall ? 0.5 : (cell >> 2) / 4, dv = tall ? 0.5 : 0.25;
  const u0 = cu + 0.25 * uv[0] + EPS, u1 = cu + 0.25 * uv[1] - EPS, v0 = cv + dv * uv[2] + EPS, v1 = cv + dv * uv[3] - EPS, L = [0];
  for (let i = 1; i <= n; i++) L.push(L[i - 1] + V[i].distanceTo(V[i - 1]));
  const P = [], U = [], K = [], F = [], vert = (i, sg, f) => { F.push(f); const t = L[i] / L[n], p = V[i].clone().addScaledVector(s, (sg * (Array.isArray(w) ? w[i] : w)) / 2); P.push(p.x, p.y, p.z); U.push(sg < 0 ? u0 : u1, v1 + (v0 - v1) * t); K.push(k * (lo + (1 - lo) * sstep(t / 0.7))); };
  for (let i = 0; i < n; i++) { const f = s.clone().cross(V[i + 1].clone().sub(V[i])).normalize(); vert(i, -1, f); vert(i, 1, f); vert(i + 1, 1, f); vert(i, -1, f); vert(i + 1, 1, f); vert(i + 1, -1, f); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.userData.uv = true;
  m.mats.set('leaves_mat', { leaf: true }); m.put(g, 'leaves_mat', col, { node, ao: 0, jit: 0 });
  const q = m.nodes.get(node).parts.at(-1), N = new THREE.Vector3();
  for (let v = 0; v < K.length; v++) {
    for (let j = 0; j < 3; j++) q.C[v * 3 + j] = Math.min(1, q.C[v * 3 + j] * K[v]);
    const x = q.P[v * 3] - c[0], y = q.P[v * 3 + 1] - c[1], z = q.P[v * 3 + 2] - c[2], h = Math.hypot(x, z) || 1;
    if (ball) N.set(x, y + 0.6, z); else N.set((x / h) * out * up + F[v].x * flat, up + F[v].y * flat, (z / h) * out * up + F[v].z * flat); N.normalize(); q.N.set([N.x, N.y, N.z], v * 3);
  }
  return m;
}
// Brin courbe : part de `at`, long de len, penché vers `yaw` de l0 (au pied) à l1 (à la pointe), en n tronçons. n = 1, l0 = l1 : carte droite.
// Lot 4.2 : les cases 10 (herbe) et 11 (paille) de l'atlas sont devenues gris neutre ; leur ancienne couleur revient dans `col`.
// nouveau col = ancien col x moyenne ancienne / moyenne nouvelle, en linéaire, canal par canal (moyennes mesurées sur l'atlas).
const OLD42 = { 10: [0.0674, 0.0866, 0.0158], 11: [0.1026, 0.0773, 0.0197] }, NEW42 = { 10: [0.5043, 0.5043, 0.5043], 11: [0.5025, 0.5025, 0.5025] };
const s2l = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), l2s = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const col42 = (cell, col = 0xffffff) => { let h = 0; for (let i = 0; i < 3; i++) { const v = Math.round(255 * Math.min(1, l2s(s2l(((col >> (16 - 8 * i)) & 255) / 255) * OLD42[cell][i] / NEW42[cell][i]))); h = h * 256 + v; } return h; };
function blade(m, cell, at, w, len, yaw, l0, l1, n, o = {}) {
  const pts = [at]; let [x, y, z] = at;
  for (let i = 0; i < n; i++) { const th = l0 + ((l1 - l0) * (i + 0.5)) / n, d = len / n; x += Math.sin(yaw) * Math.sin(th) * d; y += Math.cos(th) * d; z += Math.cos(yaw) * Math.sin(th) * d; pts.push([x, y, z]); }
  return ribbon(m, cell, pts, w, { side: [Math.cos(yaw), 0, -Math.sin(yaw)], ...o });
}
// Bouquet de feuilles : carte carrée centrée en p, tournée vers nrm, jamais sous le sol.
function tuft(m, cell, p, nrm, size, roll, o = {}) {
  const N = new THREE.Vector3(...nrm).normalize(), s = new THREE.Vector3().crossVectors(Math.abs(N.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), N).normalize(), u = new THREE.Vector3().crossVectors(N, s);
  s.applyAxisAngle(N, roll); u.applyAxisAngle(N, roll); const h = size / 2, lift = Math.max(0, (Math.abs(s.y) + Math.abs(u.y)) * h - p[1] + 0.01), C = new THREE.Vector3(p[0], p[1] + lift, p[2]);
  return ribbon(m, cell, [C.clone().addScaledVector(u, -h).toArray(), C.clone().addScaledVector(u, h).toArray()], size, { side: s.toArray(), lo: 1, keep: true, ...o });
}

// Pièces pleines. Anneau horizontal (sens trigonométrique vu de dessus), peau entre anneaux (ils tournent à droite autour de l'axe qui
// va du premier au dernier), éventail fermant un bout (rev : le premier bout), triangles tournés vers le ciel.
const vring = (n, y, rf, cx = 0, cz = 0, a0 = 0) => Array.from({ length: n }, (_, j) => { const a = a0 + (j / n) * TAU, r = typeof rf === 'function' ? rf(j, a) : rf; return [cx + Math.cos(a) * r, y, cz - Math.sin(a) * r]; });
const loft = (R) => { const T = []; for (let i = 0; i + 1 < R.length; i++) for (let j = 0, k = R[i].length; j < k; j++) T.push([R[i][j], R[i][(j + 1) % k], R[i + 1][(j + 1) % k]], [R[i][j], R[i + 1][(j + 1) % k], R[i + 1][j]]); return T; };
const fan = (R, c, rev = false, open = false) => R.slice(0, open ? -1 : R.length).map((p, j) => (rev ? [c, R[(j + 1) % R.length], p] : [c, p, R[(j + 1) % R.length]]));
const upT = (t) => ((t[1][2] - t[0][2]) * (t[2][0] - t[0][0]) - (t[1][0] - t[0][0]) * (t[2][2] - t[0][2]) < 0 ? [t[0], t[2], t[1]] : t);
const mid = (t) => [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3, (t[0][2] + t[1][2] + t[2][2]) / 3];
const solid = (m, T, mat, col, o) => (T.length ? m.put(tris(T), mat, col, o) : m);

// Buisson : lobes de bouquets tournés vers le dehors, quelques-uns au cœur, des brindilles (case d'écorce) qui montent du pied.
function lobe(m, cells, c, r, n, size, top, axis, span = 1.25) {
  for (let i = 0; i < n; i++) {
    const y = 1 - ((i + 0.5) / n) * span, q = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996 + m.r(-0.3, 0.3), g = m.r(0.9, 1.08), d = [Math.cos(a) * q, y, Math.sin(a) * q];
    const p = [c[0] + d[0] * r[0] * g, c[1] + d[1] * r[1] * g, c[2] + d[2] * r[2] * g];
    tuft(m, cells[(m.rnd() * cells.length) | 0], p, [d[0], d[1] + 0.3, d[2]], size * m.r(0.85, 1.15), m.r(0, TAU), { c: axis, ball: true, k: (0.5 + 0.5 * sstep(p[1] / top)) * m.r(0.9, 1) });
  }
  for (let i = 0; i < Math.round(n / 5); i++) tuft(m, cells[0], [c[0] + m.r(-0.3, 0.3) * r[0], c[1] + m.r(-0.1, 0.35) * r[1], c[2] + m.r(-0.3, 0.3) * r[2]], [m.r(-0.5, 0.5), 1, m.r(-0.5, 0.5)], size * 1.1, m.r(0, TAU), { c: axis, ball: true, k: 0.55 });
}
const twig = (m, to, w = 0.05) => ribbon(m, 7, [[to[0] * 0.08, 0, to[2] * 0.08], [to[0] * 0.45 + m.r(-0.05, 0.05), to[1] * 0.5, to[2] * 0.45 + m.r(-0.05, 0.05)], to], [w, w * 0.75, w * 0.45], { uv: [0.3, 0.5, 0, 1], lo: 0.7, k: 0.9 });

// Touffe d'herbe : trois cartes croisées au cœur, presque droites (L, W, lean), trois autres couchées vers le dehors entre elles.
function clump(m, cell, L, W, lean, L2, W2, lean2, uv) {
  const a0 = m.r(0, 1);
  for (let k = 0; k < 6; k++) { const inn = k < 3, a = a0 + (inn ? k * 1.0472 + (m.rnd() < 0.5 ? Math.PI : 0) : (k - 3) * 2.0944 + 0.5236) + m.r(-0.12, 0.12), w = m.r(...(inn ? W : W2)), th = m.r(...(inn ? lean : lean2)); blade(m, cell, [Math.sin(a) * (inn ? 0 : 0.03), 0, Math.cos(a) * (inn ? 0 : 0.03)], [w * 0.8, w], k === 0 ? L[1] : m.r(...(inn ? L : L2)), a, th, th, 1, { uv, k: m.r(0.92, 1) }); }
}
// Céréale en rangs sur les billons : cartes en zigzag serré le long du rang (vues de partout), d'autres couchées en travers.
// bend : l'épi mûr penche. Normales de face : un brin droit prend la lumière des deux côtés.
function rows(m, rnd, cell, h, o) {
  const { n = 7, cross = 4, w = 0.42, uv, col, bend = 0, seg = 1, y = 0.07 } = o, R = (a, b) => a + (b - a) * rnd(), opt = () => ({ node: 'crop_leaves', uv, col, lo: 0.6, up: 0.3, flat: 1, out: 0, k: R(0.84, 1) });
  for (let r = 0; r < 5; r++) {
    const x = -0.8 + r * 0.4;
    for (let i = 0; i < n; i++) blade(m, cell, [x + R(-0.03, 0.03), y, -0.8 + (1.6 * i) / (n - 1) + R(-0.03, 0.03)], w, h * R(0.86, 1), Math.PI / 2 + ((i + r) & 1 ? 0.4 : -0.4) + R(-0.12, 0.12) + (r === 0 ? 0 : r === 4 || rnd() < 0.5 ? Math.PI : 0), R(0, 0.12), R(0.02, 0.14) + bend * R(0.6, 1), seg, opt()); // rangs du bord : penchés vers le dedans
    for (let i = 0; i < cross; i++) blade(m, cell, [x + R(-0.02, 0.02), y, -0.66 + (1.32 * i) / (cross - 1) + R(-0.08, 0.08)], w * 0.8, h * R(0.78, 0.95), R(-0.3, 0.3) + (i === 0 ? 0 : i === cross - 1 || (i + r) & 1 ? Math.PI : 0), R(0.15, 0.3), R(0.25, 0.4) + bend * R(0.3, 0.6), seg, opt());
  }
}
// Planche de culture de 2 x 2 m : terre basse et cinq billons le long de Z, tout sous 0,12 m (on marche dessus, rien ne bloque).
function bed(m) {
  const rnd = lcg(7741), R = (a, b) => a + (b - a) * rnd(), T = [...loft([vring(4, 0, 1.4142, 0, 0, Math.PI / 4), vring(4, 0.035, 1.37, 0, 0, Math.PI / 4)]), ...fan(vring(4, 0.035, 1.37, 0, 0, Math.PI / 4), [0, 0.035, 0])];
  for (let r = 0; r < 5; r++) {
    const x = -0.8 + r * 0.4, S = [-0.95, -0.34, 0.3, 0.95].map((z) => { const j = R(-0.025, 0.025), hw = R(0.15, 0.18); return [[x + j - hw, 0.03, z], [x + j + R(-0.02, 0.02), R(0.088, 0.108), z * 0.985], [x + j + hw, 0.03, z]]; });
    for (let i = 0; i < 3; i++) T.push([S[i][0], S[i][1], S[i + 1][1]], [S[i][0], S[i + 1][1], S[i + 1][0]], [S[i][1], S[i][2], S[i + 1][2]], [S[i][1], S[i + 1][2], S[i + 1][1]]);
    T.push(S[0], S[3]);
  }
  solid(m, T.map(upT), 'soil_furrow', 0x2f2217, { ao: 0, jit: 0.1, shade: (x, y) => 0.72 + 4.2 * y });
  return rnd;
}
// Parcelle labourée de 1,64 x 1,44 m : sillons le long de X, mottes et cailloux remontés par la houe, tout sous 0,12 m.
function plot(m) {
  const rnd = lcg(5153), R = (a, b) => a + (b - a) * rnd(), q = (y, k) => [[0.82 * k, y, -0.72 * k], [0.82 * k, y, 0.72 * k], [-0.82 * k, y, 0.72 * k], [-0.82 * k, y, -0.72 * k]].reverse(), T = [...loft([q(0, 1), q(0.04, 0.93)]), ...fan(q(0.04, 0.93), [0, 0.04, 0])], G = [];
  const Z = [-0.5, -0.17, 0.16, 0.49];
  for (let r = 0; r < 4; r++) {
    const z = Z[r], x0 = R(-0.72, -0.6), x1 = R(0.58, 0.72), S = [x0, x0 + (x1 - x0) * R(0.28, 0.38), x0 + (x1 - x0) * R(0.62, 0.72), x1].map((x, i) => { const j = R(-0.025, 0.025), hw = R(0.115, 0.14); return [[x, 0.035, z + j - hw], [x + (i === 0 ? 0.04 : i === 3 ? -0.04 : 0), R(0.09, 0.11), z + j + R(-0.02, 0.02)], [x, 0.035, z + j + hw]]; });
    for (let i = 0; i < 3; i++) T.push([S[i][0], S[i][1], S[i + 1][1]], [S[i][0], S[i + 1][1], S[i + 1][0]], [S[i][1], S[i][2], S[i + 1][2]], [S[i][1], S[i + 1][2], S[i + 1][1]]);
    T.push(S[0], S[3]);
  }
  for (let i = 0; i < 11; i++) { // mottes dans les raies, trois cailloux gris
    const x = R(-0.68, 0.68), z = (i % 3 ? -0.335 + 0.33 * (i % 3 - 1) + 0.33 : R(-0.6, 0.6)) + R(-0.03, 0.03), s = R(0.035, 0.06), h = R(0.03, 0.05), B = vring(4, 0.036, s, x, z, R(0, 1.5));
    (i < 3 ? G : T).push(...fan(B, [x + R(-0.01, 0.01), 0.036 + h, z]));
  }
  solid(m, T.map(upT), 'soil_tilled', 0x5c4a3a, { ao: 0, jit: 0.1, shade: (x, y) => 0.74 + 3.6 * y });
  solid(m, G.map(upT), 'soil_tilled', 0x7c766c, { ao: 0, jit: 0.12 });
  return { rnd, Z };
}

// Champignon : pied clair, chapeau bombé (bord, épaule, sommet), dessous pâle. Plein mais minuscule : on l'enjambe.
function shroom(m, x, z, r, h, n, cap, lean, o = {}) {
  const hc = r * 0.62, yr = h - hc, tx = x + lean[0], tz = z + lean[1], a0 = m.r(0, 1), sr = r * 0.36 + 0.008;
  const ns = o.ns || 5; solid(m, loft([vring(ns, 0.02, sr * 1.3, x, z, a0), vring(ns, yr + hc * 0.25, sr, tx, tz, a0)]), 'mushroom_flesh', 0xc9bb9c, { ao: 0.3, jit: 0.06 });
  const rim = vring(n, yr, (j) => r * (0.94 + 0.1 * m.rnd()), tx, tz, a0), sh = vring(n, yr + hc * 0.62, r * 0.68, tx, tz, a0);
  solid(m, [...loft([rim, sh]), ...fan(sh, [tx, h, tz])], 'mushroom_flesh', cap, { ao: 0, jit: 0.1, shade: (px, py) => 0.82 + 0.3 * sstep((h - py) / hc) });
  if (!o.flat) solid(m, fan(rim, [tx, yr + hc * 0.22, tz], true), 'mushroom_flesh', 0xa89878, { ao: 0, jit: 0.05 }); // dessous : omis si le plafond de triangles l'impose
}

// Bûche le long de X : dix pans, un pan à plat dessus ; bouts de bois frais. half : fendue en deux, le plat clair vers le ciel.
function billet(m, at, r, len, yaw, half) {
  const A = half ? [90, 126, 162, 198, 234, 270] : Array.from({ length: 10 }, (_, j) => 18 + j * 36), ring = (x) => A.map((a) => [x, Math.cos((a * Math.PI) / 180) * r + (half && (a === 90 || a === 270) ? 0.02 : 0), Math.sin((a * Math.PI) / 180) * r]);
  const R0 = ring(-len / 2), R1 = ring(len / 2), T = loft([R0, R1]), o = { at, rot: [0, yaw, 0] }, cy = half ? -r * 0.35 : 0;
  solid(m, half ? T.slice(0, -2) : T, 'bark_log', 0x6a5644, { ...o, ao: 0.2, jit: 0.1 });
  solid(m, [...(half ? T.slice(-2) : []), ...fan(R1, [len / 2, cy, 0]), ...fan(R0, [-len / 2, cy, 0], true)], 'wood_fresh', 0xc4ad88, { ...o, ao: 0.12, jit: 0.05, shade: (x, y, z) => 0.86 + 0.14 * sstep(Math.hypot(y - at[1] - cy, z - at[2]) / r) });
}

export const MODELS = {
  // Buisson rond et sombre : un dôme serré de feuilles vert profond. Souple : on le traverse, il s'écarte sous le pas.
  bush_01: { spec: { fit: [0, 0], h: [1.05, 1.3], tris: 234, nodes: ['leaves'] }, build(m) {
    const ax = [0, 0.3, 0];
    lobe(m, [4, 4, 0, 4], [0, 0.5, 0], [0.56, 0.5, 0.58], 32, 0.58, 1.15, ax); lobe(m, [4, 0], [0.1, 0.78, -0.05], [0.32, 0.26, 0.32], 8, 0.5, 1.15, ax, 1);
    for (const t of [[0.32, 0.55, 0.2], [-0.3, 0.6, 0.18], [0.05, 0.7, -0.34], [-0.12, 0.5, -0.1]]) twig(m, t);
  } },
  // Buisson à baies : des cannes qui montent en gerbe du pied, trois têtes de houx piquées de baies rouges. Souple.
  bush_02: { spec: { fit: [0, 0], h: [1.0, 1.25], tris: 212, nodes: ['leaves'] }, build(m) {
    const ax = [0, 0.35, 0];
    lobe(m, [3, 5, 3], [0.02, 0.72, -0.12], [0.36, 0.38, 0.36], 15, 0.5, 1.15, ax, 1.2); lobe(m, [3, 5], [-0.3, 0.5, 0.3], [0.3, 0.3, 0.3], 11, 0.46, 1.15, ax, 1.2); lobe(m, [5, 3], [0.34, 0.44, 0.26], [0.28, 0.27, 0.28], 10, 0.44, 1.15, ax, 1.2);
    for (const t of [[0.02, 0.8, -0.14], [-0.3, 0.55, 0.3], [0.34, 0.5, 0.26], [0.2, 0.75, -0.3], [-0.22, 0.7, -0.05], [0.05, 0.45, 0.42]]) twig(m, t, 0.045);
  } },
  // Buisson d'automne : bas et étalé, deux coussins roux et orangés plus larges que hauts. Souple.
  bush_03: { spec: { fit: [0, 0], h: [0.85, 1.1], tris: 199, nodes: ['leaves'] }, build(m) {
    const ax = [0, 0.2, 0];
    lobe(m, [6, 1, 6, 1, 2], [-0.31, 0.36, 0.06], [0.38, 0.36, 0.44], 15, 0.52, 0.98, ax, 1.2); lobe(m, [6, 1, 1], [0.31, 0.4, -0.08], [0.4, 0.4, 0.4], 15, 0.52, 0.98, ax, 1.2); lobe(m, [6, 1, 6, 2], [0, 0.6, 0], [0.28, 0.22, 0.28], 7, 0.46, 0.98, ax, 1);
    for (const t of [[-0.36, 0.4, 0.1], [0.36, 0.45, -0.1], [0, 0.6, 0.05], [0.1, 0.35, 0.4]]) twig(m, t, 0.04);
  } },
  // Fougère : sept frondes en couronne qui montent puis retombent, deux jeunes au cœur. Souple.
  fern_01: { spec: { fit: [0, 0], h: [0.38, 0.5], tris: 54, nodes: ['leaves'] }, build(m) {
    for (let k = 0; k < 9; k++) {
      const young = k >= 7, a = young ? m.r(0, TAU) : (k / 7) * TAU + m.r(-0.18, 0.18), s = young ? m.r(0.85, 1) : m.r(0.8, 1.06), P = young ? [[0.02, 0], [0.09, 0.24], [0.22, 0.4], [0.4, 0.4]] : [[0.03, 0], [0.2, 0.31], [0.5, m.r(0.4, 0.45)], [0.82, m.r(0.2, 0.3)]];
      ribbon(m, 9, P.map(([r, y]) => [Math.sin(a) * r * s, y * s, Math.cos(a) * r * s]), [0.08, 0.27, 0.25, 0.1].map((w) => w * s), { uv: [0.06, 0.94, 0, 1], side: [Math.cos(a), 0, -Math.sin(a)], lo: 0.42, out: 0.5, k: m.r(0.86, 1) });
    }
  } },
  // Touffe d'herbe verte : trois cartes croisées au cœur, trois couchées vers le dehors. Souple.
  grass_clump_01: { spec: { fit: [0, 0], h: [0.44, 0.58], tris: 12, nodes: ['leaves'] }, build(m) { clump(m, 10, [0.5, 0.54], [0.4, 0.5], [0.08, 0.2], [0.42, 0.5], [0.36, 0.46], [0.55, 0.72], [0.08, 0.92, 0, 1]); } },
  // Touffe d'herbe sèche : plus haute et plus droite, montée en graine. Souple.
  grass_clump_02: { spec: { fit: [0, 0], h: [0.6, 0.74], tris: 12, nodes: ['leaves'] }, build(m) { clump(m, 11, [0.62, 0.7], [0.34, 0.46], [0.05, 0.14], [0.5, 0.6], [0.32, 0.44], [0.4, 0.56], [0.08, 0.86, 0, 1]); } },
  // Roseaux : gerbe étroite et droite de paille, cinq tiges qui dépassent, coiffées d'un plumet brun qui penche. Souple.
  reeds_01: { spec: { fit: [0, 0], h: [1.25, 1.55], tris: 320, nodes: ['leaves'] }, build(m) {
    for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU + m.r(-0.3, 0.3); blade(m, k % 3 === 1 ? 10 : 11, [Math.sin(a) * 0.04, 0, Math.cos(a) * 0.04], [0.24, 0.3, 0.26], m.r(0.9, 1.15), a, 0.03, m.r(0.25, 0.45), 2, { uv: [0.08, 0.9, 0.05, 1], lo: 0.6, up: 0.5, flat: 1, out: 0.3, col: col42(k % 3 === 1 ? 10 : 11), k: m.r(0.85, 1) }); }
    for (let k = 0; k < 5; k++) {
      const a = k * 1.2566 + 0.4 + m.r(-0.3, 0.3), q = m.r(0.05, 0.14), b = [Math.sin(a) * q, 0, Math.cos(a) * q], L = k === 0 ? 1.34 : m.r(1.1, 1.32), th = m.r(0.03, 0.12), top = [b[0] + Math.sin(a) * Math.sin(th) * L, Math.cos(th) * L, b[2] + Math.cos(a) * Math.sin(th) * L];
      for (const s of [0.3, 1.87]) ribbon(m, 11, [b, top], [0.07, 0.05], { uv: [0.3, 0.55, 0.25, 1], side: [Math.cos(a + s), 0, -Math.sin(a + s)], lo: 0.7, up: 0.3, flat: 1, out: 0, col: col42(11), k: 0.95 });
      blade(m, 11, [top[0], top[1] - 0.06, top[2]], [0.1, 0.2, 0.17, 0.05], m.r(0.28, 0.36), a + m.r(-0.6, 0.6), 0.25, 1.5, 3, { uv: [0.08, 0.86, 0, 0.85], lo: 1, up: 0.6, flat: 1, out: 0, col: col42(11, 0xe2c2ac), k: m.r(0.85, 1) });
    }
  } },
  // Massettes de berge : éventail de longues feuilles vertes qui retombent, cinq quenouilles brunes au bout de leur hampe. Souple.
  prop_reeds_bank: { spec: { fit: [0, 0], h: [1.3, 1.55], tris: 710, nodes: ['leaves'] }, build(m) {
    for (let k = 0; k < 9; k++) { const a = (k / 9) * TAU + m.r(-0.25, 0.25), L = m.r(0.75, 1.0); blade(m, 10, [Math.sin(a) * 0.04, 0, Math.cos(a) * 0.04], [0.22, 0.28, 0.26, 0.18], L, a, 0.1, m.r(0.8, 1.15), 3, { uv: [0.08, 0.92, 0, 1], lo: 0.58, up: 0.7, flat: 0.8, out: 0.4, col: col42(10, 0xe8f4dc), k: m.r(0.85, 1) }); }
    for (let k = 0; k < 5; k++) {
      const a = k * 1.2566 + m.r(-0.3, 0.3), q = m.r(0.05, 0.14), b = [Math.sin(a) * q, 0, Math.cos(a) * q], L = k === 0 ? 1.45 : m.r(1.0, 1.4), th = m.r(0.02, 0.14), at = (t) => [b[0] + Math.sin(a) * Math.sin(th) * L * t, Math.cos(th) * L * t, b[2] + Math.cos(a) * Math.sin(th) * L * t];
      for (const s of [0.4, 1.97]) {
        const side = [Math.cos(a + s), 0, -Math.sin(a + s)];
        ribbon(m, 7, [b, at(1)], [0.028, 0.012], { uv: [0.4, 0.46, 0, 1], side, lo: 0.7, up: 0.3, flat: 1, out: 0, col: 0xc4dc96 });
        ribbon(m, 7, [at(0.74), at(0.78), at(0.9), at(0.93)], [0.03, 0.075, 0.07, 0.025], { uv: [0.2, 0.6, 0, 1], side, lo: 1, up: 0.3, flat: 1, out: 0, col: 0xfff0e0 });
      }
    }
    for (let k = 0; k < 5; k++) blade(m, 11, [m.r(-0.1, 0.1), 0, m.r(-0.1, 0.1)], 0.3, m.r(0.4, 0.55), k * 1.2566 + 0.6, 0.5, 0.5, 1, { uv: [0.08, 0.86, 0.1, 1], lo: 0.6, up: 0.6, flat: 0.8, col: col42(11), k: 0.85 });
  } },
  // Touradon des sols mouillés : fontaine de laîches qui jaillit et retombe sur un coussin de feuilles larges. Souple.
  prop_wetland_tuft: { spec: { fit: [0, 0], h: [0.55, 0.75], tris: 314, nodes: ['leaves'] }, build(m) {
    for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU + m.r(-0.3, 0.3); blade(m, 10, [m.r(-0.03, 0.03), 0, m.r(-0.03, 0.03)], [0.2, 0.24, 0.2, 0.12], m.r(0.62, 0.74), a, 0.04, 0.75, 3, { uv: [0.08, 0.92, 0, 1], lo: 0.6, up: 0.5, flat: 1, out: 0.3, col: col42(10, 0xe2f6e2), k: m.r(0.85, 1) }); }
    for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU + 0.3 + m.r(-0.25, 0.25); blade(m, 10, [Math.sin(a) * 0.04, 0, Math.cos(a) * 0.04], [0.2, 0.24, 0.2, 0.1], m.r(0.44, 0.56), a, 0.4, m.r(2.0, 2.4), 3, { uv: [0.08, 0.92, 0, 1], lo: 0.6, out: 0.6, flat: 0.3, col: col42(10, 0xe2f6e2), k: m.r(0.8, 1) }); }
    for (let k = 0; k < 5; k++) { const a = k * 1.2566 + m.r(-0.3, 0.3), r = m.r(0.19, 0.25); tuft(m, k & 1 ? 0 : 2, [Math.sin(a) * r, 0.07, Math.cos(a) * r], [Math.sin(a) * 0.45, 1, Math.cos(a) * 0.45], m.r(0.28, 0.34), m.r(0, TAU), { out: 0.3, k: m.r(0.75, 0.9), keep: false }); }
  } },
  // Nénuphars : six feuilles à encoche posées à plat sur l'eau, trois fleurs blanches ouvertes. Tout sous 0,1 m : on patauge au travers.
  prop_water_lilies: { spec: { fit: [0, 0], h: [0.05, 0.1], tris: 474, minY: 0.01 }, build(m) {
    m.mat('lily_pad', { double: true, rough: 0.6 }).mat('lily_petal', { double: true, rough: 0.7 });
    const pads = [[0, -0.02, 0.25, 0.6], [-0.33, 0.14, 0.19, 2.2], [0.32, 0.2, 0.2, 4.0], [0.24, -0.3, 0.17, 5.4], [-0.2, -0.32, 0.18, 1.2], [-0.02, 0.36, 0.15, 3.3]];
    pads.forEach(([x, z, r, a], i) => { const y = 0.01 + i * 0.003, R = Array.from({ length: 11 }, (_, j) => { const b = a + 0.3 + (j / 10) * (TAU - 0.6); return [x + Math.cos(b) * r, y, z - Math.sin(b) * r]; }); solid(m, fan(R, [x, y, z], false, true), 'lily_pad', mix(0x4f7352, 0x3f6146, (i % 3) / 2), { ao: 0, jit: 0.07, shade: (px, py, pz) => 0.8 + 0.3 * sstep(Math.hypot(px - x, pz - z) / r) }); });
    for (const [x, z, s] of [[0.03, 0.0, 1], [-0.3, 0.17, 0.8], [0.3, 0.16, 0.85]]) {
      const P = [], y = 0.03;
      for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU, q = (r, yy, da = 0) => [x + Math.cos(a + da) * r * s, yy, z - Math.sin(a + da) * r * s]; P.push([q(0.018, y), q(0.055, y + 0.012, 0.3), q(0.1, y + 0.028 * s)], [q(0.018, y), q(0.1, y + 0.028 * s), q(0.055, y + 0.012, -0.3)]); }
      for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU + 0.4, q = (r, yy, da = 0) => [x + Math.cos(a + da) * r * s, yy, z - Math.sin(a + da) * r * s]; P.push([q(0.012, y + 0.01), q(0.036, y + 0.028, 0.42), q(0.058, y + 0.055 * s)], [q(0.012, y + 0.01), q(0.058, y + 0.055 * s), q(0.036, y + 0.028, -0.42)]); }
      solid(m, P.map(upT), 'lily_petal', 0xd6d2c4, { ao: 0, jit: 0.05 });
      solid(m, fan(vring(5, y + 0.012, 0.02 * s, x, z), [x, y + 0.04 * s, z]), 'lily_petal', 0xc2a654, { ao: 0, jit: 0.06 });
    }
  } },
  // Champignons : quatre cèpes de trois âges serrés sur un coussin de mousse. Pleins mais minuscules (moins de 0,3 m) : on les enjambe.
  mushroom_cluster_01: { spec: { fit: [0.7, 0.56], h: [0.24, 0.31], tris: 256 }, build(m) {
    const R = vring(5, 0, (j) => 0.31 * (0.9 + 0.2 * m.rnd())).map(([x, y, z]) => [x, y, z * 0.8]), S = vring(5, 0.04, 0.22).map(([x, y, z]) => [x * (0.9 + 0.2 * m.rnd()), y, z * 0.8]);
    solid(m, [...loft([R, S]), ...fan(S, [0, 0.06, 0])], 'mushroom_flesh', 0x3a4a2a, { ao: 0.15, jit: 0.14 });
    for (const [x, z, r, h, n, cap, lean] of [[-0.04, 0.0, 0.135, 0.29, 5, 0x8a6740, [0.01, 0.02]], [0.16, -0.07, 0.105, 0.22, 4, 0x93703f, [0.03, -0.01]], [-0.19, -0.08, 0.09, 0.17, 4, 0x7d5a38, [-0.03, -0.01]], [0.07, 0.13, 0.075, 0.14, 4, 0x9a7846, [0.01, 0.03]]]) shroom(m, x, z, r, h, n, cap, lean, { ns: 4, flat: true }); // lot 4.4 : 4 champignons, 100 triangles au plus
  } },
  // Céréale, jeune pousse : cinq rangs de brins verts sur les billons d'une planche de 2 x 2 m. Souple, la terre est sous 0,12 m.
  crop_stage1: { spec: { fit: [0, 0], h: [0.3, 0.42], tris: 557, nodes: ['crop_leaves'] }, build(m) { rows(m, bed(m), 10, 0.34, { uv: [0.08, 0.92, 0.4, 1], col: col42(10, 0xc0dca8) }); } },
  // Céréale en herbe : les mêmes rangs à mi-hauteur, verts et serrés. Souple.
  crop_stage2: { spec: { fit: [0, 0], h: [0.62, 0.8], tris: 692, nodes: ['crop_leaves'] }, build(m) { rows(m, bed(m), 10, 0.7, { uv: [0.08, 0.92, 0.04, 1], col: col42(10, 0xa8c890), w: 0.46 }); } },
  // Céréale mûre : paille dorée à hauteur de poitrine, épis qui penchent. Souple : on fauche au travers.
  crop_stage3: { spec: { fit: [0, 0], h: [1.1, 1.32], tris: 887, nodes: ['crop_leaves'] }, build(m) { rows(m, bed(m), 11, 1.24, { uv: [0.06, 0.88, 0.1, 1], col: col42(11, 0xfff6dc), w: 0.5, bend: 0.4, seg: 2 }); } },
  // Parcelle labourée : quatre sillons frais, mottes et cailloux. Tout sous 0,12 m : on marche dessus.
  prop_field_tilled: { spec: { fit: [0, 0], h: [0.08, 0.12], tris: 416 }, build(m) {
    const rnd = lcg(5153), R = (a, b) => a + (b - a) * rnd(), q = (y, k) => [[0.82 * k, y, -0.72 * k], [0.82 * k, y, 0.72 * k], [-0.82 * k, y, 0.72 * k], [-0.82 * k, y, -0.72 * k]].reverse();
    const T = [...loft([q(0, 1), q(0.032, 0.94)]), ...fan(q(0.032, 0.94), [0, 0.032, 0])], G = [];
    for (let r = 0; r < 4; r++) {
      const z = [-0.5, -0.17, 0.16, 0.49][r], x0 = R(-0.74, -0.62), x1 = R(0.6, 0.74);
      const S = [x0, x0 + (x1 - x0) * R(0.26, 0.38), x0 + (x1 - x0) * R(0.62, 0.74), x1].map((x, i) => {
        const j = R(-0.038, 0.038), hw = R(0.12, 0.148);
        return [[x, 0.026, z + j - hw], [x + (i === 0 ? 0.04 : i === 3 ? -0.04 : 0), R(0.092, 0.116), z + j + R(-0.03, 0.03)], [x, 0.026, z + j + hw]];
      });
      for (let i = 0; i < 3; i++) T.push([S[i][0], S[i][1], S[i + 1][1]], [S[i][0], S[i + 1][1], S[i + 1][0]], [S[i][1], S[i][2], S[i + 1][2]], [S[i][1], S[i + 1][2], S[i + 1][1]]);
      T.push(S[0], S[3]);
    }
    for (let i = 0; i < 12; i++) {
      const x = R(-0.7, 0.7), z = (i % 3 ? -0.335 + 0.33 * (i % 3 - 1) + 0.33 : R(-0.6, 0.6)) + R(-0.04, 0.04), s = R(0.042, 0.068), h = R(0.035, 0.058), B = vring(4, 0.028, s, x, z, R(0, 1.5));
      (i < 4 ? G : T).push(...fan(B, [x + R(-0.012, 0.012), 0.028 + h, z]));
    }
    solid(m, T.map(upT), 'soil_tilled', 0x523f2e, { ao: 0, jit: 0.14, shade: (x, y) => 0.58 + 5.4 * y });
    solid(m, G.map(upT), 'soil_tilled', 0x8a8376, { ao: 0, jit: 0.14 });
  } },
  // Parcelle levée : la même terre, une pousse verte tous les trente centimètres sur chaque sillon. Souple.
  prop_field_sprouts: { spec: { fit: [0, 0], h: [0.2, 0.34], tris: 776, nodes: ['crop_leaves'] }, build(m) {
    const { rnd, Z } = plot(m), R = (a, b) => a + (b - a) * rnd();
    for (const z of Z) for (let i = 0; i < 5; i++) { const x = -0.56 + i * 0.28 + R(-0.04, 0.04), a = R(0, 3.14); for (const s of [0, 1.57]) blade(m, 10, [x, 0.08, z + R(-0.02, 0.02)], 0.2, R(0.17, 0.24), a + s, R(-0.2, 0.2), R(-0.2, 0.2), 1, { node: 'crop_leaves', uv: [0.2, 0.8, 0.5, 1], lo: 0.7, up: 0.3, flat: 1, out: 0, col: col42(10, 0xc8e6b0), k: R(0.9, 1) }); }
  } },
  // Vieille souche : pied évasé de cinq racines, dessus plat de 0,68 m à 0,52 m où l'on monte d'un pas et où l'on s'assoit ;
  // amadouviers sur le flanc, mousse au pied. Pleine, ronde, ramassée.
  stump_01: { spec: { fit: [0.96, 0.96], h: [0.5, 0.56], tris: 464, socks: ['sit'] }, build(m) {
    const n = 12, lob = [1, 0, 0.8, 0, 0, 1, 0, 0.7, 0, 0, 0.9, 0], jr = lob.map(() => m.r(-0.015, 0.015)), ring = (y, r, f) => vring(n, y, (j) => r + jr[j] + lob[j] * f);
    const T = loft([ring(0, 0.43, 0.17), ring(0.06, 0.41, 0.1), ring(0.11, 0.39, 0.045), ring(0.22, 0.365, 0.015), ring(0.38, 0.345, 0), ring(0.52, 0.34, 0)]), moss = (t) => { const c = mid(t), a = Math.atan2(-c[2], c[0]); return c[1] < 0.17 && Math.sin(a * 2.2 + 0.6) > 0.25; };
    solid(m, T.filter((t) => !moss(t)), 'bark_stump', 0x3a2c1f, { ao: 0.3, jit: 0.13 }); solid(m, T.filter(moss), 'bark_stump', 0x2c3a20, { ao: 0.2, jit: 0.14 });
    const top = ring(0.52, 0.34, 0), core = vring(n, 0.52, 0.17, 0.02, -0.02);
    solid(m, loft([top, core]), 'wood_cut', 0x5e5042, { ao: 0, jit: 0.07 }); solid(m, fan(core, [0.02, 0.52, -0.02]), 'wood_cut', 0x4a3a2c, { ao: 0, jit: 0.07 });
    for (const [a, y, r] of [[2.5, 0.3, 0.1], [2.95, 0.21, 0.085], [3.5, 0.34, 0.07]]) { // amadouviers : petites tablettes sur le flanc
      const cx = Math.cos(a) * 0.335, cz = -Math.sin(a) * 0.335, H = Array.from({ length: 5 }, (_, j) => { const b = a - 1.25 + j * 0.625; return [cx + Math.cos(b) * r, y, cz - Math.sin(b) * r]; });
      solid(m, [...fan(H, [cx, y + 0.035, cz], false, true), ...fan(H, [cx, y - 0.03, cz], true, true)], 'bark_stump', 0x6e5f48, { ao: 0, jit: 0.08 });
    }
    m.sock('sit', [0, 0.52, 0], 0);
  } },
  // Souche fraîche : fût clair coupé à la hache. L'entaille d'abattage fait une marche à 0,44 m côté +Z, le dessus plat est à 0,62 m,
  // des éclats restent debout sur la charnière et des copeaux au pied. Pleine et ramassée : on y monte en deux pas.
  prop_stump_notched: { spec: { fit: [0.9, 0.9], h: [0.62, 0.72], tris: 322, socks: ['sit', 'perch'] }, build(m) {
    const r = 0.33, zc = 0.1, be = Math.asin(zc / r), A = [...Array.from({ length: 9 }, (_, j) => -be + (j / 8) * (Math.PI + 2 * be)), ...[1, 2, 3].map((j) => Math.PI + be + (j / 4) * (Math.PI - 2 * be))];
    const lob = [0, 0.9, 0, 0, 1, 0, 0, 0.8, 0, 0, 1, 0], ring = (rr, f, y) => A.map((a, j) => { const q = rr + lob[j] * f; return [Math.cos(a) * q, typeof y === 'function' ? y(j) : y, -Math.sin(a) * q]; });
    const T = loft([ring(0.38, 0.09, 0), ring(0.36, 0.03, 0.1), ring(0.335, 0, (j) => (j > 8 ? 0.41 : 0.44))]), moss = (t) => { const c = mid(t); return c[1] < 0.1 && c[2] < -0.05; };
    solid(m, T.filter((t) => !moss(t)), 'bark_stump', 0x5e4d3e, { ao: 0.3, jit: 0.12 }); solid(m, T.filter(moss), 'bark_stump', 0x47583a, { ao: 0.2, jit: 0.12 });
    const D0 = ring(0.335, 0, 0.44).slice(0, 9), D1 = ring(r, 0, 0.62).slice(0, 9).map(([x, y, z]) => [x, y, Math.min(z, zc - 0.035)]), S = loft([D0, D1]), F = ring(0.335, 0, (j) => (j > 8 ? 0.41 : 0.44));
    solid(m, S.slice(0, 16), 'bark_stump', 0x5e4d3e, { ao: 0, jit: 0.12 });
    const W = [...S.slice(16), ...fan(D1, [0, 0.62, -0.1]), ...fan([F[8], F[9], F[10], F[11], F[0]], [0, 0.45, zc], false, true)];
    for (let i = 0; i < 5; i++) { const x = -0.24 + i * 0.12 + m.r(-0.03, 0.03), z = zc - 0.05, h = m.r(0.03, 0.065); W.push(...fan([[x - 0.022, 0.62, z + 0.012], [x + 0.022, 0.62, z + 0.012], [x, 0.62, z - 0.02]], [x + m.r(-0.01, 0.01), 0.62 + h, z + 0.005])); } // éclats de la charnière
    for (let i = 0; i < 6; i++) { const a = -1.57 + (i - 2.5) * 0.42 + m.r(-0.1, 0.1), q = m.r(0.4, 0.49), x = Math.cos(a) * q, z = -Math.sin(a) * q, b = m.r(0, 3), s = m.r(0.035, 0.055), y = m.r(0.012, 0.03); W.push(...[[[x - Math.cos(b) * s, y, z - Math.sin(b) * s], [x + Math.sin(b) * s * 0.5, y + 0.012, z - Math.cos(b) * s * 0.5], [x + Math.cos(b) * s, y, z + Math.sin(b) * s]], [[x - Math.cos(b) * s, y, z - Math.sin(b) * s], [x + Math.cos(b) * s, y, z + Math.sin(b) * s], [x - Math.sin(b) * s * 0.5, 0.004, z + Math.cos(b) * s * 0.5]]].map(upT)); } // copeaux
    solid(m, W, 'wood_fresh', 0xb49c78, { ao: 0, jit: 0.07 });
    m.sock('sit', [0, 0.62, -0.1], 0).sock('perch', [0, 0.62, -0.1], 0);
  } },
  // Tronc couché : trois mètres de fût le long de X, méplat usé de 0,34 m à 0,54 m où l'on marche et où deux s'assoient ; deux
  // chicots courts sur les flancs, souche arrachée d'un bout, mousse sur le dos. Plein, droit, sans branche qui dépasse.
  log_fallen_01: { spec: { fit: [3.1, 0.94], h: [0.5, 0.62], tris: 259, socks: ['sit', 'sit2'] }, build(m) {
    const Q = [[0.54, 0.17], [0.46, 0.28], [0.3, 0.32], [0.12, 0.27], [0, 0.14], [0, -0.14], [0.12, -0.27], [0.3, -0.32], [0.46, -0.28], [0.54, -0.17]], X = [-1.45, -1.22, -0.7, -0.1, 0.5, 1.05, 1.45], KS = [1.14, 1.02, 1.0, 0.97, 0.95, 0.92, 0.88], dz = X.map((x) => 0.045 * Math.cos(x * 1.1) - 0.025 + m.r(-0.012, 0.012));
    const R = X.map((x, i) => Q.map(([y, z]) => [x, y, z * KS[i] * m.r(0.96, 1.04) + dz[i]])), T = loft(R), moss = (t) => { const c = mid(t); return c[1] > 0.4 && Math.sin(c[0] * 2.6 + 0.8) + 0.5 * Math.sin(c[2] * 9) > 0.45; };
    solid(m, T.filter((t) => !moss(t)), 'bark_log', 0x503c26, { ao: 0.3, jit: 0.13 }); solid(m, T.filter(moss), 'bark_log', 0x35442a, { ao: 0, jit: 0.14 });
    solid(m, [...fan(R[6], [1.5, 0.27, dz[6]]), ...fan(R[0], [-1.53, 0.26, dz[0]], true)], 'wood_heart', 0x6b543a, { ao: 0.25, jit: 0.1 });
    for (const [x, sg, rx] of [[0.62, 1, 0.95], [-0.78, -1, 1.0]]) m.put(cyl(0.05, 0.072, 0.2, 6), 'bark_log', 0x46341f, { at: [x, 0.36 + Math.cos(rx) * 0.045, sg * (0.28 + Math.sin(rx) * 0.045)], rot: [sg * rx, 0, 0], ao: 0, jit: 0.1 }); // chicots : prises
    m.sock('sit', [-0.55, 0.54, 0], 0).sock('sit2', [0.55, 0.54, 0], 0);
  } },
  // Tas de bûches fraîches : quatre, puis trois, puis deux bûches fendues posées le plat vers le haut. Un gradin de 0,28 m par rang
  // sur les deux longs côtés, dessus clair et plat à 0,65 m. Plein, rangé, centré.
  prop_fresh_logs_pile: { spec: { fit: [1.5, 1.2], h: [0.6, 0.72], tris: 448, socks: ['use'] }, build(m) {
    const r = 0.14, dy = Math.sqrt(3) * r;
    for (const z of [-0.42, -0.14, 0.14, 0.42]) billet(m, [m.r(-0.04, 0.04), r, z], r - m.r(0, 0.008), m.r(1.3, 1.42), m.r(-0.02, 0.02), false);
    for (const z of [-0.28, 0, 0.28]) billet(m, [m.r(-0.04, 0.04), r + dy, z], r - m.r(0, 0.008), m.r(1.28, 1.4), m.r(-0.02, 0.02), false);
    for (const z of [-0.14, 0.14]) billet(m, [m.r(-0.03, 0.03), r + 2 * dy, z], r - 0.004, m.r(1.26, 1.36), m.r(-0.015, 0.015), true);
    m.sock('use', [0, 0, 0.95], 180);
  } }
};
