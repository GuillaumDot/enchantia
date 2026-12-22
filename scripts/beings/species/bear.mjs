// scripts/beings/species/bear.mjs — Ours brun adulte à quatre pattes, à sa vraie taille : bosse des épaules à 1,15 m, 1,95 m du nez à la
// croupe, 0,62 m de large au ventre. Corps massif, bosse musclée, tête large au chanfrein creusé, museau long, petites oreilles rondes,
// pattes épaisses, pieds plantigrades à longues griffes, queue noyée dans le poil. Pelage brun, museau et épaules plus clairs.
import { quadBones } from '../build.mjs';

const FZ = 0.5, HZ = -0.5, FX = 0.185, HX = 0.18; // pieds avant / arrière (z), écart des pattes (x)
// Tête : sculptée dans son propre repère (origine au centre du crâne, z le long du museau, y vers le haut), puis penchée de HA vers le sol.
const HC = [0, 0.86, 0.755], HA = 0.33, CA = Math.cos(HA), SA = Math.sin(HA), HR = [HA, 0, 0];
const hp = (x, y, z) => [HC[0] + x, HC[1] + y * CA - z * SA, HC[2] + y * SA + z * CA]; // repère de la tête -> monde
const hl = (x, y, z) => [x, (y - HC[1]) * CA + (z - HC[2]) * SA, -(y - HC[1]) * SA + (z - HC[2]) * CA]; // monde -> repère de la tête
const EYE = [0.052, 0.02, 0.145], NOSE = [0, -0.036, 0.322], EAR = [0.106, 0.12, -0.05]; // dans le repère de la tête
// Pieds : paume PAW*, cinq doigts en éventail devant ; la main est un peu rentrée (TOE), le pied file droit.
const PAWF = [FX, 0.048, FZ + 0.03], PAWH = [HX, 0.048, HZ + 0.035], TOE = -0.2, FAN = [-2, -1, 0, 1, 2];
const pawPt = (P, lx, lz, turn, y, s) => { const c = Math.cos(turn), n = Math.sin(turn); return [(P[0] + lx * c + lz * n) * s, y, P[2] - lx * n + lz * c]; };
const SEAT = { c: [0, 0, 0], n: [0, 0, 1] }; // œil gauche : centre du globe et axe du regard, posés sur la chair par flesh()
let memo = 'body'; // nappe du triangle en cours de peinture : build.mjs ne la donne qu'au premier texel de chaque triangle (voir paint)

export default {
  key: 'beast_bear', kind: 'bear', h: 0.008, tris: 3200, tex: 512, mat: 'fur', sigma: 0.05, ao: 0.07, aoK: 0.6,
  mats: { fur: { rough: 0.95 }, eye_amber: { rough: 0.3 }, nose_dark: { rough: 0.45 }, claw_dark: { rough: 0.5 } },
  body: { k: 0.08, bone: 'Spine', part: 'body', tag: 'coat' },
  bones: quadBones({ spine: [0, 0.75, 0], neck: [0, 0.79, 0.51], tail: [0, 0.76, -0.8], front: { hip: [0.185, 0.7, 0.44], knee: [FX, 0.29, FZ - 0.02] }, hind: { hip: [0.165, 0.68, HZ - 0.04], knee: [HX, 0.28, HZ - 0.02] } }),

  flesh(B) {
    B.ball([0, 0.712, 0.16], [0.288, 0.303, 0.42]); // cage thoracique, profonde
    B.ball([0, 0.68, -0.2], [0.31, 0.302, 0.38]); // panse, un peu pendante
    B.ball([0, 0.73, -0.54], [0.275, 0.25, 0.3]); // croupe ronde, plus basse que le rein
    B.both((s) => B.ball([0.16 * s, 0.86, 0.39], [0.125, 0.21, 0.2], { k: 0.09 })); // omoplates : la masse de l'épaule tient au tronc
    B.both((s) => B.ball([0.15 * s, 0.78, HZ], [0.125, 0.19, 0.17], { k: 0.09 })); // hanches
    B.ball([0, 1.005, 0.36], [0.14, 0.145, 0.175], { k: 0.11, tag: 'hump' }); // bosse des épaules
    B.ball([0, 0.65, 0.48], [0.22, 0.22, 0.2]); // poitrail
    B.ball([0, 0.74, -0.825], [0.055, 0.06, 0.04], { bone: 'Tail', tag: 'tail', k: 0.1 }); // queue : une bosse dans le poil
    B.set({ bone: 'Neck' });
    B.cone([0, 0.84, 0.5], [0, 0.845, 0.67], 0.24, 0.175, { s: [0.85, 1, 1], k: 0.1, tag: 'neck' }); // encolure courte et épaisse
    B.set({ part: 'head', k: 0.05 });
    B.ball(hp(0, 0.005, -0.01), [0.135, 0.128, 0.135], { rot: HR, tag: 'skull' }); // crâne large
    B.ball(hp(0, 0.062, 0.05), [0.098, 0.078, 0.08], { rot: HR, tag: 'skull' }); // front bombé
    B.both((s) => B.ball(hp(0.095 * s, -0.03, 0.04), [0.055, 0.06, 0.085], { rot: HR, tag: 'cheek' })); // pommettes
    B.both((s) => B.ball(hp(0.085 * s, -0.085, -0.02), [0.065, 0.07, 0.09], { rot: HR, tag: 'cheek' })); // bajoues
    B.both((s) => B.ball(hp(0.048 * s, 0.05, 0.118), [0.038, 0.026, 0.034], { rot: HR, k: 0.035, tag: 'brow' })); // arcades
    B.cone(hp(0, -0.045, 0.1), hp(0, -0.052, 0.285), 0.075, 0.055, { s: [1, 0.78, 1], rot: HR, k: 0.035, tag: 'muzzle' }); // chanfrein long
    B.ball(hp(0, -0.043, 0.298), [0.04, 0.032, 0.026], { rot: HR, k: 0.02, tag: 'muzzle' }); // bout du nez relevé
    B.both((s) => B.ball(hp(0.032 * s, -0.078, 0.278), [0.032, 0.032, 0.04], { rot: HR, k: 0.02, tag: 'muzzle' })); // babines
    B.cone(hp(0, -0.112, 0), hp(0, -0.11, 0.255), 0.06, 0.034, { s: [1.1, 0.8, 1], rot: HR, k: 0.012, tag: 'jaw' }); // mâchoire, en retrait sous la lèvre
    B.both((s) => B.ball(hp(EAR[0] * s, EAR[1], EAR[2]), [0.052, 0.056, 0.025], { rot: [HA, 0.5 * s, 0], k: 0.02, tag: 'ear' })); // oreilles rondes, épaisses de poil
    { // orbites : le point de la peau sous l'arcade, une cuvette peu profonde, le globe enfoncé au fond
      let p = hp(...EYE); const g = [0, 0, 0];
      for (let i = 0; i < 5; i++) { const d = B.dist(p[0], p[1], p[2]); B.grad(p[0], p[1], p[2], 1e-3, g); p = p.map((v, j) => v - g[j] * d); }
      const f = [g[0] * 0.6 + 0.1, g[1] * 0.6, g[2] * 0.6 + 0.4], fl = Math.hypot(...f); // regard : droit devant, un peu vers le dehors
      SEAT.c = p.map((v, j) => v - g[j] * 0.006); SEAT.n = f.map((v) => v / fl);
      B.both((s) => B.ball([(p[0] + g[0] * 0.015) * s, p[1] + g[1] * 0.015, p[2] + g[2] * 0.015], 0.024, { cut: true, k: 0.01 }));
    }
    B.both((s) => {
      const f = s > 0 ? 0 : 1, h = s > 0 ? 2 : 3;
      B.set({ part: 'legF', bone: 'Hip' + f, tag: 'leg', k: 0.05 });
      B.cone([0.185 * s, 0.7, 0.44], [0.19 * s, 0.5, 0.46], 0.165, 0.14, { s: [0.68, 1, 1], k: 0.08 }); // bras : la boule du haut tourne sur l'articulation
      B.cone([0.19 * s, 0.5, 0.46], [FX * s, 0.29, FZ - 0.02], 0.135, 0.105, { s: [0.8, 1, 1.08] }); // coude, haut de l'avant-bras
      B.ball([0.19 * s, 0.5, 0.37], [0.07, 0.09, 0.08]); // pointe du coude
      B.set({ bone: 'Knee' + f });
      B.cone([FX * s, 0.29, FZ - 0.02], [FX * s, 0.1, FZ - 0.01], 0.105, 0.088, { s: [0.85, 1, 1.08] }); // avant-bras
      B.ball(PAWF.map((v, i) => (i ? v : v * s)), [0.108, 0.048, 0.115], { k: 0.03, tag: 'paw', rot: [0, TOE * s, 0] }); // main à plat, un peu rentrée
      for (const i of FAN) B.ball(pawPt(PAWF, Math.sin(i * 0.4) * 0.085, Math.cos(i * 0.4) * 0.1, TOE, 0.034, s), 0.03, { k: 0.012, tag: 'paw' }); // doigts
      B.set({ part: 'legH', bone: 'Hip' + h });
      B.cone([0.165 * s, 0.68, HZ - 0.04], [0.19 * s, 0.48, HZ + 0.09], 0.185, 0.15, { s: [0.66, 1, 1], k: 0.08 }); // cuisse, autour de la hanche
      B.cone([0.19 * s, 0.48, HZ + 0.09], [HX * s, 0.28, HZ - 0.02], 0.135, 0.1, { s: [0.8, 1, 1] }); // genou, jambe
      B.set({ bone: 'Knee' + h });
      B.cone([HX * s, 0.28, HZ - 0.02], [HX * s, 0.1, HZ - 0.045], 0.1, 0.086, { s: [0.9, 1, 1] }); // bas de jambe, talon
      B.ball(PAWH.map((v, i) => (i ? v : v * s)), [0.1, 0.048, 0.15], { k: 0.03, tag: 'paw' }); // pied plantigrade
      for (const i of FAN) B.ball(pawPt(PAWH, Math.sin(i * 0.36) * 0.08, Math.cos(i * 0.36) * 0.135, 0, 0.032, s), 0.028, { k: 0.012, tag: 'paw' }); // orteils
    });
  },

  parts(X) {
    X.both((s) => {
      X.orb([SEAT.c[0] * s, SEAT.c[1], SEAT.c[2]], 0.012, { seg: 8, bone: 'Neck', tag: 'eye', mat: 'eye_amber' });
      for (const i of FAN) {
        const fx = Math.sin(i * 0.4) * 0.085, fz = Math.cos(i * 0.4) * 0.1, hx = Math.sin(i * 0.36) * 0.08, hz = Math.cos(i * 0.36) * 0.135;
        X.tube([pawPt(PAWF, fx * 1.03, fz + 0.012, TOE, 0.044, s), pawPt(PAWF, fx * 1.12, fz + 0.062, TOE, 0.033, s), pawPt(PAWF, fx * 1.18, fz + 0.09, TOE, 0.004, s)], [0.013, 0.01, 0], { seg: 4, bone: 'Knee' + (s > 0 ? 0 : 1), tag: 'claw', mat: 'claw_dark' }); // longues griffes de fouisseur
        X.tube([pawPt(PAWH, hx * 1.03, hz + 0.01, 0, 0.04, s), pawPt(PAWH, hx * 1.1, hz + 0.055, 0, 0.005, s)], [0.012, 0], { seg: 4, bone: 'Knee' + (s > 0 ? 2 : 3), tag: 'claw', mat: 'claw_dark' });
      }
    });
    X.orb(hp(...NOSE), [0.031, 0.025, 0.03], { seg: 8, bone: 'Neck', tag: 'nose', mat: 'nose_dark' });
  },

  detail: (x, y, z) => (z > 0.6 && y > 0.58 ? 3.5 : y < 0.11 ? 2 : 1),

  paint(c, K) {
    if (c.part !== undefined) memo = c.part; // c.part n'est défini qu'au premier texel d'un triangle : on le retient pour les suivants (étiquette des pièces nettes)
    const tag = memo[0] === '#' ? memo.slice(memo.indexOf(':') + 1) : c.tag;
    const brown = K.hex(0x7e5437), dark = K.hex(0x4c3322), pale = K.hex(0xb89264), tan = K.hex(0xc49d6a), black = [0.1, 0.085, 0.08];
    const L = hl(c.x, c.y, c.z), ax = Math.abs(c.x);
    const ev = [ax - SEAT.c[0], c.y - SEAT.c[1], c.z - SEAT.c[2]], et = ev[0] * SEAT.n[0] + ev[1] * SEAT.n[1] + ev[2] * SEAT.n[2], de = Math.hypot(...ev);
    if (tag === 'eye') return et > 0 && Math.sqrt(Math.max(0, de * de - et * et)) < 0.0058 ? [0.04, 0.03, 0.03] : K.hex(0x8a5a26); // pupille ronde dans l'axe du regard
    if (tag === 'nose') return Math.hypot(ax - 0.013, L[1] - NOSE[1] + 0.004) < 0.007 && L[2] > NOSE[2] ? [0.03, 0.025, 0.025] : black; // naseaux
    if (tag === 'claw') return K.mix(K.hex(0x3a3028), K.hex(0x9a8a70), K.sstep(0.035, 0.0, c.y) * 0.7);
    const head = tag === 'skull' || tag === 'cheek' || tag === 'brow' || tag === 'muzzle' || tag === 'jaw' || tag === 'ear';
    const n = K.fbm(c.x * 12, c.y * 12, c.z * 6, 3), n2 = K.fbm(c.x * 4 + 9, c.y * 4, c.z * 3, 2);
    // mèches : couchées vers l'arrière et le bas sur le tronc, tombantes sur les pattes, tirées du museau vers la nuque sur la tête
    const gB = K.fbm(c.x * 34, (0.8 * c.y - 0.6 * c.z) * 34, (0.6 * c.y + 0.8 * c.z) * 8, 3), gL = K.fbm(c.x * 36, c.y * 9, c.z * 36, 3);
    const gT = gB + (gL - gB) * K.sstep(0.62, 0.42, c.y), g = head ? gT + (K.fbm(L[0] * 44, L[1] * 44, L[2] * 12, 3) - gT) * K.sstep(0, 0.08, L[2]) : gT;
    const low = K.sstep(0.7, 0.3, c.y + (n - 0.5) * 0.22), under = K.sstep(-0.3, -0.9, c.ny) * K.sstep(0.75, 0.5, c.y);
    let col = K.mix(K.mix(brown, dark, 0.3 * n2), dark, Math.max(low * 0.9, under * 0.6)); // pattes et dessous foncés
    const gz = K.sstep(0.7, 1.04, c.y + (n - 0.5) * 0.12) * (0.5 + 0.5 * K.sstep(-0.5, 0.3, c.z));
    const sh = Math.exp(-(((c.z - 0.4) / 0.24) ** 2 + ((c.y - 0.84) / 0.26) ** 2));
    col = K.mix(col, pale, Math.min(1, gz + sh * 0.45) * (0.3 + 0.55 * g)); // pointes claires de la bosse, des épaules, de la nuque et du dos
    if (head) {
      const ym = -0.098 + 0.03 * (L[2] - 0.1), dm = L[1] - ym; // fente de la gueule
      col = K.mix(col, tan, K.sstep(0.13, 0.24, L[2] + L[1] * 0.3) * (dm < 0 ? 0.35 : 0.7)); // museau clair, menton plus sombre
      col = K.mix(col, dark, K.sstep(0.03, 0.014, de) * 0.8); // tour de l'œil
      const dn = Math.hypot(ax / 0.035, (L[1] - NOSE[1]) / 0.029, (L[2] - NOSE[2]) / 0.036); col = K.mix(col, black, K.sstep(1.15, 0.9, dn)); // truffe
      if (L[2] > 0.12) col = K.mix(col, black, K.sstep(0.009, 0.002, Math.abs(dm)) * K.sstep(0.12, 0.17, L[2]) * 0.75);
      if (ax < 0.005 && L[2] > 0.28 && L[1] < -0.058 && dm > 0) col = K.mix(col, black, 0.7); // sillon sous la truffe
      if (tag === 'ear') { const E = hp(EAR[0], EAR[1], EAR[2]), d = Math.hypot(ax - E[0], c.y - E[1], c.z - E[2]); col = K.mix(K.mix(col, pale, 0.25 * K.sstep(0, 0.03, L[1] - EAR[1])), dark, K.sstep(0.2, 0.6, c.nz) * K.sstep(0.046, 0.03, d) * 0.85); } // creux de l'oreille, bord clair
    }
    if (tag === 'paw') { // coussinets noirs dessous, doigts séparés d'un trait sombre dessus
      const P = c.z > 0 ? PAWF : PAWH, fan = c.z > 0 ? 0.4 : 0.36, t = c.z > 0 ? TOE : 0, dx = ax - P[0], dz = c.z - P[2], lx = dx * Math.cos(t) - dz * Math.sin(t), lz = dx * Math.sin(t) + dz * Math.cos(t), a = Math.atan2(lx, lz) / fan;
      col = c.ny < -0.5 ? K.hex(0x2b2420) : K.mix(K.mix(col, dark, 0.5 * K.sstep(0.13, 0.07, c.y)), black, K.sstep(0.34, 0.5, Math.abs(a - Math.round(a))) * K.sstep(0.075, 0.1, Math.hypot(lx, lz)) * (Math.abs(a) < 2.5 ? 0.7 : 0));
    }
    const k = 0.78 + 0.3 * n + 0.3 * (g - 0.5);
    return [col[0] * k, col[1] * k, col[2] * k];
  }
};
