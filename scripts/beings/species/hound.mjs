// scripts/beings/species/hound.mjs — Chien courant (type foxhound / saint-hubert) adulte, à sa vraie taille : 0,66 m au garrot, 1,05 m du
// nez à la croupe, fouet de 0,35 m porté en sabre. Poitrine profonde, dos droit, longues oreilles tombantes, museau carré à babines.
// Robe tricolore : fauve, manteau noir, poitrail, pieds et bout du fouet blancs, liste en tête.
import { quadBones } from '../build.mjs';

const FZ = 0.28, HZ = -0.3, LX = 0.085, HX = 0.086; // pieds avant / arrière (z), demi-écart des pattes avant / arrière (x)
const EYE = [0.039, 0.806, 0.565], NOSE = [0, 0.784, 0.713];
const HEAD = new Set(['neck', 'throat', 'skull', 'cheek', 'brow', 'muzzle', 'flew', 'jaw', 'nosepad']);
const PAWS = [[0, FZ + 0.025, LX, 0.05, 0.036], [2, HZ + 0.005, HX, 0.048, 0.034]]; // os du côté gauche, centre du pied (z), écart (x), demi-longueur, demi-largeur
// Oreille tombante : anneaux elliptiques horizontaux [centre, demi-largeur, demi-épaisseur, angle] ; l'angle roule le bord avant vers la gorge en descendant.
const EAR = [[[0.048, 0.812, 0.474], 0.018, 0.01, 0], [[0.068, 0.798, 0.467], 0.03, 0.01, 0.05], [[0.078, 0.76, 0.459], 0.04, 0.009, 0.1], [[0.078, 0.71, 0.45], 0.048, 0.008, 0.2],
  [[0.072, 0.66, 0.438], 0.051, 0.008, 0.3], [[0.066, 0.62, 0.44], 0.044, 0.007, 0.36], [[0.062, 0.595, 0.445], 0.03, 0.007, 0.4], [[0.06, 0.582, 0.448], 0.014, 0.006, 0.4]];

function ear(X, s) { // pièce fermée, 8 côtés par anneau
  const seg = 8, pos = [], tri = [], n = EAR.length;
  for (const [c, a, b, th] of EAR) { const ux = -Math.sin(th) * s, uz = Math.cos(th), vx = Math.cos(th) * s, vz = Math.sin(th);
    for (let k = 0; k < seg; k++) { const t = k / seg * Math.PI * 2, p = Math.cos(t) * a, q = Math.sin(t) * b; pos.push(c[0] * s + ux * p + vx * q, c[1], c[2] + uz * p + vz * q); } }
  for (let i = 0; i + 1 < n; i++) for (let k = 0; k < seg; k++) { const a = i * seg + k, b = i * seg + (k + 1) % seg; tri.push(a, b, b + seg, a, b + seg, a + seg); }
  for (let k = 1; k + 1 < seg; k++) tri.push(0, k + 1, k, (n - 1) * seg, (n - 1) * seg + k, (n - 1) * seg + k + 1);
  X.add(pos, tri, { bone: 'Neck', tag: 'ear' });
}

export default {
  key: 'beast_hound', kind: 'hound', h: 0.0052, tris: 2800, tex: 512, mat: 'fur', sigma: 0.03,
  body: { k: 0.045, bone: 'Spine', part: 'body', tag: 'coat' },
  bones: quadBones({ spine: [0, 0.52, 0], neck: [0, 0.565, 0.305], tail: [0, 0.595, -0.305], front: { hip: [LX, 0.48, FZ - 0.005], knee: [LX, 0.185, FZ] }, hind: { hip: [0.08, 0.51, -0.225], knee: [HX, 0.19, HZ - 0.04] } }),

  flesh(B) {
    B.ball([0, 0.487, 0.165], [0.112, 0.15, 0.215]); // cage thoracique, profonde jusqu'au coude
    B.cone([0, 0.57, 0.2], [0, 0.567, -0.22], 0.062, 0.06, { s: [1.1, 1, 1] }); // ligne du dos, droite
    B.cone([0, 0.52, 0.02], [0, 0.54, -0.18], 0.112, 0.085, { s: [0.76, 1, 1] }); // rein, ventre relevé
    B.ball([0, 0.532, -0.235], [0.09, 0.088, 0.09]); // croupe
    B.ball([0, 0.604, 0.215], [0.045, 0.045, 0.09], { k: 0.05 }); // garrot
    B.ball([0, 0.465, 0.332], [0.072, 0.085, 0.052], { tag: 'chest' }); // poitrail
    B.set({ bone: 'Neck', part: 'head' });
    B.cone([0, 0.555, 0.32], [0, 0.66, 0.39], 0.084, 0.066, { k: 0.07, s: [0.8, 1, 1], tag: 'neck' }); // encolure forte à la base
    B.cone([0, 0.66, 0.39], [0, 0.74, 0.445], 0.066, 0.05, { k: 0.04, s: [0.8, 1, 1], tag: 'neck' }); // fine sous la nuque
    B.cone([0, 0.59, 0.405], [0, 0.7, 0.485], 0.04, 0.03, { k: 0.05, s: [0.6, 1, 1], tag: 'throat' }); // fanon léger
    B.ball([0, 0.807, 0.5], [0.064, 0.061, 0.08], { tag: 'skull' }); // crâne bombé
    B.ball([0, 0.83, 0.434], 0.026, { k: 0.03, tag: 'skull' }); // crête occipitale
    B.both((s) => B.ball([0.042 * s, 0.775, 0.52], [0.03, 0.04, 0.05], { k: 0.035, tag: 'cheek' })); // joues
    B.both((s) => B.ball([0.03 * s, 0.828, 0.56], [0.024, 0.017, 0.024], { k: 0.025, tag: 'brow' })); // arcades
    B.both((s) => B.cone([0.013 * s, 0.784, 0.578], [0.013 * s, 0.774, 0.685], 0.028, 0.026, { k: 0.02, tag: 'muzzle' })); // chanfrein large (deux cônes : bout carré)
    B.both((s) => B.cone([0.028 * s, 0.73, 0.6], [0.026 * s, 0.746, 0.68], 0.038, 0.027, { k: 0.02, s: [0.5, 1, 1], tag: 'flew' })); // babines pendantes, plus basses que la mâchoire vers la commissure
    B.cone([0, 0.732, 0.53], [0, 0.732, 0.665], 0.026, 0.017, { k: 0.02, tag: 'jaw' }); // mâchoire
    B.ball([0, 0.778, 0.697], [0.024, 0.022, 0.018], { k: 0.015, tag: 'nosepad' }); // bout du nez
    B.both((s) => B.ball([0.043 * s, 0.806, 0.574], 0.011, { cut: true, k: 0.01 })); // orbites
    B.both((s) => {
      const f = s > 0 ? 0 : 1, h = s > 0 ? 2 : 3;
      B.set({ part: 'body', bone: 'Spine', tag: 'coat' });
      B.ball([0.07 * s, 0.53, FZ], [0.04, 0.095, 0.072], { k: 0.045, rot: [-0.5, 0, 0] }); // épaule (omoplate), tenue par le tronc
      B.set({ part: 'legF', bone: 'Hip' + f, tag: 'leg' });
      B.cone([0.08 * s, 0.47, FZ + 0.015], [LX * s, 0.345, FZ - 0.02], 0.055, 0.045, { s: [0.65, 1, 1], k: 0.05, tag: 'arm' }); // bras
      B.cone([LX * s, 0.345, FZ - 0.017], [LX * s, 0.185, FZ], 0.041, 0.028, { k: 0.03 }); // avant-bras
      B.set({ bone: 'Knee' + f });
      B.cone([LX * s, 0.185, FZ], [LX * s, 0.06, FZ + 0.005], 0.031, 0.026, { k: 0.02 }); // poignet marqué, métacarpe droit
      B.ball([LX * s, 0.03, FZ + 0.025], [0.036, 0.03, 0.05], { k: 0.02, tag: 'paw' }); // pied rond
      B.set({ part: 'legH', bone: 'Hip' + h });
      B.cone([0.062 * s, 0.52, -0.21], [0.082 * s, 0.355, -0.14], 0.095, 0.052, { s: [0.55, 1, 1], k: 0.06, tag: 'thigh' }); // cuisse
      B.cone([0.058 * s, 0.5, -0.255], [0.082 * s, 0.31, -0.265], 0.062, 0.038, { s: [0.6, 1, 1], k: 0.05, tag: 'thigh' }); // fesse, arrière de la cuisse
      B.cone([0.084 * s, 0.355, -0.145], [HX * s, 0.19, HZ - 0.04], 0.046, 0.026, { s: [0.7, 1, 1], k: 0.04 }); // jambe, du grasset au jarret
      B.set({ bone: 'Knee' + h });
      B.cone([HX * s, 0.19, HZ - 0.04], [HX * s, 0.055, HZ - 0.02], 0.027, 0.022, { k: 0.02 }); // canon court, d'aplomb
      B.ball([HX * s, 0.03, HZ + 0.005], [0.034, 0.03, 0.048], { k: 0.02, tag: 'paw' });
    });
    B.set({ part: 'tail', bone: 'Tail', tag: 'tail' });
    B.chain([[0, 0.595, -0.305], [0, 0.607, -0.4], [0, 0.638, -0.49], [0, 0.693, -0.563], [0, 0.765, -0.607]], [0.027, 0.023, 0.019, 0.015, 0.011], { k: 0.03 }); // fouet en sabre
  },

  parts(X) {
    X.both((s) => {
      ear(X, s);
      X.orb([EYE[0] * s, EYE[1], EYE[2]], [0.009, 0.009, 0.0085], { seg: 6, bone: 'Neck', tag: 'eye', mat: 'eye_amber' });
      for (const [leg, cz, x, rz, rx] of PAWS) for (const dx of [-0.021, -0.007, 0.007, 0.021]) { // quatre ongles par pied, plantés au bout des doigts
        const z = cz + rz * Math.sqrt(Math.max(0.1, 0.89 - (dx / rx) ** 2));
        X.tube([[(x + dx) * s, 0.02, z - 0.009], [(x + dx * 1.15) * s, 0.006, z + 0.016]], [0.006, 0], { seg: 4, bone: 'Knee' + (s > 0 ? leg : leg + 1), tag: 'claw', mat: 'claw_dark' });
      }
    });
    X.orb(NOSE, [0.025, 0.02, 0.017], { seg: 8, bone: 'Neck', tag: 'nose', mat: 'nose_dark' });
  },

  detail: (x, y, z) => (z > 0.42 && y > 0.66 ? 4 : y < 0.07 ? 2.2 : 1), // plus de triangles pour la tête et les pieds

  paint(c, K) {
    // build.mjs ne donne la partie et l'étiquette d'une pièce nette qu'au premier texel de chaque triangle : on les garde pour les suivants
    const part = c.part !== undefined ? (c._p = c.part) : c._p, crisp = !!part && part[0] === '#', tag = crisp ? (c.part !== undefined ? (c._t = c.tag) : c._t) : c.tag;
    const ax = Math.abs(c.x), sx = Math.sign(c.x), tan = K.hex(0xc9955c), deep = K.hex(0xa66f3e), pale = K.hex(0xdcb98c), black = K.hex(0x4d4640), white = K.hex(0xe6dfd1), dark = [0.11, 0.095, 0.09], lip = [0.17, 0.14, 0.13];
    if (tag === 'eye') { const d = Math.hypot(ax - EYE[0] - 0.003, c.y - EYE[1], (c.z - EYE[2] - 0.005) * 0.6); return d < 0.004 ? [0.05, 0.04, 0.03] : d < 0.0075 ? K.hex(0x7a4a22) : [0.17, 0.13, 0.11]; }
    if (tag === 'nose') return Math.hypot(ax - 0.01, (c.y - NOSE[1] + 0.003) * 1.3) < 0.0055 && c.z > NOSE[2] + 0.004 ? [0.04, 0.035, 0.035] : [0.13 + 0.05 * c.ny, 0.115 + 0.05 * c.ny, 0.11 + 0.05 * c.ny];
    if (tag === 'claw') return [0.2, 0.18, 0.16];
    const n = K.fbm(c.x * 30, c.y * 30, c.z * 14, 3), g = K.fbm(c.x * 110, c.y * 110, c.z * 60, 2), w = (n - 0.5) * 0.08; // mèches, grain fin, bord tremblé
    let col = K.mix(K.mix(tan, deep, K.sstep(0.45, 0.85, c.ny) * 0.35), pale, K.sstep(0, -0.7, c.ny) * 0.4); // fauve, plus soutenu dessus, plus clair dessous
    if (tag === 'ear') col = c.nx * sx * 0.9 + c.nz * 0.4 < -0.3 ? K.hex(0xb38058) : K.mix(deep, K.hex(0x7d4f2b), K.sstep(0.72, 0.6, c.y) * 0.5);
    else if (tag === 'tail') col = K.mix(K.mix(K.mix(tan, pale, K.sstep(0, -0.6, c.ny) * 0.6), black, K.sstep(-0.2, 0.3, c.ny) * K.sstep(-0.47, -0.4, c.z + w)), white, K.sstep(0.675, 0.705, c.y + w));
    else if (tag === 'leg' || tag === 'paw') col = K.mix(white, K.mix(pale, tan, K.sstep(0.24, 0.34, c.y)), K.sstep(0.2, 0.27, c.y + w * 1.5)); // balzanes
    else if (HEAD.has(tag)) {
      if (tag === 'skull' || tag === 'brow') col = K.mix(col, deep, 0.3);
      if (tag === 'neck' || tag === 'throat') col = K.mix(col, white, K.sstep(0.02, 0.0, ax - 0.03 - (0.7 - c.y) * 0.25 + w) * K.sstep(0.1, 0.4, c.nz - c.ny * 0.5)); // plastron blanc qui monte sous la gorge
      else {
        const blaze = K.sstep(0.004, -0.002, ax - 0.007 - 0.1 * Math.max(0, c.z - 0.6) + w * 0.15) * K.sstep(0.5, 0.54, c.z) * K.sstep(-0.1, 0.3, c.ny + c.nz); // liste en tête
        const lips = K.sstep(0.61, 0.645, c.z + (0.8 - c.y) * 0.45 + w * 0.3); // bout du museau et babines blancs
        col = K.mix(col, white, Math.max(blaze, lips));
        if (tag === 'flew') col = K.mix(col, lip, 0.8 * K.sstep(-0.55, -0.85, c.ny + Math.max(0, c.nz) * 0.7) * K.sstep(0.56, 0.59, c.z)); // lèvre sombre sous la babine
        if (c.nz > 0.5 && c.z > 0.69 && c.y < 0.77 && c.y > 0.735) col = K.mix(col, dark, 0.7 * K.sstep(0.0035, 0.001, ax)); // sillon sous la truffe
        if (tag === 'nosepad') col = K.mix(col, dark, K.sstep(0.766, 0.772, c.y) * K.sstep(0.692, 0.698, c.z));
      }
      col = K.mix(col, dark, 0.85 * K.sstep(0.0145, 0.0105, Math.hypot(ax - EYE[0], c.y - EYE[1], c.z - EYE[2]))); // tour de l'œil
    } else {
      const edge = 0.5 + 0.1 * K.sstep(0.1, 0.3, c.z) + 0.03 * K.sstep(-0.18, -0.36, c.z); // bas du manteau : plus haut sur l'épaule
      const saddle = tag === 'arm' ? 0 : K.sstep(edge - 0.02, edge + 0.02, c.y + w * 0.9 + 0.012 * Math.sin(c.z * 23 + 1)) * K.sstep(0.29, 0.25, c.z - (c.y - 0.6) * 0.6 + w);
      col = K.mix(K.mix(col, deep, Math.min(1, saddle * 4) * 0.5), black, K.sstep(0.25, 0.9, saddle)); // liseré brun, puis noir
      const under = tag === 'coat' || tag === 'chest' ? K.sstep(-0.15, -0.6, c.ny) * K.sstep(0.47, 0.42, c.y) : 0, bib = K.sstep(0.26, 0.31, c.z + w) * K.sstep(0.6, 0.54, c.y + ax * 0.9 + w) * K.sstep(0.115, 0.09, ax);
      const inner = tag === 'thigh' || tag === 'arm' ? K.sstep(-0.25, -0.8, c.nx * sx) * 0.5 : 0; // intérieur des membres clair
      col = K.mix(K.mix(col, pale, inner), white, Math.max(under, bib)); // dessous et poitrail blancs
    }
    if (tag === 'paw') { // doigts, coussinets
      const lx = ax - (c.z > 0 ? LX : HX), fz = c.z - (c.z > 0 ? FZ + 0.025 : HZ + 0.005);
      if (c.ny < -0.55 && c.y < 0.012) col = dark;
      else if (fz > 0.01 && c.y < 0.045) col = K.mix(col, [0.5, 0.45, 0.4], 0.6 * K.sstep(0.0035, 0.001, Math.min(Math.abs(lx), Math.abs(lx - 0.014), Math.abs(lx + 0.014))));
    }
    const k = 0.88 + 0.18 * n + 0.08 * (g - 0.5);
    return [col[0] * k, col[1] * k, col[2] * k];
  }
};
