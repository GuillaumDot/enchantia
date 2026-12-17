// www/src/rig_add.js — Retouche additive d'os après le mixer, défaite à l'image suivante (rendu). Un module qui pose sa couche
// (strike_fx, hit_body, fight_tire) garde son propre jeu T sur le squelette : addTurn tourne un os autour d'un axe du monde (repère
// du corps : axeX, axeY, axeZ), addLift le relève vers le ciel, addDrop baisse le bassin ; addUndo, appelé en tête d'image (rigPre),
// rend aux os la pose d'avant là où le mixer ne les a pas réécrits (il ne réécrit que ce qui change).
import * as THREE from '../vendor/three.module.min.js';

const qP = new THREE.Quaternion(), qD = new THREE.Quaternion(), q0 = new THREE.Quaternion(), qM = new THREE.Quaternion(), vA = new THREE.Vector3(), vB = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const X0 = new THREE.Vector3(1, 0, 0), Z0 = new THREE.Vector3(0, 0, 1);

// Jeu de retouches « key » sur le LOD L, pour les os names (créé une fois).
export function addOf(L, key, names) {
  let T = L[key]; if (T) return T;
  T = L[key] = { b: {}, q0: {}, q1: {}, on: [], y0: 0, y1: 0, yOn: false, ax: new THREE.Vector3(), az: new THREE.Vector3() };
  for (const n of names) { T.b[n] = L.root.getObjectByName(n) || null; T.q0[n] = new THREE.Quaternion(); T.q1[n] = new THREE.Quaternion(); }
  return T;
}
// Axes du corps dans le monde (T.ax : de côté, T.az : devant), à refaire une fois par image avant les addTurn.
export function addAxes(T, mesh) { mesh.getWorldQuaternion(qM); T.ax.copy(X0).applyQuaternion(qM); T.az.copy(Z0).applyQuaternion(qM); return T; }
addAxes.UP = UP;

// Tourne l'os n de a (rad) autour de l'axe du monde axis (comme une valeur de pose : tronc + vers l'avant, membre − vers l'avant).
export function addTurn(T, n, axis, a) {
  const b = T.b[n]; if (!b || !(Math.abs(a) > 1e-4)) return;
  if (!T.on.includes(n)) { T.q0[n].copy(b.quaternion); T.on.push(n); }
  qD.setFromAxisAngle(axis, a); b.parent.getWorldQuaternion(qP); q0.copy(qP).invert().multiply(qD).multiply(qP); b.quaternion.premultiply(q0); T.q1[n].copy(b.quaternion);
}
// Relève l'os n vers le ciel de a (rad) : son bout (os enfant c) monte, quelle que soit la façon dont le corps est couché.
export function addLift(T, n, c, a) {
  const b = T.b[n], k = T.b[c]; if (!b || !k || !(a > 1e-4)) return;
  b.updateWorldMatrix(true, true); b.getWorldPosition(vA); k.getWorldPosition(vB); vB.sub(vA);
  if (vB.lengthSq() < 1e-6) return; vA.crossVectors(vB, UP); if (vA.lengthSq() < 1e-6) return;
  addTurn(T, n, vA.normalize(), a);
}
// Baisse (dy < 0) le bassin de l'os n de dy (m).
export function addDrop(T, n, dy) {
  const b = T.b[n]; if (!b || !(Math.abs(dy) > 1e-4)) return;
  if (!T.yOn) { T.y0 = b.position.y; T.yOn = true; }
  b.position.y += dy; T.y1 = b.position.y; T.yn = n;
}
// Défait les retouches de l'image d'avant (avant le mixer suivant).
export function addUndo(T) {
  if (!T) return;
  for (const n of T.on) { const b = T.b[n]; if (b.quaternion.equals(T.q1[n])) b.quaternion.copy(T.q0[n]); }
  T.on.length = 0;
  if (T.yOn) { const b = T.b[T.yn]; if (b && b.position.y === T.y1) b.position.y = T.y0; T.yOn = false; }
}
