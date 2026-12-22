// scripts/decor/houses.mjs — Les trois styles de la maison de bourg simple : colombage, pierre, bois (les autres logis : homes.mjs).
// Chacune a sa forme de toit, sa matière et son signe, lisibles de haut.
// Contrat commun : la pièce EST la parcelle (3 x 3 cases) ; murs en anneau de 5,76 x 5,76 m centré (x et z de -2,88 à
// 2,88), épais de 0,28 m, porte de 1,0 x 2,05 m au milieu de la façade +Z (vantail fermé dans l'ouverture), rien ne dépasse de plus
// de 0,12 m sous 1,8 m. Deux matières : les murs (pierre, enduit, bois, porte, volets en couleurs de sommets) et le toit, seul dans
// le nœud roof_detachable (origine au centre, à hauteur de rive) avec tout ce qui disparaît avec lui (pignons, souche, lucarnes).
// On monte par ce qu'on voit : dessus du soubassement (0,55 m), appuis de fenêtre (1,15 m), lisse (1,85 m), sablière ou abouts de
// solives (2,5 m), rive du toit ; sock_perch = où l'on se tient sur le toit, sock_door = le seuil (on entre en regardant vers -Z).
// Les pièces sont dessinées sur la façade +Z (u le long du mur, y, z vers le dehors) puis tournées sur les quatre côtés (lacet).
import { face, bx, bar, mk, shell, band, posts, stud, brace, win, door, pan, roll, gableRoof, rake, gable, chimney, dormer, tint, C, W, DH, PI, SIDES } from './house_kit.mjs';

export const MODELS = {
  // Maison de bourg à pans de bois et torchis : toit de tuiles à deux pans (faîte le long de la rue), lucarne au-dessus de la porte,
  // souche au faîte. On monte par le soubassement, l'appui, la lisse, la sablière d'étage et ses abouts de solives.
  house_z1_01: { spec: { fit: [6, 6], h: [5.4, 6.6], tris: 1470, nodes: ['roof_detachable'], socks: ['door', 'perch'] }, build(m) {
    const H = 2.9, K = mk(m, 'wall_plaster', 'roof_tile', H), S = W + 0.35, X0 = W + 0.22, ye = 2.67, tp = 0.85, yr = ye + S * tp, ys = (z) => ye + (S - Math.abs(z)) * tp, tb = C.timber;
    shell(K, { cw: C.plaster, fp: 0.1 }); posts(K, 0.55, H, 0.24, 0.05, tb);
    band(K, 0.55, 0.66, 0.045, tb); band(K, 1.75, 1.85, 0.07, tb); band(K, 2.4, 2.5, 0.08, tb);
    door(K); for (const u of [-1.75, 1.75]) { win(K, 0, u, { sh: 0x4a2c20 }); stud(K, 0, u, 0.66, 1.05, tb); }
    for (const u of [-0.95, 0.95]) stud(K, 0, u, 0.66, 2.4, tb);
    for (const s of [-1, 1]) { brace(K, 0, s * 2.64, 1.9, s * 2.15, 2.38, tb); stud(K, 0, s * 1.75, 1.85, 2.4, tb); }
    for (const yaw of [PI / 2, -PI / 2]) { // pignons : grande écharpe de chaque côté, fenêtre entre deux potelets
      win(K, yaw, 0, { sh: 0x4a2c20 }); stud(K, yaw, 0, 0.66, 1.05, tb);
      for (const s of [-1, 1]) { stud(K, yaw, s * 0.95, 0.66, 2.4, tb); brace(K, yaw, s * 2.6, 0.72, s * 1.12, 1.72, tb); brace(K, yaw, s * 2.6, 2.36, s * 1.6, 1.9, tb); }
    }
    for (const u of [-1.5, 1.5]) { win(K, PI, u, { sh: 0x4a2c20 }); stud(K, PI, u, 0.66, 1.05, tb); } for (const u of [-0.6, 0.6]) stud(K, PI, u, 0.66, 2.4, tb);
    for (const yaw of [0, PI]) for (const u of [-2.3, -1.2, 0, 1.2, 2.3]) K.P(bx(u - 0.08, u + 0.08, 2.5, 2.63, W, W + 0.2, 'BD'), tint(tb, K.r(0.9, 1.2)), yaw); // abouts de solives sur la sablière
    gableRoof(K, C.tile, { ye, yr, S, X0, n: 7, st: 0.05, seg: 7, rc: 0x6a4433, rr: 0.12 });
    for (const yaw of [PI / 2, -PI / 2]) {
      gable(K, yaw, [[-W, H], [W, H], [W, ys(W) - 0.03], [0, yr - 0.06], [-W, ys(W) - 0.03]], W, tint(C.plaster, 0.97));
      K.R(bx(-W, W, H - 0.02, H + 0.11, W, W + 0.07, 'B'), tb, yaw); K.R(bx(-1.3, 1.3, 4.1, 4.22, W, W + 0.06, 'B'), tb, yaw);
      for (const s of [-1, 1]) { stud(K, yaw, s * 0.5, H + 0.11, 4.1, tb, { roof: 1 }); stud(K, yaw, s * 1.6, H + 0.11, ys(1.6) - 0.16, tb, { roof: 1 }); rake(K, yaw, s * (S + 0.04), ye - 0.04, 0, yr, X0, tint(tb, 1.15)); }
      stud(K, yaw, 0, 4.22, yr - 0.22, tb, { roof: 1 }); win(K, yaw, 0, { y: 3.32, w: 0.5, h: 0.55, sh: null, roof: 1 });
    }
    dormer(K, 0, 0, W - 0.5, ys, tp, { w: 0.9, h: 0.62, cw: C.plaster, cr: C.tile });
    chimney(K, -1.75, 0, yr - 0.5, yr + 0.5, 0.66, 0.5, C.stone, { pots: 2 });
    m.sock('perch', [1.75, ys(W - 0.1) + 0.04, W - 0.1], 0);
  } },
  // Maison de bourg en pierre : chaînes d'angle, bandeau et corniche, toit d'ardoise à quatre pans, deux souches au bout du faîte.
  // On monte par le soubassement, l'appui, le bandeau, les boutisses qui sortent du mur, la corniche.
  house_z1_02: { spec: { fit: [6, 6], h: [5.4, 6.6], tris: 1465, nodes: ['roof_detachable'], socks: ['door', 'perch'] }, build(m) {
    const H = 2.9, K = mk(m, 'wall_stone', 'roof_slate', H), S = W + 0.35, ye = 2.67, yr = 5.4, xr = 1.2, tp = (yr - ye) / S, gr = 0x38402f;
    shell(K, { cw: C.ashlar, cf: 0x45423b, fp: 0.09 });
    for (const yaw of SIDES) for (let i = 0; i < 5; i++) { const y = 0.56 + i * 0.47, a = i & 1 ? 0.56 : 0.3, b = i & 1 ? 0.3 : 0.56; K.P(bx(W + 0.04 - a, W + 0.04, y, y + 0.45, W + 0.04 - b, W + 0.04, 'DLB'), tint(C.pale, K.r(0.88, 1.08)), yaw, { jit: 0.08 }); } // chaînes d'angle harpées
    band(K, 1.75, 1.85, 0.07, C.pale); band(K, 2.38, 2.5, 0.1, C.pale);
    door(K, { fr: C.pale, col: 0x3d2a1b, lint: 0.11, jw: 0.18 }); K.P(bx(-0.13, 0.13, DH - 0.02, DH + 0.26, W, W + 0.14, 'B'), tint(C.pale, 1.1)); // clef du linteau
    const stone = (yaw, u, y) => K.P(bx(u - 0.13, u + 0.13, y - 0.13, y, W, W + 0.07, 'B'), tint(C.ashlar, K.r(0.8, 1.15)), yaw, { jit: 0.1 }); // boutisse : pierre qui sort du mur
    const ws = { sh: gr, fr: 0x2a2620, sill: C.pale };
    for (const u of [-1.75, 1.75]) win(K, 0, u, ws); for (const u of [-1.3, 1.3]) win(K, PI / 2, u, ws); win(K, -PI / 2, 0.9, ws); win(K, PI, -1.2, ws);
    for (const [yaw, L] of [[0, [[-2.5, 0.9], [2.5, 1.45], [-0.95, 2.15], [1.0, 2.15]]], [PI / 2, [[0, 0.9], [-2.4, 1.45], [2.45, 2.15], [0.1, 2.15]]], [-PI / 2, [[-1.2, 0.9], [2.2, 1.45], [-0.6, 1.45], [-2.0, 2.15], [1.5, 2.15]]], [PI, [[1.2, 0.9], [0.3, 1.45], [2.3, 1.45], [-2.4, 2.15], [1.6, 2.15]]]]) for (const [u, y] of L) stone(yaw, u, y);
    const o = { n: 7, st: 0.045, th: 0.1, jit: 0.06 };
    for (const yaw of [0, PI]) { pan(K, C.slate, [-S, ye, S], [S, ye, S], [xr, yr, 0], [-xr, yr, 0], { ...o, yaw }); pan(K, C.slate, [S, ye, S], [S, ye, -S], [xr, yr, 0], [xr, yr, 0], { ...o, yaw });
      for (const s of [-1, 1]) roll(K, [S + 0.02, ye + 0.03, s * (S + 0.02)], [xr, yr + 0.04, 0], 0.09, 0x43474e, yaw); }
    roll(K, [-xr - 0.05, yr + 0.04, 0], [xr + 0.05, yr + 0.04, 0], 0.1, 0x43474e);
    for (const s of [-1, 1]) chimney(K, s * (xr + 0.12), 0, yr - 0.75, yr + 0.45, 0.58, 0.58, tint(C.ashlar, 0.95), { cap: 0.06 });
    m.sock('perch', [1.75, ye + (S - W + 0.1) * tp + 0.04, W - 0.1], 0);
  } },
  // Maison de bourg en bois : planches à couvre-joints, pignon sur rue, balcon sous le pignon, rives croisées au faîte, lanterneau.
  // On monte par le soubassement, l'appui, la lisse, la sablière ; le balcon est un palier à mi-hauteur.
  house_z1_03: { spec: { fit: [6, 6], h: [5.4, 6.8], tris: 1500, nodes: ['roof_detachable'], socks: ['door', 'perch'] }, build(m) {
    const H = 2.9, K = mk(m, 'wall_wood', 'roof_shingle', H), S = W + 0.35, ye = 2.67, tp = 0.92, yr = ye + S * tp, ys = (x) => ye + (S - Math.abs(x)) * tp, X1 = W + 0.42, tb = C.timber, bd = C.board;
    shell(K, { cw: bd, fp: 0.09 }); posts(K, 0.55, H, 0.24, 0.05, tb); band(K, 1.75, 1.85, 0.07, tb); band(K, 2.4, 2.5, 0.08, tb);
    const WIN = [[-1.75, 1.75], [-1.2, 1.2], [0], [0.9]];
    SIDES.forEach((yaw, i) => { for (const u of WIN[i]) win(K, yaw, u, { sh: 0x5a4126 }); for (let u = -2.4; u < 2.45; u += 0.48) if (!WIN[i].some((q) => Math.abs(q - u) < 0.68) && (i || Math.abs(u) > 0.8)) stud(K, yaw, u, 0.55, 2.4, tint(bd, K.r(0.7, 0.9)), { w: 0.075, d: 0.035 }); }); // couvre-joints
    door(K, { col: 0x5a3c22 });
    gableRoof(K, C.shingle, { ye, yr, S, X0: W + 0.22, X1, n: 8, st: 0.045, th: 0.1, yaw: PI / 2, rc: 0x3a2d1b, rr: 0.1 });
    for (const [yaw, z] of [[0, W], [PI, W]]) { // pignons de planches
      gable(K, yaw, [[-W, H], [W, H], [W, ys(W) - 0.03], [0, yr - 0.06], [-W, ys(W) - 0.03]], z, tint(bd, 0.95));
      for (let u = -2.4; u < 2.45; u += 0.48) if (yaw || Math.abs(u) > 0.5) stud(K, yaw, u, H, ys(u) - 0.14, tint(bd, K.r(0.7, 0.9)), { w: 0.075, d: 0.035, roof: 1 });
    }
    for (const s of [-1, 1]) { rake(K, PI, s * (S + 0.04), ye - 0.04, 0, yr, W + 0.22, tb); rake(K, 0, s * (S + 0.04), ye - 0.04, -s * 0.5, yr + (S + 0.5) / S * (yr - ye) - (yr - ye), X1 + (s > 0 ? 0.04 : 0), tb, { w: 0.22 }); } // rives croisées sur la rue
    K.R(bx(-1.55, 1.55, 2.8, 2.9, W, W + 0.5, 'B'), tint(bd, 1.1)); K.R(bx(-1.55, 1.55, 3.72, 3.8, W + 0.4, W + 0.5), tb); K.R(bx(-1.5, 1.5, 3.3, 3.36, W + 0.42, W + 0.47, 'LR'), tb); // balcon : plancher, main courante, lisse
    for (const u of [-1.5, -0.5, 0.5, 1.5]) K.R(bx(u - 0.045, u + 0.045, 2.9, 3.72, W + 0.4, W + 0.49, 'DU'), tb);
    for (const u of [-1.5, 1.5]) { K.R(bx(u - 0.04, u + 0.04, 3.72, 3.8, W, W + 0.4, 'BF'), tb); K.R(bar([u, 2.32, W + 0.02], [u, 2.8, W + 0.44], 0.09), tb); } // retours et jambes de force
    K.R(bx(-0.36, 0.36, 2.9, 4.55, W, W + 0.03, 'BD'), 0x3a2817, 0, { jit: 0.1 }); for (const s of [-1, 1]) stud(K, 0, s * 0.42, 2.9, 4.6, tb, { w: 0.1, roof: 1 }); K.R(bx(-0.5, 0.5, 4.55, 4.66, W, W + 0.07, 'B'), tb); // porte du balcon
    win(K, PI, 0, { y: 3.4, w: 0.5, h: 0.55, sh: null, roof: 1 });
    K.R(bx(-0.26, 0.26, yr - 0.15, yr + 0.3, -1.3, -0.5, 'D'), 0x241a11, 0, { jit: 0.1 }); for (const s of [-1, 1]) K.R(face([[s * 0.4, yr + 0.22, -1.42], [s * 0.4, yr + 0.22, -0.38], [0, yr + 0.5, -0.38], [0, yr + 0.5, -1.42]]), tint(C.shingle, 0.9)); // lanterneau à fumée
    m.sock('perch', [W - 0.1, ys(W - 0.1) + 0.04, 0.9], 90);
  } }
};
