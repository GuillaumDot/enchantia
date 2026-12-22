// scripts/beings/species/eel.mjs — Anguille géante des eaux profondes, à sa taille : 3,40 m, couchée droite le long de Z (gueule vers +Z).
// Sans os : le jeu l'ondule dans un shader par _SEG (0 au museau, 1 au bout de la queue). Corps de plus en plus plat de côté vers la queue,
// nageoire dorsale basse qui contourne la queue et revient sous le ventre, gueule entrouverte aux dents en aiguilles, petits yeux pâles.
const Z0 = 1.7, Z1 = -1.7, Y = 0.152;
const AX = [[1.38, 0.15, 0.135], [1.1, 0.143, 0.142], [0.6, 0.128, 0.14], [0, 0.104, 0.128], [-0.6, 0.074, 0.108], [-1.15, 0.044, 0.08], [-1.5, 0.022, 0.048], [-1.64, 0.012, 0.026]]; // z, demi-largeur, demi-hauteur
const at = (z, j) => { let i = 0; while (i < AX.length - 2 && z < AX[i + 1][0]) i++; const a = AX[i], b = AX[i + 1], f = Math.max(0, Math.min(1, (a[0] - z) / (a[0] - b[0]))); return a[j] + (b[j] - a[j]) * f; };
function ribbon(X, st, o) { // lame fermée à section en triangle : stations { b: base, t: crête }
  const pos = [], tri = [], n = st.length;
  for (const { b, t } of st) pos.push(-0.011, b[0], b[1], 0.011, b[0], b[1], 0, t[0], t[1]);
  for (let i = 0; i + 1 < n; i++) for (let k = 0; k < 3; k++) { const a = i * 3 + k, a1 = i * 3 + (k + 1) % 3; tri.push(a, a1, a1 + 3, a, a1 + 3, a + 3); }
  tri.push(0, 2, 1, (n - 1) * 3, (n - 1) * 3 + 1, (n - 1) * 3 + 2);
  X.add(pos, tri, o);
}
export default {
  key: 'beast_eel', kind: 'eel', h: 0.0105, tris: 1900, tex: 512, mat: 'skin_abyss', ao: 0.05, aoK: 0.5,
  mats: { skin_abyss: { rough: 0.35 }, fin_dark: { rough: 0.5 }, eye_pale: { rough: 0.15 }, bone_teeth: { rough: 0.4 } },
  body: { k: 0.05, part: 'body', tag: 'body' },
  seg: (x, y, z) => (Z0 - z) / (Z0 - Z1),
  flesh(B) {
    for (let i = 0; i + 1 < AX.length; i++) { const a = AX[i], b = AX[i + 1]; B.cone([0, Y, a[0]], [0, Y, b[0]], a[2], b[2], { s: [(a[1] / a[2] + b[1] / b[2]) / 2, 1, 1], k: 0.04 }); }
    B.set({ part: 'head', tag: 'head' });
    B.ball([0, 0.17, 1.36], [0.135, 0.115, 0.2]); // crâne
    B.cone([0, 0.19, 1.42], [0, 0.172, 1.63], 0.092, 0.05, { s: [1.15, 0.72, 1], tag: 'snout' }); // mâchoire du haut
    B.cone([0, 0.098, 1.36], [0, 0.062, 1.6], 0.078, 0.04, { s: [1.15, 0.6, 1], k: 0.03, tag: 'jaw' }); // mâchoire du bas, entrouverte
    B.both((s) => { B.ball([0.1 * s, 0.135, 1.24], [0.055, 0.08, 0.1], { tag: 'cheek' }); B.ball([0.06 * s, 0.232, 1.44], [0.036, 0.026, 0.05], { k: 0.03, tag: 'brow' }); B.cone([0.03 * s, 0.205, 1.62], [0.034 * s, 0.222, 1.655], 0.014, 0.009, { k: 0.01, tag: 'snout' }); });
  },
  parts(X) {
    const D = [], V = [];
    for (let i = 0; i <= 13; i++) { const z = 0.85 - i / 13 * 2.42, h = 0.075 * Math.min(1, i / 3 + 0.1) * (0.9 + 0.2 * (i % 2)); D.push({ b: [Y + at(z, 2) * 0.9, z], t: [Y + at(z, 2) + h, z - 0.03] }); }
    D.push({ b: [Y, -1.63], t: [Y + 0.004, -1.7] });
    ribbon(X, D, { tag: 'fin', mat: 'fin_dark' });
    for (let i = 0; i <= 8; i++) { const z = -0.35 - i / 8 * 1.2, h = 0.06 * Math.min(1, i / 2 + 0.1) * (0.9 + 0.2 * (i % 2)); V.push({ b: [Y - at(z, 2) * 0.9, z], t: [Math.max(0.012, Y - at(z, 2) - h), z - 0.03] }); }
    V.push({ b: [Y - 0.004, -1.63], t: [Y - 0.006, -1.7] });
    ribbon(X, V, { tag: 'fin', mat: 'fin_dark' });
    X.both((s) => {
      X.tube([[0.115 * s, 0.12, 1.12], [0.2 * s, 0.105, 1.04], [0.262 * s, 0.09, 0.93]], [[0.03, 0.01], [0.062, 0.007], [0.022, 0.002]], { seg: 6, side: [0.3 * s, 0, 1], tag: 'fin', mat: 'fin_dark' });
      X.orb([0.088 * s, 0.212, 1.475], [0.017, 0.021, 0.021], { seg: 6, tag: 'eye', mat: 'eye_pale' });
      for (let i = 0; i < 6; i++) { const z = 1.45 + i * 0.036, x = (0.088 - i * 0.0085) * s, l = 0.042 + 0.018 * (i % 2);
        X.tube([[x, 0.158 - 0.001 * i, z], [x * 0.96, 0.158 - l, z + 0.006]], [0.0068, 0], { seg: 3, tag: 'tooth', mat: 'bone_teeth' });
        if (i < 5) X.tube([[x * 0.86, 0.086 - 0.004 * i, z + 0.012], [x * 0.84, 0.086 + l * 0.85, z + 0.02]], [0.006, 0], { seg: 3, tag: 'tooth', mat: 'bone_teeth' }); }
    });
  },
  detail: (x, y, z) => (z > 1.2 ? 5 : 1),
  paint(c, K) {
    const g = c.tag, n = K.fbm(c.x * 18, c.y * 18, c.z * 7, 3);
    if (g === 'tooth') return K.mix(K.hex(0xe8dfc4), K.hex(0xb8a27a), n * 0.6);
    if (g === 'eye') return Math.hypot(c.y - 0.212, c.z - 1.477) < 0.0068 ? [0.05, 0.05, 0.06] : K.hex(0xd9dcb4);
    if (g === 'fin') { const r = Math.abs((c.z * 34 + c.y * 22) % 1); return K.mix(K.hex(0x3c4638), K.hex(0x66705a), 0.5 * n + (r > 0.7 ? 0.4 : 0)); }
    const v = (c.y - Y) / at(c.z, 2); // -1 ventre, 1 dos
    let col = K.mix(K.hex(0x4a5644), K.hex(0x6f7a58), n);
    const sp = K.fbm(c.x * 26 + 7, c.y * 26, c.z * 12, 3); col = K.mix(col, K.hex(0x2c342c), K.sstep(0.55, 0.68, sp) * 0.75); // marbrures
    col = K.mix(col, K.hex(0xc9bf8c), K.sstep(-0.25, -0.8, v + (n - 0.5) * 0.35)); // ventre jaunâtre
    if (Math.abs(v - 0.08) < 0.05 && c.z < 1.1) col = K.mix(col, K.hex(0x9aa07a), Math.abs((c.z * 22) % 1) > 0.45 ? 0.55 : 0.1); // ligne latérale
    if (c.z > 1.4 && ((g === 'snout' && c.ny < -0.45) || (g === 'jaw' && c.ny > 0.45))) col = K.mix(K.hex(0x9a4a48), K.hex(0x6a2a30), n); // gueule
    return col;
  }
};
