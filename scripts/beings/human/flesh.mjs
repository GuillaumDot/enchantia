// scripts/beings/human/flesh.mjs — Chair et habit de corps des humains (volumes fondus, sdf.mjs), dans la pose de repos du squelette
// `human_base_m` : 1 u = 1 m, pieds à Y = 0, face vers +Z, gauche +X, bras ballants. Chaque volume dit son os (poids de peau) et son
// étiquette : la partie du corps (ArmL ArmR LegL LegR Torso Head) et la région de matière (0 peau, 1 chemise, 2 braies, 3 cuir).
// Trois fiches, pas une seule étirée : l'homme, la femme (épaules tombantes, taille fine et haute, hanches larges), l'enfant (ventre rond,
// membres courts et pleins). La femme se dessine dans le repère de l'homme (réduit de 17/18) ; l'enfant, à sa vraie taille.
import { makeBody } from '../sdf.mjs';
export const S2 = [['L', 1], ['R', -1]];
// articulations de repos (m) : homme et femme (repère homme) ; enfant (1,06 m)
const joints = (o) => { const J = { ...o.mid }; for (const [S, s] of S2) for (const k in o.side) J[k + '_' + S] = [o.side[k][0] * s, o.side[k][1], o.side[k][2]]; return J; };
export const ADULT = joints({ mid: { Hips: [0, 0.95, 0], Spine: [0, 1.05, 0], Chest: [0, 1.24, 0], Neck: [0, 1.45, 0], Head: [0, 1.57, 0] }, side: { UpperArm: [0.18, 1.455, 0], LowerArm: [0.232, 1.16, 0], Hand: [0.279, 0.894, 0], UpperLeg: [0.095, 0.93, 0], LowerLeg: [0.1, 0.5, 0.005], Foot: [0.1, 0.09, 0] } });
export const CHILD = joints({ mid: { Hips: [0, 0.514, 0], Spine: [0, 0.574, 0], Chest: [0, 0.688, 0], Neck: [0, 0.808, 0], Head: [0, 0.866, 0] }, side: { UpperArm: [0.103, 0.811, 0], LowerArm: [0.131, 0.647, 0], Hand: [0.157, 0.5, 0], UpperLeg: [0.057, 0.502, 0], LowerLeg: [0.06, 0.27, 0.003], Foot: [0.06, 0.049, 0] } });

// Main en moufle articulée (~19 cm H, ~17,5 cm F, ~11,5 cm enfant) : paume creuse centrée sur Socket_Hand (manche 3-4 cm),
// bloc de 4 doigts légèrement courbé vers le bas et l'intérieur, pouce détaché devant.
function hand(B, s, S, W, G, k = 1, o = {}) { // W poignet, G centre de prise (Socket_Hand), k échelle
  const t = { bone: 'Hand_' + S, part: 'Arm' + S, tag: 0, k: 0.008 * k }, X = (dx, dy, dz) => [G[0] + dx * k * s, G[1] + dy * k, G[2] + dz * k], th = o.thick || 1;
  B.cone([W[0], W[1] + 0.012 * k, W[2]], [G[0] + 0.006 * k * s, G[1] + 0.048 * k, G[2] - 0.002 * k], 0.024 * k * th, 0.026 * k * th, { ...t, s: [0.78, 1, 1.15], k: 0.014 * k });
  B.ball(X(0.012, 0.032, -0.001), [0.015 * k * th, 0.044 * k, 0.043 * k], { ...t, k: 0.012 * k }); // dos de la main / paume
  B.ball(X(-0.012, 0.008, 0.004), [0.018 * k, 0.026 * k, 0.024 * k], { ...t, k: 0.01 * k, cut: true }); // creux de paume autour du manche
  B.chain([X(0.015, -0.002, 0.002), X(0.012, -0.049, 0.005), X(-0.004, -0.095, 0.006)], [0.0135 * k * th, 0.012 * k * th, 0.009 * k * th], { ...t, s: [0.78, 1, 2.75], k: 0.009 * k });
  B.chain([X(0.003, 0.042, 0.034), X(-0.01, 0.01, 0.052), X(-0.022, -0.018, 0.044)], [0.0135 * k * th, 0.0115 * k * th, 0.009 * k * th], { ...t, k: 0.007 * k });
}

// Tête adulte sculptée (lot 1.1 validé, boîte de repos préservée) : INCHANGÉE.
function head(B, C, q) {
  const K = q.k || 1, X = (x, y, z) => [C[0] + x * K, C[1] + y * K, C[2] + z * K], O = (o) => ({ bone: 'Head', part: 'Head', tag: 0, ...o, k: o.k * K });
  const b = (c, r, o) => B.ball(X(...c), r.map((v) => v * K), O(o)), n = (a, c, ra, rb, o) => B.cone(X(...a), X(...c), ra * K, rb * K, O(o));
  b([0, 0.004, -0.012], [q.w, 0.094, 0.1], { k: 0.03 });
  b([0, 0.031, 0.031], [q.w * 0.88, 0.055, 0.056], { k: 0.028 });
  b([0, -0.044, 0.03], [q.w * 0.82, 0.068, 0.057], { k: 0.028 });
  b([0, -0.082, 0.053], [0.036, 0.033, 0.036], { k: 0.026 });
  for (const s of [1, -1]) {
    b([(q.w + 0.004) * s, 0.023, 0.038], [0.009, 0.022, 0.022], { k: 0.018, cut: true });
    n([(q.jaw + 0.005) * s, -0.046, -0.002], [q.jaw * s, q.jawY, 0.014], q.jawR, q.jawR * 0.94, { k: 0.03 });
    n([q.jaw * s, q.jawY, 0.014], [q.chin * s, -0.116, 0.059], q.jawR * 0.94, q.chinR, { k: 0.03 });
    b([q.cheek * s, -0.029, 0.054], [0.022, 0.0155, 0.022], { k: 0.028 });
    n([q.cheek * s, -0.029, 0.05], [(q.w - 0.008) * s, -0.025, 0.008], 0.0125, 0.0105, { k: 0.024 });
    n([0.009 * s, 0.0075, 0.084], [0.044 * s, 0.0095, 0.068], 0.01 * q.brow, 0.0078 * q.brow, { k: 0.014 });
    b([0.0305 * s, -0.0105, 0.0925], [0.0195, 0.0125, 0.017], { k: 0.012, cut: true });
    b([0.0305 * s, -0.0115, 0.0745], [0.0142, 0.0108, 0.0122], { k: 0.009 });
    b([0.0122 * s, -0.0505, 0.085 + q.nose * 0.35], [0.0076, 0.0066, 0.009], { k: 0.006 });
    b([0.0066 * s, -0.0565, 0.092 + q.nose * 0.2], [0.0042, 0.0032, 0.0048], { k: 0.005, cut: true });
    b([(q.w + 0.003) * s, -0.02, -0.006], [0.0072, 0.0285, 0.0175], { k: 0.006, rot: [0.16, 0.25 * s, -0.08 * s] });
    b([(q.w + 0.0085) * s, -0.021, -0.003], [0.006, 0.0155, 0.0095], { k: 0.005, cut: true, rot: [0.16, 0.25 * s, -0.08 * s] });
    b([(q.w + 0.003) * s, -0.043, -0.004], [0.0058, 0.0085, 0.0075], { k: 0.006 });
    n([0, -0.0775, 0.086], [0.0205 * s, -0.082, 0.079], 0.0054 * q.lip, 0.0038 * q.lip, { k: 0.006 });
  }
  b([0, 0.0075, 0.082], [0.0125, 0.0082 * q.brow, 0.0095], { k: 0.013 });
  n([0, -0.002, 0.0805], [0, -0.044, 0.0835 + q.nose], 0.0072, 0.0094, { k: 0.008 });
  b([0, -0.047, 0.0865 + q.nose], [0.0094, 0.0084, 0.0102], { k: 0.007 });
  b([0, -0.0775, 0.0872], [0.0092, 0.0052 * q.lip, 0.007 * q.lip], { k: 0.006 });
  n([-0.0155, -0.0898, 0.0832], [0.0155, -0.0898, 0.0832], 0.007 * q.lip, 0.007 * q.lip, { k: 0.006 });
  n([-0.0205, -0.0838, 0.093], [0.0205, -0.0838, 0.093], 0.0026, 0.0026, { k: 0.004, cut: true });
  n([-0.014, -0.103, 0.0885], [0.014, -0.103, 0.0885], 0.0046, 0.0046, { k: 0.009, cut: true });
  b([0, -0.119, 0.065], [0.0185 + q.chin * 0.45, 0.017, 0.019], { k: 0.019 });
}

export function man() {
  const B = makeBody({ k: 0.03, bone: 'Chest', part: 'Torso', tag: 1 }), J = ADULT, sh = { bone: 'Chest', part: 'Torso', tag: 1 };
  head(B, [0, 1.695, 0], { k: 1.07, w: 0.0765, jaw: 0.043, jawY: -0.077, jawR: 0.02, chin: 0.014, chinR: 0.0165, cheek: 0.041, brow: 1.15, nose: 0.0195, lip: 1 });
  B.cone([0, 1.44, -0.014], [0, 1.602, -0.006], 0.06, 0.055, { bone: 'Neck', part: 'Torso', tag: 0, k: 0.026 }); // cou rond (~11,5 cm)
  // Pente franche du trapèze du cou vers l'épaule (fini l'épaule en cintre)
  B.both((s) => B.cone([0.032 * s, 1.535, -0.02], [0.152 * s, 1.43, -0.012], 0.032, 0.035, { ...sh, k: 0.035 }));
  B.tube([0, 1.44, -0.014], [0, 1.488, -0.009], 0.076, 0.065, { ...sh, bone: 'Neck', s: [1.06, 1, 1], k: 0.01 }); // col de chemise
  // Torse homme en V : cage thoracique large et pectoraux avancés (sans entaille noire), taille marquée ~28 cm, cambrure lombaire naturelle
  B.ball([0, 1.32, 0.002], [0.166, 0.155, 0.114], { ...sh, k: 0.042 }); // cage thoracique
  B.cone([0, 1.08, 0.002], [0, 1.27, 0.0], 0.116, 0.144, { ...sh, bone: 'Spine', s: [1.14, 1, 0.82], k: 0.038 }); // V marqué taille (~28 cm) -> poitrine
  B.ball([0, 1.06, 0.042], [0.098, 0.088, 0.064], { ...sh, bone: 'Spine', k: 0.04 }); // ventre naturel
  B.ball([0, 1.075, -0.112], [0.078, 0.070, 0.028], { ...sh, bone: 'Spine', k: 0.04, cut: true }); // creux lombaire adouci : transition continue vers la fesse
  B.both((s) => {
    const S = s > 0 ? 'L' : 'R', a = { bone: 'UpperArm_' + S, part: 'Arm' + S }, f = { bone: 'LowerArm_' + S, part: 'Arm' + S };
    B.ball([0.072 * s, 1.335, 0.072], [0.078, 0.058, 0.054], { ...sh, k: 0.042 }); // pectoral avancé et fondu naturellement
    B.cone([0.025 * s, 1.438, 0.06], [0.146 * s, 1.442, 0.015], 0.015, 0.013, { ...sh, k: 0.022 }); // clavicule
    B.ball([0.085 * s, 1.33, -0.072], [0.066, 0.095, 0.042], { ...sh, k: 0.038 }); // omoplate / grand dorsal
    // Bras galbés : deltoïde rond (garde épaules ~47,4 cm), biceps/triceps, coude net, avant-bras musclé -> poignet fin
    B.ball([0.18 * s, 1.41, -0.002], [0.052, 0.072, 0.06], { ...a, tag: 1, k: 0.03 }); // deltoïde rond
    B.cone([0.188 * s, 1.39, -0.002], [0.226 * s, 1.175, -0.002], 0.047, 0.034, { ...a, tag: 1, k: 0.024 }); // bras -> coude net
    B.ball([0.207 * s, 1.298, 0.02], [0.042, 0.066, 0.043], { ...a, tag: 1, k: 0.024 }); // biceps devant
    B.ball([0.21 * s, 1.315, -0.02], [0.038, 0.068, 0.039], { ...a, tag: 1, k: 0.024 }); // triceps derrière
    B.ball([0.226 * s, 1.168, 0.03], [0.026, 0.02, 0.018], { ...f, tag: 0, k: 0.016, cut: true }); // pli du coude devant
    B.cone([0.228 * s, 1.172, 0], [0.244 * s, 1.09, 0.006], 0.034, 0.044, { ...f, tag: 0, k: 0.014 }); // galbe haut avant-bras
    B.ball([0.244 * s, 1.09, 0.013], [0.038, 0.058, 0.041], { ...f, tag: 0, k: 0.018 }); // brachio-radial
    B.cone([0.244 * s, 1.09, 0.005], [0.2785 * s, 0.896, 0], 0.043, 0.026, { ...f, tag: 0, k: 0.014, s: [0.9, 1, 1.08] }); // poignet fin
    B.tube([0.214 * s, 1.262, -0.002], [0.2315 * s, 1.158, 0], 0.045, 0.051, { ...a, tag: 1, k: 0.004 }); // manche
    hand(B, s, S, J['Hand_' + S], [0.294 * s, 0.81, 0.005], 1);
  });
  legs(B, { hip: [0.155, 0.105, 0.108], glute: 0.085, gluteZ: -0.065, seat: 'blend', thigh: 0.098, knee: 0.059, calf: 0.053, calfTop: 0.057, ankle: 0.036, boot: 0.04, footL: 0.94 });
  B.tube([0, 0.99, 0], [0, 1.032, 0], 0.139, 0.137, { bone: 'Spine', part: 'Torso', tag: 3, s: [1.13, 1, 0.85], k: 0.003 }); // ceinture ajustée
  return B;
}

// Bassin, fesses galbées (naturelles, 24-25 cm), cuisses fuselées, genou lisible (rotule + creux poplité doux), mollet galbé (chef interne plus haut), cheville fine, pied chaussé 27-29 cm.
function legs(B, q, Y = (y) => y, X = 0.095, m = 1) {
  const p = { bone: 'Hips', part: 'Torso', tag: 2 }, fl = q.footL || 1;
  B.ball([0, Y(0.945), -0.004 * m], [q.hip[0], q.hip[1], q.hip[2]], { ...p, k: 0.038 * m });
  B.both((s) => {
    const S = s > 0 ? 'L' : 'R', t = { bone: 'UpperLeg_' + S, part: 'Leg' + S, tag: 2 }, l = { bone: 'LowerLeg_' + S, part: 'Leg' + S }, f = { bone: 'Foot_' + S, part: 'Leg' + S, tag: 3 }, x = X * s, x1 = (X + 0.005 * m) * s;
    if (q.seat === 'blend') { // homme : fesse allongée, fondue dans l'arrière de la cuisse, pli fessier doux
      B.cone([x * 0.62, Y(1.01), -0.022 * m], [x * 0.80, Y(0.79), -0.048 * m], q.glute * 0.70, q.glute * 0.82, { ...p, k: 0.055 * m });
      B.ball([x * 0.68, Y(0.915), -0.042 * m], [q.glute * 0.82, q.glute * 0.90, q.glute * 0.62], { ...p, k: 0.05 * m });
      B.ball([x * 0.78, Y(0.805), -0.062 * m], [q.glute * 0.62, 0.016 * m, 0.018 * m], { ...t, k: 0.014 * m, cut: true }); // pli fessier doux
    } else if (q.seat === 'flat') { // enfant : dos et fesses presque droits de profil
      B.ball([x * 0.62, Y(0.90), -0.006 * m], [q.glute * 0.62, q.glute * 1.25, q.glute * 0.38], { ...p, k: 0.036 * m });
    } else {
      B.ball([x * 0.72, Y(0.9), (q.gluteZ || -0.065) * m], [q.glute * 0.98, q.glute * 1.12, q.glute * 0.96], { ...p, k: 0.042 * m }); // fesse galbée naturelle
    }
    B.cone([x, Y(0.89), 0.002 * m], [x1, Y(0.515), 0.008 * m], q.thigh, q.knee, { ...t, k: 0.032 * m, s: [0.96, 1, 1.04] }); // cuisse fuselée
    B.ball([x * 0.98, Y(0.715), 0.032 * m], [q.thigh * 0.7, 0.13 * m, q.thigh * 0.65], { ...t, k: 0.034 * m }); // quadriceps devant
    B.ball([x1, Y(0.515), 0.044 * m], [q.knee * 0.48, 0.032 * m, 0.024 * m], { ...t, k: 0.018 * m }); // rotule devant
    B.ball([x1, Y(0.502), -0.046 * m], [q.knee * 0.58, 0.034 * m, 0.024 * m], { ...t, k: 0.02 * m, cut: true }); // creux poplité doux derrière
    // Jambe : galbe du mollet marqué (chef interne plus haut, chef externe un peu plus bas) -> cheville fine
    B.cone([x1, Y(0.505), 0.004 * m], [x1, Y(0.35), -0.006 * m], q.knee * 0.94, q.calfTop * 0.88, { ...l, tag: 2, k: 0.02 * m });
    B.ball([x1 - 0.012 * m * s, Y(0.415), -0.038 * m], [q.calf * 0.78, 0.078 * m, q.calf * 0.9], { ...l, tag: 2, k: 0.025 * m }); // chef interne (plus haut)
    B.ball([x1 + 0.012 * m * s, Y(0.388), -0.032 * m], [q.calf * 0.72, 0.068 * m, q.calf * 0.82], { ...l, tag: 2, k: 0.025 * m }); // chef externe
    B.cone([x1, Y(0.355), -0.006 * m], [x1, Y(0.235), -0.006 * m], q.calfTop * 0.84, q.ankle * 1.12, { ...l, tag: 2, k: 0.018 * m }); // affinage vers cheville
    B.tube([x1, Y(0.252), -0.005 * m], [x1, Y(0.205), -0.005 * m], q.boot * 1.08, q.boot * 1.02, { ...l, tag: 3, k: 0.004 * m }); // revers fin
    B.cone([x1, Y(0.215), -0.005 * m], [x1, Y(0.095), -0.008 * m], q.boot * 0.9, q.ankle, { ...l, tag: 3, k: 0.006 * m }); // tige ajustée -> cheville fine
    // Pied chaussé 27-29 cm : talon, cambrure, bout
    B.ball([x1, 0.04 * m, -0.042 * m * fl], [0.035 * m, 0.038 * m, 0.036 * m], { ...f, k: 0.016 * m });
    B.cone([x1, 0.056 * m, -0.028 * m * fl], [x1 * 1.03, 0.036 * m, 0.145 * m * fl], 0.04 * m, 0.033 * m, { ...f, k: 0.02 * m });
    B.ball([x1 * 1.04, 0.03 * m, 0.168 * m * fl], [0.042 * m, 0.027 * m, 0.054 * m * fl], { ...f, k: 0.018 * m });
    B.cone([x1, 0.014 * m, -0.04 * m * fl], [x1 * 1.035, 0.014 * m, 0.162 * m * fl], 0.039 * m, 0.043 * m, { ...f, k: 0.003 * m, s: [1, 0.32, 1] });
    B.ball([x1, 0.004 * m, 0.035 * m * fl], [0.044 * m, 0.013 * m, 0.042 * m * fl], { ...f, k: 0.008 * m, cut: true }); // cambrure
  });
  return B;
}

export function woman() {
  const B = makeBody({ k: 0.03, bone: 'Chest', part: 'Torso', tag: 1 }), J = ADULT, sh = { bone: 'Chest', part: 'Torso', tag: 1 };
  head(B, [0, 1.697, 0.002], { k: 1.05, w: 0.074, jaw: 0.034, jawY: -0.074, jawR: 0.0175, chin: 0.006, chinR: 0.0145, cheek: 0.039, brow: 0.72, nose: 0.015, lip: 1.15 });
  B.cone([0, 1.43, -0.014], [0, 1.602, -0.006], 0.048, 0.045, { bone: 'Neck', part: 'Torso', tag: 0, k: 0.024 }); // cou fin (~9,5 cm)
  // Épaules tombantes et féminines (pente douce vers le cou)
  B.both((s) => B.cone([0.026 * s, 1.518, -0.018], [0.144 * s, 1.416, -0.01], 0.025, 0.029, { ...sh, k: 0.032 }));
  B.tube([0, 1.42, -0.014], [0, 1.466, -0.008], 0.078, 0.064, { ...sh, bone: 'Neck', s: [1.12, 1, 1], k: 0.012 });
  // Torse femme naturel en sablier : cage fine, poitrine avancée, taille haute ~24 cm, cambrure lombaire, hanches larges ~37 cm (rapport ~1,54)
  B.ball([0, 1.315, -0.004], [0.128, 0.15, 0.09], { ...sh, k: 0.04 }); // cage thoracique fine
  B.cone([0, 1.03, 0.002], [0, 1.165, 0.001], 0.128, 0.098, { ...sh, bone: 'Spine', s: [1.18, 1, 0.82], k: 0.036 }); // bassin large -> taille haute ~24 cm
  B.cone([0, 1.165, 0.001], [0, 1.29, -0.002], 0.098, 0.114, { ...sh, bone: 'Spine', s: [1.1, 1, 0.82], k: 0.036 }); // taille -> cage
  B.ball([0, 1.085, -0.09], [0.084, 0.08, 0.042], { ...sh, bone: 'Spine', k: 0.032, cut: true }); // cambrure lombaire féminine naturelle
  B.both((s) => {
    const S = s > 0 ? 'L' : 'R', a = { bone: 'UpperArm_' + S, part: 'Arm' + S }, f = { bone: 'LowerArm_' + S, part: 'Arm' + S };
    B.ball([0.16 * s, 1.155, 0.0], [0.04, 0.068, 0.085], { ...sh, bone: 'Spine', k: 0.032, cut: true }); // cintrage doux de la taille haute (~24 cm)
    B.ball([0.058 * s, 1.305, 0.078], [0.062, 0.062, 0.064], { ...sh, k: 0.03 }); // poitrine avancée du buste
    B.ball([0.042 * s, 1.228, 0.066], [0.050, 0.062, 0.046], { ...sh, k: 0.05 }); // dessous de poitrine : courbe continue, sans marche
    B.cone([0.030 * s, 1.255, 0.092], [0.018 * s, 1.155, 0.072], 0.034, 0.030, { ...sh, k: 0.042 }); // pente douce sous la poitrine vers le ventre
    B.cone([0.022 * s, 1.43, 0.054], [0.132 * s, 1.425, 0.012], 0.011, 0.01, { ...sh, k: 0.02 }); // clavicule fine
    B.ball([0.068 * s, 1.325, -0.058], [0.054, 0.082, 0.034], { ...sh, k: 0.034 }); // omoplate douce
    B.ball([0.17 * s, 1.4, -0.002], [0.044, 0.058, 0.05], { ...a, tag: 1, k: 0.028 }); // deltoïde rond (garde épaules ~41,5 cm)
    B.cone([0.176 * s, 1.39, -0.002], [0.226 * s, 1.175, -0.002], 0.041, 0.03, { ...a, tag: 1, k: 0.024 }); // bras fin -> coude
    B.ball([0.198 * s, 1.298, 0.015], [0.035, 0.058, 0.037], { ...a, tag: 1, k: 0.022 }); // galbe bras
    B.ball([0.226 * s, 1.168, 0.028], [0.022, 0.018, 0.016], { ...f, tag: 0, k: 0.015, cut: true }); // pli du coude
    B.cone([0.228 * s, 1.172, 0], [0.244 * s, 1.09, 0.005], 0.03, 0.037, { ...f, tag: 0, k: 0.012 }); // haut avant-bras galbé
    B.cone([0.244 * s, 1.09, 0.005], [0.2785 * s, 0.896, 0], 0.037, 0.023, { ...f, tag: 0, k: 0.013, s: [0.9, 1, 1.06] }); // poignet fin
    B.tube([0.212 * s, 1.27, -0.002], [0.2315 * s, 1.155, 0], 0.039, 0.048, { ...a, tag: 1, k: 0.004 });
    hand(B, s, S, J['Hand_' + S], [0.294 * s, 0.81, 0.005], 0.96, { thick: 0.88 });
  });
  B.both((s) => B.ball([0.125 * s, 0.932, -0.008], [0.068, 0.095, 0.085], { bone: 'Hips', part: 'Torso', tag: 2, k: 0.04 })); // galbe des hanches larges (~37 cm)
  legs(B, { hip: [0.18, 0.114, 0.11], glute: 0.09, gluteZ: -0.072, thigh: 0.098, knee: 0.056, calf: 0.049, calfTop: 0.052, ankle: 0.033, boot: 0.037, footL: 0.95 });
  B.tube([0, 1.02, 0], [0, 1.055, 0], 0.126, 0.121, { bone: 'Spine', part: 'Torso', tag: 3, s: [1.14, 1, 0.85], k: 0.003 }); // ceinture cintrée
  return B;
}

// Enfant de 1,06 m : bas du visage raccourci (menton plus court et rond, joues pleines, mâchoire courte, arcade douce), ventre rond, membres pleins.
export function child(girl = false) {
  const B = makeBody({ k: 0.02, bone: 'Chest', part: 'Torso', tag: 1 }), J = CHILD, sh = { bone: 'Chest', part: 'Torso', tag: 1 }, g = girl ? 0.95 : 1, hd = { bone: 'Head', part: 'Head', tag: 0 }, b = (c, r, o) => B.ball(c, r, { ...hd, ...o });
  b([0, 0.962, girl ? -0.006 : -0.007], [0.079 * g, girl ? 0.084 : 0.086, girl ? 0.086 : 0.088], { k: 0.03 }); // calotte resserrée au-dessus des sourcils et à l'arrière
  b([0, 0.982, 0.022], [0.067 * g, 0.05, 0.056], { k: 0.028 }); // front haut et bombé (sans percer les cheveux)
  b([0, 0.928, 0.025], [0.063 * g, 0.053, 0.055], { k: 0.026 }); // face raccourcie vers le haut
  b([0, 0.899, 0.045], [0.028 * g, 0.022, 0.027], { k: 0.022 }); // tour de bouche doux
  B.both((s) => {
    b([0.035 * g * s, 0.916, 0.049], [0.027, 0.025, 0.026], { k: 0.024 }); // joues bien pleines et rondes
    B.cone([0.034 * g * s, 0.908, 0.008], [0.008 * g * s, 0.885, 0.048], 0.017, 0.013, { ...hd, k: 0.024 }); // mâchoire plus courte
    b([0.0295 * s, 0.9395, 0.08], [0.0175, 0.0125, 0.0135], { k: 0.011, cut: true }); // grande orbite basse douce
    b([0.0295 * s, 0.9395, 0.0645], [0.0135, 0.0112, 0.0118], { k: 0.009 }); // globe oculaire
    B.cone([0.01 * s, 0.959, 0.0715], [0.041 * s, 0.959, 0.0575], 0.0042, 0.0036, { ...hd, k: 0.014 }); // arcade sourcilière très douce (moins saillante)
    b([0.0085 * s, 0.916, 0.081], [0.005, 0.0044, 0.006], { k: 0.005 }); // aile du petit nez
    b([0.08 * g * s, 0.932, -0.004], [0.007, 0.024, 0.0155], { k: 0.006, rot: [0.15, 0.28 * s, -0.08 * s] }); // oreille
    b([0.085 * g * s, 0.931, -0.002], [0.0055, 0.013, 0.0085], { k: 0.005, cut: true, rot: [0.15, 0.28 * s, -0.08 * s] }); // conque
  });
  B.cone([0, 0.94, 0.073], [0, 0.92, 0.084], 0.005, 0.0072, { ...hd, k: 0.008 }); // petit nez court
  b([0, 0.918, 0.0855], [0.0074, 0.0064, 0.0074], { k: 0.006 }); // pointe du nez ronde
  b([0, 0.884, 0.053], [0.018, 0.013, 0.016], { k: 0.02 }); // menton plus court et plus rond
  B.cone([-0.011, 0.8985, 0.073], [0.011, 0.8985, 0.073], 0.005, 0.005, { ...hd, k: 0.006 });
  B.cone([-0.0095, 0.8895, 0.072], [0.0095, 0.8895, 0.072], 0.0055, 0.0055, { ...hd, k: 0.006 });
  B.cone([-0.013, 0.894, 0.0815], [0.013, 0.894, 0.0815], 0.002, 0.002, { ...hd, k: 0.004, cut: true });
  B.cone([0, 0.8, -0.008], [0, 0.886, -0.004], 0.035 * g, 0.034 * g, { bone: 'Neck', part: 'Torso', tag: 0, k: 0.016 });
  B.both((s) => B.cone([0.016 * s, 0.85, -0.01], [0.044 * s, 0.805, -0.008], 0.015, 0.022, { bone: 'Neck', part: 'Torso', tag: 0, k: 0.018 }));
  B.tube([0, 0.795, -0.008], [0, 0.826, -0.006], 0.048, 0.0415, { ...sh, bone: 'Neck', k: 0.007 });
  // Corps enfant : ventre rond bien lisible de profil, épaules douces tombantes, pas de taille
  B.ball([0, 0.725, -0.002], [0.086 * g, 0.09, 0.068], { ...sh, k: 0.028 });
  B.ball([0, 0.605, 0.026], [0.086 * g, 0.085, 0.082], { ...sh, bone: 'Spine', k: 0.032 }); // ventre rond enfantin
  B.both((s) => {
    const S = s > 0 ? 'L' : 'R', a = { bone: 'UpperArm_' + S, part: 'Arm' + S }, f = { bone: 'LowerArm_' + S, part: 'Arm' + S };
    B.cone([0.02 * s, 0.825, -0.01], [0.086 * s, 0.796, -0.003], 0.022, 0.025, { ...sh, k: 0.022 }); B.ball([0.1 * s, 0.79, 0], [0.032, 0.038, 0.035], { ...a, tag: 1, k: 0.02 });
    B.cone([0.101 * s, 0.788, 0], [0.125 * s, 0.675, 0], 0.031, 0.026, { ...a, tag: 1, k: 0.016 });
    B.cone([0.128 * s, 0.665, 0], [0.137 * s, 0.612, 0.001], 0.024, 0.026, { ...f, tag: 0, k: 0.008 }); B.cone([0.137 * s, 0.612, 0.001], [0.156 * s, 0.502, 0], 0.026, 0.0185, { ...f, tag: 0, k: 0.008 });
    B.tube([0.121 * s, 0.7, 0], [0.1315 * s, 0.636, 0], 0.028, 0.0345, { ...a, tag: 1, k: 0.003 });
    hand(B, s, S, J['Hand_' + S], [0.166 * s, 0.452, 0.003], 0.64, { thick: 1.08 });
  });
  const Y = (y) => (y > 0.5 ? 0.27 + (y - 0.5) * 0.54 : y * 0.54);
  legs(B, { hip: [0.088 * g, 0.064, 0.066], glute: 0.05, gluteZ: -0.055, seat: 'flat', thigh: 0.056, knee: 0.038, calf: 0.032, calfTop: 0.036, ankle: 0.023, boot: 0.028, footL: 0.94 }, Y, 0.057, 0.62);
  B.ball([0, Y(0.90), -0.078], [0.07 * g, 0.05, 0.016], { bone: 'Hips', part: 'Torso', tag: 2, k: 0.028, cut: true }); // dos et fesses presque droits, sans creuser
  B.tube([0, 0.538, 0.008], [0, 0.563, 0.008], 0.085 * g, 0.085 * g, { bone: 'Spine', part: 'Torso', tag: 3, s: [1.08, 1, 0.98], k: 0.002 });
  return B;
}
