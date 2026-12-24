// www/src/human_pose.js — Retouches après le mixer (humain riggé) : pieds posés au sol (bassin abaissé), foulée allongée
// en course, vie de l'idle (respiration, transfert de poids, bras), humeur du moment (peur, deuil, froid, jeu), port de chacun (bearing.js), désynchronisation par individu. Additif : chaque retouche
// est annulée à la frame suivante si le mixer n'a pas réécrit l'os (pas de dérive).
import * as THREE from '../vendor/three.module.min.js';
import { strideK } from './loco.js';
import { stepLoad } from './gait.js';

const SWING = ['UpperLeg_L', 'UpperLeg_R', 'LowerLeg_L', 'LowerLeg_R', 'UpperArm_L', 'UpperArm_R', 'LowerArm_L', 'LowerArm_R'];
const LIFE = ['Spine', 'Chest', 'UpperArm_L', 'UpperArm_R'];
const ARMS = ['UpperArm_L', 'UpperArm_R'], ZERO = [0, 0, 0];
// Humeur -> [dos voûté, buste incliné (+ avant), sautille]
const MOOD = { fear: [0.3, 0.1, 0], mourn: [0.12, 0.3, 0], engage: [0.08, 0.04, 0], alert: [-0.05, -0.06, 0], play: [0, -0.03, 1], hurt: [0.2, 0.12, 0], cold: [0.2, 0.06, 0] };
const GROUNDED = /^(idle|idle_breath|walk_cycle|limp_injured|talk|hold_lantern|guard)$/;
const qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), vA = new THREE.Vector3(), vB = new THREE.Vector3(), mI = new THREE.Matrix4();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

function seedOf(u) { const h = Math.imul((u.entityId | 0) + 0x9e37, 0x85ebca6b) >>> 0; return (h % 1000) / 1000; }

function initPose(L, u) {
  const P = { b: {}, rest: {}, st: {}, sl: [], md: [0, 0, 0], ankle: 0.09, t: seedOf(u) * 60, sd: seedOf(u), drop: 0 };
  for (const n of new Set(SWING.concat(LIFE, ['Hips', 'Foot_L', 'Foot_R', 'Neck', 'Head']))) { const b = L.root.getObjectByName(n); if (b) { P.b[n] = b; P.rest[n] = b.quaternion.clone(); } }
  const h = P.b.Hips; P.hy = h ? h.position.y : 0;
  if (h && P.b.Foot_L) P.ankle = footY(P, h);
  L.pose = P; return P;
}

function footY(P, h) { // hauteur du pied le plus bas, dans l'espace du parent du bassin
  h.parent.updateWorldMatrix(true, true); mI.copy(h.parent.matrixWorld).invert(); // chaîne complète à jour : sinon parent et pied d'âges différents
  const a = P.b.Foot_L.getWorldPosition(vA).applyMatrix4(mI).y, b = P.b.Foot_R ? P.b.Foot_R.getWorldPosition(vB).applyMatrix4(mI).y : a;
  return Math.min(a, b);
}

// état de retouche par os créé une seule fois (q avant, q1 après, y du bassin) : aucune allocation par image (Safari iOS, GC)
function stOf(P, n) { let s = P.st[n]; if (!s) { s = P.st[n] = { b: P.b[n], q: new THREE.Quaternion(), q1: new THREE.Quaternion(), on: false, yOn: false, y: 0, y1: 0 }; P.sl.push(s); } return s; }
function undo(P) { // annule la retouche précédente là où le mixer n'a rien réécrit (os hors du clip actif)
  for (let i = 0; i < P.sl.length; i++) {
    const s = P.sl[i], b = s.b;
    if (s.on && b.quaternion.equals(s.q1)) b.quaternion.copy(s.q);
    if (s.yOn && b.position.y === s.y1) b.position.y = s.y;
    s.on = false; s.yOn = false;
  }
}
function mark(P, n) { const b = P.b[n], s = stOf(P, n); if (!s.on) { s.q.copy(b.quaternion); s.on = true; } return b; }
function seal(P) { for (let i = 0; i < P.sl.length; i++) { const s = P.sl[i]; if (s.on) s.q1.copy(s.b.quaternion); if (s.yOn) s.y1 = s.b.position.y; } }

function amplify(P, n, k) { // écart au repos multiplié par k (angle-axe)
  const b = P.b[n]; if (!b) return;
  mark(P, n); qA.copy(P.rest[n]).invert().multiply(b.quaternion);
  const w = Math.min(1, Math.abs(qA.w)), ang = 2 * Math.acos(w), s = Math.sqrt(1 - w * w);
  if (s < 1e-4) return;
  vA.set(qA.x, qA.y, qA.z).multiplyScalar((qA.w < 0 ? -1 : 1) / s);
  qB.setFromAxisAngle(vA, ang * k); b.quaternion.copy(P.rest[n]).multiply(qB);
}
function tilt(P, n, axis, a) { const b = P.b[n]; if (!b || !a) return; mark(P, n); b.quaternion.multiply(qB.setFromAxisAngle(axis, a)); }

export function postPose(R, L, u, dt) {
  const P = L.pose || initPose(L, u); undo(P); P.t += dt;
  const air = !!u.vlt && !!u.vlt.air, walking = !air && (R.fu === 'walk' || R.lo === 'walk_cycle' || R.lo === 'limp_injured'); // air : au-dessus d'un obstacle (vault_fx.js), le bassin et les pieds sont au geste
  const k = walking ? R.strideK || strideK(u.spd || 0) : 1; // la course a son propre clip (anim_flow.js) : la foulée de marche n'y est plus étirée
  if (Math.abs(k - 1) > 0.01) for (const n of SWING) amplify(P, n, n.indexOf('Arm') > 0 ? 1 + (k - 1) * 1.4 : k);
  const idle = !air && !R.fu && !walking && GROUNDED.test(R.lo || ''), t = P.t, sd = P.sd;
  if (idle && u.lodNear !== false) { // respiration (buste), transfert de poids lent (colonne), bras qui pendent sans être figés
    const br = Math.sin(t * (1.45 + sd * 0.4)), sh = Math.sin(t * 0.23 + sd * 6) * 0.7 + Math.sin(t * 0.61 + sd * 3) * 0.3;
    tilt(P, 'Chest', X, br * 0.022); tilt(P, 'Spine', Z, sh * 0.03); tilt(P, 'Spine', X, Math.sin(t * 0.17 + sd * 9) * 0.015);
    tilt(P, 'UpperArm_L', Z, -sh * 0.025 + br * 0.01); tilt(P, 'UpperArm_R', Z, -sh * 0.025 - br * 0.01);
  }
  const ao = L.root.userData.armOut; if (ao) { tilt(P, 'UpperArm_L', Z, -ao); tilt(P, 'UpperArm_R', Z, ao); } // gros : les bras pendent écartés du ventre et de la robe (human_rig.js)
  if (u.gzC) tilt(P, 'Chest', Y, u.gzC); // le buste suit le regard quand la tête ne suffit plus (npc_life.npcPost, body_lang.torsoOf)
  // humeur (u.mood, life_anim.js) : dos voûté, buste incliné, sautillement ; buste engagé en course
  const M = MOOD[u.mood] || ZERO, md = P.md, kd = Math.min(1, dt * 3.5);
  for (let i = 0; i < 3; i++) md[i] += (M[i] - md[i]) * kd;
  const run = walking ? Math.max(0, Math.min(1, ((u.spd || 0) - 2.6) / 1.4)) : 0, up = !R.fu || R.fu === 'walk' ? 1 : 0.5;
  if (md[0] || md[1] || run) {
    tilt(P, 'Spine', X, (md[0] * 0.55 + run * 0.1) * up); tilt(P, 'Chest', X, (md[0] * 0.45 + md[1] + Math.sin(t * 0.9 + sd * 5) * md[1] * 0.06) * up);
  }
  if (md[2] > 0.02) { tilt(P, 'Spine', Z, Math.sin(t * 6.5) * 0.07 * md[2]); if (walking && k <= 1.01) for (const n of ARMS) amplify(P, n, 1 + md[2] * 0.6); }
  const B = u.bear; // le port de chacun (bearing.js) : dos voûté du vieux, menton levé du riche, torse du soldat ; la tête compense le dos
  if (B && (walking || idle) && u.lodNear !== false) { const w = walking ? 0.75 : 1; tilt(P, 'Spine', X, B.stoop * 0.55 * w); tilt(P, 'Chest', X, (B.stoop * 0.35 + B.chest) * w); tilt(P, 'Neck', X, B.chin * 0.5 - B.stoop * 0.35); tilt(P, 'Head', X, B.chin * 0.5); if (idle) tilt(P, 'Spine', Z, B.lean * 0.5); }
  const G = walking && u.gait && R.flow ? u.gait : null, ph = G ? R.flow.lc.ph : 0, ld = G ? stepLoad(ph) * Math.min(1, (u.spd || 0) / 1.2) : 0; // le poids tombe sur la jambe d'appui (gait.js)
  if (G) { tilt(P, 'Spine', X, G.dip * ld * 1.4); tilt(P, 'Chest', Z, Math.sin(ph * Math.PI * 2) * G.sway); } // le buste plonge à l'appui, les épaules roulent d'un pied sur l'autre
  const h = P.b.Hips, hop = (md[2] > 0.02 && up === 1 ? Math.abs(Math.sin(t * (walking ? 6.5 : 4.2))) * 0.05 * md[2] * (walking || Math.sin(t * 0.7 + sd * 9) > 0 ? 1 : 0) : 0) - (G ? G.dip * 0.5 * ld : 0); // appui lourd : le bassin s'enfonce un peu
  if (h && P.b.Foot_L && (walking || idle || (air && P.drop > 0.002))) { // pieds au sol : le pied d'appui touche le sol (le clip le laisse flotter à mi-pas)
    const s = stOf(P, 'Hips'); if (!s.yOn) { s.y = h.position.y; s.yOn = true; }
    const to = air ? 0 : Math.max(0, Math.min(0.12, footY(P, h) - P.ankle)), lim = air || P.air > 0 ? dt * 0.5 : 1, want = P.drop + Math.max(-lim, Math.min(lim, to - P.drop)); P.air = air ? 0.35 : Math.max(0, (P.air || 0) - dt); // il retombe : le bassin retrouve son appui en un tiers de seconde, pas d'un coup
    P.drop = want; h.position.y -= want - hop;
  } else { P.drop = 0; P.air = 0.35; } // un geste s'efface : le bassin retrouve son appui sans marche, comme après un saut
  seal(P);
}

export function loopPhase(u) { return seedOf(u); } // départ décalé des boucles d'idle : PNJ jamais synchrones
