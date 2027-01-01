// www/src/face_bones.js — Le visage sculpté bouge par ses os (corps à 74 os, scripts/beings/human/sculpt/) : la même expression de sept nombres que
// le visage dessiné (face_mood.js) tourne la mâchoire, les paupières et les yeux, et glisse sourcils, lèvres et joues. Un corps sans ces os
// (vu de loin, nourrisson) n'est pas touché : gfx_face.js le dessine. Les clips n'animent pas ces os : rien ne se bat pour eux.
import * as THREE from '../vendor/three.module.min.js';

// degrés ou mètres, à pleine expression
export const FB = Object.freeze({ shut: 38, lift: 9, low: 8, jaw: 15, yaw: 15, pitch: 9, brow: 0.0062, slope: 0.0046, knit: 0.0022, smile: 0.0105, wide: 0.005, cheek: 0.0055, rest: 0.12, lip: 0.0016 });
const NAMES = ['Jaw', 'LipUp', 'LipLow', ...['Eye', 'EyelidUp', 'EyelidLow', 'BrowIn', 'BrowOut', 'Cheek', 'LipCorner'].flatMap((n) => [n + '_L', n + '_R'])];
const D = Math.PI / 180, _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3();

export function faceBones(root) { // os du visage et leur repos, cherchés une fois par corps ; null : visage dessiné
  const u = root.userData; if (u.fb !== undefined) return u.fb; const B = {};
  for (const n of NAMES) { const b = root.getObjectByName(n); if (!b) return (u.fb = null); B[n] = { b, q: b.quaternion.clone(), p: b.position.clone() }; } return (u.fb = B);
}
const spin = (o, x, z = 0) => { o.b.quaternion.copy(o.q).multiply(_q.setFromEuler(_e.set(x * D, 0, z * D))); };
const slide = (o, x, y, z) => { o.b.position.copy(o.p).add(_v.set(x, y, z).applyQuaternion(o.q)); }; // repère de l'os : y vers son bout, z vers le haut

// e : [sourcils, pente, yeux, sourire, mâchoire, teint, travers] ; gx, gy : regard (−1..1)
export function poseFace(root, e, gx = 0, gy = 0) {
  const B = faceBones(root); if (!B) return false;
  const open = Math.max(0, Math.min(1, e[2])), wide = Math.max(0, e[2] - 1), up = Math.max(e[3], 0), anger = Math.max(-e[1], 0);
  for (const [S, s] of [['_L', 1], ['_R', -1]]) {
    const br = e[0] + e[6] * s * 0.55, sm = Math.max(-1, Math.min(1, e[3] + e[6] * s * 0.45 + FB.rest));
    spin(B['EyelidUp' + S], (1 - open) * FB.shut - wide * 2 * FB.lift - gy * 5 * open); spin(B['EyelidLow' + S], Math.min(1, 1 - open + up * 0.45) * FB.low - wide * 4);
    spin(B['Eye' + S], gy * FB.pitch, gx * FB.yaw);
    slide(B['BrowIn' + S], 0, -FB.knit * anger, br * FB.brow + e[1] * FB.slope); slide(B['BrowOut' + S], 0, 0, br * FB.brow - e[1] * FB.slope * 0.8);
    slide(B['LipCorner' + S], -s * FB.wide * Math.max(sm, -0.3), 0, sm * FB.smile); slide(B['Cheek' + S], 0, 0, Math.max(sm, 0) * FB.cheek);
  }
  spin(B.Jaw, Math.max(0, Math.min(1, e[4])) * FB.jaw); slide(B.LipUp, 0, 0, (up * (0.5 + Math.min(1, e[4] * 2)) + anger * 0.6) * FB.lip); return true;
}
