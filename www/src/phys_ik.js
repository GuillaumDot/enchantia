// www/src/phys_ik.js — Outils d'os du corps physique (phys_rig.js). Une retouche posée après le mixer se défait à l'image suivante là
// où le mixer n'a rien réécrit (il ne réécrit que ce qui change : même règle que foot_plant.js et anim_touch.js) ; on garde la pose
// d'avant (q0, p0), celle d'après (q1, p1). Rotation d'un os dans le repère du monde, orientation monde imposée, cinématique inverse à
// deux os tournée vers un pôle (le genou devant le pied, le coude vers le bas et dehors), mélange avec la pose du clip.
import * as THREE from '../vendor/three.module.min.js';

const qP = new THREE.Quaternion(), q0 = new THREE.Quaternion(), qD = new THREE.Quaternion(), qI = new THREE.Quaternion();
const vS = new THREE.Vector3(), vT = new THREE.Vector3(), vH = new THREE.Vector3(), vK = new THREE.Vector3(), vE = new THREE.Vector3(), vD = new THREE.Vector3(), vP = new THREE.Vector3(), vA = new THREE.Vector3(), vB = new THREE.Vector3(), vW = new THREE.Vector3();

// Os nommés d'un squelette, avec leur pose de repos (quaternion local, position) et l'état des retouches. ok : tous trouvés.
export function boneSet(root, names) {
  const B = { b: {}, rest: {}, q0: {}, q1: {}, on: [], p0: new THREE.Vector3(), p1: new THREE.Vector3(), pm: false, hp: new THREE.Vector3(), ok: true };
  for (const n of names) {
    const b = root.getObjectByName(n); if (!b) { B.ok = false; continue; }
    B.b[n] = b; B.q0[n] = new THREE.Quaternion(); B.q1[n] = new THREE.Quaternion(); B.rest[n] = b.quaternion.clone();
  }
  return B;
}
// Repos pris sur le squelette lui-même (fiche anim_flow.restOf, faite avant le premier mixer) : inv * post = quaternion local.
boneSet.rest = (B, R) => { if (!R) return; for (const n in B.b) { const r = R.get(n); if (r) B.rest[n].copy(r.inv).multiply(r.post); } const h = R.get('Hips'); if (h) B.hp.copy(h.pos); };

export function mark(B, n) { const b = B.b[n]; if (!B.on.includes(n)) { B.q0[n].copy(b.quaternion); B.on.push(n); } return b; }
export function markHips(B) { const h = B.b.Hips; if (!B.pm) { B.p0.copy(h.position); B.pm = true; } return h; }
export function undo(B) { // juste après le mixer : notre retouche défaite là où l'os n'a pas été réécrit
  for (const n of B.on) { const b = B.b[n]; if (b.quaternion.equals(B.q1[n])) b.quaternion.copy(B.q0[n]); }
  if (B.pm) { const h = B.b.Hips; if (h.position.equals(B.p1)) h.position.copy(B.p0); }
  B.on.length = 0; B.pm = false;
}
export function seal(B) { for (const n of B.on) B.q1[n].copy(B.b[n].quaternion); if (B.pm) B.p1.copy(B.b.Hips.position); }
// Pose du clip reprise à proportion (1 - w) : le corps passe du clip à la physique sans saut. W[n] : poids de l'os n.
export function blend(B, W, wh) {
  for (const n of B.on) { const w = W[n]; if (w < 0.999) B.b[n].quaternion.slerpQuaternions(B.q0[n], qI.copy(B.b[n].quaternion), Math.max(0, w)); }
  if (B.pm && wh < 0.999) B.b.Hips.position.lerpVectors(B.p0, vW.copy(B.b.Hips.position), Math.max(0, wh));
}

export function toRest(B, n) { return mark(B, n).quaternion.copy(B.rest[n]); }
export function turnWorld(B, n, dq) { const b = mark(B, n); b.parent.getWorldQuaternion(qP); q0.copy(qP).invert().multiply(dq).multiply(qP); b.quaternion.premultiply(q0); return b; }
export function turnAxis(B, n, axis, a) { if (a) turnWorld(B, n, qD.setFromAxisAngle(axis, a)); }
export function setWorld(B, n, q) { const b = mark(B, n); b.parent.getWorldQuaternion(qP); b.quaternion.copy(qP.invert().multiply(q)); return b; }

// Bassin posé au point monde p (seulement les composantes voulues : k = [x, y, z] 0/1), depuis sa position de repos.
export function placeHips(B, p, k) {
  const h = markHips(B); h.position.copy(B.hp); h.parent.updateWorldMatrix(true, false);
  h.getWorldPosition(vA); vB.set(k[0] ? p.x : vA.x, k[1] ? p.y : vA.y, k[2] ? p.z : vA.z);
  h.parent.matrixWorld.decompose(vT, qP, vS);
  vB.sub(vA).applyQuaternion(qP.invert()).divide(vS); h.position.add(vB); return h;
}

// Deux os nu -> nl, bout ne : le bout va sur T (monde), le joint du milieu vers pole (direction monde). w : dosage (0..1).
export function twoBone(B, nu, nl, ne, T, pole, w = 1) {
  const U = mark(B, nu), K = mark(B, nl), E = B.b[ne];
  U.getWorldPosition(vH); K.getWorldPosition(vK); E.getWorldPosition(vE);
  const l1 = vH.distanceTo(vK), l2 = vK.distanceTo(vE); vD.subVectors(T, vH); let d = vD.length(); if (d < 1e-5 || l1 < 1e-5 || l2 < 1e-5) return 0;
  vD.divideScalar(d); const want = d; d = Math.min(Math.max(d, Math.abs(l1 - l2) + 1e-3), (l1 + l2) * 0.999);
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), r = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  vP.copy(pole).addScaledVector(vD, -pole.dot(vD)); if (vP.lengthSq() < 1e-8) vP.set(0, 0, 1).addScaledVector(vD, -vD.z); vP.normalize();
  vA.copy(vD).multiplyScalar(a).addScaledVector(vP, r); vB.subVectors(vK, vH).normalize(); vA.normalize(); // le joint du milieu va là
  qD.setFromUnitVectors(vB, vA); if (w < 1) qD.slerp(qI.identity(), 1 - w); turnWorld(B, nu, qD);
  K.getWorldPosition(vK); E.getWorldPosition(vE); vB.subVectors(vE, vK).normalize(); vA.copy(vH).addScaledVector(vD, d).sub(vK).normalize();
  qD.setFromUnitVectors(vB, vA); if (w < 1) qD.slerp(qI.identity(), 1 - w); turnWorld(B, nl, qD);
  return want - d; // > 0 : la cible était hors d'atteinte (de tant)
}
