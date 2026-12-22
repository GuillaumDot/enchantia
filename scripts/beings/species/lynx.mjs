// scripts/beings/species/lynx.mjs — Lynx boréal adulte, à sa vraie taille : 0,62 m au garrot (croupe un peu plus haute), 1,00 m du nez
// à la croupe, queue courte de 0,18 m au bout noir. Haut sur pattes, tronc court, très grosses pattes rondes à quatre doigts, tête ronde
// à favoris (éventail de chair + pointes nettes), pinceaux noirs aux oreilles, pelage fauve tacheté, dessous clair.
// Trois choix propres à cette fiche : l'omoplate tient au tronc (os Spine) pour que le garrot ne bouge pas quand les antérieurs partent
// ensemble au galop ; les pièces nettes (yeux, truffe, griffes) sont posées à fleur de peau en marchant dans le champ de chair (skin) ;
// la pupille est une petite pièce en relief, nette quelle que soit la finesse de la texture.
import { quadBones } from '../build.mjs';

const FZ = 0.29, HZ = -0.29, LX = 0.076, HX = 0.08; // pieds avant / arrière (z), écart des pattes (x)
const OY = 0.675, OZ = 0.428, hd = (x, y, z) => [x, OY + y, OZ + z]; // centre du crâne : toute la tête est posée par rapport à lui
const EAR = (s) => [hd(0.049 * s, 0.033, -0.014), hd(0.063 * s, 0.071, -0.023), hd(0.074 * s, 0.101, -0.029), hd(0.08 * s, 0.123, -0.033)]; // oreille, du pied à la pointe
const EX = 0.032, EY = OY + 0.011, NY = OY - 0.015, MY = OY - 0.046, FACE = { ez: OZ + 0.08 }; // œil, truffe, bouche
const TOES = [[-0.035, 0.044], [-0.012, 0.06], [0.012, 0.06], [0.035, 0.044]]; // doigts : écart (x), avancée (z) depuis le pied
let BODY = null, LAST = null; // la chair, gardée pour poser les pièces nettes à fleur de peau ; dernière pièce peinte

// Point de la peau atteint en partant de p dans la direction d (marche dans le champ de chair), enfoncé de « sink » mètres.
function skin(p, d, sink = 0) {
  const l = Math.hypot(d[0], d[1], d[2]), u = [d[0] / l, d[1] / l, d[2] / l], q = p.slice();
  for (let i = 0; i < 60; i++) { const e = BODY.dist(q[0], q[1], q[2]); if (e < 2e-4) break; q[0] += u[0] * e; q[1] += u[1] * e; q[2] += u[2] * e; }
  return [q[0] + u[0] * sink, q[1] + u[1] * sink, q[2] + u[2] * sink];
}
const segD = (x, y, ax, ay, bx, by) => { const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2))); return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)); };

export default {
  key: 'beast_lynx', kind: 'lynx', h: 0.0045, tris: 2700, tex: 512, mat: 'fur', sigma: 0.024,
  mats: { eye_amber: { rough: 0.25 }, nose_dark: { rough: 0.5 }, claw_dark: { rough: 0.45 } },
  body: { k: 0.04, bone: 'Spine', part: 'body', tag: 'coat' },
  bones: quadBones({ spine: [0, 0.52, 0], neck: [0, 0.545, 0.27], tail: [0, 0.6, -0.41], front: { hip: [0.07, 0.47, FZ - 0.04], knee: [LX, 0.17, FZ - 0.02] }, hind: { hip: [0.07, 0.52, HZ - 0.01], knee: [HX, 0.21, HZ - 0.075] } }),

  flesh(B) {
    BODY = B;
    B.ball([0, 0.47, 0.16], [0.112, 0.135, 0.18]); // cage thoracique
    B.ball([0, 0.46, 0.265], [0.085, 0.1, 0.09], { k: 0.05 }); // poitrail
    B.cone([0, 0.487, 0.03], [0, 0.512, -0.22], 0.131, 0.128, { s: [0.82, 1, 1] }); // rein, ventre à peine relevé
    B.ball([0, 0.535, -0.31], [0.1, 0.112, 0.125]); // croupe, plus haute que le garrot
    B.ball([0, 0.553, 0.18], [0.055, 0.045, 0.09], { k: 0.05 }); // garrot
    B.set({ bone: 'Neck', part: 'head' });
    B.cone([0, 0.505, 0.275], hd(0, -0.04, -0.05), 0.118, 0.094, { k: 0.06, s: [0.8, 1, 1], tag: 'neck' }); // encolure courte et épaisse
    B.ball(hd(0, -0.075, -0.012), [0.05, 0.05, 0.055], { k: 0.04, tag: 'neck' }); // gorge fournie
    B.ball([0, 0.55, 0.38], [0.06, 0.07, 0.058], { k: 0.05, tag: 'neck' }); // jabot : la ligne de gorge tombe droit sur le poitrail
    B.ball(hd(0, 0, 0), [0.074, 0.066, 0.082], { tag: 'skull' }); // crâne rond
    B.ball(hd(0, 0.02, 0.05), [0.05, 0.034, 0.036], { k: 0.03, tag: 'brow' }); // front
    B.both((s) => B.ball(hd(0.052 * s, -0.025, 0.028), [0.037, 0.042, 0.047], { k: 0.03, tag: 'cheek' })); // joues
    B.both((s) => B.ball(hd(0.082 * s, -0.053, -0.012), [0.03, 0.058, 0.03], { k: 0.03, rot: [0, 0, 0.5 * s], tag: 'ruff' })); // favoris, en éventail
    B.ball(hd(0, -0.022, 0.088), [0.038, 0.032, 0.04], { k: 0.025, tag: 'muzzle' }); // museau court et carré
    B.both((s) => B.ball(hd(0.021 * s, -0.04, 0.1), [0.024, 0.021, 0.025], { k: 0.012, tag: 'pad' })); // babines
    B.ball(hd(0, -0.062, 0.086), [0.026, 0.02, 0.027], { k: 0.015, tag: 'chin' }); // menton
    B.both((s) => {
      const f = s > 0 ? 0 : 1, h = s > 0 ? 2 : 3;
      B.set({ part: 'legF', bone: 'Hip' + f, tag: 'leg' });
      B.cone([0.06 * s, 0.54, FZ - 0.1], [0.074 * s, 0.46, FZ - 0.045], 0.068, 0.064, { s: [0.62, 1, 1], k: 0.06, tag: 'coat', bone: 'Spine' }); // omoplate : tient au tronc, le garrot ne bouge pas au galop
      B.cone([0.075 * s, 0.465, FZ - 0.04], [0.08 * s, 0.35, FZ - 0.05], 0.064, 0.054, { s: [0.72, 1, 1], k: 0.055, tag: 'coat' }); // pointe de l'épaule et bras, jusqu'au coude
      B.ball([0.082 * s, 0.36, FZ - 0.092], [0.026, 0.034, 0.034], { k: 0.03, tag: 'coat' }); // pointe du coude
      B.cone([0.08 * s, 0.35, FZ - 0.05], [LX * s, 0.17, FZ - 0.02], 0.054, 0.041, { k: 0.03 }); // avant-bras
      B.set({ bone: 'Knee' + f });
      B.cone([LX * s, 0.17, FZ - 0.02], [LX * s, 0.06, FZ - 0.008], 0.041, 0.042, { k: 0.025 }); // poignet et main
      B.ball([LX * s, 0.033, FZ + 0.012], [0.05, 0.033, 0.056], { k: 0.02, tag: 'paw' }); // grosse patte ronde
      for (const [dx, dz] of TOES) B.ball([(LX + dx) * s, 0.021, FZ + dz], [0.0145, 0.019, 0.025], { k: 0.008, tag: 'toe' }); // doigts
      B.set({ part: 'legH', bone: 'Hip' + h });
      B.cone([0.066 * s, 0.545, HZ - 0.01], [0.088 * s, 0.37, HZ + 0.115], 0.1, 0.066, { s: [0.6, 1, 1], k: 0.07, tag: 'coat' }); // cuisse
      B.cone([0.07 * s, 0.48, HZ - 0.065], [HX * s, 0.27, HZ - 0.075], 0.062, 0.04, { s: [0.7, 1, 1], k: 0.05, tag: 'coat' }); // culotte, de la fesse au jarret
      B.cone([0.088 * s, 0.37, HZ + 0.105], [HX * s, 0.21, HZ - 0.075], 0.062, 0.04, { k: 0.035 }); // jambe, du grasset au jarret
      B.set({ bone: 'Knee' + h });
      B.cone([HX * s, 0.21, HZ - 0.075], [HX * s, 0.06, HZ - 0.035], 0.039, 0.04, { k: 0.025 }); // canon
      B.ball([HX * s, 0.222, HZ - 0.092], [0.027, 0.034, 0.03], { k: 0.02 }); // pointe du jarret
      B.ball([HX * s, 0.033, HZ + 0.002], [0.048, 0.033, 0.054], { k: 0.02, tag: 'paw' });
      for (const [dx, dz] of TOES) B.ball([(HX + dx) * s, 0.021, HZ + dz - 0.01], [0.014, 0.019, 0.025], { k: 0.008, tag: 'toe' });
    });
    B.set({ part: 'tail', bone: 'Tail', tag: 'tail' });
    B.chain([[0, 0.6, -0.4], [0, 0.545, -0.462], [0, 0.47, -0.495]], [0.035, 0.037, 0.033], { k: 0.03 }); // queue courte
  },

  parts(X) {
    X.both((s) => {
      const e = EAR(s), t = e[3];
      X.tube(e, [[0.043, 0.015], [0.034, 0.011], [0.018, 0.006], 0], { seg: 6, side: [1, 0, -0.9 * s], bone: 'Neck', tag: 'ear' }); // pavillon tourné de 42° vers le dehors : large de face comme de profil
      X.tube([[t[0] - 0.003 * s, t[1] - 0.012, t[2]], [t[0] + 0.003 * s, t[1] + 0.018, t[2] - 0.002], [t[0] + 0.009 * s, t[1] + 0.048, t[2] - 0.006]], [0.005, 0.008, 0], { seg: 4, bone: 'Neck', tag: 'tuft' }); // pinceau
      X.tube([hd(0.088 * s, -0.07, 0.004), hd(0.1 * s, -0.108, 0.028), hd(0.106 * s, -0.146, 0.052)], [[0.024, 0.011], [0.015, 0.007], 0], { seg: 6, side: [s, 0.4, 0], bone: 'Neck', tag: 'ruffTip' }); // pointe basse des favoris : dépasse sous la mâchoire, de profil aussi
      X.tube([hd(0.098 * s, -0.045, -0.004), hd(0.122 * s, -0.067, -0.014), hd(0.138 * s, -0.083, -0.024)], [[0.018, 0.009], [0.011, 0.005], 0], { seg: 6, side: [0.5 * s, 1, 0], bone: 'Neck', tag: 'ruffTip' }); // pointe haute
      const eye = skin([EX * s, EY, OZ + 0.2], [0, 0, -1], 0.0065); FACE.ez = eye[2];
      X.orb(eye, [0.015, 0.014, 0.01], { seg: 8, bone: 'Neck', tag: 'eye', mat: 'eye_amber' });
      X.orb([eye[0], eye[1], eye[2] + 0.0072], [0.0042, 0.0064, 0.004], { seg: 6, bone: 'Neck', tag: 'pupil', mat: 'eye_amber' }); // pupille en relief : nette quelle que soit la texture
      for (const [leg, lx, z] of [[s > 0 ? 0 : 1, LX, FZ], [s > 0 ? 2 : 3, HX, HZ - 0.01]]) for (const [dx] of TOES) {
        const p = skin([(lx + dx) * s, 0.019, z + 0.2], [0, 0, -1], 0.005);
        X.tube([p, [p[0], 0.005, p[2] + 0.013]], [0.006, 0], { seg: 3, bone: 'Knee' + leg, tag: 'claw', mat: 'claw_dark' }); // griffes à peine sorties
      }
    });
    X.orb(skin([0, NY, OZ + 0.25], [0, 0, -1], 0.008), [0.018, 0.013, 0.012], { seg: 6, bone: 'Neck', tag: 'nose', mat: 'nose_dark' });
  },

  detail: (x, y, z) => (z > 0.35 && y > 0.575 ? 8 : y < 0.06 ? 1.2 : 1), // plus de triangles pour la tête et les pattes

  paint(c, K) {
    // build.mjs remplace c.part au premier texel de chaque triangle puis le perd (undefined) : on garde la dernière pièce vue
    if (c.part !== undefined) LAST = c.part; const crisp = LAST && LAST[0] === '#' ? LAST.slice(LAST.indexOf(':') + 1) : null, tag = crisp || c.tag;
    const ax = Math.abs(c.x), sx = c.x < 0 ? -1 : 1, { mix, sstep } = K;
    const tawny = K.hex(0xcfa678), rust = K.hex(0xb08258), buff = K.hex(0xd9c3a0), grey = K.hex(0xbfae96), pale = K.hex(0xeadfc9), dark = K.hex(0x4a3628), black = [0.1, 0.085, 0.075];
    const dx = ax - EX, dy = c.y - EY, eu = dx * 0.966 + dy * 0.259, ev = dy * 0.966 - dx * 0.259; // repère de l'œil, coin externe relevé
    if (tag === 'eye') { // iris ambre au bord sombre (la pupille est une pièce à part)
      if (Math.hypot(eu, ev * 1.1) > 0.0118 || c.nz < 0.1) return black;
      return mix(K.hex(0xf4cc5e), K.hex(0xc98a32), sstep(0.005, 0.011, Math.hypot(eu, ev)));
    }
    if (tag === 'pupil') return [0.045, 0.04, 0.035];
    if (tag === 'nose') return mix(K.hex(0xb06a56), K.hex(0x4a2a24), sstep(-0.002, -0.008, c.y - NY) * 0.7 + (Math.hypot(ax - 0.008, c.y - NY + 0.004) < 0.004 ? 0.6 : 0));
    if (tag === 'claw') return [0.24, 0.2, 0.17];
    if (tag === 'tuft') return black;
    const n = K.fbm(c.x * 30, c.y * 30, c.z * 12, 3), g = K.fbm(c.x * 110, c.y * 110, c.z * 60, 2); // mèches, grain fin
    const shade = (col) => { const k = 0.84 + 0.24 * n + 0.12 * (g - 0.5); return [col[0] * k, col[1] * k, col[2] * k]; };
    if (tag === 'ear') { // dedans clair bordé de sombre, dos noir à tache claire
      const t = (c.y - OY - 0.037) / 0.086, face = c.nz * 0.743 + sx * c.nx * 0.669, w = Math.abs((ax - 0.05 - 0.03 * t) * 0.743 - (c.z - OZ + 0.015 + 0.018 * t) * 0.669) / (0.045 * Math.max(0.05, 1 - t) ** 0.7); // w : 0 au milieu du pavillon, 1 au bord
      if (face > 0.1) return shade(mix(mix(mix(pale, K.hex(0xd9b79a), sstep(0.55, 0.1, t) * 0.6), black, sstep(0.78, 0.95, t)), dark, sstep(0.62, 0.86, w) * 0.85));
      return shade(mix(black, K.hex(0xcfc4b4), sstep(0.2, 0.32, t) * sstep(0.72, 0.58, t) * 0.9));
    }
    if (tag === 'ruffTip') return shade(mix(pale, black, sstep(OY - 0.085, OY - 0.11, c.y - (ax - 0.1) * 0.7) * 0.9));
    const up = sstep(-0.8, -0.2, c.ny + (n - 0.5) * 0.4), inner = sstep(0.1, -0.5, sx * c.nx) * sstep(0.46, 0.34, c.y); // 0 dessous, 1 flancs et dos ; face interne des pattes
    let col = mix(tawny, buff, sstep(0.44, 0.36, c.y + (n - 0.5) * 0.08) * sstep(0.27, 0.15, Math.abs(c.z - 0.02)) * 0.9); // bas des flancs plus pâle
    col = mix(mix(col, pale, 0.3 * sstep(0.25, 0.03, c.y)), pale, Math.max(1 - up, inner * 0.85)); // pattes éclaircies vers le pied, dessous et dedans clairs
    col = mix(col, grey, sstep(0.45, 0.75, K.fbm(c.x * 14 + 5, c.y * 14, c.z * 9, 2)) * up * (1 - inner) * 0.45); // givre gris du pelage
    col = mix(col, rust, sstep(0.55, 0.98, c.ny) * sstep(0.1, 0.03, ax) * 0.7); // raie du dos plus soutenue
    const back = sstep(0.6, 0.95, c.ny), sp = K.spots(c.x * 24, c.y * 24, c.z * (24 - 13 * back)), spot = sstep(0.31, 0.21, sp + (n - 0.5) * 0.16); // semis de taches, allongées sur le dos
    let spotK = up * (1 - inner) * (0.56 + 0.24 * sstep(0.36, 0.26, c.y)) * sstep(0.05, 0.11, c.y); // plus nettes sur les pattes
    if (tag === 'paw' || tag === 'toe') {
      if (c.ny < -0.55) col = mix(col, dark, 0.8); // coussinets
      if (tag === 'toe') { const lx = c.z > 0 ? LX : HX, d = Math.min(Math.abs(ax - lx), Math.abs(ax - lx - 0.0235), Math.abs(ax - lx + 0.0235)); col = mix(col, dark, sstep(0.004, 0.0015, d) * sstep(0.04, 0.028, c.y) * 0.45); } // sillons entre les doigts
    }
    if ((tag === 'coat' || tag === 'leg') && c.z < -0.3) col = mix(mix(col, pale, sstep(-0.5, -0.9, c.nz) * sstep(0.56, 0.44, c.y) * sstep(0.26, 0.36, c.y) * 0.4), dark, sstep(-0.55, -0.95, c.nz) * sstep(0.22, 0.12, c.y) * 0.55); // arrière des cuisses plus clair, talon sombre
    if (tag === 'tail') { col = mix(col, black, sstep(0.515, 0.495, c.y + (n - 0.5) * 0.02)); spotK *= 0.4; } // bout de queue noir
    if (tag === 'neck') { col = mix(col, pale, Math.max(sstep(0.15, -0.45, c.ny), sstep(0.25, 0.8, c.nz)) * 0.92); spotK *= 0.5; } // gorge blanche
    if (tag === 'coat' && c.z > 0.2 && c.y < 0.54) col = mix(col, pale, sstep(0.25, 0.8, c.nz) * sstep(0.54, 0.48, c.y) * 0.88); // plastron clair
    if (tag === 'skull' || tag === 'brow' || tag === 'cheek' || tag === 'ruff' || tag === 'muzzle' || tag === 'pad' || tag === 'chin') { // visage
      spotK = 0;
      if (tag === 'cheek') col = mix(mix(buff, tawny, sstep(-0.035, 0.005, c.y - OY)), pale, sstep(0, -0.6, c.ny) * 0.8);
      if (tag === 'ruff') { const r = Math.hypot(ax - EX, c.y - EY); col = mix(mix(buff, pale, sstep(0.06, 0.09, r) * 0.85), black, Math.max(sstep(0.008, 0.003, Math.abs(r - 0.074)) * sstep(0.3, 0.45, n + 0.25), sstep(0.005, 0.002, Math.abs(r - 0.096)) * 0.7) * 0.85); } // favoris clairs rayés de noir
      if (tag === 'muzzle') col = mix(pale, tawny, sstep(0.3, 0.8, c.ny) * 0.9);
      if (tag === 'pad') col = mix(pale, dark, K.spots(c.x * 240, c.y * 240, c.z * 240) < 0.3 && c.nz < 0.85 ? 0.5 : 0); // points des moustaches
      if (tag === 'chin') col = pale;
      if (tag === 'skull' || tag === 'brow') col = mix(col, dark, sstep(0.65, 0.95, Math.abs(Math.sin(ax * 180 + 0.6))) * sstep(OY + 0.045, OY + 0.058, c.y) * sstep(OZ - 0.075, OZ - 0.02, c.z) * (0.15 + 0.4 * n)); // raies du front
      if (c.z > FACE.ez - 0.04) { // tour de l'œil : blanc, liseré noir, larmier, trait du coin externe
        const de = Math.hypot(eu, ev * 1.3);
        col = mix(col, pale, sstep(0.028, 0.019, de) * 0.9);
        col = mix(col, dark, sstep(0.004, 0.0015, segD(ax, c.y, EX - 0.012, EY - 0.005, 0.014, EY - 0.03)) * 0.75);
        col = mix(col, black, Math.max(sstep(0.0165, 0.0148, de), sstep(0.0035, 0.0015, segD(ax, c.y, EX + 0.012, EY + 0.004, EX + 0.025, EY + 0.008))));
      }
      if (c.z > OZ + 0.08 && c.y < NY) { // bouche : sillon sous la truffe, deux arcs
        if (ax < 0.003 && c.y > MY) col = mix(col, dark, 0.75);
        if (Math.abs(c.y - (MY - ax * 0.4)) < 0.003 && ax < 0.032) col = mix(col, dark, 0.8);
      }
    }
    return shade(mix(col, dark, spot * spotK));
  }
};
