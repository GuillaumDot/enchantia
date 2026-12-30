// www/src/foot_plant.js — Les pieds sur le sol qu'ils foulent (humain riggé, après le mixer). Un clip est joué sur un sol plat ;
// le monde ne l'est pas. Sur une pente, le bassin descend pour que le pied d'en bas touche terre et la jambe d'en haut se plie
// (cinématique inverse à deux os, genou vers l'avant) ; sur un rocher, une souche, un tronc (bumps.js), le pied se pose dessus.
// Le pied garde l'orientation du clip, à peine couché sur la pente. Dosé en douceur (on s'arrête, on repart, on s'assied : rien ne
// saute) et défait à l'image suivante là où le mixer n'a pas réécrit l'os (human_anim.js : ANIM_HOOKS.feetPre / feetPost). En marche, le
// pied posé reste où il s'est posé jusqu'à ce que le talon décolle (verrou : la foulée raccourcie d'un corps chargé, gait_feed.strideMul, ne
// fait plus patiner) ; relâché, l'écart s'efface pendant que le pied vole.
import * as THREE from '../vendor/three.module.min.js';
import { ANIM_HOOKS } from './anim_blend.js';
import { groundSmooth } from './loco.js';
import { bumpTop } from './bumps.js';

export const FOOT = Object.freeze({ drop: 0.4, raise: 0.5, rate: 14, fade: 6, tilt: 0.6, // m au plus (bassin, pied) ; vitesses ; part de la pente prise par le pied
  lock: 0.03, up: 0.15, still: 0.5, free: 0.3, let: 12, slow: 0.25, yaw: 1.5, rise: 0.02 }); // verrou : pied à 3 cm de son appui, plus lent que la moitié du corps ; lâché quand il repart vers l'avant, à 15 cm de haut ou 30 cm d'écart ; pas en piétinant ni en virant
const LEGS = [['UpperLeg_L', 'LowerLeg_L', 'Foot_L'], ['UpperLeg_R', 'LowerLeg_R', 'Foot_R']], NAMES = ['Hips'].concat(...LEGS);
const GROUND = /^(idle|idle_breath|walk_cycle|run_cycle|limp_injured|talk|hold_lantern|guard|push|look|wave|point)/;
const vH = new THREE.Vector3(), vK = new THREE.Vector3(), vF = new THREE.Vector3(), vT = new THREE.Vector3(), vA = new THREE.Vector3(), vB = new THREE.Vector3(), vN = new THREE.Vector3();
const vW = new THREE.Vector3(), qP = new THREE.Quaternion(), qD = new THREE.Quaternion(), qW = new THREE.Quaternion(), q0 = new THREE.Quaternion(), mI = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// Hauteur du sol (m) sous un point du monde : relief lissé + ce qui dépasse.
export function groundUnder(hm, wx, wz) { return groundSmooth(hm, wx, wz) + bumpTop(hm.bumps, wx, wz); }

function init(L) {
  const P = { b: {}, q0: {}, q1: {}, on: [], d: [0, 0], w: 0, y0: new THREE.Vector3(), y1: new THREE.Vector3(), hy: false, yw: null,
    lk: [0, 1].map(() => ({ on: false, x: 0, z: 0, ox: 0, oz: 0, px: 0, pz: 0, h0: 9 })) }; // lk : verrou de chaque pied (position posée, écart au clip, image d'avant, hauteur d'appui)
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

// Jambe i : le pied monte de r (m, monde) et se décale de (dx, dz) ; le genou plie vers l'avant du corps (fwd), le pied garde son orientation monde.
function lift(P, i, dx, r, dz, fwd, slope) {
  const [nu, nl, nf] = LEGS[i], U = P.b[nu], K = P.b[nl], F = P.b[nf];
  U.getWorldPosition(vH); K.getWorldPosition(vK); F.getWorldPosition(vF); F.getWorldQuaternion(qW);
  vT.copy(vF); vT.x += dx; vT.y += r; vT.z += dz;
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
  const walking = R.fu === 'walk' || (!R.fu && GROUND.test(R.lo || '')), tr = u.tread, on = walking && !u.seat && !u.beast && (!!tr || (!u.lift && !u.off && !(mv.lift > 0.05) && !((mv.bl || 0) > 0.2))); // tr : dans un escalier (stair_walk.js), chaque pied sur sa marche
  P.w += ((on ? 1 : 0) - P.w) * Math.min(1, dt * FOOT.fade);
  if (P.w < 0.02) return;
  L.root.updateWorldMatrix(true, true);
  const base = mesh.position.y - (tr ? 0 : mv.lift || 0), fwd = vW.set(Math.sin(mesh.rotation.y), 0, Math.cos(mesh.rotation.y)), k = Math.min(1, dt * FOOT.rate), want = [0, 0], sl = [0, 0];
  const spd = u.spd || 0, yr = P.yw == null ? 0 : Math.abs(Math.atan2(Math.sin(mesh.rotation.y - P.yw), Math.cos(mesh.rotation.y - P.yw))) / Math.max(dt, 1e-3); P.yw = mesh.rotation.y;
  const can = spd > FOOT.slow && yr < FOOT.yaw && P.w > 0.5, gate = FOOT.still * Math.max(spd, 0.6), kl = Math.min(1, dt * FOOT.let), tv = Math.hypot(mv.vx || 0, mv.vz || 0), ux = tv > 0.1 ? mv.vx / tv : fwd.x, uz = tv > 0.1 ? mv.vz / tv : fwd.z; // ux, uz : sens de la marche (à reculons aussi)
  for (let i = 0; i < 2; i++) {
    P.b[LEGS[i][2]].getWorldPosition(vF);
    const g = tr ? tr.at(vF.x, vF.z) : groundUnder(hm, vF.x, vF.z), K = P.lk[i], ix = (vF.x - K.px) / Math.max(dt, 1e-3), iz = (vF.z - K.pz) / Math.max(dt, 1e-3), h = vF.y - g; K.px = vF.x; K.pz = vF.z;
    K.h0 = Math.min(h, K.h0 + dt * FOOT.rise); // hauteur de la cheville quand le pied est à plat, suivie
    if (!K.on && can && h < K.h0 + FOOT.lock && Math.hypot(ix, iz) < gate) { K.on = true; K.x = vF.x - K.ox; K.z = vF.z - K.oz; } // il se pose (là où il est vu, écart compris)
    else if (K.on && (!can || ix * ux + iz * uz > gate || h > K.h0 + FOOT.up)) K.on = false; // le pied repart vers l'avant (le talon a décollé, les orteils poussent) : lâché
    if (K.on) { K.ox = K.x - vF.x; K.oz = K.z - vF.z; if (K.ox * K.ox + K.oz * K.oz > FOOT.free * FOOT.free) K.on = false; }
    if (!K.on) { K.ox -= K.ox * kl; K.oz -= K.oz * kl; } // lâché : l'écart s'efface pendant le vol
    want[i] = clamp(g - base, -FOOT.drop, FOOT.raise);
    sl[i] = tr ? 0 : (groundSmooth(hm, vF.x + fwd.x * 0.15, vF.z + fwd.z * 0.15) - groundSmooth(hm, vF.x - fwd.x * 0.15, vF.z - fwd.z * 0.15)) / 0.3;
    P.d[i] += (want[i] - P.d[i]) * k;
  }
  const D = Math.max(0, -Math.min(P.d[0], P.d[1])) * P.w, h = P.b.Hips; // le bassin descend jusqu'au pied le plus bas
  if (D > 0.002) {
    h.parent.updateWorldMatrix(true, false); mI.copy(h.parent.matrixWorld).invert();
    h.getWorldPosition(vA); vB.copy(vA); vB.y -= D; vA.applyMatrix4(mI); vB.applyMatrix4(mI);
    P.y0.copy(h.position); h.position.add(vB.sub(vA)); P.y1.copy(h.position); P.hy = true;
    L.root.updateWorldMatrix(true, true);
  }
  const E = Math.abs(h.dyA || 0) > 0.002 ? -h.dyA * P.w : 0; // bassin baissé par les retouches (rig_add.addMove : charge, boiterie, effort, sursaut) : les jambes plient
  for (let i = 0; i < 2; i++) { const r = (P.d[i] * P.w) + D + E, K = P.lk[i], dx = K.ox * P.w, dz = K.oz * P.w; if (Math.abs(r) > 0.004 || dx * dx + dz * dz > 1e-5) lift(P, i, dx, r, dz, fwd, clamp(sl[i], -0.6, 0.6) * P.w); }
  for (const n of P.on) P.q1[n].copy(P.b[n].quaternion);
}

ANIM_HOOKS.feetPre = feetPre;
ANIM_HOOKS.feetPost = feetPost;
