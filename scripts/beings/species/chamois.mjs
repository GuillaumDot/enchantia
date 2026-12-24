// scripts/beings/species/chamois.mjs — Chamois adulte, à sa vraie taille : 0,78 m au garrot, 1,15 m du nez à la croupe, queue de 0,06 m.
// Trapu, encolure courte portée haute, pattes solides aux sabots fendus, petites cornes noires (0,22 m) droites puis en crochet vers
// l'arrière. Masque : joues et gorge blanches, bande sombre du mufle à l'oreille par l'œil. Robe brun sombre, raie de mulet, pattes
// sombres, ventre pâle, miroir clair. Chair fondue os par os ; pièces nettes : cornes, oreilles, yeux, truffe (os Neck), sabots (bas de patte).
import { quadBones } from '../build.mjs';

const FZ = 0.29, HZ = -0.29, FX = 0.08, HX = 0.085; // sabots avant / arrière (z), écart des pattes (x)
// Repère de la tête : origine au cœur du crâne, u vers le mufle, v vers le sommet du crâne ; tête penchée de TILT sous l'horizontale.
const P0 = [0, 0.94, 0.505], TILT = 0.5, CT = Math.cos(TILT), ST = Math.sin(TILT), RH = [TILT, 0, 0];
const hd = (u, v, x = 0) => [x, P0[1] - u * ST + v * CT, P0[2] + u * CT + v * ST];
const EYE = [0.062, 0.014], HORN = [0.022, 0.05, 0.017], NOSE = [0.19, -0.019]; // œil (u, v), pied de corne (u, v, x), truffe (u, v)
const HEAD = ['skull', 'muzzle', 'jaw', 'cheek', 'brow'];
let BODY = null, EX = 0.045, LAST = ''; // chair gardée pour poser les yeux sur la peau ; dernière nappe vue par paint (voir paint)

// Solide à facettes (onglon) : faces = polygones convexes de points [x, y, z] ; sommets non partagés = arêtes vives.
function solid(X, faces, o) {
  const pos = [], tri = [];
  for (const f of faces) { const b = pos.length / 3; for (const p of f) pos.push(...p); for (let i = 1; i + 1 < f.length; i++) tri.push(b, b + i, b + i + 1); }
  return X.add(pos, tri, o);
}

export default {
  key: 'beast_chamois', kind: 'chamois', h: 0.0047, tris: 2700, tex: 512, mat: 'fur', sigma: 0.025,
  mats: { horn_bone: { rough: 0.55 }, hoof_dark: { rough: 0.5 }, eye_amber: { rough: 0.25 }, nose_dark: { rough: 0.4 } },
  body: { k: 0.04, bone: 'Spine', part: 'body', tag: 'coat' },
  bones: quadBones({ spine: [0, 0.62, 0], neck: [0, 0.66, 0.3], tail: [0, 0.7, -0.425],
    front: { hip: [0.08, 0.61, FZ - 0.01], knee: [FX, 0.272, FZ] }, hind: { hip: [0.075, 0.655, HZ - 0.02], knee: [HX, 0.32, HZ - 0.055] } }),

  flesh(B) {
    BODY = B;
    // tronc : cage profonde, garrot un peu sorti, rein court et plein, croupe ronde
    B.ball([0, 0.588, 0.14], [0.135, 0.178, 0.245]); // cage thoracique
    B.ball([0, 0.714, 0.18], [0.05, 0.04, 0.11], { k: 0.06 }); // garrot
    B.cone([0, 0.598, 0.0], [0, 0.622, -0.2], 0.158, 0.14, { s: [0.88, 1, 1] }); // rein, ventre à peine relevé
    B.ball([0, 0.6, -0.03], [0.144, 0.152, 0.2], { k: 0.05 }); // panse : le tonneau s'élargit derrière les épaules
    B.ball([0, 0.628, -0.265], [0.122, 0.135, 0.165]); // croupe
    B.ball([0, 0.605, 0.3], [0.086, 0.118, 0.078], { k: 0.05 }); // poitrail
    B.cone([0, 0.696, -0.422], [0, 0.654, -0.45], 0.021, 0.013, { bone: 'Tail', tag: 'tail', k: 0.02 }); // queue courte, plaquée
    // encolure courte et forte, portée haute
    B.set({ bone: 'Neck', part: 'head', tag: 'neck' });
    B.cone([0, 0.664, 0.272], [0, 0.795, 0.37], 0.106, 0.093, { k: 0.08, s: [0.76, 1, 1] });
    B.cone([0, 0.795, 0.37], [0, 0.92, 0.432], 0.093, 0.068, { k: 0.06, s: [0.78, 1, 1] });
    // tête courte et triangulaire : boîte crânienne, front bombé, chanfrein droit, bout du nez, mâchoire, joues, arcades
    B.ball(hd(0, 0), [0.054, 0.054, 0.068], { rot: RH, tag: 'skull', k: 0.03 });
    B.ball(hd(0.05, 0.02), [0.042, 0.03, 0.05], { rot: RH, tag: 'skull', k: 0.03 }); // front
    B.cone(hd(0.06, 0), hd(0.165, -0.016), 0.045, 0.026, { s: [0.8, 1, 1], tag: 'muzzle', k: 0.03 }); // chanfrein
    B.ball(hd(0.172, -0.021), [0.021, 0.024, 0.024], { rot: RH, tag: 'muzzle', k: 0.02 }); // bout du nez
    B.cone(hd(0, -0.05), hd(0.158, -0.043), 0.034, 0.015, { s: [0.78, 1, 1], tag: 'jaw', k: 0.022 }); // mâchoire
    B.both((s) => {
      B.ball(hd(0.01, -0.038, 0.032 * s), [0.024, 0.044, 0.048], { rot: RH, tag: 'cheek', k: 0.028 }); // joue
      B.ball(hd(0.058, 0.024, 0.043 * s), [0.018, 0.017, 0.03], { rot: RH, tag: 'brow', k: 0.02 }); // arcade
    });
    B.both((s) => {
      const f = s > 0 ? 0 : 1, h = s > 0 ? 2 : 3;
      // antérieur : omoplate plaquée, bras, coude, avant-bras, genou, canon, boulet, paturon
      B.set({ part: 'legF', bone: 'Hip' + f, tag: 'leg' });
      B.cone([0.072 * s, 0.695, 0.195], [0.086 * s, 0.575, 0.32], 0.072, 0.064, { s: [0.5, 1, 1], k: 0.06, tag: 'coat', part: 'body' }); // omoplate
      B.cone([0.086 * s, 0.57, 0.315], [0.086 * s, 0.475, 0.245], 0.062, 0.052, { s: [0.62, 1, 1], k: 0.05 }); // bras
      B.ball([0.086 * s, 0.468, 0.22], [0.021, 0.03, 0.028], { k: 0.03 }); // pointe du coude
      B.cone([0.086 * s, 0.465, 0.258], [FX * s, 0.275, FZ], 0.056, 0.031, { s: [0.7, 1, 1], k: 0.035 }); // avant-bras
      B.set({ bone: 'Knee' + f });
      B.ball([FX * s, 0.27, FZ + 0.004], [0.028, 0.034, 0.032], { k: 0.018 }); // genou
      B.cone([FX * s, 0.27, FZ], [FX * s, 0.1, FZ - 0.016], 0.027, 0.023, { k: 0.02, s: [0.88, 1, 1] }); // canon
      B.ball([FX * s, 0.095, FZ - 0.018], [0.025, 0.027, 0.029], { k: 0.015 }); // boulet
      B.cone([FX * s, 0.095, FZ - 0.016], [FX * s, 0.05, FZ - 0.002], 0.0225, 0.022, { k: 0.012, tag: 'pastern' }); // paturon
      // postérieur : cuisse large, fesse, jambe oblique, jarret, canon
      B.set({ part: 'legH', bone: 'Hip' + h });
      B.cone([0.072 * s, 0.63, HZ], [0.092 * s, 0.49, HZ + 0.105], 0.105, 0.07, { s: [0.52, 1, 1], k: 0.06, part: 'body' }); // cuisse
      B.cone([0.056 * s, 0.615, HZ - 0.088], [0.082 * s, 0.44, HZ - 0.035], 0.062, 0.034, { s: [0.75, 1, 1], k: 0.05, part: 'body' }); // fesse, arrière de la cuisse
      B.cone([0.092 * s, 0.5, HZ + 0.09], [HX * s, 0.32, HZ - 0.055], 0.064, 0.032, { s: [0.7, 1, 1], k: 0.035 }); // jambe, du grasset au jarret
      B.set({ bone: 'Knee' + h });
      B.ball([HX * s, 0.332, HZ - 0.078], [0.019, 0.028, 0.022], { k: 0.02 }); // pointe du jarret
      B.cone([HX * s, 0.32, HZ - 0.055], [HX * s, 0.1, HZ - 0.03], 0.029, 0.023, { k: 0.02, s: [0.86, 1, 1] }); // canon
      B.ball([HX * s, 0.095, HZ - 0.032], [0.025, 0.027, 0.029], { k: 0.015 }); // boulet
      B.cone([HX * s, 0.095, HZ - 0.03], [HX * s, 0.05, HZ - 0.008], 0.0225, 0.022, { k: 0.012, tag: 'pastern' }); // paturon
    });
  },

  parts(X) {
    const B = BODY, e = hd(EYE[0], EYE[1]); let x = 0.12; while (x > 0 && B.dist(x, e[1], e[2]) > 0) x -= 0.001; EX = x - 0.007; // l'œil affleure la peau
    X.both((s) => {
      // oreille : cornet pointu, planté derrière la corne, tourné vers l'avant et le dehors
      const eb = hd(-0.032, 0.024, 0.038 * s), E = (dx, dy, dz) => [eb[0] + dx * s, eb[1] + dy, eb[2] + dz];
      X.tube([E(-0.006, -0.008, 0.002), E(0.022, 0.026, -0.008), E(0.05, 0.06, -0.018), E(0.074, 0.098, -0.03)], [[0.015, 0.013], [0.023, 0.009], [0.02, 0.006], 0], { seg: 6, side: [1, 0, -0.9 * s], bone: 'Neck', tag: 'ear' });
      // œil : grand, sur le côté de la tête, sous le pied de la corne
      X.orb([EX * s, e[1], e[2]], [0.012, 0.015, 0.018], { seg: 6, bone: 'Neck', tag: 'eye', mat: 'eye_amber' });
      // corne : monte droit, à peine penchée vers l'avant, puis se recourbe en crochet serré vers l'arrière et le bas
      const hb = hd(HORN[0], HORN[1], HORN[2] * s), C = (dx, dy, dz) => [hb[0] + dx * s, hb[1] + dy, hb[2] + dz];
      X.tube([C(-0.001, -0.014, -0.002), C(0.002, 0.045, 0.006), C(0.007, 0.095, 0.01), C(0.012, 0.135, 0.007), C(0.016, 0.157, -0.006), C(0.019, 0.162, -0.027), C(0.021, 0.152, -0.046), C(0.022, 0.131, -0.054)], [0.013, 0.0118, 0.0104, 0.009, 0.0078, 0.0066, 0.005, 0], { seg: 6, bone: 'Neck', tag: 'horn', mat: 'horn_bone' });
      // sabots fendus : deux onglons à facettes par pied, pointe en avant
      for (const [leg, cx, cz] of [[s > 0 ? 0 : 1, FX, FZ], [s > 0 ? 2 : 3, HX, HZ]]) for (const d of [-1, 1]) {
        const P = (dx, y, dz) => [(cx + d * dx) * s, y, cz + dz];
        const S0 = P(0.002, 0, -0.03), S1 = P(0.027, 0, -0.028), S3 = P(0.027, 0, 0.01), S2 = P(0.008, 0, 0.044), T0 = P(0.002, 0.048, -0.03), T1 = P(0.0245, 0.048, -0.028), T3 = P(0.024, 0.051, 0.002), T2 = P(0.008, 0.055, 0.012);
        solid(X, [[S0, S1, S3, S2], [T2, T3, T1, T0], [S1, S0, T0, T1], [S3, S1, T1, T3], [S2, S3, T3, T2], [S0, S2, T2, T0]], { bone: 'Knee' + leg, tag: 'hoof', mat: 'hoof_dark' });
      }
    });
    X.orb(hd(NOSE[0], NOSE[1]), [0.019, 0.016, 0.012], { seg: 6, bone: 'Neck', tag: 'nose', mat: 'nose_dark' });
  },

  detail: (x, y, z) => (z > 0.42 && y > 0.84 ? 4 : y < 0.1 ? 2 : 1), // plus de triangles pour la tête et les pieds

  paint(c, K) {
    // build.mjs remplace c.part (n° de nappe) par son nom au premier texel d'un triangle, puis le perd aux suivants : on garde le dernier
    // nom vu, et une pièce nette (nappe « #n:étiquette ») reprend son étiquette au lieu de celle de la chair voisine.
    if (c.part !== undefined) LAST = c.part;
    const part = LAST || '', tag = part[0] === '#' ? part.slice(part.indexOf(':') + 1) : c.tag, ax = Math.abs(c.x), out = c.nx * Math.sign(c.x); // out : 1 vers le dehors
    const coat = K.hex(0x7c5a41), warm = K.hex(0x966e4b), dark = K.hex(0x4e3a2e), black = K.hex(0x34271f), belly = K.hex(0xd6c3a2), white = K.hex(0xf4eee0), cream = K.hex(0xe8d9b8);
    const hu = (c.z - P0[2]) * CT - (c.y - P0[1]) * ST, hv = (c.y - P0[1]) * CT + (c.z - P0[2]) * ST; // place dans le repère de la tête
    if (tag === 'eye') { // iris ambré sombre, pupille couchée dans l'axe de la tête
      const e = hd(EYE[0], EYE[1]), dy = c.y - e[1], dz = c.z - e[2], du = dz * CT - dy * ST, dv = dy * CT + dz * ST;
      if (Math.abs(du) < 0.0095 && Math.abs(dv) < 0.0045) return [0.05, 0.04, 0.035];
      return K.mix(K.hex(0xa06c2a), [0.08, 0.06, 0.05], K.sstep(0.011, 0.016, Math.hypot(du, dv * 1.25)));
    }
    if (tag === 'nose') { const nos = Math.hypot(ax - 0.009, hv - NOSE[1] + 0.002) < 0.0042 && c.nz > 0.1; return nos ? [0.04, 0.035, 0.035] : K.mix([0.12, 0.105, 0.1], [0.23, 0.21, 0.2], K.sstep(0.3, 0.9, c.ny)); } // truffe noire, naseaux, luisante dessus
    if (tag === 'hoof') { const w = K.fbm(c.x * 200, c.y * 50, c.z * 200, 2); return K.mix(K.mix([0.115, 0.1, 0.095], [0.2, 0.18, 0.165], K.sstep(0.036, 0.052, c.y) * 0.6 + w * 0.35), [0.3, 0.27, 0.24], K.sstep(0.007, 0, c.y) * 0.5); } // corne sombre striée, couronne à peine plus claire, bord d'usure
    if (tag === 'horn') { // corne noire annelée au pied, polie au crochet
      const hb = hd(HORN[0], HORN[1]), t = c.y - hb[1], ring = 0.5 + 0.5 * Math.sin(t * 520 + K.noise(c.x * 90, c.y * 20, c.z * 90) * 2.5);
      return K.mix(K.mix(K.hex(0x2b2522), K.hex(0x554b43), ring * ring * K.sstep(0.12, 0.0, t) * 0.75), K.hex(0x1b1716), K.sstep(0.1, 0.16, t));
    }
    const nk = K.sstep(0.98, 1.1, c.y + c.z), leg = tag === 'leg' || tag === 'pastern'; // nk : 1 sur l'encolure et la tête
    const fy = leg || nk > 0.5 ? 1 : 0, n = K.fbm(c.x * 30, c.y * (fy ? 12 : 30), c.z * (fy ? 30 : 12), 3), g = K.fbm(c.x * 110, c.y * (fy ? 50 : 110), c.z * (fy ? 110 : 50), 2), big = K.fbm(c.x * 6 + 3, c.y * 6, c.z * 4, 2), k = 0.86 + 0.24 * n + 0.1 * (g - 0.5); // mèches dans le sens du poil
    if (tag === 'ear') { // dos brun bordé de noir, pavillon crème au creux plus sombre
      const t = K.sstep(0.98, 1.08, c.y), f = c.nz * 0.74 + out * 0.67; // f : 1 au creux du pavillon, -1 au dos
      const col = f > 0 ? K.mix(K.mix(K.hex(0x6a4c3a), black, t * 0.5), K.mix(K.hex(0xb89a7c), white, K.sstep(0, 0.5, t)), K.sstep(0.25, 0.7, f)) : K.mix(K.mix(coat, dark, 0.45), black, K.sstep(0.6, 1, t) * 0.6 + K.sstep(-0.5, 0, f) * 0.4);
      return [col[0] * k, col[1] * k, col[2] * k];
    }
    // robe : brun sombre, dessus plus foncé, bas des flancs plus chaud, raie de mulet noire du garrot à la queue, prolongée en crinière sur la nuque
    const top = c.ny * (1 - nk) + (c.ny * 0.45 - c.nz * 0.85) * nk, side = K.sstep(0.35, 0.8, out) * (1 - nk); // top : 1 sur l'échine ou la nuque ; side : flanc
    let col = K.mix(coat, warm, K.sstep(0.35, 0.7, big) * 0.4 + K.sstep(0.25, -0.35, top) * K.sstep(0.68, 0.54, c.y) * 0.45);
    col = K.mix(col, dark, K.sstep(-0.15, 0.85, top + (n - 0.5) * 0.5) * 0.5); // dessus plus sombre
    col = K.mix(col, black, K.sstep(0.036, 0.014, ax + (n - 0.5) * 0.02) * K.sstep(0.35, 0.75, top) * 0.88); // raie de mulet
    col = K.mix(col, dark, K.sstep(0.3, 0.75, c.nz) * K.sstep(0.7, 0.6, c.y) * K.sstep(0.3, 0.36, c.z) * (1 - nk * 0.5) * 0.45); // poitrail sombre
    col = K.mix(col, dark, side * K.sstep(0.64, 0.5, c.y + (n - 0.5) * 0.06) * (K.sstep(0.14, 0.24, c.z) + K.sstep(-0.16, -0.26, c.z)) * 0.42); // épaule et cuisse foncées, vers les pattes
    col = K.mix(col, dark, K.sstep(0.38, 0.12, Math.abs(c.ny + 0.42 + (n - 0.5) * 0.3)) * K.sstep(0.57, 0.5, c.y) * K.sstep(0.3, 0.2, Math.abs(c.z - 0.02)) * 0.55); // bande sombre au bas du flanc
    col = K.mix(col, belly, K.sstep(-0.45, -0.85, c.ny + (n - 0.5) * 0.5 + (big - 0.5) * 0.4) * K.sstep(0.62, 0.48, c.y) * (1 - nk) * 0.92); // ventre pâle
    if (leg) { // pattes noirâtres, fondues dans la robe en haut de l'avant-bras et de la jambe
      const d = K.sstep(0.53, 0.41, c.y + (n - 0.5) * 0.06);
      col = K.mix(col, K.mix(dark, black, K.sstep(0.3, 0.1, c.y) * 0.35 + (big - 0.5) * 0.3), d * 0.92);
      col = K.mix(col, K.hex(0x5a4232), K.sstep(-0.1, -0.7, out) * K.sstep(0.12, 0.3, c.y) * d * 0.5); // face interne un peu plus claire
    }
    if (c.z < -0.3) { // miroir clair autour de la queue, queue noire
      const m = K.sstep(-0.15, -0.55, c.nz) * K.sstep(1.05, 0.7, Math.hypot(c.x / 0.085, (c.y - 0.605) / 0.1) + (n - 0.5) * 0.3);
      col = K.mix(col, K.mix(belly, white, 0.5), m * 0.9);
      if (tag === 'tail') col = K.mix(col, black, 0.9);
    }
    if (nk > 0) { // tête et gorge : masque du chamois
      const face = K.sstep(-0.058, -0.028, hu + (n - 0.5) * 0.02) * K.sstep(-0.125, -0.1, hv) * nk; // 1 sur la tête, 0 sur l'encolure
      const zn = c.y < 0.8 ? 0.265 + (c.y - 0.665) * 0.815 : 0.375 + (c.y - 0.8) * 0.48, thr = K.sstep(0.03, 0.055, c.z - zn + (n - 0.5) * 0.02) * K.sstep(0.775, 0.83, c.y + (n - 0.5) * 0.04 - ax * 0.6); // gorge blanche, sous la mâchoire
      col = K.mix(col, white, thr * (1 - face) * 0.95);
      const vs = 0.014 - (hu > 0.062 ? 0.296 : 0.106) * (hu - 0.062), w = hu > 0.062 ? 0.0135 : 0.0135 - (0.062 - hu) * 0.05, dvs = hv - vs; // bande : du mufle à l'oreille par l'œil
      const band = K.sstep(w + 0.004, w - 0.002, Math.abs(dvs) + (g - 0.5) * 0.004) * K.sstep(-0.05, -0.03, hu) * K.sstep(0.012, 0.022, ax);
      const up = K.sstep(-0.004, 0.006, dvs); // 1 au-dessus de la bande
      let fc = K.mix(white, K.mix(cream, K.hex(0xcbb086), K.sstep(0.12, 0.02, hu) * 0.6), up); // joues blanches, front et chanfrein crème
      fc = K.mix(fc, K.mix(coat, dark, 0.5), up * K.sstep(0.03, -0.005, hu + (n - 0.5) * 0.02)); // sommet du crâne brun, derrière les cornes
      fc = K.mix(fc, black, band * 0.95);
      fc = K.mix(fc, black, K.sstep(0.165, 0.183, hu) * K.sstep(-0.04, -0.03, hv) * 0.9); // tour de la truffe
      const mo = -0.0365 - (0.17 - hu) * 0.04; fc = K.mix(fc, K.hex(0x3a2c26), K.sstep(0.0065, 0.002, Math.abs(hv - mo)) * K.sstep(0.115, 0.135, hu) * K.sstep(0.2, 0.5, Math.abs(c.nx)) * 0.55); // fente de la bouche
      const e = hd(EYE[0], EYE[1]), de = Math.hypot(ax - EX, c.y - e[1], c.z - e[2]); fc = K.mix(fc, black, K.sstep(0.027, 0.019, de) * 0.9); // tour de l'œil
      col = K.mix(col, fc, face);
    }
    if (tag !== 'ear' && c.ny > 0.35 && c.part === 'body') { // dos lisible : raie sombre bordee de clair
      const lite = K.sstep(0.03, 0.045, ax) * K.sstep(0.1, 0.07, ax) * K.sstep(0.35, 0.7, c.ny);
      col = K.mix(col, K.hex(0xc9b48a), lite * 0.8);
    }
    return [col[0] * k, col[1] * k, col[2] * k];
  }
};
