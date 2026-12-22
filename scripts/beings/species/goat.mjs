// scripts/beings/species/goat.mjs — Chèvre domestique adulte, à sa vraie taille : 0,72 m au garrot, 1,15 m du nez à la croupe.
// Bête anguleuse et osseuse : dos droit, hanches saillantes, croupe en pente, panse large, encolure mince, pattes sèches aux genoux
// noueux. Tête en coin au chanfrein droit, yeux d'ambre à pupille couchée, barbiche, oreilles à l'horizontale, cornes en sabre
// vers l'arrière (0,25 m), petite queue dressée, petit pis. Robe blanche à plaques fauves et sombres.
// Chair fondue os par os ; pièces nettes : cornes, oreilles, yeux, barbiche (liés au cou), onglons fendus (liés au bas de chaque patte).
import { quadBones } from '../build.mjs';

const FZ = 0.31, HZ = -0.31, FX = 0.068, HX = 0.078; // sabots avant / arrière (z), écart des pattes (x)
const OY = 0.905, OZ = 0.49, TH = 0.6, SN = Math.sin(TH), CS = Math.cos(TH); // arrière du crâne, pente de la tête (museau vers le bas)
const hd = (u, v, x = 0) => [x, OY - SN * u + CS * v, OZ + CS * u + SN * v]; // repère de la tête : u le long du chanfrein (0 nuque -> NU nez), v vers le front
const hw = (L) => L.map((p) => [p[0], p[1] + OY, p[2] + OZ]); // points donnés depuis l'arrière du crâne
const NU = 0.212, EYE = hd(0.092, 0.014); // bout du nez (u) ; œil (hauteur, avancée) : son x est lu sur la peau
const HORN = hw([[0.022, 0.005, 0.047], [0.026, 0.048, 0.038], [0.032, 0.092, 0.015], [0.04, 0.126, -0.019], [0.05, 0.146, -0.06], [0.06, 0.152, -0.1], [0.068, 0.146, -0.133]]); // corne gauche, du pied à la pointe
const EAR = hw([[0.035, -0.013, 0.023], [0.068, -0.004, 0.011], [0.103, -0.004, -0.001], [0.135, -0.013, -0.011], [0.158, -0.024, -0.018]]); // oreille gauche
const CH = hd(NU - 0.05, -0.04), BEARD = [[0, CH[1] + 0.012, CH[2]], [0, CH[1] - 0.022, CH[2] - 0.01], [0, CH[1] - 0.06, CH[2] - 0.014], [0, CH[1] - 0.088, CH[2] - 0.008], [0, CH[1] - 0.105, CH[2] + 0.002]]; // barbiche
// plaques de la robe : [x, y, z, rx, ry, rz] ; gauche = +x
const TAN = [[0, OY - 0.03, OZ + 0.005, 0.13, 0.14, 0.13], [0.1, 0.66, 0.12, 0.12, 0.1, 0.2], [0.12, 0.55, 0, 0.1, 0.13, 0.1], [-0.12, 0.55, 0.12, 0.1, 0.16, 0.12], [-0.1, 0.5, -0.33, 0.07, 0.13, 0.09], [-0.05, 0.7, -0.33, 0.08, 0.06, 0.1], [0.068, 0.25, 0.31, 0.03, 0.05, 0.03]];
const DARK = [[0.1, 0.62, -0.3, 0.1, 0.1, 0.12], [0.09, 0.5, -0.36, 0.06, 0.1, 0.06], [0.09, 0.45, 0.3, 0.05, 0.07, 0.05], [-0.06, 0.68, -0.1, 0.11, 0.09, 0.14], [-0.078, 0.27, -0.36, 0.03, 0.07, 0.03]];
const blob = (L, c) => { let m = 9; for (const p of L) { const d = Math.hypot((c.x - p[0]) / p[3], (c.y - p[1]) / p[4], (c.z - p[2]) / p[5]); if (d < m) m = d; } return m; };
const HEAD = ['skull', 'muzzle', 'jaw', 'cheek', 'brow'];
let BODY = null, EX = 0.04, LAST = ''; // chair gardée pour poser les yeux sur la peau ; dernière nappe vue par paint (voir paint)

// Solide à facettes (onglon) : faces = polygones convexes de points [x, y, z] ; sommets non partagés = arêtes vives.
function solid(X, faces, o) {
  const pos = [], tri = [];
  for (const f of faces) { const b = pos.length / 3; for (const p of f) pos.push(...p); for (let i = 1; i + 1 < f.length; i++) tri.push(b, b + i, b + i + 1); }
  return X.add(pos, tri, o);
}

export default {
  key: 'beast_goat', kind: 'goat', h: 0.0046, tris: 2700, tex: 512, mat: 'hide_coat', sigma: 0.024,
  mats: { horn_bone: { rough: 0.6 }, hoof_dark: { rough: 0.5 }, eye_amber: { rough: 0.25 } },
  body: { k: 0.04, bone: 'Spine', part: 'body', tag: 'coat' },
  bones: quadBones({ spine: [0, 0.58, 0], neck: [0, 0.62, 0.33], tail: [0, 0.672, -0.4],
    front: { hip: [0.075, 0.555, FZ - 0.02], knee: [FX, 0.245, FZ] }, hind: { hip: [0.08, 0.6, HZ + 0.03], knee: [HX, 0.285, HZ - 0.05] } }),

  flesh(B) {
    BODY = B;
    // tronc : cage profonde et plate, panse large qui descend vers l'arrière, échine droite en arête, bassin anguleux
    B.ball([0, 0.548, 0.155], [0.1, 0.153, 0.19]); // cage thoracique
    B.ball([0, 0.518, -0.075], [0.133, 0.166, 0.2]); // panse
    B.cone([0, 0.676, 0.2], [0, 0.674, -0.22], 0.022, 0.022, { k: 0.045 }); // échine droite, en arête
    B.ball([0, 0.6, -0.29], [0.088, 0.082, 0.12]); // bassin
    B.cone([0, 0.664, -0.23], [0, 0.6, -0.41], 0.032, 0.028); // croupe en pente
    B.ball([0, 0.692, 0.2], [0.018, 0.028, 0.07], { k: 0.035 }); // garrot sec
    B.ball([0, 0.49, 0.31], [0.048, 0.06, 0.05], { k: 0.05 }); // poitrail
    B.both((s) => {
      B.cone([0.08 * s, 0.666, -0.225], [0, 0.672, -0.205], 0.017, 0.02, { k: 0.035 }); // aile du bassin, de la pointe de la hanche à l'échine
      B.cone([0.08 * s, 0.666, -0.225], [0.05 * s, 0.612, -0.39], 0.017, 0.022, { k: 0.035 }); // bord du bassin, de la hanche à la fesse
      B.ball([0.045 * s, 0.6, -0.41], [0.025, 0.027, 0.027], { k: 0.03 }); // pointe de la fesse
      B.ball([0.058 * s, 0.632, -0.285], [0.036, 0.042, 0.075], { k: 0.04 }); // fessiers, sur le bassin (ils ne suivent pas la patte)
    });
    B.ball([0, 0.372, -0.262], [0.048, 0.048, 0.058], { tag: 'udder', k: 0.025 }); // petit pis
    // encolure mince, portée haute et vers l'avant
    B.set({ bone: 'Neck', part: 'head', tag: 'neck' });
    B.cone([0, 0.6, 0.315], [0, 0.74, 0.41], 0.082, 0.056, { k: 0.075, s: [0.72, 1, 1] });
    B.cone([0, 0.74, 0.41], [0, 0.862, 0.492], 0.056, 0.046, { k: 0.05, s: [0.72, 1, 1] });
    // tête en coin : crâne, front plat et large, chanfrein droit, bout du nez, mâchoire, joues, arcades
    B.ball(hd(0.04, -0.005), [0.048, 0.05, 0.052], { tag: 'skull', k: 0.03 });
    B.ball(hd(0.085, 0.02), [0.042, 0.024, 0.05], { tag: 'skull', k: 0.03, rot: [TH, 0, 0] });
    B.cone(hd(0.1, 0.01), hd(NU - 0.013, 0), 0.032, 0.023, { tag: 'muzzle', k: 0.022, s: [1.05, 1, 1] });
    B.ball(hd(NU, -0.004), [0.022, 0.019, 0.018], { tag: 'muzzle', k: 0.012, rot: [TH, 0, 0] });
    B.cone(hd(0.04, -0.04), hd(NU - 0.023, -0.03), 0.034, 0.014, { tag: 'jaw', k: 0.018, s: [0.7, 1, 1] });
    B.both((s) => {
      B.ball(hd(0.055, -0.028, 0.028 * s), [0.022, 0.042, 0.045], { tag: 'cheek', k: 0.025, rot: [TH, 0, 0] });
      B.ball(hd(0.09, 0.027, 0.04 * s), [0.019, 0.017, 0.025], { tag: 'brow', k: 0.018, rot: [TH, 0, 0] });
    });
    B.both((s) => {
      const f = s > 0 ? 0 : 1, h = s > 0 ? 2 : 3;
      // antérieur : omoplate plaquée, bras, coude, avant-bras, genou noueux, canon, boulet, paturon
      B.set({ part: 'legF', bone: 'Hip' + f, tag: 'leg' });
      B.cone([0.066 * s, 0.64, 0.225], [0.076 * s, 0.505, 0.322], 0.046, 0.044, { s: [0.5, 1, 1], k: 0.028, tag: 'coat', part: 'body' }); // omoplate
      B.cone([0.076 * s, 0.5, 0.32], [0.075 * s, 0.415, 0.275], 0.04, 0.038, { s: [0.6, 1, 1], k: 0.045, tag: 'coat' }); // bras
      B.ball([0.075 * s, 0.41, 0.25], [0.016, 0.024, 0.022], { k: 0.025, tag: 'coat' }); // pointe du coude
      B.cone([0.074 * s, 0.41, 0.29], [FX * s, 0.245, FZ], 0.038, 0.02, { s: [0.7, 1, 1], k: 0.03 }); // avant-bras
      B.set({ bone: 'Knee' + f });
      B.ball([FX * s, 0.243, FZ + 0.004], [0.02, 0.027, 0.024], { k: 0.015, tag: 'knee' }); // genou
      B.cone([FX * s, 0.245, FZ], [FX * s, 0.085, FZ - 0.012], 0.0175, 0.0145, { k: 0.02, s: [0.85, 1, 1] }); // canon
      B.ball([FX * s, 0.08, FZ - 0.014], [0.017, 0.02, 0.02], { k: 0.015 }); // boulet
      B.cone([FX * s, 0.08, FZ - 0.012], [FX * s, 0.034, FZ - 0.005], 0.0155, 0.0145, { k: 0.012, tag: 'pastern' }); // paturon
      // postérieur : cuisse plate, fesse, jambe oblique, jarret pointu, canon
      B.set({ part: 'legH', bone: 'Hip' + h });
      B.cone([0.072 * s, 0.585, HZ + 0.04], [0.082 * s, 0.45, HZ + 0.095], 0.07, 0.05, { s: [0.5, 1, 1], k: 0.05, tag: 'coat', part: 'body' }); // cuisse
      B.cone([0.05 * s, 0.585, HZ - 0.082], [0.077 * s, 0.365, HZ - 0.045], 0.036, 0.014, { s: [0.55, 1, 1], k: 0.04, tag: 'coat' }); // fesse : de la pointe de la fesse à la corde du jarret
      B.ball([0.068 * s, 0.455, HZ - 0.01], [0.02, 0.09, 0.075], { k: 0.04, tag: 'coat' }); // plat de la cuisse, entre grasset, fesse et jarret
      B.cone([0.082 * s, 0.445, HZ + 0.095], [HX * s, 0.285, HZ - 0.05], 0.044, 0.021, { s: [0.7, 1, 1], k: 0.035 }); // jambe, du grasset au jarret
      B.set({ bone: 'Knee' + h });
      B.ball([HX * s, 0.292, HZ - 0.062], [0.014, 0.02, 0.016], { k: 0.02 }); // pointe du jarret
      B.cone([HX * s, 0.285, HZ - 0.05], [HX * s, 0.085, HZ - 0.02], 0.02, 0.0145, { k: 0.02, s: [0.85, 1, 1] }); // canon
      B.ball([HX * s, 0.08, HZ - 0.022], [0.017, 0.02, 0.02], { k: 0.015 }); // boulet
      B.cone([HX * s, 0.08, HZ - 0.02], [HX * s, 0.034, HZ - 0.005], 0.0155, 0.0145, { k: 0.012, tag: 'pastern' }); // paturon
    });
    // petite queue dressée, plate, en pinceau
    B.set({ part: 'tail', bone: 'Tail', tag: 'tail' });
    B.chain([[0, 0.655, -0.405], [0, 0.7, -0.436], [0, 0.735, -0.455], [0, 0.752, -0.46]], [0.017, 0.019, 0.015, 0.008], { k: 0.02, s: [1.15, 1, 0.75] });
  },

  parts(X) {
    const B = BODY; let x = 0.12; while (x > 0 && B.dist(x, EYE[1], EYE[2]) > 0) x -= 0.001; EX = x - 0.003; // l'œil affleure la peau
    X.both((s) => {
      const M = (pts) => pts.map((p) => [p[0] * s, p[1], p[2]]);
      // corne en sabre : monte puis file vers l'arrière, section ovale (large d'avant en arrière)
      X.tube(M(HORN), [[0.024, 0.017], [0.023, 0.016], [0.021, 0.0145], [0.018, 0.012], [0.014, 0.009], [0.009, 0.006], 0], { seg: 6, side: [0, 0.3, 1], bone: 'Neck', tag: 'horn', mat: 'horn_bone' });
      // oreille à l'horizontale, pavillon tourné vers l'avant et un peu vers le bas
      X.tube(M(EAR), [[0.013, 0.011], [0.025, 0.009], [0.03, 0.007], [0.022, 0.005], 0], { seg: 6, side: [0, 0.8, 0.6], bone: 'Neck', tag: 'ear' });
      // œil d'ambre, sur le côté de la tête
      X.orb([EX * s, EYE[1], EYE[2]], [0.008, 0.012, 0.014], { seg: 6, bone: 'Neck', tag: 'eye', mat: 'eye_amber' });
      // onglons fendus : deux par pied, pointe en avant
      for (const [leg, cx, cz] of [[s > 0 ? 0 : 1, FX, FZ], [s > 0 ? 2 : 3, HX, HZ]]) for (const d of [-1, 1]) {
        const P = (dx, y, dz) => [(cx + d * dx) * s, y, cz + dz];
        const S0 = P(0.002, 0, -0.024), S1 = P(0.021, 0, -0.022), S3 = P(0.023, 0, 0.005), S2 = P(0.007, 0, 0.035), T0 = P(0.002, 0.03, -0.024), T1 = P(0.018, 0.03, -0.022), T3 = P(0.0185, 0.037, -0.001), T2 = P(0.0055, 0.042, 0.008);
        solid(X, [[S0, S1, S3, S2], [T2, T3, T1, T0], [S1, S0, T0, T1], [S3, S1, T1, T3], [S2, S3, T3, T2], [S0, S2, T2, T0]], { bone: 'Knee' + leg, tag: 'hoof', mat: 'hoof_dark' });
      }
    });
    // barbiche : mèche plate sous le menton, large de profil
    X.tube(BEARD, [[0.016, 0.01], [0.022, 0.012], [0.016, 0.009], [0.009, 0.005], 0], { seg: 6, side: [0, 0.25, 1], bone: 'Neck', tag: 'beard' });
  },

  detail: (x, y, z) => (z > 0.42 && y > 0.74 ? 4 : y < 0.1 ? 2.2 : 1), // plus de triangles pour la tête et les pieds

  paint(c, K) {
    // build.mjs remplace c.part (n° de nappe) par son nom au premier texel d'un triangle, puis le perd aux suivants : on garde le dernier
    // nom vu, et une pièce nette (nappe « #n:étiquette ») reprend son étiquette au lieu de celle de la chair voisine.
    if (c.part !== undefined) LAST = c.part;
    const part = LAST || '', tag = part[0] === '#' ? part.slice(part.indexOf(':') + 1) : c.tag, ax = Math.abs(c.x), sx = c.x < 0 ? -1 : 1, out = c.nx * sx; // out : 1 vers le dehors
    const white = K.hex(0xe2dccd), cream = K.hex(0xd3c4a7), tan = K.hex(0xbc8e5c), brown = K.hex(0x8f6442), dark = K.hex(0x58463a), pink = K.hex(0xd8a898), black = [0.07, 0.06, 0.055];
    if (tag === 'eye') { // iris d'ambre, pupille couchée (elle reste à l'horizontale), bord sombre
      const dy = c.y - EYE[1], dz = c.z - EYE[2];
      if (Math.abs(dy) < 0.0028 && Math.abs(dz) < 0.008) return black;
      return K.mix(K.hex(0xe0a842), K.hex(0x5a3a18), K.sstep(0.009, 0.013, Math.hypot(dy, dz)));
    }
    if (tag === 'hoof') return K.mix([0.17, 0.15, 0.135], [0.36, 0.32, 0.27], K.sstep(0.012, 0.036, c.y)); // corne sombre, plus claire à la couronne
    if (tag === 'horn') { // anneaux de croissance, pied gris-brun, pointe claire
      const t = Math.hypot(ax - HORN[0][0], c.y - HORN[0][1], c.z - HORN[0][2]), ring = 0.5 + 0.5 * Math.sin(t * 280), p = K.fbm(c.x * 200, c.y * 90, c.z * 200, 2);
      const col = K.mix(K.mix(K.hex(0x7d6c5a), K.hex(0xa89678), p), K.hex(0xd9cbb0), K.sstep(0.12, 0.23, t));
      return K.mix(col, K.hex(0x5d4f42), ring * ring * 0.45 * K.sstep(0.22, 0.09, t));
    }
    const n = K.fbm(c.x * 28, c.y * 28, c.z * 12, 3), g = K.fbm(c.x * 100, c.y * 100, c.z * 45, 2), k = 0.9 + 0.14 * n + 0.08 * (g - 0.5) + 0.05 * (K.fbm(c.x * 6 + 2.2, c.y * 6 + 7.7, c.z * 5 + 3.3, 2) - 0.5);
    const edge = (K.fbm(c.x * 5 + 1.3, c.y * 5 + 4.1, c.z * 5 + 8.7, 3) - 0.5) * 1.0 + (n - 0.5) * 0.34 + (g - 0.5) * 0.12; // bords des plaques déchiquetés par le poil
    const tn = K.mix(tan, brown, K.sstep(0.35, 0.75, n) * 0.6 + K.sstep(0.3, 0.9, c.ny) * 0.25); // fauve, plus soutenu sur le dessus
    let col = K.mix(white, cream, K.sstep(0.3, -0.7, c.ny) * 0.55 + (n - 0.5) * 0.3); // blanc, dessous un peu jauni
    col = K.mix(col, tn, K.sstep(1.04, 0.96, blob(TAN, c) + edge));
    col = K.mix(col, K.mix(dark, brown, K.sstep(0.45, 0.8, n) * 0.4), K.sstep(1.04, 0.96, blob(DARK, c) + edge));
    if (tag === 'tail') col = K.mix(col, K.mix(brown, dark, 0.5), K.sstep(0.7, 0.735, c.y + (n - 0.5) * 0.03) * (0.55 + 0.45 * K.sstep(0.2, -0.3, c.nz))); // bout et dos de la queue sombres
    if (HEAD.includes(tag)) {
      const u = (c.z - OZ) * CS - (c.y - OY) * SN, v = (c.y - OY) * CS + (c.z - OZ) * SN; // repère de la tête
      col = K.mix(tn, dark, K.sstep(0.045, 0.01, u + (n - 0.5) * 0.03) * K.sstep(0.02, 0.04, v) * 0.7); // tête fauve, toupet sombre entre les cornes
      col = K.mix(col, white, K.sstep(0.024, 0.012, ax + (n - 0.5) * 0.012 - K.sstep(0.1, 0.18, u) * 0.012) * K.sstep(0.03, 0.06, u) * K.sstep(-0.01, 0.01, v)); // liste blanche du front au nez
      col = K.mix(col, white, K.sstep(NU - 0.062, NU - 0.036, u + (n - 0.5) * 0.02)); // bout du museau et menton blancs
      col = K.mix(col, cream, K.sstep(-0.03, -0.055, v) * K.sstep(NU - 0.04, NU - 0.11, u) * 0.6); // dessous de la mâchoire plus clair
      const nose = K.sstep(NU - 0.008, NU, u) * K.sstep(-0.013, -0.007, v) * K.sstep(0.02, 0.014, ax);
      col = K.mix(col, K.mix(K.hex(0xbd958a), K.hex(0x8e7068), K.sstep(0.45, 0.7, g)), nose * 0.85); // mufle de peau rosée, moucheté
      col = K.mix(col, black, K.sstep(1, 0.6, Math.hypot((ax - 0.0085 - (v + 0.002) * 0.6) / 0.0045, (v - 0.002) / 0.0065, (u - NU - 0.009) / 0.008)) * 0.9); // naseaux en virgule
      col = K.mix(col, K.hex(0x7d5f58), K.sstep(0.0035, 0.0012, ax) * nose * K.sstep(0.008, -0.002, v) * 0.75); // sillon de la lèvre
      const mv = -0.0165 - (NU + 0.017 - u) * 0.06;
      col = K.mix(col, K.hex(0x4a3832), K.sstep(0.003, 0.0012, Math.abs(v - mv)) * K.sstep(NU - 0.05, NU - 0.038, u) * 0.85); // fente de la bouche
      const de = Math.hypot(ax - EX, c.y - EYE[1], c.z - EYE[2]);
      col = K.mix(col, cream, K.sstep(0.03, 0.02, de) * 0.35); col = K.mix(col, K.hex(0x3a2c26), K.sstep(0.0175, 0.015, de) * 0.9); // tour de l'œil
    }
    if (tag === 'beard') { const st = K.fbm(c.x * 260, c.y * 14, c.z * 260, 2); col = K.mix(K.mix(cream, white, st), K.mix(tan, brown, st), K.sstep(CH[1] - 0.03, CH[1] - 0.1, c.y) * 0.55 + K.sstep(0.55, 0.8, st) * 0.3); } // mèches
    if (tag === 'ear') { // dos fauve bordé de sombre, pavillon rosé au creux
      const t = (ax - EAR[0][0]) / (EAR[4][0] - EAR[0][0]), w = (c.y - (EAR[0][1] + 0.011 * Math.sin(Math.PI * t) - 0.011 * t)) * 0.8 + (c.z - (EAR[0][2] - 0.041 * t)) * 0.6, inner = -c.ny * 0.6 + c.nz * 0.8;
      col = K.mix(tn, dark, K.sstep(0.6, 1, t) * 0.5);
      col = K.mix(col, K.mix(pink, K.hex(0x8f6558), K.sstep(0.5, 0, t) * 0.7), K.sstep(0.25, 0.6, inner) * K.sstep(0.02, 0.012, Math.abs(w)) * K.sstep(0.95, 0.8, t));
    }
    if (tag === 'udder') { col = K.mix(pink, col, K.sstep(0.385, 0.415, c.y)); col = K.mix(col, K.hex(0xb98274), K.sstep(0.012, 0.006, Math.hypot(ax - 0.02, c.z + 0.25)) * K.sstep(0.345, 0.33, c.y) * 0.8); } // peau rose, trayons
    if (tag === 'knee') col = K.mix(col, K.hex(0xa39078), K.sstep(0.3, 0.8, c.nz) * 0.45); // genou râpé
    if (tag === 'leg' || tag === 'pastern' || tag === 'knee') {
      col = K.mix(col, K.hex(0xbba98c), K.sstep(0.1, 0.035, c.y) * 0.55); // bas de patte sali
      col = K.mix(col, black, K.sstep(0.006, 0.003, Math.hypot(ax - (c.z > 0 ? FX : HX), (c.y - 0.062) * 0.6)) * K.sstep(-0.3, -0.7, c.nz) * 0.6); // ergots
    }
    return [col[0] * k, col[1] * k, col[2] * k];
  }
};
