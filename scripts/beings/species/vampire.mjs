// scripts/beings/species/vampire.mjs — Vampire des cryptes (Z4), lot 6.2 : humanoïde maigre et très voûté, plus la goule repeinte.
// Tête vers 1,5 m, épaules hautes, longs bras dont le bout des doigts touche le sol (bras = Hip0/Knee0 et Hip1/Knee1),
// manteau sombre peint sur le corps, col et bord plus clairs, mains et visage pâles.
// Os : ceux du contrat des bêtes. Knee avant = coude, Knee arrière = genou, Tail = bas du manteau.
import { quadBones } from '../build.mjs';

const SH = [0.19, 1.3, 0.2], EL = [0.215, 0.72, 0.3];
const HP = [0.1, 0.86, -0.3], KN = [0.11, 0.45, -0.26];
const NK = [0, 1.34, 0.26];

export default {
  key: 'beast_vampire', kind: 'vampire', h: 0.006, tris: 3300, tex: 512, mat: 'skin_vampire', sigma: 0.03, ao: 0.06, aoK: 0.55,
  mats: { skin_vampire: { rough: 0.8 }, eye_glow: { rough: 0.3, emissive: [0.85, 0.08, 0.05] }, claw_dark: { rough: 0.45 } },
  body: { k: 0.03, bone: 'Spine', part: 'body', tag: 'cloak' },
  bones: quadBones({ spine: [0, 1.0, -0.05], neck: NK, tail: [0, 0.35, -0.42], front: { hip: SH, knee: EL }, hind: { hip: HP, knee: KN } }),

  flesh(B) {
    // bassin, taille, poitrine voûtée, bosse du dos
    B.ball([0, 0.9, -0.28], [0.12, 0.11, 0.12], { tag: 'pelvis' });
    B.cone([0, 0.9, -0.26], [0, 1.12, -0.1], 0.085, 0.08, { k: 0.04, tag: 'belly' });
    B.ball([0, 1.2, 0.02], [0.14, 0.15, 0.13], { rot: [-0.45, 0, 0], tag: 'chest' });
    B.ball([0, 1.3, -0.14], [0.13, 0.1, 0.12], { tag: 'hunch' }); // bosse de la voûte
    B.both((s) => B.ball([0.17 * s, 1.32, 0.12], [0.065, 0.06, 0.07], { k: 0.035, tag: 'shoulder' }));
    // manteau : dos et flancs, du col jusqu'au-dessus du sol, pans qui tombent
    B.cone([0, 1.36, -0.02], [0, 0.42, -0.2], 0.15, 0.24, { s: [1, 1, 0.8], k: 0.03, tag: 'cloak' });
    B.cone([0, 1.4, 0.12], [0, 1.3, -0.06], 0.13, 0.15, { s: [1.15, 1, 0.9], k: 0.025, tag: 'collar' }); // col dressé
    B.both((s) => B.cone([0.12 * s, 1.2, -0.02], [0.2 * s, 0.5, -0.12], 0.05, 0.07, { k: 0.03, tag: 'cloak' }));
    B.set({ bone: 'Tail', tag: 'hem' });
    B.cone([0, 0.5, -0.2], [0, 0.3, -0.62], 0.2, 0.15, { s: [1, 1, 0.8], k: 0.03 }); // ourlet arrière, relié au manteau
    B.set({ bone: 'Spine', tag: 'cloak' });
    // cou et tête penchée en avant, vers 1,5 m
    B.set({ bone: 'Neck', part: 'head', tag: 'neck' });
    B.cone([0, 1.34, 0.24], [0, 1.42, 0.4], 0.04, 0.036, { k: 0.03 });
    B.ball([0, 1.47, 0.46], [0.075, 0.09, 0.085], { rot: [0.35, 0, 0], k: 0.02, tag: 'skull' });
    B.ball([0, 1.42, 0.52], [0.055, 0.05, 0.05], { k: 0.02, tag: 'face' });
    B.cone([0, 1.41, 0.53], [0, 1.4, 0.58], 0.018, 0.01, { k: 0.01, tag: 'face' }); // nez
    B.ball([0, 1.365, 0.515], [0.045, 0.025, 0.04], { k: 0.015, tag: 'jaw' });
    // bras : épaule -> coude -> poignet, doigts au sol
    B.both((s) => {
      const f = s > 0 ? 0 : 1, X = (p) => [p[0] * s, p[1], p[2]];
      B.set({ part: 'legF', bone: 'Hip' + f, tag: 'arm' });
      B.cone(X(SH), X(EL), 0.04, 0.03, { k: 0.025 });
      B.ball(X(EL), 0.032, { k: 0.02 });
      B.set({ bone: 'Knee' + f });
      B.cone(X(EL), X([0.22, 0.2, 0.4]), 0.03, 0.022, { k: 0.02 });
      B.ball(X([0.22, 0.12, 0.44]), [0.032, 0.06, 0.026], { k: 0.018, tag: 'hand' });
      for (const dx of [-0.02, 0, 0.02]) B.cone(X([0.22 + dx, 0.12, 0.44]), X([0.22 + dx * 1.3, 0.012, 0.5]), 0.011, 0.006, { k: 0.008, tag: 'finger' });
      // jambes
      const h = s > 0 ? 2 : 3;
      B.set({ part: 'legH', bone: 'Hip' + h, tag: 'leg' });
      B.cone(X([0.1, 0.86, -0.3]), X([0.11, 0.45, -0.26]), 0.05, 0.036, { k: 0.03 });
      B.ball(X([0.11, 0.45, -0.26]), 0.038, { k: 0.02 });
      B.set({ bone: 'Knee' + h });
      B.cone(X([0.11, 0.45, -0.26]), X([0.11, 0.06, -0.32]), 0.034, 0.026, { k: 0.022 });
      B.ball(X([0.11, 0.03, -0.27]), [0.038, 0.026, 0.08], { k: 0.018, tag: 'foot' });
    });
  },

  parts(X) {
    X.both((s) => {
      X.orb([0.032 * s, 1.475, 0.525], 0.016, { seg: 6, bone: 'Neck', tag: 'eye', mat: 'eye_glow' });
      const f = s > 0 ? 0 : 1;
      for (const dx of [-0.02, 0, 0.02]) X.tube([[(0.22 + dx * 1.3) * s, 0.02, 0.485], [(0.22 + dx * 1.5) * s, 0.004, 0.535]], [0.005, 0], { seg: 3, bone: 'Knee' + f, tag: 'claw', mat: 'claw_dark' });
    });
  },

  paint(c, K) {
    const t = c.tag, x = c.x, y = c.y, z = c.z;
    if (t === 'eye') return K.hex(0xff4a36);
    if (t === 'claw') return K.hex(0x2a2420);
    const n = K.fbm(x * 12, y * 12, z * 12, 3);
    const pale = K.mix(K.hex(0xd8cfc6), K.hex(0xb9ada6), K.sstep(0.4, 0.7, n));
    if (c.part === 'head' || t === 'hand' || t === 'finger' || t === 'neck') {
      if (t === 'skull' && c.ny > 0.2) return K.mix(K.hex(0x141014), K.hex(0x2a2228), n); // cheveux noirs
      return pale;
    }
    if (t === 'foot' || t === 'leg') return K.mix(K.hex(0x1c1820), K.hex(0x2c2630), n); // pantalon sombre
    const cloth = K.mix(K.hex(0x16121a), K.hex(0x2a2230), n);
    const edge = t === 'collar' || t === 'hem' || (t === 'cloak' && y < 0.5);
    if (edge) return K.mix(K.hex(0x5a4650), K.hex(0x7a6270), n); // col et bord plus clairs
    return cloth;
  }
};
