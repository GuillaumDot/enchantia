// scripts/beings/species/elk.mjs — Élan mâle adulte (le grand cervidé des marais et des boulaies), à sa vraie taille : 2,0 m au garrot,
// 2,7 m du mufle à la croupe, bois jusqu'à 2,4 m (envergure 1,6 m). Pattes immenses et claires (ventre à 1,1 m), bosse massive au garrot,
// échine qui descend vers la croupe, cou court et épais, tête portée SOUS la bosse, longue et lourde, mufle renflé dont la lèvre pend
// devant la mâchoire, cloche de peau sous la gorge, queue minuscule. Bois palmés : une pelle par côté, presque à plat et ouverte vers le
// dehors (contour en éventail, pointes au bord, creusée en cuiller) + deux andouillers d'œil ; pelles, oreilles, yeux : pièces nettes liées
// à l'os Neck ; onglons liés à l'os Knee de leur patte (peints dans la matière du poil : deux matières en plus seulement, bois et œil).
import { quadBones } from '../build.mjs';

const FZ = 0.5, HZ = -0.72, FX = 0.165, HX = 0.175; // pattes avant / arrière (z), écart des sabots (x)
// Repère de la tête : origine au sommet de la nuque, t le long du chanfrein vers le mufle, d en profondeur vers la mâchoire.
const HO = [1.8, 1.08], SN = Math.sin(0.68), CS = Math.cos(0.68);
const hd = (t, d, x = 0) => [x, HO[0] - SN * t - CS * d, HO[1] + CS * t - SN * d];
const EYE = [0.235, 0.105, 0.118]; // œil (t, d, x)
// Pelle du bois gauche : plan (PU vers le dehors, PV vers le haut et l'arrière, PN sa face du dessus), contour (u, v) depuis le poignet PJ.
const nrm = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
const PN = nrm([-0.42, 0.86, 0.28]), PA = [1, 0, -0.25], PD = PA[0] * PN[0] + PA[2] * PN[2], PU = nrm([PA[0] - PD * PN[0], -PD * PN[1], PA[2] - PD * PN[2]]), PV = [PN[1] * PU[2] - PN[2] * PU[1], PN[2] * PU[0] - PN[0] * PU[2], PN[0] * PU[1] - PN[1] * PU[0]];
const PJ = [0.26, HO[0] + 0.07, HO[1] + 0.02], PC = [0.29, 0.24], TH = 0.024, PS = 1.1; // poignet, centre de l'éventail (u, v), demi-épaisseur
// Contour en éventail autour de PC : [angle (degrés, de PU vers PV), rayon, 1 = pointe] ; pelle allongée, six doigts sur le bord du dehors.
const PALM = [[228, 0.33], [252, 0.32], [280, 0.32], [295, 0.29], [305, 0.41, 1], [315, 0.28], [328, 0.25], [338, 0.385, 1], [348, 0.245], [358, 0.24], [8, 0.385, 1], [18, 0.245], [28, 0.255], [38, 0.4, 1], [48, 0.275],
  [58, 0.3], [68, 0.44, 1], [78, 0.315], [88, 0.33], [98, 0.44, 1], [108, 0.32], [128, 0.28], [155, 0.235], [182, 0.225], [207, 0.26]]
  .map(([a, r, tip]) => [PC[0] + PS * r * Math.cos(a * Math.PI / 180), PC[1] + PS * r * Math.sin(a * Math.PI / 180), tip]);
const pw = (u, v, w, s) => { const m = w + 0.6 * ((u - PC[0]) ** 2 + (v - PC[1]) ** 2); return [(PJ[0] + u * PU[0] + v * PV[0] + m * PN[0]) * s, PJ[1] + u * PU[1] + v * PV[1] + m * PN[1], PJ[2] + u * PU[2] + v * PV[2] + m * PN[2]]; };
const TIPS = []; // pointes des bois (peinture : ivoire poli vers les pointes)

export default {
  key: 'beast_elk', kind: 'elk', h: 0.0108, tris: 2900, tex: 512, mat: 'fur', sigma: 0.055, ao: 0.06,
  mats: { antler_bone: { rough: 0.6 }, eye_dark: { rough: 0.25 } },
  body: { k: 0.11, bone: 'Spine', part: 'body', tag: 'coat' },
  bones: quadBones({ spine: [0, 1.55, 0], neck: [0, 1.58, 0.62], tail: [0, 1.6, -0.98], front: { hip: [0.21, 1.46, FZ], knee: [FX, 0.68, FZ] }, hind: { hip: [0.2, 1.48, HZ + 0.08], knee: [HX, 0.8, HZ - 0.14] } }),

  flesh(B) {
    // tronc : cage très profonde, rein court, croupe basse et tombante, bosse du garrot
    B.ball([0, 1.46, 0.28], [0.34, 0.4, 0.5]); // cage thoracique
    B.ball([0, 1.38, 0.58], [0.21, 0.27, 0.2], { k: 0.14 }); // poitrail
    B.cone([0, 1.48, 0], [0, 1.44, -0.55], 0.37, 0.29, { s: [0.9, 1, 1] }); // rein qui descend, ventre relevé
    B.ball([0, 1.45, -0.74], [0.29, 0.28, 0.32]); // croupe basse
    B.ball([0, 1.84, 0.36], [0.16, 0.19, 0.3], { k: 0.14 }); // bosse du garrot, massive
    B.cone([0, 1.8, 0.15], [0, 1.69, -0.4], 0.12, 0.07, { k: 0.14, s: [0.8, 1, 1] }); // échine qui descend de la bosse vers la croupe
    // encolure courte et épaisse, cloche sous la gorge
    B.set({ bone: 'Neck', part: 'head', tag: 'neck' });
    B.chain([[0, 1.56, 0.6], [0, 1.57, 0.86], [0, 1.65, 1.08]], [0.31, 0.22, 0.16], { k: 0.13, s: [0.7, 1, 1] }); // portée bas : la nuque sous la bosse
    B.chain([[0, 1.44, 1.12], [0, 1.26, 1.14], [0, 1.08, 1.12]], [0.085, 0.07, 0.04], { k: 0.06, s: [0.5, 1, 1], tag: 'bell' }); // cloche
    // tête : crâne, long chanfrein, mufle renflé, lèvre supérieure qui pend, mâchoire, joues, arcades
    B.ball(hd(0.11, 0.14), [0.12, 0.14, 0.16], { k: 0.07, tag: 'skull' });
    B.cone(hd(0.17, 0.125), hd(0.5, 0.12), 0.112, 0.086, { k: 0.06, tag: 'face' });
    B.ball(hd(0.66, 0.13), [0.115, 0.128, 0.132], { k: 0.06, tag: 'muzzle' }); // mufle renflé, chanfrein busqué
    B.ball(hd(0.77, 0.25), [0.104, 0.105, 0.095], { k: 0.05, tag: 'muzzle' }); // lèvre supérieure qui pend devant et sous la mâchoire
    B.cone(hd(0.2, 0.26), hd(0.64, 0.245), 0.072, 0.04, { k: 0.05, s: [0.7, 1, 1], tag: 'jaw' });
    B.both((s) => {
      B.ball(hd(0.22, 0.215, 0.065 * s), [0.065, 0.1, 0.11], { k: 0.06, tag: 'cheek' }); // joue
      B.ball(hd(0.22, 0.075, 0.09 * s), [0.042, 0.042, 0.06], { k: 0.04, tag: 'brow' }); // arcade
      B.ball(hd(0.075, 0.02, 0.09 * s), 0.048, { k: 0.04, tag: 'skull' }); // pivot du bois
    });
    B.both((s) => {
      const f = s > 0 ? 0 : 1, h = s > 0 ? 2 : 3;
      // antérieur : épaule plate sur la cage, bras, long avant-bras, genou, canon, paturon
      B.set({ part: 'legF', bone: 'Hip' + f, tag: 'leg' });
      B.cone([0.2 * s, 1.72, FZ - 0.16], [0.24 * s, 1.45, FZ + 0.06], 0.19, 0.16, { s: [0.56, 1, 1], k: 0.12, tag: 'coat' }); // omoplate, pointe de l'épaule
      B.cone([0.24 * s, 1.45, FZ + 0.05], [0.21 * s, 1.2, FZ - 0.1], 0.15, 0.12, { s: [0.6, 1, 1], k: 0.1, tag: 'coat' }); // bras, coude
      B.cone([0.21 * s, 1.22, FZ - 0.05], [FX * s, 0.68, FZ], 0.105, 0.056, { k: 0.06 }); // avant-bras
      B.set({ bone: 'Knee' + f, tag: 'shank' });
      B.ball([FX * s, 0.68, FZ + 0.006], [0.058, 0.072, 0.064], { k: 0.03 }); // genou
      B.cone([FX * s, 0.68, FZ], [FX * s, 0.21, FZ - 0.008], 0.048, 0.044, { k: 0.03 }); // canon
      B.cone([FX * s, 0.21, FZ - 0.008], [FX * s, 0.09, FZ + 0.02], 0.05, 0.048, { k: 0.03 }); // boulet, paturon
      // postérieur : cuisse large, jambe, jarret pointu, canon
      B.set({ part: 'legH', bone: 'Hip' + h, tag: 'leg' });
      B.cone([0.17 * s, 1.46, HZ + 0.06], [0.21 * s, 1.27, HZ + 0.2], 0.25, 0.18, { s: [0.58, 1, 1], k: 0.12, tag: 'coat' }); // cuisse
      B.cone([0.15 * s, 1.38, HZ - 0.13], [0.2 * s, 1.1, HZ - 0.05], 0.14, 0.09, { s: [0.62, 1, 1], k: 0.1, tag: 'coat' }); // fesse, arrière de la cuisse
      B.cone([0.21 * s, 1.27, HZ + 0.18], [HX * s, 0.8, HZ - 0.14], 0.145, 0.058, { k: 0.07, s: [0.8, 1, 1] }); // jambe
      B.set({ bone: 'Knee' + h, tag: 'shank' });
      B.ball([HX * s, 0.83, HZ - 0.168], [0.043, 0.07, 0.052], { k: 0.03 }); // pointe du jarret
      B.cone([HX * s, 0.8, HZ - 0.14], [HX * s, 0.21, HZ - 0.05], 0.054, 0.045, { k: 0.03 }); // canon
      B.cone([HX * s, 0.21, HZ - 0.05], [HX * s, 0.09, HZ - 0.012], 0.05, 0.048, { k: 0.03 }); // boulet, paturon
    });
    B.set({ part: 'tail', bone: 'Tail', tag: 'tail' });
    B.chain([[0, 1.6, -0.99], [0, 1.52, -1.06], [0, 1.43, -1.075]], [0.04, 0.04, 0.026], { k: 0.04, s: [1, 1, 0.75] }); // queue minuscule, plaquée
  },

  parts(X) {
    TIPS.length = 0;
    const o = { bone: 'Neck', tag: 'antler', mat: 'antler_bone' };
    X.both((s) => {
      const p = (x, y, z) => [x * s, HO[0] + y, HO[1] + z], n = PALM.length, pos = [], tri = [];
      // pelle : bord (au niveau du plan), couronne du dessus (aux deux tiers du rayon, épaisse), centre dessus et dessous
      for (const [u, v] of PALM) pos.push(...pw(u, v, 0, s));
      for (const [u, v] of PALM) pos.push(...pw(PC[0] + (u - PC[0]) * 0.66, PC[1] + (v - PC[1]) * 0.66, TH, s));
      pos.push(...pw(PC[0], PC[1], TH, s), ...pw(PC[0], PC[1], -TH, s));
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri.push(2 * n, n + i, n + j, n + i, i, j, n + i, j, n + j, 2 * n + 1, j, i); }
      X.add(pos, tri, o);
      for (const [u, v, tip] of PALM) if (tip) TIPS.push(pw(u, v, 0, s));
      // merrain court, à l'horizontale vers le dehors, puis deux andouillers d'œil en fourche vers l'avant
      X.tube([hd(0.075, 0.02, 0.09 * s), p(0.18, 0.04, 0.03), pw(0.09, 0.07, 0, s)], [0.046, 0.04, [0.055, 0.022]], { ...o, seg: 5, side: [0, 0.2, -0.98] });
      for (const path of [[p(0.18, 0.03, 0.04), p(0.24, 0.06, 0.2), p(0.25, 0.19, 0.34)], [p(0.24, 0.06, 0.2), p(0.36, 0.09, 0.27), p(0.45, 0.2, 0.33)]]) { TIPS.push(path[2]); X.tube(path, [0.032, 0.027, 0], { ...o, seg: 4 }); }
      // grande oreille en feuille, sous le bois, vers le dehors et l'arrière
      X.tube([hd(0.02, 0.11, 0.11 * s), p(0.21, -0.04, -0.1), p(0.32, 0.02, -0.18), p(0.4, 0.09, -0.24)], [[0.032, 0.02], [0.078, 0.024], [0.066, 0.017], 0], { seg: 5, side: [-0.6 * s, 0.75, 0.2], bone: 'Neck', tag: 'ear' });
      X.orb(hd(EYE[0], EYE[1], EYE[2] * s), [0.018, 0.023, 0.027], { seg: 6, bone: 'Neck', tag: 'eye', mat: 'eye_dark' });
      // sabots fendus, longs et pointus : deux onglons par pied, semelle plate, arête sur le dessus
      for (const [leg, x, z] of [[s > 0 ? 0 : 1, FX, FZ + 0.02], [s > 0 ? 2 : 3, HX, HZ - 0.012]]) for (const d of [-1, 1])
        X.tube([[(x + d * 0.028) * s, 0.031, z - 0.055], [(x + d * 0.03) * s, 0.031, z + 0.02], [(x + d * 0.019) * s, 0.007, z + 0.11]], [[0.06, 0.033], [0.06, 0.033], 0], { seg: 3, side: [0, 1, 0], bone: 'Knee' + leg, tag: 'hoof' });
    });
  },

  detail: (x, y, z) => (z > 0.98 && y > 1.0 ? 3 : y < 0.24 ? 2 : 1), // plus de triangles pour la tête et les pieds

  paint(c, K) {
    const tag = c.tag, ax = Math.abs(c.x); // étiquette du volume le plus proche, ou de la pièce nette (antler, ear, eye, hoof)
    const Y = HO[0] - c.y, Z = c.z - HO[1], t = Y * SN + Z * CS, d = Y * CS - Z * SN, up = c.ny * CS + c.nz * SN; // place et pente dans le repère de la tête
    const coat = K.hex(0x2e2019), flank = K.hex(0x3e2b21), back = K.hex(0x1f1713), under = K.hex(0x201713), dark = K.hex(0x1a1310), sock = K.hex(0xa99d8c), face = K.hex(0x3f2e24), muz = K.hex(0x877665);
    if (tag === 'eye') return Math.hypot((t - EYE[0]) / 0.016, (d - EYE[1]) / 0.009) < 1 ? [0.04, 0.03, 0.03] : K.mix(K.hex(0x4a2f18), [0.07, 0.05, 0.04], K.sstep(0.6, 1.1, Math.hypot((t - EYE[0]) / 0.026, (d - EYE[1]) / 0.022)));
    if (tag === 'hoof') { const v = 0.12 + 0.05 * K.noise(c.x * 60, c.y * 90, c.z * 60); return [v, v * 0.92, v * 0.88]; }
    if (tag === 'antler') { // pelle claire striée, merrain brun près du crâne, pointes d'ivoire poli
      let m = 9; for (const p of TIPS) m = Math.min(m, Math.hypot(c.x - p[0], c.y - p[1], c.z - p[2]));
      const r = K.fbm(c.x * 14, c.y * 40, c.z * 40, 2), base = K.mix(K.hex(0xb9a077), K.hex(0x876a48), K.sstep(0.35, 0.8, r) * 0.8);
      return K.mix(K.hex(0xe8dcc0), K.mix(base, K.hex(0x6e5238), K.sstep(0.36, 0.22, ax) * 0.8), K.sstep(0.03, 0.13, m));
    }
    const n = K.fbm(c.x * 10, c.y * 10, c.z * 4.5, 3), g = K.fbm(c.x * 45, c.y * 45, c.z * 20, 2); // mèches allongées, grain fin
    const k = 0.86 + 0.2 * n + 0.1 * (g - 0.5), lit = (v) => [v[0] * k, v[1] * k, v[2] * k];
    if (tag === 'ear') return lit(c.nz > 0.1 ? K.mix(K.hex(0x8f7f6c), K.hex(0x5f4c3e), K.sstep(0.4, 0.85, n) * 0.6) : K.mix(face, dark, K.sstep(0.25, 0.36, ax) * 0.6));
    // robe brun très sombre : dos presque noir, flancs un peu plus chauds, dessous sombre, crinière grisonnante sur la bosse
    let col = K.mix(coat, flank, K.sstep(1.85, 1.4, c.y) * K.sstep(0.25, 0.75, n) * 0.7);
    col = K.mix(col, back, K.sstep(0.3, 0.95, c.ny + (n - 0.5) * 0.5) * 0.7);
    col = K.mix(col, under, K.sstep(-0.3, -0.85, c.ny + (n - 0.5) * 0.4) * 0.8);
    col = K.mix(col, K.hex(0x5a4638), K.sstep(0.14, 0.04, ax) * K.sstep(1.8, 1.94, c.y) * K.sstep(0.0, 0.2, c.z) * K.sstep(0.38, 0.7, K.fbm(c.x * 60, c.y * 10, c.z * 9, 2)) * 0.5);
    // pattes gris clair : la limite suit le dessous du ventre (plus haute à l'arrière) par la hauteur seule, sans bord net entre deux nappes
    const y0 = 1.04 + 0.1 * K.sstep(0.2, -0.6, c.z);
    col = K.mix(col, sock, K.sstep(y0 + (n - 0.5) * 0.1, y0 - 0.25, c.y) * 0.95);
    if (c.part === 'legF' || c.part === 'legH') { // face interne claire plus haut, arrière ombré, genou et jarret plus sombres, couronne sombre
      col = K.mix(col, sock, K.sstep(0.2, 0.8, -c.nx * Math.sign(c.x)) * K.sstep(1.5, 1.15, c.y) * 0.35);
      col = K.mix(col, K.hex(0x7d7263), K.sstep(0.3, -0.6, c.nz) * K.sstep(1.0, 0.7, c.y) * 0.4);
      col = K.mix(col, K.hex(0x6f6253), K.sstep(0.11, 0.03, Math.abs(c.y - (c.part === 'legF' ? 0.68 : 0.81))) * K.sstep(-0.2, 0.5, c.part === 'legF' ? c.nz : -c.nz) * 0.45);
      col = K.mix(col, K.hex(0x3a302a), K.sstep(0.15, 0.08, c.y) * 0.8);
    }
    if (tag === 'tail') col = K.mix(col, dark, 0.4);
    if (c.part === 'head') {
      if (tag === 'bell') col = K.mix(col, dark, 0.75);
      else if (t > 0.12 && d < 0.37) { // tête : chanfrein sombre, mufle gris-brun clair, dessous des lèvres pâle, naseaux, bouche, tour de l'œil
        let hc = K.mix(face, back, K.sstep(0.3, 0.9, up) * 0.5);
        hc = K.mix(hc, muz, K.sstep(0.5, 0.68, t + (n - 0.5) * 0.06) * 0.85);
        hc = K.mix(hc, K.hex(0xb3a390), K.sstep(-0.2, -0.8, up) * K.sstep(0.4, 0.6, t) * 0.6);
        hc = K.mix(hc, [0.1, 0.08, 0.07], K.sstep(1.2, 0.7, Math.hypot((ax - 0.052) / 0.028, (t - 0.74) / 0.04)) * K.sstep(0.1, 0.4, c.nz) * 0.9); // naseaux
        hc = K.mix(hc, [0.12, 0.09, 0.08], K.sstep(0.012, 0.005, Math.abs(d - 0.235 + (t - 0.6) * 0.1)) * K.sstep(0.52, 0.58, t) * K.sstep(0.3, 0.5, Math.abs(c.nx)) * 0.8); // fente de la bouche
        if (ax > 0.06) { const e = Math.hypot((t - EYE[0]) / 0.04, (d - EYE[1]) / 0.034); hc = K.mix(hc, [0.09, 0.07, 0.06], K.sstep(1.0, 0.7, e)); }
        col = K.mix(col, hc, K.sstep(0.12, 0.26, t));
      }
    }
    return lit(col);
  }
};
