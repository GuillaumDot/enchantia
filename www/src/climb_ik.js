// www/src/climb_ik.js — Mains et pieds sur les prises (humain riggé, après le mixer, après les pieds au sol). Le clip de grimpe ne sait
// pas où sont les prises ; climb_grip.js les a posées sur le vrai modèle (u.grip : poignets et chevilles dans le monde, poids des mains
// et des pieds, normale de la paroi). Ici, chaque membre est amené sur la sienne par cinématique inverse à deux os : le coude part en
// bas et en dehors, le genou en dehors et vers la paroi (la grenouille du grimpeur), la main et le pied gardent l'orientation du clip.
// Dosé par un poids qui monte et descend en douceur ; défait à l'image suivante là où le mixer n'a pas réécrit l'os (human_anim.js :
// ANIM_HOOKS.climbPre avant les pieds au sol, climbPost après eux). Mesure aussi la hauteur de la hanche (u.grip.hh) pour les prises.
import * as THREE from '../vendor/three.module.min.js';
import { ANIM_HOOKS } from './anim_blend.js';

export const CLIMB_IK = Object.freeze({ elbow: [0.7, 0.3, -0.7], knee: [0.75, -0.55, 0.2] }); // [en dehors, hors de la paroi, en haut]
const IK_MAX = 0.97; // allonge au plus : 0,97 x (L1 + L2)
const LIMBS = [['UpperArm_L', 'LowerArm_L', 'Hand_L'], ['UpperArm_R', 'LowerArm_R', 'Hand_R'], ['UpperLeg_L', 'LowerLeg_L', 'Foot_L'], ['UpperLeg_R', 'LowerLeg_R', 'Foot_R']];
const NAMES = ['Hips'].concat(...LIMBS), UP = new THREE.Vector3(0, 1, 0);
const vS = new THREE.Vector3(), vK = new THREE.Vector3(), vE = new THREE.Vector3(), vT = new THREE.Vector3(), vA = new THREE.Vector3(), vB = new THREE.Vector3(), vN = new THREE.Vector3(), vP = new THREE.Vector3(), vR = new THREE.Vector3();
const vQ = new THREE.Vector3(), vO = new THREE.Vector3(), qP = new THREE.Quaternion(), qD = new THREE.Quaternion(), qW = new THREE.Quaternion(), q0 = new THREE.Quaternion();
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

function init(L) {
  const C = { b: {}, q0: {}, q1: {}, on: [] };
  for (const n of NAMES) { C.b[n] = L.root.getObjectByName(n); C.q0[n] = new THREE.Quaternion(); C.q1[n] = new THREE.Quaternion(); }
  C.ok = NAMES.every((n) => C.b[n]); L.climb = C; return C;
}
function mark(C, n) { if (!C.on.includes(n)) { C.q0[n].copy(C.b[n].quaternion); C.on.push(n); } return C.b[n]; }
function turnWorld(C, n, dq) { const b = mark(C, n); b.parent.getWorldQuaternion(qP); q0.copy(qP).invert().multiply(dq).multiply(qP); b.quaternion.premultiply(q0); }

function climbPre(R, L) { // défait la retouche de l'image d'avant (seulement là où le mixer n'a rien réécrit)
  const C = L.climb; if (!C || !C.on.length) return;
  for (const n of C.on) { const b = C.b[n]; if (b.quaternion.equals(C.q1[n])) b.quaternion.copy(C.q0[n]); }
  C.on.length = 0;
}

// Membre j : l'extrémité va vers T (monde), dosée par w ; le coude ou le genou se tourne vers pole (direction monde), dosé par wp
// (0 : il garde le plan du clip ; body_clear.js retire ainsi une main du décor sans changer le geste).
export function twoBone(C, j, T, pole, w, wp = w) {
  const [nu, nl, ne] = LIMBS[j], U = C.b[nu], K = C.b[nl], E = C.b[ne];
  U.getWorldPosition(vS); K.getWorldPosition(vK); E.getWorldPosition(vE); E.getWorldQuaternion(qW);
  vT.lerpVectors(vE, T, w); // le poids déplace la cible : le membre glisse de la pose du clip à la prise, sans saut
  const l1 = vS.distanceTo(vK), l2 = vK.distanceTo(vE), d = clamp(vS.distanceTo(vT), Math.abs(l1 - l2) + 0.02, IK_MAX * (l1 + l2)); // jamais tendu à fond : pas de claquement du coude ni du genou
  vA.copy(vS).sub(vK).normalize(); vB.copy(vE).sub(vK).normalize();
  const cur = Math.acos(clamp(vA.dot(vB), -1, 1)), want = Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
  vN.crossVectors(vA, vB); if (vN.lengthSq() < 1e-6) vN.crossVectors(vA, pole); // membre tendu : n'importe quel axe du plan, le côté se règle après
  if (vN.lengthSq() > 1e-8) { vN.normalize(); qD.setFromAxisAngle(vN, want - cur); turnWorld(C, nl, qD); vE.sub(vK).applyQuaternion(qD).add(vK); } // le coude s'ouvre ou se ferme
  vA.copy(vE).sub(vS).normalize(); vB.copy(vT).sub(vS).normalize(); qD.setFromUnitVectors(vA, vB); turnWorld(C, nu, qD); // l'épaule vise la prise
  vK.sub(vS).applyQuaternion(qD); vN.copy(vB); // le coude tourne autour de l'axe épaule-prise jusqu'au côté voulu
  vA.copy(vK).addScaledVector(vN, -vK.dot(vN)); vP.copy(pole).addScaledVector(vN, -pole.dot(vN));
  if (wp > 0 && vA.lengthSq() > 1e-5 && vP.lengthSq() > 1e-5) {
    vA.normalize(); vP.normalize(); const ang = Math.atan2(vR.crossVectors(vA, vP).dot(vN), clamp(vA.dot(vP), -1, 1));
    qD.setFromAxisAngle(vN, ang * wp); turnWorld(C, nu, qD);
  }
  mark(C, ne); U.updateWorldMatrix(false, true); E.parent.getWorldQuaternion(qP); // la main, le pied : l'orientation du clip, dans le monde
  qD.copy(qP).invert().multiply(qW); E.quaternion.slerp(qD, w);
}

function climbPost(R, L, u, dt, mesh) {
  const G = u.grip; if (!G) return;
  const C = L.climb || init(L); if (!C.ok) return;
  C.b.Hips.getWorldPosition(vS); const hh = vS.y - mesh.position.y; if (hh > 0.2 && hh < 2) G.hh = G.hh ? G.hh + (hh - G.hh) * 0.1 : hh; // hauteur de la hanche du clip
  if (G.w[0] + G.w[1] < 0.01) return;
  const n = G.n, e = CLIMB_IK.elbow, k = CLIMB_IK.knee; vO.crossVectors(UP, n).normalize(); // droite du grimpeur (face à la paroi)
  for (let j = 0; j < 4; j++) {
    const w = G.w[j > 1 ? 1 : 0] * (G.wl ? G.wl[j] : 1), c = j > 1 ? k : e, side = j & 1 ? 1 : -1; if (w < 0.01) continue; // wl : une main lâchée pour la secouer (climb_cog.js)
    vQ.copy(vO).multiplyScalar(side * c[0]).addScaledVector(n, c[1]).addScaledVector(UP, c[2]);
    twoBone(C, j, G.P[j], vQ, w);
  }
  for (const nm of C.on) C.q1[nm].copy(C.b[nm].quaternion);
}

twoBone.of = (L) => L.climb || init(L); twoBone.mark = mark; // les os d'un corps, pour qui pose ses mains et ses pieds ailleurs que sur une prise (vault_ik.js) ; mark : « j'y touche »
ANIM_HOOKS.climbPre = climbPre;
ANIM_HOOKS.climbPost = climbPost;
