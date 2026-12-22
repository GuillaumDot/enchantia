// scripts/beings/species/wolf.mjs — Loup gris adulte, à sa vraie taille : 0,80 m au garrot, 1,25 m du nez à la croupe, queue de 0,40 m
// portée basse. Poitrail profond et étroit, ventre relevé, longues pattes, encolure épaisse à collerette, tête en coin au museau fort.
// Chair fondue os par os (une masse ronde centrée sur chaque articulation : l'épaule et la cuisse restent pleines quand la patte part),
// pièces nettes (oreilles, yeux, truffe, griffes), pelage peint d'après la place sur le corps (selle sombre, dessous clair).
import { quadBones } from '../build.mjs';
import { makeBody } from '../sdf.mjs';

const FX = 0.08, HX = 0.084; // demi-écart des pattes avant / arrière (x)
const FA = 0.32, HA = -0.42; // aplomb du poignet (carpe) et pointe du jarret (z) ; pieds à ±0,35
const FP = [FX, 0.034, FA + 0.034], BP = [HX, 0.032, HA + 0.068]; // centres des pattes avant / arrière
const HO = [0, 0.895, 0.546], HP = 0.14, HS = 1.08, hc = Math.cos(HP), hs = Math.sin(HP); // tête : centre du crâne, museau piqué de 8°, échelle
const hd = (x, y, z) => [x * HS, HO[1] + (y * hc - z * hs) * HS, HO[2] + (y * hs + z * hc) * HS]; // repère de la tête (z vers la truffe, y vers le haut) -> monde
const hr = (r) => (typeof r === 'number' ? r * HS : r.map((v) => v * HS)); // rayon dans le repère de la tête -> monde
const EYE = [0.045, 0.024, 0.088], EYE_R = 0.0115, EYE_D = [0.6, 0.11, 0.79]; // œil dans le repère de la tête, rayon, regard
const NOSE = [0, 0, 0.224], NOSE_R = [0.024, 0.021, 0.019];
const CLAWS = []; // griffes du côté gauche : [pied, pointe, patte 0 avant / 2 arrière]
for (const [P, leg, fz] of [[FP, 0, 0.058], [BP, 2, 0.053]]) for (const dx of [-0.03, -0.01, 0.01, 0.03]) { const m = Math.abs(dx) < 0.02 ? 0.01 : 0; CLAWS.push([[P[0] + dx, 0.022, P[2] + fz + m - 0.012], [P[0] + dx * 1.15, 0.006, P[2] + fz + m + 0.018], leg]); }
const nrm = (v) => { const l = Math.hypot(...v); return v.map((a) => a / l); }, ED = nrm(EYE_D), EA0 = nrm([ED[2], 0, -ED[0]]), EB0 = [ED[1] * EA0[2] - ED[2] * EA0[1], ED[2] * EA0[0] - ED[0] * EA0[2], ED[0] * EA0[1] - ED[1] * EA0[0]];
const EA = EA0.map((a, i) => a * Math.cos(0.42) + EB0[i] * Math.sin(0.42)), EB = EB0.map((b, i) => b * Math.cos(0.42) - EA0[i] * Math.sin(0.42)); // axes de l'amande de l'œil, coin externe relevé
const BODY = { k: 0.045, bone: 'Spine', part: 'body', tag: 'coat' };

function flesh(B) {
  // tronc
  B.ball([0, 0.595, 0.165], [0.123, 0.192, 0.28]); // cage thoracique, profonde et étroite
  B.ball([0, 0.708, 0.24], [0.07, 0.07, 0.15], { k: 0.07 }); // garrot
  B.cone([0, 0.638, 0], [0, 0.648, -0.25], 0.135, 0.122, { s: [0.82, 1, 1] }); // rein, ventre relevé
  B.ball([0, 0.658, -0.32], [0.114, 0.11, 0.125]); // croupe
  B.ball([0, 0.56, 0.38], [0.098, 0.115, 0.085]); // poitrail
  B.ball([0, 0.7, 0.33], [0.088, 0.1, 0.1], { k: 0.06 }); // crinière des épaules
  B.both((s) => B.ball([0.058 * s, 0.66, 0.29], [0.04, 0.1, 0.085], { k: 0.05 })); // omoplates
  // encolure
  B.set({ bone: 'Neck', part: 'head', tag: 'ruff' });
  B.cone([0, 0.66, 0.365], [0, 0.84, 0.485], 0.142, 0.106, { k: 0.08, s: [0.78, 1, 1] }); // encolure fournie
  B.cone([0, 0.745, 0.35], [0, 0.9, 0.47], 0.07, 0.058, { k: 0.06 }); // crinière de la nuque
  B.both((s) => B.ball([0.058 * s, 0.725, 0.405], [0.05, 0.075, 0.065], { k: 0.06 })); // collerette du cou
  // tête, dans son repère
  const R = { rot: [HP, 0, 0] };
  B.ball(hd(0, 0, -0.008), hr([0.08, 0.064, 0.08]), { ...R, tag: 'skull' }); // crâne
  B.ball(hd(0, 0.023, 0.05), hr([0.065, 0.042, 0.05]), { ...R, k: 0.03, tag: 'skull' }); // front
  B.cone(hd(0, -0.012, 0.085), hd(0, -0.015, 0.183), hr(0.056), hr(0.041), { k: 0.035, s: [0.92, 0.84, 1], tag: 'muzzle' }); // chanfrein
  B.cone(hd(0, -0.058, 0), hd(0, -0.05, 0.18), hr(0.04), hr(0.025), { k: 0.02, tag: 'jaw' }); // mâchoire
  B.both((s) => {
    B.ball(hd(0.04 * s, 0.038, 0.066), hr(0.024), { k: 0.02, tag: 'skull' }); // arcade
    B.cone(hd(0.056 * s, -0.02, -0.01), hd(0.036 * s, -0.03, 0.1), hr(0.046), hr(0.03), { k: 0.035, tag: 'cheek' }); // joue, de l'arcade au museau
    B.cone(hd(0.07 * s, -0.04, -0.012), hd(0.107 * s, -0.088, -0.058), hr(0.042), hr(0.016), { k: 0.03, tag: 'cheek' }); // collerette des joues
  });
  B.both((s) => {
    const f = s > 0 ? 0 : 1, h = s > 0 ? 2 : 3;
    B.set({ part: 'legF', bone: 'Hip' + f, tag: 'leg' });
    B.cone([0.07 * s, 0.62, 0.325], [0.082 * s, 0.46, 0.29], 0.088, 0.064, { s: [0.5, 1, 1], k: 0.05, tag: 'arm' }); // bras
    B.ball([0.085 * s, 0.46, 0.262], [0.03, 0.04, 0.04], { k: 0.03 }); // pointe du coude
    B.cone([0.085 * s, 0.45, 0.298], [FX * s, 0.215, FA], 0.066, 0.042, { s: [0.74, 1, 1], k: 0.03 }); // avant-bras
    B.set({ bone: 'Knee' + f });
    B.cone([FX * s, 0.215, FA], [FX * s, 0.08, FA + 0.01], 0.042, 0.037, { s: [0.86, 1, 1], k: 0.02 }); // poignet, métacarpe
    B.ball([FP[0] * s, FP[1], FP[2]], [0.052, 0.034, 0.072], { k: 0.025, tag: 'paw' }); // patte
    B.ball([FP[0] * s, 0.054, FP[2] + 0.016], [0.044, 0.032, 0.042], { k: 0.02, tag: 'paw' }); // doigts cambrés
    B.set({ part: 'legH', bone: 'Hip' + h, tag: 'leg' });
    B.cone([0.06 * s, 0.63, -0.315], [0.082 * s, 0.455, -0.232], 0.122, 0.07, { s: [0.5, 1, 1], k: 0.05, tag: 'arm' }); // cuisse
    B.cone([0.08 * s, 0.45, -0.245], [HX * s, 0.245, HA], 0.074, 0.04, { s: [0.62, 1, 1], k: 0.03 }); // jambe, du grasset au jarret
    B.cone([0.05 * s, 0.6, -0.395], [0.075 * s, 0.45, -0.36], 0.05, 0.034, { k: 0.04, tag: 'arm' }); // culotte
    B.set({ bone: 'Knee' + h });
    B.cone([HX * s, 0.245, HA], [HX * s, 0.075, HA + 0.035], 0.04, 0.035, { s: [0.84, 1, 1], k: 0.02 }); // canon
    B.ball([BP[0] * s, BP[1], BP[2]], [0.048, 0.032, 0.066], { k: 0.025, tag: 'paw' });
    B.ball([BP[0] * s, 0.05, BP[2] + 0.014], [0.041, 0.03, 0.04], { k: 0.02, tag: 'paw' });
  });
  B.set({ part: 'tail', bone: 'Tail', tag: 'tail' });
  B.chain([[0, 0.69, -0.42], [0, 0.63, -0.5], [0, 0.53, -0.585], [0, 0.42, -0.645], [0, 0.375, -0.665]], [0.036, 0.056, 0.07, 0.046, 0.014], { k: 0.04 }); // queue touffue, portée basse
}

// L'atelier ne donne la bonne étiquette qu'au premier texel de chaque triangle d'une pièce nette (build.mjs réécrit c.part) : les pièces
// sont donc reconnues à leur place. Copie privée de la chair : un texel hors de la chair, à la place des oreilles, est une oreille.
let SK = null;
const outside = (x, y, z) => { if (!SK) { SK = makeBody(BODY); flesh(SK); } return SK.dist(x, y, z); };
const onClaw = (ax, y, z) => { for (const [a, b] of CLAWS) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], p = [ax - a[0], y - a[1], z - a[2]], t = Math.max(0, Math.min(1, (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2))); if (Math.hypot(p[0] - d[0] * t, p[1] - d[1] * t, p[2] - d[2] * t) < 0.0075 * (1 - t) + 0.0015) return true; } return false; };
const HEAD = { ruff: 1, skull: 1, cheek: 1, muzzle: 1, jaw: 1 }, LEG = { arm: 1, leg: 1, paw: 1 };

export default {
  key: 'beast_wolf', kind: 'wolf', h: 0.0065, tris: 2900, tex: 512, mat: 'fur', sigma: 0.024,
  body: BODY,
  bones: quadBones({ spine: [0, 0.62, 0], neck: [0, 0.685, 0.36], tail: [0, 0.69, -0.42], front: { hip: [0.08, 0.6, 0.315], knee: [FX, 0.215, FA] }, hind: { hip: [0.07, 0.62, -0.315], knee: [HX, 0.245, HA] } }),
  flesh,

  parts(X) {
    X.both((s) => {
      X.tube([hd(0.052 * s, 0.03, -0.036), hd(0.06 * s, 0.072, -0.042), hd(0.069 * s, 0.11, -0.05), hd(0.075 * s, 0.137, -0.055), hd(0.077 * s, 0.148, -0.057)], [[0.044, 0.028], [0.043, 0.024], [0.03, 0.017], [0.014, 0.009], 0].map(hr), { seg: 8, side: [1, 0, -0.9 * s], bone: 'Neck', tag: 'ear' });
      X.orb(hd(EYE[0] * s, EYE[1], EYE[2]), hr(EYE_R), { seg: 8, bone: 'Neck', tag: 'eye', mat: 'eye_amber' });
      for (const [a, b, leg] of CLAWS) X.tube([[a[0] * s, a[1], a[2]], [b[0] * s, b[1], b[2]]], [0.0075, 0], { seg: 4, bone: 'Knee' + (leg + (s > 0 ? 0 : 1)), tag: 'claw', mat: 'claw_dark' });
    });
    X.orb(hd(...NOSE), hr(NOSE_R), { seg: 8, bone: 'Neck', tag: 'nose', mat: 'nose_dark' });
  },

  detail: (x, y, z) => (z > 0.5 && y > 0.76 ? 3.5 : y < 0.08 ? 2.2 : 1), // plus de triangles pour la tête et les pattes

  paint(c, K) {
    const ax = Math.abs(c.x), sg = c.x < 0 ? -1 : 1, dy = c.y - HO[1], dz = c.z - HO[2], lx = ax / HS, ly = (dy * hc + dz * hs) / HS, lz = (dz * hc - dy * hs) / HS; // repère de la tête
    const ev = [lx - EYE[0], ly - EYE[1], lz - EYE[2]], de = Math.hypot(...ev);
    if (c.tag === 'eye' || de < EYE_R * 1.06) { // œil en amande, incliné : iris ambre, prunelle, paupières sombres
      const u = ev[0] * EA[0] + ev[1] * EA[1] + ev[2] * EA[2], v = ev[0] * EB[0] + ev[1] * EB[1] + ev[2] * EB[2], r = Math.hypot(u, v);
      return (u / 0.0088) ** 2 + (v / 0.0056) ** 2 > 1 ? [0.11, 0.09, 0.07] : r < 0.0035 ? [0.05, 0.04, 0.04] : K.mix(K.hex(0xecb23c), K.hex(0xb97a22), K.sstep(0.0035, 0.009, r));
    }
    if (c.tag === 'nose' || (lx / NOSE_R[0]) ** 2 + ((ly - NOSE[1]) / NOSE_R[1]) ** 2 + ((lz - NOSE[2]) / NOSE_R[2]) ** 2 < 1.15) return Math.abs(lx - 0.009) < 0.005 && Math.abs(ly - NOSE[1] + 0.003) < 0.0045 && lz > NOSE[2] + 0.009 ? [0.03, 0.03, 0.03] : K.mix([0.1, 0.09, 0.09], [0.21, 0.19, 0.19], K.sstep(0.3, 0.9, c.ny)); // narines
    if (c.tag === 'claw' || (c.y < 0.03 && onClaw(ax, c.y, c.z))) return [0.2, 0.18, 0.16];
    const dark = K.hex(0x4c4845), grey = K.hex(0x948d82), buff = K.hex(0xc6a77e), pale = K.hex(0xe6decc), black = K.hex(0x35302d), rust = K.hex(0xb3895c);
    const n = K.fbm(c.x * 24, c.y * 24, c.z * 9, 3), g = K.fbm(c.x * 90, c.y * 90, c.z * 40, 2), m = K.fbm(c.x * 7 + 3, c.y * 7, c.z * 5, 2); // mèches allongées, grain fin, grandes plages
    if (c.tag === 'ear' || (ly > 0.03 && lz < 0.01 && lz > -0.1 && ax > 0.01 && outside(c.x, c.y, c.z) > 0.002)) { // dos fauve à liseré sombre, pavillon clair
      const inner = c.nz * 0.74 + sg * c.nx * 0.67, t = K.sstep(0.05, 0.15, ly);
      const col = inner > 0.3 ? K.mix(K.hex(0xdcc9b2), K.hex(0x7d6558), K.sstep(0.11, 0.04, ly) * 0.85) : K.mix(rust, black, K.sstep(0.5, 1, t) * 0.8);
      return col.map((x) => x * (0.9 + 0.2 * g));
    }
    const up = c.ny, st = K.fbm(c.x * 70, c.y * 70, c.z * 16, 2), fl0 = K.mix(grey, buff, 0.35 + 0.5 * (m - 0.5)); // poils de jarre, teinte des flancs
    // corps : selle sombre (cape sur les épaules), flancs gris fauve grisonnés, dessous crème
    const cape = 0.075 * Math.exp(-(((c.z - 0.2) / 0.17) ** 2)) - 0.02 * K.sstep(-0.1, -0.4, c.z), T = up * 0.55 + (c.y - 0.62 + cape) * 4.2 + (n - 0.5) * 0.6;
    const flank = K.mix(K.mix(grey, buff, 0.3 + 0.5 * (m - 0.5) + 0.25 * K.sstep(0.0, -0.5, T)), dark, 0.35 * K.sstep(0.45, 0.7, st) * K.sstep(-0.45, 0.0, T));
    let col = K.mix(K.mix(pale, flank, K.sstep(-0.65, -0.1, T)), K.mix(K.mix(dark, grey, 0.35 * K.sstep(0.4, 0.75, st)), black, 0.35 * K.sstep(0.8, 1.2, T)), K.sstep(0.05, 0.6, T) * 0.92);
    if (c.tag === 'tail') {
      const t = K.sstep(0.7, 0.37, c.y); // 0 à la racine, 1 au bout
      col = K.mix(K.mix(fl0, pale, 0.5 * K.sstep(0.0, 0.6, c.nz)), dark, K.sstep(0.0, 0.7, -c.nz + (n - 0.5)) * 0.65);
      col = K.mix(col, black, Math.max(K.sstep(0.74, 0.94, t + (n - 0.5) * 0.2), 0.75 * Math.exp(-(((c.y - 0.615) / 0.03) ** 2)) * K.sstep(0.2, 0.7, -c.nz - c.ny * 0.5 + 0.3)));
    } else if (HEAD[c.tag]) {
      const hRef = 0.66 + (c.z - 0.36) * 1.25, T2 = up * 0.6 + (c.y - hRef) * 3.2 + (n - 0.5) * 0.5; // encolure : nuque sombre, gorge claire
      const neck = K.mix(K.mix(pale, K.mix(fl0, dark, 0.3 * K.sstep(0.45, 0.7, st)), K.sstep(-0.75, -0.2, T2)), dark, K.sstep(0.2, 0.75, T2) * 0.88);
      col = K.mix(col, neck, K.sstep(0.03, 0.16, (c.y - 0.665) * 0.8 + (c.z - 0.365) * 0.6));
      // tête : masque crème des joues et du museau, front et chanfrein gris-brun, sourcils clairs, yeux cernés
      const bnd = -0.012 + 0.016 * K.sstep(0.06, 0.11, lz);
      let f = K.mix(pale, K.mix(K.mix(grey, buff, 0.4), dark, 0.2), K.sstep(bnd - 0.012, bnd + 0.012, ly + (n - 0.5) * 0.02));
      f = K.mix(f, dark, 0.8 * K.sstep(0.015, 0.05, ly + (n - 0.5) * 0.02) * K.sstep(0.09, 0.035, lx + (lz - 0.02) * 0.5)); // front, en pointe vers le chanfrein
      f = K.mix(f, K.mix(dark, rust, 0.3), 0.65 * K.sstep(0.07, 0.1, lz) * K.sstep(0.032, 0.012, lx) * K.sstep(bnd, bnd + 0.015, ly)); // chanfrein
      f = K.mix(f, pale, 0.55 * Math.exp(-(((lx - 0.036) / 0.013) ** 2 + ((ly - 0.058) / 0.011) ** 2 + ((lz - 0.07) / 0.026) ** 2))); // sourcils clairs
      f = K.mix(f, K.mix(grey, dark, 0.6), 0.7 * K.sstep(0.085, 0.105, lx + (n - 0.5) * 0.02) * K.sstep(0.03, -0.01, lz)); // pointes grises de la collerette
      f = K.mix(f, black, 0.85 * K.sstep(0.018, 0.013, de)); // tour de l'œil
      const tl = Math.max(0, Math.min(1, (lz - EYE[2]) / 0.05)), td = Math.hypot(lx - (EYE[0] - 0.008 - 0.012 * tl), ly - (EYE[1] - 0.006 - 0.008 * tl), lz - (EYE[2] + 0.05 * tl));
      f = K.mix(f, black, 0.5 * K.sstep(0.007, 0.003, td)); // larmier
      const lip = -0.034 - (0.2 - lz) * 0.13;
      f = K.mix(f, black, 0.8 * K.sstep(0.0045, 0.002, Math.abs(ly - lip)) * K.sstep(0.062, 0.075, lz) * K.sstep(0.212, 0.2, lz)); // babines
      f = K.mix(f, black, 0.6 * K.sstep(0.0035, 0.0012, lx) * K.sstep(0.2, 0.215, lz) * K.sstep(-0.04, -0.034, ly) * K.sstep(-0.005, -0.018, ly)); // sillon sous la truffe
      col = K.mix(col, f, K.sstep(-0.075, -0.02, lz));
    } else {
      col = K.mix(col, pale, 0.6 * K.sstep(0.25, 0.75, c.nz) * K.sstep(0.7, 0.58, c.y) * K.sstep(0.3, 0.4, c.z)); // plastron
      if (LEG[c.tag]) { // pattes fauves, crème en dedans et vers le bas
        const leg = K.mix(K.mix(buff, grey, 0.35), pale, Math.min(1, 0.22 + K.sstep(0.3, 0.05, c.y) * 0.4 + K.sstep(0.25, -0.5, sg * c.nx) * 0.5));
        col = K.mix(col, leg, K.sstep(0.52, 0.38, c.y));
        if (c.z > 0) col = K.mix(col, K.mix(dark, rust, 0.3), 0.3 * K.sstep(0.55, 0.9, c.nz) * K.sstep(0.17, 0.24, c.y) * K.sstep(0.46, 0.38, c.y)); // trait sombre du devant de l'avant-bras
        if (c.tag === 'paw') { const P = c.z > 0 ? FP : BP, dx = ax - P[0], qz = c.z - P[2];
          col = K.mix(col, dark, 0.5 * K.sstep(0.004, 0.0015, Math.min(Math.abs(dx), Math.abs(Math.abs(dx) - 0.02))) * K.sstep(0.005, 0.02, qz)); // doigts
          if (c.ny < -0.55 && ((dx / 0.026) ** 2 + ((qz + 0.016) / 0.022) ** 2 < 1 || (qz > 0.012 && qz < 0.05 && Math.min(Math.abs(Math.abs(dx) - 0.01), Math.abs(Math.abs(dx) - 0.03)) < 0.007))) col = [0.2, 0.17, 0.16]; } // coussinets
      }
    }
    const k = 0.83 + 0.26 * n + 0.12 * (g - 0.5);
    return [col[0] * k, col[1] * k, col[2] * k];
  }
};
