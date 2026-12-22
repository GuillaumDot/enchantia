// scripts/decor/trades.mjs — Bâtiments de métier : atelier, grenier, boutique, grange, remise, herboristerie, marché noir, forge de
// bourg, grande forge, moulin à vent, écurie, et le ponton. Chaque bâtiment tient sa parcelle (3 x 3 cases) : boîte des murs de
// 5,76 x 5,76 m centrée, porte au milieu de la façade +Z, deux matières (les murs, puis le toit seul dans roof_detachable).
// Tout se grimpe par ce qu'on voit : soubassement saillant (0,55 m), appuis et lisses (1,15 et 1,75 m), linteaux, abouts, rive du
// toit ; le perchoir (sock_perch) est sur le toit, au-dessus du mur du côté le plus facile. Rien ne dépasse de la boîte sous 1,8 m.
import { tris, cyl, cone, box, ball } from './kit.mjs';

const W = 2.88, T = 0.28, IN = 0.08, FACE = W - IN, PI = Math.PI, RY = [0, PI / 2, PI, -PI / 2]; // demi-côté, épaisseur, retrait du mur sur son soubassement ; lacet des 4 côtés (façade +Z, flanc +X, fond -Z, flanc -X)
const C = { stone: 0x57544a, stoneL: 0x6b685b, stoneD: 0x403e37, plaster: 0x6e6353, daub: 0x5a5042, timber: 0x2b1e13, plank: 0x402e1d, plankD: 0x33251a, plankG: 0x45403a, door: 0x38261a, iron: 0x232326,
  glass: 0x111418, dark: 0x0e0c0a, thatch: 0x625230, thatchOld: 0x54482e, moss: 0x4a4c2c, tile: 0x5c382a, slate: 0x30373c, shingle: 0x3e3329, board: 0x3a2c20, soot: 0x1b1816, ember: 0xff7a22, fire: 0xffb648,
  hay: 0x786834, cloth: 0x7a7362, herb: 0x3c4a26, herbY: 0x6a6030, herbP: 0x4c3c52, leaf: 0x34452a, rope: 0x5a4c34, water: 0x1e2a22 };

const tint = (c, k) => { const f = (v) => Math.max(0, Math.min(255, Math.round(v * k))); return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255); };
const flat = (P) => { const T3 = []; for (let j = 1; j < P.length - 1; j++) T3.push([P[0], P[j], P[j + 1]]); return T3; }; // éventail d'un polygone convexe
// Boîte dont on ne garde que les faces vues, en repère de façade (a le long du mur, y, d vers dehors) : F devant, B derrière, L, R, U dessus, D dessous.
function bx(a0, a1, y0, y1, d0, d1, f = 'FBLRUD') {
  const Q = { F: [[a0, y0, d1], [a1, y0, d1], [a1, y1, d1], [a0, y1, d1]], B: [[a1, y0, d0], [a0, y0, d0], [a0, y1, d0], [a1, y1, d0]], R: [[a1, y0, d1], [a1, y0, d0], [a1, y1, d0], [a1, y1, d1]],
    L: [[a0, y0, d0], [a0, y0, d1], [a0, y1, d1], [a0, y1, d0]], U: [[a0, y1, d1], [a1, y1, d1], [a1, y1, d0], [a0, y1, d0]], D: [[a0, y0, d0], [a1, y0, d0], [a1, y0, d1], [a0, y0, d1]] }, P = [];
  for (const k of f) P.push(...flat(Q[k]));
  return tris(P);
}
const r3 = (v) => Math.round(v * 1000) / 1000, uniq = (L) => [...new Set(L.map(r3))].sort((p, q) => p - q);

// Outils d'un bâtiment : pièces posées en repère de façade S (0 : +Z, 1 : +X, 2 : -Z, 3 : -X), baies retenues pour percer les pans.
function yard(m, MAT, H, fh = 0.55) {
  const holes = [[], [], [], []], K = { H, fh, holes };
  const b = K.b = (S, a0, a1, y0, y1, d0, d1, f, col, o = {}) => m.put(bx(a0, a1, y0, y1, d0, d1, f), MAT, col, { rot: [0, RY[S], 0], ao: y0 < 0.15 ? 0.3 : 0, jit: 0.03, ...o });
  K.poly = (S, P, col, o = {}) => m.put(tris(flat(P)), MAT, col, { rot: [0, RY[S], 0], ao: 0, jit: 0.03, ...o }); // polygone libre du pan S : points [a, y, d], sens trigonométrique vu de dehors
  K.hole = (S, a0, a1, y0, y1, through = false) => { holes[S].push([a0, a1, y0, y1, through]); };
  // Pan de mur percé de ses baies : colonnes (cols) et rangs (rows), chaque carreau a sa nuance (planches, pierres, panneaux de torchis).
  K.face = (S, y0, y1, d, col, o = {}) => {
    const { cols = [], rows = [], jit = 0.05, alt = 0, lim = FACE, f = 'F', only = false, shade = null } = o, hs = holes[S].filter((h) => !only || h[4]);
    const as = uniq([-lim, lim, ...cols, ...hs.flatMap((h) => [h[0], h[1]])].filter((a) => a >= -lim - 1e-6 && a <= lim + 1e-6));
    for (let i = 0; i + 1 < as.length; i++) {
      const a0 = as[i], a1 = as[i + 1], am = (a0 + a1) / 2, cut = hs.filter((h) => h[0] < am && am < h[1] && h[2] < y1 && h[3] > y0);
      const ys = uniq([y0, y1, ...rows, ...cut.flatMap((h) => [h[2], h[3]])].filter((y) => y >= y0 - 1e-6 && y <= y1 + 1e-6));
      for (let j = 0; j + 1 < ys.length; j++) {
        const ym = (ys[j] + ys[j + 1]) / 2; if (cut.some((h) => h[2] < ym && ym < h[3])) continue;
        b(S, a0, a1, ys[j], ys[j + 1], d, d, f, tint(col, 1 + m.r(-jit, jit) + ((i + j) & 1 ? alt : 0)), { jit: 0.012, ao: y0 < 0.15 ? 0.3 : 0, shade });
      }
    }
  };
  // Murs : soubassement de pierre saillant (son dessus est la première prise), pans percés, parement intérieur, arase, sol.
  K.shell = (o = {}) => {
    const { foot = C.stone, wall = C.plaster, cols = () => [], rows = () => [], jit = 0.05, alt = 0, inner = tint(wall, 0.62), stones = true } = o;
    for (let S = 0; S < 4; S++) {
      if (stones) { const cs = []; for (let a = -W + m.r(0.5, 1); a < W - 0.4; a += m.r(0.55, 1.05)) cs.push(a); K.face(S, 0, fh, W, foot, { cols: cs, jit: 0.1, lim: W }); }
      for (const [p, q] of K.spans(S, fh - 0.01, fh, S % 2 ? -FACE : -W, S % 2 ? FACE : W)) b(S, p, q, fh, fh, FACE, W, 'U', tint(foot, 1.12));
      K.face(S, stones ? fh : 0, H, FACE, wall, { cols: cols(S), rows: rows(S), jit, alt, shade: (x, y) => (y > H - 0.03 ? 0.8 : 1) });
      K.face(S, 0, H, W - T, inner, { lim: W - T, f: 'B', only: true, jit: 0.02 });
      b(S, S % 2 ? -(W - T) : -FACE, S % 2 ? W - T : FACE, H, H, W - T, FACE, 'U', tint(wall, 0.7));
    }
    m.put(bx(-(W - T), W - T, 0, 0.02, -(W - T), W - T, 'U'), MAT, tint(C.plankD, 0.7), { ao: 0, jit: 0.02 });
  };
  // Portions [p, q] de a0..a1 que ne coupe aucune baie entre y0 et y1 (lisses, soubassement).
  K.spans = (S, y0, y1, a0, a1) => {
    let L = [[a0, a1]];
    for (const h of holes[S]) if (h[2] < y1 - 1e-3 && h[3] > y0 + 1e-3) L = L.flatMap(([p, q]) => (h[1] <= p || h[0] >= q ? [[p, q]] : [[p, h[0]], [h[1], q]].filter(([u, v]) => v - u > 0.04)));
    return L;
  };
  // Lisse saillante (prise où poser le pied) : coupée aux baies qu'elle croise ; celles de façade et du fond ferment les angles.
  K.rail = (S, y, o = {}) => {
    const { h = 0.14, out = 0.07, col = C.timber, a0 = -FACE, a1 = FACE, f = 'FUDLR' } = o, e = S % 2 ? 0 : out;
    for (const [p, q] of K.spans(S, y - h, y, a0 <= -FACE ? a0 - e : a0, a1 >= FACE ? a1 + e : a1)) b(S, p, q, y - h, y, FACE, FACE + out, f, tint(col, 1 + m.r(-0.06, 0.06)));
  };
  K.rails = (ys, o) => { for (const y of ys) for (let S = 0; S < 4; S++) K.rail(S, y, o); };
  K.post = (S, a, o = {}) => { const { y0 = fh, y1 = H, w = 0.18, out = 0.05, col = C.timber } = o; b(S, a - w / 2, a + w / 2, y0, y1, FACE, FACE + out, 'FLR', tint(col, 1 + m.r(-0.06, 0.06))); };
  K.corners = (o = {}) => { const { w = 0.22, out = 0.05, col = C.timber, y0 = fh, y1 = H } = o, p = FACE + out; for (let S = 0; S < 4; S++) b(S, p - w, p, y0, y1, p - w, p, 'FRLB', col); };
  K.brace = (S, a0, y0, a1, y1, o = {}) => { const { w = 0.13, col = C.timber, d = FACE + 0.035 } = o; K.poly(S, [[a0 - w / 2, y0, d], [a0 + w / 2, y0, d], [a1 + w / 2, y1, d], [a1 - w / 2, y1, d]], col); }; // écharpe : planche en biais
  K.ends = (S, y, as, o = {}) => { const { s = 0.16, len = 0.24, col = C.timber } = o; for (const a of as) b(S, a - s / 2, a + s / 2, y - s, y, FACE, FACE + len, 'FLRUD', tint(col, 1.15)); }; // abouts de poutres, corbeaux
  K.stubs = (S, y, as, o = {}) => { const { s = 0.2, h = 0.14, out = 0.09, col = C.stoneL } = o; for (const a of as) b(S, a - s / 2, a + s / 2, y - h, y, FACE, FACE + out, 'FLRUD', tint(col, 1 + m.r(-0.08, 0.08))); }; // boutisses : pierres qui sortent du parement
  // Porte au milieu de la façade : baie, cadre saillant (le linteau est une prise), vantaux de planches clos, pentures, seuil bas.
  K.door = (o = {}) => {
    const { w = 1, h = 2.05, leaves = 1, col = C.door, frame = C.timber, lintel = 0.16, z = false, step = C.stone, bands = 2 } = o, hw = w / 2, dz = FACE - 0.1, n = Math.max(3, Math.round(w / 0.24));
    K.hole(0, -hw, hw, 0, h, true);
    for (const s of [-1, 1]) { b(0, s < 0 ? -hw - 0.14 : hw, s < 0 ? -hw : hw + 0.14, 0, h + lintel, FACE, FACE + 0.06, 'FLR', frame); b(0, s < 0 ? -hw - 0.02 : hw, s < 0 ? -hw : hw + 0.02, 0, h, W - T, W, s < 0 ? 'R' : 'L', tint(frame, 1.2)); }
    b(0, -hw - 0.22, hw + 0.22, h, h + lintel, FACE, FACE + 0.08, 'FLRUD', tint(frame, 1.1)); b(0, -hw, hw, h, h + 0.02, W - T, FACE, 'D', frame);
    for (let i = 0; i < n; i++) b(0, -hw + (w * i) / n, -hw + (w * (i + 1)) / n, 0.02, h, dz, dz, 'F', tint(col, 1 + m.r(-0.12, 0.12)), { jit: 0.01, ao: 0.25 });
    b(0, -hw, hw, 0.02, h, dz - 0.05, dz - 0.05, 'B', tint(col, 0.7));
    for (let i = 0; i < bands; i++) { const y = h * (0.18 + (0.64 * i) / Math.max(1, bands - 1)); for (const s of leaves > 1 ? [-1, 1] : [1]) b(0, leaves > 1 ? (s < 0 ? -hw + 0.02 : 0.1) : -hw + 0.02, leaves > 1 ? (s < 0 ? -0.1 : hw - 0.02) : hw - 0.22, y, y + 0.07, dz, dz + 0.02, 'FUD', C.iron); }
    if (leaves > 1) b(0, -0.015, 0.015, 0.02, h, dz, dz + 0.006, 'F', C.dark); else b(0, hw - 0.2, hw - 0.12, h * 0.48, h * 0.48 + 0.14, dz, dz + 0.05, 'FLRUD', C.iron);
    if (z) for (const s of leaves > 1 ? [-1, 1] : [1]) { const x0 = leaves > 1 ? (s < 0 ? -hw + 0.08 : 0.08) : -hw + 0.08, x1 = leaves > 1 ? (s < 0 ? -0.08 : hw - 0.08) : hw - 0.08; K.brace(0, s < 0 ? x1 : x0, h * 0.2, s < 0 ? x0 : x1, h * 0.8, { w: 0.14, col: tint(col, 0.8), d: dz + 0.015 }); }
    if (step) b(0, -hw - 0.24, hw + 0.24, 0, 0.11, W, W + 0.4, 'FLRU', step, { ao: 0.3 });
    m.sock('door', [0, 0, W], 180);
  };
  // Fenêtre : baie en retrait, appui saillant de 8 cm (prise), linteau, croisée ; volets ouverts (shut 1) ou clos (2), planches clouées, jardinière.
  K.win = (S, c, w, y0, y1, o = {}) => {
    const { sill = true, lint = true, cross = true, shut = 0, boards = 0, plant = false, glass = C.glass, frame = C.timber, dep = 0.1, sc = C.stoneL } = o, a0 = c - w / 2, a1 = c + w / 2, d = FACE - dep, ym = (y0 + y1) / 2;
    K.hole(S, a0, a1, y0, y1);
    b(S, a0, a1, y0, y1, d, d, 'F', shut === 2 ? tint(C.plank, 1.1) : glass, { jit: shut === 2 ? 0.08 : 0.02 });
    b(S, a0 - 0.02, a0, y0, y1, d, FACE, 'R', tint(frame, 1.25)); b(S, a1, a1 + 0.02, y0, y1, d, FACE, 'L', tint(frame, 1.25)); b(S, a0, a1, y1, y1 + 0.02, d, FACE, 'D', frame); b(S, a0, a1, y0 - 0.02, y0, d, FACE, 'U', tint(frame, 1.4));
    if (sill) b(S, a0 - 0.09, a1 + 0.09, y0 - 0.1, y0, FACE, FACE + 0.08, 'FLRUD', sc);
    if (lint) b(S, a0 - 0.12, a1 + 0.12, y1, y1 + 0.13, FACE, FACE + 0.06, 'FLRUD', frame);
    if (cross && shut !== 2) { b(S, c - 0.025, c + 0.025, y0, y1, d, d + 0.03, 'FLR', tint(frame, 1.3)); b(S, a0, a1, ym - 0.025, ym + 0.025, d, d + 0.03, 'FUD', tint(frame, 1.3)); }
    if (shut === 1) for (const s of [-1, 1]) b(S, s < 0 ? a0 - w / 2 - 0.03 : a1 + 0.03, s < 0 ? a0 - 0.03 : a1 + w / 2 + 0.03, y0, y1, FACE, FACE + 0.04, 'FLRUD', tint(C.plank, 1.15 + m.r(-0.1, 0.1)));
    for (let i = 0; i < boards; i++) { const y = y0 + ((y1 - y0) * (i + 0.5)) / boards, t = m.r(-0.12, 0.12); K.poly(S, [[a0 - 0.14, y - 0.07 - t, FACE + 0.03], [a1 + 0.14, y - 0.07 + t, FACE + 0.03], [a1 + 0.14, y + 0.07 + t, FACE + 0.03], [a0 - 0.14, y + 0.07 - t, FACE + 0.03]], tint(C.plankG, 1 + m.r(-0.15, 0.15))); }
    if (plant) { b(S, a0 - 0.04, a1 + 0.04, y0, y0 + 0.13, FACE - 0.06, FACE + 0.08, 'FLRU', tint(C.plank, 1.2)); for (let i = 0; i < 4; i++) { const a = a0 + (w * (i + 0.5)) / 4; m.put(cone(0.13, m.r(0.2, 0.34), 4), MAT, i % 3 === 1 ? C.herbY : i === 3 ? C.herbP : C.herb, { rot: [0, RY[S] + m.r(0, 1.5), 0], ao: 0, jit: 0.15, at: place(S, a, y0 + 0.24, FACE + 0.01) }); } }
  };
  return K;
}
const place = (S, a, y, d) => [[a, y, d], [d, y, -a], [-a, y, -d], [-d, y, a]][S]; // point du pan S en repère du modèle

// Peau d'un toit : dessus (polygones dans le sens trigonométrique vu de dessus), chants (rives, égouts) et dessous à tv sous le dessus.
function skin(m, MAT, polys, tv, col, o = {}) {
  const { rot = [0, 0, 0], jit = 0.06, edge = 0.72, under = 0.5, tone = null } = o, key = (p) => p.map((v) => Math.round(v * 1000)).join(','), E = new Map(), dn = (p) => [p[0], p[1] - tv, p[2]], side = [], bot = [];
  for (const P of polys) P.forEach((p, i) => E.set(key(p) + '|' + key(P[(i + 1) % P.length]), [p, P[(i + 1) % P.length]]));
  for (const [k, [p, q]] of E) { const [a, c] = k.split('|'); if (!E.has(c + '|' + a)) side.push([q, p, dn(p)], [q, dn(p), dn(q)]); }
  polys.forEach((P, i) => { const T3 = flat(P); m.put(tris(T3), MAT, tint(col, (tone ? tone(P, i) : 1) * (1 + m.r(-jit, jit))), { rot, ao: 0, jit: 0.02 }); for (const [a, c, e] of T3) bot.push([dn(a), dn(e), dn(c)]); });
  if (tv > 0) { m.put(tris(side), MAT, tint(col, edge), { rot, ao: 0, jit: 0.04 }); m.put(tris(bot), MAT, tint(col, under), { rot, ao: 0, jit: 0 }); }
}
const rect = (hx, y, hz) => [[-hx, y, -hz], [-hx, y, hz], [hx, y, hz], [hx, y, -hz]]; // anneau rectangulaire : arêtes 0 (-X), 1 (+Z), 2 (+X), 3 (-Z)
const ngon = (n, r, y, a0 = PI / n) => Array.from({ length: n }, (_, i) => [Math.sin(-a0 - (i * 2 * PI) / n) * r, y, Math.cos(-a0 - (i * 2 * PI) / n) * r]); // anneau à n côtés, sens trigonométrique vu de dessus
function loft(R, skip = () => false) { // pans entre anneaux successifs (du bord vers le faîte) ; un anneau réduit à une ligne ou à un point ferme le toit
  const P = [], same = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1e-4;
  for (let i = 0; i + 1 < R.length; i++) for (let j = 0, n = R[i].length; j < n; j++) {
    if (skip(i, j)) continue; const q = [R[i][j], R[i][(j + 1) % n], R[i + 1][(j + 1) % n], R[i + 1][j]].filter((p, k, L) => !same(p, L[(k + L.length - 1) % L.length])); if (q.length >= 3) P.push(q);
  }
  return P;
}
// Toit à deux pans, faîte le long de X (S = 0) ou de Z (S = 1) : égouts débordants, rives au-delà des pignons ; nx : pans recoupés le
// long du faîte (nuances, suie), sag : faîte qui s'affaisse au milieu. Rend la hauteur du dessus yT(z, x).
function gable(m, MAT, H, k, col, o = {}) {
  const { S = 0, over = 0.26, verge = 0.18, tv = 0.12, n = 3, nx = 1, sag = 0 } = o, E = W + over, L = W + verge, P = [];
  const yT = (z, x = L) => H + (FACE - Math.abs(z)) * k + tv - sag * (1 - (x / L) ** 2) * (1 - Math.abs(z) / E);
  for (let i = 0; i < n; i++) for (let j = 0; j < nx; j++) {
    const z0 = E * (1 - i / n), z1 = E * (1 - (i + 1) / n), x0 = -L + (2 * L * j) / nx, x1 = -L + (2 * L * (j + 1)) / nx;
    P.push([[x0, yT(z0, x0), z0], [x1, yT(z0, x1), z0], [x1, yT(z1, x1), z1], [x0, yT(z1, x0), z1]], [[x1, yT(z0, x1), -z0], [x0, yT(z0, x0), -z0], [x0, yT(z1, x0), -z1], [x1, yT(z1, x1), -z1]]);
  }
  skin(m, MAT, P, tv, col, { rot: [0, RY[S], 0], ...o });
  return { yT, E, L, top: yT(0, L) };
}
// Toit à quatre pans : faîte de demi-longueur r le long de X (r = 0 : pavillon), même débord sur les quatre égouts.
function hip(m, MAT, H, k, col, o = {}) {
  const { over = 0.26, tv = 0.12, n = 3, r = 0 } = o, E = W + over, yT = (z) => H + (FACE - Math.abs(z)) * k + tv, R = [];
  for (let i = 0; i <= n; i++) R.push(rect(r + (E - r) * (1 - i / n), yT(E * (1 - i / n)), E * (1 - i / n)));
  skin(m, MAT, loft(R), tv, col, o);
  return { yT, E, top: yT(0) };
}
// Pignon sous un toit à deux pans (dans le nœud du toit : il part avec lui), au nu du mur du côté S : n lés de planches ou de torchis,
// poinçon et contrefiches (king) ; ymax : pignon coupé sous une croupe.
function gab(m, MAT, S, H, k, col, o = {}) {
  const { n = 2, jit = 0.06, alt = 0, post = C.timber, king = true, ymax = 99 } = o, top = (a) => Math.min(ymax, H + (FACE - Math.abs(a)) * k), ac = FACE - (ymax - H) / k;
  const as = uniq([...Array.from({ length: n + 1 }, (_, i) => -FACE + (2 * FACE * i) / n), 0, ...(ac > 0 ? [-ac, ac] : [])]), put = (g, c) => m.put(g, MAT, c, { rot: [0, RY[S], 0], ao: 0, jit: 0.012 });
  for (let i = 0; i + 1 < as.length; i++) put(tris(flat([[as[i], H, FACE], [as[i + 1], H, FACE], [as[i + 1], top(as[i + 1]), FACE], [as[i], top(as[i]), FACE]].filter((p, j) => j < 2 || p[1] > H + 1e-6))), tint(col, 1 + m.r(-jit, jit) + (i & 1 ? alt : 0)));
  if (king) { put(bx(-0.09, 0.09, H, top(0) - 0.05, FACE, FACE + 0.05, 'FLR'), post); for (const s of [-1, 1]) put(tris(flat([[s * 1.5 - 0.07, H, FACE + 0.035], [s * 1.5 + 0.07, H, FACE + 0.035], [s * 0.16 + 0.07, Math.min(top(0) - 0.2, top(1.5) + 0.3), FACE + 0.035], [s * 0.16 - 0.07, Math.min(top(0) - 0.2, top(1.5) + 0.3), FACE + 0.035]])), post); }
}
// Souche de cheminée au-dessus de l'arase (dans le nœud du toit) : fût de pierre, couronnement saillant, mitre.
function stack(m, MAT, x0, x1, z0, z1, y0, y1, col, o = {}) {
  const { cap = 0.07, pot = true, glow = false } = o, ym = (y0 + y1) / 2;
  m.put(bx(x0, x1, y0, ym, z0, z1, 'FBLR'), MAT, tint(col, 0.95), { ao: 0, jit: 0.07 }); m.put(bx(x0, x1, ym, y1, z0, z1, 'FBLR'), MAT, tint(col, 0.82), { ao: 0, jit: 0.07 });
  m.put(bx(x0 - cap, x1 + cap, y1, y1 + 0.14, z0 - cap, z1 + cap, 'FBLRUD'), MAT, tint(col, 1.1), { ao: 0 });
  if (glow) m.put(bx(x0 + 0.12, x1 - 0.12, y1 + 0.13, y1 + 0.145, z0 + 0.12, z1 - 0.12, 'U'), MAT, C.ember, { ao: 0, jit: 0.2 });
  else if (pot) m.put(cyl(0.11, 0.15, 0.3, 6), MAT, tint(C.tile, 1.05), { at: [(x0 + x1) / 2, y1 + 0.29, (z0 + z1) / 2], ao: 0 });
}

export const MODELS = {
  // Atelier : pans de bois et torchis, large porte à deux vantaux, bandeau de petites fenêtres, lanterneau sur le faîte de bardeaux.
  // On monte par le soubassement, l'appui et le linteau du bandeau (1,15 et 1,75 m), la lisse haute, puis la rive du toit.
  bldg_workshop: { spec: { fit: [5.76, 5.76], h: [5.8, 6.8], tris: 1500, nodes: ['roof_detachable'], socks: ['door', 'perch'] }, build(m) {
    const H = 3, MAT = 'wall_plaster', RM = 'roof_shingle', K = yard(m, MAT, H), k = 0.84;
    K.door({ w: 1.9, h: 2.3, leaves: 2, z: true, bands: 3 });
    const band = (S, a0, a1, n) => { // bandeau : une baie longue recoupée de meneaux
      K.hole(S, a0, a1, 1.15, 1.75); K.b(S, a0, a1, 1.15, 1.75, FACE - 0.1, FACE - 0.1, 'F', C.glass, { jit: 0.02 }); K.b(S, a0 - 0.02, a0, 1.15, 1.75, FACE - 0.1, FACE, 'R', C.timber); K.b(S, a1, a1 + 0.02, 1.15, 1.75, FACE - 0.1, FACE, 'L', C.timber);
      for (let i = 1; i < n; i++) { const a = a0 + ((a1 - a0) * i) / n; K.b(S, a - 0.05, a + 0.05, 1.15, 1.75, FACE - 0.1, FACE + 0.04, 'FLR', C.timber); }
      K.b(S, a0, a1, 1.43, 1.47, FACE - 0.1, FACE - 0.07, 'FUD', tint(C.timber, 1.3));
    };
    band(0, -2.5, -1.3, 3); band(0, 1.3, 2.5, 3); band(1, -2.2, 2.2, 7); band(3, -2.2, 2.2, 7); band(2, -1.6, 1.6, 5);
    K.shell({ cols: (S) => (S % 2 ? [-2.35, 2.35] : [-2.65, -1.15, 1.15, 2.65]), jit: 0.06 });
    K.corners(); K.rails([1.15, 1.89, 2.5]);
    for (let S = 0; S < 4; S++) { for (const a of S === 0 ? [-2.58, 2.58] : S === 2 ? [-1.75, 1.75] : [-2.35, 2.35]) K.post(S, a); for (const s of [-1, 1]) K.brace(S, s * 2.55, 0.6, s * (S === 0 ? 1.4 : 1.7), 1.0, { w: 0.12 }); }
    for (const S of [0, 2]) K.ends(S, H - 0.24, [-2.4, -1.2, 0, 1.2, 2.4]);
    for (const S of [1, 3]) K.rail(S, H, { h: 0.16 });
    m.in('roof_detachable', () => {
      const g = gable(m, RM, H, k, C.shingle, { n: 4, tv: 0.11, tone: (P) => 1 - 0.1 * (P[0][1] < H + 0.8) });
      for (const S of [1, 3]) gab(m, RM, S, H, k, C.plaster, { n: 4 });
      // lanterneau : caisse à claire-voie sur le faîte, petit toit à deux pans
      const y0 = g.top - 0.55, y1 = g.top + 0.42, lx = 1.5, lz = 0.6;
      m.put(bx(-lx, lx, y0, y1, -lz, lz, 'FBLR'), RM, C.plank, { ao: 0, jit: 0.08 });
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) m.put(bx(-lx + 0.12 + i * 0.58, -lx + 0.56 + i * 0.58, y1 - 0.34, y1 - 0.08, s * lz, s * (lz + 0.012), s > 0 ? 'F' : 'B'), RM, C.glass, { ao: 0, jit: 0.02 });
      const R = [rect(lx + 0.16, y1 + 0.02, lz + 0.2), rect(lx + 0.16, y1 + 0.02 + (lz + 0.2) * 0.7, 0)];
      skin(m, RM, loft(R, (i, j) => j % 2 === 0), 0.07, tint(C.shingle, 0.9));
      m.put(bx(-g.L, g.L, g.top - 0.02, g.top + 0.07, -0.11, 0.11, 'FBLRU'), RM, tint(C.shingle, 0.75), { ao: 0 });
    }, [0, H, 0]);
    m.sock('perch', [1.7, H + 0.2 * k + 0.13, W - 0.2]);
  } },

  // Remise : planches brutes sur un solin de pierre, toit à un pan de planches lesté de pierres, bas côté rue.
  // On monte par le solin, les deux lisses clouées (1,1 et 1,7 m) et la rive basse du toit, à 2,4 m côté porte.
  bldg_shed: { spec: { fit: [5.76, 5.76], h: [3.4, 4.2], tris: 1500, nodes: ['roof_detachable'], socks: ['door', 'perch'] }, build(m) {
    const H = 2.4, MAT = 'wall_wood', RM = 'roof_plank', K = yard(m, MAT, H, 0.5), k = 0.2, tv = 0.09, E = W + 0.24, L = W + 0.2, yT = (z) => H + (FACE - z) * k + tv;
    K.door({ w: 1, h: 2.0, z: true, lintel: 0.12, col: C.plankG });
    K.win(3, -0.4, 0.7, 1.1, 1.62, { cross: false, sc: C.plank, shut: 0 }); K.win(1, 0.9, 0.7, 1.1, 1.62, { cross: false, sc: C.plank, shut: 2 });
    const boards = () => { const cs = []; for (let a = -FACE + m.r(0.3, 0.44); a < FACE - 0.2; a += m.r(0.3, 0.46)) cs.push(a); return cs; };
    K.shell({ wall: C.plank, cols: boards, jit: 0.1, alt: -0.08, foot: C.stoneD });
    K.corners({ w: 0.2, col: C.plankD }); K.rails([1.1, 1.7], { h: 0.13, col: C.plankD }); for (const S of [0, 1, 2, 3]) K.rail(S, H, { h: 0.13, out: 0.06, col: C.plankD });
    for (const S of [1, 3]) K.brace(S, S === 1 ? -2.6 : 2.6, 0.55, S === 1 ? -1.2 : 1.2, 1.0, { col: C.plankD });
    m.in('roof_detachable', () => {
      const n = 11, P = []; for (let i = 0; i < n; i++) { const x0 = -L + (2 * L * i) / n, x1 = -L + (2 * L * (i + 1)) / n; P.push([[x0, yT(E), E], [x1, yT(E), E], [x1, yT(-E), -E], [x0, yT(-E), -E]]); }
      skin(m, RM, P, tv, C.board, { jit: 0.12, edge: 0.8 });
      for (let i = 1; i < n; i += 2) { const x = -L + (2 * L * i) / n; m.put(tris(flat([[x - 0.04, yT(E) + 0.035, E], [x + 0.04, yT(E) + 0.035, E], [x + 0.04, yT(-E) + 0.035, -E], [x - 0.04, yT(-E) + 0.035, -E]])), RM, tint(C.board, 0.7), { ao: 0 }); } // couvre-joints
      for (const [x, z, r] of [[-1.9, 1.2, 0.2], [0.7, -0.6, 0.24], [2.1, 1.9, 0.17], [-0.6, -2.2, 0.19]]) m.put(ball(r, 5, 3), RM, tint(C.stone, 1.1), { at: [x, yT(z) + r * 0.45, z], sc: [1.2, 0.7, 1], ao: 0, jit: 0.12 }); // pierres qui lestent les planches
      // haut des murs sous le pan : fond et joues, en planches
      const top = (a) => H + (FACE + a) * k; // en repère du flanc +X, a = -z
      for (let i = 0; i < 9; i++) { const a0 = -FACE + (2 * FACE * i) / 9, a1 = -FACE + (2 * FACE * (i + 1)) / 9; m.put(bx(a0, a1, H, H + 2 * FACE * k, FACE, FACE, 'F'), RM, tint(C.plank, 1 + m.r(-0.1, 0.1)), { rot: [0, RY[2], 0], ao: 0, jit: 0.012 }); }
      for (const S of [1, 3]) { const t = S === 1 ? top : (a) => top(-a); for (let i = 0; i < 6; i++) { const a0 = -FACE + (2 * FACE * i) / 6, a1 = -FACE + (2 * FACE * (i + 1)) / 6, Q = [[a0, H, FACE], [a1, H, FACE], [a1, t(a1), FACE], [a0, t(a0), FACE]].filter((p, j) => j < 2 || p[1] > H + 1e-6); if (Q.length > 2) m.put(tris(flat(Q)), RM, tint(C.plank, 1 + m.r(-0.1, 0.1)), { rot: [0, RY[S], 0], ao: 0, jit: 0.012 }); } }
    }, [0, H, 0]);
    m.sock('perch', [1.6, yT(W - 0.25) + 0.01, W - 0.25]);
  } }
};
