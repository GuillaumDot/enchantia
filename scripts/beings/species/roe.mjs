// scripts/beings/species/roe.mjs — Chevreuil mâle (brocard) adulte, à sa vraie taille : 0,72 m au garrot, 1,10 m du nez à la croupe
// (tête portée haute), pas de queue visible. Fin, haut sur pattes, croupe un peu plus haute que le garrot, tête courte à truffe noire
// et menton blanc, grandes oreilles, petits bois droits à trois pointes (0,20 m), miroir blanc en rognon. Pelage d'été roux, ventre pâle.
// Chair fondue os par os ; pièces nettes : oreilles, yeux, truffe, bois (liés au cou), sabots fendus (liés au bas de chaque patte).
import { quadBones } from '../build.mjs';

const FZ = 0.31, HZ = -0.31, FX = 0.062, HX = 0.07; // sabots avant / arrière (z), écart des pattes (x)
const EY = 0.933, EZ = 0.558; // œil (hauteur, avancée) ; son x est lu sur la peau
const HEAD = ['skull', 'muzzle', 'jaw', 'cheek', 'brow'];
let BODY = null, EX = 0.04, LAST = ''; // chair gardée pour poser les yeux sur la peau ; dernière nappe vue par paint (voir paint)

// Solide à facettes (sabot) : faces = polygones convexes de points [x, y, z], tous tournés dans le même sens ; sommets non partagés = arêtes vives.
function solid(X, faces, o) {
  const pos = [], tri = [];
  for (const f of faces) { const b = pos.length / 3; for (const p of f) pos.push(...p); for (let i = 1; i + 1 < f.length; i++) tri.push(b, b + i, b + i + 1); }
  return X.add(pos, tri, o);
}

export default {
  key: 'beast_roe', kind: 'roe', h: 0.0045, tris: 2600, tex: 512, mat: 'fur', sigma: 0.024,
  mats: { antler_bone: { rough: 0.7 }, hoof_dark: { rough: 0.5 }, eye_amber: { rough: 0.25 }, nose_dark: { rough: 0.4 } },
  body: { k: 0.04, bone: 'Spine', part: 'body', tag: 'coat' },
  bones: quadBones({ spine: [0, 0.6, 0], neck: [0, 0.64, 0.29], tail: [0, 0.675, -0.405],
    front: { hip: [0.07, 0.57, FZ - 0.02], knee: [FX, 0.262, FZ] }, hind: { hip: [0.07, 0.62, HZ + 0.04], knee: [HX, 0.295, HZ - 0.04] } }),

  flesh(B) {
    BODY = B;
    // tronc : cage profonde, rein relevé, croupe plus haute que le garrot
    B.ball([0, 0.562, 0.15], [0.098, 0.144, 0.195]); // cage thoracique
    B.ball([0, 0.668, 0.19], [0.04, 0.03, 0.09], { k: 0.06 }); // garrot, peu marqué
    B.cone([0, 0.585, 0], [0, 0.626, -0.19], 0.121, 0.1, { s: [0.84, 1, 1] }); // rein, ventre qui remonte
    B.ball([0, 0.628, -0.285], [0.09, 0.11, 0.15]); // croupe
    B.ball([0, 0.545, 0.31], [0.064, 0.085, 0.06], { k: 0.05 }); // poitrail
    B.ball([0, 0.668, -0.416], [0.02, 0.022, 0.018], { bone: 'Tail', tag: 'rump', k: 0.03 }); // moignon de queue, noyé dans le miroir
    // encolure de brocard : large à la base, encore forte sous la tête
    B.set({ bone: 'Neck', part: 'head', tag: 'neck' });
    B.cone([0, 0.612, 0.285], [0, 0.76, 0.382], 0.09, 0.068, { k: 0.095, s: [0.8, 1, 1] });
    B.cone([0, 0.76, 0.382], [0, 0.885, 0.455], 0.068, 0.054, { k: 0.06, s: [0.8, 1, 1] });
    // tête courte : crâne bombé, chanfrein, mâchoire, joues, arcades
    B.ball([0, 0.927, 0.5], [0.045, 0.05, 0.06], { tag: 'skull', k: 0.03 });
    B.cone([0, 0.922, 0.55], [0, 0.89, 0.633], 0.036, 0.025, { s: [0.95, 0.9, 1], tag: 'muzzle', k: 0.025 });
    B.ball([0, 0.95, 0.528], [0.03, 0.022, 0.036], { tag: 'skull', k: 0.025 }); // front bombé
    B.cone([0, 0.892, 0.505], [0, 0.873, 0.627], 0.03, 0.017, { s: [0.85, 1, 1], tag: 'jaw', k: 0.02 });
    B.both((s) => {
      B.ball([0.025 * s, 0.902, 0.51], [0.02, 0.038, 0.04], { tag: 'cheek', k: 0.025 });
      B.ball([0.031 * s, 0.95, 0.547], [0.016, 0.014, 0.024], { tag: 'brow', k: 0.02 });
    });
    B.both((s) => {
      const f = s > 0 ? 0 : 1, h = s > 0 ? 2 : 3;
      // antérieur : épaule plaquée, bras, coude, avant-bras, genou, canon, boulet, paturon
      B.set({ part: 'legF', bone: 'Hip' + f, tag: 'leg' });
      B.cone([0.064 * s, 0.64, 0.21], [0.068 * s, 0.53, 0.315], 0.062, 0.056, { s: [0.5, 1, 1], k: 0.06, tag: 'coat', part: 'body' }); // omoplate
      B.cone([0.068 * s, 0.53, 0.31], [0.066 * s, 0.455, 0.262], 0.052, 0.044, { s: [0.6, 1, 1], k: 0.05, tag: 'coat' }); // bras
      B.ball([0.066 * s, 0.452, 0.243], [0.017, 0.026, 0.024], { k: 0.03, tag: 'coat' }); // pointe du coude
      B.cone([0.066 * s, 0.445, 0.278], [FX * s, 0.262, FZ], 0.045, 0.02, { s: [0.66, 1, 1], k: 0.03 }); // avant-bras
      B.set({ bone: 'Knee' + f });
      B.ball([FX * s, 0.26, FZ + 0.003], [0.019, 0.026, 0.023], { k: 0.015 }); // genou
      B.cone([FX * s, 0.262, FZ], [FX * s, 0.09, FZ - 0.02], 0.019, 0.0145, { k: 0.02, s: [0.85, 1, 1] }); // canon
      B.ball([FX * s, 0.085, FZ - 0.022], [0.016, 0.019, 0.019], { k: 0.015 }); // boulet
      B.cone([FX * s, 0.085, FZ - 0.02], [FX * s, 0.036, FZ - 0.008], 0.0145, 0.013, { k: 0.012, tag: 'pastern' }); // paturon
      // postérieur : cuisse large et plate, fesse, jambe oblique, jarret, canon
      B.set({ part: 'legH', bone: 'Hip' + h });
      B.cone([0.058 * s, 0.63, HZ + 0.02], [0.074 * s, 0.47, HZ + 0.11], 0.1, 0.054, { s: [0.5, 1, 1], k: 0.06, tag: 'coat', part: 'body' }); // cuisse
      B.ball([0.046 * s, 0.592, HZ - 0.045], [0.04, 0.075, 0.06], { k: 0.05, tag: 'coat', part: 'body' }); // fesse
      B.cone([0.074 * s, 0.465, HZ + 0.11], [HX * s, 0.295, HZ - 0.04], 0.046, 0.022, { s: [0.72, 1, 1], k: 0.035 }); // jambe, du grasset au jarret
      B.set({ bone: 'Knee' + h });
      B.ball([HX * s, 0.302, HZ - 0.053], [0.014, 0.02, 0.016], { k: 0.02 }); // pointe du jarret
      B.cone([HX * s, 0.295, HZ - 0.04], [HX * s, 0.09, HZ - 0.03], 0.021, 0.0145, { k: 0.02, s: [0.85, 1, 1] }); // canon
      B.ball([HX * s, 0.085, HZ - 0.032], [0.016, 0.019, 0.019], { k: 0.015 }); // boulet
      B.cone([HX * s, 0.085, HZ - 0.03], [HX * s, 0.036, HZ - 0.009], 0.0145, 0.013, { k: 0.012, tag: 'pastern' }); // paturon
    });
  },

  parts(X) {
    const B = BODY; let x = 0.12; while (x > 0 && B.dist(x, EY, EZ) > 0) x -= 0.001; EX = x - 0.003; // l'œil affleure la peau
    X.both((s) => {
      // oreille : grande feuille ovale, tournée vers l'avant et le dehors
      X.tube([[0.029 * s, 0.942, 0.47], [0.056 * s, 0.988, 0.455], [0.081 * s, 1.027, 0.44], [0.102 * s, 1.061, 0.427], [0.111 * s, 1.076, 0.421]], [[0.016, 0.012], [0.03, 0.009], [0.033, 0.007], [0.021, 0.005], 0], { seg: 6, side: [1, 0, -0.9 * s], bone: 'Neck', tag: 'ear' });
      // œil : grand, sombre, sur le côté de la tête
      X.orb([EX * s, EY, EZ], [0.0095, 0.0135, 0.015], { seg: 6, bone: 'Neck', tag: 'eye', mat: 'eye_amber' });
      // bois : merrain presque droit sur sa meule, andouiller d'œil vers l'avant, fourche du haut (pointe arrière + pointe)
      const A = (pts, r, n) => X.tube(pts.map((p) => [p[0] * s, p[1], p[2]]), r, { seg: n, bone: 'Neck', tag: 'antler', mat: 'antler_bone' });
      A([[0.02, 0.955, 0.49], [0.024, 0.99, 0.486], [0.027, 1.006, 0.484], [0.037, 1.075, 0.474], [0.046, 1.125, 0.462], [0.044, 1.172, 0.47]], [0.013, 0.017, 0.012, 0.0105, 0.0085, 0], 6);
      A([[0.036, 1.066, 0.475], [0.04, 1.104, 0.506], [0.041, 1.128, 0.519]], [0.0085, 0.0058, 0], 4);
      A([[0.045, 1.118, 0.463], [0.05, 1.143, 0.433], [0.051, 1.158, 0.416]], [0.0078, 0.0052, 0], 4);
      // sabots fendus : deux onglons à facettes par pied, pointe en avant
      for (const [leg, cx, cz] of [[s > 0 ? 0 : 1, FX, FZ], [s > 0 ? 2 : 3, HX, HZ]]) for (const d of [-1, 1]) {
        const P = (dx, y, dz) => [(cx + d * dx) * s, y, cz + dz];
        const S0 = P(0.002, 0, -0.02), S1 = P(0.019, 0, -0.018), S3 = P(0.019, 0, 0.004), S2 = P(0.006, 0, 0.03), T0 = P(0.002, 0.034, -0.02), T1 = P(0.0165, 0.034, -0.018), T3 = P(0.016, 0.037, -0.002), T2 = P(0.006, 0.04, 0.005);
        solid(X, [[S0, S1, S3, S2], [T2, T3, T1, T0], [S1, S0, T0, T1], [S3, S1, T1, T3], [S2, S3, T3, T2], [S0, S2, T2, T0]], { bone: 'Knee' + leg, tag: 'hoof', mat: 'hoof_dark' });
      }
    });
    X.orb([0, 0.891, 0.65], [0.02, 0.0175, 0.011], { seg: 6, bone: 'Neck', tag: 'nose', mat: 'nose_dark' });
  },

  detail: (x, y, z) => (z > 0.43 && y > 0.83 ? 4 : y < 0.1 ? 2 : 1), // plus de triangles pour la tête et les pieds

  paint(c, K) {
    // build.mjs remplace c.part (n° de nappe) par son nom au premier texel d'un triangle, puis le perd aux suivants : on garde le dernier
    // nom vu, et une pièce nette (nappe « #n:étiquette ») reprend son étiquette au lieu de celle de la chair voisine.
    if (c.part !== undefined) LAST = c.part;
    const part = LAST || '', tag = part[0] === '#' ? part.slice(part.indexOf(':') + 1) : c.tag, ax = Math.abs(c.x), out = c.nx * Math.sign(c.x); // out : 1 vers le dehors
    const red = K.hex(0xc4763f), back = K.hex(0x9a572b), low = K.hex(0xd6955d), belly = K.hex(0xe8d0a9), white = K.hex(0xe8e1d2), black = K.hex(0x2a2320), grey = K.hex(0xa5846a), tan = K.hex(0xd39a66);
    if (tag === 'eye') { // grand œil sombre : iris brun, pupille large couchée, reflet
      const dy = c.y - EY, dz = c.z - EZ; if (Math.hypot(dz - 0.004, dy - 0.0045) < 0.0028 && out > 0.3) return [0.85, 0.85, 0.82];
      if (Math.hypot(dz / 0.008, dy / 0.006) < 1) return [0.045, 0.036, 0.03];
      return K.mix(K.hex(0x553318), [0.06, 0.048, 0.042], K.sstep(0.009, 0.0125, Math.hypot(dy, dz)));
    }
    if (tag === 'nose') { const nos = Math.hypot(ax - 0.0095, c.y - 0.89) < 0.0045 && c.nz > 0.2; return nos ? [0.035, 0.03, 0.03] : K.mix([0.115, 0.1, 0.1], [0.21, 0.19, 0.19], K.sstep(0.3, 0.9, c.ny)); } // truffe noire, naseaux, luisante dessus
    if (tag === 'hoof') return K.mix([0.13, 0.115, 0.105], [0.27, 0.24, 0.21], K.sstep(0.012, 0.036, c.y)); // corne sombre, plus claire à la couronne
    if (tag === 'antler') { const p = K.fbm(c.x * 300, c.y * 120, c.z * 300, 2); return K.mix(K.mix(K.hex(0x6a4b30), K.hex(0x98774f), p), K.hex(0xe9dfc6), K.sstep(1.09, 1.165, c.y + (c.z > 0.488 ? 0.03 : 0) + (c.z < 0.448 ? 0.02 : 0))); } // perlures brunes, pointes polies
    const n = K.fbm(c.x * 30, c.y * 30, c.z * 12, 3), g = K.fbm(c.x * 110, c.y * 110, c.z * 50, 2), big = K.fbm(c.x * 6 + 3, c.y * 6, c.z * 4, 2), k = 0.85 + 0.25 * n + 0.1 * (g - 0.5);
    if (tag === 'ear') { // dos gris-roux bordé de sombre, pavillon clair au creux sombre
      const t = K.sstep(0.95, 1.07, c.y), f = c.nz * 0.74 + out * 0.67; // f : 1 au creux du pavillon, 0 sur le bord, -1 au dos
      const col = f > 0 ? K.mix(K.mix(K.hex(0x5a4032), black, t * 0.5), K.mix(K.hex(0x8a6248), K.hex(0xe3d5bd), K.sstep(0.05, 0.5, t)), K.sstep(0.3, 0.75, f)) : K.mix(K.mix(grey, red, 0.4), black, K.sstep(0.7, 1, t) * 0.55 + K.sstep(-0.5, 0, f) * 0.4);
      return [col[0] * k, col[1] * k, col[2] * k];
    }
    const nk = K.sstep(0, 0.14, c.y - 0.72 + c.z - 0.22), face = K.sstep(0.43, 0.5, c.z + (c.y - 0.9) * 0.3) * K.sstep(0.8, 0.86, c.y); // nk : 1 sur l'encolure et la tête ; face : 1 sur la tête
    const sh = (c.ny * 0.55 + (K.sstep(0.5, 0.74, c.y) - 0.5) * 0.9) * (1 - nk) - c.nz * 0.7 * nk + (n - 0.5) * 0.5; // 1 sur l'échine (ou la nuque), -1 en bas des flancs (ou sous la gorge)
    let col = K.mix(red, back, K.sstep(0.2, 0.85, sh)); // échine plus sombre
    col = K.mix(col, low, K.sstep(0, -0.6, sh) * 0.7); // bas des flancs plus clair
    col = K.mix(col, back, K.sstep(0.5, 0.75, big) * 0.35); col = K.mix(col, low, K.sstep(0.5, 0.25, big) * 0.3); // grandes plages
    col = K.mix(col, belly, K.sstep(-0.25, -0.8, c.ny + (n - 0.5) * 0.4) * K.sstep(0.68, 0.56, c.y) * 0.85); // dessous pâle
    if (tag === 'leg' || tag === 'pastern') {
      col = K.mix(K.mix(tan, K.mix(red, low, 0.5), K.sstep(0.18, 0.4, c.y)), col, K.sstep(0.38, 0.5, c.y)); // bas de patte fauve clair, fondu dans la robe en haut
      col = K.mix(col, back, K.sstep(0.3, 0.8, c.nz) * K.sstep(0.3, 0.2, c.y) * 0.3); // devant du canon plus soutenu
      if (c.z < 0) col = K.mix(col, K.hex(0x5e4030), K.sstep(0.02, 0.006, Math.hypot((c.y - 0.24) * 0.6, c.z - HZ + 0.04)) * K.sstep(0.1, 0.5, out) * 0.6); // touffe sombre sous le jarret
      col = K.mix(col, black, K.sstep(0.075, 0.04, c.y) * 0.55); // couronne sombre
    }
    col = K.mix(col, belly, K.sstep(-0.15, -0.7, out) * K.sstep(0.56, 0.48, c.y) * K.sstep(0.12, 0.3, c.y) * 0.75); // face interne des pattes claire
    col = K.mix(col, white, K.sstep(-0.15, -0.5, c.nz) * K.sstep(1.08, 0.86, Math.hypot(c.x / 0.092, (c.y - 0.632 + ax * 0.25) / 0.082) + (n - 0.5) * 0.25) * K.sstep(-0.3, -0.35, c.z)); // miroir blanc en rognon
    if (tag === 'neck' || HEAD.includes(tag)) {
      col = K.mix(col, belly, K.sstep(0.3, 0.8, c.nz) * K.sstep(0.74, 0.86, c.y) * (1 - face) * 0.4); // gorge plus claire
      col = K.mix(col, grey, face * 0.45); // face plus grise que le corps
      col = K.mix(col, K.hex(0x76563f), K.sstep(0.3, 0.8, c.ny) * K.sstep(0.595, 0.535, c.z) * face * 0.65); // front sombre
      const mouth = 0.879 + (0.66 - c.z) * 0.06, under = K.sstep(mouth + 0.003, mouth - 0.003, c.y);
      col = K.mix(col, belly, K.sstep(0.907, 0.887, c.y) * K.sstep(0.62, 0.52, c.z) * face * 0.7); // dessous de la joue clair
      col = K.mix(col, white, under * K.sstep(0.575, 0.615, c.z)); // menton blanc
      col = K.mix(col, black, (1 - under) * K.sstep(0.614, 0.631, c.z) * 0.92); // bande noire derrière la truffe
      col = K.mix(col, white, (1 - under) * K.sstep(mouth + 0.016, mouth + 0.008, c.y) * K.sstep(0.59, 0.608, c.z) * K.sstep(0.65, 0.633, c.z) * K.sstep(0.3, 0.6, Math.abs(c.nx))); // tache blanche de la lèvre
      const de = Math.hypot(ax - EX, c.y - EY, c.z - EZ);
      col = K.mix(col, belly, K.sstep(0.034, 0.022, de) * 0.4); col = K.mix(col, black, K.sstep(0.0195, 0.0155, de) * 0.85); // tour de l'œil
    }
    return [col[0] * k, col[1] * k, col[2] * k];
  }
};
