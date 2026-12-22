// scripts/beings/species/chicken.mjs — Poule adulte, à sa vraie taille : 0,42 m de haut (crête comprise), 0,40 m du bec au bout de la
// queue, 0,20 m de large. Modèle rigide, sans os : le jeu le déplace d'un bloc. Corps en goutte, dodu, ailes repliées en bosses sur les
// flancs, queue dressée en éventail, petite tête sur un cou court, crête et barbillons rouges, bec court, pattes fines à quatre doigts.
// Chair fondue (tronc, ailes, cuisses, cou, tête, base de la queue) ; pièces nettes fermées : bec, crête, barbillons, yeux, plumes de
// queue, tarses et pieds. Plumage brun-ocre moucheté, poitrine plus claire.
// La peinture reconnaît les pièces nettes à leur place (piece) et non à leur étiquette : l'atelier ne la donne qu'au premier texel.

// Pièce plate fermée (« coussin ») : un pourtour, deux sommets de part et d'autre ; 2 triangles par point du pourtour, 2 nappes de texture.
function slab(X, rim, a, b, o) {
  const pos = [...a, ...b], tri = [], n = rim.length;
  for (const p of rim) pos.push(...p);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri.push(0, 2 + i, 2 + j, 1, 2 + j, 2 + i); }
  return X.add(pos, tri, o);
}
const yz = (x, L) => L.map(([z, y]) => [x, y, z]); // pourtour donné en (z, y) dans le plan x
const rad = (d) => d * Math.PI / 180;

const SK = [0, 0.378, 0.148], SR = [0.0205, 0.0215, 0.026]; // crâne : centre, demi-axes
const ZB = 0.176; // plan où le bec sort de la face
const FX = 0.044, FZ = 0.016, HOCK = 0.09; // pied : écart, avancée ; bas des cuisses
const TR = [0.272, -0.085]; // racine de la queue (y, z)
const TA = [18, 31, 44, 57, 70], TL = [0.121, 0.134, 0.15, 0.156, 0.145]; // plumes de queue : angle sur l'horizontale, longueur
const EYE = (() => { // œil posé sur le crâne : centre, normale (côté gauche), rayon
  const e = [0.003, 0.009], x = SR[0] * Math.sqrt(1 - (e[0] / SR[1]) ** 2 - (e[1] / SR[2]) ** 2), n = [x / SR[0] ** 2, e[0] / SR[1] ** 2, e[1] / SR[2] ** 2], l = Math.hypot(...n);
  return { c: [x, SK[1] + e[0], SK[2] + e[1]], n: n.map((v) => v / l), r: 0.0062 };
})();
const TOES = [[-32, 0.042], [0, 0.056], [36, 0.044], [190, 0.024]]; // doigts : angle depuis l'avant (vers l'extérieur), longueur

// Quelle pièce nette porte ce point ? (les pièces ne recouvrent jamais la chair là où elles se voient)
function piece(c) {
  const ax = Math.abs(c.x);
  if (c.y < HOCK - 0.004) return c.y < 0.014 && (c.y < 0.0035 || Math.hypot(ax - FX, c.z - FZ) > 0.0095) ? 'toe' : 'leg';
  if (Math.hypot(ax - EYE.c[0], c.y - EYE.c[1], c.z - EYE.c[2]) < EYE.r * 1.05) return 'eye';
  if (c.z > ZB && c.y > 0.3595 && c.y < 0.3835 && ax < 0.011) return 'beak';
  if (ax < 0.0078 && c.y > 0.3835 && c.z > 0.105 && c.z < 0.182 && (c.x / SR[0]) ** 2 + ((c.y - SK[1]) / SR[1]) ** 2 + ((c.z - SK[2]) / SR[2]) ** 2 > 1.1) return 'comb';
  if (ax > 0.002 && ax < 0.0115 && c.y < 0.3585 && c.y > 0.328 && c.z > 0.1615) return 'wattle';
  return null;
}

export default {
  key: 'beast_chicken', kind: 'chicken', h: 0.0016, tris: 1400, tex: 256, mat: 'feathers', ao: 0.02, aoK: 0.5,
  mats: { feathers: { rough: 0.9 }, beak_horn: { rough: 0.5 }, comb_crimson: { rough: 0.6 }, leg_horn: { rough: 0.6 }, eye_amber: { rough: 0.25 } },
  body: { k: 0.03, bone: 'Spine', part: 'body', tag: 'body' },

  flesh(B) {
    B.ball([0, 0.2, 0.055], [0.078, 0.08, 0.082], { tag: 'breast' }); // poitrine pleine
    B.ball([0, 0.192, -0.02], [0.086, 0.076, 0.095]); // ventre et flancs
    B.cone([0, 0.235, 0.04], [0, 0.265, -0.075], 0.06, 0.042, { k: 0.05, tag: 'back' }); // dos qui remonte vers la queue
    B.ball([0, 0.205, -0.09], [0.055, 0.05, 0.045], { k: 0.05, tag: 'fluff' }); // duvet du croupion
    B.both((s) => B.cone([0.08 * s, 0.228, 0.055], [0.066 * s, 0.2, -0.085], 0.05, 0.02, { s: [0.34, 1, 1], k: 0.012, tag: 'wing' })); // aile repliée, pointe vers l'arrière
    B.both((s) => B.cone([0.05 * s, 0.16, 0.018], [0.046 * s, HOCK + 0.014, 0.006], 0.036, 0.016, { k: 0.02, tag: 'thigh' })); // cuisse emplumée
    B.set({ part: 'head', tag: 'neck' });
    B.chain([[0, 0.25, 0.085], [0, 0.31, 0.12], [0, 0.357, 0.136]], [0.05, 0.031, 0.022], { k: 0.03 }); // cou, camail
    B.ball(SK, SR, { k: 0.012, tag: 'skull' }); // crâne
    B.cone([0, 0.3745, 0.16], [0, 0.372, 0.172], 0.0135, 0.0085, { k: 0.008, tag: 'skull' }); // face, base du bec
    B.both((s) => B.ball([0.0125 * s, 0.3665, 0.153], [0.0105, 0.011, 0.0125], { k: 0.008, tag: 'skull' })); // joues, oreillons
    B.set({ part: 'tail', tag: 'tail' });
    B.cone([0, TR[0], TR[1]], [0, 0.335, -0.14], 0.03, 0.036, { s: [0.3, 1, 1], k: 0.03 }); // base de la queue, serrée de côté
  },

  parts(X) {
    // bec : deux mandibules à arête
    X.tube([[0, 0.3735, 0.166], [0, 0.372, 0.185], [0, 0.3645, 0.2]], [[0.0092, 0.0068], [0.0066, 0.005], 0], { seg: 4, tag: 'beak', mat: 'beak_horn' });
    X.tube([[0, 0.367, 0.166], [0, 0.3655, 0.194]], [[0.0075, 0.0042], 0], { seg: 4, tag: 'beak', mat: 'beak_horn' });
    // crête simple à quatre dents
    slab(X, yz(0, [[0.174, 0.38], [0.17, 0.402], [0.163, 0.397], [0.157, 0.414], [0.151, 0.406], [0.144, 0.42], [0.137, 0.408], [0.128, 0.416], [0.124, 0.404], [0.112, 0.404], [0.118, 0.388], [0.13, 0.375]]),
      [0.007, 0.38, 0.148], [-0.007, 0.38, 0.148], { tag: 'comb', mat: 'comb_crimson' });
    X.both((s) => {
      // barbillon
      slab(X, yz(0.0065 * s, [[0.17, 0.366], [0.1805, 0.354], [0.1785, 0.34], [0.171, 0.332], [0.164, 0.339], [0.162, 0.353]]), [0.0103 * s, 0.348, 0.171], [0.0027 * s, 0.348, 0.171], { tag: 'wattle', mat: 'comb_crimson' });
      // œil : lentille posée sur le crâne
      const c = [EYE.c[0] * s, EYE.c[1], EYE.c[2]], n = [EYE.n[0] * s, EYE.n[1], EYE.n[2]];
      let u = [-n[2], 0, n[0]]; const ul = Math.hypot(...u); u = u.map((v) => v / ul); const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]], rim = [];
      for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; rim.push([0, 1, 2].map((i) => c[i] - n[i] * 0.001 + (u[i] * Math.cos(a) + v[i] * Math.sin(a)) * EYE.r)); }
      slab(X, rim, c.map((p, i) => p + n[i] * 0.0024), c.map((p, i) => p - n[i] * 0.008), { tag: 'eye', mat: 'eye_amber' });
      // tarse, aplati de côté
      X.tube([[0.046 * s, HOCK + 0.012, 0.004], [FX * s, 0.004, FZ]], [[0.0062, 0.008], [0.0054, 0.007]], { seg: 4, tag: 'leg', mat: 'leg_horn' });
      // pied : étoile de quatre doigts à arête, à plat sur le sol
      const foot = [], pt = (d, r) => [(FX + Math.sin(rad(d)) * r) * s, 0, FZ + Math.cos(rad(d)) * r];
      foot.push(pt(-67, 0.007), pt(...TOES[0]), pt(-16, 0.0075), pt(...TOES[1]), pt(18, 0.0075), pt(...TOES[2]), pt(71, 0.007), pt(150, 0.007), pt(...TOES[3]), pt(230, 0.007));
      slab(X, foot, [FX * s, 0.013, FZ], [FX * s, 0, FZ], { tag: 'toe', mat: 'leg_horn' });
    });
    // plumes de queue : un éventail plat aux bouts dentelés, qui dépasse de la base charnue
    const fan = [[TR[1] + 0.01, TR[0] - 0.012]];
    TA.forEach((d, i) => { const l = i ? (TL[i] + TL[i - 1]) * 0.445 : 0;
      if (i) fan.push([TR[1] - Math.cos(rad(d - 6.5)) * l, TR[0] + Math.sin(rad(d - 6.5)) * l]);
      fan.push([TR[1] - Math.cos(rad(d)) * TL[i], TR[0] + Math.sin(rad(d)) * TL[i]]); });
    fan.push([TR[1] - 0.004, TR[0] + 0.03]);
    slab(X, yz(0, fan), [0.012, 0.335, -0.142], [-0.012, 0.335, -0.142], { tag: 'tailf' });
  },

  detail: (x, y, z) => (y > 0.335 && z > 0.1 ? 5 : 1),

  paint(c, K) {
    const p = piece(c), ax = Math.abs(c.x), g = K.fbm(c.x * 170, c.y * 170, c.z * 170, 2), sh = (col, k) => [col[0] * k, col[1] * k, col[2] * k];
    if (p === 'eye') { // iris ambre, pupille noire
      const n = EYE.n, dx = ax - EYE.c[0], dy = c.y - EYE.c[1], dz = c.z - EYE.c[2], t = dx * n[0] + dy * n[1] + dz * n[2], r = Math.hypot(dx - n[0] * t, dy - n[1] * t, dz - n[2] * t);
      return r < 0.0027 ? [0.06, 0.05, 0.05] : K.mix(K.hex(0xe89a2c), K.hex(0xa5571c), K.sstep(0.0042, 0.006, r));
    }
    if (p === 'beak') { // corne jaune, dessous et commissure plus sombres, bout clair
      let col = K.mix(K.hex(0xcfa24e), K.hex(0xecd49a), K.sstep(0.182, 0.199, c.z));
      col = K.mix(col, K.hex(0x7a5a32), K.sstep(-0.15, -0.7, c.ny) * 0.6 + K.sstep(0.181, ZB, c.z) * 0.35);
      return sh(col, 0.92 + 0.16 * g);
    }
    if (p === 'comb' || p === 'wattle') { // rouge vif, plus sombre à la base, grenu
      const col = K.mix(K.hex(0xb52c33), K.hex(0xe04a44), p === 'comb' ? K.sstep(0.392, 0.416, c.y) : K.sstep(0.362, 0.336, c.y));
      return sh(col, 0.86 + 0.28 * g);
    }
    if (p === 'leg' || p === 'toe') { // corne jaune écailleuse, griffes sombres
      const d = Math.hypot(ax - FX, c.z - FZ), sc = p === 'leg' ? Math.abs(((c.y * 150) % 1) - 0.5) : Math.abs(((d * 150) % 1) - 0.5);
      let col = K.mix(K.hex(0xdcb455), K.hex(0xb88a3c), K.sstep(0.3, 0.45, sc) * 0.7);
      if (p === 'toe') col = K.mix(col, K.hex(0x5c4a38), K.sstep(0.72, 0.86, d / (c.z < FZ - 0.008 ? 0.024 : 0.05)));
      return sh(col, 0.9 + 0.2 * g);
    }
    if (c.tag === 'comb' || c.tag === 'wattle') return K.hex(0xc5353a);
    if (c.tag === 'beak' || c.tag === 'leg' || c.tag === 'toe') return K.hex(0xcfa650);
    if (c.tag === 'eye') return K.hex(0x7a4a24);

    // plumage
    const ochre = K.hex(0xc88f4f), russet = K.hex(0xa56d3c), dark = K.hex(0x59381f), buff = K.hex(0xe6c58f), cream = K.hex(0xf2e0b8), gold = K.hex(0xdfab59);
    const n1 = K.fbm(c.x * 38, c.y * 38, c.z * 38, 3);
    let col = K.mix(ochre, russet, Math.max(0, Math.min(1, K.sstep(0.19, 0.275, c.y) * 0.75 + (n1 - 0.5) * 0.9)));
    const front = K.sstep(0.03, 0.115, c.z) * K.sstep(0.3, 0.225, c.y), under = K.sstep(0.17, 0.118, c.y);
    col = K.mix(col, buff, Math.min(1, front * 0.8 + under * 0.55));
    if (c.tag === 'fluff') col = K.mix(col, cream, 0.35 + 0.3 * K.sstep(0.23, 0.16, c.y));
    if (c.tag === 'thigh') col = K.mix(col, buff, 0.5);
    // plumes en écailles : liseré sombre du côté de la pointe (vers l'arrière et le bas), cœur plus clair, mouchetures
    let fx = -c.ny * -0.45 * c.nx, fy = -0.45 - c.ny * (-0.45 * c.ny - c.nz), fz = -1 - c.nz * (-0.45 * c.ny - c.nz); const d0 = -0.45 * c.ny - c.nz; fx = -d0 * c.nx; fy = -0.45 - d0 * c.ny; fz = -1 - d0 * c.nz;
    const fl = Math.hypot(fx, fy, fz) || 1, S = c.tag === 'wing' ? 50 : 62, qx = c.x * S, qy = c.y * S, qz = c.z * S;
    const F = K.spots(qx, qy, qz), F2 = K.spots(qx + fx / fl * 0.3, qy + fy / fl * 0.3, qz + fz / fl * 0.3), lace = K.sstep(0.36, 0.5, F) * K.sstep(0.02, 0.14, F2 - F);
    const soft = c.tag === 'fluff' ? 0.25 : c.tag === 'thigh' ? 0.4 : 1 - 0.5 * front;
    if (c.tag !== 'neck' && c.tag !== 'skull' && c.tag !== 'tail') {
      col = K.mix(col, cream, K.sstep(0.3, 0.06, F) * 0.22);
      col = K.mix(col, dark, lace * 0.62 * soft);
      if (K.spots(qx * 1.7 + 31.4, qy * 1.7 + 5.2, qz * 1.7 + 9.1) < 0.2 && n1 > 0.42) col = K.mix(col, cream, 0.7);
      if (K.spots(qx * 1.4 + 77.7, qy * 1.4 + 3.3, qz * 1.4 + 51.9) < 0.17) col = K.mix(col, dark, 0.55 * soft);
    }
    if (c.tag === 'wing') { // rémiges : stries le long de l'aile vers la pointe
      const w = K.sstep(0.03, -0.03, c.z), st = Math.abs((((c.y + 0.22 * c.z) * 75) % 1 + 1) % 1 - 0.5);
      col = K.mix(col, russet, 0.3); col = K.mix(col, dark, w * K.sstep(0.32, 0.46, st) * 0.6);
    }
    if (c.tag === 'neck' || c.tag === 'skull') { // camail doré, flammé de brun vers la base
      const al = c.y * 0.87 + c.z * 0.49, pz = c.z * 0.87 - c.y * 0.49, st = K.noise(c.x * 230, pz * 230, al * 42), low = K.sstep(0.36, 0.27, c.y);
      col = K.mix(gold, ochre, low * 0.5 + (n1 - 0.5) * 0.5);
      col = K.mix(col, buff, K.sstep(0.0, 0.03, c.nz) * K.sstep(0.36, 0.3, c.y) * 0.35);
      col = K.mix(col, dark, K.sstep(0.56, 0.72, st) * (0.25 + 0.45 * low));
      // face : peau rouge autour de l'œil, oreillon clair, tour de l'œil sombre
      const de = Math.hypot(ax - EYE.c[0], c.y - EYE.c[1], c.z - EYE.c[2]);
      col = K.mix(col, K.hex(0xcf4a40), K.sstep(0.0155, 0.0105, de) * K.sstep(0.138, 0.15, c.z));
      col = K.mix(col, K.hex(0xcf4a40), K.sstep(0.166, 0.172, c.z) * K.sstep(0.385, 0.378, c.y));
      col = K.mix(col, K.hex(0xf0d8c4), K.sstep(0.0058, 0.0035, Math.hypot(c.y - 0.3655, c.z - 0.1455)) * (ax > 0.012 ? 1 : 0));
      col = K.mix(col, K.hex(0x4a2a1c), K.sstep(EYE.r + 0.0026, EYE.r + 0.0008, de));
    }
    if (c.tag === 'tail' || (ax < 0.014 && c.z < TR[1] - 0.03 && c.y > TR[0])) { // queue sombre, plumes rayonnantes à liseré ocre
      const dy = c.y - TR[0], dz = TR[1] - c.z, ro = Math.hypot(dy, dz), an = Math.atan2(dy, dz) * 180 / Math.PI, sec = Math.abs((((an - 11.5) / 13) % 1 + 1) % 1 - 0.5);
      let tc = K.mix(K.hex(0x4e3524), russet, 0.25 * n1 + K.sstep(0.07, 0.02, ro) * 0.6);
      tc = K.mix(tc, K.hex(0x2e2019), K.sstep(0.34, 0.48, sec) * 0.7);
      tc = K.mix(tc, ochre, K.sstep(0.1, 0.02, sec) * 0.25 + K.sstep(0.118, 0.14, ro) * 0.3);
      col = c.tag === 'tail' ? K.mix(col, tc, K.sstep(0.0, 0.035, ro)) : tc;
    }
    return sh(col, 0.9 + 0.2 * g);
  }
};
