// scripts/beings/species/boar.mjs — Sanglier mâle adulte, à sa vraie taille : 0,92 m au garrot, 1,50 m du groin à la croupe, queue
// courte à toupet. Silhouette en coin : tête conique énorme (un tiers du corps) portée bas, épaules hautes et lourdes sous une crête
// de soies, dos qui descend vers une croupe étroite, pattes courtes et fines à onglons fendus, défenses qui montent de la mâchoire.
import { quadBones } from '../build.mjs';
import { makeBody } from '../sdf.mjs';

const FZ = 0.4, HZ = -0.4, FX = 0.112, HX = 0.105; // pattes avant / arrière (z), écart des pieds (x)
// Tête : axe de la nuque O au bout du groin T ; Hd(t, haut, côté) place un point le long de cet axe (t de 0 à 1), décalé vers le chanfrein.
const O = [0, 0.71, 0.45], T = [0, 0.45, 0.89], HL = Math.hypot(T[1] - O[1], T[2] - O[2]), AY = (T[1] - O[1]) / HL, AZ = (T[2] - O[2]) / HL;
const Hd = (t, up = 0, side = 0) => [side, O[1] + AY * t * HL + AZ * up, O[2] + AZ * t * HL - AY * up];
const DEF = { k: 0.045, bone: 'Spine', part: 'body', tag: 'coat' };
const RND = (i) => ((Math.imul(i + 1, 0x9e3779b1) >>> 8) % 1000) / 1000; // tirage fixe par mèche

function flesh(B) {
  // --- tronc : poitrail profond, garrot en bosse, ventre, croupe étroite et tombante
  B.ball([0, 0.595, 0.26], [0.192, 0.285, 0.26], { tag: 'chest' });
  B.ball([0, 0.775, 0.28], [0.095, 0.105, 0.22], { k: 0.08, tag: 'withers' });
  B.cone([0, 0.58, 0.04], [0, 0.6, -0.22], 0.245, 0.176, { s: [0.82, 1, 1], k: 0.06, tag: 'belly' });
  B.ball([0, 0.59, -0.395], [0.14, 0.15, 0.2], { k: 0.06, tag: 'rump' });
  B.chain([[0, 0.795, 0.42], [0, 0.83, 0.27], [0, 0.8, 0.03], [0, 0.755, -0.2]], [0.04, 0.05, 0.045, 0.03], { s: [0.56, 1, 1], k: 0.03, tag: 'crest' }); // crête de soies
  // --- encolure courte et massive, puis la tête
  B.set({ bone: 'Neck', part: 'head' });
  B.cone([0, 0.655, 0.31], Hd(0.05, -0.03), 0.215, 0.15, { k: 0.08, s: [0.8, 1, 1], tag: 'neck' });
  B.ball(Hd(0.1, 0), [0.105, 0.12, 0.13], { k: 0.05, tag: 'skull' });
  B.cone(Hd(0.25, 0.015), Hd(0.9, 0.002), 0.09, 0.044, { k: 0.04, tag: 'snout' }); // chanfrein droit jusqu'au groin
  B.cone(Hd(0.18, -0.085), Hd(0.86, -0.04), 0.075, 0.03, { k: 0.03, tag: 'jaw' }); // mâchoire
  B.both((s) => {
    B.ball(Hd(0.13, -0.07, 0.07 * s), [0.06, 0.1, 0.085], { k: 0.05, tag: 'cheek' }); // bajoues
    B.ball(Hd(0.28, 0.064, 0.056 * s), 0.034, { k: 0.03, tag: 'brow' }); // arcade
    B.ball(Hd(0.31, -0.012, 0.07 * s), [0.03, 0.034, 0.06], { k: 0.03, tag: 'cheek' }); // pommette
    B.ball(Hd(0.73, -0.014, 0.042 * s), [0.028, 0.03, 0.04], { k: 0.025, tag: 'snout' }); // bourrelet de la canine
  });
  B.both((s) => B.ball(Hd(0.4, 0.05, 0.085 * s), 0.024, { k: 0.02, cut: true, bone: 'Neck', part: 'head', tag: 'snout' })); // larmier : creux devant l'œil
  B.both((s) => {
    const f = s > 0 ? 0 : 1, h = s > 0 ? 2 : 3;
    // antérieur : épaule dans le tronc, avant-bras court, canon fin
    B.set({ part: 'legF', bone: 'Hip' + f, tag: 'leg' });
    B.cone([0.135 * s, 0.58, FZ - 0.04], [0.12 * s, 0.4, FZ - 0.01], 0.115, 0.066, { s: [0.6, 1, 1], k: 0.07, tag: 'shoulder' });
    B.cone([0.118 * s, 0.41, FZ - 0.016], [FX * s, 0.235, FZ], 0.066, 0.034, { k: 0.035, s: [0.8, 1, 1.22] });
    B.set({ bone: 'Knee' + f });
    B.cone([FX * s, 0.235, FZ], [FX * s, 0.09, FZ - 0.004], 0.035, 0.029, { k: 0.025 });
    B.ball([FX * s, 0.232, FZ + 0.01], [0.034, 0.04, 0.036], { k: 0.02 }); // genou (carpe)
    B.cone([FX * s, 0.09, FZ - 0.004], [FX * s, 0.045, FZ + 0.012], 0.031, 0.032, { k: 0.02, tag: 'foot' });
    // postérieur : jambon plat, jarret en arrière, canon
    B.set({ part: 'legH', bone: 'Hip' + h, tag: 'leg' });
    B.ball([0.085 * s, 0.545, HZ + 0.015], [0.088, 0.15, 0.16], { k: 0.06, tag: 'ham' });
    B.cone([0.108 * s, 0.45, HZ + 0.08], [HX * s, 0.27, HZ - 0.055], 0.09, 0.038, { k: 0.04, s: [0.74, 1, 1] });
    B.set({ bone: 'Knee' + h });
    B.cone([HX * s, 0.27, HZ - 0.055], [HX * s, 0.09, HZ - 0.015], 0.034, 0.028, { k: 0.025 });
    B.ball([HX * s, 0.278, HZ - 0.078], [0.026, 0.036, 0.03], { k: 0.025 }); // pointe du jarret
    B.cone([HX * s, 0.09, HZ - 0.015], [HX * s, 0.045, HZ + 0.005], 0.03, 0.031, { k: 0.02, tag: 'foot' });
  });
  // --- queue fine, toupet au bout
  B.set({ part: 'tail', bone: 'Tail', tag: 'tail' });
  B.chain([[0, 0.69, -0.57], [0, 0.63, -0.628], [0, 0.535, -0.656]], [0.024, 0.014, 0.0115], { k: 0.014 });
  B.chain([[0, 0.535, -0.656], [0, 0.485, -0.665], [0, 0.43, -0.67]], [0.0115, 0.025, 0.009], { k: 0.012, s: [0.72, 1, 1], tag: 'tuft' });
}

// La chair, relue pour poser les pièces nettes juste sur la peau (yeux, soies de la crête).
let _B = null, _eye = null, _top = null, _ptag = null;
const body = () => { if (!_B) { _B = makeBody(DEF); flesh(_B); } return _B; };
function onSkin(p, d) { const B = body(), q = p.slice(); for (let i = 0; i < 80; i++) { const e = B.dist(q[0], q[1], q[2]); if (Math.abs(e) < 2e-4) break; q[0] += d[0] * e * 0.8; q[1] += d[1] * e * 0.8; q[2] += d[2] * e * 0.8; } return q; }
const topY = (z) => onSkin([0, 1.3, z], [0, -1, 0])[1];
const topAt = (z) => { if (!_top) _top = Array.from({ length: 111 }, (_, i) => topY(-0.6 + i * 0.01)); const u = Math.max(0, Math.min(109.999, (z + 0.6) * 100)), i = u | 0; return _top[i] + (_top[i + 1] - _top[i]) * (u - i); }; // ligne du dos, en table
const eyeAt = () => _eye || (_eye = onSkin([0.3, Hd(0.305, 0.048)[1], Hd(0.305, 0.048)[2]], [-1, 0, 0]));

export default {
  key: 'beast_boar', kind: 'boar', h: 0.0065, tris: 2950, tex: 512, mat: 'fur', sigma: 0.03,
  mats: { tusk_ivory: { rough: 0.45 }, hoof_dark: { rough: 0.6 }, eye_amber: { rough: 0.25 }, nose_dark: { rough: 0.5 } },
  body: DEF,
  bones: quadBones({ spine: [0, 0.62, 0], neck: [0, 0.66, 0.36], tail: [0, 0.69, -0.565], front: { hip: [0.115, 0.54, FZ - 0.02], knee: [FX, 0.235, FZ] }, hind: { hip: [0.1, 0.6, HZ + 0.06], knee: [HX, 0.27, HZ - 0.055] } }),
  flesh,

  parts(X) {
    X.both((s) => {
      // oreilles petites, dressées, velues
      const e0 = Hd(-0.03, 0.07, 0.078 * s);
      X.tube([e0, [e0[0] + 0.024 * s, e0[1] + 0.05, e0[2] - 0.006], [e0[0] + 0.04 * s, e0[1] + 0.096, e0[2] - 0.012], [e0[0] + 0.046 * s, e0[1] + 0.13, e0[2] - 0.02]], [[0.038, 0.016], [0.05, 0.013], [0.033, 0.009], 0], { seg: 6, side: [0.75, 0, -0.66 * s], bone: 'Neck', tag: 'ear' });
      // petits yeux, haut sur la tête
      const ey = eyeAt();
      X.orb([(ey[0] - 0.004) * s, ey[1], ey[2]], [0.011, 0.0125, 0.0125], { seg: 6, bone: 'Neck', tag: 'eye', mat: 'eye_amber' });
      // défenses : sortent de la mâchoire, montent en se courbant vers l'arrière et le dehors ; grès (canines du haut) courts, retroussés
      X.tube([Hd(0.775, -0.03, 0.03 * s), Hd(0.765, -0.01, 0.058 * s), Hd(0.725, 0.03, 0.081 * s), Hd(0.645, 0.056, 0.085 * s)], [0.014, 0.014, 0.01, 0], { seg: 5, bone: 'Neck', tag: 'tusk', mat: 'tusk_ivory' });
      X.tube([Hd(0.74, -0.016, 0.04 * s), Hd(0.735, -0.004, 0.07 * s), Hd(0.71, 0.02, 0.084 * s)], [0.012, 0.0105, 0], { seg: 4, bone: 'Neck', tag: 'tusk', mat: 'tusk_ivory' });
      for (const [leg, x0, z0] of [[s > 0 ? 0 : 1, FX, FZ], [s > 0 ? 2 : 3, HX, HZ]]) for (const d of [-1, 1]) {
        // onglons fendus : deux doigts par pied, et deux gardes derrière le paturon
        X.tube([[(x0 + d * 0.0175) * s, 0.034, z0 - 0.022], [(x0 + d * 0.019) * s, 0.02, z0 + 0.03], [(x0 + d * 0.021) * s, 0.004, z0 + 0.062]], [[0.0185, 0.034], [0.016, 0.02], 0], { seg: 5, side: [1, 0, 0], bone: 'Knee' + leg, tag: 'hoof', mat: 'hoof_dark' });
        X.tube([[(x0 + d * 0.019) * s, 0.086, z0 - 0.02], [(x0 + d * 0.025) * s, 0.058, z0 - 0.045]], [0.0135, 0], { seg: 4, bone: 'Knee' + leg, tag: 'hoof', mat: 'hoof_dark' });
      }
    });
    // groin : disque plat au bout du museau
    X.tube([Hd(0.93), Hd(0.985, 0.001), Hd(1.0, 0.002)], [0.043, 0.05, 0.045], { seg: 8, bone: 'Neck', tag: 'disc', mat: 'nose_dark' });
    // soies de la crête : lames couchées vers l'arrière, serrées et inégales, de la nuque au milieu du dos (elles suivent l'encolure quand la tête plonge)
    for (let i = 0; i < 25; i++) {
      const z = 0.485 - i * 0.03, u = Math.min(1, i / 24 * 1.3 + 0.1), hgt = (0.018 + 0.07 * u * (1 - u)) * (0.7 + 0.6 * RND(i)), x = 0, za = z - 0.045 - hgt * 0.5, yb = topY(z - 0.03) - 0.02;
      X.add([x, topY(z + 0.028) - 0.012, z + 0.028, x + 0.016, yb, z - 0.03, x - 0.016, yb, z - 0.03, x * 0.5, topY(za) + hgt, za], [0, 1, 2, 0, 3, 1, 1, 3, 2, 2, 3, 0], { bone: 'Spine', bone2: 'Neck', along: [[0, 0.9, 0.27], [0, 0.9, 0.53]], tag: 'mane' });
    }
  },

  detail: (x, y, z) => (z > 0.45 && y > 0.3 ? 3.5 : y < 0.1 ? 2 : y < 0.32 ? 1.3 : 1), // plus de triangles pour la tête, les pieds, les articulations

  paint(c, K) {
    // L'atelier ne donne la nappe (et l'étiquette d'une pièce nette) qu'au premier texel de chaque triangle : on la garde pour les suivants.
    if (c.part !== undefined) _ptag = String(c.part)[0] === '#' ? c.tag : null;
    const tag = _ptag || c.tag, ax = Math.abs(c.x), lerp = (a, b, t) => a + (b - a) * t;
    const ht = ((c.y - O[1]) * AY + (c.z - O[2]) * AZ) / HL, hu = (c.y - O[1]) * AZ - (c.z - O[2]) * AY; // place le long de la tête (0 nuque, 1 groin) et au-dessus de son axe
    const coat = K.hex(0x8a7965), dark = K.hex(0x5e534a), blk = K.hex(0x473e38), pale = K.hex(0xbfb09a), rust = K.hex(0x8f6f52), ink = [0.15, 0.12, 0.11];
    if (tag === 'eye') { const e = eyeAt(), d = Math.hypot(c.y - e[1], c.z - e[2]); return d < 0.0055 ? [0.07, 0.055, 0.045] : K.mix(K.hex(0xb8832c), K.hex(0x66441a), K.sstep(0.007, 0.012, d)); }
    if (tag === 'tusk') return K.mix(K.hex(0xb9a37a), K.hex(0xf0e8d2), K.sstep(-0.02, 0.025, hu));
    if (tag === 'hoof') return K.mix(K.hex(0x3b3530), K.hex(0x66594d), K.sstep(0.03, 0.055, c.y) * K.sstep(0.075, 0.06, c.y) * 0.7);
    if (tag === 'disc') { const nd = Math.hypot((ax - 0.017) / 0.009, (hu - 0.004) / 0.013); return nd < 1 ? [0.1, 0.075, 0.07] : K.mix(K.hex(0x705750), K.hex(0x4a3b37), K.sstep(0.02, 0.046, Math.hypot(ax, hu))); }
    const leg = K.sstep(0.47, 0.35, c.y), head = c.z > 0.3 ? K.sstep(-0.1, 0.03, ht) * K.sstep(-0.21, -0.15, hu) : 0;
    // soies : mèches allongées dans le sens du poil (vers l'arrière sur le tronc, vers le bas sur les pattes, vers le groin sur la tête)
    const nb = K.fbm(c.x * 42, c.y * 42, c.z * 10, 3), nl = K.fbm(c.x * 42, c.y * 11, c.z * 42, 3), nh = K.fbm(c.x * 46, hu * 46, ht * HL * 12, 3);
    const dn = Math.max(leg, c.nz * c.nz), n = lerp(lerp(nb, nl, dn), nh, head), g = lerp(K.fbm(c.x * 150, c.y * 150, c.z * 28, 2), K.fbm(c.x * 150, c.y * 28, c.z * 150, 2), dn), m = K.fbm(c.x * 5, c.y * 5, c.z * 4, 2);
    let col = K.mix(coat, dark, K.sstep(0.2, 0.9, c.ny + (n - 0.5) * 0.7)); // échine sombre
    col = K.mix(col, dark, K.sstep(0.2, 0.03, topAt(c.z) - c.y + (n - 0.5) * 0.08) * 0.85); // bande sombre sous la crête
    col = K.mix(col, rust, K.sstep(0.35, 0.75, m) * 0.3); // flancs roussis par plaques
    col = K.mix(col, dark, K.sstep(0.02, 0.3, c.z) * K.sstep(0.5, 0.8, c.y) * 0.45); // épaules sous la crinière
    col = K.mix(col, pale, K.sstep(0.42, 0.78, g) * 0.26 * K.sstep(0.95, 0.4, c.ny)); // pointes claires des soies sur les flancs
    col = K.mix(col, dark, K.sstep(0.55, 0.42, c.y) * 0.6); // bas des flancs, ventre
    col = K.mix(col, K.mix(blk, K.hex(0x3f3631), K.sstep(0.3, 0.12, c.y)), leg); // pattes noires, plus sombres vers l'onglon
    if (head > 0) {
      let hc = K.mix(coat, dark, K.sstep(-0.03, 0.06, hu) * 0.85); // front et chanfrein sombres
      hc = K.mix(hc, pale, K.sstep(0.015, -0.05, hu) * K.sstep(0.0, 0.2, ht) * K.sstep(0.95, 0.6, ht) * (0.25 + 0.5 * n)); // bajoues et mâchoire grisonnantes
      hc = K.mix(hc, pale, K.sstep(0.022, 0.006, Math.abs(hu + 0.058)) * K.sstep(0.3, 0.42, ht) * K.sstep(0.8, 0.62, ht) * 0.55); // trait clair de la lèvre
      hc = K.mix(hc, blk, K.sstep(0.5, 0.93, ht) * K.sstep(-0.07, -0.03, hu) * 0.85); // dessus du groin sombre
      hc = K.mix(hc, ink, K.sstep(0.008, 0.003, Math.abs(hu + 0.039)) * K.sstep(0.4, 0.48, ht) * K.sstep(0.035, 0.045, ax) * 0.85); // fente de la bouche
      const e = eyeAt(); hc = K.mix(hc, ink, K.sstep(0.03, 0.012, Math.hypot(c.y - e[1], c.z - e[2])) * K.sstep(0.03, 0.05, ax) * 0.8); // tour de l'œil
      col = K.mix(col, hc, head);
    }
    col = K.mix(col, blk, K.sstep(0.08, 0.025, ax + (n - 0.5) * 0.04) * K.sstep(0.12, 0.04, topAt(c.z) - c.y) * K.sstep(-0.3, -0.18, c.z) * K.sstep(0.53, 0.46, c.z) * 0.8); // raie noire de la crête
    if (tag === 'mane') col = K.mix(blk, K.hex(0x8f7f6a), K.sstep(0.008, 0.034, c.y - topAt(c.z)) * 0.5); // soies noires à pointe claire
    if (tag === 'ear') col = c.nz > 0.15 ? K.mix(K.hex(0x7a6258), blk, K.sstep(0.4, 0.8, n)) : blk;
    if (tag === 'tail' || tag === 'tuft') col = K.mix(dark, blk, K.sstep(0.56, 0.5, c.y));
    const k = 0.8 + 0.34 * n + 0.12 * (g - 0.5);
    if (c.ny > 0.4 && c.part === 'body') { // soies claires sur le dos
      const br = K.sstep(0.45, 0.75, K.fbm(c.x * 60, c.y * 8, c.z * 60, 2)) * K.sstep(0.4, 0.8, c.ny);
      col = K.mix(col, K.hex(0xc8b48e), br * 0.75);
    }
    return [col[0] * k, col[1] * k, col[2] * k];
  }
};
