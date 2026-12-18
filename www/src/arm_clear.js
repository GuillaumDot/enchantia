// www/src/arm_clear.js — Le bras qui pend ou balance ne passe plus à travers ce qui est rangé à la hanche (épée au fourreau, dague,
// masse, besace, lanterne) : capsules légères (rendu ; LOD1 mesuré une image sur quatre). Après toutes les retouches d'os (ANIM_HOOKS.rigLast,
// après gfx_grip), l'avant-bras (capsule du coude au poignet) et la main sont mesurés contre un nuage de points de l'objet (au plus 160,
// pris une fois par montage, dans le repère des hanches) ; ce qui manque est rendu en écartant le bras à l'épaule, de l'angle qu'il faut
// (au plus 0,35 rad), lissé, comme human_pose écarte les bras des gros. Rien pour la main qui va à l'objet (dégainer, rengainer : contact
// voulu ; l'autre bras reste dégagé), qui tient quelque chose, ni en garde. Zéro allocation par image (temporaires tenus).
import * as THREE from '../vendor/three.module.min.js';
import { ANIM_HOOKS } from './anim_blend.js';
import './gfx_grip.js'; // ses crochets d'abord : la prise en main a fini de poser les bras

export const CLEAR = Object.freeze({ fore: 0.055, hand: 0.05, tip: 0.09, max: 0.35, rate: 12, pts: 160, far: 4 }); // rayons (m, manche comprise), angle, lissage (1/s), LOD1 : une mesure sur 4 images
const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), vW = new THREE.Vector3(), vT = new THREE.Vector3(), vP = new THREE.Vector3(), vS = new THREE.Vector3(), qT = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), mR = new THREE.Matrix4();

function cloud(o, hips) { // points de l'objet dans le repère des hanches (une fois par objet monté)
  if (o.userData.clrPts) return o.userData.clrPts;
  const out = []; let n = 0; o.traverse((m) => { if (m.isMesh) n += m.geometry.attributes.position.count; });
  const step = Math.max(1, Math.ceil(n / CLEAR.pts)); let i = 0;
  hips.updateWorldMatrix(true, false); mR.copy(hips.matrixWorld).invert(); o.updateWorldMatrix(true, true);
  o.traverse((m) => { if (!m.isMesh) return; const P = m.geometry.attributes.position; for (let k = 0; k < P.count; k++, i++) if (i % step === 0) { vP.fromBufferAttribute(P, k).applyMatrix4(m.matrixWorld).applyMatrix4(mR); out.push(vP.x, vP.y, vP.z); } });
  return (o.userData.clrPts = new Float32Array(out));
}

function segDist(p, a, b) { // distance du point p au segment a -> b ; vS <- point le plus proche
  vS.subVectors(b, a); const l2 = vS.lengthSq() || 1e-9, t = Math.max(0, Math.min(1, vC.subVectors(p, a).dot(vS) / l2));
  vS.multiplyScalar(t).add(a); return p.distanceTo(vS);
}

// Ce qui manque à un bras (m d'enfoncement, rapporté à l'épaule en angle) contre les nuages des objets à la hanche.
function need(B, P, hipsW) {
  const sh = vA.setFromMatrixPosition(B.ua.matrixWorld), el = vB.setFromMatrixPosition(B.la.matrixWorld), wr = vW.setFromMatrixPosition(B.ha.matrixWorld);
  const tip = vT.subVectors(wr, el).setLength(CLEAR.tip).add(wr); let best = 0;
  for (const pts of P) for (let i = 0; i < pts.length; i += 3) {
    vP.set(pts[i], pts[i + 1], pts[i + 2]).applyMatrix4(hipsW);
    const d1 = CLEAR.fore - segDist(vP, el, wr), d2 = CLEAR.hand - segDist(vP, wr, tip), d = Math.max(d1, d2);
    if (d > 0) { const a = d / Math.max(0.2, vP.distanceTo(sh)); if (a > best) best = a; }
  }
  return Math.min(CLEAR.max, best);
}

const SIDES = [['L', -1], ['R', 1]];
const last = ANIM_HOOKS.rigLast;
ANIM_HOOKS.rigLast = (R, L, u, dt, mesh) => {
  if (last) last(R, L, u, dt, mesh);
  const S = u.carryS, A = u.armClr || (u.armClr = { L: 0, R: 0 });
  if (!S || !S.objs.length || !L || !L.root) { A.L = A.R = 0; return; }
  const hips = L.cAnch && L.cAnch.hips, P = []; if (!hips) return;
  for (const o of S.objs) if (o.parent === hips) P.push(cloud(o, hips));
  const far = u.lodNear === false, look = !far || (A.n = (A.n | 0) + 1) % CLEAR.far === 0, rs = u.reachS && u.reachS.live ? u.reachS : null; // loin : mesuré une image sur CLEAR.far
  if (!P.length && !A.L && !A.R) return;
  const BN = L.armB || (L.armB = { L: { ua: L.root.getObjectByName('UpperArm_L'), la: L.root.getObjectByName('LowerArm_L'), ha: L.root.getObjectByName('Hand_L') }, R: { ua: L.root.getObjectByName('UpperArm_R'), la: L.root.getObjectByName('LowerArm_R'), ha: L.root.getObjectByName('Hand_R') } });
  hips.updateWorldMatrix(true, false);
  for (const [sd, sg] of SIDES) {
    const B = BN[sd], held = L.sock['Socket_Hand' + sd] && L.sock['Socket_Hand' + sd].children.length; if (!B.ua || !B.la || !B.ha) continue;
    const busy = u.fight || held || (rs && rs[sd].w > 0); // la main qui va à l'objet (dégainer, rengainer) : contact voulu ; l'autre bras reste dégagé
    const onHold = u.grip && u.grip.w[0] * (u.grip.wl ? u.grip.wl[sd === 'L' ? 0 : 1] : 1) > 0.5; // en grimpe, la main sur sa prise ne s'écarte pas (climb_ik.js)
    if (look) { A['w' + sd] = 0; if (P.length && !busy && !onHold) { B.ua.updateWorldMatrix(true, true); A['w' + sd] = need(B, P, hips.matrixWorld); } }
    const want = busy || onHold ? 0 : A['w' + sd] || 0; A[sd] += (want - A[sd]) * Math.min(1, dt * CLEAR.rate); if (A[sd] < 1e-4) { A[sd] = 0; continue; }
    B.ua.quaternion.multiply(qT.setFromAxisAngle(Z, sg * A[sd])); B.ua.updateWorldMatrix(false, true); // écarté à l'épaule, comme human_pose.tilt
  }
};
