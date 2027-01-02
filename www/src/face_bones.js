// www/src/face_bones.js — Le visage sculpté bouge par ses os (corps à 74 os, scripts/beings/human/sculpt/) : la même expression de sept nombres que
// le visage dessiné (face_mood.js) tourne la mâchoire, les paupières et les yeux, et glisse sourcils, lèvres et joues. Un corps sans ces os
// (vu de loin, nourrisson) n'est pas touché : gfx_face.js le dessine. Les clips n'animent pas ces os : rien ne se bat pour eux.
import * as THREE from '../vendor/three.module.min.js';

// degrés ou mètres, à pleine expression
export const FB = Object.freeze({ shut: 38, lift: 9, low: 8, jaw: 15, yaw: 15, pitch: 9, brow: 0.0062, slope: 0.0046, knit: 0.0022, smile: 0.0078, wide: 0.0062, cheek: 0.0055, rest: 0.12, lip: 0.0016 });
const NAMES = ['Jaw', 'LipUp', 'LipLow', ...['Eye', 'EyelidUp', 'EyelidLow', 'BrowIn', 'BrowOut', 'Cheek', 'LipCorner'].flatMap((n) => [n + '_L', n + '_R'])];
const TURN = ['Jaw', 'Eye_L', 'Eye_R', 'EyelidUp_L', 'EyelidUp_R', 'EyelidLow_L', 'EyelidLow_R'], D = Math.PI / 180, _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3();

export function faceBones(root) { // os du visage et leur repos, cherchés une fois par corps ; null : visage dessiné
  const u = root.userData; if (u.fb !== undefined) return u.fb; const B = {};
  for (const n of NAMES) { const b = root.getObjectByName(n); if (!b) return (u.fb = null); B[n] = { b, q: b.quaternion.clone(), p: b.position.clone() }; } return (u.fb = B);
}
// Un vieux tient la tête en avant par une forme du corps (Old), pas par l'os : sa paupière, son œil et sa mâchoire tournent autour de leur place à elles, décalée d'autant (s, en mètres, gfx_cloth_tex.setFace), sinon l'œil se ferme au moindre pli.
function aged(root, B) { const u = root.userData, f = u.mats && u.mats[0] && u.mats[0].userData.fo, s = f && f.value; if (!s || (u.fbAt && u.fbAt.equals(s)) || (!u.fbAt && !s.lengthSq())) return; let m = null; root.traverse((o) => { if (!m && o.isSkinnedMesh && o.skeleton.bones.includes(B.Jaw.b)) m = o; }); if (!m) return;
  for (const n of TURN) { const o = B[n], e = new THREE.Matrix3().setFromMatrix4(m.skeleton.boneInverses[m.skeleton.bones.indexOf(o.b)]); o.h = s.lengthSq() ? s.clone().applyMatrix3(e).multiply(o.b.scale) : null; if (!o.h) o.b.position.copy(o.p); } u.fbAt = s.clone(); }
const spin = (o, x, z = 0) => { o.b.quaternion.copy(o.q).multiply(_q.setFromEuler(_e.set(x * D, 0, z * D))); if (o.h) o.b.position.copy(o.p).add(_v.copy(o.h).applyQuaternion(o.q)).sub(_v.copy(o.h).applyQuaternion(o.b.quaternion)); };
const slide = (o, x, y, z) => { o.b.position.copy(o.p).add(_v.set(x, y, z).applyQuaternion(o.q)); }; // repère de l'os : y vers son bout, z vers le haut

// e : [sourcils, pente, yeux, sourire, mâchoire, teint, travers] ; gx, gy : regard (−1..1)
export function poseFace(root, e, gx = 0, gy = 0) {
  const B = faceBones(root); if (!B) return false; aged(root, B);
  const open = Math.max(0, Math.min(1, e[2])), shut = (1 - open) * Math.sqrt(1 - open), wide = Math.max(0, e[2] - 1), up = Math.max(e[3], 0), anger = Math.max(-e[1], 0);
  for (const [S, s] of [['_L', 1], ['_R', -1]]) {
    const br = e[0] + e[6] * s * 0.55, sm = Math.max(-1, Math.min(1, e[3] + e[6] * s * 0.45 + FB.rest));
    spin(B['EyelidUp' + S], shut * FB.shut - wide * 2 * FB.lift - gy * 5 * open); spin(B['EyelidLow' + S], Math.min(1, shut + up * 0.45) * FB.low - wide * 4);
    spin(B['Eye' + S], gy * FB.pitch, gx * FB.yaw);
    slide(B['BrowIn' + S], 0, -FB.knit * anger, br * FB.brow + e[1] * FB.slope); slide(B['BrowOut' + S], 0, 0, br * FB.brow - e[1] * FB.slope * 0.8);
    slide(B['LipCorner' + S], -s * FB.wide * Math.max(sm, -0.3), 0, sm * FB.smile); slide(B['Cheek' + S], 0, 0, Math.max(sm, 0) * FB.cheek);
  }
  spin(B.Jaw, Math.max(0, Math.min(1, e[4])) * FB.jaw); slide(B.LipUp, 0, 0, (up * (0.5 + Math.min(1, e[4] * 2)) + anger * 0.6) * FB.lip); return true;
}
