// scripts/beings/items/craft.mjs — Soins, matières premières, corde, bourse (Y = 0 au sol, 60..250 tris).
// Lisibilité à 5 points d'écran : 2 ou 3 grandes masses, contraste de valeur net, silhouette typique un peu exagérée.
import { item, wood, hide, ASH, OAK, DARKWOOD } from '../gear/coat.mjs';

export default [
  // Bandage : rouleau de lin blanc et longue bande déroulée
  item('bandage', 'bag', 128, 190, (K) => {
    K.lathe([[0, -0.06], [0.055, -0.06], [0.058, 0], [0.055, 0.06], [0, 0.06]], { o: [-0.04, 0.058, 0], axis: [0, 0, 1], seg: 10, uv: 'roll', crease: 55, tag: 'linen', mat: 'cloth' });
    K.box([0.1, 0.007, 0.01], [0.2, 0.014, 0.07], { tag: 'linen', mat: 'cloth' });
  }, { skin: { linen: (c, P) => P.hex(0xf2ecdc) } }),

  // Herbes : gerbe verte claire, lien sombre, tiges plus sombres
  item('herbs', 'bag', 128, 230, (K) => {
    K.lathe([[0, -0.19], [0.03, -0.17], [0.03, -0.02]], { o: [0, 0.05, 0], axis: [1, 0, 0], seg: 6, squash: [1, 0.7], uv: 'roll', crease: 65, tag: 'stem', mat: 'cloth' });
    for (const [az, w, tag] of [[0, 0.1, 'herb'], [0.75, 0.08, 'herb2'], [-0.75, 0.08, 'herb2']]) K.lathe([[0, -0.03], [w * 0.5, 0.02], [w, 0.1], [w * 0.7, 0.19], [0, 0.25]], { o: [0, 0.06, 0], axis: [Math.cos(az), 0.12, Math.sin(az)], seg: 6, squash: [0.5, 1], uv: 'auto', crease: 65, tag, mat: 'cloth' });
    K.lathe([[0.024, -0.025], [0.046, -0.018], [0.046, 0.018], [0.024, 0.025]], { o: [-0.035, 0.05, 0], axis: [1, 0, 0], seg: 6, squash: [1, 0.8], uv: 'roll', tag: 'tie', mat: 'cord' });
  }, { skin: { herb: (c, P) => P.hex(0x86d64c), herb2: (c, P) => P.hex(0x2f7a2a), stem: (c, P) => P.hex(0xe6dc9c), tie: (c, P) => P.hex(0x8a2c20) } }), // bouquet : éventail à deux verts, queues claires, lien rouge

  // Corde lovée : anneau clair épais, trou central visible
  item('rope', 'bag', 128, 250, (K) => {
    const T2 = Math.PI * 2;
    for (const [y, r] of [[0.028, 0.14], [0.074, 0.128]]) {
      const L = []; for (let i = 0; i < 12; i++) { const a = i / 12 * T2; L.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
      K.tube(L, [0.028, 0.028], { perPoint: false, seg: 5, loop: true, side: [0, 1, 0], tag: 'cord', mat: 'cord' });
    }
  }, { skin: { cord: (c, P) => P.hex(0xd8c48a) } }),

  // Bourse : panse brune claire, col sombre, tête claire
  item('purse', 'bag', 128, 210, (K) => {
    K.lathe([[0, 0], [0.066, 0.008], [0.08, 0.05], [0.062, 0.105], [0.028, 0.132], [0.05, 0.172], [0.032, 0.18], [0, 0.168]], { seg: 10, squash: [1.1, 0.9], uv: 'roll', crease: 60, tag: 'leather', mat: 'leather' });
    K.lathe([[0.026, 0.122], [0.04, 0.126], [0.04, 0.142], [0.026, 0.146]], { seg: 8, uv: 'roll', tag: 'tie', mat: 'cord' });
  }, { skin: { leather: (c, P) => c.y > 0.145 ? P.hex(0xc49a62) : P.hex(0x7a4a28), tie: (c, P) => P.hex(0x2a1c10) } }),

  // Minerai : bloc sombre anguleux, éclats métalliques clairs
  item('ore', 'bag', 128, 200, (K) => {
    K.lathe([[0, 0], [0.1, 0.015], [0.13, 0.06], [0.1, 0.125], [0.045, 0.155], [0, 0.165]], { seg: 6, squash: [1.3, 0.9], uv: 'auto', crease: 20, tag: 'rock', mat: 'cloth' });
    for (const [x, y, z, s, r] of [[0.03, 0.13, 0.03, 0.085, 0.5], [-0.09, 0.085, 0.06, 0.07, 1.3], [0.1, 0.07, -0.05, 0.065, 2.2], [-0.02, 0.1, -0.08, 0.06, 0.2]]) K.box([x, y, z], [s, s * 0.8, s], { tag: 'crystal', mat: 'steel', rot: [r, r * 1.7, 0] });
  }, { skin: { crystal: (c, P) => P.hex(0xf4f0e6), rock: (c, P) => P.hex(0x3c3834) }, tint: (tag) => tag === 'crystal' }), // gangue sombre, quatre pépites claires teintées par le métal

  // Lingot : trapèze clair, flancs plus sombres
  item('ingot', 'bag', 128, 120, (K) => {
    const R = (y, sx, sz) => [[-sx, y, -sz], [sx, y, -sz], [sx, y, sz], [-sx, y, sz]];
    for (const [dy, dz] of [[0, -0.058], [0, 0.058], [0.06, 0]]) K.loft([R(dy, 0.135, 0.05), R(dy + 0.012, 0.135, 0.05), R(dy + 0.054, 0.102, 0.034), R(dy + 0.062, 0.094, 0.03)].map((q) => q.map(([x, y, z]) => [x, y, z + dz])), { tag: 'head', mat: 'steel', axis: [0, 1, 0], side: [1, 0, 0], crease: 25 });
  }, { skin: { head: (c, P) => c.ny > 0.6 ? P.hex(0xe6e2d6) : P.hex(0x6e7278) } }),

  // Planches : trois planches claires, deux liens sombres
  item('plank', 'bag', 128, 180, (K) => {
    for (const [y, z] of [[0.02, -0.07], [0.02, 0.07], [0.06, 0]]) K.box([0, y, z], [0.62, 0.038, 0.125], { tag: 'plank', mat: 'wood' });
    for (const x of [-0.17, 0.17]) K.box([x, 0.042, 0], [0.028, 0.09, 0.27], { tag: 'tie', mat: 'cord' });
  }, { skin: { plank: (c, P) => P.hex(0xc8a46a), tie: (c, P) => P.hex(0x3a2814) } }),

  // Bûche : écorce sombre, bout coupé clair
  item('log', 'bag', 128, 160, (K) => {
    K.lathe([[0, -0.26], [0.075, -0.26], [0.08, 0], [0.075, 0.26], [0, 0.26]], { o: [0, 0.078, -0.04], axis: [1, 0, 0], seg: 8, uv: 'roll', crease: 45, tag: 'bark', mat: 'wood' });
    K.lathe([[0, -0.22], [0.06, -0.22], [0.064, 0], [0.06, 0.22], [0, 0.22]], { o: [0.02, 0.062, 0.07], axis: [1, 0, 0], seg: 7, uv: 'roll', crease: 45, tag: 'bark', mat: 'wood' });
  }, { skin: { bark: (c, P) => Math.abs(c.nx) > 0.65 ? P.hex(0xe0c898) : P.hex(0x3e2a1a) } }),

  // Rouleau d'étoffe : rouleau rouge sombre, deux bandes claires, bout clair
  item('cloth_roll', 'bag', 128, 240, (K) => {
    K.lathe([[0, -0.2], [0.072, -0.2], [0.076, 0], [0.072, 0.2], [0, 0.2]], { o: [0, 0.074, 0], axis: [1, 0, 0], seg: 10, uv: 'roll', crease: 50, tag: 'cloth', mat: 'cloth' });
    for (const x of [-0.1, 0.1]) K.lathe([[0.072, x - 0.012], [0.084, x - 0.01], [0.084, x + 0.01], [0.072, x + 0.012]], { o: [0, 0.074, 0], axis: [1, 0, 0], seg: 10, uv: 'roll', tag: 'tie', mat: 'cord' });
  }, { skin: { cloth: (c, P) => Math.abs(c.nx) > 0.7 ? P.hex(0xe0c8a0) : P.hex(0x7a2824), tie: (c, P) => P.hex(0xe8dcc0) } }),

  // Laine : balle écrue claire, deux liens sombres
  item('wool', 'bag', 128, 230, (K) => {
    for (const [x, y, z, r] of [[-0.07, 0, -0.03, 0.14], [0.1, 0, 0.04, 0.115], [0, 0.07, 0.02, 0.12], [-0.02, 0, 0.12, 0.09]]) K.lathe([[0, 0], [r * 0.85, r * 0.1], [r, r * 0.55], [r * 0.8, r * 1.05], [0, r * 1.25]], { o: [x, y, z], seg: 7, uv: 'auto', crease: 70, tag: 'fleece', mat: 'cloth' });
    K.box([0.02, 0.118, 0.03], [0.05, 0.236, 0.4], { tag: 'tie', mat: 'cord' });
  }, { skin: { fleece: (c, P) => P.mix(P.hex(0xb8ac94), P.hex(0xfffaf0), P.sstep(0.02, 0.1, c.y)), tie: (c, P) => P.hex(0x2c4a8a) } }), // flocons en nuage, dessous ombré, un lien bleu

  // Peau : rouleau brun, deux liens clairs
  item('hide', 'bag', 128, 220, (K) => {
    K.lathe([[0, -0.22], [0.066, -0.22], [0.072, 0], [0.066, 0.22], [0, 0.22]], { o: [0, 0.068, 0], axis: [1, 0, 0], seg: 9, squash: [1, 0.82], uv: 'roll', crease: 55, tag: 'hide', mat: 'leather' });
    for (const x of [-0.11, 0.11]) K.lathe([[0.064, x - 0.012], [0.078, x - 0.01], [0.078, x + 0.01], [0.064, x + 0.012]], { o: [0, 0.068, 0], axis: [1, 0, 0], seg: 9, squash: [1, 0.82], uv: 'roll', tag: 'tie', mat: 'cord' });
  }, { skin: { hide: (c, P) => P.hex(0x6a4024), tie: (c, P) => P.hex(0xd8c49a) } })
];
