// scripts/decor/levels.mjs — Ce qui relie et meuble les étages et les caves : volée de bois, volée de pierre, échelle de meunier, trémie (l'escalier
// qui descend, vu d'en haut), trappe ; étagère à provisions, casier à vin, sarcophage, sacs de grain. Les escaliers tiennent dans la moitié du fond
// de leur case (-Z contre le mur) : la moitié de devant reste libre pour qui passe ; une volée et une trémie posées au même endroit se superposent
// comme dans une vraie cage. Façade +Z ; hauteur nominale d'une volée 2,7 m, étirée à celle du plafond.
import { cyl, ball, lathe, tris as tri } from './kit.mjs';
import { face, bx, bar, pole, tint, PI } from './house_kit.mjs';

const WD = 0x725436, DK = 0x4b3927, IRON = 0x3f4045, ST = 0x77726a, LN = 0x938c7e, HALF = PI / 2, H = 2.7, geo = (g) => (Array.isArray(g) ? tri(g) : g);
const Q = (m) => (g, mat, c, o = {}) => m.put(geo(g), mat, c, { ao: 0.16, jit: 0.07, ...o });
const jar = (q, x, y, z, h, c) => q(lathe([[h * 0.28, 0], [h * 0.44, h * 0.35], [h * 0.4, h * 0.7], [h * 0.2, h * 0.86], [h * 0.28, h]], 6), 'clay', c, { at: [x, y, z], ao: 0 });
const keg = (q, x, y, z, r, l) => { q(cyl(r, r, l, 9), 'wood', tint(WD, 0.95), { at: [x, y, z], rot: [HALF, 0, 0], jit: 0.12 }); for (const t of [-0.3, 0.3]) q(cyl(r * 1.05, r * 1.05, 0.03, 9, true), 'metal_parts', IRON, { at: [x, y, z + t * l], rot: [HALF, 0, 0] }); };
const sackS = (q, x, z, w, h, yaw, c, S) => { q(lathe([[w * 0.36, 0], [w * 0.52, h * 0.1], [w * 0.56, h * 0.32], [w * 0.5, h * 0.55], [w * 0.34, h * 0.74], [w * 0.14, h * 0.84], [w * 0.2, h * 0.9], [w * 0.1, h * 0.95], [w * 0.17, h]], 7), 'sack_cloth', c, { at: [x, 0, z], rot: [0.06, yaw, -0.04], sc: [1, 1, 0.86], ...S }); q(cyl(w * 0.16, w * 0.16, 0.035, 5, true), 'rope', 0x7a6238, { at: [x, h * 0.845, z], ao: 0 }); };
const keg5 = (q, x, y, z, r, l) => { q(cyl(r, r, l, 5), 'wood', tint(WD, 0.95), { at: [x, y, z], rot: [HALF, 0, 0], jit: 0.12 }); for (const t of [-0.3, 0.3]) q(cyl(r * 1.05, r * 1.05, 0.03, 5, true), 'metal_parts', IRON, { at: [x, y, z + t * l], rot: [HALF, 0, 0] }); };
const sack = (q, x, y, z, w, h, yaw, c) => { q(lathe([[w * 0.32, 0], [w * 0.5, h * 0.18], [w * 0.52, h * 0.5], [w * 0.4, h * 0.78], [w * 0.13, h * 0.9], [w * 0.22, h]], 8), 'sack_cloth', c, { at: [x, y, z], rot: [0, yaw, 0], sc: [1, 1, 0.8], jit: 0.05 }); q(cyl(w * 0.15, w * 0.15, 0.03, 7, true), 'rope', 0x7a6238, { at: [x, y + h * 0.9, z], ao: 0 }); };

export const MODELS = {
  // Volée de bois droite, de gauche à droite le long du mur : onze marches, deux limons, main courante et balustres du côté de la pièce. Ouverte dessous.
  int_stair_wood: { spec: { fit: [2, 2], h: [2.9, 3.7], tris: 620, socks: ['use'] }, build(m) {
    const q = Q(m), n = 11, x = (i) => -0.95 + (i * 1.9) / n, y = (i) => ((i + 1) * H) / n;
    for (let i = 0; i < n; i++) q(bx(x(i) - 0.02, x(i + 1) + 0.03, y(i) - 0.05, y(i), -0.9, -0.16), 'wood', tint(WD, m.r(1, 1.25)));
    for (const z of [-0.88, -0.16]) q(bar([-0.95, 0.06, z], [0.95, H - 0.04, z], 0.2, 0.05), 'wood_dark', tint(DK, 1.15));
    q(bx(-0.98, -0.88, 0, 1.12, -0.2, -0.1, 'D'), 'wood_dark', tint(DK, 1.3)); q(ball(0.07, 7, 5), 'wood_dark', tint(DK, 1.4), { at: [-0.93, 1.17, -0.15], ao: 0 });
    for (let i = 2; i < n; i += 2) q(bx(x(i) + 0.06, x(i) + 0.1, y(i), y(i) + 0.84, -0.17, -0.13, 'UD'), 'wood_dark', DK); q(bar([-0.93, 1.06, -0.15], [0.95, H + 0.86, -0.15], 0.06), 'wood', tint(WD, 1.1));
    m.sock('use', [0, 0, 0.4], 180);
  } },
  // Volée de pierre : marches massives sur une voûte rampante, noyau plein au départ, corde en main courante contre le mur.
  int_stair_stone: { spec: { fit: [2, 2], h: [2.68, 3.4], tris: 520, socks: ['use'] }, build(m) {
    const q = Q(m), n = 10, x = (i) => -0.95 + (i * 1.9) / n, y = (i) => ((i + 1) * H) / n;
    for (let i = 0; i < n; i++) q(bx(x(i), x(i + 1) + 0.02, Math.max(0, y(i) - 0.52), y(i), -0.92, -0.12), 'stone_altar', tint(ST, m.r(0.86, 1.06)), { jit: 0.09 });
    q(bx(0.72, 0.95, 0, H - 0.5, -0.92, -0.12, 'UD'), 'stone_altar', tint(ST, 0.8)); q(bx(-0.95, -0.57, 0, 0.42, -0.92, -0.12, 'D'), 'stone_altar', tint(ST, 0.82));
    for (let i = 1; i < n; i += 3) { q(cyl(0.02, 0.02, 0.1, 5), 'metal_parts', IRON, { at: [x(i) + 0.1, y(i) + 0.82, -0.9], rot: [HALF, 0, 0], ao: 0 }); if (i + 3 < n) q(bar([x(i) + 0.1, y(i) + 0.8, -0.86], [x(i + 3) + 0.1, y(i + 3) + 0.8, -0.86], 0.035), 'rope', 0x7a6238, { ao: 0 }); }
    m.sock('use', [0, 0, 0.4], 180);
  } },
  // Échelle de meunier : raide, larges barreaux plats, appuyée au mur dans le coin gauche.
  int_ladder: { spec: { fit: [2, 2], h: [2.75, 3.1], tris: 260, socks: ['use'] }, build(m) {
    const q = Q(m), n = 9, X = -0.62, z = (t) => -0.12 - 0.72 * t; for (const s of [-1, 1]) q(bar([X + s * 0.26, 0, z(0)], [X + s * 0.26, H + 0.15, z(1.05)], 0.09, 0.05), 'wood_dark', tint(DK, 1.3));
    for (let i = 1; i <= n; i++) { const t = i / (n + 0.4), y = t * H; q(bx(X - 0.25, X + 0.25, y - 0.035, y, z(t) - 0.09, z(t) + 0.07), 'wood', tint(WD, m.r(1, 1.3))); }
    q(bx(X - 0.36, X + 0.36, H - 0.12, H, -0.95, -0.82), 'wood_dark', DK); m.sock('use', [-0.4, 0, 0.45], 180);
  } },
  // Trémie : l'escalier qui descend, vu de l'étage : cadre, marches qui s'enfoncent dans le noir vers la gauche, garde-corps devant et au bout.
  int_stairwell: { spec: { fit: [2, 2], h: [0.9, 1.05], tris: 420, socks: ['use'] }, build(m) {
    const q = Q(m), x0 = -0.5, x1 = 0.93, z0 = -0.9, z1 = -0.18, n = 7; q(bx(x0, x1, 0, 0.012, z0, z1, 'D'), 'wood_dark', 0x040302, { ao: 0, jit: 0 });
    for (let i = 0; i < n; i++) { const a = x1 - (i * (x1 - x0)) / n, b = a - ((x1 - x0) / n) * 0.72, k = Math.pow(1 - i / n, 1.7); q(face([[b, 0.016, z0 + 0.03], [b, 0.016, z1 - 0.03], [a, 0.016, z1 - 0.03], [a, 0.016, z0 + 0.03]], [0, -1, -0.5]), 'wood', tint(WD, 0.95 * k + 0.02), { ao: 0, jit: 0.03 }); }
    for (const [a, b, c, d] of [[x0 - 0.06, x1 + 0.04, z1, z1 + 0.07], [x0 - 0.06, x1 + 0.04, z0 - 0.05, z0], [x0 - 0.06, x0, z0, z1]]) q(bx(a, b, 0, 0.07, c, d, 'D'), 'wood_dark', tint(DK, 1.3));
    for (const [x, z] of [[x0 - 0.03, z0 + 0.02], [x0 - 0.03, z1 + 0.03], [0.02, z1 + 0.03], [0.5, z1 + 0.03]]) q(bx(x - 0.035, x + 0.035, 0.05, 0.94, z - 0.035, z + 0.035, 'D'), 'wood_dark', tint(DK, 1.15));
    q(bx(x0 - 0.07, 0.54, 0.9, 0.96, z1, z1 + 0.06), 'wood', tint(WD, 1.05)); q(bx(x0 - 0.06, x0, 0.9, 0.96, z0, z1), 'wood', tint(WD, 1.05)); q(bx(x0 - 0.05, 0.5, 0.48, 0.52, z1 + 0.01, z1 + 0.05), 'wood', WD); m.sock('use', [0.3, 0, 0.45], 180);
  } },
  // Trappe de cave au ras du plancher : cadre, quatre planches, deux pentures, un anneau. On marche dessus.
  int_hatch: { spec: { fit: [1.02, 0.98], h: [0.03, 0.12], tris: 260, socks: ['use'] }, build(m) {
    const q = Q(m), y = 0.03; for (const [a, b, c, d] of [[-0.48, 0.48, 0.4, 0.47], [-0.48, 0.48, -0.47, -0.4], [-0.48, -0.41, -0.4, 0.4], [0.41, 0.48, -0.4, 0.4]]) q(bx(a, b, 0, y + 0.005, c, d, 'D'), 'wood_dark', DK);
    for (let i = 0; i < 4; i++) q(bx(-0.4 + i * 0.2 + 0.006, -0.2 + i * 0.2 - 0.006, 0, y, -0.4, 0.4, 'D'), 'wood', tint(WD, m.r(0.8, 1.15))); for (const z of [-0.24, 0.24]) q(bx(-0.46, 0.26, y, y + 0.014, z - 0.03, z + 0.03, 'D'), 'metal_parts', IRON, { ao: 0 });
    for (let i = 0; i < 8; i++) { const a = (i * PI) / 4, b = a + PI / 4; q(bar([0.27 + Math.cos(a) * 0.07, y + 0.02, Math.sin(a) * 0.07], [0.27 + Math.cos(b) * 0.07, y + 0.02, Math.sin(b) * 0.07], 0.018), 'metal_parts', tint(IRON, 1.4), { ao: 0 }); } m.sock('use', [0, 0, 0.5], 180);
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
