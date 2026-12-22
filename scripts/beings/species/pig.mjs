// scripts/beings/species/pig.mjs — Cochon de ferme d'une vieille race rustique, adulte, à sa vraie taille : 0,72 m au garrot, 1,40 m du
// groin à la croupe, panse large de 0,44 m. Long corps en tonneau, dos un peu voûté, bajoues lourdes, groin en disque plat, oreilles
// pointées vers l'avant et à demi tombantes, pattes courtes à onglons fendus, queue fine en tire-bouchon. Peau rose à plaques gris sombre.
import { quadBones } from '../build.mjs';
import { makeBody } from '../sdf.mjs';

const FZ = 0.355, HZ = -0.355, FX = 0.11, HX = 0.115; // pattes avant / arrière (z), écart des pieds (x)
// Tête : axe de la nuque O au centre du groin T ; Hd(t, haut, côté) place un point le long de cet axe (t de 0 à 1), décalé vers le chanfrein.
const O = [0, 0.6, 0.47], T = [0, 0.412, 0.772], HL = Math.hypot(T[1] - O[1], T[2] - O[2]), AY = (T[1] - O[1]) / HL, AZ = (T[2] - O[2]) / HL;
const Hd = (t, up = 0, side = 0) => [side, O[1] + AY * t * HL + AZ * up, O[2] + AZ * t * HL - AY * up];
const DEF = { k: 0.05, bone: 'Spine', part: 'body', tag: 'skin' };
const TAILR = [0, 0.62, -0.565]; // racine de la queue
// Groin : disque presque droit (moins penché que le chanfrein), centre DC, normale DN, haut DU.
const DT = 0.2, DN = [0, -Math.sin(DT), Math.cos(DT)], DU = [0, Math.cos(DT), Math.sin(DT)], DC = [0, Hd(0.975, 0.004)[1] + DN[1] * 0.014, Hd(0.975, 0.004)[2] + DN[2] * 0.014];

function flesh(B) {
  // --- tronc : poitrail profond, long tonneau au dos un peu voûté, panse qui pend, croupe ronde
  B.ball([0, 0.48, 0.26], [0.2, 0.228, 0.23], { tag: 'chest' });
  B.chain([[0, 0.486, 0.14], [0, 0.487, -0.06], [0, 0.508, -0.24]], [0.23, 0.24, 0.222], { s: [0.86, 1, 1], k: 0.06, tag: 'barrel' });
  B.ball([0, 0.345, -0.05], [0.185, 0.115, 0.24], { k: 0.06, tag: 'belly' });
  B.ball([0, 0.535, -0.385], [0.185, 0.18, 0.19], { k: 0.06, tag: 'rump' });
  // --- encolure courte, aussi épaisse que la tête, gorge pleine, puis la tête
  B.set({ bone: 'Neck', part: 'head' });
  B.cone([0, 0.5, 0.36], [0, 0.54, 0.475], 0.2, 0.125, { k: 0.08, s: [0.9, 1, 1], tag: 'neck' });
  B.cone([0, 0.4, 0.39], Hd(0.25, -0.11), 0.11, 0.065, { k: 0.06, tag: 'throat' });
  B.ball(Hd(0.14, 0.012), [0.1, 0.092, 0.105], { k: 0.05, tag: 'skull' });
  B.cone(Hd(0.34, -0.008), Hd(0.845, 0.003), 0.064, 0.0465, { k: 0.045, s: [1.12, 1, 1], tag: 'snout' }); // chanfrein long, creusé sous le front
  B.cone(Hd(0.28, -0.075), Hd(0.86, -0.04), 0.06, 0.028, { k: 0.03, tag: 'jaw' }); // mâchoire
  B.both((s) => {
    B.ball(Hd(0.24, -0.152, 0.07 * s), [0.082, 0.09, 0.1], { k: 0.05, tag: 'jowl' }); // bajoues
    B.ball(Hd(0.33, -0.03, 0.068 * s), [0.045, 0.055, 0.065], { k: 0.04, tag: 'cheek' }); // pommette
    B.ball(Hd(0.29, 0.062, 0.052 * s), 0.034, { k: 0.03, tag: 'brow' }); // arcade
    B.ball(Hd(0.5, -0.012, 0.04 * s), [0.04, 0.05, 0.075], { k: 0.04, tag: 'snout' }); // la face s'élargit vers les joues
  });
  B.both((s) => {
    const f = s > 0 ? 0 : 1, h = s > 0 ? 2 : 3;
    // antérieur : épaule noyée dans le tronc, avant-bras charnu, canon court
    B.set({ part: 'legF', bone: 'Hip' + f, tag: 'leg' });
    B.cone([0.12 * s, 0.5, 0.3], [0.118 * s, 0.34, 0.335], 0.115, 0.085, { s: [0.62, 1, 1], k: 0.07, tag: 'shoulder' });
    B.cone([0.116 * s, 0.35, 0.335], [FX * s, 0.18, FZ], 0.08, 0.043, { k: 0.04, s: [0.85, 1, 1.2] });
    B.set({ bone: 'Knee' + f });
    B.ball([FX * s, 0.182, FZ + 0.007], [0.04, 0.046, 0.044], { k: 0.02 }); // genou (carpe)
    B.cone([FX * s, 0.18, FZ], [FX * s, 0.095, FZ - 0.008], 0.039, 0.033, { k: 0.025 });
    B.ball([FX * s, 0.084, FZ - 0.012], [0.037, 0.034, 0.04], { k: 0.02, tag: 'foot' }); // boulet
    B.cone([FX * s, 0.09, FZ - 0.008], [FX * s, 0.054, FZ + 0.004], 0.033, 0.036, { k: 0.02, tag: 'foot' });
    // postérieur : jambon rond, jarret en arrière, canon
    B.set({ part: 'legH', bone: 'Hip' + h, tag: 'leg' });
    B.ball([0.11 * s, 0.44, HZ - 0.045], [0.1, 0.185, 0.16], { k: 0.06, tag: 'ham' });
    B.cone([0.118 * s, 0.39, HZ + 0.03], [HX * s, 0.24, HZ - 0.07], 0.092, 0.046, { k: 0.04, s: [0.8, 1, 1] });
    B.set({ bone: 'Knee' + h });
    B.cone([HX * s, 0.24, HZ - 0.07], [HX * s, 0.095, HZ - 0.022], 0.04, 0.033, { k: 0.025 });
    B.ball([HX * s, 0.25, HZ - 0.088], [0.03, 0.04, 0.034], { k: 0.025 }); // pointe du jarret
    B.ball([HX * s, 0.084, HZ - 0.026], [0.037, 0.034, 0.04], { k: 0.02, tag: 'foot' }); // boulet
    B.cone([HX * s, 0.09, HZ - 0.022], [HX * s, 0.054, HZ - 0.004], 0.033, 0.036, { k: 0.02, tag: 'foot' });
  });
  B.cone([0, 0.5, HZ - 0.265], [0, 0.3, HZ - 0.2], 0.02, 0.03, { cut: true, k: 0.05, bone: 'Spine', part: 'body', tag: 'rump' }); // raie entre les jambons
  // --- moignon de queue : la suite est un tube net en tire-bouchon
  B.cone([0, 0.6, -0.54], [0, 0.624, -0.58], 0.03, 0.016, { bone: 'Tail', part: 'body', tag: 'tail', k: 0.03 });
}

// La chair, relue pour poser les yeux juste sur la peau.
let _B = null, _eye = null, _ptag = null;
const body = () => { if (!_B) { _B = makeBody(DEF); flesh(_B); } return _B; };
function onSkin(p, d) { const B = body(), q = p.slice(); for (let i = 0; i < 80; i++) { const e = B.dist(q[0], q[1], q[2]); if (Math.abs(e) < 2e-4) break; q[0] += d[0] * e * 0.8; q[1] += d[1] * e * 0.8; q[2] += d[2] * e * 0.8; } return q; }
const eyeAt = () => _eye || (_eye = onSkin([0.3, Hd(0.37, 0.04)[1], Hd(0.37, 0.04)[2]], [-1, 0, 0]));

// Plaques gris sombre, posées à la main (pas les mêmes des deux côtés) : [x, y, z, rx, ry, rz]
const BLOBS = [[0.1, 0.67, -0.4, 0.2, 0.16, 0.15], [-0.05, 0.7, 0.1, 0.21, 0.15, 0.13], [-0.22, 0.44, -0.14, 0.1, 0.11, 0.12], [0.22, 0.4, 0.03, 0.08, 0.07, 0.09],
  [0.08, 0.6, 0.53, 0.085, 0.08, 0.09], [0.2, 0.42, -0.47, 0.05, 0.06, 0.05], [-0.2, 0.5, 0.33, 0.06, 0.07, 0.06], [-0.12, 0.62, -0.5, 0.07, 0.07, 0.06]];
function patch(c, K) { let d = 9; for (const b of BLOBS) d = Math.min(d, Math.hypot((c.x - b[0]) / b[3], (c.y - b[1]) / b[4], (c.z - b[2]) / b[5]) - 1); return d + (K.fbm(c.x * 11 + 3, c.y * 11, c.z * 11, 3) - 0.5) * 0.7; }

export default {
  key: 'beast_pig', kind: 'pig', h: 0.006, tris: 2660, tex: 512, mat: 'skin_pig', sigma: 0.03,
  mats: { skin_pig: { rough: 0.7 }, hoof_dark: { rough: 0.6 }, eye_dark: { rough: 0.25 }, snout_flesh: { rough: 0.5 } },
  body: DEF,
  bones: quadBones({ spine: [0, 0.5, 0], neck: [0, 0.51, 0.4], tail: TAILR, front: { hip: [0.11, 0.42, FZ - 0.02], knee: [FX, 0.18, FZ] }, hind: { hip: [0.11, 0.48, HZ - 0.01], knee: [HX, 0.24, HZ - 0.07] } }),
  flesh,

  parts(X) {
    X.both((s) => {
      // oreilles : montent un peu puis basculent vers l'avant, à demi tombantes au-dessus de l'œil
      const e = Hd(0.03, 0.045, 0.07 * s);
      X.tube([e, [e[0] + 0.028 * s, e[1] + 0.042, e[2] + 0.02], [e[0] + 0.046 * s, e[1] + 0.05, e[2] + 0.072], [e[0] + 0.052 * s, e[1] + 0.02, e[2] + 0.128], [e[0] + 0.046 * s, e[1] - 0.03, e[2] + 0.168]], [[0.034, 0.013], [0.054, 0.01], [0.056, 0.008], [0.034, 0.006], 0], { seg: 6, side: [s, -0.3, 0], bone: 'Neck', tag: 'ear' });
      const ey = eyeAt();
      X.orb([(ey[0] - 0.004) * s, ey[1], ey[2]], [0.01, 0.012, 0.012], { seg: 6, bone: 'Neck', tag: 'eye', mat: 'eye_dark' });
      for (const [leg, x0, z0] of [[s > 0 ? 0 : 1, FX, FZ], [s > 0 ? 2 : 3, HX, HZ]]) for (const d of [-1, 1]) {
        // onglons fendus : deux doigts par pied, et deux gardes derrière le paturon
        X.tube([[(x0 + d * 0.0195) * s, 0.034, z0 - 0.02], [(x0 + d * 0.0205) * s, 0.02, z0 + 0.022], [(x0 + d * 0.0215) * s, 0.005, z0 + 0.052]], [[0.019, 0.034], [0.016, 0.02], 0], { seg: 5, side: [1, 0, 0], bone: 'Knee' + leg, tag: 'hoof', mat: 'hoof_dark' });
        X.tube([[(x0 + d * 0.021) * s, 0.085, z0 - 0.026], [(x0 + d * 0.027) * s, 0.056, z0 - 0.05]], [0.0125, 0], { seg: 3, bone: 'Knee' + leg, tag: 'hoof', mat: 'hoof_dark' });
      }
    });
    // groin : disque plat au bout du museau, un peu retroussé
    X.tube([Hd(0.87, 0.003), Hd(0.935, 0.003), [0, DC[1] - DN[1] * 0.014, DC[2] - DN[2] * 0.014], DC], [[0.04, 0.036], [0.052, 0.0465], [0.06, 0.053], [0.057, 0.05]], { seg: 10, side: [1, 0, 0], bone: 'Neck', tag: 'disc', mat: 'snout_flesh' });
    // queue en tire-bouchon : monte, passe par-dessus vers l'arrière, redescend et refait un demi-tour en dérivant sur le côté
    const tp = [[0, 0.618, -0.572]], tr = [0.0115], N = 11, C = [0.642, -0.605];
    for (let i = 1; i <= N; i++) { const u = i / N, a = -0.62 + u * 8.6, R = 0.032 - 0.012 * u; tp.push([0.036 * u * u, C[0] + Math.sin(a) * R, C[1] + Math.cos(a) * R]); tr.push(i === N ? 0 : 0.011 - 0.006 * u); }
    X.tube(tp, tr, { seg: 4, bone: 'Tail', tag: 'tail' });
  },

  detail: (x, y, z) => (z > 0.45 && y > 0.3 ? 3 : y < 0.1 ? 2 : y < 0.3 ? 1.3 : 1), // plus de triangles pour la tête, les pieds, les articulations

  paint(c, K) {
    // L'atelier ne donne la nappe (et l'étiquette d'une pièce nette) qu'au premier texel de chaque triangle : on la garde pour les suivants.
    if (c.part !== undefined) _ptag = String(c.part)[0] === '#' ? c.tag : null;
    const tag = _ptag || c.tag, ax = Math.abs(c.x);
    const ht = ((c.y - O[1]) * AY + (c.z - O[2]) * AZ) / HL, hu = (c.y - O[1]) * AZ - (c.z - O[2]) * AY; // place le long de la tête (0 nuque, 1 groin) et au-dessus de son axe
    const pink = K.hex(0xe0ac9e), cream = K.hex(0xe9cbb7), rose = K.hex(0xd6938a), red = K.hex(0xc67a76), slate = K.hex(0x5b5557), halo = K.hex(0xa38f8d), mud = K.hex(0x8f7763), ink = [0.24, 0.13, 0.13];
    if (tag === 'eye') { const e = eyeAt(), d = Math.hypot(c.y - e[1], c.z - e[2]); return d < 0.006 ? [0.05, 0.04, 0.04] : K.mix(K.hex(0x5a3d2a), K.hex(0x2a1c15), K.sstep(0.007, 0.012, d)); }
    if (tag === 'hoof') return K.mix(K.hex(0x3f3833), K.hex(0x74675c), K.sstep(0.022, 0.045, c.y) * K.sstep(0.075, 0.05, c.y) * 0.7);
    if (tag === 'disc') { // groin : chair rose, deux naseaux, bord plus rouge
      const v = (c.y - DC[1]) * DU[1] + (c.z - DC[2]) * DU[2], nd = Math.hypot((ax - 0.02) / 0.0095, (v - 0.005 - (ax - 0.02) * 0.3) / 0.0135);
      const base = K.mix(K.hex(0xe3a29b), K.hex(0xc47c79), K.sstep(0.02, 0.054, Math.hypot(ax * 0.9, v)));
      return K.mix([0.2, 0.09, 0.09], base, K.sstep(0.85, 1.2, nd));
    }
    const n = K.fbm(c.x * 26, c.y * 26, c.z * 11, 3), g = K.fbm(c.x * 160, c.y * 160, c.z * 26, 2), lo = K.fbm(c.x * 7 + 5, c.y * 7, c.z * 6, 2);
    const leg = K.sstep(0.34, 0.24, c.y), head = K.sstep(0.44, 0.5, c.z) * K.sstep(0.28, 0.34, c.y);
    let col = K.mix(pink, cream, K.sstep(0.1, 0.9, c.ny) * 0.55); // dos crème sous les soies claires
    col = K.mix(col, rose, K.sstep(-0.2, -0.8, c.ny) * 0.4 * (1 - leg)); // dessous plus rose
    col = K.mix(col, rose, K.sstep(0.45, 0.75, lo) * 0.3); // rougeurs par plages
    col = K.mix(col, rose, leg * 0.3);
    col = K.mix(col, cream, K.sstep(0.07, 0.01, ax + (n - 0.5) * 0.04) * K.sstep(0.55, 0.9, c.ny) * 0.4); // raie de soies claires sur l'échine
    if (tag === 'ear') col = K.mix(K.mix(pink, rose, 0.55), red, K.sstep(0.1, -0.5, c.ny) * 0.45); // oreilles roses, plus rouges en dedans
    if (tag === 'tail') col = K.mix(pink, rose, 0.5);
    if (head > 0) {
      col = K.mix(col, rose, head * K.sstep(0.5, 0.95, ht) * 0.55); // bout du museau plus rose
      col = K.mix(col, red, head * K.sstep(0.6, 1, Math.sin(ht * HL * 230)) * K.sstep(0.55, 0.65, ht) * K.sstep(0.0, 0.03, hu) * 0.22); // plis du chanfrein
    }
    const pd = patch(c, K);
    col = K.mix(col, halo, K.sstep(0.3, 0.04, pd) * 0.5); // liseré gris-bleu autour des plaques
    col = K.mix(col, K.mix(slate, K.hex(0x494447), K.sstep(0.35, 0.7, n)), K.sstep(0.07, -0.05, pd) * 0.95); // plaques gris sombre, un peu marbrées
    if (head > 0) {
      const e = eyeAt(), de = Math.hypot(c.y - e[1], c.z - e[2]), side = K.sstep(0.035, 0.05, ax);
      col = K.mix(col, rose, K.sstep(0.03, 0.016, de) * side * 0.6); // paupières
      col = K.mix(col, ink, K.sstep(0.017, 0.0125, de) * side * 0.7); // tour de l'œil
      const mu = -0.041 + 0.032 * K.sstep(0.56, 0.4, ht); // fente de la bouche, qui remonte au coin
      col = K.mix(col, K.hex(0x9a5450), K.sstep(0.0065, 0.002, Math.abs(hu - mu)) * K.sstep(0.4, 0.46, ht) * K.sstep(0.95, 0.88, ht) * K.sstep(0.012, 0.028, ax) * 0.65);
    }
    col = K.mix(col, mud, K.sstep(0.17, 0.03, c.y + (n - 0.5) * 0.12) * 0.4); // pieds crottés
    col = K.mix(col, mud, K.sstep(0.5, 0.72, lo) * K.sstep(-0.1, -0.7, c.ny) * K.sstep(0.45, 0.3, c.y) * 0.3); // éclaboussures sous la panse
    const br = K.sstep(0.5, 0.9, g) * K.sstep(-0.5, 0.3, c.ny) * (1 - leg); // soies claires clairsemées, couchées vers l'arrière
    const k = 0.92 + 0.13 * n + 0.05 * (g - 0.5) + 0.045 * br;
    return [col[0] * k, col[1] * k, col[2] * k];
  }
};
