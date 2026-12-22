// scripts/beings/species/crow.mjs — Corneille noire posée, ailes repliées, à sa vraie taille : 0,46 m du bec au bout de la queue, 0,27 m
// de haut. Modèle rigide, sans os : le jeu le déplace d'un bloc. Chair : tronc, ailes, cou, tête ; pièces nettes : bec, queue, pattes.
const FX = 0.024, FZ = 0.012;
export default {
  key: 'ambient_crow', kind: 'crow', h: 0.0017, tris: 520, tex: 256, mat: 'feathers_black', ao: 0.02, aoK: 0.45,
  mats: { feathers_black: { rough: 0.55 }, beak_dark: { rough: 0.4 }, leg_horn: { rough: 0.7 }, eye_black: { rough: 0.15 } },
  body: { k: 0.025, part: 'body', tag: 'body' },
  flesh(B) {
    B.cone([0, 0.158, 0.05], [0, 0.128, -0.085], 0.052, 0.03, { s: [0.95, 1, 1] }); // tronc penché
    B.ball([0, 0.15, 0.045], [0.052, 0.054, 0.062], { tag: 'breast' });
    B.both((s) => B.cone([0.042 * s, 0.17, 0.05], [0.022 * s, 0.122, -0.17], 0.036, 0.009, { s: [0.42, 1, 1], k: 0.01, tag: 'wing' })); // ailes longues
    B.both((s) => B.cone([0.026 * s, 0.112, 0.006], [FX * s, 0.066, FZ - 0.006], 0.024, 0.0095, { k: 0.015, tag: 'thigh' }));
    B.set({ part: 'head', tag: 'head' });
    B.cone([0, 0.183, 0.078], [0, 0.222, 0.105], 0.04, 0.03, { k: 0.03 });
    B.ball([0, 0.236, 0.116], [0.0275, 0.029, 0.034], { k: 0.015 });
    B.cone([0, 0.232, 0.138], [0, 0.23, 0.156], 0.016, 0.0115, { k: 0.01 }); // plumes à la base du bec
  },
  parts(X) {
    X.tube([[0, 0.233, 0.146], [0, 0.234, 0.172], [0, 0.227, 0.194], [0, 0.216, 0.207]], [[0.0088, 0.0082], [0.0072, 0.0078], [0.0042, 0.0048], 0], { seg: 5, tag: 'beak', mat: 'beak_dark' });
    X.tube([[0, 0.224, 0.146], [0, 0.2215, 0.172], [0, 0.2175, 0.194]], [[0.0074, 0.0046], [0.0055, 0.0036], 0], { seg: 4, tag: 'beak', mat: 'beak_dark' });
    X.tube([[0, 0.132, -0.075], [0, 0.112, -0.165], [0, 0.094, -0.242], [0, 0.089, -0.256]], [[0.02, 0.008], [0.03, 0.005], [0.034, 0.004], [0.012, 0.002]], { seg: 6, side: [1, 0, 0], tag: 'tail' }); // queue en coin
    X.both((s) => {
      X.orb([0.0236 * s, 0.241, 0.129], [0.0048, 0.0058, 0.0058], { seg: 5, tag: 'eye', mat: 'eye_black' });
      X.tube([[FX * s, 0.074, FZ - 0.006], [FX * s, 0.006, FZ]], [0.0052, 0.0042], { seg: 4, tag: 'leg', mat: 'leg_horn' });
      for (const [a, l] of [[-28, 0.036], [2, 0.046], [32, 0.036], [180, 0.03]]) { const t = a * Math.PI / 180; X.tube([[FX * s, 0.0055, FZ], [FX * s + Math.sin(t) * l * s, 0.003, FZ + Math.cos(t) * l]], [0.0042, 0.0014], { seg: 3, tag: 'leg', mat: 'leg_horn' }); }
    });
  },
  paint(c, K) {
    const n = K.fbm(c.x * 90, c.y * 90, c.z * 45, 2), g = c.tag;
    if (g === 'eye') return [0.05, 0.04, 0.05];
    if (g === 'beak') return K.mix([0.15, 0.15, 0.16], [0.3, 0.3, 0.32], n * 0.6);
    if (g === 'leg') return [0.17 + 0.1 * n, 0.16 + 0.09 * n, 0.16 + 0.08 * n];
    let col = K.mix([0.135, 0.135, 0.165], [0.235, 0.24, 0.3], n);
    if (g === 'wing' || g === 'tail') { // rémiges : liserés, reflet bleu-violet
      const f = Math.abs((((c.y - 0.55 * (c.z + 0.2)) * 95) % 1 + 1) % 1 - 0.5) * 2;
      col = K.mix(K.mix([0.145, 0.15, 0.2], [0.25, 0.25, 0.33], n), [0.08, 0.08, 0.11], K.sstep(0.78, 0.98, f) * 0.8);
    }
    return col;
  }
};
