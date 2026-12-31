// scripts/beings/items/misc.mjs — Écrits, clés, crochets, chandelle, casque, habits et armures pliés (Y = 0 au sol, 60..250 tris).
// Lisibilité à 5 points d'écran : 2 ou 3 grandes masses, contraste de valeur net, silhouette typique un peu exagérée.
import { item, wood, hide, OAK, DARKWOOD } from '../gear/coat.mjs';

export default [
  // Livre : couverture sombre, tranche de pages claire
  item('book', 'bag', 128, 140, (K) => {
    K.box([0, 0.008, 0], [0.23, 0.016, 0.3], { tag: 'cover', mat: 'leather' });
    K.box([0, 0.058, 0], [0.23, 0.016, 0.3], { tag: 'cover', mat: 'leather' });
    K.box([-0.106, 0.033, 0], [0.018, 0.066, 0.302], { tag: 'cover', mat: 'leather' });
    K.box([0.01, 0.033, 0], [0.2, 0.04, 0.276], { tag: 'pages', mat: 'cloth' });
    K.box([0.116, 0.033, 0], [0.014, 0.046, 0.05], { tag: 'clasp', mat: 'brass' });
  }, { skin: { cover: (c, P) => P.hex(0x3e2216), pages: (c, P) => P.hex(0xf0e6c8), clasp: (c, P) => P.hex(0xd8b050) } }),

  // Lettre : feuille claire, gros cachet rouge
  item('letter', 'bag', 128, 120, (K) => {
    K.box([0, 0.008, 0], [0.24, 0.016, 0.17], { tag: 'paper', mat: 'cloth' });
    K.box([0, 0.017, -0.022], [0.23, 0.005, 0.1], { tag: 'paper', mat: 'cloth' });
    K.lathe([[0, 0.019], [0.038, 0.02], [0.036, 0.032], [0, 0.034]], { o: [0.01, 0, 0.02], seg: 10, uv: 'roll', tag: 'seal', mat: 'cloth' });
  }, { skin: { paper: (c, P) => P.hex(0xf2ead4), seal: (c, P) => P.hex(0xb01818) } }),

  // Carte : feuille claire, deux rouleaux sombres aux bouts
  item('map', 'bag', 128, 180, (K) => {
    K.box([0, 0.006, 0], [0.26, 0.012, 0.25], { tag: 'map', mat: 'cloth' });
    for (const x of [-0.15, 0.15]) K.lathe([[0, -0.135], [0.03, -0.135], [0.032, 0], [0.03, 0.135], [0, 0.135]], { o: [x, 0.03, 0], axis: [0, 0, 1], seg: 8, uv: 'roll', tag: 'roll', mat: 'cloth' });
  }, { skin: { map: (c, P) => P.hex(0xead8a8), roll: (c, P) => P.hex(0x6a4a28) } }),

  // Clé : grand anneau, tige, panneton marqué
  item('key', 'bag', 128, 180, (K) => {
    const L = []; for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; L.push([-0.09 + Math.cos(a) * 0.042, 0.016, Math.sin(a) * 0.038]); }
    K.tube(L, [0.011, 0.011], { perPoint: false, seg: 5, loop: true, side: [0, 1, 0], tag: 'key', mat: 'brass' });
    K.tube([[-0.05, 0.016, 0], [0.1, 0.016, 0]], [0.011, 0.01], { seg: 6, tag: 'key', mat: 'brass' });
    K.box([0.07, 0.016, 0.032], [0.042, 0.014, 0.046], { tag: 'key', mat: 'brass' });
    K.box([0.1, 0.016, 0.026], [0.018, 0.014, 0.034], { tag: 'key', mat: 'brass' });
  }, { skin: { key: (c, P) => P.hex(0xe0b84a) } }),

  // Crochets : trousse sombre, trois crochets clairs
  item('lockpicks', 'bag', 128, 200, (K) => {
    K.box([0, 0.008, 0], [0.24, 0.016, 0.15], { tag: 'pouch', mat: 'leather' });
    for (const [z, l] of [[-0.045, 0.2], [0, 0.22], [0.045, 0.19]]) {
      K.tube([[-0.1, 0.026, z], [l - 0.1, 0.026, z], [l - 0.07, 0.026, z + 0.028]], [0.012, 0.011, 0.008], { seg: 4, tag: 'pick', mat: 'steel' });
    }
  }, { skin: { pouch: (c, P) => P.hex(0x1e140c), pick: (c, P) => P.hex(0xf4f0e4) }, tint: () => false }),

  // Chandelle : bougie blanche haute, bougeoir doré large
  item('candle', 'bag', 128, 200, (K) => {
    K.lathe([[0, 0], [0.078, 0], [0.082, 0.018], [0.064, 0.024], [0.028, 0.018], [0.028, 0.044], [0.022, 0.044], [0, 0.022]], { seg: 9, uv: 'roll', crease: 45, tag: 'holder', mat: 'brass' });
    K.lathe([[0, 0.036], [0.022, 0.036], [0.02, 0.2], [0.014, 0.21], [0, 0.206]], { seg: 8, uv: 'roll', crease: 60, tag: 'wax', mat: 'bone' });
    K.tube([[0, 0.204, 0], [0.003, 0.23, 0]], [0.003, 0.002], { seg: 4, tag: 'wick', mat: 'iron' });
  }, { skin: { wax: (c, P) => P.hex(0xf6f0dc), holder: (c, P) => P.hex(0xd0a040), wick: (c, P) => P.hex(0x1a1a1a) } }),

  // Casque : calotte bombée claire, bord large plus sombre
  item('helm_flat', 'bag', 128, 230, (K) => {
    K.lathe([[0, 0.006], [0.19, 0.006], [0.195, 0.024], [0.13, 0.04], [0.124, 0.125], [0.098, 0.19], [0.046, 0.228], [0, 0.236]], { seg: 11, squash: [1.06, 0.94], uv: 'roll', crease: 50, tag: 'head', mat: 'steel' });
    K.box([0, 0.08, 0.13], [0.024, 0.12, 0.016], { tag: 'head', mat: 'steel' });
  }, { skin: { head: (c, P) => c.y < 0.036 ? P.hex(0x4a4e54) : P.hex(0xd0d4d8) } }),

  // Habit plié : drap clair, ceinture sombre, boucle claire
  item('garb_folded', 'bag', 128, 190, (K) => {
    const R = (y, sx, sz) => [[-sx, y, -sz], [sx, y, -sz], [sx, y, sz], [-sx, y, sz]];
    K.loft([R(0, 0.19, 0.155), R(0.034, 0.2, 0.162), R(0.07, 0.195, 0.156), R(0.1, 0.176, 0.142)], { tag: 'cloth', mat: 'cloth', axis: [0, 1, 0], side: [1, 0, 0], crease: 55 });
    K.box([0.02, 0.058, 0], [0.1, 0.12, 0.34], { tag: 'belt', mat: 'leather' });
    K.box([0.02, 0.114, 0.02], [0.11, 0.03, 0.08], { tag: 'buckle', mat: 'brass' });
    K.box([-0.135, 0.092, 0], [0.11, 0.045, 0.2], { tag: 'collar', mat: 'cloth' });
    K.box([-0.16, 0.04, 0.12], [0.1, 0.05, 0.12], { tag: 'sleeve', mat: 'cloth' });
    K.box([0.16, 0.04, 0.12], [0.1, 0.05, 0.12], { tag: 'sleeve', mat: 'cloth' });
  }, { skin: { cloth: (c, P) => P.hex(0xdcd6c8), sleeve: (c, P) => P.hex(0xb4ae9e), collar: (c, P) => P.hex(0xffffff), belt: (c, P) => P.hex(0x24140a), buckle: (c, P) => P.hex(0xf4d470) }, tint: (tag) => tag === 'cloth' || tag === 'sleeve' }), // drap teint par le jeu, col blanc, ceinture noire

  // Armure pliée : plastron clair, deux sangles sombres
  item('armor_folded', 'bag', 128, 240, (K) => {
    const R = (y, sx, sz) => [[-sx, y, -sz], [sx, y, -sz], [sx, y, sz], [-sx, y, sz]];
    K.box([0, 0.014, 0], [0.6, 0.028, 0.64], { tag: 'lining', mat: 'cloth' });
    K.loft([R(0.02, 0.22, 0.24), R(0.05, 0.23, 0.25), R(0.1, 0.2, 0.22), R(0.13, 0.15, 0.17)], { tag: 'head', mat: 'steel', axis: [0, 1, 0], side: [1, 0, 0], crease: 35 });
    for (const x of [-0.1, 0.1]) K.box([x, 0.085, 0], [0.085, 0.14, 0.5], { tag: 'strap', mat: 'leather' });
    for (const x of [-0.16, 0.16]) K.lathe([[0, 0.12], [0.07, 0.13], [0.09, 0.2], [0.05, 0.26], [0, 0.27]], { o: [x, 0, 0.02], seg: 6, squash: [1.1, 0.8], uv: 'auto', tag: 'head', mat: 'steel' });
  }, { skin: { head: (c, P) => P.hex(0xe4e8ec), strap: (c, P) => P.hex(0x4a2810), lining: (c, P) => P.hex(0x9a2a22) } }), // plastron clair sur sa doublure rouge, sangles de cuir

  // Coffret : bois moyen, ferrures sombres, serrure claire
  item('chest_small', 'bag', 128, 210, (K) => {
    K.box([0, 0.075, 0], [0.36, 0.15, 0.23], { tag: 'wood', mat: 'wood' });
    K.lathe([[0, -0.18], [0.115, -0.18], [0.115, 0.18], [0, 0.18]], { o: [0, 0.15, 0], axis: [1, 0, 0], seg: 8, squash: [1, 0.55], uv: 'roll', crease: 45, tag: 'wood', mat: 'wood' });
    for (const x of [-0.115, 0.115]) K.box([x, 0.105, 0], [0.03, 0.22, 0.238], { tag: 'band', mat: 'iron' });
    K.box([0, 0.135, 0.12], [0.055, 0.062, 0.016], { tag: 'lock', mat: 'brass' });
  }, { skin: { wood: (c, P) => P.hex(0x9a7040), band: (c, P) => P.hex(0x2a2c30), lock: (c, P) => P.hex(0xe0c060) } })
];
