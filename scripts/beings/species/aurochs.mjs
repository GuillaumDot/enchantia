// scripts/beings/species/aurochs.mjs — Aurochs, taureau sauvage des prés et des landes, à sa vraie taille : 1,75 m au garrot, 3,0 m du
// mufle à la croupe, 0,85 m de large aux épaules. Bien plus haut et plus sec qu'une vache : garrot en bosse, avant-train massif, dos
// qui descend vers une croupe plus étroite et plus basse (1,52 m), ventre relevé, longues pattes, fanon léger, longue tête au front
// plat portée sous la ligne du garrot (la bosse domine l'encolure). Cornes en lyre : elles partent sur le côté, reviennent vers l'avant
// et montent, claires à pointe noire. Robe brun-noir, raie claire le long de l'échine, anneau clair autour du mufle, toupet frisé roux
// entre les cornes.
// Chair fondue os par os : le garrot et le HAUT de l'omoplate tiennent à l'échine (Spine : la bosse ne se déchire pas au galop), la
// pointe de l'épaule et le bras à Hip0/1, la cuisse à Hip2/3, le fessier et le pli du grasset à l'échine (ni la croupe ni le ventre ne
// suivent la cuisse), le bas des pattes à Knee0..3 (pivots au genou et au jarret), encolure et tête à Neck (pivot bas, au pied de l'encolure).
// Pièces nettes : cornes, oreilles, yeux (Neck), onglons (Knee de leur patte, même matière que les cornes : un seul appel de dessin
// pour toute la corne), queue (de l'échine à l'os Tail : elle ploie au lieu de tourner d'un bloc). La pointe des cornes reste en
// retrait du mufle (z) : extras.quad.muz prend le point le plus avancé du cou, ce doit être le mufle, pas une corne.
import { quadBones } from '../build.mjs';

const FZ = 0.8, HZ = -0.8, FX = 0.225, HX = 0.205; // sabots avant / arrière (z), écart des pattes (x)
const OY = 1.47, OZ = 1.33, TH = 0.65, HS = 1.36, SN = Math.sin(TH), CS = Math.cos(TH); // nuque, pente de la tête (mufle vers le bas), échelle de la tête
const hd = (u, v, x = 0) => [x * HS, OY + (CS * v - SN * u) * HS, OZ + (CS * u + SN * v) * HS]; // repère de la tête : u de la nuque (0) au mufle (0,5), v vers le front
const hr = (r) => (typeof r === 'number' ? r * HS : r.map((v) => v * HS)); // rayon à l'échelle de la tête
const hu = (y, z) => (-(y - OY) * SN + (z - OZ) * CS) / HS, hv = (y, z) => ((y - OY) * CS + (z - OZ) * SN) / HS; // et retour
const EYE = hd(0.175, -0.065), POLL = hd(-0.005, -0.03); // œil (hauteur, avancée ; son x est lu sur la peau), chignon d'où partent les cornes
// corne gauche, du chignon à la pointe : [x, dy, dz, rayon] ; sur le côté, puis vers l'avant, puis vers le haut et un peu en dedans (lyre)
const HORN = [[0.085, 0, 0, 0.058], [0.2, 0.02, -0.02, 0.055], [0.315, 0.06, 0.0, 0.049], [0.398, 0.115, 0.09, 0.041], [0.416, 0.18, 0.22, 0.032], [0.385, 0.27, 0.335, 0.021], [0.315, 0.385, 0.395, 0]];
const TIP = [HORN[6][0], POLL[1] + HORN[6][1], POLL[2] + HORN[6][2]];
let BODY = null, EX = 0.15; // chair gardée pour poser les yeux sur la peau

// Solide à facettes (onglon) : faces = polygones convexes de points [x, y, z] ; sommets non partagés = arêtes vives.
function solid(X, faces, o) {
  const pos = [], tri = [];
  for (const f of faces) { const b = pos.length / 3; for (const p of f) pos.push(...p); for (let i = 1; i + 1 < f.length; i++) tri.push(b, b + i, b + i + 1); }
  return X.add(pos, tri, o);
}

export default {
  key: 'beast_aurochs', kind: 'aurochs', h: 0.012, tris: 2970, tex: 512, mat: 'hide', sigma: 0.055,
  mats: { horn_bone: { rough: 0.55 }, eye_dark: { rough: 0.25 } },
  body: { k: 0.09, bone: 'Spine', part: 'body', tag: 'coat' },
  bones: quadBones({ spine: [0, 1.3, 0], neck: [0, 1.22, 0.86], tail: [0, 1.44, -1.16],
    front: { hip: [0.27, 1.2, FZ], knee: [FX, 0.56, FZ + 0.005] }, hind: { hip: [0.23, 1.3, HZ + 0.08], knee: [HX, 0.68, HZ - 0.165] } }),

  flesh(B) {
    BODY = B;
    // tronc : cage profonde, garrot en bosse, dos qui descend, rein et ventre relevés, croupe étroite
    B.ball([0, 1.2, 0.4], [0.345, 0.41, 0.6]); // cage thoracique
    B.cone([0, 1.215, 0.0], [0, 1.25, -0.55], 0.335, 0.235, { s: [0.95, 1, 1] }); // rein, ventre relevé vers l'aine (bête sèche, pas une laitière)
    B.ball([0, 1.6, 0.48], [0.17, 0.15, 0.36], { k: 0.1 }); // garrot en bosse
    B.chain([[0, 1.6, 0.2], [0, 1.49, -0.18], [0, 1.435, -0.65]], [0.08, 0.07, 0.07], { s: [1.5, 1, 1], k: 0.07 }); // échine : descend du garrot à la croupe
    B.ball([0, 1.255, -0.8], [0.25, 0.26, 0.38]); // bassin, plus bas et plus étroit que l'avant-train
    B.cone([0, 1.44, -0.6], [0, 1.415, -1.12], 0.07, 0.06, { s: [1.3, 1, 1], k: 0.06 }); // sacrum, attache de la queue
    B.cone([-0.24, 1.43, -0.52], [0.24, 1.43, -0.52], 0.05, 0.05, { k: 0.07 }); // traverse des hanches
    B.ball([0, 1.16, 0.9], [0.23, 0.27, 0.17]); // poitrail
    B.ball([0, 0.94, 0.93], [0.12, 0.14, 0.12], { k: 0.06, tag: 'dewlap' }); // pointe du sternum
    B.cone([0, 1.18, 1.09], [0, 0.97, 1.03], 0.07, 0.07, { s: [0.3, 1, 1], k: 0.06, tag: 'dewlap' }); // bas du fanon, sur le poitrail
    B.ball([0, 0.875, -0.05], [0.05, 0.05, 0.13], { k: 0.05, tag: 'sheath' }); // fourreau
    B.ball([0, 0.95, -0.7], [0.07, 0.1, 0.07], { k: 0.04, tag: 'sheath' }); // bourses
    B.both((s) => {
      B.ball([0.255 * s, 1.43, -0.525], [0.045, 0.04, 0.07], { k: 0.05 }); // pointe de la hanche
      B.cone([0.24 * s, 1.42, -0.52], [0.145 * s, 1.37, -1.13], 0.06, 0.06, { k: 0.07 }); // de la hanche à la fesse
      B.ball([0.145 * s, 1.37, -1.14], [0.06, 0.06, 0.06], { k: 0.05 }); // pointe de la fesse
      B.ball([0.16 * s, 1.31, HZ + 0.04], [0.12, 0.16, 0.3], { k: 0.09 }); // fessier : le haut de la croupe tient au bassin, il ne suit pas la cuisse au galop
      B.ball([0.4 * s, 1.31, -0.28], [0.08, 0.11, 0.15], { k: 0.09, cut: true }); // creux du flanc
    });
    // encolure de taureau : épaisse, haute, plate sur les côtés
    B.set({ bone: 'Neck', part: 'head', tag: 'neck' });
    B.cone([0, 1.27, 0.82], [0, 1.33, 1.22], 0.33, 0.2, { k: 0.12, s: [0.66, 1, 1] }); // portée sous la ligne du garrot : la bosse domine
    B.ball([0, 1.45, 1.02], [0.1, 0.1, 0.22], { k: 0.1 }); // muscle de la nuque
    B.cone([0, 1.2, 1.27], [0, 1.09, 1.12], 0.045, 0.07, { s: [0.3, 1, 1], k: 0.06, tag: 'dewlap' }); // haut du fanon, sous la gorge
    // tête longue : crâne, front large et plat, chignon, arcades, chanfrein droit, mufle carré, mâchoire, joues, toupet
    const T = { rot: [TH, 0, 0] };
    B.ball(hd(0.08, -0.075), hr([0.1, 0.09, 0.11]), { tag: 'skull', k: 0.05, ...T });
    B.ball(hd(0.105, -0.035), hr([0.112, 0.045, 0.125]), { tag: 'skull', k: 0.05, ...T });
    B.cone(hd(-0.005, -0.03, -0.07), hd(-0.005, -0.03, 0.07), hr(0.042), hr(0.042), { tag: 'poll', k: 0.04 });
    B.cone(hd(0.16, -0.05), hd(0.4, -0.04), hr(0.072), hr(0.056), { tag: 'face', k: 0.05, s: [1, 0.75, 1], ...T });
    B.ball(hd(0.44, -0.045), hr([0.082, 0.056, 0.062]), { tag: 'muzzle', k: 0.04, ...T });
    B.cone(hd(0.12, -0.175), hd(0.43, -0.135), hr(0.055), hr(0.036), { tag: 'jaw', k: 0.04, s: [0.85, 1, 1] });
    B.ball(hd(0.445, -0.14), hr([0.048, 0.03, 0.035]), { tag: 'chin', k: 0.025, ...T });
    B.ball(hd(0.03, 0.0), hr([0.075, 0.04, 0.07]), { tag: 'tuft', k: 0.03, ...T }); // toupet entre les cornes
    B.both((s) => {
      B.ball(hd(0.085, -0.003, 0.03 * s), hr([0.04, 0.032, 0.045]), { tag: 'tuft', k: 0.025, ...T }); // boucles du toupet, sur le front
      B.ball(hd(0.14, -0.125, 0.058 * s), hr([0.045, 0.075, 0.085]), { tag: 'cheek', k: 0.05, ...T });
      B.ball(hd(0.16, -0.04, 0.095 * s), hr([0.035, 0.035, 0.045]), { tag: 'brow', k: 0.04 });
      B.ball(hd(0.47, -0.03, 0.048 * s), hr([0.03, 0.028, 0.03]), { tag: 'muzzle', k: 0.025 }); // aile du naseau
      B.ball(hd(0.493, -0.028, 0.048 * s), hr([0.016, 0.013, 0.019]), { tag: 'muzzle', k: 0.01, cut: true, ...T }); // naseau
    });
    B.both((s) => {
      const f = s > 0 ? 0 : 1, h = s > 0 ? 2 : 3;
      // antérieur : épaule lourde plaquée sur la cage, bras, coude, long avant-bras, genou noueux, canon, boulet, paturon
      B.set({ part: 'legF', bone: 'Hip' + f, tag: 'leg' });
      B.cone([0.25 * s, 1.5, FZ - 0.24], [0.28 * s, 1.34, FZ - 0.05], 0.17, 0.16, { s: [0.5, 1, 1], k: 0.1, tag: 'coat', part: 'body', bone: 'Spine' }); // haut de l'omoplate : tient à l'échine
      B.cone([0.28 * s, 1.34, FZ - 0.05], [0.31 * s, 1.18, FZ + 0.13], 0.16, 0.15, { s: [0.5, 1, 1], k: 0.1, tag: 'coat', part: 'body' }); // bas de l'omoplate, pointe de l'épaule
      B.cone([0.322 * s, 1.17, FZ + 0.13], [0.315 * s, 0.95, FZ - 0.06], 0.15, 0.125, { s: [0.62, 1, 1], k: 0.09, tag: 'coat', part: 'body' }); // bras
      B.ball([0.3 * s, 0.94, FZ - 0.11], [0.055, 0.075, 0.075], { k: 0.05, tag: 'coat' }); // pointe du coude
      B.cone([0.29 * s, 0.95, FZ - 0.01], [FX * s, 0.56, FZ + 0.005], 0.115, 0.068, { s: [0.75, 1, 1], k: 0.06 }); // avant-bras
      B.set({ bone: 'Knee' + f });
      B.ball([FX * s, 0.555, FZ + 0.01], [0.072, 0.085, 0.078], { k: 0.035, tag: 'knee' }); // genou
      B.cone([FX * s, 0.55, FZ + 0.005], [FX * s, 0.2, FZ - 0.005], 0.06, 0.055, { k: 0.035, s: [0.9, 1, 1] }); // canon
      B.ball([FX * s, 0.18, FZ - 0.01], [0.065, 0.07, 0.07], { k: 0.03 }); // boulet
      B.cone([FX * s, 0.17, FZ - 0.005], [FX * s, 0.085, FZ + 0.015], 0.058, 0.062, { k: 0.025, tag: 'pastern' }); // paturon
      // postérieur : cuisse plate et longue, fesse droite, jambe oblique, jarret pointu, canon
      B.set({ part: 'legH', bone: 'Hip' + h });
      B.cone([0.2 * s, 1.25, HZ], [0.25 * s, 1.07, HZ + 0.19], 0.225, 0.17, { s: [0.5, 1, 1], k: 0.09, tag: 'coat', part: 'body' }); // cuisse
      B.cone([0.16 * s, 1.32, HZ - 0.24], [0.2 * s, 0.96, HZ - 0.2], 0.115, 0.08, { s: [0.8, 1, 1], k: 0.07, tag: 'coat', part: 'body' }); // fesse
      B.ball([0.255 * s, 1.08, HZ + 0.23], [0.06, 0.075, 0.075], { k: 0.08, tag: 'coat' }); // grasset
      B.cone([0.245 * s, 1.09, HZ + 0.24], [0.23 * s, 1.07, HZ + 0.5], 0.095, 0.06, { s: [0.45, 1, 1], k: 0.12, tag: 'coat', part: 'body', bone: 'Spine' }); // pli du grasset, vers le ventre
      B.cone([0.25 * s, 1.06, HZ + 0.16], [HX * s, 0.69, HZ - 0.17], 0.14, 0.078, { s: [0.65, 1, 1], k: 0.06 }); // jambe, du grasset au jarret
      B.cone([0.2 * s, 0.98, HZ - 0.2], [HX * s, 0.76, HZ - 0.225], 0.07, 0.036, { s: [0.7, 1, 1], k: 0.07 }); // corde du jarret
      B.set({ bone: 'Knee' + h });
      B.ball([HX * s, 0.68, HZ - 0.165], [0.07, 0.088, 0.088], { k: 0.035, tag: 'knee' }); // jarret
      B.ball([HX * s, 0.75, HZ - 0.225], [0.036, 0.055, 0.042], { k: 0.035 }); // pointe du jarret
      B.cone([HX * s, 0.66, HZ - 0.16], [HX * s, 0.2, HZ - 0.035], 0.062, 0.056, { k: 0.035, s: [0.9, 1, 1] }); // canon
      B.ball([HX * s, 0.18, HZ - 0.03], [0.065, 0.07, 0.07], { k: 0.03 }); // boulet
      B.cone([HX * s, 0.17, HZ - 0.025], [HX * s, 0.085, HZ + 0.004], 0.058, 0.062, { k: 0.025, tag: 'pastern' }); // paturon
    });
  },

  parts(X) {
    const B = BODY; let x = 0.25; while (x > 0 && B.dist(x, EYE[1], EYE[2]) > 0) x -= 0.001; EX = x - 0.008; // l'œil affleure la peau
    X.both((s) => {
      const M = (pts) => pts.map((p) => [p[0] * s, p[1], p[2]]), e = hd(0.04, -0.105);
      // corne en lyre : longue, d'un seul jet, pointe vers l'avant et le haut
      X.tube(HORN.map((p) => [p[0] * s, POLL[1] + p[1], POLL[2] + p[2]]), HORN.map((p) => p[3]), { seg: 6, bone: 'Neck', tag: 'horn', mat: 'horn_bone' });
      // oreille à l'horizontale, sous la corne, pavillon tourné vers l'avant
      X.tube(M([[0.11, e[1], e[2]], [0.19, e[1] + 0.006, e[2] - 0.012], [0.275, e[1], e[2] - 0.028], [0.345, e[1] - 0.02, e[2] - 0.04]]),
        [[0.036, 0.026], [0.062, 0.016], [0.058, 0.012], 0], { seg: 6, side: [0, 1, -0.35], bone: 'Neck', tag: 'ear' });
      // œil sombre, sur le côté de la tête
      X.orb([EX * s, EYE[1], EYE[2]], [0.014, 0.021, 0.026], { seg: 6, bone: 'Neck', tag: 'eye', mat: 'eye_dark' });
      // onglons fendus : deux par pied, pointe en avant
      for (const [leg, cx, cz] of [[s > 0 ? 0 : 1, FX, FZ + 0.012], [s > 0 ? 2 : 3, HX, HZ]]) for (const d of [-1, 1]) {
        const P = (dx, y, dz) => [(cx + d * dx * 1.4) * s, y * 1.4, cz + dz * 1.4];
        const S0 = P(0.004, 0, -0.05), S1 = P(0.05, 0, -0.046), S3 = P(0.056, 0, 0.012), S2 = P(0.016, 0, 0.072), T0 = P(0.004, 0.05, -0.046), T1 = P(0.044, 0.05, -0.042), T3 = P(0.045, 0.07, 0.0), T2 = P(0.012, 0.076, 0.016);
        solid(X, [[S0, S1, S3, S2], [T2, T3, T1, T0], [S1, S0, T0, T1], [S3, S1, T1, T3], [S2, S3, T3, T2], [S0, S2, T2, T0]], { bone: 'Knee' + leg, tag: 'hoof', mat: 'horn_bone' });
      }
    });
    // queue : longue, pend derrière les fesses jusque sous les jarrets, toupet au bout ; attachée à l'échine, le bout suit l'os de la queue
    X.tube([[0, 1.44, -1.14], [0, 1.41, -1.225], [0, 1.24, -1.255], [0, 1.0, -1.255], [0, 0.78, -1.25], [0, 0.64, -1.245], [0, 0.48, -1.235], [0, 0.31, -1.245]],
      [0.045, 0.038, 0.028, 0.023, 0.021, [0.036, 0.03], [0.066, 0.046], 0], { seg: 5, bone: 'Spine', bone2: 'Tail', tag: 'tail' });
  },

  detail: (x, y, z) => (z > 1.2 && y > 0.88 ? 3.5 : y < 0.22 ? 2 : 1), // plus de triangles pour la tête et les pieds

  paint(c, K) {
    const tag = c.tag, part = c.part || '', ax = Math.abs(c.x), black = [0.07, 0.06, 0.055];
    if (tag === 'eye') { // grand œil brun très sombre, petit reflet
      const dy = c.y - EYE[1], dz = c.z - EYE[2];
      if (Math.hypot(dy - 0.008, dz - 0.008) < 0.0055) return [0.7, 0.72, 0.74];
      return K.mix(black, K.hex(0x3a2314), K.sstep(0.008, 0.02, Math.hypot(dy * 1.8, dz)));
    }
    if (tag === 'hoof') return K.mix([0.11, 0.095, 0.085], [0.3, 0.26, 0.22], K.sstep(0.035, 0.095, c.y)); // corne sombre, plus claire à la couronne
    if (tag === 'horn') { // corne claire, cernée de gris au pied, pointe noire sur un bon quart
      const d = Math.hypot(ax - TIP[0], c.y - TIP[1], c.z - TIP[2]), p = K.fbm(c.x * 80, c.y * 80, c.z * 80, 2);
      const ivory = K.mix(K.mix(K.hex(0xe9dfc4), K.hex(0xc9b993), p), K.hex(0x8f8068), K.sstep(0.2, 0.09, ax) * 0.7);
      return K.mix(K.hex(0x18130f), ivory, K.sstep(0.2, 0.29, d + (p - 0.5) * 0.05));
    }
    const n = K.fbm(c.x * 11, c.y * 11, c.z * 6, 3), g = K.fbm(c.x * 55, c.y * 55, c.z * 30, 2), k = 0.88 + 0.2 * n + 0.1 * (g - 0.5);
    const coat = K.hex(0x3d2c20), back = K.hex(0x241b16), flank = K.hex(0x604229), under = K.hex(0x7a5632), pale = K.hex(0xc2a97c), cream = K.hex(0xdccfb0);
    // robe brun-noir : dos presque noir, flancs bruns, dessous et dedans des cuisses plus roux
    let col = K.mix(coat, flank, K.sstep(1.35, 0.95, c.y + (n - 0.5) * 0.3) * K.sstep(0.75, 0.1, c.z) * 0.8); // avant-train plus noir que l'arrière-main
    col = K.mix(col, back, K.sstep(0.15, 0.85, c.ny + (n - 0.5) * 0.5) * 0.85);
    col = K.mix(col, under, K.sstep(-0.25, -0.85, c.ny + (n - 0.5) * 0.4) * 0.7);
    const u = hu(c.y, c.z), v = hv(c.y, c.z), xh = ax / HS, head = part === 'head' && tag !== 'neck' && tag !== 'dewlap';
    if (tag === 'neck' || tag === 'dewlap') col = K.mix(col, back, 0.45); // encolure plus sombre que le flanc
    if (part === 'legF' || part === 'legH') { // pattes noires vers le bas, face interne plus rousse
      col = K.mix(col, back, K.sstep(1.0, 0.45, c.y) * 0.8);
      col = K.mix(col, under, K.sstep(0.3, 0.9, -c.nx * Math.sign(c.x)) * K.sstep(0.5, 0.8, c.y) * 0.5);
    }
    if (tag === 'sheath') col = K.mix(col, K.hex(0x6b5646), 0.5);
    // raie claire de l'échine : du garrot à l'attache de la queue, large sur la bosse, plus fine sur la croupe, bords effilochés par le poil
    if (!head && tag !== 'tail') {
      const w = 0.05 * K.sstep(0.86, 0.66, c.z) * (0.62 + 0.38 * K.sstep(-0.9, 0.3, c.z)) + (n - 0.5) * 0.02 + (g - 0.5) * 0.012;
      col = K.mix(col, K.mix(pale, K.hex(0xa88d60), K.sstep(0.4, 0.8, n) * 0.6), K.sstep(w + 0.01, w - 0.01, ax) * K.sstep(0.35, 0.7, c.ny) * K.sstep(-1.22, -1.15, c.z));
    }
    if (tag === 'ear') col = c.nz > 0.2 ? K.mix(K.hex(0xa58c68), K.hex(0x5c4430), K.sstep(0.14, 0.33, ax)) : K.mix(coat, back, 0.5); // dedans de l'oreille clair
    if (head) {
      col = K.mix(col, back, 0.35 * K.sstep(0.2, 0.7, v + 0.12)); // chanfrein sombre
      const ring = K.sstep(0.345, 0.37, u + (n - 0.5) * 0.03); // anneau clair autour du mufle, lèvre du bas comprise
      col = K.mix(col, K.mix(cream, pale, K.sstep(0.3, 0.8, n) * 0.5), ring);
      const pad = K.sstep(0.42, 0.445, u + (g - 0.5) * 0.01) * K.sstep(-0.12, -0.1, v); // mufle nu, gris-noir humide
      col = K.mix(col, K.mix(K.hex(0x2b2523), K.hex(0x4a403c), K.sstep(0.45, 0.75, K.fbm(c.x * 40, c.y * 40, c.z * 40, 2))), pad);
      col = K.mix(black, col, K.sstep(0.012, 0.024, Math.hypot(xh - 0.048, u - 0.49, (v + 0.028) * 1.2))); // naseaux
      if (u > 0.34 && c.ny < 0.6) col = K.mix(col, K.hex(0x2a1c18), K.sstep(0.008, 0.003, Math.abs(v + 0.103)) * K.sstep(0.35, 0.39, u) * 0.85); // fente de la bouche
      if (xh > 0.065) col = K.mix(K.hex(0x150f0c), col, K.sstep(0.022, 0.034, Math.hypot(c.y - EYE[1], c.z - EYE[2]) / HS)); // tour de l'œil
    }
    if (head) { // toupet frisé : roux sombre, boucles plus claires (larges : la texture n'a que 8 mm par texel), bord effiloché sur le front
      const curl = K.fbm(c.x * 26, c.y * 26, c.z * 26, 2);
      const tf = tag === 'tuft' ? 1 : K.sstep(-0.05, 0.12, 1 - Math.hypot((u - 0.05) / 0.11, xh / 0.09) + (curl - 0.5) * 0.7) * K.sstep(-0.075, -0.035, v);
      col = K.mix(col, K.mix(K.hex(0x4a2e1b), K.hex(0x7a4f2c), K.sstep(0.38, 0.68, curl)), tf);
    }
    if (tag === 'tail') col = c.y < 0.72 ? K.mix(K.hex(0x120e0c), K.hex(0x2a1f19), K.sstep(0.4, 0.85, K.fbm(c.x * 60, c.y * 12, c.z * 60, 2))) : K.mix(coat, back, 0.6); // toupet noir
    return [col[0] * k, col[1] * k, col[2] * k];
  }
};
