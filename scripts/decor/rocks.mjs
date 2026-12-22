// scripts/decor/rocks.mjs — Roches, filons, ruines et lieux sauvages : dix-huit pièces, chacune sa forme. Tout est plein, ramassé et
// centré (ce qui bloque un corps se mesure sur la tranche 0,12-1,8 m) et tout s'escalade : blocs à dessus plat étagés tous les 0,3 à
// 0,6 m, assises en escalier, colliers et pierres saillantes d'au moins 6 cm, dessus où tenir debout (sock_perch), côté d'usage dégagé
// vers +Z (sock_use, sock_door). Matières : le nom dit la surface (stone_*, wood_*, metal_vein_*, iron_*, cloth_*) ; la roche des filons
// de fer et d'acier d'étoile vit dans un nœud « rock_base » (le nom de la clé la rendrait métallique dans asset_manifest.js).
import { THREE, box, ball, prism, tris, quad, limb } from './kit.mjs';

const TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t, cl = (v) => Math.max(0, Math.min(255, Math.round(v)));
const mul = (c, k) => (cl(((c >> 16) & 255) * k) << 16) | (cl(((c >> 8) & 255) * k) << 8) | cl((c & 255) * k);
const tone = (m, c, d = 0.07) => mul(c, 1 + m.r(-d, d)); // nuance d'un bloc à l'autre
// Teintes (sRGB, avant le x0,55 du jeu) : roche gris-brun sombre, replats un peu plus clairs, mousse olive ; pierre taillée plus claire.
const ROCK = 0x4c4941, ROCK_D = 0x3b3933, ROCK_T = 0x58554a, MOSS = 0x3e4a2f, CUT = 0x5b5850, CUT_D = 0x47443d, CUT_L = 0x69665c;

// Peau d'une pile d'anneaux (n points chacun, de bas en haut) : flancs, replats (flat[k] : le bandeau k est une marche), dessus en
// éventail (hub : centre d'un secteur) ; open : arc non refermé.
function shell(R, { flat = [], cap = true, open = false, hub = null } = {}) {
  const S = [], T = [], n = R[0].length, e = open ? n - 1 : n;
  for (let k = 0; k + 1 < R.length; k++) for (let i = 0; i < e; i++) { const j = (i + 1) % n, A = R[k][i], B = R[k][j], C = R[k + 1][j], D = R[k + 1][i]; (flat[k] ? T : S).push([A, D, C], [A, C, B]); }
  if (cap) { const L = R.at(-1); if (hub) for (let i = 0; i < e; i++) T.push([hub, L[(i + 1) % n], L[i]]); else for (let i = 1; i < n - 1; i++) T.push([L[0], L[i + 1], L[i]]); }
  return { S, T };
}
// Anneaux irréguliers autour d'un axe : n colonnes à l'angle et au rayon tirés une fois (la silhouette reste la même d'un anneau à l'autre).
function frame(m, { at, r, n = 7, rot = 0, rough = 0.1, clip = null }) {
  const A = [], K = [], c = Math.cos(rot), s = Math.sin(rot);
  for (let i = 0; i < n; i++) { A.push((i + m.r(-0.2, 0.2)) * TAU / n); K.push(m.r(1 - rough, 1 + rough)); }
  return (f, y, d = [0, 0], wob = 0, dy = 0, tilt = [0, 0]) => A.map((a, i) => {
    const k = f * K[i] * (1 + m.r(-wob, wob)), u = Math.cos(a) * r[0] * k, v = Math.sin(a) * r[1] * k, x = d[0] + u * c - v * s, z = d[1] + u * s + v * c;
    const p = [at[0] + x, y + m.r(-dy, dy) + tilt[0] * x + tilt[1] * z, at[1] + z]; return clip ? clip(p) : p;
  });
}
// Point de la peau d'une pile d'anneaux : direction a autour de l'axe c, hauteur y ; k < 1 : enfoncé dans la roche.
function skin(R, c) {
  const n = R[0].length, my = R.map((r) => r.reduce((s, p) => s + p[1], 0) / n);
  return (a, y, k = 1) => {
    let b = 0; for (let q = 0; q + 1 < R.length; q++) if (my[q + 1] > my[q] + 1e-3 && y >= my[q]) b = q;
    const t = Math.max(0, Math.min(1, (y - my[b]) / (my[b + 1] - my[b]))), P = R[b].map((p, i) => [lerp(p[0], R[b + 1][i][0], t), lerp(p[2], R[b + 1][i][2], t)]), dx = Math.cos(a), dz = Math.sin(a); let u = 0;
    for (let i = 0; i < n; i++) { const A = P[i], B = P[(i + 1) % n], ex = B[0] - A[0], ez = B[1] - A[1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue; const ax = A[0] - c[0], az = A[1] - c[1], uu = (ax * ez - az * ex) / den, v = (ax * dz - az * dx) / den; if (uu > 0 && v >= -1e-6 && v <= 1 + 1e-6) u = Math.max(u, uu); }
    return [c[0] + dx * u * k, y, c[1] + dz * u * k];
  };
}
const last = (m) => m.nodes.get(m.cur).parts.at(-1), mid = (L) => [0, 1, 2].map((k) => L.reduce((s, p) => s + p[k], 0) / L.length);
function paint(p, fn) { // reteinte par triangle : fn(x, y, z du centre, normale y) -> facteur ou [r, v, b]
  for (let v = 0; v < p.P.length; v += 9) {
    const f = fn((p.P[v] + p.P[v + 3] + p.P[v + 6]) / 3, (p.P[v + 1] + p.P[v + 4] + p.P[v + 7]) / 3, (p.P[v + 2] + p.P[v + 5] + p.P[v + 8]) / 3, p.N[v + 1]); if (f == null) continue;
    for (let j = 0; j < 9; j++) p.C[v + j] = Math.min(1, p.C[v + j] * (f.length ? f[j % 3] : f));
  }
}
// Bloc de roche à facettes : pied, ventre renflé, épaule chanfreinée (cham), dessus plat où poser les pieds. Rend { on } (peau).
function rock(m, mat, col, o) {
  const { y = [0, 1], top = 0.7, belly = 1.05, foot = 0.95, cham = 0.16, tcol = col, jit = 0.1, ao = 0.3, tilt = [0, 0], shade = null } = o, h = y[1] - y[0], ring = frame(m, o);
  const R = [ring(foot, y[0], [0, 0], 0, 0, y[0] > 0 ? tilt : [0, 0]), ring(belly, y[0] + h * 0.45, [0, 0], 0.04, h * 0.07, tilt)];
  if (cham) R.push(ring(top + (1 - top) * 0.6, y[1] - h * cham, [0, 0], 0.03, h * 0.03, tilt));
  R.push(ring(top, y[1], [0, 0], 0, 0, tilt));
  const { S, T } = shell(R, { hub: mid(R.at(-1)) }); m.put(tris(S), mat, col, { jit, ao, shade }); m.put(tris(T), mat, tcol, { jit: jit * 0.5, ao: 0 });
  return { R, on: skin(R, o.at) };
}
// Massif en gradins : tiers [dessus, part du rayon, dx, dz] ; chaque gradin a un mur en fruit et un replat (marche de 0,5 à 0,6 m).
function crag(m, mat, col, o) {
  const { y0 = 0, tiers, batter = 0.9, tcol = col, jit = 0.1, ao = 0.3, wob = 0.05, shade = null } = o, ring = frame(m, o), R = [], flat = []; let yb = y0;
  tiers.forEach(([yt, f, dx = 0, dz = 0], k) => { if (k) flat[R.length - 1] = true; R.push(ring(f, yb, [dx, dz], k ? wob : 0, k ? 0.02 : 0)); R.push(ring(f * batter, yt, [dx, dz], wob, 0.02)); yb = yt; });
  const { S, T } = shell(R, { flat, hub: mid(R.at(-1)) }); m.put(tris(S), mat, col, { jit, ao, shade }); m.put(tris(T), mat, tcol, { jit: jit * 0.5, ao: 0, shade });
  return { R, on: skin(R, o.at) };
}
// Surface de révolution autour de l'axe `at` : profil [rayon, y] de bas en haut, de a0 à a1 en s pans ; el : aplati en z ; flute :
// un pan sur deux en creux (cannelures) ; cap : dessus fermé (hub : hauteur du centre) ; walls : joues d'un secteur (cassure).
function revolve(prof, { s = 8, a0 = 0, a1 = TAU, el = 1, flute = 0, cap = false, hub = null, at = [0, 0], walls = false, top = null } = {}) {
  const full = a1 - a0 > TAU - 1e-6, n = full ? s : s + 1, pt = (r, y, a, i) => { const k = r * (flute && i % 2 ? 1 - flute : 1); return [at[0] + Math.cos(a) * k, y, at[1] + Math.sin(a) * k * el]; };
  const R = prof.map(([r, y], q) => Array.from({ length: n }, (_, i) => { const p = pt(r, y, a0 + (a1 - a0) * i / s, i); if (top && q === prof.length - 1) p[1] += top(i); return p; }));
  const yl = prof.at(-1)[1], { S, T } = shell(R, { cap, open: !full, hub: cap && (!full || hub != null) ? [at[0], hub ?? yl, at[1]] : null });
  if (walls) for (let k = 0; k + 1 < prof.length; k++) { const O0 = [at[0], prof[k][1], at[1]], O1 = [at[0], prof[k + 1][1], at[1]]; T.push([O0, O1, R[k + 1][0]], [O0, R[k + 1][0], R[k][0]], [O0, R[k][n - 1], R[k + 1][n - 1]], [O0, R[k + 1][n - 1], O1]); }
  return { side: tris(S), top: T.length ? tris(T) : null };
}
// Prisme : polygone convexe [x, y] (sens trigonométrique vu de +Z) tiré de z0 à z1 (claveaux, stèle, dalle debout).
function prismXY(pts, z0, z1) {
  const T = [], n = pts.length, f = (p) => [p[0], p[1], z1], b = (p) => [p[0], p[1], z0];
  for (let i = 1; i < n - 1; i++) T.push([f(pts[0]), f(pts[i]), f(pts[i + 1])], [b(pts[0]), b(pts[i + 1]), b(pts[i])]);
  for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; T.push([b(p), b(q), f(q)], [b(p), f(q), f(p)]); }
  return tris(T);
}
// Bloc taillé par ses bornes ; un bloc, une nuance (pas de variation par face : une face plane resterait coupée en deux).
const blk = (m, mat, col, x0, x1, y0, y1, z0, z1, o = {}) => m.put(box(x1 - x0, y1 - y0, z1 - z0), mat, col, { at: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], jit: 0.015, ao: y0 < 0.3 ? 0.3 : 0, ...o });
// Assise de pierres de taille de x0 à x1 : blocs de longueur tirée, parement en léger retrait ou saillie, une nuance par bloc.
function course(m, mat, col, x0, x1, y0, y1, z0, z1, len = 0.55, o = {}) {
  for (let x = x0; x < x1 - 1e-3;) { let w = len * m.r(0.75, 1.3); if (x1 - x - w < len * 0.45) w = x1 - x; const d = m.r(-0.02, 0.02), e = m.r(-0.02, 0.02); blk(m, mat, tone(m, col, 0.1), x, x + w, y0, y1, z0 - d, z1 + e, o); x += w; }
}
// Pépite, galet, braise : petite boule à facettes écrasée et tournée au hasard.
const lump = (m, mat, col, p, r, w = 5, h = 3, sq = [1, 0.8, 1], o = {}) => m.put(ball(r, w, h), mat, col, { at: p, sc: sq, rot: [m.r(-0.6, 0.6), m.r(0, TAU), m.r(-0.6, 0.6)], jit: 0.14, ao: 0, ...o });
// Éclat de cristal : fût à n pans et pointe, dressé de p vers l'azimut az, penché de tilt (rad) par rapport à la verticale.
function shard(m, mat, col, p, len, r, az = 0, tilt = 0, n = 5) {
  const R = [0, 0.72].map((t, q) => Array.from({ length: n }, (_, i) => { const a = i * TAU / n; return [Math.cos(a) * r * (q ? 1 : 0.75), len * t, Math.sin(a) * r * (q ? 1 : 0.75)]; })), tip = [0, len, 0], T = shell(R, { cap: false }).S;
  for (let i = 0; i < n; i++) T.push([R[1][i], tip, R[1][(i + 1) % n]]);
  m.put(tris(T), mat, col, { at: p, rot: [tilt, az, 0], jit: 0.16, ao: 0, shade: (x, y) => 0.7 + 0.75 * Math.max(0, Math.min(1, (y - p[1]) / (len * Math.cos(tilt) + 1e-3))) });
}
// Repère local d'une pièce posée par put({ at, rot }) : rend p -> point du modèle (pour semer des détails sur une dalle penchée).
const local = (at, rot) => { const M = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'ZYX')), new THREE.Vector3(1, 1, 1)); return (p) => new THREE.Vector3(...p).applyMatrix4(M).toArray(); };
// Socle de filon : bloc principal (dessus plat vers 1,05 m), deux épaules vers 0,5 m, un marchepied vers 0,3 m. Rend leurs peaux.
function oreBase(m, mat, cols, B, o = {}) { return B.map(([at, r, y, n = 7, top = 0.72, rot = 0], i) => rock(m, mat, cols[i % 2], { at, r, y, n, top, rot, cham: i === B.length - 1 ? 0 : 0.16, tcol: cols[2 + (i % 2)], ...o })); }

export const MODELS = {
  // Gros rocher : bloc principal à dessus plat (1,15 m) épaulé de marches à 0,3 et 0,6 m ; on y monte par tous les côtés.
  rock_large: { spec: { fit: [2.4, 2.2], h: [1.05, 1.25], tris: 340 }, build(m) {
    const S = 'stone_rock';
    rock(m, S, ROCK, { at: [-0.08, -0.08], r: [0.72, 0.66], y: [0, 1.15], n: 8, top: 0.68, tcol: ROCK_T });
    rock(m, S, ROCK_D, { at: [0.6, 0.18], r: [0.46, 0.52], y: [0, 0.6], top: 0.74, tcol: MOSS });
    rock(m, S, ROCK, { at: [-0.58, 0.42], r: [0.44, 0.42], y: [0, 0.58], top: 0.72, tcol: ROCK_T });
    rock(m, S, ROCK_D, { at: [-0.25, -0.62], r: [0.56, 0.34], y: [0, 0.62], top: 0.72, tcol: ROCK_T });
    rock(m, S, ROCK, { at: [0.2, 0.68], r: [0.36, 0.26], y: [0, 0.3], n: 6, top: 0.74, cham: 0, tcol: MOSS });
  } },

  // Tas de gravats : butte basse de pierraille et de moellons éboulés, une poutre brisée prise dedans ; on marche dessus (0,45 m au plus).
  rubble_pile: { spec: { fit: [1.9, 1.7], h: [0.36, 0.5], tris: 486 }, build(m) {
    const S = 'stone_rubble';
    rock(m, S, ROCK_D, { at: [0, 0], r: [0.84, 0.72], y: [0, 0.24], n: 9, top: 0.62, belly: 0.98, foot: 1.04, cham: 0.3, tcol: ROCK, ao: 0.35 });
    m.put(box(1.05, 0.11, 0.13), 'wood_beam', 0x2e2219, { at: [-0.12, 0.23, 0.06], rot: [0.05, 0.62, 0.09], jit: 0.03 });
    for (const [x, z, w, h, d, y, rx, ry, rz] of [[0.08, -0.05, 0.44, 0.24, 0.4, 0.33, 0.05, 0.45, -0.04], [-0.46, 0.26, 0.42, 0.2, 0.28, 0.21, 0.12, -0.4, 0.14], [0.5, -0.2, 0.34, 0.22, 0.28, 0.2, -0.14, 0.9, 0.1],
      [0.36, 0.38, 0.32, 0.18, 0.24, 0.17, 0.1, 0.2, -0.16], [-0.28, -0.42, 0.38, 0.2, 0.26, 0.19, -0.12, 1.2, 0.06], [-0.6, -0.14, 0.24, 0.16, 0.2, 0.13, 0.2, 0.7, 0.2]])
      m.put(box(w, h, d), S, tone(m, CUT, 0.12), { at: [x, y, z], rot: [rx, ry, rz], jit: 0.02, ao: 0.2 });
    for (const [x, z, r, h] of [[0.02, 0.52, 0.2, 0.3], [0.62, 0.22, 0.17, 0.24], [-0.02, -0.56, 0.16, 0.24]]) rock(m, S, tone(m, ROCK, 0.1), { at: [x, z], r: [r, r * 0.8], y: [0.06, h], n: 5, cham: 0, top: 0.6, rot: m.r(0, 3) });
  } },

  // Filon de charbon : strates de schiste en retrait l'une sur l'autre, veines noires entre elles ; chaque strate est une marche.
  ore_coal: { spec: { fit: [2.1, 1.9], h: [0.95, 1.1], tris: 699, socks: ['use'] }, build(m) {
    const S = 'stone_rock', C = 'coal_seam', SH = 0x45433d, BL = 0x191817, dip = [0.07, 0.03];
    const P = [[0, 0, 0.95, 0.8, 0, 0.3, S, SH], [-0.1, 0, 0.82, 0.74, 0.28, 0.48, C, BL], [-0.22, 0.02, 0.68, 0.64, 0.46, 0.76, S, 0x4d4a43], [-0.3, 0, 0.56, 0.54, 0.74, 0.9, C, BL], [-0.36, -0.02, 0.46, 0.46, 0.88, 1.05, S, SH]];
    P.forEach(([x, z, rx, rz, y0, y1, mat, col], i) => rock(m, mat, col, { at: [x, z], r: [rx, rz], y: [y0, y1], n: 8, top: 0.9, belly: 1.0, foot: 0.96, cham: i ? 0 : 0.3, tilt: dip, tcol: mat === C ? 0x22201f : ROCK_T, jit: mat === C ? 0.2 : 0.08, rough: 0.07, ao: i ? 0 : 0.3 }));
    for (const [x, y, z, r] of [[0.74, 0.4, 0.12, 0.11], [0.62, 0.39, -0.3, 0.09], [0.5, 0.6, 0.3, 0.1], [0.78, 0.1, 0.46, 0.13], [0.3, 0.86, -0.1, 0.08]]) lump(m, C, BL, [x, y, z], r, 5, 3, [1, 0.75, 1], { jit: 0.3 });
    m.sock('use', [0.3, 0, 1.2], 180);
  } },

  // Filon de cuivre : pépites rousses en traînée sur la face avant, croûtes de vert-de-gris sur les replats.
  ore_copper: { spec: { fit: [2.1, 1.9], h: [0.95, 1.1], tris: 638, nodes: ['metal_vein'], socks: ['use'] }, build(m) {
    const S = 'stone_rock', V = 'metal_vein_copper', CU = 0xa65f38, VG = 0x4a7862; m.mat(V, { metal: 0.85, rough: 0.42 });
    const [M, A, B] = oreBase(m, S, [ROCK, ROCK_D, ROCK_T, ROCK_T], [[[-0.12, -0.12], [0.62, 0.56], [0, 1.05], 8, 0.68], [[0.5, 0.14], [0.42, 0.46], [0, 0.52]], [[-0.52, 0.4], [0.4, 0.36], [0, 0.56]], [[0.18, 0.56], [0.32, 0.24], [0, 0.28], 6, 0.76]]);
    for (const [x, z, y, r] of [[0.52, 0.2, 0.52, 0.2], [-0.2, -0.3, 1.05, 0.2], [0.2, 0.58, 0.28, 0.15], [-0.56, 0.36, 0.56, 0.16]]) rock(m, S, VG, { at: [x, z], r: [r, r * 0.8], y: [y - 0.02, y + 0.045], n: 5, cham: 0, top: 0.62, rot: m.r(0, 3), jit: 0.16, ao: 0 });
    m.in('metal_vein', () => {
      for (let i = 0; i < 9; i++) lump(m, V, tone(m, CU, 0.14), M.on(0.5 + i * 0.26 + m.r(-0.08, 0.08), 0.32 + i * 0.075 + m.r(-0.05, 0.05), 0.97), m.r(0.07, 0.11), i % 3 ? 4 : 5, i % 3 ? 2 : 3);
      for (let i = 0; i < 4; i++) lump(m, V, tone(m, CU, 0.14), A.on(0.2 + i * 0.5, 0.3 + (i % 2) * 0.12, 0.97), m.r(0.06, 0.09), 4, 2);
      for (let i = 0; i < 3; i++) lump(m, V, tone(m, CU, 0.14), B.on(1.3 + i * 0.5, 0.3 + (i % 2) * 0.14, 0.97), m.r(0.06, 0.085), 4, 2);
    });
    m.sock('use', [0.1, 0, 1.2], 180);
  } },

  // Filon d'or : un dyke de quartz clair traverse le bloc et le dépasse en crête ; l'or y court en filet et en grains.
  ore_gold: { spec: { fit: [2.1, 1.9], h: [0.95, 1.1], tris: 673, nodes: ['metal_vein'], socks: ['use'] }, build(m) {
    const S = 'stone_rock', V = 'metal_vein_gold', AU = 0xb08a2e, QZ = 0x99958a; m.mat(V, { metal: 0.85, rough: 0.38 });
    oreBase(m, S, [0x48463f, ROCK_D, ROCK_T, ROCK_T], [[[0.08, -0.08], [0.6, 0.58], [0, 1.0], 8, 0.68], [[-0.54, -0.06], [0.4, 0.48], [0, 0.55]], [[0.54, 0.38], [0.36, 0.34], [0, 0.5]], [[-0.14, 0.58], [0.34, 0.24], [0, 0.3], 6, 0.76]]);
    const at = [0.08, 0.015, -0.08], rot = [0.2, -0.6, 0], L = local(at, rot), O = [[-0.7, 0], [0.7, 0], [0.76, 0.5], [0.6, 0.92], [0.4, 1.04], [-0.42, 1.04], [-0.62, 0.92], [-0.78, 0.5]];
    m.put(prismXY(O, -0.06, 0.06), S, QZ, { at, rot, jit: 0.1, ao: 0.25 });
    m.in('metal_vein', () => {
      for (let i = 2; i < 8; i++) { const a = O[i], b = O[(i + 1) % 8], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy); m.put(box(len * 0.82, 0.035, 0.035).rotateZ(Math.atan2(dy, dx)).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0), V, AU, { at, rot, jit: 0.1, ao: 0 }); }
      for (let i = 0; i < 12; i++) { const t = (i + m.r(0.2, 0.8)) / 12, k = 2 + Math.floor(t * 6), a = O[k], b = O[(k + 1) % 8], f = m.rnd(); lump(m, V, tone(m, AU, 0.12), L([lerp(a[0], b[0], f) * 0.97, lerp(a[1], b[1], f) * 0.97, i % 2 ? 0.065 : -0.065]), m.r(0.035, 0.055), 4, 2, [1, 1, 1]); }
    });
    m.sock('use', [0, 0, 1.2], 180);
  } },

  // Filon de fer : rognons d'hématite brun-rouge en grappe sur le flanc et l'épaule, roche tachée de rouille.
  ore_iron: { spec: { fit: [2.1, 1.9], h: [0.95, 1.1], tris: 594, nodes: ['rock_base', 'metal_vein'], socks: ['use'] }, build(m) {
    const S = 'stone_rock', V = 'metal_vein_iron', FE = 0x663d2b, RU = 0x4a3c32; m.mat(V, { metal: 0.85, rough: 0.5 }); let M, A;
    m.in('rock_base', () => { [M, A] = oreBase(m, S, [RU, 0x3c342e, 0x57493c, ROCK_T], [[[-0.06, 0.02], [0.64, 0.6], [0, 1.02], 8, 0.68], [[0.56, -0.2], [0.4, 0.44], [0, 0.6]], [[-0.56, -0.34], [0.38, 0.36], [0, 0.5]], [[0.22, 0.6], [0.36, 0.25], [0, 0.3], 6, 0.76]]); });
    m.in('metal_vein', () => {
      for (const [a, y, r] of [[1.2, 0.5, 0.2], [1.75, 0.62, 0.17], [0.7, 0.66, 0.16], [1.45, 0.82, 0.14], [2.2, 0.45, 0.15], [0.95, 0.36, 0.13], [2.6, 0.7, 0.12]]) lump(m, V, tone(m, FE, 0.1), M.on(a, y, 0.9), r, 6, 3, [1, 0.8, 1], { jit: 0.08 });
      for (const [a, y, r] of [[0.3, 0.42, 0.14], [1.0, 0.5, 0.12], [-0.5, 0.4, 0.11]]) lump(m, V, tone(m, FE, 0.1), A.on(a, y, 0.9), r, 6, 3, [1, 0.8, 1], { jit: 0.08 });
    });
    m.sock('use', [0.1, 0, 1.2], 180);
  } },

  // Filon d'argent : schiste anguleux fendu de filets clairs qui montent en zigzag, quelques cristaux aux croisements.
  ore_silver: { spec: { fit: [2.1, 1.9], h: [0.95, 1.1], tris: 479, nodes: ['metal_vein'], socks: ['use'] }, build(m) {
    const S = 'stone_rock', V = 'metal_vein_silver', AG = 0xa9aeb2, SL = 0x47474a; m.mat(V, { metal: 0.85, rough: 0.3 });
    const B = [[[0, -0.12], [0.62, 0.54], [0, 1.06], 6, 0.8, 0.4], [[0.5, 0.3], [0.44, 0.38], [0, 0.6], 5, 0.8, -0.3], [[-0.52, 0.22], [0.42, 0.44], [0, 0.48], 5, 0.8, 0.9], [[-0.04, 0.6], [0.32, 0.22], [0, 0.26], 5, 0.8, 0.2]];
    const [M, A] = B.map(([at, r, y, n, top, rot], i) => rock(m, S, i % 2 ? 0x3a3a3d : SL, { at, r, y, n, top, rot, belly: 1.0, foot: 1.0, cham: i < 3 ? 0.12 : 0, rough: 0.14, tilt: [m.r(-0.05, 0.05), m.r(-0.05, 0.05)], tcol: 0x525256 }));
    m.in('metal_vein', () => {
      const vein = (R, P, r0 = 0.034) => m.put(limb(P.map(([a, y]) => R.on(a, y, 1.015)), r0, r0 * 0.5, 3), V, AG, { jit: 0.12, ao: 0 });
      vein(M, [[1.0, 0.12], [1.25, 0.36], [1.05, 0.58], [1.4, 0.8], [1.3, 0.98]]); vein(M, [[2.1, 0.2], [1.9, 0.45], [2.25, 0.66], [2.05, 0.92]]); vein(M, [[1.25, 0.36], [1.6, 0.44], [1.9, 0.45]], 0.026);
      vein(A, [[0.9, 0.1], [0.6, 0.3], [0.95, 0.5]], 0.03);
      for (const [a, y] of [[1.25, 0.36], [1.9, 0.45], [1.4, 0.8], [2.25, 0.66]]) lump(m, V, AG, M.on(a, y, 1.0), 0.055, 4, 2, [1, 1.3, 1]);
    });
    m.sock('use', [0.1, 0, 1.2], 180);
  } },

  // Filon d'acier d'étoile : roche noire, gerbes d'éclats bleu pâle dressés au creux des blocs (le dessus et le devant restent libres).
  ore_starsteel: { spec: { fit: [2.1, 1.9], h: [0.95, 1.2], tris: 550, nodes: ['rock_base', 'crystal_starsteel'], socks: ['use'] }, build(m) {
    const S = 'stone_rock', V = 'crystal_starsteel', ST = 0x8f9fd6; m.mat(V, { metal: 0.6, rough: 0.2, emissive: [0.03, 0.05, 0.11] });
    m.in('rock_base', () => oreBase(m, S, [0x2f2f33, 0x29292c, 0x3b3b40, 0x35353a], [[[0.04, -0.02], [0.62, 0.6], [0, 1.0], 8, 0.68], [[-0.52, 0.3], [0.42, 0.4], [0, 0.55]], [[0.54, -0.28], [0.4, 0.4], [0, 0.5]], [[0.34, 0.56], [0.3, 0.24], [0, 0.28], 6, 0.76]]));
    m.in('crystal_starsteel', () => {
      for (const [x, y, z, az, n] of [[-0.36, 0.5, 0.12, -1.0, 3], [0.4, 0.45, -0.1, 1.9, 3], [0.1, 0.24, 0.5, 0.4, 2], [-0.14, 0.95, -0.34, 3.4, 3], [0.36, 0.9, 0.2, 1.0, 2]])
        for (let k = 0; k < n; k++) shard(m, V, tone(m, ST, 0.1), [x + m.r(-0.07, 0.07), y - 0.06, z + m.r(-0.07, 0.07)], m.r(0.24, 0.42) * (y > 0.8 ? 0.6 : 1), m.r(0.04, 0.062), az + m.r(-0.7, 0.7), m.r(0.08, 0.38));
    });
    m.sock('use', [0, 0, 1.2], 180);
  } },

  // Filon vidé : la roche en fer à cheval autour de la poche taillée au pic (faces de coupe claires), ouverte vers +Z ; le fond est une marche.
  prop_ore_vein_mined: { spec: { fit: [2.2, 2.0], h: [0.9, 1.1], tris: 392, socks: ['use'] }, build(m) {
    const S = 'stone_rock', V = 'metal_vein_ore', cut = (ax, v, s) => (x, y, z) => ((ax ? z : x) * s >= v * s - 0.012 ? 1.5 : 1); m.mat(V, { metal: 0.8, rough: 0.34 });
    rock(m, S, ROCK, { at: [0, -0.46], r: [0.78, 0.44], y: [0, 1.0], n: 8, top: 0.74, tcol: ROCK_T, clip: (p) => { p[2] = Math.min(p[2], -0.12); return p; }, shade: cut(1, -0.12, 1) });
    rock(m, S, ROCK_D, { at: [-0.62, 0.14], r: [0.36, 0.56], y: [0, 0.72], top: 0.74, tcol: ROCK_T, clip: (p) => { p[0] = Math.min(p[0], -0.32); return p; }, shade: cut(0, -0.32, 1) });
    rock(m, S, ROCK, { at: [0.62, 0.1], r: [0.34, 0.5], y: [0, 0.46], top: 0.76, tcol: ROCK_T, clip: (p) => { p[0] = Math.max(p[0], 0.32); return p; }, shade: cut(0, 0.32, -1) });
    blk(m, S, CUT_L, -0.33, 0.33, 0, 0.2, -0.14, 0.62, { jit: 0.03 });
    m.put(box(0.5, 0.04, 0.03), V, 0x8f9194, { at: [-0.02, 0.55, -0.11], rot: [0, 0, 0.5], ao: 0 });
    for (const [x, y] of [[-0.2, 0.36], [0.16, 0.72], [0.24, 0.42], [-0.08, 0.8]]) lump(m, V, 0x8f9194, [x, y, -0.11], 0.05, 4, 2, [1, 1, 0.6]);
    for (const [x, z, r] of [[-0.2, 0.02, 0.1], [0.22, 0.0, 0.08], [0.02, -0.04, 0.07]]) lump(m, S, tone(m, CUT, 0.1), [x, 0.22, z], r, 4, 2);
    m.sock('use', [0, 0, 1.25], 180);
  } },

  // Bouche de mine : massif en gradins (une marche tous les 0,5 à 0,6 m jusqu'au sommet, 4,4 m), galerie boisée ouverte vers +Z
  // (1,7 m entre les poteaux, 2,25 m sous le chapeau, 2,4 m de profondeur) où l'on entre vraiment ; roche pleine des deux côtés et derrière.
  cave_entrance: { spec: { fit: [6.7, 7.0], h: [4.2, 4.8], tris: 1233, nodes: ['leaves'], socks: ['door', 'perch'] }, build(m) {
    const S = 'stone_rock', W = 'wood_prop', G = 0x45433b, GD = 0x383630, GT = 0x525045, X = 0.92, H = 2.36, Zb = -1.5, Zf = 0.98;
    crag(m, S, G, { at: [-1.8, -0.5], r: [1.4, 1.56], n: 8, tiers: [[0.58, 1.0], [1.15, 0.87, 0.12, -0.04], [1.75, 0.74, 0.24, -0.1], [2.42, 0.62, 0.36, -0.16]], tcol: GT, clip: (p) => { p[0] = Math.min(p[0], -X); return p; } });
    crag(m, S, GD, { at: [1.78, -0.42], r: [1.42, 1.48], n: 8, tiers: [[0.55, 1.0], [1.12, 0.88, -0.1], [1.7, 0.76, -0.22, -0.06], [2.28, 0.64, -0.34, -0.1], [2.86, 0.5, -0.5, -0.24]], tcol: GT, clip: (p) => { p[0] = Math.max(p[0], X); return p; } });
    crag(m, S, GD, { at: [0, -2.42], r: [2.5, 0.92], n: 9, tiers: [[0.6, 1.0], [1.2, 0.92, 0, 0.03], [1.8, 0.84, 0, 0.07], [2.4, 0.76, 0, 0.1], [2.98, 0.64, 0, 0.14]], tcol: GT });
    crag(m, S, G, { at: [0, -0.36], r: [1.5, 1.22], n: 8, y0: H, tiers: [[3.02, 1.0]], tcol: GT, ao: 0 });
    crag(m, S, G, { at: [0.05, -1.75], r: [1.42, 1.25], n: 7, y0: 2.9, tiers: [[3.5, 1.0], [3.98, 0.76, 0, -0.08], [4.42, 0.52, 0.05, -0.14]], tcol: GT, ao: 0 });
    rock(m, S, G, { at: [-1.5, 0.2], r: [0.62, 0.72], y: [0, 2.5], n: 8, top: 0.74, tcol: GT, clip: (p) => { p[0] = Math.min(p[0], -X); return p; } }); rock(m, S, GD, { at: [1.5, 0.22], r: [0.62, 0.7], y: [0, 2.62], n: 8, top: 0.74, tcol: GT, clip: (p) => { p[0] = Math.max(p[0], X); return p; } });
    rock(m, S, G, { at: [-2.62, 0.62], r: [0.5, 0.42], y: [0, 0.6], top: 0.72, tcol: MOSS }); rock(m, S, GD, { at: [2.66, 0.56], r: [0.46, 0.44], y: [0, 0.56], top: 0.72, tcol: GT });
    rock(m, S, GD, { at: [-2.3, -2.5], r: [0.8, 0.7], y: [0, 1.2], top: 0.7, tcol: GT }); rock(m, S, G, { at: [2.36, -2.4], r: [0.76, 0.74], y: [0, 1.75], top: 0.66, tcol: MOSS });
    const dk = (x, y, z) => 0.55 + 0.45 * Math.max(0, Math.min(1, (z - Zb) / (Zf - Zb))) ** 2; // la galerie : parois sombres, noires au fond
    for (const q of [[[-X + 0.02, 0, Zf], [-X + 0.02, 0, Zb], [-X + 0.02, H, Zb], [-X + 0.02, H, Zf]], [[X - 0.02, 0, Zb], [X - 0.02, 0, Zf], [X - 0.02, H, Zf], [X - 0.02, H, Zb]], [[-X, 0, Zb], [X, 0, Zb], [X, H, Zb], [-X, H, Zb]], [[-X, H, Zb], [X, H, Zb], [X, H, Zf], [-X, H, Zf]]])
      m.put(quad(...q), S, 0x1d1b18, { jit: 0, ao: 0.4, shade: dk });
    for (const [z, k] of [[Zf - 0.11, 1], [-0.2, 0.6]]) { // cadres de boisage : deux poteaux et un chapeau, le second plus sombre au fond
      for (const sx of [-1, 1]) blk(m, W, mul(0x4a3524, k), sx * (X + 0.13) - 0.1, sx * (X + 0.13) + 0.1, 0, 2.26, z - 0.11, z + 0.11, { rot: [0, 0, -sx * 0.02] });
      blk(m, W, mul(0x503a27, k), -X - 0.36, X + 0.36, 2.25, 2.5, z - 0.13, z + 0.13, { ao: 0 });
    }
    for (const sx of [-1, 1]) m.put(box(0.1, 0.62, 0.12), W, 0x443020, { at: [sx * (X - 0.08), 2.02, Zf - 0.11], rot: [0, 0, sx * 0.7], jit: 0.02, ao: 0 }); // aisseliers
    m.node('leaves', [0, 1.2, 0]);
    for (const [x, y, z, ry, s] of [[-2.2, 1.42, 0.5, 0.4, 0.62], [2.3, 0.82, 0.62, -0.5, 0.56], [-1.3, 3.22, 0.2, 0.2, 0.5], [1.5, 3.2, -0.2, -0.9, 0.55], [0.5, 4.58, -2.0, 0.6, 0.4]]) for (const d of [0, 1.57]) m.leaf(9, [x, y, z], [s * 0.6, s], [0.25, ry + d, 0], 0x8a9a70);
    m.sock('door', [0, 0, Zf]); m.sock('perch', [0.1, 4.42, -1.85]);
  } },

  // Colonne brisée : socle carré, base, trois tambours cannelés à collier ; la cassure descend en trois marches (1,05, 1,6, 2,15 m).
  pillar_broken: { spec: { fit: [1.25, 1.25], h: [2.0, 2.3], tris: 444, socks: ['perch'] }, build(m) {
    const S = 'stone_pillar', d = Math.PI / 180, part = (g, c, tc = CUT_L) => { m.put(g.side, S, c, { jit: 0.05, ao: 0.25 }); if (g.top) m.put(g.top, S, tc, { jit: 0.05, ao: 0 }); };
    blk(m, S, CUT_D, -0.58, 0.58, 0, 0.3, -0.58, 0.58, { rot: [0, 0.06, 0] });
    part(revolve([[0.5, 0.3], [0.5, 0.4], [0.41, 0.5]], { s: 12, cap: true, hub: 0.5 }), CUT_D, CUT);
    part(revolve([[0.385, 0.5], [0.375, 0.93], [0.455, 0.99], [0.455, 1.05]], { s: 12, flute: 0.1, cap: true, hub: 1.05 }), CUT);
    part(revolve([[0.375, 1.05], [0.365, 1.48], [0.445, 1.54], [0.445, 1.6]], { s: 8, flute: 0.1, a0: 100 * d, a1: 340 * d, cap: true, walls: true, at: [-0.02, 0.01] }), tone(m, CUT, 0.08), CUT_D);
    part(revolve([[0.365, 1.6], [0.355, 2.1]], { s: 4, flute: 0.1, a0: 160 * d, a1: 280 * d, cap: true, hub: 2.17, walls: true, top: (i) => [0.06, -0.04, 0.05, -0.06, 0.02][i], at: [-0.03, 0] }), tone(m, CUT, 0.08), CUT_D);
    m.sock('perch', [-0.2, 2.13, -0.16]);
  } },

  // Pan de mur en ruine : semelle et cinq assises de pierres de taille ; le bout +X descend en escalier (une assise de 0,4 m par marche),
  // le bout -X est en harpe (une pierre d'attente sur deux), le dessus du haut bout est un chemin de 0,6 m.
  ruin_wall_01: { spec: { fit: [2.1, 0.9], h: [2.2, 2.4], tris: 1100, nodes: ['ivy_leaves'], socks: ['perch'] }, build(m) {
    const S = 'stone_ruin', Z = 0.3, E = [1.03, 0.72, 0.36, 0.0, -0.4];
    course(m, S, CUT_D, -1.03, 1.03, 0, 0.3, -Z - 0.07, Z + 0.07, 0.7);
    E.forEach((xe, i) => {
      const y0 = 0.3 + i * 0.4, y1 = y0 + 0.4, odd = i % 2, c = i > 2 ? CUT_L : CUT;
      blk(m, S, tone(m, c, 0.1), odd ? -0.95 : -1.03, -0.62, y0, y1, 0, Z + m.r(-0.015, 0.02)); blk(m, S, tone(m, c, 0.1), odd ? -1.03 : -0.95, -0.62, y0, y1, -Z - m.r(-0.015, 0.02), 0); // harpe du bout -X
      if (xe > -0.62 + 0.3) course(m, S, c, -0.62, xe, y0, y1, -Z, Z, 0.5); else blk(m, S, tone(m, c, 0.1), -0.62, xe, y0, y1, -Z, Z);
    });
    for (const [x, y, sz] of [[0.35, 0.7, 1], [-0.3, 1.1, 1], [-0.8, 1.5, 1], [-0.25, 1.9, 1], [-0.1, 0.7, -1], [0.3, 1.1, -1], [-0.75, 1.1, -1], [-0.45, 1.9, -1]]) blk(m, S, CUT_D, x - 0.15, x + 0.15, y - 0.2, y, sz > 0 ? Z - 0.05 : -Z - 0.09, sz > 0 ? Z + 0.09 : -Z + 0.05); // boutisses saillantes
    m.node('ivy_leaves', [-0.5, 1.5, 0]);
    m.leaf(8, [-0.62, 1.72, Z + 0.035], [0.56, 1.12], [0, 0, 0], 0x8a9a74, null, 'ivy_leaves'); m.leaf(8, [-0.2, 1.36, -Z - 0.035], [0.5, 1.0], [0, Math.PI, 0], 0x7c8c68, null, 'ivy_leaves');
    m.leaf(4, [-0.8, 2.33, 0.08], [0.5, 0.5], [-1.45, 0.4, 0], 0x7c9068, null, 'ivy_leaves');
    m.sock('perch', [-0.72, 2.3, 0]);
  } },

  // Statue brisée : deux degrés, un piédestal à corniche, un gisant debout en robe, l'épée plantée devant lui ; tête et bras droit
  // manquent (la tête repose sur le premier degré). On monte par les degrés, la corniche, la ceinture, la garde, jusqu'aux épaules.
  statue_broken: { spec: { fit: [1.6, 1.6], h: [2.2, 2.5], tris: 550, socks: ['perch', 'use'] }, build(m) {
    const S = 'stone_statue', ST = 0x6b695c, SD = 0x55544a, SL = 0x78766a, part = (g, c, o = {}) => { m.put(g.side, S, c, { jit: 0.05, ao: 0, ...o }); if (g.top) m.put(g.top, S, c, { jit: 0.04, ao: 0 }); };
    blk(m, S, SD, -0.75, 0.75, 0, 0.28, -0.75, 0.75); blk(m, S, ST, -0.53, 0.53, 0.28, 0.56, -0.53, 0.53); blk(m, S, SD, -0.37, 0.37, 0.56, 1.04, -0.37, 0.37); blk(m, S, SL, -0.46, 0.46, 1.04, 1.15, -0.46, 0.46);
    part(revolve([[0.31, 1.15], [0.3, 1.24], [0.26, 1.48], [0.215, 1.68]], { s: 8, el: 0.78, flute: 0.07 }), ST); // robe aux plis
    part(revolve([[0.215, 1.66], [0.29, 1.7], [0.29, 1.76], [0.22, 1.78]], { s: 8, el: 0.78 }), SD); // ceinture : prise
    part(revolve([[0.22, 1.78], [0.27, 2.0], [0.3, 2.2], [0.2, 2.28]], { s: 8, el: 0.62, cap: true, hub: 2.32, top: (i) => (i < 4 ? 0.1 : -0.06) }), ST); // buste, cassé en biais aux épaules
    m.put(box(0.13, 0.42, 0.14), S, SL, { at: [-0.3, 2.0, 0.05], rot: [-0.5, 0, 0.12], jit: 0.02, ao: 0 }); m.put(box(0.13, 0.13, 0.34), S, SL, { at: [-0.2, 1.86, 0.2], rot: [0, 0.5, 0], jit: 0.02, ao: 0 }); // bras gauche replié sur la garde
    lump(m, S, SD, [0.3, 2.14, 0], 0.1, 5, 3, [1, 0.8, 1], { jit: 0.08 }); // moignon de l'épaule droite
    blk(m, S, SL, -0.035, 0.035, 1.15, 1.98, 0.25, 0.3); blk(m, S, SL, -0.2, 0.2, 1.8, 1.87, 0.23, 0.32); // l'épée, pointe au socle ; la garde : prise
    lump(m, S, ST, [0.61, 0.42, 0.61], 0.14, 6, 4, [0.9, 1.05, 1], { jit: 0.06, rot: [0.5, 0.8, 1.2] }); // la tête tombée
    m.sock('perch', [0, 2.3, 0]); m.sock('use', [0, 0, 1.3], 180);
  } },

  // Brasero de pierre : dé carré, fût à collier, vasque évasée cerclée de fer, braises éteintes au creux (le feu du jeu s'y pose à 1,35 m).
  brazier_ruin: { spec: { fit: [1.15, 1.15], h: [1.4, 1.6], tris: 611, socks: ['use'] }, build(m) {
    const S = 'stone_brazier', I = 'iron_band', ST = 0x5a5146, FE = 0x4a342a; m.mat(I, { metal: 0.85, rough: 0.5 });
    blk(m, S, 0x4c453c, -0.44, 0.44, 0, 0.25, -0.44, 0.44, { rot: [0, 0.4, 0] });
    const g = revolve([[0.31, 0.25], [0.25, 0.45], [0.215, 0.7], [0.3, 0.76], [0.3, 0.82], [0.215, 0.87], [0.21, 1.0], [0.43, 1.12], [0.53, 1.3], [0.53, 1.4], [0.45, 1.4], [0.39, 1.31]], { s: 10, cap: true });
    const soot = (x, y, z) => (y > 1.25 ? (Math.hypot(x, z) < 0.47 ? 0.4 : 0.82) : 1);
    m.put(g.side, S, ST, { jit: 0.07, ao: 0.2, shade: soot }); m.put(g.top, S, 0x1f1c1a, { jit: 0.2, ao: 0 });
    m.put(revolve([[0.545, 1.27], [0.545, 1.36]], { s: 10 }).side, I, FE, { jit: 0.08, ao: 0 });
    for (let i = 0; i < 4; i++) { const a = 0.4 + i * TAU / 4, c = Math.cos(a), s = Math.sin(a); m.put(box(0.05, 0.3, 0.035).rotateZ(-0.12), I, FE, { at: [c * 0.55, 1.36, s * 0.55], rot: [0, -a, 0], jit: 0.02, ao: 0 }); m.put(box(0.035, 0.5, 0.03).rotateZ(-0.44), I, FE, { at: [c * 0.4, 1.04, s * 0.4], rot: [0, -a, 0], jit: 0.02, ao: 0 }); }
    for (let i = 0; i < 6; i++) { const a = i * 1.05, r = i ? 0.22 : 0; lump(m, S, i % 2 ? 0x2a2523 : 0x3a3633, [Math.cos(a) * r, 1.34, Math.sin(a) * r], 0.09, 4, 2, [1, 0.6, 1], { jit: 0.25 }); }
    m.sock('use', [0, 0, 0.95], 180);
  } },

  // Arche de pierre : deux piles pleines, passage libre de 1,6 m sous l'arc en plein cintre ; plinthe, pierres d'angle saillantes,
  // imposte et bandeau font une échelle sur trois faces de chaque pile jusqu'au dessus plat (4 m), ébréché d'un côté.
  archway_stone: { spec: { fit: [3.4, 1.15], h: [3.9, 4.4], tris: 1482, nodes: ['ivy_leaves'], socks: ['perch'] }, build(m) {
    const S = 'stone_arch', Xi = 0.8, Xo = 1.56, Z = 0.45, Yi = 2.26, Ri = 0.8, Ro = 1.15;
    for (const sx of [-1, 1]) {
      const x0 = sx > 0 ? Xi : -Xo, x1 = sx > 0 ? Xo : -Xi;
      blk(m, S, CUT_D, sx > 0 ? Xi : -Xo - 0.08, sx > 0 ? Xo + 0.08 : -Xi, 0, 0.35, -Z - 0.08, Z + 0.08); // plinthe (lisse côté passage)
      for (let i = 0; i < 4; i++) { const y0 = 0.35 + i * 0.445, e = m.r(-0.015, 0.015); blk(m, S, tone(m, i % 2 ? CUT : CUT_L, 0.08), x0 + (sx < 0 ? e : 0), x1 + (sx > 0 ? e : 0), y0, y0 + 0.445, -Z - e, Z + e); }
      for (const y of [0.82, 1.28, 1.74]) blk(m, S, CUT_D, sx > 0 ? Xo - 0.36 : -Xo - 0.09, sx > 0 ? Xo + 0.09 : -Xo + 0.36, y - 0.17, y, -Z - 0.09, Z + 0.09); // pierres d'angle : prises sur trois faces
      blk(m, S, CUT_L, sx > 0 ? Xi - 0.03 : -Xo - 0.09, sx > 0 ? Xo + 0.09 : -Xi + 0.03, 2.13, Yi, -Z - 0.09, Z + 0.09, { ao: 0 }); // imposte
      for (const [y0, y1] of [[Yi, 2.84], [2.84, 3.42]]) blk(m, S, tone(m, CUT, 0.08), sx > 0 ? Ro - 0.02 : -Xo, sx > 0 ? Xo : -Ro + 0.02, y0, y1, -Z, Z, { ao: 0 }); // reins
      blk(m, S, CUT_D, sx > 0 ? Xo - 0.34 : -Xo - 0.09, sx > 0 ? Xo + 0.09 : -Xo + 0.34, 2.71, 2.88, -Z - 0.09, Z + 0.09, { ao: 0 });
    }
    const N = 9, P = (r, i) => [Math.cos(Math.PI * i / N) * r, Yi + Math.sin(Math.PI * i / N) * r];
    for (let i = 0; i < N; i++) { // claveaux, clé plus haute, tympans jusqu'au bandeau
      const key = i === 4, ro = Ro + (key ? 0.1 : m.r(-0.02, 0.02)), z = Z + (key ? 0.07 : 0.03);
      m.put(prismXY([P(Ri, i + 1), P(ro, i + 1), P(ro, i), P(Ri, i)].reverse(), -z, z), S, tone(m, key ? CUT_L : i % 2 ? CUT : CUT_L, 0.07), { jit: 0.015, ao: 0 });
      const a = P(Ro, i), b = P(Ro, i + 1); if (i !== 4) m.put(prismXY([[b[0], 3.42], b, a, [a[0], 3.42]], -Z, Z), S, CUT, { jit: 0.03, ao: 0 });
    }
    blk(m, S, CUT_D, -Xo - 0.09, Xo + 0.09, 3.42, 3.54, -Z - 0.09, Z + 0.09, { ao: 0 }); // bandeau
    course(m, S, CUT, -Xo, 0.86, 3.54, 4.0, -Z, Z, 0.62, { ao: 0 }); blk(m, S, CUT_L, 0.86, 1.2, 3.54, 3.78, -Z, Z - 0.1, { ao: 0 }); // couronnement, ébréché à droite
    m.node('ivy_leaves', [1.2, 2.6, 0]);
    m.leaf(8, [1.22, 2.5, Z + 0.04], [0.6, 1.2], [0, 0, 0], 0x8a9a74, null, 'ivy_leaves'); m.leaf(8, [1.6, 2.2, 0.05], [0.56, 1.12], [0, 1.57, 0], 0x7c8c68, null, 'ivy_leaves'); m.leaf(4, [1.3, 3.62, 0.1], [0.6, 0.6], [-1.1, 0.3, 0], 0x7c9068, null, 'ivy_leaves');
    m.sock('perch', [-0.6, 4.0, 0]);
  } },

  // Tombe : stèle à épaules et tête ronde un peu penchée sur son socle, dalle basse fendue devant elle (on y pose les pieds).
  tombstone_01: { spec: { fit: [0.9, 1.4], h: [1.0, 1.15], tris: 453, socks: ['use'] }, build(m) {
    const S = 'stone_grave', G = 0x4a4944, GD = 0x3b3a36, GL = 0x56554f;
    blk(m, S, GD, -0.4, 0.4, 0, 0.2, -0.66, -0.3);
    const at = [0, 0.2, -0.48], rot = [-0.07, 0, 0.035];
    m.put(prismXY([[-0.33, 0], [0.33, 0], [0.33, 0.44], [-0.33, 0.44]], -0.08, 0.08), S, G, { at, rot, jit: 0.02, ao: 0.2 });
    m.put(prismXY([[-0.25, 0.44], [0.25, 0.44], [0.25, 0.62], [0.19, 0.76], [0.08, 0.85], [-0.08, 0.85], [-0.19, 0.76], [-0.25, 0.62]], -0.075, 0.075), S, GL, { at, rot, jit: 0.02, ao: 0 });
    const L = local(at, rot); m.put(box(0.07, 0.3, 0.02), S, GD, { at: L([0, 0.6, 0.074]), rot, jit: 0, ao: 0 }); m.put(box(0.2, 0.065, 0.02), S, GD, { at: L([0, 0.66, 0.076]), rot, jit: 0, ao: 0 }); // croix gravée
    m.put(prismXY([[-0.36, -0.34], [0.36, -0.2], [0.36, 0.3], [-0.36, 0.3]], 0, 0.16), S, G, { rot: [-Math.PI / 2, 0, 0], jit: 0.02, ao: 0.25 }); // dalle, fendue en deux
    m.put(prismXY([[-0.36, -0.66], [0.36, -0.66], [0.36, -0.23], [-0.36, -0.37]], 0, 0.145), S, tone(m, G, 0.1), { rot: [-Math.PI / 2, 0, 0], jit: 0.02, ao: 0.25 });
    m.sock('use', [0, 0, 1.15], 180);
  } },

  // Oratoire : dalle, marche d'offrande devant, pile à bandeau, niche ouverte vers +Z sous un petit toit de bois à deux pans.
  // On monte par la dalle, le bandeau, l'appui de la niche, puis le toit ; on prie debout devant la marche (sock_use).
  shrine_z1: { spec: { fit: [1.3, 1.4], h: [2.45, 2.7], tris: 674, socks: ['use', 'perch'] }, build(m) {
    const S = 'stone_shrine', W = 'wood_roof', C = 'cloth_ribbon', SH = 0x5c594a, SD = 0x484639, SL = 0x6a6756, zc = -0.2;
    blk(m, S, SD, -0.6, 0.6, 0, 0.2, -0.65, 0.65); blk(m, S, SH, -0.4, 0.4, 0.2, 0.46, 0.22, 0.58); // dalle, marche d'offrande
    const b = revolve([[0.1, 0.46], [0.13, 0.5], [0.13, 0.53], [0.09, 0.53]], { s: 6, cap: true, at: [0.18, 0.4] }); m.put(b.side, S, SL, { ao: 0 }); m.put(b.top, S, 0x2a2622, { ao: 0 }); // écuelle
    blk(m, S, SH, -0.3, 0.3, 0.2, 0.82, zc - 0.26, zc + 0.26); blk(m, S, SL, -0.38, 0.38, 0.72, 0.82, zc - 0.34, zc + 0.34); blk(m, S, tone(m, SH, 0.06), -0.29, 0.29, 0.82, 1.34, zc - 0.25, zc + 0.25, { ao: 0 }); // pile, bandeau
    blk(m, S, SL, -0.45, 0.45, 1.34, 1.44, zc - 0.36, zc + 0.38, { ao: 0 }); // appui de la niche
    for (const sx of [-1, 1]) blk(m, S, SH, sx * 0.35 - 0.045, sx * 0.35 + 0.045, 1.44, 2.0, zc - 0.26, zc + 0.26, { ao: 0 });
    blk(m, S, SD, -0.31, 0.31, 1.44, 2.0, zc - 0.26, zc - 0.17, { ao: 0 }); blk(m, S, SH, -0.4, 0.4, 1.96, 2.04, zc - 0.28, zc + 0.28, { ao: 0 });
    m.put(quad([-0.31, 1.44, zc - 0.165], [0.31, 1.44, zc - 0.165], [0.31, 1.96, zc - 0.165], [-0.31, 1.96, zc - 0.165]), S, 0x1e1c18, { jit: 0, ao: 0 }); // fond sombre de la niche
    const idol = revolve([[0.1, 1.44], [0.07, 1.62], [0.09, 1.7], [0.05, 1.8]], { s: 6, cap: true, at: [0, zc] }); m.put(idol.side, S, SL, { ao: 0 }); m.put(idol.top, S, SL, { ao: 0 }); // la petite idole
    m.put(prism(1.06, 0.56, 0.98), W, 0x4f3a27, { at: [0, 2.02, zc + 0.02], jit: 0.12, ao: 0 }); blk(m, W, 0x3b2a1c, -0.045, 0.045, 2.54, 2.62, zc - 0.52, zc + 0.56, { ao: 0 }); // toit, faîtière
    blk(m, C, 0x7a3229, -0.315, 0.315, 1.02, 1.12, zc - 0.275, zc + 0.275, { ao: 0 }); for (const [x, h, c] of [[-0.1, 0.3, 0x7a3229], [0.04, 0.22, 0xa39a84]]) blk(m, C, c, x - 0.035, x + 0.035, 1.03 - h, 1.04, zc + 0.275, zc + 0.295, { ao: 0, rot: [0, 0, x] }); // ruban votif noué
    m.sock('use', [0, 0, 1.1], 180); m.sock('perch', [0, 2.6, zc]);
  } },

  // Palissade brûlée : sept pieux calcinés, deux encore pointus, les autres rongés jusqu'à des chicots ; une lisse tient au revers.
  // On passe par la brèche (deux chicots à 1,3 m) : chicot de 0,7 m, lisse, chicots, puis les pieux de plus en plus hauts.
  palisade_burnt: { spec: { fit: [2.1, 0.6], h: [2.8, 3.2], tris: 519, socks: ['perch'] }, build(m) {
    const S = 'wood_charred', CH = 0x211c18, BR = 0x3a2a1f, AS = 0x4b4843, H = [2.95, 2.5, 1.9, 1.3, 1.28, 0.7, 2.15], z0 = 0.05;
    H.forEach((h, i) => {
      const x = -0.86 + i * 0.2867, r = m.r(0.125, 0.14), sharp = i === 0 || i === 6, lean = [m.r(-0.03, 0.03), m.r(-0.02, 0.02)];
      const prof = sharp ? [[r * 1.05, 0], [r, h * 0.5], [r * 0.92, h - 0.42], [0.025, h]] : [[r * 1.05, 0], [r, h * 0.55], [r * 0.86, h - 0.16], [r * (h < 1.5 ? 0.62 : 0.4), h]];
      const g = revolve(prof, { s: 6, cap: true, hub: sharp ? null : h + 0.03, top: sharp ? null : (k) => [0.05, -0.04, 0.03, -0.05, 0.02, -0.02][k] });
      const o = { at: [x, 0, z0], rot: [lean[1], i * 0.9, lean[0]], jit: 0.14, ao: 0, shade: (px, py) => 0.75 + 0.9 * Math.max(0, 1 - py / 0.55) };
      m.put(g.side, S, i % 2 ? CH : mul(CH, 1.15), o); if (g.top) m.put(g.top, S, sharp ? CH : AS, { ...o, shade: null });
    });
    blk(m, S, BR, -1.0, 1.0, 0.72, 0.85, z0 - 0.235, z0 - 0.12, { rot: [0, 0, 0.012], ao: 0 }); blk(m, S, CH, -1.0, -0.1, 1.68, 1.8, z0 - 0.235, z0 - 0.12, { rot: [0, 0, -0.03], ao: 0 }); // lisses du revers
    m.sock('perch', [0.07, 1.3, z0]);
  } }
};
