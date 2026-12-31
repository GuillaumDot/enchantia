// scripts/beings/items/food.mjs — Vivres et boissons posés au sol ou sur étal (Y = 0 au sol, vraie taille en m, 60..250 tris).
// Lisibilité à 5 points d'écran : 2 ou 3 grandes masses, contraste de valeur net, silhouette typique un peu exagérée.
import { item, wood, hide, OAK, DARKWOOD } from '../gear/coat.mjs';

export default [
  // Pain : miche ovale dorée, dessus clair, dessous sombre, trois grignes
  item('bread', 'bag', 128, 220, (K) => {
    K.lathe([[0, 0], [0.095, 0.008], [0.115, 0.042], [0.105, 0.088], [0.068, 0.118], [0, 0.126]], { seg: 10, squash: [1.45, 0.85], uv: 'auto', crease: 70, tag: 'crust', mat: 'cloth' });
  }, { skin: { crust: (c, P) => {
    const top = P.sstep(0.045, 0.085, c.y);
    const cr = P.mix(P.hex(0x6a3a14), P.hex(0xd89a48), top);
    const slash = Math.abs(Math.sin((c.x * 26 + c.z * 12) * Math.PI)) < 0.16 && c.ny > 0.65 && Math.abs(c.x) < 0.12 ? 1 : 0;
    return P.mix(cr, P.hex(0xf0d8a0), slash * 0.7);
  } } }),

  // Fromage : quartier en coin, croûte ambrée sombre, face coupée jaune clair
  item('cheese', 'bag', 128, 200, (K) => {
    const R = (x, s) => [[x, 0, -0.15 * s], [x, 0.12, -0.13 * s], [x, 0.12, 0.13 * s], [x, 0, 0.15 * s]];
    const st = []; for (let i = 0; i <= 8; i++) { const t = i / 8; st.push(R(-0.16 + 0.32 * t, 0.22 + 0.78 * t)); }
    K.loft(st, { tag: 'rind', mat: 'cloth', axis: [1, 0, 0], side: [0, 0, 1], crease: 30 });
  }, { skin: { rind: (c, P) => {
    const cut = c.nx > 0.75 ? 1 : 0;
    const top = c.ny > 0.6 ? 1 : 0;
    const base = cut ? P.hex(0xf2dc78) : top ? P.hex(0xc8922c) : P.hex(0x7a5214);
    return P.lum(base, 0.92 + 0.12 * P.fbm(c.x * 40, c.y * 40, c.z * 40, 2));
  } } }),

  // Viande : morceau rouge sombre, gros os clair qui dépasse
  item('meat', 'bag', 128, 220, (K) => {
    K.lathe([[0, 0], [0.068, 0.012], [0.086, 0.052], [0.072, 0.095], [0, 0.11]], { o: [0.03, 0, 0], seg: 9, squash: [1.55, 0.92], uv: 'auto', crease: 70, tag: 'flesh', mat: 'cloth' });
    K.tube([[-0.04, 0.052, 0], [-0.2, 0.052, 0]], [0.02, 0.017], { seg: 6, tag: 'bone', mat: 'bone' });
    K.lathe([[0, -0.03], [0.03, -0.012], [0.032, 0.014], [0, 0.03]], { o: [-0.21, 0.052, 0], axis: [1, 0, 0], seg: 6, tag: 'bone', mat: 'bone' });
  }, { skin: { flesh: (c, P) => P.lum(P.hex(0x7a221c), 0.78 + 0.3 * P.fbm(c.x * 60, c.y * 60, c.z * 60, 2)), bone: (c, P) => P.hex(0xf0e6cc) } }),

  // Poisson : corps fuselé clair, dos sombre, grande queue
  item('fish', 'bag', 128, 210, (K) => {
    K.lathe([[0, -0.15], [0.02, -0.1], [0.055, -0.02], [0.06, 0.06], [0.046, 0.14], [0, 0.2]], { o: [0, 0.04, 0], axis: [1, 0, 0], side: [0, 0, 1], seg: 8, squash: [1, 0.62], uv: 'roll', crease: 65, tag: 'fish', mat: 'cloth' });
    K.plate([[-0.13, 0, 0.008], [-0.26, 0.085, 0.004], [-0.2, 0, 0.005], [-0.26, -0.085, 0.004]], { o: [0, 0.04, 0], u: [1, 0, 0], v: [0, 0, 1], bev: 0.005, tag: 'tail', mat: 'cloth' });
    K.plate([[-0.02, 0.03, 0.006], [0.03, 0.075, 0.003], [0.07, 0.028, 0.004]], { o: [0, 0.04, 0], u: [1, 0, 0], v: [0, 1, 0], bev: 0.003, tag: 'tail', mat: 'cloth' });
  }, { skin: { fish: (c, P) => {
    const back = P.sstep(0.0, 0.03, c.y - 0.04);
    return P.mix(P.hex(0xd5e0e4), P.hex(0x2c4250), back);
  }, tail: (c, P) => P.hex(0x3a5564) } }),

  // Pomme : fruit rouge vif, feuille verte large, petite queue
  item('apple', 'bag', 128, 180, (K) => {
    K.lathe([[0, 0.008], [0.032, 0], [0.056, 0.028], [0.058, 0.068], [0.038, 0.098], [0.01, 0.092], [0, 0.088]], { seg: 9, uv: 'roll', crease: 70, tag: 'fruit', mat: 'cloth' });
    K.tube([[0, 0.086, 0], [0.006, 0.118, 0.003]], [0.005, 0.0035], { seg: 4, tag: 'stem', mat: 'wood' });
    K.lathe([[0, -0.032], [0.016, -0.012], [0.018, 0.012], [0, 0.034]], { o: [0.034, 0.108, 0.004], axis: [1, 0.05, 0.15], seg: 6, squash: [1, 0.22], uv: 'auto', tag: 'leaf', mat: 'cloth' });
  }, { skin: { fruit: (c, P) => P.mix(P.hex(0xb02018), P.hex(0xd8b040), P.sstep(0.55, 0.8, P.fbm(c.x * 32 + 2, c.y * 32, c.z * 32, 2)) * 0.45), leaf: (c, P) => P.hex(0x3f7a28), stem: wood(0x3a2414) } }),

  // Oeufs : trois oeufs crème, posés dans un petit nid sombre
  item('egg', 'bag', 128, 220, (K) => {
    K.lathe([[0, 0], [0.07, 0.004], [0.078, 0.018], [0.06, 0.03], [0, 0.026]], { seg: 9, uv: 'roll', crease: 60, tag: 'nest', mat: 'cloth' });
    for (const [x, z] of [[-0.034, -0.018], [0.036, -0.012], [0.0, 0.036]]) {
      K.lathe([[0, 0.016], [0.028, 0.028], [0.033, 0.052], [0.025, 0.078], [0, 0.09]], { o: [x, 0, z], seg: 7, uv: 'roll', crease: 70, tag: 'shell', mat: 'bone' });
    }
  }, { skin: { shell: (c, P) => P.hex(0xf4ecd8), nest: (c, P) => P.hex(0x5a4324) } }),

  // Sac de grain : sac de toile clair, col resserré, lien sombre, tête évasée
  item('grain_sack', 'bag', 128, 220, (K) => {
    K.lathe([[0, 0], [0.15, 0.01], [0.18, 0.09], [0.155, 0.2], [0.07, 0.27], [0.05, 0.3], [0.12, 0.39], [0.07, 0.415], [0, 0.4]], { seg: 10, squash: [1.12, 0.92], uv: 'roll', crease: 65, tag: 'sack', mat: 'canvas' });
    K.lathe([[0.046, 0.285], [0.078, 0.292], [0.078, 0.325], [0.046, 0.332]], { seg: 8, uv: 'roll', crease: 50, tag: 'tie', mat: 'cord' });
  }, { skin: { sack: (c, P) => P.hex(0xe0c898), tie: (c, P) => P.hex(0x2a1a0c) } }),

  // Flacon : panse vert sombre, long col clair, bouchon clair
  item('flask', 'bag', 128, 210, (K) => {
    K.lathe([[0, 0], [0.07, 0.004], [0.082, 0.045], [0.078, 0.11], [0.055, 0.15], [0.04, 0.175]], { seg: 10, uv: 'roll', crease: 55, tag: 'glass', mat: 'glass' });
    K.lathe([[0.04, 0.175], [0.038, 0.27], [0.046, 0.282], [0.036, 0.292], [0, 0.288]], { seg: 10, uv: 'roll', crease: 55, tag: 'neck', mat: 'glass' });
    K.lathe([[0, 0.284], [0.034, 0.284], [0.036, 0.345], [0, 0.35]], { seg: 7, uv: 'roll', crease: 45, tag: 'cork', mat: 'wood' });
  }, { skin: { glass: (c, P) => P.hex(0xe0e2e0), neck: (c, P) => P.hex(0xd4e8c8), cork: (c, P) => P.hex(0xf0d8a0) }, tint: (tag) => tag === 'glass' }), // panse gris clair : le jeu la teinte à la couleur de la boisson ; col clair

  // Fiole : panse ronde rubis, col clair, bouchon clair
  item('vial', 'bag', 128, 200, (K) => {
    K.lathe([[0, 0], [0.05, 0.014], [0.074, 0.062], [0.066, 0.11], [0.024, 0.145]], { seg: 10, uv: 'roll', crease: 60, tag: 'potion', mat: 'glass' });
    K.lathe([[0.024, 0.145], [0.022, 0.2], [0.03, 0.21], [0.02, 0.216], [0, 0.214]], { seg: 10, uv: 'roll', crease: 60, tag: 'neck', mat: 'glass' });
    K.lathe([[0, 0.208], [0.02, 0.208], [0.022, 0.25], [0, 0.253]], { seg: 7, uv: 'roll', crease: 45, tag: 'cork', mat: 'wood' });
  }, { skin: { potion: (c, P) => P.hex(0xe4e4e4), neck: (c, P) => P.hex(0xe4efe8), cork: (c, P) => P.hex(0xd8b878) }, tint: (tag) => tag === 'potion' }), // teinté à la couleur de la potion

  // Bol : large bol sombre, contenu clair, cuillère qui dépasse
  item('bowl', 'bag', 128, 230, (K) => {
    K.lathe([[0, 0], [0.07, 0], [0.12, 0.04], [0.135, 0.085], [0.12, 0.088], [0.105, 0.05], [0, 0.048]], { seg: 11, uv: 'roll', crease: 55, tag: 'wood', mat: 'wood' });
    K.lathe([[0, 0.06], [0.112, 0.064], [0, 0.072]], { seg: 9, uv: 'auto', tag: 'stew', mat: 'cloth' });
    K.tube([[0.01, 0.078, 0.01], [0.15, 0.12, 0.04]], [0.016, 0.014], { seg: 5, tag: 'spoon', mat: 'wood' });
    K.box([0.165, 0.122, 0.045], [0.055, 0.012, 0.04], { tag: 'spoon', mat: 'wood' });
  }, { skin: { wood: (c, P) => P.hex(0x3a2412), spoon: (c, P) => P.hex(0xf0dcb0), stew: (c, P) => P.hex(0xe8b45a) } }),

  // Chope : fût clair, deux cercles sombres, grande anse
  item('mug', 'bag', 128, 250, (K) => {
    K.lathe([[0, 0], [0.066, 0], [0.064, 0.08], [0.058, 0.165], [0, 0.165]], { seg: 7, uv: 'roll', crease: 50, tag: 'stave', mat: 'wood' });
    for (const y of [0.036, 0.13]) K.lathe([[0.06, y - 0.011], [0.072, y - 0.01], [0.072, y + 0.01], [0.06, y + 0.011]], { seg: 7, uv: 'roll', crease: 40, tag: 'band', mat: 'iron' });
    K.lathe([[0, 0.16], [0.07, 0.162], [0.078, 0.2], [0.05, 0.235], [0, 0.245]], { seg: 7, uv: 'auto', crease: 70, tag: 'foam', mat: 'cloth' });
    K.tube([[0.05, 0.145, 0], [0.15, 0.14, 0], [0.175, 0.085, 0], [0.15, 0.03, 0], [0.052, 0.025, 0]], [0.02, 0.024, 0.024, 0.02, 0.018], { seg: 4, side: [0, 0, 1], tag: 'handle', mat: 'wood' });
  }, { skin: { stave: (c, P) => P.hex(0xb8823c), handle: (c, P) => P.hex(0x3a2010), band: (c, P) => P.hex(0x1c1e22), foam: (c, P) => P.hex(0xfff8e4) } }) // la mousse blanche qui déborde : ce qui se lit de loin
];
