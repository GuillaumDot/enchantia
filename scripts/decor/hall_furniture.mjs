// scripts/decor/hall_furniture.mjs — Meubles des grandes salles : comptoir et chantier de tonneaux, tables longues qui se mettent bout à
// bout (2 m, une case), bancs d'église, autel, lutrin, fonts, colonnes, lustre, vitrail, tapisserie, râtelier, paravent, trône du dais.
// Façade +Z (côté d'usage), dos -Z contre le mur, comme furniture.mjs. Ce qui pend (lustre) a son point d'accroche à Y = 0.
import { cyl, cone, ball, lathe, tris as tri } from './kit.mjs';
import { face, bx, bar, pole, tint, PI } from './house_kit.mjs';

const WD = 0x725436, DK = 0x4b3927, IRON = 0x3f4045, HALF = PI / 2, GOLD = 0x9a7830, RED = 0x5a1c1c, ST = 0x77726a, LN = 0x938c7e, geo = (g) => (Array.isArray(g) ? tri(g) : g);
const Q = (m) => (g, mat, c, o = {}) => m.put(geo(g), mat, c, { ao: 0.18, jit: 0.07, ...o });
const glow = (m) => m.mat('flame_glow', { emissive: [0.9, 0.42, 0.1] });
const candle = (q, x, y, z, h = 0.14, r = 0.024) => { q(cyl(r * 0.9, r, h, 6), 'wax', 0xb8a988, { at: [x, y + h / 2, z], ao: 0 }); q(cone(0.016, 0.06, 5), 'flame_glow', 0xc8782a, { at: [x, y + h + 0.035, z], ao: 0, jit: 0 }); };
const mug = (q, x, y, z) => { q(cyl(0.05, 0.045, 0.12, 7), 'pewter_metal', 0x77797c, { at: [x, y + 0.06, z], ao: 0 }); q(bx(x + 0.045, x + 0.085, y + 0.03, y + 0.09, z - 0.01, z + 0.01), 'pewter_metal', 0x6d6f72, { ao: 0 }); };
const plate = (q, x, y, z, food) => { q(cyl(0.12, 0.09, 0.025, 9), 'pewter_metal', 0x6d6f72, { at: [x, y + 0.013, z], ao: 0 }); if (food) q(ball(0.065, 6, 4), 'bread_crust', food, { at: [x, y + 0.045, z], sc: [1.1, 0.6, 0.9], ao: 0 }); };
const keg = (q, x, y, z, r, l, tap) => { q(cyl(r, r, l, 10), 'wood', tint(WD, 0.95), { at: [x, y, z], rot: [HALF, 0, 0], jit: 0.12 }); for (const t of [-0.34, -0.12, 0.12, 0.34]) q(cyl(r * 1.04, r * 1.04, 0.035, 10, true), 'metal_parts', IRON, { at: [x, y, z + t * l], rot: [HALF, 0, 0] });
  if (tap) { q(cyl(0.022, 0.022, 0.12, 5), 'brass_metal', 0x8a6a2c, { at: [x, y - r * 0.55, z + l / 2 + 0.05], rot: [HALF, 0, 0], ao: 0 }); q(bx(x - 0.012, x + 0.012, y - r * 0.55, y - r * 0.55 + 0.08, z + l / 2 + 0.06, z + l / 2 + 0.085), 'brass_metal', 0x8a6a2c, { ao: 0 }); } };
const shaft = (r, h, n = 10) => lathe([[r * 1.45, 0], [r * 1.45, 0.16], [r * 1.18, 0.24], [r * 1.2, 0.3], [r, 0.36], [r * 0.94, h - 0.5], [r * 1.12, h - 0.44], [r * 1.05, h - 0.38], [r * 1.5, h - 0.14], [r * 1.5, h]], n);
const arc = (w, h, n = 8) => { const r = w / 2, ys = h - w * 0.86, P = [[-r, 0], [r, 0]]; for (let i = 0; i <= n / 2; i++) { const a = (i / (n / 2)) * 1.05; P.push([-r + w * Math.cos(a), ys + w * Math.sin(a) * 0.98]); } for (let i = n / 2 - 1; i >= 0; i--) { const a = (i / (n / 2)) * 1.05; P.push([r - w * Math.cos(a), ys + w * Math.sin(a) * 0.98]); } return P; };

export const MODELS = {
  // Comptoir : travée de 2 m (les travées se touchent), plateau épais à 1,06 m, panneaux, barre de pied, chopes, écuelle de pièces.
  int_bar: { spec: { fit: [2.02, 0.78], h: [1.15, 1.4], tris: 420, socks: ['use'] }, build(m) {
    const q = Q(m); q(bx(-1, 1, 0.98, 1.06, -0.34, 0.38), 'wood', tint(WD, 1.25), { jit: 0.1 }); q(bx(-1, 1, 0.08, 0.98, 0.16, 0.22, 'UD'), 'wood_dark', tint(DK, 1.25)); q(bx(-1, 1, 0, 0.08, 0.1, 0.26, 'D'), 'wood_dark', DK); q(bx(-1, 1, 0.5, 0.54, -0.28, 0.16, 'F'), 'wood', WD);
    for (const x of [-0.94, 0, 0.94]) q(bx(x - 0.06, x + 0.06, 0.08, 0.98, -0.28, 0.26, 'UD'), 'wood_dark', DK); for (const x of [-0.47, 0.47]) q(bx(x - 0.32, x + 0.32, 0.22, 0.84, 0.22, 0.245, 'B'), 'wood', tint(WD, 0.95)); q(pole([-1, 0.2, 0.36], [1, 0.2, 0.36], 0.022, 0.022, 6), 'brass_metal', 0x8a6a2c); for (const x of [-0.6, 0.6]) q(bar([x, 0.2, 0.36], [x, 0.24, 0.24], 0.025), 'brass_metal', 0x8a6a2c);
    mug(q, -0.7, 1.06, 0.12); mug(q, -0.5, 1.06, -0.08); mug(q, 0.62, 1.06, 0.2); q(lathe([[0.05, 0], [0.09, 0.08], [0.085, 0.2], [0.05, 0.26], [0.06, 0.3]], 8), 'clay', 0x7a4a2c, { at: [0.28, 1.06, -0.1], ao: 0 }); q(cyl(0.08, 0.05, 0.035, 8), 'pewter_metal', 0x6d6f72, { at: [-0.12, 1.08, 0.14], ao: 0 });
    m.sock('use', [0, 0, 0.95], 180);
  } },
  // Chantier de tonneaux : quatre fûts couchés à robinet sur deux étages, cales, cruches sur le dessus.
  int_kegs: { spec: { fit: [1.96, 0.98], h: [1.5, 1.9], tris: 900, socks: ['use'] }, build(m) {
    const q = Q(m); for (const s of [-1, 1]) for (const z of [-0.3, 0.28]) q(bx(s * 0.92 - 0.045, s * 0.92 + 0.045, 0, 1.5, z - 0.045, z + 0.045, 'D'), 'wood_dark', DK); for (const y of [0.12, 0.82]) for (const z of [-0.3, 0.28]) q(bx(-0.92, 0.92, y, y + 0.09, z - 0.04, z + 0.04), 'wood_dark', tint(DK, 1.15)); q(bx(-0.96, 0.96, 1.5, 1.55, -0.36, 0.34), 'wood', tint(WD, 1.1));
    for (const [y, r] of [[0.5, 0.31], [1.19, 0.29]]) for (const s of [-1, 1]) keg(q, s * 0.44, y, 0, r, 0.78, 1); for (const [x, h] of [[-0.6, 0.24], [-0.25, 0.18], [0.5, 0.22]]) q(lathe([[0.05, 0], [0.09, h * 0.35], [0.08, h * 0.7], [0.04, h * 0.86], [0.055, h]], 7), 'clay', 0x7a5030, { at: [x, 1.55, 0], ao: 0 });
    m.sock('use', [0, 0, 1.0], 180);
  } },
  // Table longue : travée de 2 m, plateau de trois planches, tréteaux ; pain, plats, chopes, chandelle. Bout à bout : une table de banquet.
  int_table_long: { spec: { fit: [2.02, 0.94], h: [0.92, 1.15], tris: 740, socks: ['use'] }, build(m) {
    const q = Q(m); glow(m); for (let i = 0; i < 3; i++) q(bx(-1, 1, 0.73, 0.785, -0.45 + i * 0.3, -0.155 + i * 0.3), 'wood', tint(WD, m.r(0.95, 1.2))); q(bx(-1, 1, 0.64, 0.73, -0.05, 0.05), 'wood_dark', DK); for (const s of [-1, 1]) { for (const z of [-1, 1]) q(bar([s * 0.72, 0, z * 0.36], [s * 0.72, 0.68, z * 0.16], 0.07), 'wood_dark', DK); q(bx(s * 0.72 - 0.04, s * 0.72 + 0.04, 0.62, 0.7, -0.4, 0.4), 'wood_dark', DK); q(bx(s * 0.72 - 0.03, s * 0.72 + 0.03, 0.2, 0.27, -0.3, 0.3), 'wood_dark', DK); }
    q(bx(-0.72, 0.72, 0.2, 0.26, -0.03, 0.03), 'wood_dark', tint(DK, 1.2)); for (const [x, z, f] of [[-0.62, 0.26, 0x8a5a2a], [0.1, 0.27, 0], [0.7, 0.25, 0x6a3a22], [-0.3, -0.27, 0x6a3a22], [0.42, -0.26, 0x8a5a2a]]) plate(q, x, 0.785, z, f); mug(q, -0.4, 0.785, 0.2); mug(q, 0.35, 0.785, 0.22); mug(q, -0.02, 0.785, -0.24);
    q(ball(0.11, 7, 5), 'bread_crust', 0x8a5a2a, { at: [-0.74, 0.83, -0.1], sc: [1.4, 0.5, 0.8], ao: 0 }); q(cyl(0.06, 0.07, 0.02, 7), 'metal_parts', IRON, { at: [0.12, 0.795, 0], ao: 0 }); candle(q, 0.12, 0.8, 0, 0.16); m.sock('use', [0, 0, 0.95], 180);
  } },
  // Banc d'église : assise à 0,46 m, dossier plein à livres, joues découpées, agenouilloir devant.
  int_pew: { spec: { fit: [1.92, 0.76], h: [0.95, 1.08], tris: 260, socks: ['sit', 'sit2'] }, build(m) {
    const q = Q(m); q(bx(-0.9, 0.9, 0.41, 0.46, -0.2, 0.2), 'wood', tint(WD, 1.1)); q(bx(-0.9, 0.9, 0.5, 0.92, -0.27, -0.22), 'wood', WD); q(bx(-0.92, 0.92, 0.92, 0.98, -0.32, -0.2), 'wood_dark', tint(DK, 1.3)); q(bx(-0.88, 0.88, 0.62, 0.65, -0.35, -0.27), 'wood_dark', DK); for (const s of [-1, 1]) { q(bx(s * 0.92 - 0.03, s * 0.92 + 0.03, 0, 0.72, -0.3, 0.22, 'D'), 'wood_dark', DK); q(bx(s * 0.92 - 0.03, s * 0.92 + 0.03, 0.72, 1.02, -0.32, -0.12, 'D'), 'wood_dark', DK); }
    q(bx(-0.86, 0.86, 0.1, 0.15, 0.24, 0.36), 'leather_pad', 0x5a3424); for (const [x, c] of [[-0.5, 0x5c2a22], [0.1, 0x2f4034], [0.55, 0x32405a]]) q(bx(x - 0.07, x + 0.07, 0.65, 0.84, -0.345, -0.29), 'leather_book', c, { ao: 0 }); m.sock('sit', [-0.42, 0.46, 0.02], 0); m.sock('sit2', [0.42, 0.46, 0.02], 0);
  } },
  // Autel : table de pierre sculptée, nappe brodée, soleil d'or, deux grands cierges, calice, livre ouvert.
  int_altar: { spec: { fit: [1.96, 0.98], h: [1.7, 2.05], tris: 620, socks: ['use'] }, build(m) {
    const q = Q(m); glow(m); q(bx(-0.95, 0.95, 0, 0.12, -0.46, 0.46, 'D'), 'stone_altar', tint(ST, 0.9)); q(bx(-0.8, 0.8, 0.12, 0.88, -0.34, 0.34, 'UD'), 'stone_altar', ST); q(bx(-0.92, 0.92, 0.88, 1.0, -0.42, 0.42), 'stone_altar', LN); for (const x of [-0.52, 0, 0.52]) q(face(arc(0.36, 0.6).map(([a, b]) => [x + a, 0.2 + b, 0.352]), [x, 0.5, 0]), 'stone_altar', tint(ST, 0.72), { ao: 0 });
    q(bx(-0.94, 0.94, 1.0, 1.012, -0.43, 0.43), 'linen_cloth', 0xb8ae96, { ao: 0 }); for (const s of [-1, 1]) q(face([[s * 0.945, 1.01, -0.4], [s * 0.945, 1.01, 0.4], [s * 0.95, 0.5, 0.4], [s * 0.95, 0.5, -0.4]], [0, 0.8, 0]), 'linen_cloth', 0xaca288, { ao: 0 }); q(bx(-0.28, 0.28, 0.42, 1.014, 0.42, 0.44, 'U'), 'drape_cloth', RED, { ao: 0 }); q(face([[-0.28, 1.016, -0.43], [-0.28, 1.016, 0.44], [0.28, 1.016, 0.44], [0.28, 1.016, -0.43]]), 'drape_cloth', RED, { ao: 0 }); q(cyl(0.12, 0.12, 0.02, 8).rotateX(HALF), 'gold_metal', GOLD, { at: [0, 0.72, 0.445], ao: 0 });
    q(cyl(0.05, 0.12, 0.1, 8), 'gold_metal', GOLD, { at: [0, 1.07, -0.24], ao: 0 }); q(pole([0, 1.1, -0.24], [0, 1.5, -0.24], 0.022, 0.018, 6), 'gold_metal', GOLD, { ao: 0 }); q(cyl(0.16, 0.16, 0.03, 12).rotateX(HALF), 'gold_metal', tint(GOLD, 1.2), { at: [0, 1.66, -0.24], ao: 0 }); for (let i = 0; i < 8; i++) { const a = (i * PI) / 4; q(bar([Math.cos(a) * 0.15, 1.66 + Math.sin(a) * 0.15, -0.24], [Math.cos(a) * 0.27, 1.66 + Math.sin(a) * 0.27, -0.24], 0.022), 'gold_metal', GOLD, { ao: 0 }); }
    for (const s of [-1, 1]) { q(lathe([[0.09, 0], [0.09, 0.03], [0.03, 0.06], [0.035, 0.2], [0.06, 0.24]], 7), 'gold_metal', GOLD, { at: [s * 0.68, 1.012, -0.16], ao: 0 }); candle(q, s * 0.68, 1.25, -0.16, 0.32, 0.034); } q(lathe([[0.06, 0], [0.015, 0.05], [0.015, 0.1], [0.055, 0.14], [0.06, 0.22]], 8), 'gold_metal', GOLD, { at: [0.36, 1.016, 0.1], ao: 0 });
    for (const s of [-1, 1]) q(tri(bx(-0.12, 0.12, 0, 0.03, -0.14, 0.14)).rotateZ(-s * 0.12).translate(-0.34 + s * 0.12, 1.03, 0.12), 'paper_book', 0xa89c7c, { ao: 0 }); m.sock('use', [0, 0, 1.0], 180);
  } },
  int_lectern: { spec: { fit: [0.62, 0.62], h: [1.2, 1.45], tris: 200, socks: ['use'] }, build(m) { // lutrin : l'officiant se tient en +Z et lit vers -Z
    const q = Q(m); q(bx(-0.26, 0.26, 0, 0.08, -0.26, 0.26, 'D'), 'wood_dark', DK); q(cyl(0.05, 0.09, 0.98, 6), 'wood_dark', tint(DK, 1.3), { at: [0, 0.57, 0] }); q(tri(bx(-0.3, 0.3, 0, 0.04, -0.22, 0.22)).rotateX(0.5).translate(0, 1.12, 0), 'wood', tint(WD, 1.1), { ao: 0 }); q(tri(bx(-0.3, 0.3, 0, 0.05, 0.2, 0.24)).rotateX(0.5).translate(0, 1.14, 0), 'wood_dark', DK, { ao: 0 });
    for (const s of [-1, 1]) q(tri(bx(-0.12, 0.12, 0, 0.035, -0.15, 0.15)).rotateZ(-s * 0.1).translate(s * 0.12, 0.05, 0).rotateX(0.5).translate(0, 1.12, 0), 'paper_book', 0xb0a484, { ao: 0 }); m.sock('use', [0, 0, 0.62], 180);
  } },
  int_font: { spec: { fit: [0.96, 0.96], h: [0.95, 1.1], tris: 360, socks: ['use'] }, build(m) { // fonts : vasque de pierre à huit pans, eau
    const q = Q(m); q(lathe([[0.42, 0], [0.42, 0.1], [0.3, 0.16], [0.18, 0.24], [0.17, 0.62], [0.3, 0.72], [0.46, 0.84], [0.47, 1.0], [0.38, 1.0], [0.34, 0.88]], 8), 'stone_altar', ST); q(cyl(0.37, 0.37, 0.01, 8), 'water_font', 0x3a5560, { at: [0, 0.94, 0], ao: 0, jit: 0 }); m.sock('use', [0, 0, 0.9], 180);
  } },
  int_pillar: { spec: { fit: [1.04, 1.04], h: [3.9, 4.1], tris: 260 }, build(m) { // colonne romane : socle, base moulurée, fût à huit pans, astragale, chapiteau et tailloir
    const q = Q(m);
    q(bx(-0.48, 0.48, 0, 0.14, -0.48, 0.48, 'D'), 'stone_column', tint(ST, 0.82), { jit: 0.06 });
    q(bx(-0.39, 0.39, 0.14, 0.28, -0.39, 0.39, 'D'), 'stone_column', tint(ST, 0.9), { jit: 0.06 });
    q(lathe([[0.38, 0.28], [0.34, 0.36], [0.315, 0.44], [0.285, 3.48], [0.34, 3.52], [0.34, 3.60]], 8), 'stone_column', ST, { ao: 0.18, jit: 0 });
    q(bx(-0.34, 0.34, 3.58, 3.72, -0.34, 0.34, 'UD'), 'stone_column', tint(ST, 1.04), { ao: 0, jit: 0 });
    q(bx(-0.41, 0.41, 3.72, 3.86, -0.41, 0.41, 'U'), 'stone_column', tint(ST, 1.08), { ao: 0, jit: 0 });
    q(bx(-0.48, 0.48, 3.84, 4.0, -0.48, 0.48, 'D'), 'stone_column', tint(ST, 1.12), { ao: 0, jit: 0.05 });
  } },
  int_post: { spec: { fit: [0.5, 0.5], h: [2.9, 3.1], tris: 160 }, build(m) { // poteau de bois à socle de pierre, chapeau et quatre liens, 3 m
    const q = Q(m);
    q(bx(-0.22, 0.22, 0, 0.22, -0.22, 0.22, 'D'), 'stone_column', tint(ST, 0.8), { jit: 0.07 });
    q(bx(-0.12, 0.12, 0.24, 3.0, -0.12, 0.12, 'D'), 'wood_dark', tint(DK, 1.28), { jit: 0.08 });
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) q(bar([x * 0.09, 2.2, z * 0.09], [x * 0.6, 2.92, z * 0.6], 0.105), 'wood_dark', DK);
  } },
  // Lustre : roue de bois ferrée, huit cierges, trois chaînes ; accroché à Y = 0 (le plafond), la roue 1,15 m plus bas.
  int_chandelier: { spec: { h: [1.1, 1.4], minY: -1.24, tris: 760 }, build(m) {
    const q = Q(m); glow(m); for (let i = 0; i < 12; i++) { const a = (i / 12) * 2 * PI, b = ((i + 1) / 12) * 2 * PI, r = 0.62; q(bar([Math.cos(a) * r, -1.15, Math.sin(a) * r], [Math.cos(b) * r, -1.15, Math.sin(b) * r], 0.09, 0.07), 'wood_dark', tint(DK, 1.2), { ao: 0 }); } for (const a of [0, HALF]) q(bar([Math.cos(a) * 0.6, -1.15, Math.sin(a) * 0.6], [-Math.cos(a) * 0.6, -1.15, -Math.sin(a) * 0.6], 0.05), 'wood_dark', DK, { ao: 0 }); q(ball(0.07, 6, 5), 'metal_parts', IRON, { at: [0, -1.16, 0], ao: 0 });
    for (let i = 0; i < 4; i++) { const a = i * HALF; q(bar([Math.cos(a) * 0.6, -1.1, Math.sin(a) * 0.6], [0, -0.35, 0], 0.016), 'metal_parts', IRON, { ao: 0 }); } q(bar([0, -0.35, 0], [0, 0, 0], 0.03), 'metal_parts', IRON, { ao: 0 }); for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * PI + 0.2, x = Math.cos(a) * 0.62, z = Math.sin(a) * 0.62; q(cyl(0.05, 0.035, 0.03, 6), 'metal_parts', 0x6a5530, { at: [x, -1.09, z], ao: 0 }); candle(q, x, -1.075, z, 0.13); }
  } },
  int_screen: { spec: { fit: [1.98, 0.36], h: [1.7, 1.9], tris: 200 }, build(m) { // cloison d'alcôve : pieds stables, boiserie à panneaux, rideau plissé
    const q = Q(m);
    for (const x of [-0.95, 0.95]) { q(bx(x - 0.048, x + 0.048, 0, 1.84, -0.052, 0.052, 'D'), 'wood_dark', DK); q(bx(x - 0.042, x + 0.042, 0, 0.08, -0.17, 0.17, 'D'), 'wood_dark', tint(DK, 0.85)); }
    q(bx(-0.032, 0.032, 0.08, 0.92, -0.032, 0.032, 'UD'), 'wood_dark', tint(DK, 1.15));
    for (const y of [0.06, 0.9, 1.74]) q(bx(-0.92, 0.92, y, y + 0.08, -0.038, 0.038, 'LR'), 'wood_dark', tint(DK, 1.22));
    for (const [a, b] of [[-0.91, -0.032], [0.032, 0.91]]) q(bx(a, b, 0.14, 0.9, -0.018, 0.018, 'UDLR'), 'wood', tint(WD, a < 0 ? 1.04 : 0.94), { jit: 0.12 });
    for (let i = 0; i < 8; i++) { const x = -0.92 + i * 0.23, z = i & 1 ? 0.026 : -0.026; q(bx(x, x + 0.23, 0.98, 1.74, z - 0.014, z + 0.014, 'UD'), 'drape_cloth', tint(0x4a3a4a, i & 1 ? 1.18 : 0.78), { ao: 0, jit: 0.06 }); }
  } },
  int_weapon_rack: { spec: { fit: [1.72, 0.6], h: [1.9, 2.3], tris: 520, socks: ['use'] }, build(m) { // râtelier : lances, hallebardes, épées, deux écus
    const q = Q(m); for (const s of [-1, 1]) q(bx(s * 0.8 - 0.05, s * 0.8 + 0.05, 0, 1.5, -0.2, -0.1, 'D'), 'wood_dark', DK); for (const y of [0.5, 1.35]) q(bx(-0.84, 0.84, y, y + 0.09, -0.16, 0.0), 'wood', WD); q(bx(-0.84, 0.84, 0, 0.12, -0.24, 0.26, 'D'), 'wood_dark', DK);
    for (const [x, h] of [[-0.66, 2.05], [-0.48, 1.95], [-0.3, 2.1], [0.66, 2.0]]) { q(pole([x, 0.1, 0.12], [x, h - 0.25, -0.02], 0.018, 0.016, 5), 'wood', tint(WD, 1.2)); q(cone(0.045, 0.28, 4), 'steel_metal', 0x8a8d92, { at: [x, h - 0.12, -0.03], ao: 0 }); } for (const x of [0.0, 0.16]) { q(bx(x - 0.025, x + 0.025, 0.3, 1.1, 0.0, 0.015), 'steel_metal', 0x8a8d92); q(bx(x - 0.1, x + 0.1, 1.1, 1.14, -0.01, 0.03), 'brass_metal', 0x8a6a2c); q(bx(x - 0.018, x + 0.018, 1.14, 1.3, -0.005, 0.025), 'leather_pad', 0x3a2418); }
    for (const [x, y, c] of [[0.42, 0.85, RED], [0.42, 1.62, 0x2f3f58]]) { q(cyl(0.24, 0.24, 0.05, 10).rotateX(HALF), 'wood', c, { at: [x, y, 0.04], ao: 0 }); q(ball(0.06, 6, 4), 'steel_metal', 0x8a8d92, { at: [x, y, 0.07], ao: 0 }); } m.sock('use', [0, 0, 0.75], 180);
  } },
  int_tapestry: { spec: { h: [2.3, 2.6], tris: 120 }, build(m) { // tapisserie au mur : champ rouge, bordure d'or, tour d'argent et soleil (dos au mur, en -Z)
    const q = Q(m), f = (P, c, z) => q(face(P.map(([x, y]) => [x, y, z]), [0, 1.2, -1]), 'drape_cloth', c, { ao: 0, jit: 0.05 }); f([[-0.62, 0], [0.62, 0], [0.62, 2.3], [-0.62, 2.3]], tint(GOLD, 0.8), 0.03); f([[-0.55, 0.08], [0.55, 0.08], [0.55, 2.24], [-0.55, 2.24]], RED, 0.036); f([[-0.22, 0.7], [0.22, 0.7], [0.16, 1.4], [-0.16, 1.4]], 0x9a9688, 0.042); f([[-0.24, 1.4], [0.24, 1.4], [0.24, 1.54], [-0.24, 1.54]], 0x9a9688, 0.042); f([[-0.05, 0.7], [0.05, 0.7], [0.05, 0.92], [-0.05, 0.92]], RED, 0.047);
    f([0, 1, 2, 3, 4, 5, 6, 7].map((i) => [Math.cos(i * PI / 4) * 0.13, 1.84 + Math.sin(i * PI / 4) * 0.13]), GOLD, 0.042); f([[-0.4, 0.3], [0.4, 0.3], [0.4, 0.36], [-0.4, 0.36]], GOLD, 0.042); q(bar([-0.72, 2.34, 0.03], [0.72, 2.34, 0.03], 0.05), 'wood_dark', DK, { ao: 0 }); for (const s of [-1, 1]) q(ball(0.05, 5, 4), 'brass_metal', GOLD, { at: [s * 0.74, 2.34, 0.03], ao: 0 });
  } },
  // Baies vues du dedans : jour qui entre (matière glass_glow : gfx_hall règle son éclat sur l'heure). Dos au mur, en -Z.
  int_window_glass: { spec: { minY: -0.1, h: [2.5, 2.9], tris: 260 }, build(m) {
    const q = Q(m), w = 1.1, h = 2.6, cx = [0x3a5aa0, 0xa03a4a, 0x4a8a5a, 0xb08a3a, 0x6a4a90]; q(face(arc(w + 0.26, h + 0.13).map(([x, y]) => [x, y, 0.02]), [0, 1, -1]), 'stone_altar', LN, { ao: 0 }); m.mat('glass_glow', { emissive: [0.5, 0.45, 0.4], rough: 0.5 });
    const P = arc(w - 0.06, h - 0.12, 8), top = Math.max(...P.map((p) => p[1])); let k = 0; for (let j = 0; j < 6; j++) for (let i = 0; i < 3; i++) { const y0 = 0.1 + j * 0.4, y1 = y0 + 0.36, x0 = -w / 2 + 0.06 + i * 0.34, x1 = x0 + 0.3, mid = Math.abs((x0 + x1) / 2); if (y1 > top - 0.05 - mid * 1.5) continue; q(face([[x0, y0, 0.032], [x1, y0, 0.032], [x1, y1, 0.032], [x0, y1, 0.032]], [0, 1, -1]), 'glass_glow', cx[(k++ * 2 + j) % 5], { ao: 0, jit: 0.15 }); }
    q(face(Array.from({ length: 8 }, (_, i) => [Math.cos(i * PI / 4) * 0.17, 2.12 + Math.sin(i * PI / 4) * 0.17, 0.034]), [0, 2, -1]), 'glass_glow', cx[3], { ao: 0 }); q(bx(-w / 2 - 0.18, w / 2 + 0.18, -0.1, 0, 0, 0.12, 'B'), 'stone_altar', LN, { ao: 0 });
  } },
  int_window: { spec: { minY: -0.08, h: [1.2, 1.5], tris: 120 }, build(m) { // fenêtre à croisée : embrasure profonde, plombs, verre sombre, rideaux ouverts
    const q = Q(m); m.mat('glass_glow', { emissive: [0.5, 0.42, 0.3], rough: 0.5 });
    for (const s of [-1, 1]) q(bx(s * 0.46 - 0.05, s * 0.46 + 0.05, 0, 1.14, 0, 0.09, 'BD'), 'wood_dark', DK, { ao: 0 }); // montants d'embrasure
    q(bx(-0.51, 0.51, 1.06, 1.16, 0, 0.1, 'B'), 'wood_dark', tint(DK, 0.9), { ao: 0 }); // linteau
    q(bx(-0.026, 0.026, 0, 1.06, 0.015, 0.065, 'BUD'), 'wood_dark', tint(DK, 1.1), { ao: 0 }); // meneau vertical
    q(bx(-0.41, 0.41, 0.51, 0.56, 0.015, 0.065, 'BLR'), 'wood_dark', tint(DK, 1.1), { ao: 0 }); // traverse (plombs)
    for (const x of [-0.21, 0.21]) for (const y of [0.255, 0.81]) q(bx(x - 0.185, x + 0.185, y - 0.23, y + 0.23, 0.012, 0.02, 'BLRUD'), 'glass_glow', 0x262e34, { ao: 0 });
    // Verre sombre du Dark Diorama : glass_glow reste lumineux (emissiveFactor contrôlé, et remplacé par GLASS dans les salles).
    // Une vitre gris-vert sombre, non émissive, est posée juste devant les quatre carreaux, derrière les meneaux (z 0,015 à 0,065).
    // Une bande plus claire, en diagonale, fait le reflet. 4 triangles de plus (80 -> 84, plafond 105 % de main).
    q(face([[-0.395, 0.025, 0.022], [0.395, 0.025, 0.022], [0.395, 1.04, 0.022], [-0.395, 1.04, 0.022]], [0, 0, -1]), 'wood', 0x3d564c, { ao: 0, jit: 0.03 });
    q(face([[-0.33, 0.025, 0.0228], [-0.20, 0.025, 0.0228], [0.06, 1.04, 0.0228], [-0.07, 1.04, 0.0228]], [0, 0, -1]), 'wood', 0x8eaa9c, { ao: 0, jit: 0 });
    q(bx(-0.56, 0.56, -0.08, 0, 0, 0.13, 'B'), 'wood', WD, { ao: 0 }); // appui
    q(bar([-0.72, 1.24, 0.08], [0.72, 1.24, 0.08], 0.03), 'metal_parts', IRON, { ao: 0 });
    for (const s of [-1, 1]) q(bx(s * 0.58 - 0.1, s * 0.58 + 0.1, 0.02, 1.22, 0.04, 0.1, 'BUD'), 'drape_cloth', tint(0x5a2a22, s < 0 ? 1.05 : 0.9), { ao: 0, jit: 0.08 });
  } },
  // Lit du roi : quatre colonnes tournées, ciel de drap rouge à lambrequins, tête sculptée ; couchage à 0,55 m, tête vers -Z.
  int_bed_royal: { spec: { fit: [1.62, 2.12], h: [2.2, 2.45], tris: 620, socks: ['lie', 'use'] }, build(m) {
    const q = Q(m); for (const s of [-1, 1]) for (const z of [-0.98, 0.96]) q(lathe([[0.06, 0], [0.06, 0.5], [0.04, 0.56], [0.055, 0.9], [0.035, 1.3], [0.05, 1.7], [0.04, 2.2]], 6), 'wood_dark', tint(DK, 1.3), { at: [s * 0.72, 0, z] }); q(bx(-0.72, 0.72, 0.28, 0.4, -0.96, 0.96), 'wood_dark', DK); q(bx(-0.7, 0.7, 0.4, 0.54, -0.93, 0.93), 'linen_cloth', 0xa39a84); q(bx(-0.72, 0.72, 0.36, 0.565, -0.36, 0.95, 'D'), 'drape_cloth', RED); q(bx(-0.725, 0.725, 0.5, 0.575, -0.46, -0.32, 'D'), 'drape_cloth', GOLD);
    q(bx(-0.7, 0.7, 0.4, 1.35, -1.0, -0.94), 'wood_dark', tint(DK, 1.2)); q(face(arc(0.5, 0.6).map(([x, y]) => [x, 0.72 + y, -0.935]), [0, 1, -2]), 'gold_metal', GOLD, { ao: 0 }); for (const s of [-1, 1]) q(ball(0.17, 8, 5), 'linen_cloth', 0xb8b096, { at: [s * 0.34, 0.6, -0.74], sc: [1.6, 0.4, 0.8], ao: 0 }); q(bx(-0.78, 0.78, 2.2, 2.26, -1.02, 1.02), 'drape_cloth', tint(RED, 0.8), { ao: 0 });
    for (const [x0, x1, z0, z1] of [[-0.78, 0.78, 1.0, 1.02], [-0.78, -0.76, -1.02, 1.02], [0.76, 0.78, -1.02, 1.02]]) { q(bx(x0, x1, 1.98, 2.2, z0, z1), 'drape_cloth', RED, { ao: 0 }); q(bx(x0, x1, 1.94, 1.98, z0, z1), 'drape_cloth', GOLD, { ao: 0 }); } for (const s of [-1, 1]) q(bx(s * 0.75 - 0.03, s * 0.75 + 0.03, 0.5, 1.98, -0.98, -0.7), 'drape_cloth', tint(RED, 0.9), { ao: 0 });
    m.sock('lie', [0, 0.56, 0], 0); m.sock('use', [1.1, 0, 0], 270);
  } }
};
