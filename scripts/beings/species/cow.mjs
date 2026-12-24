// scripts/beings/species/cow.mjs — Vache laitière adulte, à sa vraie taille : 1,38 m au garrot, 2,30 m du mufle à la croupe, panse large
// de 0,66 m. Bête en caisse : tronc profond, ligne du dos droite, hanches et pointes des fesses saillantes, fanon sous l'encolure,
// grosse tête au mufle large et humide, oreilles à l'horizontale, cornes courtes recourbées vers l'avant, pis à quatre trayons entre
// les postérieurs, longue queue fine jusqu'aux jarrets avec son toupet, onglons fendus. Robe pie : blanche à grandes plaques rouges.
// Chair fondue os par os ; pièces nettes : cornes, oreilles, yeux (liés au cou), trayons, queue (de l'échine à l'os de la queue :
// elle ploie au lieu de tourner d'un bloc), onglons (liés au bas de chaque patte).
import { quadBones } from '../build.mjs';

const FZ = 0.68, HZ = -0.68, FX = 0.18, HX = 0.2; // sabots avant / arrière (z), écart des pattes (x)
const OY = 1.325, OZ = 0.985, TH = 0.95, HS = 1.06, SN = Math.sin(TH), CS = Math.cos(TH); // nuque, pente de la tête (mufle vers le bas), échelle de la tête
const hd = (u, v, x = 0) => [x * HS, OY + (CS * v - SN * u) * HS, OZ + (CS * u + SN * v) * HS]; // repère de la tête : u de la nuque (0) au mufle (0,5), v vers le front
const hr = (r) => (typeof r === 'number' ? r * HS : r.map((v) => v * HS)); // rayon à l'échelle de la tête
const hu = (y, z) => (-(y - OY) * SN + (z - OZ) * CS) / HS, hv = (y, z) => ((y - OY) * CS + (z - OZ) * SN) / HS; // et retour
const EYE = hd(0.175, -0.065); // œil (hauteur, avancée) ; son x est lu sur la peau
let BODY = null, EX = 0.11, LAST = ''; // chair gardée pour poser les yeux sur la peau ; dernière nappe vue par paint (voir paint)

// Solide à facettes (onglon) : faces = polygones convexes de points [x, y, z] ; sommets non partagés = arêtes vives.
function solid(X, faces, o) {
  const pos = [], tri = [];
  for (const f of faces) { const b = pos.length / 3; for (const p of f) pos.push(...p); for (let i = 1; i + 1 < f.length; i++) tri.push(b, b + i, b + i + 1); }
  return X.add(pos, tri, o);
}

// Plaques rouges de la robe : [centre, demi-axes]. Les deux flancs ne se ressemblent pas, comme sur une vraie bête.
const PATCH = [
  [[0.0, 1.27, 0.7], [0.4, 0.27, 0.33]], // dessus de l'encolure, garrot, haut des épaules
  [[0.22, 1.2, 0.08], [0.3, 0.33, 0.28]], // selle, flanc gauche
  [[-0.3, 0.98, 0.0], [0.2, 0.26, 0.33]], // flanc droit
  [[0.3, 0.82, -0.3], [0.16, 0.17, 0.2]], // tache du ventre, à gauche
  [[-0.05, 1.2, -0.76], [0.36, 0.3, 0.24]], // croupe
  [[-0.3, 1.2, -0.4], [0.14, 0.14, 0.13]], // hanche droite
  [[0.26, 0.93, 0.5], [0.1, 0.11, 0.1]] // pastille derrière l'épaule gauche
];

export default {
  key: 'beast_cow', kind: 'cow', h: 0.009, tris: 3200, tex: 512, mat: 'hide_pie', sigma: 0.045,
  mats: { horn_bone: { rough: 0.6 }, hoof_dark: { rough: 0.5 }, eye_dark: { rough: 0.25 } },
  body: { k: 0.07, bone: 'Spine', part: 'body', tag: 'coat' },
  bones: quadBones({ spine: [0, 1.0, 0], neck: [0, 1.0, 0.74], tail: [0, 1.3, -0.95],
    front: { hip: [0.19, 0.95, FZ], knee: [FX, 0.41, FZ + 0.005] }, hind: { hip: [0.21, 1.06, HZ + 0.06], knee: [HX, 0.52, HZ - 0.14] } }),

  flesh(B) {
    BODY = B;
    // tronc en caisse : cage profonde, panse large, échine droite, bassin anguleux
    B.ball([0, 0.975, 0.36], [0.265, 0.365, 0.5]); // cage thoracique
    B.ball([0, 0.955, -0.16], [0.33, 0.385, 0.5]); // panse
    B.cone([0, 1.265, 0.5], [0, 1.265, -0.55], 0.07, 0.07, { s: [1.5, 1, 1], k: 0.06 }); // échine droite
    B.ball([0, 1.29, 0.5], [0.07, 0.09, 0.16], { k: 0.08 }); // garrot
    B.ball([0, 1.11, -0.7], [0.25, 0.22, 0.3]); // bassin
    B.cone([0, 1.262, -0.5], [0, 1.275, -0.93], 0.07, 0.06, { s: [1.3, 1, 1], k: 0.05 }); // sacrum, attache de la queue
    B.cone([-0.235, 1.262, -0.47], [0.235, 1.262, -0.47], 0.045, 0.045, { k: 0.06 }); // traverse des hanches
    B.ball([0, 0.96, 0.74], [0.17, 0.2, 0.13]); // poitrail
    B.ball([0, 0.72, 0.77], [0.11, 0.14, 0.11], { k: 0.05, tag: 'dewlap' }); // pointe du sternum
    B.both((s) => {
      B.ball([0.25 * s, 1.262, -0.475], [0.038, 0.034, 0.06], { k: 0.04 }); // pointe de la hanche
      B.cone([0.235 * s, 1.255, -0.47], [0.13 * s, 1.22, -0.95], 0.05, 0.05, { k: 0.06 }); // de la hanche à la fesse
      B.ball([0.13 * s, 1.225, -0.96], [0.05, 0.05, 0.05], { k: 0.04 }); // pointe de la fesse
      B.ball([0.37 * s, 1.12, -0.28], [0.07, 0.1, 0.13], { k: 0.08, cut: true }); // creux du flanc
    });
    B.ball([0, 0.67, -0.55], [0.15, 0.17, 0.23], { tag: 'udder', k: 0.04 }); // pis
    B.cone([0, 0.9, 0.9], [0, 0.75, 0.84], 0.07, 0.07, { s: [0.3, 1, 1], k: 0.05, tag: 'dewlap' }); // bas du fanon, sur le poitrail
    // encolure courte et haute, plate sur les côtés
    B.set({ bone: 'Neck', part: 'head', tag: 'neck' });
    B.cone([0, 1.07, 0.7], [0, 1.165, 0.9], 0.24, 0.12, { k: 0.1, s: [0.55, 1, 1] });
    B.cone([0, 1.03, 0.965], [0, 0.9, 0.9], 0.04, 0.07, { s: [0.3, 1, 1], k: 0.05, tag: 'dewlap' }); // haut du fanon, sous la gorge
    // tête : crâne, front large et plat, chignon, arcades, chanfrein, mufle carré, mâchoire, joues
    const T = { rot: [TH, 0, 0] };
    B.ball(hd(0.08, -0.075), hr([0.105, 0.09, 0.11]), { tag: 'skull', k: 0.04, ...T });
    B.ball(hd(0.105, -0.035), hr([0.118, 0.045, 0.125]), { tag: 'skull', k: 0.04, ...T });
    B.cone(hd(-0.005, -0.03, -0.07), hd(-0.005, -0.03, 0.07), hr(0.042), hr(0.042), { tag: 'poll', k: 0.03 });
    B.cone(hd(0.16, -0.05), hd(0.4, -0.04), hr(0.075), hr(0.06), { tag: 'face', k: 0.04, s: [1, 0.75, 1], ...T });
    B.ball(hd(0.44, -0.045), hr([0.088, 0.058, 0.062]), { tag: 'muzzle', k: 0.03, ...T });
    B.cone(hd(0.12, -0.175), hd(0.43, -0.135), hr(0.055), hr(0.036), { tag: 'jaw', k: 0.03, s: [0.85, 1, 1] });
    B.ball(hd(0.445, -0.14), hr([0.05, 0.03, 0.035]), { tag: 'chin', k: 0.02, ...T });
    B.both((s) => {
      B.ball(hd(0.14, -0.125, 0.06 * s), hr([0.045, 0.075, 0.085]), { tag: 'cheek', k: 0.04, ...T });
      B.ball(hd(0.16, -0.04, 0.1 * s), hr([0.035, 0.035, 0.045]), { tag: 'brow', k: 0.03 });
      B.ball(hd(0.47, -0.03, 0.05 * s), hr([0.03, 0.028, 0.03]), { tag: 'muzzle', k: 0.02 }); // aile du naseau
      B.ball(hd(0.493, -0.028, 0.05 * s), hr([0.015, 0.012, 0.018]), { tag: 'muzzle', k: 0.008, cut: true, ...T }); // naseau
    });
    B.both((s) => {
      const f = s > 0 ? 0 : 1, h = s > 0 ? 2 : 3;
      // antérieur : épaule plaquée, bras, coude, avant-bras, genou noueux, canon, boulet, paturon
      B.set({ part: 'legF', bone: 'Hip' + f, tag: 'leg' });
      B.cone([0.17 * s, 1.24, 0.5], [0.21 * s, 0.93, 0.8], 0.12, 0.105, { s: [0.5, 1, 1], k: 0.08, tag: 'coat', part: 'body' }); // omoplate
      B.cone([0.21 * s, 0.92, 0.8], [0.21 * s, 0.72, 0.63], 0.105, 0.095, { s: [0.6, 1, 1], k: 0.07, tag: 'coat', part: 'body' }); // bras
      B.ball([0.215 * s, 0.71, 0.59], [0.045, 0.06, 0.06], { k: 0.04, tag: 'coat' }); // pointe du coude
      B.cone([0.205 * s, 0.72, 0.67], [FX * s, 0.41, FZ + 0.005], 0.085, 0.05, { s: [0.75, 1, 1], k: 0.05 }); // avant-bras
      B.set({ bone: 'Knee' + f });
      B.ball([FX * s, 0.405, FZ + 0.01], [0.052, 0.062, 0.056], { k: 0.03, tag: 'knee' }); // genou
      B.cone([FX * s, 0.4, FZ + 0.005], [FX * s, 0.15, FZ - 0.005], 0.04, 0.037, { k: 0.03, s: [0.9, 1, 1] }); // canon
      B.ball([FX * s, 0.135, FZ - 0.008], [0.045, 0.05, 0.05], { k: 0.025 }); // boulet
      B.cone([FX * s, 0.13, FZ - 0.005], [FX * s, 0.06, FZ + 0.012], 0.04, 0.044, { k: 0.02, tag: 'pastern' }); // paturon
      // postérieur : cuisse plate et large, fesse droite, jambe oblique, jarret pointu, canon
      B.set({ part: 'legH', bone: 'Hip' + h });
      B.cone([0.19 * s, 1.08, -0.7], [0.215 * s, 0.8, -0.54], 0.21, 0.12, { s: [0.5, 1, 1], k: 0.08, tag: 'coat', part: 'body' }); // cuisse
      B.cone([0.14 * s, 1.15, -0.9], [0.17 * s, 0.72, -0.86], 0.1, 0.065, { s: [0.8, 1, 1], k: 0.06, tag: 'coat', part: 'body' }); // fesse
      B.ball([0.22 * s, 0.8, -0.5], [0.06, 0.07, 0.07], { k: 0.05, tag: 'coat' }); // grasset
      B.cone([0.215 * s, 0.84, -0.5], [0.24 * s, 0.86, -0.3], 0.08, 0.06, { s: [0.45, 1, 1], k: 0.07, tag: 'coat', part: 'body' }); // pli du grasset, vers le ventre
      B.cone([0.21 * s, 0.8, -0.56], [HX * s, 0.53, HZ - 0.14], 0.105, 0.055, { s: [0.65, 1, 1], k: 0.05 }); // jambe, du grasset au jarret
      B.set({ bone: 'Knee' + h });
      B.ball([HX * s, 0.52, HZ - 0.135], [0.05, 0.065, 0.065], { k: 0.03, tag: 'knee' }); // jarret
      B.ball([HX * s, 0.575, HZ - 0.185], [0.03, 0.045, 0.035], { k: 0.03 }); // pointe du jarret
      B.cone([HX * s, 0.5, HZ - 0.13], [HX * s, 0.15, HZ - 0.03], 0.042, 0.037, { k: 0.03, s: [0.9, 1, 1] }); // canon
      B.ball([HX * s, 0.135, HZ - 0.027], [0.045, 0.05, 0.05], { k: 0.025 }); // boulet
      B.cone([HX * s, 0.13, HZ - 0.022], [HX * s, 0.06, HZ + 0.003], 0.04, 0.044, { k: 0.02, tag: 'pastern' }); // paturon
    });
  },

  parts(X) {
    const B = BODY; let x = 0.2; while (x > 0 && B.dist(x, EYE[1], EYE[2]) > 0) x -= 0.001; EX = x - 0.007; // l'œil affleure la peau
    X.both((s) => {
      const M = (pts) => pts.map((p) => [p[0] * s, p[1], p[2]]), c = hd(-0.005, -0.03), e = hd(0.045, -0.085);
      // corne courte : part sur le côté, se recourbe vers l'avant et un peu vers le haut
      X.tube(M([[0.08, c[1], c[2]], [0.14, c[1] + 0.012, c[2] + 0.004], [0.19, c[1] + 0.03, c[2] + 0.04], [0.212, c[1] + 0.05, c[2] + 0.095], [0.205, c[1] + 0.066, c[2] + 0.15]]),
        [0.033, 0.03, 0.025, 0.016, 0], { seg: 6, bone: 'Neck', tag: 'horn', mat: 'horn_bone' });
      // oreille à l'horizontale, pavillon tourné vers l'avant
      X.tube(M([[0.09, e[1], e[2]], [0.145, e[1] + 0.005, e[2] - 0.008], [0.21, e[1] + 0.002, e[2] - 0.018], [0.27, e[1] - 0.008, e[2] - 0.028], [0.312, e[1] - 0.018, e[2] - 0.034]]),
        [[0.03, 0.022], [0.052, 0.014], [0.058, 0.011], [0.042, 0.008], 0], { seg: 6, side: [0, 1, -0.35], bone: 'Neck', tag: 'ear' });
      // œil sombre, sur le côté de la tête
      X.orb([EX * s, EYE[1], EYE[2]], [0.012, 0.017, 0.021], { seg: 6, bone: 'Neck', tag: 'eye', mat: 'eye_dark' });
      // trayons
      for (const z of [-0.44, -0.63]) X.tube([[0.075 * s, 0.545, z], [0.077 * s, 0.492, z], [0.078 * s, 0.452, z], [0.078 * s, 0.44, z]], [0.02, 0.017, 0.013, 0], { seg: 5, bone: 'Spine', tag: 'teat' });
      // onglons fendus : deux par pied, pointe en avant
      for (const [leg, cx, cz] of [[s > 0 ? 0 : 1, FX, FZ + 0.01], [s > 0 ? 2 : 3, HX, HZ]]) for (const d of [-1, 1]) {
        const P = (dx, y, dz) => [(cx + d * dx) * s, y, cz + dz];
        const S0 = P(0.004, 0, -0.05), S1 = P(0.05, 0, -0.046), S3 = P(0.056, 0, 0.012), S2 = P(0.016, 0, 0.072), T0 = P(0.004, 0.05, -0.046), T1 = P(0.044, 0.05, -0.042), T3 = P(0.045, 0.07, 0.0), T2 = P(0.012, 0.076, 0.016);
        solid(X, [[S0, S1, S3, S2], [T2, T3, T1, T0], [S1, S0, T0, T1], [S3, S1, T1, T3], [S2, S3, T3, T2], [S0, S2, T2, T0]], { bone: 'Knee' + leg, tag: 'hoof', mat: 'hoof_dark' });
      }
    });
    // queue : longue et fine, pend derrière les fesses jusqu'aux jarrets, toupet au bout ; attachée à l'échine, le bout suit l'os de la queue
    X.tube([[0, 1.3, -0.93], [0, 1.275, -1.0], [0, 1.1, -1.03], [0, 0.85, -1.03], [0, 0.62, -1.025], [0, 0.52, -1.02], [0, 0.39, -1.012], [0, 0.24, -1.02]],
      [0.036, 0.03, 0.022, 0.018, 0.017, [0.03, 0.026], [0.056, 0.04], 0], { seg: 5, bone: 'Spine', bone2: 'Tail', tag: 'tail' });
  },

  detail: (x, y, z) => (z > 0.93 && y > 0.8 ? 3.5 : y < 0.17 ? 2 : 1), // plus de triangles pour la tête et les pieds

  paint(c, K) {
    // build.mjs remplace c.part (n° de nappe) par son nom au premier texel d'un triangle, puis le perd aux suivants : on garde le dernier
    // nom vu, et une pièce nette (nappe « #n:étiquette ») reprend son étiquette au lieu de celle de la chair voisine.
    if (c.part !== undefined) LAST = c.part;
    const part = LAST || '', tag = part[0] === '#' ? part.slice(part.indexOf(':') + 1) : c.tag, ax = Math.abs(c.x);
    const white = K.hex(0xefe8da), cream = K.hex(0xe2d6bf), red = K.hex(0xa5532c), redD = K.hex(0x7c3a20), pink = K.hex(0xe0a79a), black = [0.07, 0.06, 0.055];
    if (tag === 'eye') { // grand œil brun très sombre, pupille couchée, petit reflet
      const dy = c.y - EYE[1], dz = c.z - EYE[2];
      if (Math.hypot(dy - 0.007, dz - 0.007) < 0.0045) return [0.7, 0.72, 0.74];
      return K.mix(black, K.hex(0x3a2314), K.sstep(0.006, 0.016, Math.hypot(dy * 1.8, dz)));
    }
    if (tag === 'hoof') return K.mix([0.2, 0.17, 0.15], [0.4, 0.35, 0.3], K.sstep(0.02, 0.07, c.y)); // corne sombre, plus claire à la couronne
    if (tag === 'horn') { // corne d'os clair, pointe sombre
      const t = K.sstep(0.09, 0.21, ax), p = K.fbm(c.x * 120, c.y * 120, c.z * 120, 2);
      return K.mix(K.mix(K.hex(0xd9ccb0), K.hex(0xb9a888), p), K.hex(0x3c3028), K.sstep(0.55, 1, t + (p - 0.5) * 0.2));
    }
    const n = K.fbm(c.x * 14, c.y * 14, c.z * 8, 3), g = K.fbm(c.x * 70, c.y * 70, c.z * 40, 2), k = 0.9 + 0.16 * n + 0.08 * (g - 0.5);
    // grandes plaques rouges sur fond blanc, bords ondulés puis déchiquetés par le poil
    const wx = c.x + (K.fbm(c.x * 3.1 + 7, c.y * 3.1 + 2, c.z * 3.1 + 5, 2) - 0.5) * 0.3, wy = c.y + (K.fbm(c.x * 3.1 + 17, c.y * 3.1 + 9, c.z * 3.1 + 1, 2) - 0.5) * 0.3, wz = c.z + (K.fbm(c.x * 3.1 + 3, c.y * 3.1 + 23, c.z * 3.1 + 11, 2) - 0.5) * 0.3;
    let f = -1;
    for (const [p, r] of PATCH) f = Math.max(f, 1 - Math.hypot((wx - p[0]) / r[0], (wy - p[1]) / r[1], (wz - p[2]) / r[2]));
    f += (g - 0.5) * 0.06;
    let isRed = K.sstep(-0.07, 0.07, f); // bord des taches adouci (1 a 2 pixels)
    let col = K.mix(white, cream, K.sstep(0.2, -0.8, c.ny) * 0.5 + (n - 0.5) * 0.3); // dessous un peu jauni
    const rc = K.mix(red, redD, K.sstep(0.35, 0.75, n) * 0.7);
    const u = hu(c.y, c.z), v = hv(c.y, c.z), xh = ax / HS, head = part === 'head' && tag !== 'neck' && tag !== 'dewlap';
    if (head) { // tête rouge à large liste blanche du front au mufle, dessous de la mâchoire blanc
      const w = 0.032 + 0.05 * K.sstep(0.1, 0.4, u) + (n - 0.5) * 0.03;
      isRed = K.sstep(w - 0.008, w + 0.008, xh) * K.sstep(0.43, 0.39, u) * K.sstep(-0.21, -0.17, v + (n - 0.5) * 0.04);
    }
    if (tag === 'ear') isRed = 1;
    isRed *= K.sstep(0.42, 0.52, c.y + (n - 0.5) * 0.12); // bas des pattes blancs
    if (tag === 'tail') isRed *= K.sstep(0.8, 0.95, c.y);
    col = K.mix(col, rc, isRed);
    { const nk = 1 - Math.hypot(wx / 0.4, (wy - 1.27) / 0.27, (wz - 0.7) / 0.33); if (nk > 0.12 && c.y > 0.9) { isRed = Math.max(isRed, K.sstep(0.12, 0.2, nk)); col = K.mix(col, rc, isRed); } } // trois eclats blancs retires de la tache rousse du cou
    if (tag === 'ear' && c.nz > 0.2) col = K.mix(pink, K.hex(0xa5705f), K.sstep(0.1, 0.26, ax)); // dedans de l'oreille
    if (tag === 'udder' || tag === 'teat') col = K.mix(pink, K.hex(0xedc7b4), K.sstep(0.5, 0.72, c.y) * 0.7 + (n - 0.5) * 0.3);
    if (head) {
      const m = K.sstep(0.405, 0.435, u + (n - 0.5) * 0.02) * (0.35 + 0.65 * K.sstep(-0.115, -0.095, v)); // mufle rose humide, marbré de gris ; lèvre du bas plus claire
      col = K.mix(col, K.mix(K.hex(0xd9a091), K.hex(0x8a665e), K.sstep(0.45, 0.7, K.fbm(c.x * 40, c.y * 40, c.z * 40, 2))), m);
      col = K.mix(black, col, K.sstep(0.011, 0.022, Math.hypot(xh - 0.05, u - 0.49, (v + 0.028) * 1.2))); // naseaux
      if (u > 0.36 && c.ny < 0.6) col = K.mix(col, K.hex(0x3a2622), K.sstep(0.008, 0.003, Math.abs(v + 0.103)) * K.sstep(0.36, 0.4, u) * 0.85); // fente de la bouche
      if (xh > 0.07) col = K.mix(K.hex(0x2a1c16), col, K.sstep(0.02, 0.029, Math.hypot(c.y - EYE[1], c.z - EYE[2]))); // tour de l'œil
    }
    if (tag === 'knee') col = K.mix(col, K.hex(0xb7a58c), K.sstep(0.2, 0.8, c.nz * (c.z > 0 ? 1 : -1)) * 0.4); // genou râpé
    if (tag === 'leg' || tag === 'pastern' || tag === 'knee') col = K.mix(col, K.hex(0xb9a587), K.sstep(0.16, 0.05, c.y) * 0.55); // bas de patte sali
    if (tag === 'tail' && c.y < 0.56) col = K.mix(cream, K.hex(0xc9b594), K.sstep(0.3, 0.8, K.fbm(c.x * 60, c.y * 12, c.z * 60, 2))); // toupet
    return [col[0] * k, col[1] * k, col[2] * k];
  }
};
