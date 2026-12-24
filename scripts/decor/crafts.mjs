// scripts/decor/crafts.mjs — Bâtiments de métier (suite de trades.mjs, où sont l'atelier et la remise) : grenier, boutique, grange,
// herboristerie, marché noir, forge de bourg, grande forge, écurie, moulin à vent, ponton. Même contrat que houses.mjs, outils de
// house_kit.mjs ; le ponton est un ouvrage à part. Tout se grimpe par ce qu'on voit (soubassement, appuis, lisses, abouts, rive).
import { cyl, cone, ball, tris as tri } from './kit.mjs';
import { face, bx, bar, pole, mk, shell, band, posts, stud, brace, win, door, pan, roll, gableRoof, hipRoof, rake, gable, chimney, dormer, battens, stones, quoins, sign, arch, drum, spire, wing, tint, C, W, T, DW, DH, PI, SIDES } from './house_kit.mjs';

const RN = ['roof_detachable'], SK = ['door', 'perch'], EMBER = 0xb8561c, AMBER = 0x8a5a1e;
const ends = (K, yaw, y, us, col, l = 0.22) => { for (const u of us) K.P(bx(u - 0.08, u + 0.08, y, y + 0.14, W, W + l, 'BD'), tint(col, K.r(0.9, 1.2)), yaw); }; // abouts de solives
// Grand portail à deux vantaux, percé d'une porte piétonne au milieu (c'est elle qui s'ouvre) : hw demi-largeur, h hauteur.
function gates(K, hw, h, col, fr = C.timber) {
  door(K, { col, fr, jw: 0.08, lint: 0.09 });
  for (const s of [-1, 1]) { const a = s * (DW + 0.08), b = s * hw; K.P(bx(Math.min(a, b), Math.max(a, b), 0.04, h, W, W + 0.05, 'BD'), tint(col, K.r(0.9, 1.1)), 0, { jit: 0.1 }); brace(K, 0, a + s * 0.06, 0.2, b - s * 0.06, h - 0.2, tint(col, 0.75), { d: 0.08, w: 0.12 }); K.P(bx(s < 0 ? -hw - 0.14 : hw, s < 0 ? -hw : hw + 0.14, 0, h, W, W + 0.08, 'BD'), fr); }
  K.P(bx(-DW - 0.08, DW + 0.08, DH + 0.15, h, W, W + 0.05, 'BD'), col, 0, { jit: 0.1 }); K.P(bx(-hw - 0.2, hw + 0.2, h, h + 0.16, W, W + 0.12, 'B'), fr);
}

export const MODELS = {
  // Grenier : caisse de planches posée sur des pierres en champignon (les rats n'y montent pas), évents, porte haute et palan, toit de
  // bardeaux en pavillon très pentu. On monte par les chapeaux de pierre, les lisses, le seuil de la porte haute, la rive.
  bldg_granary: { spec: { fit: [6, 6], h: [6.4, 7.8], tris: 1400, nodes: RN, socks: SK }, build(m) {
    const H = 3, K = mk(m, 'wall_wood', 'roof_shingle', H), tb = C.timber, bd = 0x5a4529, S = W + 0.4, ye = 2.78, yr = 6.5, tp = (yr - ye) / S;
    shell(K, { cw: bd, cf: 0x1f1b16, fh: 0.5, fp: 0.0 }); posts(K, 0.5, H, 0.24, 0.05, tb);
    for (const yaw of SIDES) for (const u of yaw ? [-2.5, -0.85, 0.85, 2.5] : [-2.5, -1.15, 1.15, 2.5]) { K.P(bx(u - 0.2, u + 0.2, 0, 0.36, W, W + 0.07, 'BD'), tint(C.pale, K.r(0.85, 1.05)), yaw); K.P(bx(u - 0.36, u + 0.36, 0.36, 0.52, W, W + 0.12, 'B'), tint(C.pale, K.r(0.95, 1.15)), yaw); }
    band(K, 1.1, 1.22, 0.07, tb); band(K, 1.75, 1.87, 0.07, tb); band(K, 2.42, 2.54, 0.08, tb);
    SIDES.forEach((yaw, i) => { for (const u of i ? [-1.4, 1.4] : [-1.85, 1.85]) { K.P(bx(u - 0.28, u + 0.28, 1.98, 2.32, W, W + 0.02, 'BLRUD'), C.pane, yaw); for (let j = 0; j < 3; j++) K.P(bx(u - 0.32, u + 0.32, 2.0 + j * 0.11, 2.05 + j * 0.11, W, W + 0.06, 'B'), tint(bd, 0.8), yaw); } battens(K, yaw, 0.52, 2.42, i ? [-1.4, 1.4] : [-1.85, 0, 1.85], bd, { clear: i ? 0.4 : 0.42, st: 0.4 }); }); // évents à lames
    door(K, { col: 0x4a3018 });
    hipRoof(K, C.shingle, { ye, yr, S, n: 8, th: 0.1, rc: 0x3a2d1b });
    const zf = W - 0.15, y0 = 3.1, y1 = 4.35; K.R(bx(-0.6, 0.6, y0, y1, zf - 1.1, zf, 'BD'), tint(bd, 0.95)); K.R(bx(-0.42, 0.42, y0 + 0.05, y1 - 0.12, zf, zf + 0.04, 'B'), 0x4a3018, 0, { jit: 0.1 }); K.R(bx(-0.7, 0.7, y0 - 0.05, y0 + 0.05, zf - 0.1, zf + 0.3, 'B'), tb); // porte haute
    for (const s of [-1, 1]) K.R(face([[s * 0.85, y1 - 0.12, zf + 0.75], [0, y1 + 0.55, zf + 0.75], [0, y1 + 0.55, 0.9], [s * 0.85, y1 - 0.12, 1.4]]), tint(C.shingle, 0.95)); K.R(face([[-0.6, y1, zf], [0.6, y1, zf], [0, y1 + 0.48, zf]], [0, y1, 0]), bd); K.R(bx(-0.05, 0.05, y1 + 0.2, y1 + 0.32, zf, zf + 1.0, 'B'), tb); K.R(pole([0, y1 + 0.22, zf + 0.9], [0, 3.5, zf + 0.9], 0.02, 0.02, 4), 0x6a5a3c); K.R(ball(0.16, 6, 4), 0x7f7054, 0, { at: [0, 3.42, zf + 0.9], sc: [1, 1.3, 1] }); // palan et sac
    K.R(cyl(0.05, 0.09, 0.7, 5), tb, 0, { at: [0, yr + 0.3, 0] }); K.R(ball(0.13, 6, 4), 0x6a5526, 0, { at: [0, yr + 0.7, 0] });
    m.sock('perch', [1.8, ye + (S - W + 0.1) * tp + 0.05, W - 0.1], 0);
  } },
  // Boutique : pignon à redans sur la rue, deux étals sous un auvent rayé, grandes vitrines, enseigne en potence, tuiles.
  // On monte par le soubassement, le comptoir, le bandeau, puis de redan en redan.
  bldg_store: { spec: { fit: [6, 6.8], h: [5.8, 7], tris: 1600, nodes: RN, socks: ['door', 'perch', 'use'] }, build(m) {
    const H = 3, K = mk(m, 'wall_plaster', 'roof_tile', H), S = W + 0.34, tp = 0.95, ye = 2.78, yr = ye + S * tp, ys = (x) => ye + (S - Math.abs(x)) * tp, tb = C.timber, pl = 0x6e5a44;
    shell(K, { cw: pl, cf: C.stone, fp: 0.09 }); quoins(K, 0.56, H, C.pale); band(K, 1.75, 1.86, 0.07, C.pale, { only: [1, 2, 3] }); band(K, 2.44, 2.56, 0.1, C.pale, { only: [1, 2, 3] });
    for (const s of [-1, 1]) { const u = s * 1.72; win(K, 0, u, { y: 1.12, w: 1.45, h: 0.86, sh: null, sill: tb, bars: 0 }); for (const q of [-0.36, 0, 0.36]) K.P(bx(u + q - 0.025, u + q + 0.025, 1.12, 1.98, W, W + 0.04, 'BUD'), tb); K.P(bx(u - 0.85, u + 0.85, 0.98, 1.08, W, W + 0.42, 'B'), 0x5c4028); for (const q of [-0.65, 0.65]) K.P(bar([u + q, 0.6, W + 0.04], [u + q, 0.98, W + 0.36], 0.07), tb); // comptoir sur consoles
      for (let i = 0; i < 5; i++) K.P(i % 2 ? bx(u - 0.62 + i * 0.29, u - 0.42 + i * 0.29, 1.08, 1.08 + K.r(0.12, 0.2), W + 0.12, W + 0.32, 'D') : ball(0.1, 5, 4), [0x7a3f24, 0x5c6a34, 0x8a6a2c, 0x54424a, 0x6b5a3a][i], 0, i % 2 ? { jit: 0.14 } : { at: [u - 0.52 + i * 0.29, 1.16, W + 0.22], jit: 0.14 }); // marchandises
      for (let i = 0; i < 6; i++) { const a = u - 0.9 + i * 0.3; K.P([...face([[a, 2.62, W + 0.02], [a + 0.3, 2.62, W + 0.02], [a + 0.3, 2.24, W + 0.8], [a, 2.24, W + 0.8]]), ...face([[a, 2.24, W + 0.8], [a + 0.3, 2.24, W + 0.8], [a + 0.3, 2.1, W + 0.81], [a, 2.1, W + 0.81]], [a, 2.2, 0]), ...face([[a, 2.6, W + 0.02], [a + 0.3, 2.6, W + 0.02], [a + 0.3, 2.22, W + 0.79], [a, 2.22, W + 0.79]], [a, 5, W])], i % 2 ? 0x74685a : 0x6b2620, 0, { jit: 0.03 }); } } // auvent rayé
    for (const u of [-1.3, 1.3]) { win(K, PI / 2, u, { sh: 0x3d2a1b }); win(K, -PI / 2, u, { sh: 0x3d2a1b }); } win(K, PI, 0.9, { sh: 0x3d2a1b }); for (const yaw of [PI / 2, -PI / 2, PI]) stones(K, yaw, [[0, 0.95], [2.4, 1.5], [-2.4, 1.5]], C.pale);
    door(K, { fr: C.pale, col: 0x2f4238, jw: 0.12 }); sign(K, 0, 2.55, 0x4a2f1b, { mark: 0x8f7230 });
    gableRoof(K, 0x5a3426, { ye, yr, S, X0: W + 0.24, X1: W - 0.06, n: 7, st: 0.05, yaw: PI / 2, rc: 0x6a4433 });
    const st = 6; for (let i = 0; i < st; i++) { const y0 = H - 0.05 + (i ? (i - 1) * 0.6 + 0.6 : 0), a = W + 0.06 - i * 0.52; K.R(bx(-a, a, i ? y0 : H - 0.05, y0 + 0.6, W - 0.22, W + 0.06, i ? 'D' : ''), tint(pl, K.r(0.94, 1.04)), 0, { jit: 0.03 }); K.R(bx(-a - 0.05, -a + 0.56, y0 + 0.6, y0 + 0.69, W - 0.28, W + 0.12), tint(C.pale, K.r(0.95, 1.1))); K.R(bx(a - 0.56, a + 0.05, y0 + 0.6, y0 + 0.69, W - 0.28, W + 0.12), tint(C.pale, K.r(0.95, 1.1))); } // redans et leurs tablettes
    arch(K, 0, 0, 4.3, 0.6, 0.9, { z: W + 0.06, roof: 1, glass: AMBER }); for (const u of [-1.2, 1.2]) win(K, 0, u, { y: 3.4, w: 0.55, h: 0.6, z: W + 0.06, roof: 1, sh: null, fr: C.pale });
    gable(K, PI, [[-W, H], [W, H], [W, ys(W) - 0.03], [0, yr - 0.06], [-W, ys(W) - 0.03]], W, tint(pl, 0.95)); for (const s of [-1, 1]) rake(K, PI, s * (S + 0.03), ye, 0, yr, W + 0.24, tb); win(K, PI, 0, { y: 3.4, w: 0.5, h: 0.5, sh: null, roof: 1 });
    chimney(K, -1.1, -1.6, ys(1.1) - 0.4, yr + 0.45, 0.55, 0.55, C.stone, { pots: 1 });
    m.sock('use', [1.72, 0, W + 0.75], 180); m.sock('perch', [S - 0.35, ys(S - 0.35) + 0.07, 0.8], 90);
  } },
  // Grange : planches rouges sur solin, toit brisé à deux pentes, grand portail percé d'une porte, gerbière et poulie sous le faîte.
  // On monte par le solin, les lisses, le linteau du portail, puis le brisis du toit.
  bldg_barn: { spec: { fit: [6, 6], h: [6, 7.2], tris: 1400, nodes: RN, socks: SK }, build(m) {
    const H = 3, K = mk(m, 'wall_wood', 'roof_shingle', H), tb = 0x35261a, bd = 0x5a2a1c, S = W + 0.35, ye = 2.7, x1 = 2.15, y1 = 4.75, yr = 6.35, X = W + 0.28, ys = (x) => { x = Math.abs(x); return x > x1 ? ye + ((S - x) / (S - x1)) * (y1 - ye) : y1 + ((x1 - x) / x1) * (yr - y1); };
    shell(K, { cw: bd, cf: C.stone, fp: 0.09 }); posts(K, 0.55, H, 0.24, 0.05, tb); band(K, 1.12, 1.24, 0.09, tb, { gap: 1.45 }); band(K, 1.78, 1.9, 0.09, tb, { gap: 1.45 }); band(K, 2.72, 2.84, 0.08, tb); band(K, 2.3, 2.4, 0.08, tb, { only: [1, 2, 3] });
    SIDES.forEach((yaw, i) => battens(K, yaw, 0.55, 2.72, i ? [] : [-0.9, 0, 0.9], bd, { clear: 0.62, st: 0.44 })); for (const yaw of [PI / 2, -PI / 2]) for (const s of [-1, 1]) brace(K, yaw, s * 2.6, 0.62, s * 1.2, 1.1, tb);
    gates(K, 1.3, 2.5, 0x4c2417, tb);
    for (const s of [1, -1]) { const yaw = s * PI / 2; pan(K, C.shingle, [-X, ye, S], [X, ye, S], [X, y1, x1], [-X, y1, x1], { n: 5, th: 0.1, yaw, sag: 0.1 }); pan(K, C.shingle, [-X, y1 + 0.02, x1 + 0.12], [X, y1 + 0.02, x1 + 0.12], [X, yr, 0], [-X, yr, 0], { n: 4, th: 0.09, yaw, sag: 0.1 }); }
    roll(K, [-X - 0.03, yr + 0.03, 0], [X + 0.03, yr + 0.03, 0], 0.12, tb, PI / 2);
    for (const yaw of [0, PI]) { gable(K, yaw, [[-W, H], [W, H], [W, ys(W) - 0.04], [x1 - 0.05, y1 - 0.06], [0, yr - 0.07], [-x1 + 0.05, y1 - 0.06], [-W, ys(W) - 0.04]], W, tint(bd, 0.95)); battens(K, yaw, H, (u) => ys(u) - 0.14, yaw ? [] : [0], bd, { roof: 1, clear: 0.6 }); for (const s of [-1, 1]) { rake(K, yaw, s * (S + 0.03), ye, s * x1, y1, X + 0.01, tb); rake(K, yaw, s * (x1 + 0.1), y1, 0, yr, X + 0.02, tb); } K.R(bx(-x1, x1, 4.5, 4.62, W, W + 0.07, 'B'), tb, yaw); }
    K.R(bx(-0.5, 0.5, 3.2, 4.42, W, W + 0.05, 'B'), 0x4c2417, 0, { jit: 0.1 }); brace(K, 0, -0.42, 3.28, 0.42, 4.34, tb, { d: 0.08, roof: 1 }); K.R(bx(-0.62, 0.62, 3.1, 3.2, W, W + 0.12, 'B'), tb); K.R(bx(-0.06, 0.06, 5.3, 5.44, W, W + 0.95, 'B'), tb); K.R(pole([0, 5.3, W + 0.85], [0, 4.7, W + 0.85], 0.02, 0.02, 4), 0x6a5a3c); K.R(bx(-0.07, 0.07, 4.5, 4.72, W + 0.78, W + 0.92), C.iron); // gerbière et palan
    m.sock('perch', [S - 0.2, ys(S - 0.2) + 0.07, 0.6], 90);
  } },
  // Herboristerie : torchis verdâtre, toit d'herbe vivante où poussent des simples, claies de séchage sous la rive, fenêtres à
  // jardinières. On monte par le soubassement, les jardinières, les perches de séchage, puis le gazon du toit.
  bldg_herbalist: { spec: { fit: [6, 6], h: [4.8, 6], tris: 1500, nodes: RN, socks: SK }, build(m) {
    const H = 2.8, K = mk(m, 'wall_plaster', 'roof_thatch', H), S = W + 0.42, X0 = W + 0.32, tp = 0.72, ye = 2.52, yr = ye + S * tp, ys = (z) => ye + (S - Math.abs(z)) * tp, tb = 0x3f3020, cw = 0x5c6048, gr = 0x3c4a24;
    shell(K, { cw, fh: 0.55, fp: 0.1 }); posts(K, 0.55, H, 0.2, 0.05, tb); band(K, 1.72, 1.83, 0.08, tb);
    const pot = (yaw, u) => { win(K, yaw, u, { sh: null, w: 0.8, fr: tb }); K.P(bx(u - 0.5, u + 0.5, 1.0, 1.16, W, W + 0.12, 'B'), 0x4b3520, yaw); for (let i = 0; i < 5; i++) K.P(bx(u - 0.46 + i * 0.19, u - 0.3 + i * 0.19, 1.16, 1.16 + K.r(0.1, 0.24), W + 0.01, W + 0.11, 'BD'), [0x4a6a2c, 0x5a4a6e, 0x42562c, 0x86843a, 0x3f5f3a][(i + (yaw > 0)) % 5], yaw, { jit: 0.18 }); };
    for (const u of [-1.7, 1.7]) pot(0, u); pot(PI / 2, 0); pot(-PI / 2, 0); pot(PI, 0); door(K, { col: 0x35482e, fr: tb });
    for (const [yaw, us] of [[0, [-2.5, -2.05, -1.6, -1.15, 1.15, 1.6, 2.05, 2.5]], [PI / 2, [-2.2, -1.5, -0.8, 0.8, 1.5, 2.2]], [-PI / 2, [-2.2, -1.2, 1.2, 2.2]], [PI, [-2, -1, 1, 2]]]) { // perche et bouquets qui sèchent, tête en bas, au-dessus des passants
      K.P(bx(-2.7, 2.7, 2.4, 2.47, W + 0.12, W + 0.19), tb, yaw); for (const u of [-2.6, 0, 2.6]) K.P(bx(u - 0.035, u + 0.035, 2.4, 2.48, W, W + 0.13, 'BF'), tb, yaw);
      us.forEach((u, i) => { const c = [0x5c6a34, 0x6a5a7a, 0x7a6a34, 0x4c5a30, 0x74443a][i % 5], l = K.r(0.32, 0.46); K.P([...face([[u - 0.03, 2.4, W + 0.16], [u + 0.03, 2.4, W + 0.16], [u + 0.13, 2.4 - l, W + 0.2], [u - 0.13, 2.4 - l, W + 0.2]], [u, 2.2, W]), ...face([[u - 0.13, 2.4 - l, W + 0.2], [u + 0.13, 2.4 - l, W + 0.2], [u, 2.4 - l - 0.05, W + 0.06]], [u, 5, W + 0.1])], c, yaw, { jit: 0.16 }); }); }
    gableRoof(K, gr, { ye, yr, S, X0, n: 5, st: 0.05, th: 0.24, jit: 0.14, rc: 0x4a5a2c, rr: 0.16, seg: 5 });
    for (let i = 0; i < 16; i++) { const x = K.r(-2.8, 2.8), s = i & 1 ? 1 : -1, z = s * K.r(0.4, 2.8), y = ys(z); if (Math.hypot(x + 1.5, z) < 0.7) continue; K.R(cone(K.r(0.1, 0.18), K.r(0.22, 0.42), 4), [0x506a2e, 0x7a7a36, 0x6a5a86, 0x44602c][i % 4], 0, { at: [x, y + 0.15, z], jit: 0.2 }); } // simples qui poussent sur le toit
    wing(K, [PI / 2, -PI / 2], H, ys, yr, cw, tb, X0 + 0.02, S, ye); for (const yaw of [PI / 2, -PI / 2]) arch(K, yaw, 0, 3.2, 0.55, 0.85, { roof: 1, fr: tb, glass: 0x3a4430, b: 0.08 });
    chimney(K, -1.5, 0, yr - 0.5, yr + 0.6, 0.55, 0.5, C.stone, { pots: 1 }); m.sock('perch', [1.75, ys(W - 0.05) + 0.07, W - 0.05], 0);
  } },
  // Marché noir : planches goudronnées, fenêtres condamnées, guichet à volet dans le flanc, toit à croupes affaissé et rapiécé, lanterne
  // sourde. On monte par les planches clouées de travers, le volet, la rive basse.
  bldg_black_market: { spec: { fit: [6, 6], h: [4.4, 5.6], tris: 1450, nodes: RN, socks: SK }, build(m) {
    const H = 2.8, K = mk(m, 'wall_wood', 'roof_shingle', H), cw = 0x2f2a26, tb = 0x1f1914, gy = 0x4d463c, S = W + 0.36, ye = 2.55, yr = 4.75, xr = 0.9, tp = (yr - ye) / S;
    shell(K, { cw, cf: 0x35322d, fh: 0.5, fp: 0.09 }); posts(K, 0.5, H, 0.22, 0.05, tb); band(K, 1.08, 1.2, 0.08, tb); band(K, 1.72, 1.84, 0.08, tb); band(K, 2.36, 2.46, 0.07, tb);
    const WN = [[-1.75, 1.75], [1.4], [-0.6], [1.5]]; SIDES.forEach((yaw, i) => { battens(K, yaw, 0.5, 2.36, i ? WN[i] : [...WN[i], 0], cw, { st: 0.42 }); for (const u of WN[i]) { K.P(bx(u - 0.32, u + 0.32, 1.2, 1.7, W, W + 0.02, 'BLRUD'), C.pane, yaw); for (const [y, a] of [[1.3, 0.06], [1.46, -0.09], [1.62, 0.04]]) brace(K, yaw, u - 0.52, y - a, u + 0.52, y + a, tint(gy, K.r(0.8, 1.15)), { w: 0.12, d: 0.07 }); } });
    door(K, { col: 0x2a211a, fr: tb }); K.P(bx(-0.14, 0.14, 1.5, 1.62, W - 0.12, W - 0.09, 'B'), 0x6a4418); // judas éclairé
    K.P(bx(-1.7, -0.5, 1.2, 1.72, W, W + 0.02, 'BLRUD'), 0x50331a, PI / 2); K.P(face([[-1.75, 1.76, W + 0.02], [-0.45, 1.76, W + 0.02], [-0.45, 2.02, W + 0.5], [-1.75, 2.02, W + 0.5]]), gy, PI / 2); K.P(face([[-1.75, 1.75, W + 0.02], [-0.45, 1.75, W + 0.02], [-0.45, 2.01, W + 0.5], [-1.75, 2.01, W + 0.5]], [-1, 4, W]), tint(gy, 0.7), PI / 2); K.P(bar([-0.5, 1.86, W + 0.04], [-0.5, 2.0, W + 0.46], 0.04), tb, PI / 2); // guichet, volet relevé
    hipRoof(K, 0x35302a, { ye, yr, S, xr, n: 6, st: 0.05, th: 0.09, jit: 0.16, rc: 0x231e19 }); for (const [x, z, w, l] of [[-1.2, 1.9, 1.1, 0.7], [1.5, 1.3, 0.8, 0.9], [0.2, -1.7, 1.2, 0.8]]) { const s = Math.sign(z), y = (q) => ye + (S - Math.abs(q)) * tp + 0.1; K.R(face([[x - w / 2, y(z + l / 2), z + l / 2], [x + w / 2, y(z + l / 2) + 0.02, z + l / 2], [x + w / 2 - 0.08, y(z - l / 2), z - l / 2], [x - w / 2 + 0.05, y(z - l / 2), z - l / 2]]), s > 0 ? 0x54493a : 0x4a4136, 0, { jit: 0.1 }); }
    K.P(bx(0.92, 0.98, 2.5, 2.55, W, W + 0.5, 'B'), C.iron); K.P(bx(0.86, 1.04, 2.14, 2.38, W + 0.3, W + 0.48), 0x6e2a18, 0, { jit: 0 }); K.P(bx(0.83, 1.07, 2.38, 2.5, W + 0.27, W + 0.51), C.iron); // lanterne sourde
    K.R(pole([-1.6, 3.2, -0.8], [-1.6, 4.85, -0.8], 0.12, 0.12, 6), C.iron); K.R(cone(0.22, 0.18, 6), C.iron, 0, { at: [-1.6, 5.0, -0.8] });
    m.sock('perch', [1.7, ye + (S - W + 0.1) * tp + 0.07, W - 0.1], 0);
  } },
  // Forge de bourg : murs de moellons, ouverture basse où rougeoie le foyer, auvent de planches sur potences, ardoises et énorme souche.
  // On monte par le soubassement, l'appui du foyer, les boutisses, l'auvent, la rive.
  bldg_smithy: { spec: { fit: [6, 6], h: [6.6, 8], tris: 1450, nodes: RN, socks: SK }, build(m) {
    const H = 3.6, K = mk(m, 'wall_stone', 'roof_slate', H), S = W + 0.34, X0 = W + 0.2, tp = 0.7, ye = 3.38, yr = ye + S * tp, ys = (z) => ye + (S - Math.abs(z)) * tp, tb = C.timber, st = 0x544f46;
    shell(K, { cw: st, cf: 0x3d3a34, fp: 0.09 }); quoins(K, 0.56, H, C.ashlar); band(K, 1.75, 1.87, 0.08, C.ashlar, { only: [1, 2, 3] }); band(K, 2.92, 3.04, 0.09, C.ashlar, { only: [1, 2, 3] });
    door(K, { col: 0x3a2a1c, lint: 0.12 }); arch(K, 0, 1.75, 1.05, 1.2, 0.95, { glass: EMBER, fr: 0x3d3a34, b: 0.16, mul: 0, bars: 0 }); K.P(bx(1.2, 2.3, 1.06, 1.22, W + 0.06, W + 0.08, 'BLRUD'), 0xe08a34, 0, { jit: 0.2 }); arch(K, 0, -1.75, 1.15, 0.8, 0.85, { glass: 0x6a3a18, fr: C.ashlar, bars: 3, mul: 0 });
    for (const yaw of [PI / 2, -PI / 2]) for (const u of [-1.4, 1.4]) arch(K, yaw, u, 1.15, 0.55, 0.6, { fr: C.ashlar, bars: 2, mul: 0, glass: 0x5a3216 }); arch(K, PI, 0, 1.15, 0.6, 0.6, { fr: C.ashlar, bars: 2, mul: 0 });
    for (const yaw of SIDES) stones(K, yaw, yaw ? [[0, 0.95], [-2.4, 1.45], [2.4, 1.45], [0.2, 2.42], [-1.8, 2.42], [1.9, 2.42]] : [[-0.98, 1.0], [-2.55, 1.5]], C.pale);
    for (const u of [-2.5, -0.9, 0.9, 2.5]) K.P(bar([u, 1.95, W + 0.02], [u, 2.38, W + 0.7], 0.1), tb); for (let i = 0; i < 9; i++) { const a = -2.75 + i * 0.611; K.P([...face([[a, 2.78, W], [a + 0.6, 2.78, W], [a + 0.6, 2.36, W + 1.0], [a, 2.36, W + 1.0]]), ...face([[a, 2.72, W], [a + 0.6, 2.72, W], [a + 0.6, 2.3, W + 1.0], [a, 2.3, W + 1.0]], [a, 6, W]), ...face([[a, 2.36, W + 1.0], [a + 0.6, 2.36, W + 1.0], [a + 0.6, 2.3, W + 1.0], [a, 2.3, W + 1.0]], [a, 2.3, 0])], tint(C.board, K.r(0.75, 1.15)), 0, { jit: 0.05 }); } // auvent de planches
    sign(K, -1.0, 2.86, 0x2b2b2e, { mark: 0x6a6a70 }); for (const s of [-1, 1]) for (let i = 0; i < 2; i++) K.P(bx(s * 2.42 - 0.03, s * 2.42 + 0.03, 1.05 + i * 0.3, 1.25 + i * 0.3, W + 0.0, W + 0.05, 'B'), 0x55565a); // fers pendus
    gableRoof(K, C.slate, { ye, yr, S, X0, n: 6, st: 0.045, th: 0.11, rc: 0x43474e }); wing(K, [PI / 2, -PI / 2], H, ys, yr, st, tb, X0 + 0.02, S, ye); for (const yaw of [PI / 2, -PI / 2]) arch(K, yaw, 0, 4.0, 0.5, 0.7, { roof: 1, fr: C.ashlar, glass: 0x5a3216, mul: 0, bars: 2 });
    K.R(bx(1.05, 2.45, 3.7, yr + 0.55, -0.75, 0.75, 'DU'), tint(st, 0.95), 0, { jit: 0.12 }); K.R(bx(0.95, 2.55, yr + 0.55, yr + 0.72, -0.85, 0.85), C.ashlar); K.R(bx(1.25, 2.25, yr + 0.72, yr + 1.35, -0.5, 0.5, 'DU'), tint(st, 0.8), 0, { jit: 0.12 }); K.R(bx(1.2, 2.3, yr + 1.35, yr + 1.45, -0.55, 0.55), C.ashlar); K.R(bx(1.4, 2.1, yr + 1.45, yr + 1.47, -0.35, 0.35, 'DBFLR'), EMBER, 0, { jit: 0.25 }); // grande souche, braises en haut
    m.sock('perch', [-1.8, ys(W - 0.05) + 0.06, W - 0.05], 0);
  } },
  // Grande forge : halle de pierre noire, trois hautes baies rougeoyantes, lanterneau à lames d'où sort la lueur, deux souches jumelles,
  // fer aux angles. On monte par les cordons (tous les 0,6 m), les appuis, la rive.
  bldg_forge: { spec: { fit: [6, 6], h: [7, 8.6], tris: 1900, nodes: RN, socks: SK }, build(m) {
    const H = 3.8, K = mk(m, 'wall_stone', 'roof_slate', H), S = W + 0.36, X0 = W + 0.24, tp = 0.8, ye = 3.55, yr = ye + S * tp, ys = (z) => ye + (S - Math.abs(z)) * tp, st = 0x443f39, ln = 0x5f5950;
    shell(K, { cw: st, cf: 0x322f2b, fh: 0.6, fp: 0.1 }); posts(K, 0.6, H, 0.34, 0.06, ln); for (const y of [1.78, 2.42, 3.08]) band(K, y, y + 0.12, 0.09, ln);
    door(K, { col: 0x30241a, fr: ln, jw: 0.2, lint: 0.13 }); for (const u of [-1.75, 1.75]) arch(K, 0, u, 1.15, 0.7, 1.05, { glass: EMBER, fr: ln, bars: 3, mul: 0 }); arch(K, 0, 0, 2.62, 0.8, 0.62, { glass: EMBER, fr: ln, bars: 3, mul: 0, sill: null });
    for (const yaw of [PI / 2, -PI / 2, PI]) { for (const u of [-1.5, 1.5]) arch(K, yaw, u, 1.15, 0.6, 1.0, { glass: 0x7a3c16, fr: ln, bars: 2, mul: 0 }); stones(K, yaw, [[0, 1.2], [2.35, 1.2], [-2.35, 1.2]], ln); K.P(bx(-0.3, 0.3, 0.6, H, W, W + 0.05, 'BUD'), tint(st, 1.15), yaw); }
    for (const yaw of SIDES) for (const s of [-1, 1]) for (const y of [0.9, 2.1, 3.3]) K.P(bx(s > 0 ? 2.45 : -W - 0.07, s > 0 ? W + 0.07 : -2.45, y, y + 0.1, W + 0.03, W + 0.075, 'B'), 0x2e3036, yaw); // ferrures d'angle
    gableRoof(K, C.slate, { ye, yr, S, X0, n: 7, st: 0.045, th: 0.12, rc: 0x43474e }); wing(K, [PI / 2, -PI / 2], H, ys, yr, st, 0x2b2016, X0 + 0.02, S, ye, { w: 0.22 }); for (const yaw of [PI / 2, -PI / 2]) arch(K, yaw, 0, 4.2, 0.9, 1.1, { roof: 1, fr: ln, glass: EMBER, mul: 0, bars: 3 });
    const y0 = yr - 0.55, y1 = yr + 0.5; K.R(bx(-1.4, 1.4, y0, y1, -0.62, 0.62, 'DU'), 0x2b2016); for (const s of [0, PI]) for (let i = 0; i < 4; i++) K.R(bx(-1.3, 1.3, y0 + 0.62 + i * 0.1, y0 + 0.67 + i * 0.1, 0.62, 0.64, 'BLRUD'), i % 2 ? EMBER : 0x7a3c16, s, { jit: 0.2 }); for (const s of [1, -1]) K.R([...face([[-1.6, y1 - 0.05, s * 0.9], [1.6, y1 - 0.05, s * 0.9], [1.6, y1 + 0.5, 0], [-1.6, y1 + 0.5, 0]]), ...face([[-1.6, y1 - 0.05, s * 0.9], [1.6, y1 - 0.05, s * 0.9], [1.6, y1 - 0.14, s * 0.9], [-1.6, y1 - 0.14, s * 0.9]], [0, y1, 0])], C.slate); for (const s of [1, -1]) K.R(face([[s * 1.4, y1, -0.62], [s * 1.4, y1, 0.62], [s * 1.4, y1 + 0.4, 0]], [0, y1, 0]), 0x2b2016); // lanterneau
    for (const s of [-1, 1]) { K.R(bx(s * 2.15 - 0.4, s * 2.15 + 0.4, ys(1.2) - 0.6, yr + 1.0, -1.6, -0.8, 'DU'), tint(st, 1.05), 0, { jit: 0.12 }); K.R(bx(s * 2.15 - 0.48, s * 2.15 + 0.48, yr + 1.0, yr + 1.14, -1.68, -0.72), ln); K.R(bx(s * 2.15 - 0.26, s * 2.15 + 0.26, yr + 1.14, yr + 1.16, -1.46, -0.94, 'DBFLR'), EMBER, 0, { jit: 0.25 }); }
    m.sock('perch', [1.75, ys(W - 0.05) + 0.06, W - 0.05], 0);
  } },
  // Écurie : bas toit de bardeaux, portail percé d'une porte, demi-portes des stalles sur les flancs, gerbière pleine de foin.
  // On monte par le solin, le bas des demi-portes, les lisses, la rive à 2,5 m.
  bldg_stable: { spec: { fit: [6, 6], h: [4.6, 5.8], tris: 1450, nodes: RN, socks: SK }, build(m) {
    const H = 2.6, K = mk(m, 'wall_wood', 'roof_shingle', H), S = W + 0.5, X0 = W + 0.3, tp = 0.74, ye = 2.3, yr = ye + S * tp, ys = (z) => ye + (S - Math.abs(z)) * tp, tb = 0x33261a, bd = 0x4a3823, hay = 0x7a6632;
    shell(K, { cw: bd, cf: C.stone, fh: 0.5, fp: 0.09 }); posts(K, 0.5, H, 0.24, 0.05, tb); band(K, 1.2, 1.32, 0.08, tb, { gap: 1.45 }); band(K, 1.9, 2.02, 0.08, tb, { gap: 1.45 }); gates(K, 1.3, 2.3, 0x553a20, tb);
    battens(K, 0, 0.5, 2.5, [-0.9, 0, 0.9], bd, { clear: 0.62 }); battens(K, PI, 0.5, 2.5, [], bd);
    for (const yaw of [PI / 2, -PI / 2]) { for (const u of [-1.85, 0, 1.85]) { K.P(bx(u - 0.5, u + 0.5, 1.32, 1.9, W, W + 0.02, 'BLRUD'), C.pane, yaw); K.P(bx(u - 0.52, u + 0.52, 0.5, 1.2, W, W + 0.045, 'BD'), 0x5a4022, yaw, { jit: 0.1 }); brace(K, yaw, u - 0.45, 0.58, u + 0.45, 1.14, tb, { d: 0.07, w: 0.1 }); for (const s of [-1, 1]) stud(K, yaw, u + s * 0.58, 0.5, 2.5, tb, { d: 0.06 }); K.P(bx(u - 0.3, u + 0.25, 1.32, 1.46, W, W + 0.07, 'BD'), hay, yaw, { jit: 0.2 }); } } // demi-portes, foin sur l'appui
    gableRoof(K, 0x45351f, { ye, yr, S, X0, n: 7, st: 0.05, th: 0.11, rc: 0x35291a, rr: 0.13, seg: 5, sag: 0.1 }); wing(K, [PI / 2, -PI / 2], H, ys, yr, bd, tb, X0 + 0.02, S, ye); for (const yaw of [PI / 2, -PI / 2]) battens(K, yaw, H + 0.1, (u) => ys(u) - 0.14, [0], bd, { roof: 1, clear: 0.6 });
    const zf = W - 0.35, yb = ys(zf), y1 = yb + 0.95; K.R(bx(-0.75, 0.75, yb - 0.1, y1, 0.9, zf, 'BD'), bd); K.R(bx(-0.55, 0.55, yb + 0.02, y1 - 0.1, zf, zf + 0.02, 'BLRUD'), C.pane); K.R(ball(0.5, 7, 4), hay, 0, { at: [0, yb + 0.2, zf + 0.02], sc: [1.1, 0.62, 0.55], jit: 0.25 }); for (const s of [-1, 1]) { K.R([...face([[s * 1.0, y1 - 0.12, zf + 0.35], [0, y1 + 0.55, zf + 0.35], [0, y1 + 0.55, 0.3], [s * 1.0, y1 - 0.12, 0.9]]), ...face([[s * 1.0, y1 - 0.12, zf + 0.35], [0, y1 + 0.55, zf + 0.35], [0, y1 + 0.44, zf + 0.35], [s * 1.0, y1 - 0.23, zf + 0.35]], [0, y1, 0])], 0x45351f); } K.R(face([[-0.75, y1, zf], [0.75, y1, zf], [0, y1 + 0.5, zf]], [0, y1, 0]), bd); // gerbière
    m.sock('perch', [1.95, ys(W - 0.05) + 0.06, W - 0.05], 0);
  } },
  // Moulin à vent : soubassement carré (la meule, les sacs) ceint d'une galerie à 2,7 m, tour à huit pans en retrait, calotte tournée
  // vers la rue, quatre ailes entoilées (Pivot_Sails, axe +Z). On monte par le soubassement jusqu'à la galerie, puis par les cordons.
  bldg_mill: { spec: { fit: [6, 6], h: [10, 11.6], tris: 2100, nodes: ['roof_detachable', 'Pivot_Sails'], socks: SK }, build(m) {
    const H = 6, K = mk(m, 'wall_plaster', 'roof_shingle', H), tb = C.timber, pl = 0x6e675a, st = 0x4f4a41, G = 2.72;
    shell(K, { cw: st, cf: 0x3d3a34, fp: 0.09, y1: G - 0.12 }); quoins(K, 0.56, G - 0.1, C.ashlar); band(K, 1.75, 1.87, 0.08, C.ashlar); for (const yaw of SIDES) stones(K, yaw, yaw ? [[0, 1.2], [-2.3, 1.15], [2.3, 1.15], [-0.8, 2.32], [1.3, 2.32]] : [[-2.4, 1.15], [2.4, 1.15], [-2.2, 2.32], [2.2, 2.32]], C.pale);
    door(K, { col: 0x4a3420, fr: C.ashlar }); for (const u of [-1.65, 1.65]) win(K, 0, u, { sh: null, w: 0.5, fr: C.ashlar }); for (const yaw of [PI / 2, -PI / 2, PI]) win(K, yaw, 1.4, { sh: null, w: 0.5, fr: C.ashlar });
    K.P(bx(-W - 0.35, W + 0.35, G - 0.12, G, -W - 0.35, W + 0.35), 0x4c3a27, 0, { jit: 0.06 }); for (const yaw of SIDES) { for (const u of [-2.4, -0.8, 0.8, 2.4]) K.P(bar([u, G - 0.5, W + 0.02], [u, G - 0.12, W + 0.3], 0.09), tb, yaw); for (const u of [-3.1, -1.55, 0, 1.55]) K.P(bx(u - 0.045, u + 0.045, G, G + 0.85, W + 0.2, W + 0.29, 'D'), tb, yaw); K.P(bx(-3.16, 3.16, G + 0.8, G + 0.88, W + 0.2, W + 0.29), tb, yaw); K.P(bx(-3.1, 3.1, G + 0.42, G + 0.47, W + 0.23, W + 0.27, 'LR'), tb, yaw); } // galerie et garde-corps
    const R = (y) => 2.35 - ((y - G) / (H - G)) * 0.62; let y = G; for (const q of [3.5, 4.3, 5.1, H]) { drum(K, 0, 0, R(y), y, R(q), q, 8, tint(pl, K.r(0.95, 1.05))); drum(K, 0, 0, R(q) + 0.1, q - 0.12, R(q) + 0.08, q, 8, C.ashlar); K.P(cyl(R(q) + 0.08, R(q) + 0.08, 0.004, 8), C.ashlar, 0, { at: [0, q, 0], rot: [0, PI / 8, 0] }); y = q; } // tour, cordons
    for (const a of [0, PI / 2, PI, -PI / 2]) { K.P(bx(-0.24, 0.24, 4.42, 4.95, 1.84, 1.9, 'BD'), C.pane, a); K.P(bx(-0.33, 0.33, 4.32, 4.42, 1.84, 2.02, 'B'), C.ashlar, a); K.P(bx(-0.33, 0.33, 4.95, 5.05, 1.8, 1.95, 'B'), C.ashlar, a); } K.P(bx(-0.4, 0.4, G, G + 1.75, 2.05, 2.24, 'BD'), 0x4a3420, PI, { jit: 0.1 }); // petites baies, porte de la galerie (derrière)
    drum(K, 0, 0, 1.98, H - 0.02, 1.92, H + 0.22, 8, tb, { roof: 1 }); K.R(cone(2.12, 1.9, 8), C.shingle, 0, { at: [0, H + 1.15, 0], rot: [0, PI / 8, 0], jit: 0.08 }); K.R(cyl(2.12, 2.12, 0.05, 8), tint(C.shingle, 0.7), 0, { at: [0, H + 0.2, 0], rot: [0, PI / 8, 0] });
    K.R(bx(-0.62, 0.62, H + 0.3, H + 1.35, 0.4, 1.95, 'BD'), tint(C.shingle, 0.85)); K.R(face([[-0.75, H + 1.3, 2.1], [0, H + 1.85, 2.1], [0, H + 1.85, 0], [-0.75, H + 1.3, 0.4]]), C.shingle); K.R(face([[0.75, H + 1.3, 2.1], [0, H + 1.85, 2.1], [0, H + 1.85, 0], [0.75, H + 1.3, 0.4]]), C.shingle); K.R(face([[-0.62, H + 1.3, 1.95], [0.62, H + 1.3, 1.95], [0, H + 1.8, 1.95]], [0, H, 0]), tint(C.shingle, 0.8)); K.R(pole([0, H + 0.95, 1.5], [0, H + 0.95, 2.95], 0.13, 0.11, 6, false), tb); K.R(ball(0.12, 6, 4), 0x6a5526, 0, { at: [0, H + 2.15, 0] }); // calotte, arbre des ailes
    m.in('Pivot_Sails', () => { const Y = H + 0.95, Z = 2.9, put = (g, c) => m.put(Array.isArray(g) ? g : g, 'wall_plaster', c, { ao: 0, jit: 0.06 }); put(cyl(0.22, 0.22, 0.24, 8).rotateX(PI / 2).translate(0, Y, Z), C.iron);
      for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2, g = (b) => b.rotateZ(a).translate(0, Y, Z + 0.06), q = (x0, x1, y0, y1, z0, z1, sk) => g(tri(bx(x0, x1, y0, y1, z0, z1, sk))); put(q(-0.06, 0.06, 0, 3.95, -0.05, 0.05), tb); put(q(0.62, 0.67, 0.75, 3.9, -0.03, 0.02), tb); for (let j = 0; j < 7; j++) put(q(-0.12, 0.66, 0.8 + j * 0.5, 0.85 + j * 0.5, -0.02, 0.025), tint(tb, 1.25)); put(g(tri([...face([[0.05, 0.85, 0.03], [0.62, 0.85, 0.0], [0.62, 3.3, 0.0], [0.05, 3.3, 0.03]], [0.3, 2, -1]), ...face([[0.05, 0.85, 0.02], [0.62, 0.85, -0.01], [0.62, 3.3, -0.01], [0.05, 3.3, 0.02]], [0.3, 2, 1])])), 0x7a705c); } }, [0, H + 0.95, 2.9]); // ailes entoilées
    m.sock('perch', [1.75, G, W + 0.02], 0);
  } },
  // Ponton : tablier de planches à 0,25 m de l'eau sur des pieux battus, lisses basses, potence de levage et sa caisse au bout,
  // échelle de bain, bittes d'amarrage. L'allée reste libre d'un bout à l'autre ; on embarque au bout (sock_board).
  bldg_dock: { spec: { h: [5, 5.4], minY: -1.6, tris: 1500, socks: ['board', 'use'] }, build(m) {
    const D = 0.25, wd = 0x54412c, dk = 0x33271b, put = (g, c, o = {}) => m.put(Array.isArray(g) ? tri(g) : g, o.iron ? 'iron_fittings' : 'wood_planks', c, { ao: 0, jit: 0.06, ...o });
    for (let i = 0; i < 24; i++) { const z = -1.36 + i * 0.36, e = m.r(-0.06, 0.06); put(bx(-1.62 + e, 1.62 + e, D - 0.07, D + m.r(-0.012, 0.012), z, z + 0.335), tint(wd, m.r(0.78, 1.2))); } // platelage
    for (const x of [-1.2, 0, 1.2]) put(bx(x - 0.08, x + 0.08, D - 0.26, D - 0.07, -1.3, 7.2), dk);
    for (const z of [-0.9, 1.6, 4.1, 6.9]) { put(bx(-1.7, 1.7, D - 0.42, D - 0.26, z - 0.09, z + 0.09), dk); for (const s of [-1, 1]) { const top = z === 6.9 && s < 0 ? 3.45 : D + (z < 0 ? 0.35 : 0.62); put(pole([s * 1.6, -1.6, z], [s * 1.6, top, z], 0.15, 0.13, 7, false), tint(dk, m.r(0.9, 1.2))); if (top < 2) put(cyl(0.15, 0.15, 0.06, 7), 0x6b5a3c, { at: [s * 1.6, top - 0.12, z] }); } } // pieux, cordages lovés
    for (const s of [-1, 1]) put(bx(s * 1.6 - 0.07, s * 1.6 + 0.07, D, D + 0.1, -0.9, 6.9), tint(wd, 0.85)); // lisses basses
    put(bar([-1.6, 3.2, 6.9], [0.7, 3.5, 6.9], 0.13), dk); put(bar([-1.6, 2.35, 6.9], [-0.7, 3.28, 6.9], 0.09), dk); put(pole([0.62, 3.46, 6.9], [0.62, 1.75, 6.9], 0.018, 0.018, 4), 0x6b5a3c); put(bx(0.55, 0.69, 1.58, 1.78, 6.83, 6.97), C.iron, { iron: 1 }); // potence de levage
    put(bx(0.62, 1.42, D, D + 0.62, 6.15, 6.85, 'D'), 0x5c442a, { jit: 0.1 }); for (const y of [D + 0.06, D + 0.48]) put(bx(0.59, 1.45, y, y + 0.09, 6.12, 6.88, ''), 0x40301f); // caisse qui attend la barque
    for (const s of [-1, 1]) put(pole([s * 0.24 - 0.95, -1.3, 7.32], [s * 0.24 - 0.95, D + 0.5, 7.27], 0.04, 0.04, 5), wd); for (let i = 0; i < 5; i++) put(bx(-1.2, -0.7, -1.0 + i * 0.29, -0.95 + i * 0.29, 7.27, 7.34), tint(wd, 1.15)); // échelle
    for (const z of [0.4, 5.4]) for (const s of [-1, 1]) { put(cyl(0.07, 0.09, 0.22, 6), C.iron, { iron: 1, at: [s * 1.38, D + 0.11, z] }); put(bx(s * 1.38 - 0.15, s * 1.38 + 0.15, D + 0.2, D + 0.26, z - 0.05, z + 0.05), C.iron, { iron: 1 }); } // bittes d'amarrage
    m.sock('board', [0, D, 7.0], 0); m.sock('use', [0.2, D, 5.9], 45);
  } }
};
