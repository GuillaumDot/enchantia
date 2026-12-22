// scripts/beings/species/sheep.mjs — Brebis adulte en pleine laine, à sa vraie taille : 0,70 m au garrot (laine comprise), 1,15 m du
// nez à la croupe, toison large de 0,52 m. Tonneau de laine bosselé du cou aux jarrets, tête et bas des pattes nus et sombres,
// oreilles à l'horizontale, queue courte pendante, sabots fendus. Chair fondue os par os (les mèches sont des boules fondues sur le
// tronc) ; pièces nettes : oreilles, yeux (os Neck), onglons (bas de patte).
import { quadBones } from '../build.mjs';

const FZ = 0.26, HZ = -0.26, FX = 0.095, HX = 0.1; // sabots avant / arrière (z), écart des pattes (x)
// Repère de la tête : origine au cœur du crâne, u vers le mufle, v vers le sommet du crâne ; tête penchée de TILT sous l'horizontale.
// HS grossit un peu la tête (lisible de loin) sans toucher aux cotes écrites dans son repère.
const P0 = [0, 0.644, 0.515], TILT = 0.62, CT = Math.cos(TILT), ST = Math.sin(TILT), RH = [TILT, 0, 0], HS = 1.07;
const hd = (u, v, x = 0) => [x * HS, P0[1] + (v * CT - u * ST) * HS, P0[2] + (u * CT + v * ST) * HS];
const hr = (r) => (typeof r === 'number' ? r * HS : r.map((v) => v * HS));
const EYE = [0.074, 0.004], FACE = ['skull', 'muzzle', 'jaw', 'cheek', 'brow'];
const RND = (i) => ((Math.imul(i + 1, 0x9e3779b1) >>> 8) % 1000) / 1000; // tirage fixe par mèche
let BODY = null, EX = 0.05, LAST = ''; // chair gardée pour poser les yeux sur la peau ; dernière nappe vue par paint (voir paint)

// Solide à facettes (onglon) : faces = polygones convexes de points [x, y, z] ; sommets non partagés = arêtes vives.
function solid(X, faces, o) {
  const pos = [], tri = [];
  for (const f of faces) { const b = pos.length / 3; for (const p of f) pos.push(...p); for (let i = 1; i + 1 < f.length; i++) tri.push(b, b + i, b + i + 1); }
  return X.add(pos, tri, o);
}
// Point de la peau en partant de o dans la direction d (unitaire) : sert à poser les mèches sur le tronc lisse.
function skin(B, o, d) {
  let a = 0, b = 0.6; for (let i = 0; i < 22; i++) { const t = (a + b) / 2; if (B.dist(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t) < 0) a = t; else b = t; }
  return [o[0] + d[0] * a, o[1] + d[1] * a, o[2] + d[2] * a];
}

export default {
  key: 'beast_sheep', kind: 'sheep', h: 0.0048, tris: 2700, tex: 512, mat: 'wool_fleece', sigma: 0.03,
  mats: { wool_fleece: { rough: 0.95 }, hoof_dark: { rough: 0.5 }, eye_dark: { rough: 0.25 } },
  body: { k: 0.04, bone: 'Spine', part: 'body', tag: 'wool' },
  bones: quadBones({ spine: [0, 0.52, 0], neck: [0, 0.52, 0.26], tail: [0, 0.615, -0.43],
    front: { hip: [0.1, 0.5, FZ], knee: [FX, 0.235, FZ] }, hind: { hip: [0.1, 0.52, HZ - 0.02], knee: [HX, 0.26, HZ - 0.055] } }),

  flesh(B) {
    BODY = B;
    // tronc lisse sous la laine : cage, panse large, croupe
    B.ball([0, 0.485, 0.14], [0.214, 0.172, 0.235], { k: 0.06 });
    B.ball([0, 0.48, -0.08], [0.238, 0.172, 0.24], { k: 0.06 });
    B.ball([0, 0.49, -0.26], [0.216, 0.162, 0.17], { k: 0.06 });
    // mèches : boules posées sur la peau (a = 0 dessus, π dessous) : un rang sur l'échine, un rang sous le ventre, les flancs semés
    // sans alignement, puis la culotte et le poitrail
    const L = [], G1 = 0.7548776662, G2 = 0.5698402910;
    const lump = (o, d, r, out) => { const l = Math.hypot(...d), u = d.map((v) => v / l), p = skin(B, o, u); L.push([p.map((v, i) => v - u[i] * (r - out)), r]); };
    [-0.33, -0.2, -0.07, 0.06, 0.19, 0.3].forEach((z, i) => lump([0, 0.485, z], [0, 1, 0], 0.068 + 0.014 * RND(i + 7), 0.03 + 0.009 * RND(i + 19)));
    [-0.28, -0.13, 0.02, 0.17].forEach((z, i) => lump([0, 0.485, z], [0, -1, 0], 0.064 + 0.014 * RND(i + 11), 0.03 + 0.016 * RND(i + 23)));
    for (let i = 0; i < 20; i++) {
      const z = -0.36 + 0.69 * ((0.5 + i * G1) % 1), a = 0.45 + (Math.PI - 0.9) * ((0.5 + i * G2) % 1), r = 0.058 + 0.024 * RND(i), out = 0.03 + 0.018 * RND(i + 40);
      for (const s of [1, -1]) lump([0, 0.485, z], [Math.sin(a) * s, Math.cos(a), 0], r, out);
    }
    for (const [dx, dy, r, out] of [[0, 0.6, 0.07, 0.028], [0.75, 0.3, 0.08, 0.036], [0.7, -0.45, 0.075, 0.034]]) // culotte
      for (const s of dx ? [1, -1] : [1]) lump([0, 0.49, -0.27], [dx * s, dy, -1], r, out);
    for (const [dx, dy, r, out] of [[0.55, -0.1, 0.08, 0.036], [0, -0.55, 0.085, 0.042], [0.5, -0.75, 0.07, 0.032]]) // poitrail
      for (const s of dx ? [1, -1] : [1]) lump([0, 0.485, 0.15], [dx * s, dy, 1], r, out);
    for (const [c, r] of L) B.ball(c, [r, r * 0.9, r * 1.1], { k: 0.016 });
    B.chain([[0, 0.612, -0.41], [0, 0.535, -0.46], [0, 0.405, -0.464]], [0.03, 0.036, 0.027], { bone: 'Tail', part: 'tail', tag: 'wool', k: 0.02, s: [1.15, 1, 1] }); // queue courte, pendante
    // encolure laineuse, courte, dans le prolongement du dos ; collerette de laine autour de la tête
    B.set({ bone: 'Neck', part: 'head', tag: 'wool' });
    B.cone([0, 0.55, 0.3], [0, 0.598, 0.445], 0.135, 0.092, { k: 0.07, s: [0.85, 1, 1] });
    B.ball(hd(-0.042, 0.026), hr([0.055, 0.03, 0.045]), { rot: RH, k: 0.03 }); // toupet de la nuque
    B.both((s) => B.ball(hd(-0.07, -0.025, 0.05 * s), hr([0.042, 0.06, 0.045]), { rot: RH, k: 0.03 })); // collerette des joues
    B.ball(hd(-0.045, -0.09), hr([0.05, 0.04, 0.05]), { rot: RH, k: 0.03 }); // gorge
    // tête nue : boîte crânienne, front large, chanfrein busqué, bout du nez, mâchoire, joues, pommettes, arcades
    B.ball(hd(-0.005, 0), hr([0.056, 0.052, 0.066]), { rot: RH, tag: 'skull', k: 0.03 });
    B.ball(hd(0.05, 0.022), hr([0.048, 0.027, 0.05]), { rot: RH, tag: 'skull', k: 0.03 }); // front
    B.cone(hd(0.07, -0.002), hd(0.17, -0.014), hr(0.042), hr(0.027), { s: [0.92, 1, 1], tag: 'muzzle', k: 0.03 }); // chanfrein
    B.ball(hd(0.115, 0.012), hr([0.026, 0.022, 0.06]), { rot: RH, tag: 'muzzle', k: 0.03 }); // busquage
    B.ball(hd(0.178, -0.027), hr([0.03, 0.027, 0.028]), { rot: RH, tag: 'muzzle', k: 0.02 }); // bout du nez
    B.cone(hd(0, -0.062), hd(0.165, -0.058), hr(0.028), hr(0.015), { s: [0.85, 1, 1], tag: 'jaw', k: 0.02 }); // mâchoire
    B.both((s) => {
      B.ball(hd(0.02, -0.038, 0.036 * s), hr([0.024, 0.04, 0.045]), { rot: RH, tag: 'cheek', k: 0.028 }); // joue
      B.cone(hd(0.05, -0.012, 0.047 * s), hd(0.125, -0.024, 0.028 * s), hr(0.016), hr(0.011), { tag: 'cheek', k: 0.02 }); // pommette
      B.ball(hd(0.06, 0.012, 0.046 * s), hr([0.021, 0.019, 0.03]), { rot: RH, tag: 'brow', k: 0.02 }); // arcade
      B.ball(hd(0.166, -0.04, 0.017 * s), hr([0.015, 0.015, 0.02]), { rot: RH, tag: 'muzzle', k: 0.015 }); // lèvre
    });
    B.both((s) => {
      const f = s > 0 ? 0 : 1, h = s > 0 ? 2 : 3;
      // antérieur : épaule sous la laine, avant-bras laineux jusqu'au genou, canon nu, boulet, paturon
      B.set({ part: 'legF', bone: 'Hip' + f, tag: 'wool' });
      B.cone([0.125 * s, 0.54, FZ - 0.02], [0.105 * s, 0.39, FZ], 0.1, 0.066, { s: [0.62, 1, 1], k: 0.06, part: 'body' }); // épaule
      B.cone([0.102 * s, 0.4, FZ], [FX * s, 0.248, FZ], 0.058, 0.035, { k: 0.035, tag: 'woolF' }); // avant-bras
      B.set({ bone: 'Knee' + f, tag: 'leg' });
      B.ball([FX * s, 0.235, FZ + 0.003], [0.024, 0.03, 0.026], { k: 0.018 }); // genou
      B.cone([FX * s, 0.235, FZ], [FX * s, 0.085, FZ - 0.008], 0.021, 0.018, { k: 0.02, s: [0.9, 1, 1] }); // canon
      B.ball([FX * s, 0.08, FZ - 0.008], [0.021, 0.024, 0.025], { k: 0.015 }); // boulet
      B.cone([FX * s, 0.08, FZ - 0.006], [FX * s, 0.036, FZ + 0.006], 0.019, 0.02, { k: 0.012 }); // paturon
      // postérieur : cuisse sous la laine, jambe laineuse jusqu'au jarret, canon nu
      B.set({ part: 'legH', bone: 'Hip' + h, tag: 'wool' });
      B.cone([0.118 * s, 0.55, HZ - 0.02], [0.11 * s, 0.39, HZ + 0.05], 0.115, 0.07, { s: [0.6, 1, 1], k: 0.06, part: 'body' }); // cuisse
      B.cone([0.108 * s, 0.4, HZ + 0.045], [HX * s, 0.264, HZ - 0.055], 0.06, 0.034, { k: 0.035, tag: 'woolH' }); // jambe
      B.set({ bone: 'Knee' + h, tag: 'leg' });
      B.ball([HX * s, 0.27, HZ - 0.072], [0.018, 0.027, 0.021], { k: 0.02 }); // pointe du jarret
      B.cone([HX * s, 0.26, HZ - 0.055], [HX * s, 0.088, HZ - 0.016], 0.024, 0.018, { k: 0.02, s: [0.9, 1, 1] }); // canon
      B.ball([HX * s, 0.083, HZ - 0.017], [0.021, 0.024, 0.025], { k: 0.015 }); // boulet
      B.cone([HX * s, 0.083, HZ - 0.015], [HX * s, 0.036, HZ + 0.002], 0.019, 0.02, { k: 0.012 }); // paturon
    });
  },

  parts(X) {
    const B = BODY, e = hd(EYE[0], EYE[1]); let x = 0.12; while (x > 0 && B.dist(x, e[1], e[2]) > 0) x -= 0.001; EX = x - 0.005; // l'œil affleure la peau
    X.both((s) => {
      // oreille : feuille à l'horizontale, plantée sur le côté du crâne au bord de la laine, pavillon tourné vers l'avant et le bas
      const eb = hd(-0.03, 0.006, 0.042 * s), E = (dx, dy, dz) => [eb[0] + dx * s * HS, eb[1] + dy * HS, eb[2] + dz * HS];
      X.tube([E(0, 0, 0), E(0.03, 0.004, -0.004), E(0.066, 0.002, -0.01), E(0.1, -0.006, -0.018), E(0.122, -0.012, -0.024)], [[0.017, 0.013], [0.033, 0.01], [0.036, 0.008], [0.023, 0.006], 0], { seg: 6, side: [0, 0.6, 0.8], bone: 'Neck', tag: 'ear' });
      X.orb([EX * s, e[1], e[2]], hr([0.01, 0.013, 0.016]), { seg: 8, bone: 'Neck', tag: 'eye', mat: 'eye_dark' });
      // sabots fendus : deux onglons à facettes par pied, pointe en avant
      for (const [leg, cx, cz] of [[s > 0 ? 0 : 1, FX, FZ], [s > 0 ? 2 : 3, HX, HZ]]) for (const d of [-1, 1]) {
        const P = (dx, y, dz) => [(cx + d * dx) * s, y, cz + dz];
        const S0 = P(0.002, 0, -0.024), S1 = P(0.022, 0, -0.022), S3 = P(0.023, 0, 0.012), S2 = P(0.007, 0, 0.04), T0 = P(0.002, 0.038, -0.024), T1 = P(0.02, 0.038, -0.022), T3 = P(0.019, 0.042, 0.004), T2 = P(0.006, 0.044, 0.012);
        solid(X, [[S0, S1, S3, S2], [T2, T3, T1, T0], [S1, S0, T0, T1], [S3, S1, T1, T3], [S2, S3, T3, T2], [S0, S2, T2, T0]], { bone: 'Knee' + leg, tag: 'hoof', mat: 'hoof_dark' });
      }
    });
  },

  detail: (x, y, z) => (z > 0.43 && y > 0.48 ? 4 : y < 0.1 ? 2 : 1), // plus de triangles pour la tête et les pieds

  paint(c, K) {
    // build.mjs remplace c.part (n° de nappe) par son nom au premier texel d'un triangle, puis le perd aux suivants : on garde le dernier
    // nom vu, et une pièce nette (nappe « #n:étiquette ») reprend son étiquette au lieu de celle de la chair voisine.
    if (c.part !== undefined) LAST = c.part;
    const part = LAST || '', tag = part[0] === '#' ? part.slice(part.indexOf(':') + 1) : c.tag, ax = Math.abs(c.x);
    const cream = K.hex(0xe8dec7), deep = K.hex(0x91866f), dirt = K.hex(0xb7a88c), light = K.hex(0xf6f0e0), dark = K.hex(0x4a4440), black = K.hex(0x1f1b1a);
    const hu = ((c.z - P0[2]) * CT - (c.y - P0[1]) * ST) / HS, hv = ((c.y - P0[1]) * CT + (c.z - P0[2]) * ST) / HS, hx = ax / HS; // place dans le repère de la tête
    if (tag === 'eye') { const e = hd(EYE[0], EYE[1]), du = (c.z - e[2]) * CT - (c.y - e[1]) * ST, dv = (c.y - e[1]) * CT + (c.z - e[2]) * ST; // iris ambré, pupille en barre horizontale
      return Math.abs(dv) < 0.0038 && Math.abs(du) < 0.01 ? [0.05, 0.04, 0.04] : K.mix(K.hex(0xb08a45), K.hex(0x5a4020), K.sstep(0.006, 0.014, Math.hypot(du, dv))); }
    if (tag === 'hoof') return K.mix([0.2, 0.18, 0.16], [0.12, 0.105, 0.1], K.sstep(0.03, 0.01, c.y));
    const n = K.fbm(c.x * 14, c.y * 14, c.z * 14, 3), g = K.fbm(c.x * 90, c.y * 90, c.z * 90, 2);
    // laine : grosses boucles éclairées par le haut, petites boucles dedans, creux plus sombres ; dessus clair, dessous et bas de toison plus sales
    const wx = c.x * 22 + n * 1.2, wy = c.y * 22, wz = c.z * 22 + n * 1.2, d1 = K.spots(wx, wy, wz), d2 = K.spots(c.x * 64, c.y * 64 + 7, c.z * 64);
    const emb = Math.max(-1, Math.min(1, (K.spots(wx, wy + 0.22, wz) - K.spots(wx, wy - 0.22, wz)) * 2.2));
    const w = Math.max(0, 1 - 0.55 * K.sstep(0.5, 0.95, d1) - 0.25 * K.sstep(0.45, 0.9, d2) + 0.2 * emb);
    let wool = K.mix(deep, cream, Math.min(1, w));
    wool = K.mix(wool, light, 0.4 * K.sstep(0.1, 0.9, c.ny) * Math.min(1, w));
    wool = K.mix(wool, dirt, Math.min(1, 0.45 * K.sstep(0.0, -0.8, c.ny) + 0.5 * K.sstep(0.42, 0.28, c.y)));
    const kw = 0.9 + 0.16 * n + 0.06 * (g - 0.5), kd = 0.85 + 0.3 * n + 0.12 * (g - 0.5);
    const skinCol = K.mix(dark, black, 0.15);
    let col = wool, k = kw, bare = 0; // bare : 1 sur la peau nue (tête, bas des pattes)
    if (tag === 'leg' || tag === 'ear') bare = 1;
    if (tag === 'woolF') bare = K.sstep(0.3, 0.25, c.y + (n - 0.5) * 0.04);
    if (tag === 'woolH') bare = K.sstep(0.325, 0.275, c.y + (n - 0.5) * 0.04);
    if (FACE.includes(tag)) bare = K.sstep(-0.03, -0.006, hu - 0.035 * K.sstep(0.015, 0.045, hv) * 0 + (n - 0.5) * 0.03);
    if (bare > 0) {
      let sk = skinCol;
      if (FACE.includes(tag)) {
        sk = K.mix(sk, K.hex(0x5c544d), 0.5 * K.sstep(0.02, 0.05, hv - 0.1 * hu + 0.005) * K.sstep(0.03, 0.012, ax)); // chanfrein un peu plus clair
        sk = K.mix(sk, K.hex(0x6a5f57), 0.6 * K.sstep(0.15, 0.185, hu)); // bout du nez gris
        const nx = Math.abs(ax - 0.013 - (hv + 0.02) * 0.5), nos = K.sstep(0.006, 0.002, nx) * K.sstep(0.172, 0.182, hu) * K.sstep(-0.045, -0.035, hv) * K.sstep(0.0, -0.01, hv); // naseaux en Y
        const mouth = K.sstep(0.004, 0.0015, Math.abs(hv + 0.047 + 0.02 * K.sstep(0.19, 0.1, hu))) * K.sstep(0.09, 0.12, hu); // fente de la bouche
        sk = K.mix(sk, black, Math.min(1, nos + mouth * 0.8));
        const e = hd(EYE[0], EYE[1]), de = Math.hypot(c.y - e[1], c.z - e[2]); sk = K.mix(sk, K.hex(0x6b5f55), 0.5 * K.sstep(0.03, 0.017, de) * K.sstep(0.03, 0.045, ax)); // tour de l'œil
      }
      if (tag === 'ear') sk = c.ny < -0.2 ? K.mix(sk, K.hex(0x7a6258), 0.6) : sk; // dedans du pavillon rosé
      col = K.mix(wool, sk, bare); k = kw + (kd - kw) * bare;
    }
    return [col[0] * k, col[1] * k, col[2] * k];
  }
};
