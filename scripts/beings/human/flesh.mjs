// scripts/beings/human/flesh.mjs — Chair et habit de corps des humains (volumes fondus, sdf.mjs), dans la pose de repos du squelette
// `human_base_m` : 1 u = 1 m, pieds à Y = 0, face vers +Z, gauche +X, bras ballants. Chaque volume dit son os (poids de peau) et son
// étiquette : la partie du corps (ArmL ArmR LegL LegR Torso Head) et la région de matière (0 peau, 1 chemise, 2 braies, 3 cuir).
// Trois fiches, pas une seule étirée : l'homme, la femme (épaules étroites, buste, hanches), l'enfant (tête ronde, membres courts et
// pleins). La femme se dessine dans le repère de l'homme (son squelette est le même, réduit de 17/18) ; l'enfant, à sa vraie taille.
import { makeBody } from '../sdf.mjs';
export const S2 = [['L', 1], ['R', -1]];
// articulations de repos (m) : homme et femme (repère homme) ; enfant (1,06 m)
const joints = (o) => { const J = { ...o.mid }; for (const [S, s] of S2) for (const k in o.side) J[k + '_' + S] = [o.side[k][0] * s, o.side[k][1], o.side[k][2]]; return J; };
export const ADULT = joints({ mid: { Hips: [0, 0.95, 0], Spine: [0, 1.05, 0], Chest: [0, 1.24, 0], Neck: [0, 1.45, 0], Head: [0, 1.57, 0] }, side: { UpperArm: [0.18, 1.455, 0], LowerArm: [0.232, 1.16, 0], Hand: [0.279, 0.894, 0], UpperLeg: [0.095, 0.93, 0], LowerLeg: [0.1, 0.5, 0.005], Foot: [0.1, 0.09, 0] } });
export const CHILD = joints({ mid: { Hips: [0, 0.514, 0], Spine: [0, 0.574, 0], Chest: [0, 0.688, 0], Neck: [0, 0.808, 0], Head: [0, 0.866, 0] }, side: { UpperArm: [0.103, 0.811, 0], LowerArm: [0.131, 0.647, 0], Hand: [0.157, 0.5, 0], UpperLeg: [0.057, 0.502, 0], LowerLeg: [0.06, 0.27, 0.003], Foot: [0.06, 0.049, 0] } });

// Main à demi refermée : les doigts enroulent l'axe du poing (socket : z), le pouce par-dessus ; un manche passe dedans.
function hand(B, s, S, W, G, k = 1, o = {}) { // W poignet, G centre du poing, k échelle
  const t = { bone: 'Hand_' + S, part: 'Arm' + S, tag: 0, k: 0.007 * k }, X = (dx, dy, dz) => [G[0] + dx * k * s, G[1] + dy * k, G[2] + dz * k], th = o.thick || 1;
  B.cone([W[0], W[1] + 0.014 * k, W[2]], [G[0] + 0.009 * k * s, G[1] + 0.054 * k, G[2] - 0.002 * k], 0.0265 * k * th, 0.0275 * k * th, { ...t, s: [0.8, 1, 1.12], k: 0.014 * k });
  B.ball(X(0.013, 0.036, -0.001), [0.0165 * k * th, 0.036 * k, 0.041 * k], { ...t, k: 0.012 * k }); // dos de la main
  for (let f = 0; f < 4; f++) {
    const z = (0.029 - f * 0.0195), l = [0.94, 1, 0.97, 0.8][f], r = (0.0104 - (f === 3 ? 0.0014 : 0)) * k * th;
    B.chain([X(0.016, 0.014, z), X(0.013, -0.018 * l, z), X(-0.006, -0.028 * l, z), X(-0.0205, -0.014 * l, z)], [r, r, r * 0.95, r * 0.82], t);
  }
  B.chain([X(0.004, 0.044, 0.034), X(-0.012, 0.018, 0.047), X(-0.021, 0.0, 0.036)], [0.0135 * k * th, 0.0115 * k * th, 0.0095 * k * th], t);
}

// Tête : crâne, joues, mâchoire, nez, arcades, lèvres, oreilles. C centre du crâne, q.k taille ; q : forme propre (mâchoire, nez, front, joues).
function head(B, C, q) {
  const K = q.k || 1, X = (x, y, z) => [C[0] + x * K, C[1] + y * K, C[2] + z * K], O = (o) => ({ bone: 'Head', part: 'Head', tag: 0, ...o, k: o.k * K });
  const b = (c, r, o) => B.ball(X(...c), r.map((v) => v * K), O(o)), n = (a, c, ra, rb, o) => B.cone(X(...a), X(...c), ra * K, rb * K, O(o));
  b([0, 0.004, -0.012], [q.w, 0.094, 0.1], { k: 0.03 }); b([0, 0.03, 0.03], [q.w * 0.9, 0.056, 0.057], { k: 0.03 }); // crâne, front
  b([0, -0.044, 0.03], [q.w * 0.84, 0.07, 0.058], { k: 0.026 }); b([0, -0.082, 0.05], [0.037, 0.034, 0.037], { k: 0.026 }); // face, tour de bouche
  for (const s of [1, -1]) {
    n([q.jaw * s, -0.062, 0.002], [q.chin * s, -0.119, 0.06], 0.026, 0.017, { k: 0.026 }); // mâchoire
    b([q.cheek * s, -0.03, 0.053], [0.022, 0.0155, 0.022], { k: 0.028 }); // pommette
    n([0.011 * s, 0.0065, 0.0835], [0.045 * s, 0.009, 0.067], 0.0098 * q.brow, 0.0075 * q.brow, { k: 0.014 }); // arcade
    b([0.0305 * s, -0.0105, 0.0965], [0.0185, 0.011, 0.0165], { k: 0.009, cut: true }); b([0.0305 * s, -0.0115, 0.0715], [0.0135, 0.0105, 0.0122], { k: 0.002 }); // orbite, œil
    b([0.012 * s, -0.0505, 0.0895], [0.0078, 0.0068, 0.0095], { k: 0.006 }); // aile du nez
    b([(q.w + 0.003) * s, -0.02, -0.006], [0.0075, 0.03, 0.0185], { k: 0.007, rot: [0.18, 0.32 * s, 0.1 * -s] }); // oreille
  }
  n([0, 0.002, 0.0835], [0, -0.044, 0.084 + q.nose], 0.0082, 0.0112, { k: 0.009 }); // nez
  b([0, -0.121, 0.066], [0.02 + q.chin * 0.5, 0.0165, 0.018], { k: 0.02 }); // menton
  n([-0.0165, -0.0775, 0.0845], [0.0165, -0.0775, 0.0845], 0.0062 * q.lip, 0.0062 * q.lip, { k: 0.005 }); n([-0.0145, -0.0905, 0.0835], [0.0145, -0.0905, 0.0835], 0.0074 * q.lip, 0.0074 * q.lip, { k: 0.005 }); // lèvres
  n([-0.022, -0.0838, 0.0945], [0.022, -0.0838, 0.0945], 0.0026, 0.0026, { k: 0.003, cut: true }); // bouche
}

export function man() {
  const B = makeBody({ k: 0.03, bone: 'Chest', part: 'Torso', tag: 1 }), J = ADULT, sh = { bone: 'Chest', part: 'Torso', tag: 1 };
  head(B, [0, 1.695, 0], { k: 1.07, w: 0.0765, jaw: 0.046, chin: 0.014, cheek: 0.043, brow: 1.15, nose: 0.021, lip: 1 });
  B.cone([0, 1.44, -0.014], [0, 1.6, -0.006], 0.061, 0.055, { bone: 'Neck', part: 'Torso', tag: 0, k: 0.022 });
  B.tube([0, 1.44, -0.014], [0, 1.488, -0.009], 0.078, 0.0665, { ...sh, bone: 'Neck', s: [1.06, 1, 1], k: 0.01 }); // col de chemise
  B.ball([0, 1.3, -0.004], [0.158, 0.175, 0.108], { ...sh, k: 0.045 }); B.cone([0, 1.08, 0], [0, 1.26, -0.002], 0.112, 0.128, { ...sh, bone: 'Spine', s: [1.16, 1, 0.84], k: 0.04 });
  B.both((s) => {
    const S = s > 0 ? 'L' : 'R', a = { bone: 'UpperArm_' + S, part: 'Arm' + S }, f = { bone: 'LowerArm_' + S, part: 'Arm' + S };
    B.ball([0.066 * s, 1.34, 0.056], [0.074, 0.054, 0.046], { ...sh, k: 0.045 }); B.ball([0.082 * s, 1.3, -0.052], [0.075, 0.11, 0.05], { ...sh, k: 0.045 }); // pectoral, dorsal
    B.cone([0.03 * s, 1.482, -0.02], [0.155 * s, 1.446, -0.006], 0.047, 0.042, { ...sh, k: 0.04 }); // trapèze
    B.ball([0.178 * s, 1.412, -0.001], [0.05, 0.066, 0.055], { ...a, tag: 1, k: 0.04 }); // deltoïde
    B.cone([0.183 * s, 1.41, -0.002], [0.22 * s, 1.225, -0.002], 0.047, 0.042, { ...a, tag: 1, k: 0.03 });
    B.cone([0.224 * s, 1.21, 0], [0.242 * s, 1.1, 0.002], 0.036, 0.0405, { ...f, tag: 0, k: 0.01 }); B.cone([0.242 * s, 1.1, 0.002], [0.2785 * s, 0.9, 0], 0.0405, 0.0262, { ...f, tag: 0, k: 0.012, s: [0.94, 1, 1.06] });
    B.tube([0.214 * s, 1.262, -0.002], [0.2315 * s, 1.148, 0], 0.044, 0.0535, { ...a, tag: 1, k: 0.004 }); // manche large, ourlet net
    hand(B, s, S, J['Hand_' + S], [0.294 * s, 0.81, 0.005], 1);
  });
  legs(B, { hip: [0.15, 0.1, 0.104], glute: 0.076, thigh: 0.086, knee: 0.061, calf: 0.054, blouse: 0.063, boot: 0.053 });
  B.tube([0, 0.987, 0], [0, 1.031, 0], 0.1385, 0.1375, { bone: 'Spine', part: 'Torso', tag: 3, s: [1.13, 1, 0.86], k: 0.003 }); // ceinture
  return B;
}

// Bassin, cuisses et mollets dans des braies qui blousent sur la botte, botte à revers et semelle plate.
function legs(B, q, Y = (y) => y, X = 0.095, m = 1) {
  const p = { bone: 'Hips', part: 'Torso', tag: 2 };
  B.ball([0, Y(0.945), -0.004 * m], [q.hip[0], q.hip[1], q.hip[2]], { ...p, k: 0.04 * m });
  B.both((s) => {
    const S = s > 0 ? 'L' : 'R', t = { bone: 'UpperLeg_' + S, part: 'Leg' + S, tag: 2 }, l = { bone: 'LowerLeg_' + S, part: 'Leg' + S }, f = { bone: 'Foot_' + S, part: 'Leg' + S, tag: 3 }, x = X * s, x1 = (X + 0.005 * m) * s;
    B.ball([x * 0.7, Y(0.905), -0.047 * m], [q.glute, q.glute * 1.05, q.glute * 0.9], { ...p, k: 0.04 * m });
    B.cone([x, Y(0.885), 0], [x1, Y(0.52), 0.008 * m], q.thigh, q.knee, { ...t, k: 0.03 * m });
    B.cone([x1, Y(0.52), 0.008 * m], [x1, Y(0.315), -0.004 * m], q.knee, q.blouse, { ...l, tag: 2, k: 0.024 * m }); B.ball([x1, Y(0.405), -0.022 * m], [q.calf * 0.96, 0.085 * m, q.calf], { ...l, tag: 2, k: 0.03 * m });
    B.tube([x1, Y(0.272), -0.004 * m], [x1, Y(0.205), -0.004 * m], q.boot * 1.2, q.boot * 1.11, { ...l, tag: 3, k: 0.004 * m }); // revers de botte
    B.cone([x1, Y(0.225), -0.004 * m], [x1, Y(0.1), -0.008 * m], q.boot * 0.97, q.boot * 0.8, { ...l, tag: 3, k: 0.005 * m });
    B.cone([x1, 0.058 * m, -0.022 * m], [x1 * 1.03, 0.04 * m, 0.105 * m], 0.045 * m, 0.036 * m, { ...f, k: 0.024 * m }); B.ball([x1 * 1.04, 0.034 * m, 0.122 * m], [0.043 * m, 0.031 * m, 0.05 * m], { ...f, k: 0.022 * m });
    B.ball([x1, 0.038 * m, -0.034 * m], [0.04 * m, 0.038 * m, 0.036 * m], { ...f, k: 0.018 * m });
    B.cone([x1, 0.015 * m, -0.032 * m], [x1 * 1.035, 0.015 * m, 0.118 * m], 0.044 * m, 0.047 * m, { ...f, k: 0.003 * m, s: [1, 0.34, 1] }); // semelle
  });
  return B;
}

export function woman() {
  const B = makeBody({ k: 0.03, bone: 'Chest', part: 'Torso', tag: 1 }), J = ADULT, sh = { bone: 'Chest', part: 'Torso', tag: 1 };
  head(B, [0, 1.697, 0.002], { k: 1.05, w: 0.074, jaw: 0.038, chin: 0.006, cheek: 0.041, brow: 0.75, nose: 0.0165, lip: 1.15 });
  B.cone([0, 1.43, -0.014], [0, 1.6, -0.006], 0.05, 0.046, { bone: 'Neck', part: 'Torso', tag: 0, k: 0.022 });
  B.tube([0, 1.42, -0.014], [0, 1.466, -0.008], 0.085, 0.068, { ...sh, bone: 'Neck', s: [1.14, 1, 1], k: 0.012 });
  B.ball([0, 1.3, -0.006], [0.138, 0.165, 0.093], { ...sh, k: 0.045 }); B.cone([0, 1.05, 0], [0, 1.13, 0], 0.104, 0.1, { ...sh, bone: 'Spine', s: [1.14, 1, 0.86], k: 0.04 }); B.cone([0, 1.13, 0], [0, 1.26, -0.004], 0.1, 0.112, { ...sh, bone: 'Spine', s: [1.12, 1, 0.84], k: 0.04 });
  B.both((s) => {
    const S = s > 0 ? 'L' : 'R', a = { bone: 'UpperArm_' + S, part: 'Arm' + S }, f = { bone: 'LowerArm_' + S, part: 'Arm' + S };
    B.ball([0.06 * s, 1.308, 0.066], [0.061, 0.06, 0.056], { ...sh, k: 0.03 }); B.ball([0.07 * s, 1.31, -0.045], [0.066, 0.1, 0.044], { ...sh, k: 0.045 });
    B.cone([0.03 * s, 1.47, -0.018], [0.142 * s, 1.44, -0.006], 0.038, 0.036, { ...sh, k: 0.04 });
    B.ball([0.168 * s, 1.414, -0.001], [0.042, 0.058, 0.047], { ...a, tag: 1, k: 0.034 });
    B.cone([0.174 * s, 1.41, -0.002], [0.219 * s, 1.23, -0.002], 0.04, 0.037, { ...a, tag: 1, k: 0.03 });
    B.cone([0.224 * s, 1.21, 0], [0.242 * s, 1.1, 0.002], 0.031, 0.0345, { ...f, tag: 0, k: 0.01 }); B.cone([0.242 * s, 1.1, 0.002], [0.2785 * s, 0.9, 0], 0.0345, 0.0228, { ...f, tag: 0, k: 0.012, s: [0.94, 1, 1.05] });
    B.tube([0.212 * s, 1.27, -0.002], [0.2315 * s, 1.146, 0], 0.039, 0.0525, { ...a, tag: 1, k: 0.004 });
    hand(B, s, S, J['Hand_' + S], [0.294 * s, 0.81, 0.005], 0.93, { thick: 0.9 });
  });
  legs(B, { hip: [0.166, 0.108, 0.108], glute: 0.083, thigh: 0.088, knee: 0.057, calf: 0.049, blouse: 0.058, boot: 0.048 });
  B.tube([0, 1.003, 0], [0, 1.041, 0], 0.129, 0.1265, { bone: 'Spine', part: 'Torso', tag: 3, s: [1.13, 1, 0.88], k: 0.003 });
  return B;
}

// Enfant de 1,06 m : tête ronde et grosse, petit nez, joues pleines, ventre doux, membres courts. girl : traits et taille plus fins.
export function child(girl = false) {
  const B = makeBody({ k: 0.02, bone: 'Chest', part: 'Torso', tag: 1 }), J = CHILD, sh = { bone: 'Chest', part: 'Torso', tag: 1 }, g = girl ? 0.95 : 1, hd = { bone: 'Head', part: 'Head', tag: 0 }, b = (c, r, o) => B.ball(c, r, { ...hd, ...o });
  b([0, 0.962, -0.008], [0.079 * g, 0.088, 0.09], { k: 0.03 }); b([0, 0.924, 0.024], [0.066 * g, 0.058, 0.057], { k: 0.026 }); b([0, 0.985, 0.022], [0.068 * g, 0.05, 0.056], { k: 0.03 });
  B.both((s) => {
    b([0.036 * s, 0.914, 0.046], [0.03, 0.027, 0.027], { k: 0.02 }); b([0.0295 * s, 0.94, 0.0835], [0.0165, 0.0115, 0.011], { k: 0.01, cut: true }); b([0.0295 * s, 0.9395, 0.0625], [0.014, 0.0115, 0.012], { k: 0.003 });
    B.cone([0.012 * s, 0.957, 0.0755], [0.042 * s, 0.958, 0.061], 0.0065, 0.0055, { ...hd, k: 0.012 }); b([0.08 * g * s, 0.932, -0.004], [0.0072, 0.026, 0.0165], { k: 0.006, rot: [0.15, 0.35 * s, -0.1 * s] });
  });
  B.cone([0, 0.94, 0.076], [0, 0.918, 0.0885], 0.0058, 0.0092, { ...hd, k: 0.009 }); b([0, 0.876, 0.056], [0.024, 0.0165, 0.02], { k: 0.02 });
  B.cone([-0.011, 0.8985, 0.074], [0.011, 0.8985, 0.074], 0.0058, 0.0058, { ...hd, k: 0.006 }); B.cone([-0.01, 0.8895, 0.073], [0.01, 0.8895, 0.073], 0.0062, 0.0062, { ...hd, k: 0.006 }); B.cone([-0.014, 0.894, 0.0835], [0.014, 0.894, 0.0835], 0.002, 0.002, { ...hd, k: 0.004, cut: true });
  B.cone([0, 0.8, -0.008], [0, 0.885, -0.004], 0.034 * g, 0.034 * g, { bone: 'Neck', part: 'Torso', tag: 0, k: 0.014 }); B.tube([0, 0.795, -0.008], [0, 0.826, -0.006], 0.048, 0.0415, { ...sh, bone: 'Neck', k: 0.007 });
  B.ball([0, 0.725, -0.002], [0.086 * g, 0.092, 0.064], { ...sh, k: 0.028 }); B.ball([0, 0.61, 0.007], [0.079 * g, 0.076, 0.068], { ...sh, bone: 'Spine', k: 0.03 });
  B.both((s) => {
    const S = s > 0 ? 'L' : 'R', a = { bone: 'UpperArm_' + S, part: 'Arm' + S }, f = { bone: 'LowerArm_' + S, part: 'Arm' + S };
    B.cone([0.02 * s, 0.82, -0.01], [0.084 * s, 0.802, -0.003], 0.024, 0.028, { ...sh, k: 0.024 }); B.ball([0.1 * s, 0.793, 0], [0.031, 0.038, 0.034], { ...a, tag: 1, k: 0.022 });
    B.cone([0.101 * s, 0.79, 0], [0.124 * s, 0.685, 0], 0.03, 0.0265, { ...a, tag: 1, k: 0.016 });
    B.cone([0.128 * s, 0.665, 0], [0.137 * s, 0.612, 0.001], 0.0225, 0.0248, { ...f, tag: 0, k: 0.007 }); B.cone([0.137 * s, 0.612, 0.001], [0.156 * s, 0.504, 0], 0.0248, 0.0178, { ...f, tag: 0, k: 0.008 });
    B.tube([0.121 * s, 0.7, 0], [0.1315 * s, 0.636, 0], 0.0275, 0.0345, { ...a, tag: 1, k: 0.003 });
    hand(B, s, S, J['Hand_' + S], [0.166 * s, 0.452, 0.003], 0.62, { thick: 1.12 });
  });
  const Y = (y) => (y > 0.5 ? 0.27 + (y - 0.5) * 0.54 : y * 0.54);
  legs(B, { hip: [0.086 * g, 0.06, 0.066], glute: 0.044, thigh: 0.0505, knee: 0.0375, calf: 0.0335, blouse: 0.0385, boot: 0.0335 }, Y, 0.057, 0.62);
  B.tube([0, 0.538, 0.001], [0, 0.563, 0.001], 0.0815 * g, 0.0815 * g, { bone: 'Spine', part: 'Torso', tag: 3, s: [1.08, 1, 0.92], k: 0.002 });
  return B;
}
