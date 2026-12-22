// scripts/beings/species/rat.mjs — Rat brun à quatre pattes, à sa vraie taille : tête et corps 0,22 m, queue 0,19 m posée au sol, 0,09 m
// de haut. Modèle rigide, sans os. Dos rond, museau pointu, oreilles rondes, pieds et queue nus et roses.
export default {
  key: 'ambient_rat', kind: 'rat', h: 0.0013, tris: 560, tex: 256, mat: 'fur_rat', ao: 0.012, aoK: 0.5,
  mats: { fur_rat: { rough: 0.95 }, skin_tail: { rough: 0.7 }, eye_black: { rough: 0.12 } },
  body: { k: 0.018, part: 'body', tag: 'body' },
  flesh(B) {
    B.ball([0, 0.045, -0.02], [0.034, 0.041, 0.05], { tag: 'rump' }); // croupe ronde
    B.cone([0, 0.043, 0.0], [0, 0.04, 0.055], 0.034, 0.025, { s: [0.95, 1, 1] });
    B.both((s) => { B.ball([0.026 * s, 0.026, -0.032], [0.014, 0.022, 0.026], { k: 0.01, tag: 'leg' }); B.cone([0.02 * s, 0.032, 0.052], [0.02 * s, 0.009, 0.064], 0.012, 0.0062, { k: 0.01, tag: 'leg' }); });
    B.set({ part: 'head', tag: 'head' });
    B.ball([0, 0.046, 0.083], [0.0205, 0.02, 0.027]);
    B.cone([0, 0.043, 0.1], [0, 0.036, 0.133], 0.0145, 0.0052, { k: 0.012, tag: 'muzzle' });
  },
  parts(X) {
    X.tube([[0, 0.03, -0.06], [0.004, 0.012, -0.095], [0.018, 0.006, -0.135], [0.03, 0.005, -0.18], [0.022, 0.004, -0.222], [0.004, 0.003, -0.252]], [0.0085, 0.0066, 0.0055, 0.0044, 0.0032, 0.0012], { seg: 5, tag: 'tail', mat: 'skin_tail' });
    X.orb([0, 0.0362, 0.1375], [0.0042, 0.0036, 0.0032], { seg: 4, tag: 'nose', mat: 'skin_tail' });
    X.both((s) => {
      X.tube([[0.013 * s, 0.057, 0.078], [0.0185 * s, 0.069, 0.074], [0.0205 * s, 0.079, 0.072]], [[0.0055, 0.0022], [0.0105, 0.0022], [0.005, 0.0012]], { seg: 6, side: [0.75, 0, 0.66 * s], tag: 'ear', mat: 'skin_tail' });
      X.orb([0.0165 * s, 0.0505, 0.1015], [0.0036, 0.0042, 0.0042], { seg: 5, tag: 'eye', mat: 'eye_black' });
      X.tube([[0.021 * s, 0.0045, 0.058], [0.022 * s, 0.0032, 0.08]], [[0.0062, 0.0042], [0.0042, 0.0018]], { seg: 5, side: [1, 0, 0], tag: 'foot', mat: 'skin_tail' });
      X.tube([[0.03 * s, 0.005, -0.05], [0.034 * s, 0.0035, -0.004]], [[0.007, 0.0046], [0.0052, 0.002]], { seg: 5, side: [1, 0, 0], tag: 'foot', mat: 'skin_tail' });
    });
  },
  paint(c, K) {
    const g = c.tag, n = K.fbm(c.x * 170, c.y * 170, c.z * 80, 3);
    if (g === 'eye') return [0.05, 0.03, 0.03];
    if (g === 'tail') return K.mix(K.hex(0xb98a7c), K.hex(0x8a6258), 0.35 * n + 0.4 * (Math.abs((c.z * 260) % 1) > 0.72 ? 1 : 0));
    if (g === 'ear' || g === 'foot' || g === 'nose') return K.mix(K.hex(0xd0a090), K.hex(0xa87868), n);
    let col = K.mix(K.hex(0x6b5a4a), K.hex(0xa08a70), n);
    col = K.mix(col, K.hex(0x5a4a3e), K.sstep(0.055, 0.08, c.y) * 0.5);
    col = K.mix(col, K.hex(0xc4b6a2), K.sstep(0.036, 0.018, c.y) * 0.75); // ventre pâle
    if (g === 'muzzle') col = K.mix(col, K.hex(0xb09a84), K.sstep(0.115, 0.13, c.z) * 0.6);
    return col;
  }
};
