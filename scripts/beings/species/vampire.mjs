// scripts/beings/species/vampire.mjs — Vampire des cryptes (Z4) : humanoïde maigre et très voûté, tête portée en avant vers 1,5 m, épaules
// hautes, longs bras dont le bout des griffes touche le sol. Redingote sombre à deux basques, gilet rouge, col, revers, poignets et bord plus
// clairs ; mains et visage pâles, cheveux noirs plaqués en pointe. La cape est posée par le jeu (www/src/gfx_kind.js).
// Os : ceux du contrat des bêtes. Bras = Hip0/Knee0 et Hip1/Knee1 (Knee avant = coude), Knee arrière = genou, Tail = basques de la redingote.
import { quadBones } from '../build.mjs';

const SH = [0.19, 1.3, 0.14], EL = [0.225, 0.76, 0.22], WR = [0.232, 0.28, 0.38], PM = [0.234, 0.135, 0.435];
const HP = [0.095, 0.86, -0.28], KN = [0.115, 0.46, -0.2], AN = [0.12, 0.08, -0.31];
const NK = [0, 1.32, 0.18], EYE = [0.031, 1.452, 0.497], FING = [-0.03, -0.01, 0.01, 0.03];

export default {
  key: 'beast_vampire', kind: 'vampire', h: 0.006, tris: 3300, tex: 512, mat: 'skin_vampire', sigma: 0.025, ao: 0.06, aoK: 0.55,
  mats: { skin_vampire: { rough: 0.8 }, eye_glow: { rough: 0.3, emissive: [0.85, 0.08, 0.05] }, claw_dark: { rough: 0.45 } },
  body: { k: 0.03, bone: 'Spine', part: 'body', tag: 'coat' },
  bones: quadBones({ spine: [0, 1.0, -0.12], neck: NK, tail: [0, 0.8, -0.4], front: { hip: SH, knee: EL }, hind: { hip: HP, knee: KN } }),
  detail: (x, y, z) => (z > 0.3 && y > 1.3 ? 3 : y < 0.2 && z > 0.3 ? 2 : 1),

  flesh(B) {
    // redingote : bassin, dos qui se voûte, bosse, jupe coupée net au-dessus des genoux
    B.chain([[0, 0.9, -0.26], [0, 1.08, -0.2], [0, 1.23, -0.05], [0, 1.29, 0.08]], [0.115, 0.108, 0.145, 0.125], { s: [1.12, 1, 0.92], k: 0.04 });
    B.ball([0, 1.33, -0.02], [0.16, 0.085, 0.13], { k: 0.04 });
    B.tube([0, 1.0, -0.22], [0, 0.4, -0.25], 0.115, 0.185, { s: [1, 1, 0.9], open: 'a', k: 0.03, tag: 'skirt' });
    B.tube([0, 1.3, 0.1], [0, 1.405, 0.12], 0.085, 0.118, { open: 'a', k: 0.012, tag: 'collar' }); // col dressé
    B.set({ bone: 'Tail', tag: 'skirt' });
    B.both((s) => B.tube([0.075 * s, 0.86, -0.37], [0.105 * s, 0.17, -0.47], 0.055, 0.085, { s: [1, 1, 0.32], open: 'a', k: 0.02 })); // basques
    // cou tendu, tête portée en avant
    B.set({ bone: 'Neck', part: 'head', tag: 'neck' });
    B.cone([0, 1.32, 0.14], [0, 1.41, 0.34], 0.05, 0.04, { k: 0.02 });
    B.ball([0, 1.47, 0.41], [0.074, 0.084, 0.096], { k: 0.02, tag: 'skull' });
    B.ball([0, 1.425, 0.46], [0.056, 0.068, 0.05], { k: 0.02, tag: 'face' });
    B.cone([0, 1.462, 0.508], [0, 1.426, 0.53], 0.01, 0.015, { k: 0.012, tag: 'face' }); // nez busqué
    B.cone([0, 1.378, 0.46], [0, 1.366, 0.494], 0.034, 0.02, { k: 0.015, tag: 'jaw' }); // menton pointu
    B.both((s) => {
      B.ball([0.043 * s, 1.428, 0.474], [0.02, 0.018, 0.024], { k: 0.012, tag: 'face' }); // pommettes
      B.cone([0.012 * s, 1.473, 0.502], [0.056 * s, 1.488, 0.472], 0.012, 0.011, { k: 0.01, tag: 'brow' }); // arcades
      B.cone([0.068 * s, 1.45, 0.4], [0.098 * s, 1.515, 0.355], 0.016, 0.005, { k: 0.01, tag: 'ear' }); // oreilles en pointe
      B.ball([EYE[0] * s, EYE[1], EYE[2] + 0.012], [0.02, 0.013, 0.016], { cut: true, k: 0.006 });
    });
    B.both((s) => {
      const f = s > 0 ? 0 : 1, h = s > 0 ? 2 : 3, X = (p) => [p[0] * s, p[1], p[2]];
      // bras : épaule haute, manche, poignet retourné, longue main posée au bout des doigts
      B.set({ part: 'legF', bone: 'Hip' + f, tag: 'coat' });
      B.ball(X([0.175, 1.335, 0.11]), [0.082, 0.07, 0.085], { k: 0.035 });
      B.cone(X(SH), X(EL), 0.056, 0.04, { k: 0.025 });
      B.set({ bone: 'Knee' + f });
      B.cone(X(EL), X(WR), 0.041, 0.036, { k: 0.02 });
      B.tube(X([0.231, 0.36, 0.353]), X([0.2325, 0.275, 0.382]), 0.04, 0.05, { open: 'a', k: 0.006, tag: 'cuff' });
      B.cone(X([0.232, 0.31, 0.37]), X(PM), 0.024, 0.028, { k: 0.01, tag: 'hand' });
      B.ball(X(PM), [0.042, 0.05, 0.026], { rot: [-0.35, 0, 0], k: 0.012, tag: 'hand' });
      for (const d of FING) B.cone(X([PM[0] + d, 0.105, PM[2] + 0.012]), X([PM[0] + d * 1.7, 0.026, PM[2] + 0.07 - Math.abs(d) * 0.4]), 0.0125, 0.0085, { k: 0.006, tag: 'finger' });
      B.cone(X([PM[0] - 0.034, 0.15, PM[2]]), X([PM[0] - 0.066, 0.075, PM[2] + 0.035]), 0.0125, 0.0085, { k: 0.008, tag: 'finger' }); // pouce
      // jambes : pantalon étroit, bottes
      B.set({ part: 'legH', bone: 'Hip' + h, tag: 'leg' });
      B.cone(X(HP), X(KN), 0.062, 0.047, { k: 0.02 });
      B.set({ bone: 'Knee' + h });
      B.cone(X(KN), X(AN), 0.046, 0.034, { k: 0.02 });
      B.tube(X([0.118, 0.27, -0.255]), X([0.12, 0.06, -0.31]), 0.05, 0.042, { open: 'b', k: 0.008, tag: 'boot' });
      B.cone(X([0.12, 0.04, -0.32]), X([0.13, 0.03, -0.17]), 0.04, 0.028, { k: 0.015, tag: 'boot' });
    });
  },

  parts(X) {
    X.both((s) => {
      const f = s > 0 ? 0 : 1;
      X.orb([EYE[0] * s, EYE[1], EYE[2]], 0.0135, { seg: 6, bone: 'Neck', tag: 'eye', mat: 'eye_glow' });
      for (const d of FING) { const x = PM[0] + d * 1.7, z = PM[2] + 0.07 - Math.abs(d) * 0.4; X.tube([[x * s, 0.032, z - 0.004], [(x + d * 0.2) * s, 0.002, z + 0.03]], [0.0075, 0], { seg: 3, bone: 'Knee' + f, tag: 'claw', mat: 'claw_dark' }); }
    });
  },

  paint(c, K) {
    const t = c.tag, x = c.x, y = c.y, z = c.z, ax = Math.abs(x);
    if (t === 'eye') return K.hex(0xff4a36);
    if (t === 'claw') return K.hex(0x2a2420);
    const n = K.fbm(x * 12, y * 12, z * 12, 3), g = 0.92 + 0.16 * K.fbm(x * 60, y * 60, z * 60, 2), dim = (q, k) => [q[0] * k, q[1] * k, q[2] * k];
    if (c.part === 'head' || t === 'hand' || t === 'finger' || t === 'neck') {
      let col = K.mix(K.hex(0xe2d8cd), K.hex(0xb7a9a4), K.sstep(0.4, 0.72, n));
      if (c.part !== 'head') return dim(K.mix(col, K.hex(0x8f7f80), K.sstep(0.09, 0.03, y) * 0.6), g); // bout des doigts grisé
      const peak = 1.525 - K.sstep(0.0, 0.045, ax) * -0.012 - K.sstep(0.02, 0, ax) * 0.028; // front dégagé, cheveux en pointe
      if (t !== 'ear' && t !== 'neck' && (y > peak || (z < 0.425 - (1.5 - y) * 0.35 && y > 1.4))) return dim(K.mix(K.hex(0x19151b), K.hex(0x37303d), K.sstep(0.45, 0.6, K.noise(x * 90, 1, z * 14))), g);
      const sock = Math.hypot((ax - EYE[0]) / 0.03, (y - EYE[1]) / 0.02); if (z > 0.45) col = K.mix(col, K.hex(0x5a2a34), K.sstep(1.5, 0.7, sock) * 0.85); // orbites cernées
      if (z > 0.46 && Math.abs(y - 1.397 - ax * 0.15) < 0.0055 && ax < 0.032) col = K.hex(0x6a1218); // bouche
      if (z > 0.46 && ax > 0.036 && y < 1.42 && y > 1.375) col = K.mix(col, K.hex(0x8b7a80), 0.5); // joues creuses
      return dim(col, g);
    }
    const trim = K.hex(0x8d6f63), wool = K.mix(K.hex(0x2c2433), K.hex(0x43354c), K.sstep(0.35, 0.7, n));
    if (t === 'boot') return dim(K.mix(K.hex(0x231d1f), K.hex(0x3a3032), K.sstep(0.4, 0.7, n)), g);
    if (t === 'leg') return dim(K.mix(K.hex(0x2a2730), K.hex(0x3b3642), n), g);
    if (t === 'collar' && c.ny > 0.6) return K.hex(0x1a1319); // dedans du col, dans l'ombre
    if (t === 'collar' || t === 'cuff') return dim(K.mix(trim, K.hex(0x6e5049), n), g);
    const front = c.nz > 0.15 && y > 0.88 && y < 1.32, open = 0.018 + (y - 0.88) * 0.12; // gilet entre deux revers clairs
    if (front && ax < open) return dim(ax < 0.007 && Math.abs(y * 16 % 1 - 0.5) < 0.14 ? K.hex(0xc9a56a) : K.mix(K.hex(0x7a1a22), K.hex(0x561018), n), g);
    if (front && ax < open + 0.016) return dim(trim, g);
    const hem = t === 'skirt' && ((y < 0.425 && y > 0.385 && z > -0.42) || (z < -0.38 && y < 0.205)); if (hem) return dim(trim, g);
    return dim(wool, g);
  }
};
