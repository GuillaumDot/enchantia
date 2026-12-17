// www/src/gait_mods.js — La marche montre le corps (rendu, retouche après le mixer, près de la caméra ; profil dans body_k.js). Chargé :
// le buste s'incline sous le sac (en arrière sous une charge portée devant, l'épaule qui roule sous un fardeau sur l'épaule), le genou
// d'appui plie, le bassin s'affaisse à chaque pose du pied, la nuque compense pour garder le regard droit ; les pas raccourcissent
// (gait_feed : u.strideMul, aussi au LOD1). Boiteux d'une jambe (côté lu dans le profil) : le bassin tombe quand la jambe blessée porte,
// le buste esquive vers la jambe saine, le genou blessé reste raide ; un pilon fauche. Fatigué : souffle plus ample et plus lent qui
// s'accélère, tête basse, bras qui balancent moins. Arc-bouté contre un objet (gfx_contact : u.strain) : bassin bas, bras qui tremblent
// au bout de l'effort. Poids de chaque retouche par ressort (on ne devient pas chargé, boiteux, fatigué d'un coup).
import './fight_tire.js'; // ses crochets d'abord : on s'y enchaîne
import * as THREE from '../vendor/three.module.min.js';
import { ANIM_HOOKS } from './anim_blend.js';
import { addOf, addAxes, addTurn, addBlend, addMove, addUndo } from './rig_add.js';

export const GAITM = Object.freeze({ load: 0.25, lean: [0.06, 0.12], back: 0.08, roll: 0.08, knee: 0.08, sag: 0.02, wl: 4, kIn: 2.5, kOut: 1.25, drop: 0.03, dodge: 0.07, stiff: 0.55,
  wt: 2, breath: [0.35, 0.55], head: 0.12, swing: 0.4, push: 0.08, shake: 9 });
const NAMES = ['Hips', 'Spine', 'Chest', 'Neck', 'Head', 'UpperArm_L', 'UpperArm_R', 'LowerArm_L', 'LowerArm_R', 'UpperLeg_L', 'UpperLeg_R', 'LowerLeg_L', 'LowerLeg_R'];
const SD = ['_L', '_R'], FRONT = /^(carry_(front|heavy|hug|wounded)|tote_front|lift_heavy)/, SHOULDER = /^carry_shoulder/, TAU = Math.PI * 2;
const vA = new THREE.Vector3(), vB = new THREE.Vector3(), clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const stOf = (u) => u.gmS || (u.gmS = { wl: 0, wk: 0, wt: 0, br: 0, sd: 0 });

// Quelle jambe porte (-1 gauche, 1 droite) et combien (0-1) : le pied le plus bas.
function stance(T) {
  const a = T.b.Foot_L, b = T.b.Foot_R; if (!a || !b) return 0;
  a.getWorldPosition(vA); b.getWorldPosition(vB); const d = vB.y - vA.y; return clamp(Math.abs(d) / 0.06) * (d > 0 ? -1 : 1);
}

function post(R, L, u, dt, mesh) {
  const K = u.bodyK, F = R.flow; if (!K || !F || u.beast || u.lift > 0.05) return;
  const S = stOf(u), lc = F.lc, walk = (lc.m || 0) * (lc.p ? lc.p[0] : 1), still = F.act && F.act.D.mask && F.act.D.mask.lo ? 0 : 1, k1 = Math.min(1, dt * GAITM.wl);
  S.wl += ((K.load > GAITM.load ? clamp((K.load - 0.2) / 0.8) * walk * still : 0) - S.wl) * k1;
  const tk = K.side ? K.limp * walk * still : 0; S.wk += (tk - S.wk) * Math.min(1, dt * (tk > S.wk ? GAITM.kIn : GAITM.kOut));
  S.wt += (K.tire - S.wt) * Math.min(1, dt * GAITM.wt);
  const strain = Math.min(1, Math.abs(u.strain || 0) / 0.6);
  if (S.wl < 0.01 && S.wk < 0.01 && S.wt < 0.01 && strain < 0.05) return;
  const T = addAxes(addOf(L, 'gmT', NAMES.concat('Foot_L', 'Foot_R')), mesh), rest = L.pose && L.pose.rest, ph = lc.ph || 0;
  let dy = 0;
  if (S.wl > 0.01 || S.wk > 0.01) S.sd = stance(T);
  if (S.wl > 0.01) { // marche chargée
    const st = F.stance ? F.stance.D.name : '', w = S.wl, ld = K.load;
    if (FRONT.test(st)) addTurn(T, 'Spine', T.ax, -GAITM.back * w); // charge devant : le buste se cambre en arrière
    else { const ln = (GAITM.lean[0] + GAITM.lean[1] * ld) * w; addTurn(T, 'Chest', T.ax, ln); addTurn(T, 'Neck', T.ax, -ln * 0.7); } // le sac tire le buste, la nuque garde le regard
    if (SHOULDER.test(st)) addTurn(T, 'Chest', T.az, GAITM.roll * w);
    dy -= (GAITM.sag * (0.5 + 0.5 * Math.cos(ph * TAU * 2)) + GAITM.knee * 0.2 * Math.abs(S.sd)) * ld * w; // le bassin s'affaisse à chaque pose : foot_plant plie le genou d'appui
  }
  if (S.wk > 0.01) { // boiterie du côté blessé
    const s = K.side, j = s > 0 ? 1 : 0, on = s === Math.sign(S.sd) ? Math.abs(S.sd) : 0, w = S.wk;
    dy -= GAITM.drop * w * on; // la jambe blessée porte : le bassin tombe
    addTurn(T, 'Spine', T.az, -s * GAITM.dodge * w * (0.6 + 0.4 * on)); // le buste esquive vers la jambe saine
    if (rest) addBlend(T, 'LowerLeg' + SD[j], rest['LowerLeg' + SD[j]], (K.peg === s ? 1 : GAITM.stiff) * w); // genou raide (pilon : bloqué)
    if (K.peg === s) addTurn(T, 'UpperLeg' + SD[j], T.az, s * 0.12 * w * (1 - on)); // le pilon fauche
    for (let a = 0; a < 2; a++) if ((a ? K.armR : K.armL) >= 0.5 && rest) addBlend(T, 'UpperArm' + SD[a], rest['UpperArm' + SD[a]], 0.7); // bras blessé : collé au flanc
  }
  if (S.wt > 0.01) { // fatigue : souffle, tête basse, bras qui balancent moins
    const w = S.wt; S.br = (S.br + dt * (GAITM.breath[0] + (GAITM.breath[1] - GAITM.breath[0]) * w)) % 1; const b = Math.sin(S.br * TAU);
    addTurn(T, 'Chest', T.ax, 0.1 * w * 0.5 + 0.03 * w * b); addTurn(T, 'Head', T.ax, GAITM.head * w); dy += 0.004 * w * b;
    if (rest && walk > 0.2) for (let a = 0; a < 2; a++) addBlend(T, 'UpperArm' + SD[a], rest['UpperArm' + SD[a]], GAITM.swing * w * walk);
  }
  if (strain > 0.05) { // arc-bouté : bassin bas, et au bout de l'effort les bras tremblent
    dy -= GAITM.push * strain;
    if (strain > 0.85) { const tr = 0.01 * Math.sin((u.gmT = (u.gmT || 0) + dt) * TAU * GAITM.shake); addTurn(T, 'UpperArm_L', T.ax, tr); addTurn(T, 'UpperArm_R', T.ax, -tr); }
  }
  addMove(T, 'Hips', 0, dy, 0);
}

const pre = ANIM_HOOKS.rigPre, last = ANIM_HOOKS.rigPost;
ANIM_HOOKS.rigPre = (R, L) => { addUndo(L.gmT); if (pre) pre(R, L); };
ANIM_HOOKS.rigPost = (R, L, u, dt, mesh) => { if (last) last(R, L, u, dt, mesh); post(R, L, u, dt, mesh); };
