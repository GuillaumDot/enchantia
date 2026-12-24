// scripts/beings/species/wyrm.mjs — Wyrm : le grand serpent-dragon. Même assise que l'ancien modèle (cou dressé au-dessus de l'origine, corps
// lové derrière, queue qui revient à gauche), pour que la frappe, l'ondulation et l'accroche au cou restent justes. Sans os : le jeu l'ondule
// par _SEG (0 à la gueule, 1 au bout de la queue ; le cou juste sous la tête tient dans 0,08-0,14, là où le héros s'accroche).
// Corps épais comme un tonneau, écailles en losanges, plaques ventrales, épines dorsales, tête cornue, gueule ouverte.
const KEYS = [ // x, y, z, rayon, _SEG
  [0, 2.2, 0.62, 0.16, 0.04], [0, 2.16, 0.4, 0.185, 0.06], [0, 1.93, 0.2, 0.215, 0.085], [0, 1.58, 0.09, 0.245, 0.115], [0, 1.2, 0.09, 0.28, 0.15], [0.01, 0.82, 0.2, 0.315, 0.19], [0, 0.48, 0.24, 0.335, 0.23],
  [-0.24, 0.335, 0.1, 0.33, 0.275], [-0.6, 0.315, -0.08, 0.31, 0.33], [-0.9, 0.3, -0.4, 0.295, 0.4], [-0.97, 0.285, -0.82, 0.28, 0.46], [-0.82, 0.265, -1.24, 0.262, 0.53], [-0.48, 0.24, -1.58, 0.236, 0.59],
  [0, 0.21, -1.73, 0.206, 0.65], [0.5, 0.178, -1.64, 0.174, 0.715], [0.9, 0.142, -1.36, 0.138, 0.785], [1.13, 0.107, -0.94, 0.103, 0.85], [1.18, 0.075, -0.48, 0.071, 0.91], [1.06, 0.045, -0.04, 0.041, 0.965], [0.86, 0.02, 0.24, 0.014, 1]];
// axe lissé (Catmull-Rom, 3 tronçons par clé) : ni facette dans le corps, ni cassure dans les écailles
const AX = []; for (let i = 0; i + 1 < KEYS.length; i++) for (let k = 0; k < 3; k++) { const t = k / 3, q = [KEYS[Math.max(0, i - 1)], KEYS[i], KEYS[i + 1], KEYS[Math.min(KEYS.length - 1, i + 2)]]; AX.push([0, 1, 2, 3, 4].map((j) => 0.5 * (2 * q[1][j] + (q[2][j] - q[0][j]) * t + (2 * q[0][j] - 5 * q[1][j] + 4 * q[2][j] - q[3][j]) * t * t + (3 * q[1][j] - q[0][j] - 3 * q[2][j] + q[3][j]) * t * t * t))); }
AX.push(KEYS[KEYS.length - 1]);
const L = [0]; for (let i = 1; i < AX.length; i++) L.push(L[i - 1] + Math.hypot(AX[i][0] - AX[i - 1][0], AX[i][1] - AX[i - 1][1], AX[i][2] - AX[i - 1][2]));
const dens = (g) => 9 + 12 * (1 - g), U = [0]; for (let i = 1; i < AX.length; i++) U.push(U[i - 1] + (dens(AX[i - 1][4]) + dens(AX[i][4])) / 2 * (L[i] - L[i - 1])); // rangs d'écailles cumulés le long du corps : elles grandissent vers la queue sans s'étirer
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((a) => a / l); };
const P = {}; // projection sur l'axe : i, f, s (longueur), r, seg, c (point), d (dos), e (côté)
function frame(i, f, out = {}) {
  const a = AX[i], b = AX[i + 1], T = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), w = T[1] * T[1], u = [0, 1 - w, -w];
  const q = u[0] * T[0] + u[1] * T[1] + u[2] * T[2]; out.d = norm([u[0] - T[0] * q, u[1] - T[1] * q, u[2] - T[2] * q]);
  out.e = [T[1] * out.d[2] - T[2] * out.d[1], T[2] * out.d[0] - T[0] * out.d[2], T[0] * out.d[1] - T[1] * out.d[0]]; out.t = T;
  out.c = [0, 1, 2].map((j) => a[j] + (b[j] - a[j]) * f); out.r = a[3] + (b[3] - a[3]) * f; out.seg = a[4] + (b[4] - a[4]) * f; out.s = L[i] + (L[i + 1] - L[i]) * f; out.u = U[i] + (U[i + 1] - U[i]) * f; return out;
}
function proj(x, y, z) {
  let best = 1e9, bi = 0, bf = 0;
  for (let i = 0; i + 1 < AX.length; i++) { const a = AX[i], b = AX[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], f = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz))), r = a[3] + (b[3] - a[3]) * f, d = Math.hypot(x - a[0] - dx * f, y - a[1] - dy * f, z - a[2] - dz * f) - r; if (d < best) { best = d; bi = i; bf = f; } }
  return frame(bi, bf, P);
}
const HEAD = (y, z) => z > 0.58 && y > 1.55;
export default {
  key: 'beast_wyrm', kind: 'wyrm', h: 0.0145, tris: 3900, tex: 1024, mat: 'scales_slate', ao: 0.1, aoK: 0.55, quality: 82,
  mats: { scales_slate: { rough: 0.5 }, bone_crest: { rough: 0.55 }, bone_teeth: { rough: 0.35 }, eye_pale: { rough: 0.12 }, maw_flesh: { rough: 0.4 } },
  body: { k: 0.05, part: 'body', tag: 'body' },
  seg: (x, y, z) => (HEAD(y, z) ? Math.max(0, 0.045 * (1.36 - z) / 0.78) : proj(x, y, z).seg),
  flesh(B) {
    for (let i = 0; i + 1 < AX.length; i++) B.cone(AX[i].slice(0, 3), AX[i + 1].slice(0, 3), AX[i][3], AX[i + 1][3], { k: 0.035, part: AX[i][1] > 0.7 ? 'neck' : 'body' });
    B.set({ part: 'head', tag: 'head' });
    B.ball([0, 2.23, 0.72], [0.185, 0.155, 0.23]); // crâne
    B.cone([0, 2.235, 0.84], [0, 2.135, 1.27], 0.135, 0.07, { s: [1.05, 0.72, 1], tag: 'snout', k: 0.05 }); // mufle
    B.ball([0, 2.15, 1.27], [0.085, 0.06, 0.075], { tag: 'snout', k: 0.04 });
    B.cone([0, 2.05, 0.74], [0, 1.865, 1.17], 0.092, 0.05, { s: [1.12, 0.62, 1], tag: 'jaw', k: 0.04 }); // mâchoire ouverte
    B.both((s) => {
      B.cone([0.115 * s, 2.31, 0.76], [0.075 * s, 2.255, 1.0], 0.052, 0.024, { tag: 'brow', k: 0.035 }); // arcade
      B.ball([0.145 * s, 2.13, 0.72], [0.07, 0.12, 0.13], { tag: 'cheek', k: 0.05 }); // attache de la mâchoire
      B.ball([0.045 * s, 2.195, 1.29], [0.027, 0.024, 0.032], { tag: 'snout', k: 0.02 }); // naseaux
    });
  },
  parts(X) {
    const crest = (o) => ({ tag: 'crest', mat: 'bone_crest', ...o });
    for (let k = 0, s = 0.12; s < L[L.length - 1] - 0.35; k++) { // épines dorsales, hautes sur le cou, basses sur la queue
      let i = 0; while (s > L[i + 1]) i++; const F = frame(i, (s - L[i]) / (L[i + 1] - L[i])), n = F.seg, h = (n < 0.2 ? 0.27 : n < 0.3 ? 0.21 : 0.25 * (1.12 - n)) * (k % 2 ? 0.72 : 1), w = Math.min(0.055, F.r * 0.3), q = (a, b) => [0, 1, 2].map((j) => F.c[j] + F.d[j] * (F.r * 0.86 + a) + F.t[j] * b);
      X.tube([q(0, 0), q(h * 0.55, h * 0.16), q(h, h * 0.55)], [[w * 0.45, w * 1.25], [w * 0.28, w * 0.75], 0], crest({ seg: 4, side: F.e })); s += n < 0.3 ? 0.155 : 0.2;
    }
    X.both((s) => {
      X.tube([[0.1 * s, 2.32, 0.66], [0.17 * s, 2.45, 0.5], [0.215 * s, 2.52, 0.28], [0.2 * s, 2.64, 0.1]], [0.05, 0.04, 0.025, 0], crest({ seg: 6 })); // grandes cornes
      X.tube([[0.15 * s, 2.22, 0.62], [0.27 * s, 2.27, 0.48], [0.34 * s, 2.34, 0.3]], [0.036, 0.024, 0], crest({ seg: 5 }));
      X.tube([[0.165 * s, 2.09, 0.66], [0.27 * s, 2.05, 0.54], [0.33 * s, 2.03, 0.38]], [0.03, 0.019, 0], crest({ seg: 5 })); // piquants de la joue
      X.tube([[0.07 * s, 1.99, 0.86], [0.095 * s, 1.92, 0.78], [0.1 * s, 1.84, 0.68]], [0.02, 0.013, 0], crest({ seg: 4 }));
      X.orb([0.128 * s, 2.262, 0.905], [0.024, 0.027, 0.034], { seg: 7, tag: 'eye', mat: 'eye_pale' });
      const tooth = (a, b, r) => X.tube([a, b], [r, 0], { seg: 4, tag: 'tooth', mat: 'bone_teeth' });
      for (let i = 0; i < 6; i++) { const z = 0.93 + i * 0.066, f = i / 5, big = i === 4 ? 0.125 : 0.05 + 0.025 * (i % 2), y = 2.165 - f * 0.075; tooth([(0.112 - 0.05 * f) * s, y, z], [(0.106 - 0.05 * f) * s, y - big, z - 0.012], big > 0.1 ? 0.018 : 0.012); }
      for (let i = 0; i < 5; i++) { const z = 0.9 + i * 0.066, f = i / 4, big = i === 4 ? 0.1 : 0.045 + 0.022 * (i % 2), y = 2.015 - f * 0.115; tooth([(0.088 - 0.045 * f) * s, y, z], [(0.086 - 0.045 * f) * s, y + big, z - 0.008], big > 0.09 ? 0.015 : 0.011); }
    });
    X.tube([[0, 2.03, 0.86], [0, 2.0, 1.02], [0, 1.985, 1.17], [0, 2.01, 1.3]], [[0.045, 0.018], [0.04, 0.014], [0.028, 0.01], 0], { seg: 6, side: [1, 0, 0], tag: 'tongue', mat: 'maw_flesh' });
  },
  detail: (x, y, z) => (HEAD(y, z) ? 6 : 1),
  paint(c, K) {
    const g = c.tag, { mix, sstep, hex } = K, n = K.fbm(c.x * 9, c.y * 9, c.z * 9, 3), mul = (a, f) => a.map((v) => v * f);
    if (g === 'crest') { const m = K.fbm(c.x * 30, c.y * 30, c.z * 30, 2); return mix(hex(0xa8947a), hex(0x5a4c40), m); }
    if (g === 'tooth') return mix(hex(0xefe6cc), hex(0xb79f74), n);
    if (g === 'tongue') return mix(hex(0xb04a4a), hex(0x7a2c34), n);
    if (g === 'eye') { const a = Math.abs(c.z - 0.909), b = Math.abs(c.y - 2.262); return a < 0.0062 && b < 0.021 ? [0.05, 0.03, 0.02] : mix(hex(0xf2c24a), hex(0xd87a20), Math.min(1, Math.hypot(a, b) / 0.026)); }
    let col = mix(hex(0x46504e), hex(0x6c7a72), n), sc;
    if (HEAD(c.y, c.z)) {
      if ((g === 'snout' && c.ny < -0.5 && c.y < 2.16 && c.z > 0.86) || (g === 'jaw' && c.ny > 0.35 && c.z > 0.8)) return mix(hex(0xa84848), hex(0x5e222a), n);
      { const S = 26, u = c.z * S + c.y * S * 0.6, v = c.x * S, p = ((u + v) % 1 + 1) % 1, q = ((u - v) % 1 + 1) % 1; sc = Math.max(Math.abs(p - 0.5), Math.abs(q - 0.5)); } // mêmes losanges, plus petits sur la tête
      col = mix(col, hex(0x2e3634), sstep(2.24, 2.34, c.y) * 0.5); col = mix(col, hex(0xb9aa84), sstep(2.0, 1.9, c.y) * 0.55 * (g === 'jaw' ? 1 : 0));
      const r = Math.hypot(c.z - 0.909, c.y - 2.262); if (r < 0.055) col = mix(col, hex(0x242a2e), sstep(0.055, 0.035, r) * 0.8);
      if (Math.hypot(c.z - 1.325, c.y - 2.19, (Math.abs(c.x) - 0.05) * 1.2) < 0.017) return [0.1, 0.07, 0.07];
      return mul(col, 1.06 - 0.36 * sstep(0.4, 0.5, sc));
    }
    const F = proj(c.x, c.y, c.z), dx = c.x - F.c[0], dy = c.y - F.c[1], dz = c.z - F.c[2], a = Math.atan2(dx * F.e[0] + dy * F.e[1] + dz * F.e[2], dx * F.d[0] + dy * F.d[1] + dz * F.d[2]), av = Math.abs(a);
    const edge = 2.35 + 0.22 * (K.noise(F.s * 7, 0.3, 0) - 0.5) * 2 + 0.08 * Math.sin(F.s * 23); // bord du ventre irrégulier
    if (av > edge) { const b = (F.s * 11) % 1; return mul(mix(hex(0xb5a684), hex(0x7d7058), n), 0.7 + 0.42 * sstep(0, 0.35, b) - 0.12 * sstep(0.8, 1, b)); } // plaques du ventre
    const N = 6 + 7 * (1 - F.seg), u = F.u, v = (a / Math.PI) * N, p = ((u + v) % 1 + 1) % 1, q = ((u - v) % 1 + 1) % 1; sc = Math.max(Math.abs(p - 0.5), Math.abs(q - 0.5)); // écailles en losanges
    col = mix(col, hex(0x2a3130), sstep(1.0, 0.25, av) * 0.65); col = mix(col, hex(0x9a9474), sstep(1.8, 2.35, av) * 0.5); // dos sombre, flancs clairs
    const band = Math.sin(F.s * 5.2 + 1.3 * n); col = mix(col, hex(0x262c2b), sstep(0.35, 0.8, band) * sstep(2.0, 1.2, av) * 0.5); // larges bandes
    if (av < 0.55 && F.seg > 0.12) col = mix(col, hex(0xb8b090), 0.45 * sstep(0.55, 0.2, av) * (0.55 + 0.45 * sstep(0.3, 0.45, sc))); // plaques claires du dos
    return mul(col, (0.92 + 0.25 * (p + q) / 2) * (1 - 0.5 * sstep(0.38, 0.48, sc)));
  }
};
