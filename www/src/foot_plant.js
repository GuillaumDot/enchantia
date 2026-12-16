// www/src/foot_plant.js — Les pieds sur le sol qu'ils foulent (humain riggé, après le mixer). Un clip est joué sur un sol plat ;
// le monde ne l'est pas. Sur une pente, le bassin descend pour que le pied d'en bas touche terre et la jambe d'en haut se plie
// (cinématique inverse à deux os, genou vers l'avant) ; sur un rocher, une souche, un tronc (bumps.js), le pied se pose dessus.
// Le pied garde l'orientation du clip, à peine couché sur la pente. Dosé en douceur (on s'arrête, on repart, on s'assied : rien ne
// saute) et défait à l'image suivante là où le mixer n'a pas réécrit l'os (human_anim.js : ANIM_HOOKS.feetPre / feetPost).
import * as THREE from '../vendor/three.module.min.js';
import { ANIM_HOOKS } from './anim_blend.js';
import { groundSmooth } from './loco.js';
import { bumpTop } from './bumps.js';

export const FOOT = Object.freeze({ drop: 0.4, raise: 0.5, rate: 14, fade: 6, tilt: 0.6 }); // m au plus (bassin, pied) ; vitesses ; part de la pente prise par le pied
const LEGS = [['UpperLeg_L', 'LowerLeg_L', 'Foot_L'], ['UpperLeg_R', 'LowerLeg_R', 'Foot_R']], NAMES = ['Hips'].concat(...LEGS);
const GROUND = /^(idle|idle_breath|walk_cycle|run_cycle|limp_injured|talk|hold_lantern|guard|push|look|wave|point)/;
const vH = new THREE.Vector3(), vK = new THREE.Vector3(), vF = new THREE.Vector3(), vT = new THREE.Vector3(), vA = new THREE.Vector3(), vB = new THREE.Vector3(), vN = new THREE.Vector3();
const vW = new THREE.Vector3(), qP = new THREE.Quaternion(), qD = new THREE.Quaternion(), qW = new THREE.Quaternion(), q0 = new THREE.Quaternion(), mI = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// Hauteur du sol (m) sous un point du monde : relief lissé + ce qui dépasse.
export function groundUnder(hm, wx, wz) { return groundSmooth(hm, wx, wz) + bumpTop(hm.bumps, wx, wz); }

function init(L) {
  const P = { b: {}, q0: {}, q1: {}, on: [], d: [0, 0], w: 0, y0: new THREE.Vector3(), y1: new THREE.Vector3(), hy: false };
  for (const n of NAMES) { P.b[n] = L.root.getObjectByName(n); P.q0[n] = new THREE.Quaternion(); P.q1[n] = new THREE.Quaternion(); }
  P.ok = NAMES.every((n) => P.b[n]); L.feet = P; return P;
}
function mark(P, n) { if (!P.on.includes(n)) { P.q0[n].copy(P.b[n].quaternion); P.on.push(n); } return P.b[n]; }
function turnWorld(P, n, dq) { const b = mark(P, n); b.parent.getWorldQuaternion(qP); q0.copy(qP).invert().multiply(dq).multiply(qP); b.quaternion.premultiply(q0); }

function feetPre(R, L) { // défait la retouche de l'image d'avant (seulement là où le mixer n'a rien réécrit)
  const P = L.feet; if (!P) return;
  for (const n of P.on) { const b = P.b[n]; if (b.quaternion.equals(P.q1[n])) b.quaternion.copy(P.q0[n]); }
  P.on.length = 0;
  if (P.hy) { const h = P.b.Hips; if (h.position.equals(P.y1)) h.position.copy(P.y0); P.hy = false; }
}

// Jambe i : le pied monte de r (m, monde) ; le genou plie vers l'avant du corps (fwd), le pied garde son orientation monde.
function lift(P, i, r, fwd, slope) {
  const [nu, nl, nf] = LEGS[i], U = P.b[nu], K = P.b[nl], F = P.b[nf];
  U.getWorldPosition(vH); K.getWorldPosition(vK); F.getWorldPosition(vF); F.getWorldQuaternion(qW);
  vT.copy(vF); vT.y += r;
  const l1 = vH.distanceTo(vK), l2 = vK.distanceTo(vF), d = clamp(vH.distanceTo(vT), Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.005);
  vA.copy(vH).sub(vK).normalize(); vB.copy(vF).sub(vK).normalize();
  const cur = Math.acos(clamp(vA.dot(vB), -1, 1)), want = Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
  vN.crossVectors(fwd, UP).normalize(); vA.crossVectors(vA, vB); // axe du genou : celui du clip s'il plie déjà vers l'avant, sinon le flanc du corps
  if (vA.lengthSq() > 1e-5 && vA.normalize().dot(vN) > 0.2) vN.copy(vA);
  qD.setFromAxisAngle(vN, want - cur); turnWorld(P, nl, qD); // le genou se ferme : le pied est à la bonne distance de la hanche
  vF.sub(vK).applyQuaternion(qD).add(vK);
  vA.copy(vF).sub(vH).normalize(); vB.copy(vT).sub(vH).normalize(); qD.setFromUnitVectors(vA, vB); turnWorld(P, nu, qD); // la hanche amène le pied au-dessus du sol
  mark(P, nf); F.parent.updateWorldMatrix(true, false); F.parent.getWorldQuaternion(qP); // le pied garde son orientation monde, un peu couché sur la pente
  qD.setFromAxisAngle(vN.crossVectors(UP, fwd).normalize(), -slope * FOOT.tilt); F.quaternion.copy(qP.invert().multiply(qD).multiply(qW));
}

function feetPost(R, L, u, dt, mesh) {
  const hm = u.gh, mv = u.mv; if (!hm || !mv) return;
  const P = L.feet || init(L); if (!P.ok) return;
  const walking = R.fu === 'walk' || (!R.fu && GROUND.test(R.lo || '')), on = walking && !u.lift && !u.off && !u.seat && !(mv.lift > 0.05) && !((mv.bl || 0) > 0.2) && !u.beast;
  P.w += ((on ? 1 : 0) - P.w) * Math.min(1, dt * FOOT.fade);
  if (P.w < 0.02) return;
  L.root.updateWorldMatrix(true, true);
  const base = mesh.position.y - (mv.lift || 0), fwd = vW.set(Math.sin(mesh.rotation.y), 0, Math.cos(mesh.rotation.y)), k = Math.min(1, dt * FOOT.rate), want = [0, 0], sl = [0, 0];
  for (let i = 0; i < 2; i++) {
    P.b[LEGS[i][2]].getWorldPosition(vF);
    want[i] = clamp(groundUnder(hm, vF.x, vF.z) - base, -FOOT.drop, FOOT.raise);
    sl[i] = (groundSmooth(hm, vF.x + fwd.x * 0.15, vF.z + fwd.z * 0.15) - groundSmooth(hm, vF.x - fwd.x * 0.15, vF.z - fwd.z * 0.15)) / 0.3;
    P.d[i] += (want[i] - P.d[i]) * k;
  }
  const D = Math.max(0, -Math.min(P.d[0], P.d[1])) * P.w, h = P.b.Hips; // le bassin descend jusqu'au pied le plus bas
  if (D > 0.002) {
    h.parent.updateWorldMatrix(true, false); mI.copy(h.parent.matrixWorld).invert();
    h.getWorldPosition(vA); vB.copy(vA); vB.y -= D; vA.applyMatrix4(mI); vB.applyMatrix4(mI);
    P.y0.copy(h.position); h.position.add(vB.sub(vA)); P.y1.copy(h.position); P.hy = true;
    L.root.updateWorldMatrix(true, true);
  }
  for (let i = 0; i < 2; i++) { const r = (P.d[i] * P.w) + D; if (r > 0.004) lift(P, i, r, fwd, clamp(sl[i], -0.6, 0.6) * P.w); }
  for (const n of P.on) P.q1[n].copy(P.b[n].quaternion);
}

ANIM_HOOKS.feetPre = feetPre;
ANIM_HOOKS.feetPost = feetPost;
