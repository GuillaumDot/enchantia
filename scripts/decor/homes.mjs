// scripts/decor/homes.mjs — Habitat hors des trois maisons de bourg : masure, chaumière, demeure à encorbellement, ferme, cabane de
// rondins, hutte sur pilotis. Même contrat que houses.mjs (house_kit.mjs), sauf la hutte, posée telle quelle sur les lieux d'eau.
// On monte par ce qu'on voit : soubassement, appuis de fenêtre, lisses, abouts, rive du toit (sock_perch).
import { cyl } from './kit.mjs';
import { face, bx, bar, pole, mk, shell, band, posts, stud, brace, win, door, pan, roll, gableRoof, hipRoof, rake, gable, chimney, dormer, battens, stones, tint, C, W, T, DW, DH, PI, SIDES } from './house_kit.mjs';

// Rondin équarri à la hache : nu, deux chanfreins, bouts ; une rainure de 6 cm sépare deux rondins (on y prend pied).
const log = (a, b, y, z, h = 0.125) => { const e = [z - 0.1, z], P = [[y - h, e[0]], [y - h * 0.45, e[1]], [y + h * 0.45, e[1]], [y + h, e[0]], [y + h, z - 0.24], [y - h, z - 0.24]], mid = [(a + b) / 2, y, z - 0.12], out = [];
  for (const i of [0, 1, 2, 3]) { const [p, q] = [P[i], P[i + 1]]; out.push(...face([[a, p[0], p[1]], [b, p[0], p[1]], [b, q[0], q[1]], [a, q[0], q[1]]], mid)); }
  for (const u of [a, b]) out.push(...face(P.map(([yy, zz]) => [u, yy, zz]), mid)); return out; };
const RN = ['roof_detachable'], SK = ['door', 'perch'];
export const MODELS = {
  // Masure : planches dépareillées sur un solin bas, une fenêtre condamnée, toit de planches rapiécé, tuyau de poêle coudé.
  // On monte par le solin, les lisses clouées en travers et les rapiéçages, puis la rive à 2,2 m.
  bldg_shack: { spec: { fit: [6, 6], h: [3.6, 4.6], tris: 1300, nodes: RN, socks: SK }, build(m) {
    const H = 2.3, K = mk(m, 'wall_wood', 'roof_plank', H), S = W + 0.26, X0 = W + 0.2, ye = 2.12, tp = 0.55, yr = ye + S * tp, ys = (z) => ye + (S - Math.abs(z)) * tp, g = 0x4b443a, d = 0x352a1f;
    shell(K, { cw: g, fh: 0.42, fp: 0.07 }); posts(K, 0.42, H, 0.18, 0.05, d);
    band(K, 1.0, 1.12, 0.085, 0x5a4c39); band(K, 1.66, 1.78, 0.085, 0x54432f); band(K, 2.14, 2.26, 0.05, d);
    SIDES.forEach((yaw, i) => battens(K, yaw, 0.42, 2.14, [[-1.6, 0], [0.8], [], [-1.1]][i], g, { st: 0.4, clear: 0.5 }));
    door(K, { col: 0x453728, fr: d, step: 0x3f382e }); win(K, 0, -1.6, { y: 1.12, w: 0.5, h: 0.5, sh: null }); win(K, PI / 2, 0.8, { y: 1.12, w: 0.5, h: 0.5, sh: null }); win(K, -PI / 2, -1.1, { y: 1.12, w: 0.5, h: 0.5, sh: null });
    for (const [yaw, u, y, a] of [[PI / 2, 0.8, 1.3, 0.1], [PI / 2, 0.8, 1.48, -0.14], [0, 1.7, 0.75, 0.05], [PI, -1.2, 1.36, -0.08], [PI, 1.3, 1.4, 0.12], [-PI / 2, 1.3, 1.38, -0.06]]) brace(K, yaw, u - 0.55, y - a, u + 0.55, y + a, tint(0x5c5142, K.r(0.8, 1.15)), { w: 0.17, d: 0.075 }); // planches clouées de travers
    for (const s of [1, -1]) for (let i = 0; i < 9; i++) { const a = -X0 + (2 * X0 * i) / 9, b = a + (2 * X0) / 9 + 0.02, e = K.r(-0.1, 0.12), j = K.r(-0.03, 0.05); pan(K, 0x4a4033, [a, ye - e * tp + j, s * (S + e)], [b, ye - e * tp + j, s * (S + e)], [b, yr + j, 0], [a, yr + j, 0], { n: 1, st: 0.03, th: 0.07, dark: 0, jit: 0.24 }); } // planches du toit, chacune sa longueur
    for (const [x, s, z, w, l] of [[-1.5, 1, 1.7, 0.9, 0.7], [1.2, 1, 0.9, 0.7, 0.8], [0.4, -1, 1.6, 1.1, 0.6]]) { const a = x - w / 2, b = x + w / 2, y = (q) => ys(q) + 0.1; pan(K, 0x66573f, [a, y(z + l / 2), s * (z + l / 2)], [b, y(z + l / 2) + 0.03, s * (z + l / 2)], [b, y(z - l / 2), s * (z - l / 2)], [a, y(z - l / 2), s * (z - l / 2)], { n: 1, st: 0.03, th: 0.05, dark: 0 }); }
    roll(K, [-X0 - 0.04, yr + 0.05, 0], [X0 + 0.04, yr + 0.02, 0], 0.09, d);
    for (const yaw of [PI / 2, -PI / 2]) { gable(K, yaw, [[-W, H], [W, H], [W, ys(W) - 0.03], [0, yr - 0.05], [-W, ys(W) - 0.03]], W, tint(g, 0.92)); battens(K, yaw, H, (u) => ys(u) - 0.1, [], g, { roof: 1, st: 0.6 }); rake(K, yaw, -S, ye, 0, yr, X0 + 0.02, d, { w: 0.14 }); rake(K, yaw, S, ye, 0, yr, X0 + 0.02, d, { w: 0.14 }); }
    K.R(pole([1.7, ys(1.1) - 0.1, -1.1], [1.7, yr + 0.35, -1.1], 0.11, 0.11, 6), C.iron); K.R(pole([1.7, yr + 0.32, -1.1], [1.98, yr + 0.62, -1.1], 0.11, 0.1, 6, false), tint(C.iron, 1.2)); // tuyau de poêle
    m.sock('door', [0, 0, W], 180); m.sock('perch', [1.6, ys(W - 0.1) + 0.08, W - 0.1], 0);
  } },
  // Chaumière : torchis clair sur pierre, chaume épais très pentu à croupettes, lucarne en œil sous le chaume, souche de moellons,
  // jardinières aux fenêtres. On monte par le soubassement, la jardinière, la lisse, puis la lèvre du chaume.
  bldg_cottage: { spec: { fit: [6, 6], h: [5.6, 7], tris: 1500, nodes: RN, socks: SK }, build(m) {
    const H = 2.6, K = mk(m, 'wall_plaster', 'roof_thatch', H), S = W + 0.45, X0 = W + 0.36, ye = 2.36, tp = 1.0, yr = ye + S * tp, ys = (z) => ye + (S - Math.abs(z)) * tp, tb = 0x3a2918, yh = yr - 1.25;
    shell(K, { cw: C.daub, fh: 0.6, fp: 0.1 }); posts(K, 0.6, H, 0.2, 0.05, tb); band(K, 1.75, 1.86, 0.07, tb);
    door(K, { col: 0x3b4a35 });
    const box = (yaw, u) => { win(K, yaw, u, { sh: 0x3b4a35 }); K.P(bx(u - 0.4, u + 0.4, 1.02, 1.17, W, W + 0.12, 'B'), 0x4b3520, yaw); for (let i = 0; i < 4; i++) K.P(bx(u - 0.36 + i * 0.19, u - 0.21 + i * 0.19, 1.17, 1.17 + K.r(0.09, 0.17), W + 0.01, W + 0.11, 'BD'), [0x42562c, 0x7a3a30, 0x4c6330, 0x8a7434][i], yaw, { jit: 0.16 }); }; // jardinière fleurie
    for (const u of [-1.7, 1.7]) box(0, u); box(PI / 2, 0.6); box(-PI / 2, -0.7); win(K, PI, -1.1, { sh: 0x3b4a35 }); win(K, PI, 1.3, { sh: 0x3b4a35 });
    for (const [yaw, a, b] of [[PI / 2, -2.6, -1.2], [-PI / 2, 2.6, 1.2], [PI, -2.6, -2.0], [PI, 2.6, 2.2]]) brace(K, yaw, a, 0.65, b, 1.75, tb);
    const L = X0, q = 1.25 / tp; // croupettes : le haut de chaque pignon est coupé par un petit pan
    for (const s of [1, -1]) { const y = s > 0 ? 0 : PI, o = { n: 5, st: 0.06, th: 0.26, yaw: y, jit: 0.08 };
      pan(K, C.thatch, [-L, ye, S], [L, ye, S], [L, yh, S - (yh - ye) / tp], [-L, yh, S - (yh - ye) / tp], o); pan(K, C.thatch, [-L, yh, q], [L, yh, q], [L - 0.9, yr, 0], [-L + 0.9, yr, 0], { ...o, n: 2, th: 0 });
      pan(K, tint(C.straw, 0.86), [q + 0.02, yh - 0.02, L + 0.02].map((v, i) => (i === 0 ? -q : v)), [q, yh - 0.02, L + 0.02], [0, yr, L - 0.9], [0, yr, L - 0.9], { n: 2, st: 0.05, th: 0.22, yaw: s * PI / 2 }); }
    for (let i = 0; i < 6; i++) { const a = -L + 0.86 + i * (2 * L - 1.72) / 6; roll(K, [a, yr + 0.04, 0], [a + (2 * L - 1.72) / 6 - 0.02, yr + 0.04, 0], i & 1 ? 0.2 : 0.23, C.straw); } // faîtière de paille tressée
    for (const yaw of [PI / 2, -PI / 2]) { gable(K, yaw, [[-W, H], [W, H], [W, ys(W) - 0.05], [q, yh - 0.05], [-q, yh - 0.05], [-W, ys(W) - 0.05]], W, tint(C.daub, 0.97)); K.R(bx(-W, W, H - 0.02, H + 0.1, W, W + 0.07, 'B'), tb, yaw); for (const u of [-1.3, 1.3]) stud(K, yaw, u, H + 0.1, ys(1.3) - 0.35, tb, { roof: 1 }); win(K, yaw, 0, { y: 3.1, w: 0.5, h: 0.5, sh: null, roof: 1, fr: tb }); }
    dormer(K, 0, 0, W - 0.5, ys, tp, { w: 1.1, h: 0.46, p: 0.45, ov: 0.18, cw: C.daub, cr: C.thatch, fr: tb });
    chimney(K, -1.9, -0.5, ys(0.5) - 0.5, yr + 0.55, 0.62, 0.62, C.stone); for (const [x, z] of [[1.9, 1.6], [-0.9, 2.3], [2.3, -1.4]]) K.R(face([[x - 0.35, ys(Math.abs(z) + 0.2) + 0.1, z + Math.sign(z) * 0.2], [x + 0.3, ys(Math.abs(z) + 0.25) + 0.1, z + Math.sign(z) * 0.25], [x + 0.36, ys(Math.abs(z) - 0.2) + 0.1, z - Math.sign(z) * 0.2], [x - 0.2, ys(Math.abs(z) - 0.28) + 0.1, z - Math.sign(z) * 0.28]]), C.moss, 0, { jit: 0.1 }); // mousse
    m.sock('perch', [1.8, ys(W - 0.05) + 0.1, W - 0.05], 0);
  } },
  // Demeure : rez-de-chaussée de pierre, auvent d'ardoise à 3,4 m, étage à pans de bois en encorbellement, oriel, haut toit à croupes,
  // deux lucarnes, trois souches. On monte par le soubassement, les cordons et boutisses jusqu'à l'auvent, où l'on se tient.
  bldg_manor: { spec: { fit: [6, 6], h: [8, 10], tris: 2100, nodes: RN, socks: SK }, build(m) {
    const H = 3.4, K = mk(m, 'wall_stone', 'roof_slate', H), tb = C.timber, U = W + 0.2, y2 = 5.75, S = U + 0.34, yr = 9.0, xr = 1.35, ye = 5.6, tp = (yr - ye) / S, ws = { sh: null, fr: 0x2a2620, sill: C.pale, jamb: C.pale, head: 0.14, w: 0.7, h: 0.85 };
    shell(K, { cw: C.ashlar, cf: 0x45423b, fp: 0.09 }); for (const yaw of SIDES) for (let i = 0; i < 5; i++) { const a = i & 1 ? 0.56 : 0.3, b = 0.86 - a, y = 0.56 + i * 0.47; K.P(bx(W + 0.04 - a, W + 0.04, y, y + 0.45, W + 0.04 - b, W + 0.04, 'DLB'), tint(C.pale, K.r(0.88, 1.08)), yaw, { jit: 0.08 }); }
    band(K, 2.42, 2.54, 0.1, C.pale); band(K, 2.92, 3.04, 0.12, C.pale); door(K, { fr: C.pale, col: 0x40281a, jw: 0.2, lint: 0.12 });
    for (const u of [-1.75, 1.75]) win(K, 0, u, ws); for (const u of [-1.3, 1.3]) { win(K, PI / 2, u, ws); win(K, -PI / 2, u, ws); win(K, PI, u, ws); }
    for (const yaw of SIDES) stones(K, yaw, yaw ? [[0, 0.95], [-2.4, 1.5], [2.45, 1.5], [0.1, 1.55], [-2.35, 2.05], [2.4, 2.05], [0, 2.1]] : [[-2.5, 0.95], [2.5, 1.5], [-2.5, 1.95], [2.55, 2.05], [-0.98, 1.55], [0.98, 1.0]], C.ashlar);
    for (const yaw of SIDES) { // auvent, puis étage en encorbellement (dans le toit : il part avec lui quand on entre)
      pan(K, C.slate, [-W - 0.45, 3.3, W + 0.45], [W + 0.45, 3.3, W + 0.45], [U, 3.78, U], [-U, 3.78, U], { n: 2, st: 0.04, th: 0.1, yaw });
      K.R(bx(-U, U, 3.6, y2, U - 0.2, U, 'BD'), tint(C.plaster, K.r(0.95, 1.05)), yaw, { jit: 0.025 });
      K.R(bx(-U - 0.05, U + 0.05, 3.76, 3.92, U, U + 0.06, 'B'), tb, yaw); K.R(bx(-U - 0.05, U + 0.05, 4.62, 4.74, U, U + 0.06, 'B'), tb, yaw); K.R(bx(-U - 0.06, U + 0.06, 5.55, 5.72, U, U + 0.08, 'B'), tb, yaw);
      K.R(bx(U - 0.18, U + 0.06, 3.76, y2, U - 0.18, U + 0.06, 'DU'), tint(tb, 1.1), yaw);
      for (const u of [-1.5, 1.5]) { win(K, yaw, u, { y: 4.78, w: 0.6, h: 0.66, z: U, roof: 1, sh: null }); for (const s of [-1, 1]) stud(K, yaw, u + s * 0.42, 3.92, 5.55, tb, { z: U, roof: 1 }); }
      for (const s of [-1, 1]) { brace(K, yaw, s * 2.85, 3.95, s * 2.1, 4.6, tb, { z: U, roof: 1 }); brace(K, yaw, s * 0.95, 3.95, s * 0.2, 4.6, tb, { z: U, roof: 1 }); }
    }
    const zo = U + 0.42; K.R(bx(-0.62, 0.62, 4.1, 5.5, U, zo, 'BD'), C.plaster); for (const s of [-1, 1]) K.R(bx(s * 0.62 - 0.06, s * 0.62 + 0.06, 4.1, 5.5, zo - 0.06, zo + 0.04), tb); win(K, 0, 0, { y: 4.62, w: 0.9, h: 0.7, z: zo, roof: 1, sh: null }); K.R(bx(-0.72, 0.72, 4.0, 4.14, U, zo + 0.08, 'B'), tb); K.R(face([[-0.8, 5.46, zo + 0.14], [0.8, 5.46, zo + 0.14], [0.6, 5.95, U], [-0.6, 5.95, U]]), C.slate); // oriel au-dessus de la porte
    hipRoof(K, C.slate, { ye, yr, S, xr, n: 6, st: 0.045, th: 0.12, jit: 0.06, rc: 0x43474e });
    for (const u of [-1.35, 1.35]) dormer(K, 0, u, U - 0.55, (z) => ye + (S - Math.abs(z)) * tp, tp, { w: 0.85, h: 0.7, cw: C.plaster, cr: C.slate });
    chimney(K, -xr - 0.1, 0, yr - 0.9, yr + 0.6, 0.6, 0.6, tint(C.ashlar, 0.95), { pots: 2 }); chimney(K, xr + 0.1, 0, yr - 0.9, yr + 0.6, 0.6, 0.6, tint(C.ashlar, 0.95), { pots: 2 }); chimney(K, 0, -1.7, 6.9, 9.2, 0.56, 0.5, C.stone);
    m.sock('perch', [1.9, 3.62, W + 0.24], 0);
  } },
  // Ferme : pierre jusqu'à l'appui, planches au-dessus, toit de bardeaux moussus dissymétrique (court sur la cour, long derrière),
  // porte à fenil dans le pignon avec sa poulie. On monte par le muret, les lisses, puis la rive de la cour.
  bldg_farm: { spec: { fit: [6, 6], h: [4.8, 6.2], tris: 1450, nodes: RN, socks: SK }, build(m) {
    const H = 2.6, K = mk(m, 'wall_wood', 'roof_shingle', H), tb = C.timber, bd = 0x54402b, X0 = W + 0.3, zr = 0.9, Sf = W + 0.4, Sb = W + 0.5, yr = 5.1, ye = 2.42, tf = (yr - ye) / (Sf - zr), tk = (yr - ye) / (Sb + zr), ys = (z) => (z > zr ? ye + (Sf - z) * tf : ye + (Sb + z) * tk);
    shell(K, { cw: bd, cf: C.stone, fh: 1.05, fp: 0.06 }); posts(K, 1.05, H, 0.22, 0.05, tb); band(K, 1.75, 1.86, 0.07, tb); band(K, 2.3, 2.42, 0.08, tb);
    for (const yaw of SIDES) stones(K, yaw, yaw ? [[-1.9, 0.55], [-0.5, 0.5], [0.9, 0.58], [2.2, 0.5]] : [[-2.4, 0.55], [-1.2, 0.5], [1.25, 0.55], [2.3, 0.5]], C.pale, { z: W + 0.05 });
    const WN = [[-1.75, 1.75], [0.9], [-1.4, 1.4], [-1]]; SIDES.forEach((yaw, i) => { for (const u of WN[i]) win(K, yaw, u, { y: 1.2, h: 0.52, sh: 0x6a3a26 }); battens(K, yaw, 1.05, 2.3, i ? WN[i] : [...WN[i], 0], bd, { clear: 0.7 }); });
    door(K, { col: 0x6a3a26 });
    pan(K, C.shingle, [-X0, ye, Sf], [X0, ye, Sf], [X0, yr, zr], [-X0, yr, zr], { n: 5, th: 0.11 }); pan(K, C.shingle, [-X0, ye, -Sb], [X0, ye, -Sb], [X0, yr, zr], [-X0, yr, zr], { n: 8, th: 0.11 });
    for (let i = 0; i < 6; i++) roll(K, [-X0 + i * X0 / 3, yr + 0.03, zr], [-X0 + (i + 1) * X0 / 3 - 0.03, yr + 0.03, zr], i & 1 ? 0.1 : 0.12, 0x3a2f1d);
    for (const [x, z, a, b] of [[-1.6, -1.9, 1.3, 0.8], [1.4, -2.6, 1.0, 0.5], [2.0, 2.0, 0.7, 0.6], [0.3, -0.6, 0.8, 0.5]]) K.R(face([[x - a / 2, ys(z - b / 2) + 0.07, z - b / 2], [x + a / 2, ys(z - b * 0.4) + 0.07, z - b * 0.4], [x + a * 0.4, ys(z + b / 2) + 0.07, z + b / 2], [x - a * 0.45, ys(z + b * 0.35) + 0.07, z + b * 0.35]]), C.moss, 0, { jit: 0.12 }); // mousse
    for (const [yaw, q] of [[PI / 2, -1], [-PI / 2, 1]]) { // pignons (u = q·z)
      gable(K, yaw, [[-W, H], [W, H], [W, ys(q * W) - 0.03], [q * zr, yr - 0.06], [-W, ys(-q * W) - 0.03]], W, tint(bd, 0.95)); battens(K, yaw, H, (u) => ys(q * u) - 0.12, [q * zr], bd, { roof: 1, clear: 0.5 });
      rake(K, yaw, q * (Sf + 0.03), ye, q * zr, yr, X0 + 0.02, tb, { w: 0.18 }); rake(K, yaw, -q * (Sb + 0.03), ye, q * zr, yr, X0 + 0.02, tb, { w: 0.18 }); K.R(bx(-W, W, H - 0.04, H + 0.08, W, W + 0.07, 'B'), tb, yaw);
    }
    K.R(bx(-zr - 0.42, -zr + 0.42, 2.95, 4.1, W, W + 0.05, 'B'), 0x6a3a26, PI / 2, { jit: 0.1 }); K.R(bx(-zr - 0.5, -zr + 0.5, 4.1, 4.2, W, W + 0.08, 'B'), tb, PI / 2); K.R(bx(-zr - 0.05, -zr + 0.05, 4.5, 4.62, W, W + 0.75, 'B'), tb, PI / 2); K.R(bx(-zr - 0.07, -zr + 0.07, 4.3, 4.5, W + 0.55, W + 0.69), C.iron, PI / 2); // porte à fenil et poulie
    chimney(K, -1.8, 0.35, ys(0.35) - 0.4, yr + 0.55, 0.62, 0.56, C.stone);
    m.sock('perch', [1.75, ys(W - 0.05) + 0.06, W - 0.05], 0);
  } },
  // Cabane de trappeur : rondins croisés aux angles, toit de bardeaux chargé de rondins de rive, pignon sur la clairière, souche de
  // galets, bois de cerf au-dessus de la porte. Chaque rondin est une prise : la plus facile des maisons.
  bldg_cabin: { spec: { fit: [6.2, 6.2], h: [4.6, 5.8], tris: 1500, nodes: RN, socks: SK }, build(m) {
    const H = 2.6, K = mk(m, 'wall_wood', 'roof_shingle', H), S = W + 0.38, tp = 0.78, ye = 2.36, yr = ye + S * tp, ys = (x) => ye + (S - Math.abs(x)) * tp, lg = 0x4a3421, X1 = W + 0.42;
    shell(K, { cw: 0x241a10, cf: C.stone, fh: 0.22, fp: 0.06, zw: W - 0.12 });
    const WN = [[-1.7, 1.7], [0.5], [0], [-0.6]]; SIDES.forEach((yaw, i) => { for (let j = 0; j < 8; j++) { const y = 0.36 + j * 0.3 + (i & 1 ? 0.14 : 0), e = 0.12, cut = i ? [] : y < DH + 0.1 ? [0] : []; if (y > H - 0.02) continue;
      for (const [a, b] of cut.length ? [[-W - e, -DW - 0.12], [DW + 0.12, W + e]] : [[-W - e, W + e]]) { K.P(log(a, b, y, W + 0.06 + K.r(-0.02, 0.02)), tint(lg, K.r(0.82, 1.18)), yaw, { jit: 0.06 }); } } // rondins
      for (const u of WN[i]) win(K, yaw, u, { y: 1.2, w: 0.55, h: 0.5, z: W + 0.03, sh: i ? null : 0x5a4126, jamb: C.timber, head: 0.1 }); });
    door(K, { col: 0x5a3f26, z: W + 0.02 });
    gableRoof(K, 0x463722, { ye, yr, S, X0: W + 0.25, X1, n: 6, st: 0.05, th: 0.1, yaw: PI / 2, rc: 0x35291a, rr: 0.12 });
    for (const yaw of [0, PI]) { gable(K, yaw, [[-W, H - 0.1], [W, H - 0.1], [W, ys(W) - 0.03], [0, yr - 0.06], [-W, ys(W) - 0.03]], W - 0.12, 0x241a10); for (let j = 0; j < 7; j++) { const y = H + 0.12 + j * 0.3, w = (yr - 0.2 - y) / tp; if (w > 0.25) K.R(log(-w, w, y, W + 0.06), tint(lg, K.r(0.82, 1.15)), yaw, { jit: 0.06 }); } }
    for (const s of [-1, 1]) K.R(pole([s * (S - 0.02), ye + 0.12, -W - 0.4], [s * (S - 0.02), ye + 0.12, W + 0.55], 0.1, 0.1, 5, false), tint(lg, 1.1)); // rondins de rive
    for (const s of [-1, 1]) for (const [a, b] of [[[0.06, 2.42], [0.42, 2.72]], [[0.42, 2.72], [0.4, 3.0]], [[0.28, 2.6], [0.24, 2.92]]]) K.R(bar([s * a[0], a[1], W + 0.12], [s * b[0], b[1], W + 0.16], 0.045), 0x8a7a5c); // bois de cerf
    chimney(K, 1.55, -1.3, ys(1.55) - 0.5, yr + 0.5, 0.72, 0.72, C.stone); m.sock('perch', [S - 0.35, ys(S - 0.35) + 0.12, 0.6], 90);
  } },
  // Hutte sur pilotis (roselières, marais) : quatre pieux contreventés, plancher à 1,55 m avec garde-corps, hutte de clayonnage, toit de
  // roseau à deux pans. On monte par l'échelle de la façade jusqu'au plancher ; de là, l'appui et la rive du toit.
  stilt_hut: { spec: { fit: [3.2, 3.2], h: [4.6, 5.1], tris: 1140, nodes: RN, socks: SK }, build(m) {
    const F = 1.55, H = 3.35, K = mk(m, 'wall_wood', 'roof_thatch', H), P = 1.32, wd = 0x4d3a26, dk = 0x33261a, a = 1.05, zb = -1.4, zf = 0.62, S = 1.5, tp = 0.95, yr = 3.2 + S * tp, ys = (x) => 3.2 + (S - Math.abs(x)) * tp, zc = (zb + zf) / 2;
    for (const [x, z] of [[-P, -P], [P, -P], [-P, P], [P, P]]) { K.P(pole([x * 1.05, 0, z * 1.05], [x, z > 0 ? F + 0.85 : F, z], 0.12, 0.1, 6), tint(dk, K.r(0.9, 1.15))); K.P(cyl(0.13, 0.2, 0.22, 6), C.moss, 0, { at: [x * 1.05, 0.11, z * 1.05] }); }
    for (const [p, q] of [[[-P, 0.35, -P], [P, 1.3, -P]], [[-P, 0.35, P], [-P, 1.3, -P]], [[P, 0.35, -P], [P, 1.3, P]]]) K.P(pole(p, q, 0.055, 0.055, 5), dk); // contreventement
    for (const z of [-P, P]) K.P(bx(-1.5, 1.5, F - 0.2, F - 0.06, z - 0.08, z + 0.08), dk);
    for (let i = 0; i < 8; i++) { const z = -1.5 + i * 0.375; K.P(bx(-1.5 + K.r(-0.03, 0.03), 1.5 + K.r(-0.03, 0.03), F - 0.06, F, z, z + 0.355), tint(wd, K.r(0.82, 1.18))); } // plancher
    K.P(bx(-a, a, F, H - 0.05, zf - 0.08, zf, 'D'), wd); for (const [x0, x1] of [[-a, -a + 0.08], [a - 0.08, a]]) K.P(bx(x0, x1, F, H - 0.05, zb, zf, 'D'), tint(wd, 0.92)); K.P(bx(-a, a, F, H - 0.05, zb, zb + 0.08, 'D'), tint(wd, 0.88));
    for (let i = 0; i < 9; i++) { const u = -a + 0.08 + i * 0.24; if (Math.abs(u) > 0.42) K.P(bx(u - 0.03, u + 0.03, F, H - 0.05, zf, zf + 0.04, 'BD'), dk); K.P(bx(u - 0.03, u + 0.03, F, H - 0.05, zb - 0.04, zb, 'FD'), dk); }
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const z = zb + 0.17 + i * 0.34; K.P(bx(s * a - (s < 0 ? 0.04 : 0), s * a + (s > 0 ? 0.04 : 0), F, H - 0.05, z - 0.03, z + 0.03, 'D'), dk); }
    K.P(bx(-0.36, 0.36, F, F + 1.5, zf, zf + 0.03, 'BD'), 0x1c150e); K.P(bx(-0.36, 0.02, F, F + 1.45, zf + 0.03, zf + 0.06, 'BD'), 0x5c472c); K.P(bx(-0.46, 0.46, F + 1.5, F + 1.6, zf, zf + 0.08, 'B'), dk); // porte de clayonnage entrouverte
    for (const s of [-1, 1]) { K.P(pole([s * P, F + 0.8, P], [s * 0.42, F + 0.8, P], 0.045, 0.045, 5, false), wd); K.P(pole([s * 0.42, F, P], [s * 0.42, F + 0.9, P], 0.05, 0.05, 5), wd); K.P(pole([s * P, F + 0.8, P], [s * P, F + 0.8, zf - 0.1], 0.045, 0.045, 5, false), wd); K.P(pole([s * 0.27, 0, 1.56], [s * 0.27, F + 0.5, 1.44], 0.04, 0.04, 5), wd); } // garde-corps et montants
    for (let i = 0; i < 5; i++) K.P(bx(-0.3, 0.3, 0.26 + i * 0.29, 0.31 + i * 0.29, 1.47, 1.56), tint(wd, 1.2)); // échelons
    gableRoof(K, C.reed, { ye: 3.2, yr, S, X0: zf + 0.45 - zc + zc + 0.0, X1: -zb + 0.24, n: 4, st: 0.05, th: 0.16, yaw: -PI / 2, rc: 0x6b6440, rr: 0.12 });
    for (const [yaw, z] of [[0, zf], [PI, -zb]]) gable(K, yaw, [[-a, H - 0.06], [a, H - 0.06], [a, ys(a) - 0.05], [0, yr - 0.1], [-a, ys(a) - 0.05]], z, 0x3f3322);
    m.sock('door', [0, 0, 1.6], 180); m.sock('perch', [0, F, 1.02], 180);
  } }
};
