// www/src/rig_add.js — Retouche additive d'os après le mixer, défaite à l'image suivante (rendu). Un module qui pose sa couche
// (strike_fx, hit_body, fight_tire) garde son propre jeu T sur le squelette : addTurn tourne un os autour d'un axe du monde (repère
// du corps : axeX, axeY, axeZ), addLift le relève vers le ciel, addDrop baisse le bassin, addMove le déplace, addBlend rapproche un os d'une
// rotation donnée ; addUndo, appelé en tête d'image (rigPre),
// rend aux os la pose d'avant là où le mixer ne les a pas réécrits (il ne réécrit que ce qui change).
import * as THREE from '../vendor/three.module.min.js';

const qP = new THREE.Quaternion(), qD = new THREE.Quaternion(), q0 = new THREE.Quaternion(), qM = new THREE.Quaternion(), vA = new THREE.Vector3(), vB = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const X0 = new THREE.Vector3(1, 0, 0), Z0 = new THREE.Vector3(0, 0, 1);

// Jeu de retouches « key » sur le LOD L, pour les os names (créé une fois).
export function addOf(L, key, names) {
  let T = L[key]; if (T) return T;
  T = L[key] = { b: {}, q0: {}, q1: {}, on: [], y0: 0, y1: 0, yOn: false, ax: new THREE.Vector3(), az: new THREE.Vector3() };
  T.L = L; for (const n of names) bone(T, n);
  return T;
}
function bone(T, n) { if (!(n in T.b)) { T.b[n] = T.L.root.getObjectByName(n) || null; T.q0[n] = new THREE.Quaternion(); T.q1[n] = new THREE.Quaternion(); } return T.b[n]; }
// Part du corps physique (phys_rig : L.phLo) sur le bassin et les jambes : les pieds y sont posés sur le sol, le bassin porté par elles.
// Ces retouches-là lui cèdent d'autant ; un buste tourné par le bassin passe aux reins (Spine) pour que le haut du corps garde le geste.
const LEG = { Hips: 1, UpperLeg_L: 1, LowerLeg_L: 1, Foot_L: 1, UpperLeg_R: 1, LowerLeg_R: 1, Foot_R: 1 };
const physOf = (T, n) => (LEG[n] && T.L && T.L.phLo > 0.01 ? Math.min(1, T.L.phLo) : 0);
addOf.phys = physOf;
// Axes du corps dans le monde (T.ax : de côté, T.az : devant), à refaire une fois par image avant les addTurn.
export function addAxes(T, mesh) { mesh.getWorldQuaternion(qM); T.ax.copy(X0).applyQuaternion(qM); T.az.copy(Z0).applyQuaternion(qM); return T; }
addAxes.UP = UP;

// Tourne l'os n de a (rad) autour de l'axe du monde axis (comme une valeur de pose : tronc + vers l'avant, membre − vers l'avant).
export function addTurn(T, n, axis, a) {
  const p = physOf(T, n); if (p) { if (n === 'Hips' && bone(T, 'Spine')) addTurn(T, 'Spine', axis, a * p); a *= 1 - p; }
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
  dy *= 1 - physOf(T, n); const b = T.b[n]; if (!b || !(Math.abs(dy) > 1e-4)) return;
  if (!T.yOn) { T.y0 = b.position.y; T.yOn = true; }
  b.position.y += dy; T.y1 = b.position.y; T.yn = n;
}
// Rapproche l'os n de la rotation locale q (repos, pose voulue) de la part k (0-1) : bras qui balancent moins, genou raide.
export function addBlend(T, n, q, k) {
  k *= 1 - physOf(T, n); const b = T.b[n]; if (!b || !q || !(k > 1e-4)) return;
  if (!T.on.includes(n)) { T.q0[n].copy(b.quaternion); T.on.push(n); }
  b.quaternion.slerp(q, Math.min(1, k)); T.q1[n].copy(b.quaternion);
}
// Déplace l'os n (le bassin) de (x, y, z) m dans le monde : le corps qui passe d'une jambe sur l'autre.
export function addMove(T, n, x, y, z) {
  const f = 1 - physOf(T, n); x *= f; y *= f; z *= f; const b = T.b[n]; if (!b || !(Math.abs(x) + Math.abs(y) + Math.abs(z) > 1e-5)) return;
  if (!T.mOn) { (T.m0 || (T.m0 = new THREE.Vector3())).copy(b.position); T.mOn = true; T.mn = n; }
  b.getWorldPosition(vA).add(vB.set(x, y, z)); b.parent.worldToLocal(vA); b.position.copy(vA); (T.m1 || (T.m1 = new THREE.Vector3())).copy(b.position);
  T.my = (T.my || 0) + y; b.dyA = (b.dyA || 0) + y; // ce que le bassin a perdu en hauteur : foot_plant replie les jambes d'autant (les pieds restent au sol)
}
// Défait les retouches de l'image d'avant (avant le mixer suivant).
export function addUndo(T) {
  if (!T) return;
  for (const n of T.on) { const b = T.b[n]; if (b.quaternion.equals(T.q1[n])) b.quaternion.copy(T.q0[n]); }
  T.on.length = 0;
  if (T.yOn) { const b = T.b[T.yn]; if (b && b.position.y === T.y1) b.position.y = T.y0; T.yOn = false; }
  if (T.mOn) { const b = T.b[T.mn]; if (b && b.position.equals(T.m1)) b.position.copy(T.m0); T.mOn = false; if (b && T.my) { b.dyA -= T.my; T.my = 0; } }
}
