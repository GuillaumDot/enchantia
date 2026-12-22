// scripts/beings/species/stag.mjs — Cerf élaphe adulte, à sa vraie taille : 1,25 m au garrot, 1,9 m du nez à la queue, sommet du
// crâne à 1,65 m, bois jusqu'à 2,20 m (envergure 0,8 m). Encolure épaisse à crinière, poitrail profond, longues pattes fines aux sabots
// fendus, queue courte sur un miroir clair. Bois (merrain, andouiller de massacre, surandouiller, chevillure, empaumure à trois pointes),
// oreilles, yeux, truffe et mèches de la crinière : pièces nettes liées à l'os Neck ; onglons liés à l'os Knee de leur patte.
import { quadBones } from '../build.mjs';

const FZ = 0.54, HZ = -0.54, FX = 0.115, HX = 0.125; // pattes avant / arrière (z), écart des sabots (x)
// Repère de la tête : origine au sommet de la nuque, t le long du chanfrein vers le nez, d en profondeur vers la mâchoire.
const HO = [1.655, 0.78], SN = Math.sin(0.66), CS = Math.cos(0.66);
const hd = (t, d, x = 0) => [x, HO[0] - SN * t - CS * d, HO[1] + CS * t - SN * d];
const EYE = [0.165, 0.055, 0.078], NOSE = [0.38, 0.052]; // œil (t, d, x), truffe (t, d)
const TIPS = []; // pointes des bois (peinture : ivoire poli vers les pointes)
let CUR = 'body'; // nappe en cours de peinture (voir paint)

export default {
  key: 'beast_stag', kind: 'stag', h: 0.008, tris: 3000, tex: 512, mat: 'fur', sigma: 0.036,
  body: { k: 0.07, bone: 'Spine', part: 'body', tag: 'coat' },
  bones: quadBones({ spine: [0, 1.0, 0], neck: [0, 1.08, 0.54], tail: [0, 1.12, -0.76], front: { hip: [0.14, 0.93, FZ], knee: [FX, 0.43, FZ] }, hind: { hip: [0.13, 1.0, HZ + 0.05], knee: [HX, 0.5, HZ - 0.1] } }),

  flesh(B) {
    // tronc : cage profonde, rein, croupe ronde, garrot marqué
    B.ball([0, 0.935, 0.33], [0.2, 0.275, 0.36]); // cage thoracique
    B.ball([0, 0.88, 0.58], [0.13, 0.17, 0.135], { k: 0.09 }); // poitrail
    B.cone([0, 0.96, 0.05], [0, 1.018, -0.36], 0.23, 0.172, { s: [0.88, 1, 1] }); // rein, ventre un peu relevé
    B.ball([0, 1.03, -0.5], [0.175, 0.185, 0.26]); // croupe
    B.ball([0, 1.155, 0.4], [0.07, 0.09, 0.17], { k: 0.1 }); // garrot
    // encolure épaisse, crinière sous la gorge
    B.set({ bone: 'Neck', part: 'head', tag: 'neck' });
    B.chain([[0, 1.03, 0.55], [0, 1.28, 0.675], [0, 1.51, 0.765]], [0.2, 0.14, 0.09], { k: 0.09, s: [0.72, 1, 1] });
    B.chain([[0, 1.0, 0.69], [0, 1.2, 0.775], [0, 1.38, 0.82]], [0.11, 0.1, 0.06], { k: 0.06, s: [0.8, 1, 1], tag: 'mane' }); // crinière de gorge
    // tête : boîte crânienne, front et chanfrein droits, bout du nez, mâchoire, joues, arcades
    B.ball(hd(0.06, 0.085), [0.075, 0.085, 0.092], { k: 0.05, tag: 'skull' });
    B.cone(hd(0.1, 0.07), hd(0.345, 0.04), 0.068, 0.037, { k: 0.04, tag: 'face' });
    B.ball(hd(0.35, 0.058), [0.036, 0.042, 0.036], { k: 0.03, tag: 'muzzle' });
    B.cone(hd(0.12, 0.147), hd(0.335, 0.1), 0.046, 0.027, { k: 0.03, s: [0.75, 1, 1], tag: 'jaw' });
    B.both((s) => {
      B.ball(hd(0.15, 0.105, 0.042 * s), [0.04, 0.055, 0.06], { k: 0.04, tag: 'cheek' }); // joue
      B.ball(hd(0.15, 0.04, 0.058 * s), [0.03, 0.03, 0.04], { k: 0.03, tag: 'brow' }); // arcade
      B.ball(hd(0.055, 0.005, 0.05 * s), 0.03, { k: 0.03, tag: 'skull' }); // pivot du bois
    });
    B.both((s) => {
      const f = s > 0 ? 0 : 1, h = s > 0 ? 2 : 3;
      // antérieur : épaule plate sur la cage, bras, avant-bras sec, canon fin, paturon
      B.set({ part: 'legF', bone: 'Hip' + f, tag: 'leg' });
      B.cone([0.125 * s, 1.07, FZ - 0.12], [0.15 * s, 0.9, FZ + 0.04], 0.12, 0.1, { s: [0.56, 1, 1], k: 0.08, tag: 'coat' }); // omoplate, pointe de l'épaule
      B.cone([0.15 * s, 0.9, FZ + 0.03], [0.135 * s, 0.76, FZ - 0.06], 0.095, 0.08, { s: [0.6, 1, 1], k: 0.07, tag: 'coat' }); // bras, coude
      B.cone([0.135 * s, 0.77, FZ - 0.03], [FX * s, 0.43, FZ], 0.066, 0.035, { k: 0.04 }); // avant-bras
      B.set({ bone: 'Knee' + f, tag: 'shank' });
      B.ball([FX * s, 0.43, FZ + 0.004], [0.035, 0.045, 0.04], { k: 0.02 }); // genou
      B.cone([FX * s, 0.43, FZ], [FX * s, 0.135, FZ - 0.005], 0.027, 0.025, { k: 0.02 }); // canon
      B.cone([FX * s, 0.135, FZ - 0.005], [FX * s, 0.055, FZ + 0.012], 0.031, 0.03, { k: 0.02 }); // boulet, paturon
      // postérieur : cuisse large, jambe, jarret pointu, canon
      B.set({ part: 'legH', bone: 'Hip' + h, tag: 'leg' });
      B.cone([0.105 * s, 1.02, HZ + 0.04], [0.135 * s, 0.83, HZ + 0.14], 0.18, 0.105, { s: [0.58, 1, 1], k: 0.08, tag: 'coat' }); // cuisse
      B.cone([0.09 * s, 0.97, HZ - 0.13], [0.125 * s, 0.7, HZ - 0.03], 0.115, 0.06, { s: [0.62, 1, 1], k: 0.07, tag: 'coat' }); // fesse, arrière de la cuisse
      B.cone([0.135 * s, 0.81, HZ + 0.12], [HX * s, 0.5, HZ - 0.1], 0.09, 0.037, { k: 0.045, s: [0.8, 1, 1] }); // jambe
      B.set({ bone: 'Knee' + h, tag: 'shank' });
      B.ball([HX * s, 0.52, HZ - 0.118], [0.028, 0.045, 0.034], { k: 0.02 }); // pointe du jarret
      B.cone([HX * s, 0.5, HZ - 0.1], [HX * s, 0.135, HZ - 0.035], 0.034, 0.026, { k: 0.02 }); // canon
      B.cone([HX * s, 0.135, HZ - 0.035], [HX * s, 0.055, HZ - 0.008], 0.031, 0.03, { k: 0.02 }); // boulet, paturon
    });
    B.set({ part: 'tail', bone: 'Tail', tag: 'tail' });
    B.chain([[0, 1.12, -0.755], [0, 1.05, -0.81], [0, 0.965, -0.826]], [0.03, 0.032, 0.02], { k: 0.03, s: [1, 1, 0.75] }); // queue courte, plaquée
  },

  parts(X) {
    TIPS.length = 0;
    const tine = (path, r, seg) => { TIPS.push(path[path.length - 1]); X.tube(path, r, { seg, bone: 'Neck', tag: 'antler', mat: 'antler_bone' }); };
    X.both((s) => {
      const p = (x, y, z) => [x * s, y, z];
      // bois : merrain courbé vers l'arrière puis vers le haut, andouiller de massacre, surandouiller, chevillure, empaumure
      tine([hd(0.06, 0.02, 0.05 * s), p(0.12, 1.69, 0.775), p(0.26, 1.8, 0.7), p(0.355, 1.93, 0.645), p(0.385, 2.07, 0.64), p(0.345, 2.195, 0.69)], [0.031, 0.028, 0.024, 0.021, 0.018, 0], 5);
      tine([p(0.105, 1.68, 0.78), p(0.125, 1.69, 0.9), p(0.14, 1.79, 0.975)], [0.019, 0.016, 0], 4);
      tine([p(0.175, 1.735, 0.745), p(0.215, 1.765, 0.85), p(0.235, 1.85, 0.9)], [0.017, 0.014, 0], 4);
      tine([p(0.335, 1.9, 0.658), p(0.365, 1.935, 0.75), p(0.375, 2.02, 0.795)], [0.017, 0.014, 0], 4);
      tine([p(0.383, 2.06, 0.64), p(0.385, 2.14, 0.565), p(0.36, 2.2, 0.53)], [0.016, 0.013, 0], 4);
      tine([p(0.383, 2.06, 0.64), p(0.31, 2.12, 0.635), p(0.265, 2.185, 0.66)], [0.016, 0.013, 0], 4);
      // oreille en feuille, sous le bois, ouverte vers l'avant
      X.tube([hd(0.03, 0.06, 0.068 * s), p(0.125, 1.615, 0.745), p(0.185, 1.655, 0.72), p(0.235, 1.685, 0.7)], [[0.02, 0.012], [0.04, 0.013], [0.034, 0.01], 0], { seg: 5, side: [-0.7 * s, 0.7, 0], bone: 'Neck', tag: 'ear' });
      X.orb(hd(EYE[0], EYE[1], EYE[2] * s), [0.012, 0.016, 0.019], { seg: 6, bone: 'Neck', tag: 'eye', mat: 'eye_amber' });
      // sabots fendus : deux onglons par pied, semelle plate, arête sur le dessus
      for (const [leg, x, z] of [[s > 0 ? 0 : 1, FX, FZ + 0.012], [s > 0 ? 2 : 3, HX, HZ - 0.008]]) for (const d of [-1, 1])
        X.tube([[(x + d * 0.017) * s, 0.018, z - 0.032], [(x + d * 0.018) * s, 0.018, z + 0.012], [(x + d * 0.011) * s, 0.004, z + 0.062]], [[0.035, 0.019], [0.035, 0.019], 0], { seg: 3, side: [0, 1, 0], bone: 'Knee' + leg, tag: 'hoof', mat: 'hoof_dark' });
    });
    X.orb(hd(NOSE[0], NOSE[1]), [0.028, 0.024, 0.019], { seg: 6, bone: 'Neck', tag: 'nose', mat: 'nose_dark' });
    // crinière : mèches pendantes sous la gorge, en tuiles larges (face plate devant, dos noyé dans l'encolure)
    for (const [y, a, b, c, w] of [[1.29, 0.862, 0.905, 0.92, 0.065], [1.2, 0.865, 0.893, 0.874, 0.085], [1.11, 0.835, 0.844, 0.833, 0.095], [1.02, 0.786, 0.809, 0.794, 0.08]])
      X.tube([[0, y, a], [0, y - 0.05, b], [0, y - 0.125, c]], [[0.03, w], [0.03, w * 0.85], 0], { seg: 3, side: [0, 0, -1], bone: 'Neck', tag: 'mane' });
  },

  detail: (x, y, z) => (z > 0.74 && y > 1.3 ? 3.5 : y < 0.16 ? 2 : 1), // plus de triangles pour la tête et les pieds

  paint(c, K) {
    // build.mjs ne donne la nappe (c.part) qu'au premier texel de chaque triangle : on la retient pour les suivants (étiquette des pièces nettes).
    if (c.part !== undefined) CUR = c.part; else c.part = CUR;
    const tag = CUR[0] === '#' ? CUR.slice(CUR.indexOf(':') + 1) : c.tag, ax = Math.abs(c.x);
    const Y = HO[0] - c.y, Z = c.z - HO[1], t = Y * SN + Z * CS, d = Y * CS - Z * SN, up = c.ny * CS + c.nz * SN; // place et pente dans le repère de la tête
    const coat = K.hex(0xa26848), flank = K.hex(0xb37c56), back = K.hex(0x724a34), pale = K.hex(0xd6c3a3), cream = K.hex(0xdccda9), dark = K.hex(0x5c3f2e), shank = K.hex(0x5e4334), face = K.hex(0x97755a);
    if (tag === 'eye') return Math.hypot((t - EYE[0]) / 0.012, (d - EYE[1]) / 0.006) < 1 ? [0.07, 0.05, 0.05] : K.mix(K.hex(0x9a6a2c), [0.1, 0.07, 0.05], K.sstep(0.6, 1.1, Math.hypot((t - EYE[0]) / 0.019, (d - EYE[1]) / 0.016)));
    if (tag === 'nose') return Math.hypot((ax - 0.013) / 0.008, (d - NOSE[1]) / 0.007) < 1 && c.nz > 0 ? [0.06, 0.05, 0.05] : [0.19, 0.16, 0.16];
    if (tag === 'hoof') { const v = 0.19 + 0.07 * K.noise(c.x * 90, c.y * 140, c.z * 90); return [v, v * 0.9, v * 0.85]; }
    if (tag === 'antler') { let m = 9; for (const p of TIPS) m = Math.min(m, Math.hypot(c.x - p[0], c.y - p[1], c.z - p[2])); const r = K.fbm(c.x * 60, c.y * 25, c.z * 60, 2); return K.mix(K.hex(0xe9dcc0), K.mix(K.hex(0x8f7050), K.hex(0x6a4e36), r), K.sstep(0.02, 0.12, m)); }
    const n = K.fbm(c.x * 16, c.y * 16, c.z * 7, 3), g = K.fbm(c.x * 70, c.y * 70, c.z * 30, 2); // mèches allongées, grain fin
    const k = 0.86 + 0.2 * n + 0.1 * (g - 0.5), lit = (v) => [v[0] * k, v[1] * k, v[2] * k];
    if (tag === 'ear') return lit(c.nz > 0.1 ? K.mix(K.hex(0xa88d6f), K.hex(0x7d604a), K.sstep(0.4, 0.85, n) * 0.6) : K.mix(face, dark, K.sstep(0.17, 0.235, ax) * 0.7));
    // robe : dos plus sombre, flancs roux plus clairs, dessous pâle
    let col = K.mix(coat, flank, K.sstep(1.08, 0.82, c.y) * K.sstep(0.25, 0.75, n) * 0.6);
    col = K.mix(col, back, K.sstep(0.3, 0.95, c.ny + (n - 0.5) * 0.5) * 0.7);
    col = K.mix(col, pale, K.sstep(-0.3, -0.85, c.ny + (n - 0.5) * 0.4) * K.sstep(1.0, 0.86, c.y) * 0.85);
    if (c.part === 'body') col = K.mix(col, dark, K.sstep(0.035, 0.012, ax) * K.sstep(0.6, 0.9, c.ny) * 0.6); // raie de mulet
    // miroir clair autour de la queue, bordé de sombre
    const rd = Math.hypot(c.x / 0.165, (c.y - 1.04) / 0.2) + (n - 0.5) * 0.25, rear = K.sstep(-0.54, -0.66, c.z) * K.sstep(0.1, -0.35, c.nz);
    col = K.mix(col, dark, rear * K.sstep(1.35, 1.05, rd) * 0.55); col = K.mix(col, cream, rear * K.sstep(1.05, 0.85, rd));
    if (tag === 'tail') col = K.mix(K.mix(cream, coat, K.sstep(0.3, -0.3, c.nz) * 0.8), dark, K.sstep(0.016, 0.004, ax) * K.sstep(0, -0.5, c.nz) * 0.7); // dessus roux à raie sombre
    if (c.part === 'legF' || c.part === 'legH') { // pattes : plus sombres vers le bas (fondu par la hauteur, pas par l'étiquette), face interne claire
      col = K.mix(col, shank, K.sstep(0.9, 0.5, c.y) * 0.9); col = K.mix(col, K.hex(0xb89c7c), K.sstep(0.2, 0.8, -c.nx * Math.sign(c.x)) * 0.3);
      col = K.mix(col, K.hex(0x4c3a30), K.sstep(0.14, 0.06, c.y) * 0.7);
    }
    // encolure brune, crinière en mèches : d'après la place le long de l'encolure, pas d'après l'étiquette (pas de bord net)
    const q = (c.y - 1.03) * 0.89 + (c.z - 0.55) * 0.46, m = K.fbm(c.x * 40, c.y * 9, c.z * 40, 3);
    col = K.mix(col, dark, K.sstep(-0.12, 0.2, q + (n - 0.5) * 0.12) * (0.5 + 0.4 * m + (tag === 'mane' ? 0.1 : 0)));
    const jl = 0.2 - 0.36 * (t - 0.12), hw = K.sstep(0.0, 0.1, t - 0.35 * Math.max(0, d - 0.06)) * K.sstep(jl + 0.012, jl - 0.02, d); // la tête, d'après la place (bords fondus)
    if (hw > 0 && d > -0.08 && t < 0.45) { // tête gris-brun : chanfrein sombre, dessous et lèvres clairs, larmier, tour de l'œil, tour de la truffe
      let hc = K.mix(face, K.hex(0x6f5340), K.sstep(0.3, 0.9, up) * 0.6);
      hc = K.mix(hc, pale, K.sstep(-0.2, -0.8, up) * 0.8);
      hc = K.mix(hc, K.hex(0xcdb99b), K.sstep(0.27, 0.33, t) * K.sstep(0.03, 0.07, d) * 0.6);
      hc = K.mix(hc, [0.16, 0.12, 0.1], K.sstep(0.008, 0.003, Math.abs(d - 0.094 + (t - 0.32) * 0.1)) * K.sstep(0.27, 0.3, t) * K.sstep(0.3, 0.5, Math.abs(c.nx)) * 0.8); // fente de la bouche
      hc = K.mix(hc, [0.16, 0.12, 0.1], K.sstep(0.055, 0.035, Math.hypot(t - NOSE[0], d - NOSE[1], c.x)) * 0.85);
      if (ax > 0.04) { const e = Math.hypot((t - EYE[0]) / 0.026, (d - EYE[1]) / 0.022);
        hc = K.mix(hc, pale, K.sstep(1.8, 1.1, e) * 0.3); hc = K.mix(hc, [0.13, 0.1, 0.08], K.sstep(0.95, 0.7, e));
        hc = K.mix(hc, [0.2, 0.15, 0.12], K.sstep(0.009, 0.004, Math.abs(d - EYE[1] - 0.012 - (t - EYE[0]) * 0.25)) * K.sstep(EYE[0] + 0.015, EYE[0] + 0.03, t) * K.sstep(EYE[0] + 0.075, EYE[0] + 0.05, t) * 0.6); } // larmier
      col = K.mix(col, hc, hw);
    }
    return lit(col);
  }
};
