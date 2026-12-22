// scripts/beings/species/fox.mjs — Renard roux adulte, à sa vraie taille : 0,38 m au garrot, 0,70 m du nez à la croupe, queue touffue
// de 0,40 m à bout blanc. Corps élancé, pattes fines à bas noirs, museau étroit et pointu, grandes oreilles droites au dos noir,
// gorge, poitrail et ventre blancs, robe rousse. Chair fondue os par os, pièces nettes (oreilles creuses, yeux, truffe, griffes).
// La peinture reconnaît les pièces nettes à leur place (œil, truffe, oreille, griffe) et non à leur étiquette : voir paint.
import { quadBones } from '../build.mjs';

const FZ = 0.17, HZ = -0.17, FX = 0.043, HX = 0.046; // pieds avant / arrière (z), écart des pattes (x)
const HC = [0, 0.455, 0.314], HA = 0.14, HS = 1.07, HR = [HA, 0, 0], CA = Math.cos(HA), SA = Math.sin(HA); // tête : centre du crâne, museau piqué de HA rad, échelle HS
const hp = (x, y, z) => [x * HS, HC[1] + (y * CA - z * SA) * HS, HC[2] + (z * CA + y * SA) * HS]; // repère de la tête -> monde
const hl = (x, y, z) => [x / HS, ((y - HC[1]) * CA + (z - HC[2]) * SA) / HS, ((z - HC[2]) * CA - (y - HC[1]) * SA) / HS]; // monde -> repère de la tête
const nrm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); }, cr = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]];
const dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
const EAR = { base: hp(0.027, 0.022, -0.012), tip: hp(0.055, 0.095, -0.026), face: [0.8, 0.05, 1], rows: [[-0.1, 0.025, 0.012], [0.12, 0.033, 0.015], [0.38, 0.029, 0.013], [0.62, 0.021, 0.01], [0.84, 0.011, 0.006]] };
const EYE_R = [0.0064, 0.0054, 0.0056], NOSE_R = [0.0088, 0.0075, 0.0078], PUP_R = [0.0021, 0.0037, 0.0021];
const segd = (p, a, b) => { const v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], t = Math.max(0, Math.min(1, dot(w, v) / dot(v, v))); return Math.hypot(w[0] - v[0] * t, w[1] - v[1] * t, w[2] - v[2] * t); };
let BODY = null, EYE = null, NOSE = null, PUP = null; // chair gardée pour poser l'œil et la truffe à fleur de peau, et pour la peinture

function earFrame(s) { // pied, axe, largeur (W), avant (F) de l'oreille du côté s
  const b = [EAR.base[0] * s, EAR.base[1], EAR.base[2]], t = [EAR.tip[0] * s, EAR.tip[1], EAR.tip[2]], A = [t[0] - b[0], t[1] - b[1], t[2] - b[2]];
  const a = nrm(A), W = nrm(cr(a, [EAR.face[0] * s, EAR.face[1], EAR.face[2]])), F = cr(W, a);
  return { b, t, A, W, F, len: Math.hypot(...A) };
}
// Oreille : cornet triangulaire fermé, dos bombé, face creuse (8 points par anneau, 5 anneaux et la pointe).
function ear(X, s) {
  const { b, t, A, W, F } = earFrame(s), R = EAR.rows, pos = [], tri = [];
  for (const [u, w0, d0] of R) {
    const w = w0 * HS, d = d0 * HS, lean = 0.012 * u * u, P = [[w, 0], [0.72 * w, -0.72 * d], [0, -d], [-0.72 * w, -0.72 * d], [-w, 0], [-0.5 * w, -0.4 * d], [0, -0.6 * d], [0.5 * w, -0.4 * d]];
    for (const [pw, pf] of P) pos.push(b[0] + A[0] * u + W[0] * pw + F[0] * (pf + lean), b[1] + A[1] * u + W[1] * pw + F[1] * (pf + lean), b[2] + A[2] * u + W[2] * pw + F[2] * (pf + lean));
  }
  const n = R.length, tipI = pos.length / 3; pos.push(t[0] + F[0] * 0.012, t[1] + F[1] * 0.012, t[2] + F[2] * 0.012);
  const botI = pos.length / 3; pos.push(b[0] + A[0] * R[0][0] - F[0] * 0.006, b[1] + A[1] * R[0][0] - F[1] * 0.006, b[2] + A[2] * R[0][0] - F[2] * 0.006);
  for (let i = 0; i + 1 < n; i++) for (let k = 0; k < 8; k++) { const k1 = (k + 1) % 8, p = i * 8 + k, q = i * 8 + k1; tri.push(p, q, q + 8, p, q + 8, p + 8); }
  for (let k = 0; k < 8; k++) { const k1 = (k + 1) % 8; tri.push((n - 1) * 8 + k, (n - 1) * 8 + k1, tipI, botI, k1, k); }
  return X.add(pos, tri, { bone: 'Neck', tag: 'ear' });
}
// Pose un point à la profondeur d sous la peau, en partant de p le long de la pente du champ.
function sink(p, d) { const g = [0, 0, 0], q = p.slice(); for (let i = 0; i < 12; i++) { const e = BODY.dist(...q) + d; BODY.grad(q[0], q[1], q[2], 1e-3, g); q[0] -= g[0] * e; q[1] -= g[1] * e; q[2] -= g[2] * e; } return q; }

export default {
  key: 'beast_fox', kind: 'fox', h: 0.0044, tris: 2600, tex: 512, mat: 'fur', sigma: 0.018, ao: 0.035, aoK: 0.5,
  body: { k: 0.03, bone: 'Spine', part: 'body', tag: 'coat' },
  bones: quadBones({ spine: [0, 0.3, 0], neck: [0, 0.318, 0.175], tail: [0, 0.35, -0.24], front: { hip: [0.04, 0.29, FZ - 0.015], knee: [FX, 0.108, FZ - 0.006] }, hind: { hip: [0.04, 0.3, HZ + 0.01], knee: [HX, 0.125, HZ - 0.03] } }),

  flesh(B) {
    BODY = B;
    B.ball([0, 0.3, 0.085], [0.055, 0.078, 0.115]); // cage thoracique
    B.cone([0, 0.322, 0], [0, 0.33, -0.14], 0.055, 0.045, { s: [0.9, 1, 1] }); // rein, ventre relevé
    B.ball([0, 0.314, -0.18], [0.05, 0.055, 0.07]); // croupe
    B.ball([0, 0.342, 0.12], [0.034, 0.028, 0.06], { k: 0.04 }); // garrot
    B.ball([0, 0.277, 0.183], [0.043, 0.053, 0.042], { k: 0.05, tag: 'chest' }); // poitrail, plastron
    B.set({ bone: 'Neck', part: 'head' });
    B.cone([0, 0.318, 0.182], [0, 0.431, 0.275], 0.058, 0.045, { k: 0.05, s: [0.84, 1, 1], tag: 'ruff' }); // encolure fournie
    B.ball([0, 0.34, 0.222], [0.037, 0.046, 0.038], { k: 0.05, tag: 'ruff' }); // jabot
    const hb = (c, r, o) => B.ball(hp(...c), r.map((v) => v * HS), o), hc = (a, b, ra, rb, o) => B.cone(hp(...a), hp(...b), ra * HS, rb * HS, o); // volumes de la tête, dans son repère
    hb([0, 0, 0], [0.038, 0.033, 0.044], { rot: HR, tag: 'skull' }); // crâne
    hb([0, 0.009, 0.026], [0.032, 0.019, 0.03], { rot: HR, k: 0.02, tag: 'skull' }); // front large et plat
    hc([0, -0.01, 0.042], [0, -0.02, 0.122], 0.0195, 0.0095, { k: 0.018, s: [1, 0.85, 1], rot: HR, tag: 'muzzle' }); // chanfrein long et fin
    hc([0, -0.028, 0.01], [0, -0.03, 0.112], 0.016, 0.0065, { k: 0.012, tag: 'jaw' }); // mâchoire
    B.both((s) => {
      hb([0.027 * s, -0.014, 0.01], [0.02, 0.022, 0.03], { rot: HR, k: 0.025, tag: 'cheek' }); // joue
      hb([0.04 * s, -0.022, -0.004], [0.014, 0.02, 0.026], { rot: [HA + 0.5, -0.45 * s, 0], k: 0.02, tag: 'cheek' }); // favoris
      hb([0.02 * s, 0.0145, 0.043], [0.012, 0.009, 0.015], { rot: HR, k: 0.012, tag: 'skull' }); // arcade
      hb([0.034 * s, 0.009, -0.014], [0.013, 0.015, 0.018], { rot: HR, k: 0.025, tag: 'skull' }); // pied de l'oreille
    });
    B.both((s) => {
      const f = s > 0 ? 0 : 1, h = s > 0 ? 2 : 3;
      B.set({ part: 'legF', bone: 'Hip' + f, tag: 'leg' });
      B.cone([0.03 * s, 0.326, FZ - 0.03], [0.04 * s, 0.265, FZ + 0.02], 0.034, 0.03, { s: [0.6, 1, 1], k: 0.04, tag: 'coat' }); // omoplate, pointe de l'épaule
      B.cone([0.04 * s, 0.265, FZ + 0.02], [FX * s, 0.215, FZ - 0.022], 0.03, 0.025, { s: [0.7, 1, 1], k: 0.04, tag: 'coat' }); // bras, jusqu'au coude
      B.ball([FX * s, 0.214, FZ - 0.036], [0.013, 0.02, 0.016], { k: 0.025, tag: 'coat' }); // pointe du coude
      B.cone([FX * s, 0.215, FZ - 0.02], [FX * s, 0.108, FZ - 0.006], 0.022, 0.0135, { k: 0.02 }); // avant-bras
      B.set({ bone: 'Knee' + f });
      B.cone([FX * s, 0.108, FZ - 0.006], [FX * s, 0.035, FZ - 0.002], 0.0135, 0.012, { k: 0.02 }); // poignet, métacarpe
      B.ball([FX * s, 0.0165, FZ + 0.008], [0.018, 0.0165, 0.024], { k: 0.012, tag: 'paw' }); // patte ramassée
      B.set({ part: 'legH', bone: 'Hip' + h });
      B.cone([0.03 * s, 0.304, HZ + 0.006], [0.042 * s, 0.224, HZ + 0.044], 0.054, 0.035, { s: [0.52, 1, 1], k: 0.04, tag: 'coat' }); // cuisse large
      B.ball([0.028 * s, 0.276, HZ - 0.036], [0.022, 0.04, 0.036], { k: 0.04, tag: 'coat' }); // fesse
      B.cone([HX * s, 0.212, HZ + 0.048], [HX * s, 0.125, HZ - 0.03], 0.03, 0.0145, { s: [0.8, 1, 1], k: 0.03 }); // jambe, du grasset au jarret
      B.set({ bone: 'Knee' + h });
      B.cone([HX * s, 0.125, HZ - 0.03], [HX * s, 0.035, HZ - 0.016], 0.014, 0.012, { k: 0.02 }); // canon
      B.ball([HX * s, 0.0165, HZ - 0.006], [0.018, 0.0165, 0.023], { k: 0.012, tag: 'paw' });
    });
    B.set({ part: 'tail', bone: 'Tail', tag: 'tail' });
    B.cone([0, 0.35, -0.235], [0, 0.336, -0.29], 0.02, 0.028, { k: 0.02 }); // attache fine
    B.chain([[0, 0.336, -0.29], [0, 0.308, -0.372], [0, 0.278, -0.462], [0, 0.256, -0.548], [0, 0.246, -0.612], [0, 0.246, -0.637]], [0.028, 0.047, 0.056, 0.05, 0.03, 0.012], { k: 0.035 }); // panache, porté bas
  },

  parts(X) {
    EYE = sink(hp(0.0225, 0.001, 0.048), 0.0015); NOSE = sink(hp(0, -0.018, 0.134), 0.0035);
    const g = nrm(BODY.grad(EYE[0], EYE[1], EYE[2], 2e-3).map((v, i) => v + [0.15, 0, 0.45][i])), tp = 1 / Math.hypot(g[0] / EYE_R[0], g[1] / EYE_R[1], g[2] / EYE_R[2]) - 0.0012;
    PUP = [EYE[0] + g[0] * tp, EYE[1] + g[1] * tp, EYE[2] + g[2] * tp]; // pupille en fente, à fleur de l'œil
    X.both((s) => {
      ear(X, s);
      X.orb([EYE[0] * s, EYE[1], EYE[2]], EYE_R, { seg: 8, bone: 'Neck', tag: 'eye', mat: 'eye_amber' });
      X.orb([PUP[0] * s, PUP[1], PUP[2]], PUP_R, { seg: 6, bone: 'Neck', tag: 'pupil', mat: 'eye_amber' });
      for (const [leg, lx, z] of [[s > 0 ? 0 : 1, FX, FZ + 0.025], [s > 0 ? 2 : 3, HX, HZ + 0.01]]) for (const dx of [-0.011, -0.004, 0.004, 0.011])
        X.tube([[(lx + dx) * s, 0.012, z - 0.004 - Math.abs(dx) * 0.45], [(lx + dx * 1.15) * s, 0.004, z + 0.013 - Math.abs(dx) * 0.45]], [0.0042, 0], { seg: 3, bone: 'Knee' + leg, tag: 'claw', mat: 'claw_dark' });
    });
    X.orb(NOSE, NOSE_R, { seg: 6, bone: 'Neck', tag: 'nose', mat: 'nose_dark' });
  },

  detail: (x, y, z) => (z > 0.26 && y > 0.39 ? 8 : y < 0.045 ? 2 : z < -0.3 ? 0.3 : 1), // plus de triangles pour la tête et les pattes, moins pour la queue

  // L'atelier ne rend l'étiquette d'une pièce nette qu'au premier texel de chaque triangle (c.part y est écrasé) : la peinture
  // reconnaît donc l'œil, la truffe, l'oreille et les griffes à leur place, et n'emploie de c.tag que celle de la chair.
  paint(c, K) {
    const rust = K.hex(0xd4773a), deep = K.hex(0xa9562b), gold = K.hex(0xe6a060), white = K.hex(0xe3dccd), black = K.hex(0x322a27), ax = Math.abs(c.x), sg = c.x < 0 ? -1 : 1;
    const d = BODY.dist(c.x, c.y, c.z), n = K.fbm(c.x * 34, c.y * 34, c.z * 12, 3), g = K.fbm(c.x * 120, c.y * 120, c.z * 50, 2); // mèches allongées, grain fin
    const L = hl(ax, c.y, c.z), E = hl(EYE[0], EYE[1], EYE[2]);
    const qe = ((ax - EYE[0]) / EYE_R[0]) ** 2 + ((c.y - EYE[1]) / EYE_R[1]) ** 2 + ((c.z - EYE[2]) / EYE_R[2]) ** 2;
    if (((ax - PUP[0]) / PUP_R[0]) ** 2 + ((c.y - PUP[1]) / PUP_R[1]) ** 2 + ((c.z - PUP[2]) / PUP_R[2]) ** 2 < 1.5) return [0.05, 0.04, 0.035]; // pupille
    if (qe < 1.1) return K.mix(K.hex(0xe9aa34), K.hex(0xb5681c), K.sstep(0.3, 1, Math.hypot(ax - PUP[0], c.y - PUP[1], c.z - PUP[2]) / 0.009)); // œil ambré
    if (((c.x - NOSE[0]) / NOSE_R[0]) ** 2 + ((c.y - NOSE[1]) / NOSE_R[1]) ** 2 + ((c.z - NOSE[2]) / NOSE_R[2]) ** 2 < 1.15) return Math.hypot(ax - 0.0042, c.y - NOSE[1] + 0.0012) < 0.0021 && c.z > NOSE[2] ? [0.04, 0.035, 0.035] : [0.13, 0.11, 0.11]; // truffe, narines
    if (c.y < 0.02 && d > 0.0012) return [0.2, 0.17, 0.15]; // griffes
    if (c.y < 0.006 && c.ny < -0.6) return [0.2, 0.16, 0.15]; // coussinets
    const fr = earFrame(sg), rel = [c.x - fr.b[0], c.y - fr.b[1], c.z - fr.b[2]], u = dot(rel, fr.A) / (fr.len * fr.len), ew = dot(rel, fr.W);
    if (u > -0.12 && u < 1.1 && d > 0.0015 && c.y > HC[1] && Math.abs(ew) < (0.034 * (1 - u) + 0.008) * HS && Math.abs(dot(rel, fr.F)) < 0.03) { // oreille : dos noir à pied roux, pavillon clair bordé de sombre
      const inner = c.nx * fr.F[0] + c.ny * fr.F[1] + c.nz * fr.F[2], wmax = (0.03 * (1 - u) + 0.004) * HS, rim = Math.abs(ew) / wmax;
      if (inner > 0.15) return K.mix(K.mix(K.hex(0xe0d3c0), K.hex(0xb58a78), K.sstep(0.6, 0.1, rim) * K.sstep(0.8, 0.2, u)), black, K.sstep(0.8, 1, rim) * 0.7);
      return K.mix(K.mix(rust, deep, 0.4), black, K.sstep(0.12, 0.34, u + (n - 0.5) * 0.15));
    }
    const up = c.ny + (n - 0.5) * 0.6, t = c.tag;
    let col = K.mix(K.mix(gold, rust, K.sstep(-0.35, 0.25, up)), deep, K.sstep(0.45, 1, up) * 0.75 + K.sstep(0.03, 0.005, ax) * K.sstep(0.6, 0.9, c.ny) * 0.25), w = 0; // dos plus sombre, raie du dos, flancs dorés
    if (t === 'coat' && c.z < -0.02) col = K.mix(col, K.hex(0xa08468), K.sstep(0.42, 0.7, K.fbm(c.x * 150, c.y * 150, c.z * 60, 2)) * K.sstep(-0.02, -0.14, c.z) * K.sstep(0.2, 0.3, c.y) * 0.4); // croupe grisonnée, poils à pointe claire
    const bib = K.sstep(0.012, -0.012, c.y - (0.318 + (c.z - 0.182) * 1.3) + 0.016 + (n - 0.5) * 0.03 + ax * 0.55) * K.sstep(0.13, 0.17, c.z) * K.sstep(0.2, 0.225, c.y); // gorge et plastron blancs, sous l'axe du cou
    if (t === 'coat' || t === 'chest' || t === 'leg') w = Math.max(bib, K.sstep(-0.05, -0.55, up) * K.sstep(0.3, 0.26, c.y) * K.sstep(0.19, 0.22, c.y) * K.sstep(-0.215, -0.17, c.z), K.sstep(0.31, 0.275, c.y - (n - 0.5) * 0.03) * K.sstep(0.15, 0.6, c.nz) * K.sstep(0.13, 0.16, c.z) * K.sstep(0.2, 0.225, c.y)); // ventre, poitrail
    if (t === 'ruff') w = bib;
    if (t === 'cheek') w = K.sstep(0.004, -0.008, L[1] + L[2] * 0.25 + (n - 0.5) * 0.008);
    if (t === 'jaw') w = 1;
    if (t === 'muzzle') w = K.sstep(-0.012, -0.02, L[1] + (L[2] - 0.042) * 0.1);
    col = K.mix(col, white, w);
    if (t === 'muzzle' || t === 'skull' || t === 'cheek' || t === 'jaw') { // masque : tour de l'œil, larme, tache du museau, lèvres noires
      const dk = K.hex(0x4a3226);
      col = K.mix(col, dk, K.sstep(0.006, 0.0015, segd(L, [E[0] - 0.004, E[1] - 0.004, E[2] + 0.006], [0.014, -0.012, 0.07])) * 0.6);
      col = K.mix(col, dk, K.sstep(0.012, 0.003, Math.hypot(L[0] - 0.012, L[1] + 0.016, (L[2] - 0.088) * 0.55)) * 0.45);
      col = K.mix(col, [0.14, 0.11, 0.1], K.sstep(3.2, 1.6, ((ax - EYE[0]) / (EYE_R[0] * 1.25)) ** 2 + ((c.y - EYE[1] - (c.z - EYE[2]) * 0.25) / EYE_R[1]) ** 2 + ((c.z - EYE[2]) / (EYE_R[2] * 1.5)) ** 2) * 0.9); // tour de l'œil en amande
      if (t === 'muzzle' || t === 'jaw') col = K.mix(col, [0.15, 0.12, 0.11], K.sstep(0.003, 0.001, Math.abs(L[1] + 0.0268 + (L[2] - 0.04) * 0.02 - K.sstep(0.065, 0.04, L[2]) * 0.005)) * K.sstep(0.004, 0.008, L[0]) * K.sstep(0.038, 0.046, L[2]) * 0.65);
    }
    if (t === 'leg' || t === 'paw') { const hind = c.z < 0, top = (hind ? 0.16 : 0.18) + c.nz * (hind ? 0.03 : 0.035); col = K.mix(col, black, K.sstep(top, top - 0.06, c.y + (n - 0.5) * 0.04)); } // bas noirs, plus hauts sur le devant
    if (t === 'tail') { col = K.mix(col, K.hex(0x5a3d30), Math.max(K.sstep(-0.5, -0.575, c.z + (n - 0.5) * 0.05) * 0.6, K.sstep(0.3, 0.9, c.ny) * K.sstep(0.45, 0.7, g) * 0.35)); col = K.mix(col, white, K.sstep(-0.572, -0.596, c.z + (n - 0.5) * 0.03)); } // poils à pointe noire, anneau sombre, bout blanc
    const k = 0.86 + 0.2 * n + 0.1 * (g - 0.5);
    return [col[0] * k, col[1] * k, col[2] * k];
  }
};
