// scripts/decor/levels.mjs — Ce qui relie et meuble les étages et les caves : volée de bois, volée de pierre, échelle de meunier, trémie (l'escalier
// qui descend, vu d'en haut), trappe ; étagère à provisions, casier à vin, sarcophage, sacs de grain. Un escalier remplit sa case et tourne : on le prend
// devant à droite, il monte vers le fond (-Z, contre le mur), fait demi-tour et débouche devant à gauche ; une volée et une trémie posées au même
// endroit se superposent comme dans une vraie cage. Façade +Z ; hauteur nominale d'une volée 2,7 m, étirée à celle du plafond.
import { cyl, ball, lathe, slab, tris as tri } from './kit.mjs';
import { face, bx, bar, pole, tint, PI } from './house_kit.mjs';

const WD = 0x725436, DK = 0x4b3927, IRON = 0x3f4045, ST = 0x77726a, LN = 0x938c7e, HALF = PI / 2, H = 2.7, geo = (g) => (Array.isArray(g) ? tri(g) : g);
const Q = (m) => (g, mat, c, o = {}) => m.put(geo(g), mat, c, { ao: 0.16, jit: 0.07, ...o });
const jar = (q, x, y, z, h, c) => q(lathe([[h * 0.28, 0], [h * 0.44, h * 0.35], [h * 0.4, h * 0.7], [h * 0.2, h * 0.86], [h * 0.28, h]], 6), 'clay', c, { at: [x, y, z], ao: 0 });
const keg = (q, x, y, z, r, l) => { q(cyl(r, r, l, 9), 'wood', tint(WD, 0.95), { at: [x, y, z], rot: [HALF, 0, 0], jit: 0.12 }); for (const t of [-0.3, 0.3]) q(cyl(r * 1.05, r * 1.05, 0.03, 9, true), 'metal_parts', IRON, { at: [x, y, z + t * l], rot: [HALF, 0, 0] }); };
const sackS = (q, x, z, w, h, yaw, c, S) => { q(lathe([[w * 0.36, 0], [w * 0.52, h * 0.1], [w * 0.56, h * 0.32], [w * 0.5, h * 0.55], [w * 0.34, h * 0.74], [w * 0.14, h * 0.84], [w * 0.2, h * 0.9], [w * 0.1, h * 0.95], [w * 0.17, h]], 7), 'sack_cloth', c, { at: [x, 0, z], rot: [0.06, yaw, -0.04], sc: [1, 1, 0.86], ...S }); q(cyl(w * 0.16, w * 0.16, 0.035, 5, true), 'rope', 0x7a6238, { at: [x, h * 0.845, z], ao: 0 }); };
const keg5 = (q, x, y, z, r, l) => { q(cyl(r, r, l, 5), 'wood', tint(WD, 0.95), { at: [x, y, z], rot: [HALF, 0, 0], jit: 0.12 }); for (const t of [-0.3, 0.3]) q(cyl(r * 1.05, r * 1.05, 0.03, 5, true), 'metal_parts', IRON, { at: [x, y, z + t * l], rot: [HALF, 0, 0] }); };
const sack = (q, x, y, z, w, h, yaw, c) => { q(lathe([[w * 0.32, 0], [w * 0.5, h * 0.18], [w * 0.52, h * 0.5], [w * 0.4, h * 0.78], [w * 0.13, h * 0.9], [w * 0.22, h]], 8), 'sack_cloth', c, { at: [x, y, z], rot: [0, yaw, 0], sc: [1, 1, 0.8], jit: 0.05 }); q(cyl(w * 0.15, w * 0.15, 0.03, 7, true), 'rope', 0x7a6238, { at: [x, y + h * 0.9, z], ao: 0 }); };

// L'escalier tournant, à s mètres du nez de la première marche sur la ligne de foulée (mêmes valeurs que stairs.js : RISERS, SIDE, NOSE) : les bords du
// noyau et du mur [x, z], la hauteur, et les marches, droites puis balancées autour du noyau.
const N = 14, NOSE = 0.95, BEND = HALF, LEN = NOSE * 2 + BEND, OUTER = 0.95, TURNS = [NOSE, NOSE + BEND / 4, NOSE + (3 * BEND) / 4, NOSE + BEND], yAt = (s) => Math.min(1, s / LEN + 0.5 / N) * H;
const edgeAt = (s, r) => { const a = (s - NOSE) / 0.5; if (a <= 0) return [r, NOSE - s]; if (a >= PI) return [-r, s - NOSE - BEND]; const c = Math.cos(a), n = Math.sin(a), k = r / Math.max(Math.abs(c), n); return [c * k, -n * k]; };
const stepAt = (i, r0, r1, nose = 0) => { // le contour de la marche i
  const a = Math.max(0, (i * LEN) / N - nose), b = ((i + 1) * LEN) / N, S = [a, ...TURNS.filter((t) => t > a + 0.01 && t < b - 0.01), b], P = [...S.map((t) => edgeAt(t, r1)), ...S.filter((t) => t !== TURNS[1] && t !== TURNS[2]).reverse().map((t) => edgeAt(t, r0))];
  return P.reduce((v, p, k) => v + p[0] * P[(k + 1) % P.length][1] - P[(k + 1) % P.length][0] * p[1], 0) > 0 ? P : P.reverse();
};
const EDGE = [0, ...TURNS, LEN], along = (r, y, t, w, a = 0, b = 5) => EDGE.slice(a, b).map((s0, k) => { const s1 = EDGE[a + k + 1], p = edgeAt(s0, r), q = edgeAt(s1, r), z = Math.abs(q[1] - p[1]) > Math.abs(q[0] - p[0]); return bar([p[0], Math.max(t * 0.62, yAt(s0) + y), p[1]], [q[0], yAt(s1) + y, q[1]], z ? t : w, z ? w : t); }); // une pièce qui file le long du bord : limon, main courante

export const MODELS = {
  // Volée de bois tournante : quatorze marches, limon et main courante côté mur, noyau rond, poteau de départ. Sans contremarches : on voit qui monte.
  int_stair_wood: { spec: { fit: [2, 2], h: [2.9, 3.75], tris: 620, socks: ['use'] }, build(m) {
    const q = Q(m), rim = (s) => edgeAt(s, 0.92), put = (L, c) => L.forEach((g) => q(g, 'wood_dark', c));
    for (let i = 0; i < N; i++) q(slab(stepAt(i, 0.06, OUTER, 0.03), 0.055), 'wood', tint(WD, m.r(1, 1.25)), { at: [0, ((i + 1) * H) / N - 0.055, 0] });
    put(along(0.925, -0.09, 0.2, 0.05), tint(DK, 1.15)); q(bar([0.07, 0.11, NOSE], [0.07, yAt(NOSE) - 0.05, 0], 0.18, 0.05), 'wood_dark', tint(DK, 1.1)); q(bar([-0.07, yAt(LEN - NOSE) - 0.05, 0], [-0.07, H - 0.12, NOSE], 0.18, 0.05), 'wood_dark', tint(DK, 1.1));
    q(cyl(0.075, 0.085, H + 0.86, 8), 'wood_dark', tint(DK, 1.3), { at: [0, (H + 0.86) / 2, 0] }); for (const [x, y0, z] of [[0.07, 0, 0.9], [-0.07, H - 0.2, 0.9]]) q(bx(x - 0.045, x + 0.045, y0, y0 ? H + 0.92 : 1.08, z - 0.045, z + 0.045, y0 ? '' : 'D'), 'wood_dark', tint(DK, 1.35));
    q(bar([0.07, 1, 0.9], [0.05, yAt(NOSE) + 0.86, 0], 0.06), 'wood', tint(WD, 1.1)); q(bar([-0.05, yAt(LEN - NOSE) + 0.72, 0], [-0.07, H + 0.84, 0.9], 0.06), 'wood', tint(WD, 1.1));
    for (const g of along(0.92, 0.86, 0.06, 0.06)) q(g, 'wood', tint(WD, 1.1)); for (const s of [0.06, 0.6, 1.34, 1.75, 2.13, 2.7, 3.3]) { const [x, z] = rim(s), y = yAt(s); q(bx(x - 0.022, x + 0.022, y - 0.06, y + 0.84, z - 0.022, z + 0.022, 'UD'), 'wood_dark', DK); }
    m.sock('use', [0.5, 0, 1.2], 180);
  } },
  // Volée de pierre tournante : marches massives portées par un noyau carré, corde en main courante contre le mur.
  int_stair_stone: { spec: { fit: [2, 2], h: [2.68, 3.75], tris: 520, socks: ['use'] }, build(m) {
    const q = Q(m); for (let i = 0; i < N; i++) { const y = ((i + 1) * H) / N, t = Math.min(y, 0.27); q(slab(stepAt(i, 0.09, OUTER, 0.015), t), 'stone_altar', tint(ST, m.r(0.86, 1.06)), { at: [0, y - t, 0], jit: 0.09 }); }
    q(bx(-0.11, 0.11, 0, H + 0.2, -0.11, 0.11, 'D'), 'stone_altar', tint(ST, 0.8)); q(ball(0.15, 7, 5), 'stone_altar', tint(ST, 0.95), { at: [0, H + 0.28, 0], ao: 0 });
    for (const s of EDGE) { const [x, z] = edgeAt(Math.min(LEN - 0.05, s + 0.05), 0.92); q(cyl(0.02, 0.024, 0.86, 5, true), 'metal_parts', IRON, { at: [x, yAt(s) + 0.4, z], ao: 0 }); } for (const g of along(0.92, 0.8, 0.035, 0.035)) q(g, 'rope', 0x7a6238, { ao: 0 });
    m.sock('use', [0.5, 0, 1.2], 180);
  } },
  // Échelle de meunier : raide, larges barreaux plats, appuyée au mur dans le coin gauche.
  int_ladder: { spec: { fit: [2, 2], h: [2.75, 3.1], tris: 260, socks: ['use'] }, build(m) {
    const q = Q(m), n = 9, X = -0.62, z = (t) => -0.12 - 0.72 * t; for (const s of [-1, 1]) q(bar([X + s * 0.26, 0, z(0)], [X + s * 0.26, H + 0.15, z(1.05)], 0.09, 0.05), 'wood_dark', tint(DK, 1.3));
    for (let i = 1; i <= n; i++) { const t = i / (n + 0.4), y = t * H; q(bx(X - 0.25, X + 0.25, y - 0.035, y, z(t) - 0.09, z(t) + 0.07), 'wood', tint(WD, m.r(1, 1.3))); }
    q(bx(X - 0.36, X + 0.36, H - 0.12, H, -0.95, -0.82), 'wood_dark', DK); m.sock('use', [-0.4, 0, 0.45], 180);
  } },
  // Trémie : l'escalier qui descend, vu de l'étage : on le prend devant à gauche, ses marches tournent par le fond et s'enfoncent dans le noir. Garde-corps au
  // milieu, plus bas au fond, sous les marches de la volée qui monte. Devant à droite, le plancher.
  int_stairwell: { spec: { fit: [2, 2], h: [0.9, 1.05], tris: 420, socks: ['use'] }, build(m) {
    const q = Q(m), R = 0.92, INK = 0x040302, dk = (k) => tint(DK, k), post = (x, z, y) => q(bx(x - 0.035, x + 0.035, 0, y, z - 0.035, z + 0.035, 'D'), 'wood_dark', dk(1.15)); q(bx(-R, -0.03, 0, 0.012, -R, 0.71, 'D'), 'wood_dark', INK, { ao: 0, jit: 0 }); q(bx(-0.03, R, 0, 0.012, -R, -0.03, 'D'), 'wood_dark', INK, { ao: 0, jit: 0 });
    for (let j = 0; j < 9; j++) { const k = Math.pow(1 - j / 9.5, 1.8); q(face(stepAt(N - 2 - j, 0.08, 0.9 - j * 0.012, -0.035).map(([x, z]) => [x, 0.016, z])), 'wood', tint(WD, 0.95 * k + 0.02), { ao: 0, jit: 0.03 }); }
    for (const [a, b, c, d] of [[-0.97, -R, -0.97, 0.76], [-R, 0.97, -0.97, -R], [R, 0.97, -R, 0], [-0.03, R, -0.06, 0], [-0.05, 0.01, 0, 0.76], [-R, -0.05, 0.71, 0.76]]) q(bx(a, b, 0, 0.055, c, d, 'D'), 'wood_dark', dk(1.3));
    for (const [x, z, y] of [[-0.02, 0.8, 0.96], [-0.02, -0.03, 0.96], [0.9, -0.03, 0.7], [-0.94, 0.8, 0.96], [-0.94, -0.94, 0.96], [0.9, -0.94, 0.7]]) post(x, z, y);
    for (const [a, b, y, c, d] of [[-0.05, 0.01, 0.9, 0, 0.8], [-0.97, -0.91, 0.9, -0.94, 0.8], [-0.94, 0.9, 0.62, -0.97, -0.91], [0.02, 0.9, 0.62, -0.06, 0], [0.87, 0.93, 0.62, -0.94, -0.03]]) q(bx(a, b, y, y + 0.055, c, d), 'wood', tint(WD, 1.05)); q(bx(-0.04, 0, 0.45, 0.49, 0, 0.8), 'wood', WD); m.sock('use', [-0.5, 0, 1.2], 180);
  } },
  // Trappe de cave au ras du plancher : cadre, quatre planches, deux pentures, un anneau. On marche dessus.
  int_hatch: { spec: { fit: [1.02, 0.98], h: [0.03, 0.12], tris: 260, socks: ['use'] }, build(m) {
    const q = Q(m), y = 0.032;
    for (const [a, b, c, d] of [[-0.48, 0.48, 0.4, 0.47], [-0.48, 0.48, -0.47, -0.4], [-0.48, -0.41, -0.4, 0.4], [0.41, 0.48, -0.4, 0.4]]) q(bx(a, b, 0, y + 0.009, c, d, 'D'), 'wood_dark', DK, { jit: 0.08 });
    for (let i = 0; i < 4; i++) q(bx(-0.4 + i * 0.2 + 0.008, -0.2 + i * 0.2 - 0.008, 0, y, -0.4, 0.4, 'D'), 'wood', tint(WD, [0.84, 1.12, 0.94, 1.06][i]), { jit: 0.1 });
    for (const z of [-0.24, 0.24]) { q(bx(-0.46, 0.28, y, y + 0.016, z - 0.034, z + 0.034, 'D'), 'metal_parts', tint(IRON, 1.25), { ao: 0 }); q(bx(-0.47, -0.39, y, y + 0.026, z - 0.04, z + 0.04, 'D'), 'metal_parts', tint(IRON, 1.4), { ao: 0 }); }
    q(bx(0.19, 0.23, y, y + 0.026, -0.025, 0.025, 'D'), 'metal_parts', tint(IRON, 1.8), { ao: 0 }); // attache de l'anneau
    for (let i = 0; i < 6; i++) { const a = (i * PI) / 3, b = a + PI / 3; q(bar([0.28 + Math.cos(a) * 0.09, y + 0.024, Math.sin(a) * 0.09], [0.28 + Math.cos(b) * 0.09, y + 0.024, Math.sin(b) * 0.09], 0.018), 'metal_parts', tint(IRON, 2.2), { ao: 0 }); }
    m.sock('use', [0, 0, 0.5], 180);
  } },
  // Étagère à provisions : quatre planches entre deux montants, bocaux, miches, meules de fromage, caissettes.
  int_shelf: { spec: { fit: [1.72, 0.52], h: [1.85, 2.1], tris: 1000, socks: ['use'] }, build(m) {
    const q = Q(m); for (const x of [-0.8, 0.8]) for (const z of [-0.2, 0.18]) q(bx(x - 0.035, x + 0.035, 0, 1.92, z - 0.035, z + 0.035, 'D'), 'wood_dark', DK); for (const y of [0.2, 0.72, 1.24, 1.76]) q(bx(-0.84, 0.84, y - 0.045, y, -0.24, 0.22), 'wood', tint(WD, m.r(0.95, 1.2)));
    for (const [x, y, h, c] of [[-0.62, 1.24, 0.28, 0x7a4a2c], [-0.36, 1.24, 0.22, 0x5c5a4a], [0.62, 1.24, 0.3, 0x6e4430], [-0.6, 0.72, 0.32, 0x5c5a4a], [0.2, 1.76, 0.2, 0x7a5030], [-0.2, 1.76, 0.24, 0x6e4430]]) jar(q, x, y, 0, h, c);
    for (const x of [0.02, 0.32]) q(ball(0.12, 7, 5), 'bread_crust', 0x8a5a2a, { at: [x, 1.3, 0.02], sc: [1.3, 0.6, 0.9], ao: 0 }); for (const [x, y, c] of [[0.1, 0.72, 0xa8863a], [0.1, 0.83, 0x9c7a34], [0.5, 0.72, 0xa8863a]]) q(cyl(0.17, 0.17, 0.1, 10), 'cheese', c, { at: [x, y + 0.05, 0], ao: 0 });
    for (const [x, w] of [[-0.45, 0.5], [0.3, 0.6]]) { q(bx(x - w / 2, x + w / 2, 0.2, 0.46, -0.2, 0.18, 'D'), 'wood', tint(WD, 0.85)); for (let i = 0; i < 4; i++) q(ball(0.075, 5, 4), 'veg_root', [0x7a5a2c, 0x7a4326, 0x54602c, 0x6e4a30][i], { at: [x - w / 2 + 0.1 + (i * (w - 0.2)) / 3, 0.49, m.r(-0.08, 0.08)], ao: 0 }); } m.sock('use', [0, 0, 0.75], 180);
  } },
  // Casier à vin : croisillons où dorment les bouteilles, deux tonnelets au pied.
  int_wine_rack: { spec: { fit: [1.72, 0.62], h: [1.8, 2.05], tris: 1150, socks: ['use'] }, build(m) {
    const q = Q(m); for (const x of [-0.82, 0, 0.82]) q(bx(x - 0.035, x + 0.035, 0, 1.9, -0.26, 0.14, 'D'), 'wood_dark', DK); for (const y of [0.62, 0.92, 1.22, 1.52, 1.86]) q(bx(-0.84, 0.84, y - 0.035, y, -0.26, 0.14, 'DB'), 'wood', tint(WD, m.r(0.85, 1.1)));
    for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { if (m.r(0, 1) < 0.12) continue; const x = -0.66 + i * 0.25 + (i > 2 ? 0.07 : 0), y = 0.69 + j * 0.3; q(cyl(0.024, 0.055, 0.40, 5, true), 'clay_bottle', [0x23301c, 0x2c2418, 0x1c2a26][(i + j) % 3], { at: [x, y, -0.04], rot: [HALF, 0, 0], ao: 0, jit: 0.1 }); }
    for (const x of [-0.42, 0.42]) { keg5(q, x, 0.3, -0.03, 0.25, 0.5); q(bx(x - 0.26, x + 0.26, 0, 0.07, -0.16, 0.1, 'D'), 'wood_dark', DK); } m.sock('use', [0, 0, 0.8], 180);
  } },
  // Sarcophage : cuve de pierre à arcatures, dalle débordante, gisant aux mains jointes, la tête du côté du mur.
  int_coffin: { spec: { fit: [0.98, 1.9], h: [0.95, 1.2], tris: 460, socks: ['use'] }, build(m) {
    const q = Q(m); q(bx(-0.44, 0.44, 0, 0.1, -0.92, 0.92, 'D'), 'stone_altar', tint(ST, 0.8)); q(bx(-0.36, 0.36, 0.1, 0.68, -0.84, 0.84, 'UD'), 'stone_altar', ST); q(bx(-0.45, 0.45, 0.68, 0.8, -0.93, 0.93), 'stone_altar', LN);
    for (const s of [-1, 1]) for (const z of [-0.56, 0, 0.56]) q(face([[s * 0.366, 0.18, z - 0.2], [s * 0.366, 0.18, z + 0.2], [s * 0.366, 0.46, z + 0.2], [s * 0.366, 0.6, z], [s * 0.366, 0.46, z - 0.2]], [0, 0.4, z]), 'stone_altar', tint(ST, 0.62), { ao: 0 });
    q(lathe([[0.02, 0], [0.2, 0.06], [0.24, 0.5], [0.19, 1.0], [0.14, 1.36], [0.02, 1.42]], 8), 'stone_altar', tint(LN, 0.92), { at: [0, 0.82, -0.52], rot: [HALF, 0, 0], sc: [1, 1, 0.55] }); q(ball(0.12, 8, 6), 'stone_altar', tint(LN, 1.02), { at: [0, 0.92, -0.66], ao: 0 }); q(bx(-0.22, 0.22, 0.8, 0.86, -0.84, -0.54, 'D'), 'stone_altar', tint(ST, 0.95));
    q(bar([-0.14, 0.95, -0.28], [0, 1.03, -0.02], 0.07), 'stone_altar', LN, { ao: 0 }); q(bar([0.14, 0.95, -0.28], [0, 1.03, -0.02], 0.07), 'stone_altar', LN, { ao: 0 }); m.sock('use', [0, 0, 1.35], 180);
  } },
  // Sacs de grain : cinq sacs ficelés, trois debout au fond, un couché, un sac ouvert et sa pelle.
  int_sacks: { spec: { fit: [1.45, 1.35], h: [0.75, 1.0], tris: 720, socks: ['use'] }, build(m) {
    const q = Q(m), C = [0x8a7450, 0x7c6844, 0x94805a], S = { smooth: true, jit: 0.04 };
    sackS(q, -0.4, -0.28, 0.56, 0.84, 0.2, C[0], S); sackS(q, 0.12, -0.34, 0.58, 0.78, 1.3, C[1], S); sackS(q, 0.44, -0.02, 0.48, 0.68, 2.2, C[2], S);
    q(lathe([[0.18, 0], [0.27, 0.1], [0.25, 0.3], [0.29, 0.42], [0.26, 0.46]], 8), 'sack_cloth', C[2], { at: [0.3, 0, 0.36], ...S }); q(cyl(0.25, 0.25, 0.02, 10), 'grain', 0xa88438, { at: [0.3, 0.42, 0.36], ao: 0 }); for (let i = 0; i < 5; i++) q(ball(0.025, 4, 2), 'grain', 0xb8944a, { at: [0.3 + Math.cos(i * 0.9) * 0.3, 0.02, 0.66 + Math.abs(Math.sin(i * 0.9)) * 0.12], ao: 0 }); q(bar([0.3, 0.44, 0.36], [0.5, 0.74, 0.42], 0.03), 'wood', tint(WD, 1.2), { ao: 0 }); q(pole([0.26, 0.42, 0.35], [0.33, 0.47, 0.37], 0.07, 0.04, 6), 'metal_parts', IRON, { ao: 0 }); m.sock('use', [0, 0, 0.85], 180);
  } }
};
