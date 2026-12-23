// www/src/gfx_caps.js — Les capsules de cloth_caps.js sur les humains riggés proches (rendu). Les rayons sont mesurés une fois par
// tenue (gfx_layers.fitRig -> body.userData.capR) ; ici, chaque image, juste avant le dessin (scene.onBeforeRender : les os du monde
// viennent d'être recalculés), les deux bouts de chaque capsule sont lus sur les os et rangés dans l'uniforme uCap des matériaux du
// corps (gfx_cloth : l'étoffe entrée dans une capsule en ressort). Seuls les corps proches (LOD0, u.lodNear) sont inscrits ; un corps
// qui s'éloigne, se cache ou quitte la scène est éteint (rayons à 0). Aucune allocation par image : tableaux tenus, 9 capsules par
// corps, ~1 µs ; aucun calcul sur le processeur par sommet.
import { ANIM_HOOKS } from './anim_blend.js';
import './gfx_grip.js'; // ses crochets d'abord : les prises ont fini de poser les bras quand on s'inscrit
import { CAPS, CAP_N, capPut } from './cloth_caps.js';

const ON = []; // corps inscrits (racines des LOD0 proches)

function off(b) { // rayons à 0 : plus aucune poussée
  const u = b.userData, U = u.capU; u.capOn = 0; if (U) { for (let j = 0; j < CAP_N; j++) U[j * 8 + 3] = 0; U[CAP_N * 8 + 3] = 0; }
}

function put(b) { // bouts des capsules en monde (rognés), rayons à l'échelle du corps
  const u = b.userData, R = u.capR, e = b.matrixWorld.elements, s = Math.hypot(e[0], e[1], e[2]);
  let U = u.capU;
  if (!U) { U = u.capU = new Float32Array(CAP_N * 8 + 8); for (const m of u.mats || []) if (m.userData.cap) m.userData.cap.value = U; } // le même tableau pour l'étoffe et le métal ; au bout, le plan du sol (ground_guard.js)
  const G = u.gnd, o = CAP_N * 8; if (G && G[3] > 0) { U[o] = G[0]; U[o + 1] = G[1]; U[o + 2] = G[2]; U[o + 3] = G[3]; } else U[o + 3] = 0;
  for (const m of u.mats || []) if (m.userData.capS) m.userData.capS.value = s; // l'écart de repos (_clr) à l'échelle du corps
  const B = u.capB || (u.capB = CAPS.map((c) => [b.getObjectByName(c[0]), b.getObjectByName(c[1])]));
  for (let j = 0; j < CAP_N; j++) {
    const A = B[j][0], Z = B[j][1], c = CAPS[j]; if (!A || !Z || !(R[j * 2] > 0)) { U[j * 8 + 3] = 0; continue; }
    const a = A.matrixWorld.elements, z = Z.matrixWorld.elements, dx = z[12] - a[12], dy = z[13] - a[13], dz = z[14] - a[14];
    capPut(U, j, a[12] + dx * c[2], a[13] + dy * c[2], a[14] + dz * c[2], a[12] + dx * c[3], a[13] + dy * c[3], a[14] + dz * c[3], R[j * 2] * s, R[j * 2 + 1] * s);
  }
  u.capOn = 1;
}

// Par image (scene.onBeforeRender, render3d.js) : les corps inscrits encore affichés reçoivent leurs capsules, les autres s'éteignent. Un
// corps retiré de la scène garde son parent direct : c'est le haut de la chaîne qui dit s'il est là (sinon il restait inscrit pour toujours).
export function capsFrame() {
  for (let i = ON.length - 1; i >= 0; i--) {
    const b = ON[i]; let shown = true, top = b; for (let o = b; o && shown; o = o.parent) { shown = o.visible; top = o; }
    if (shown && top.isScene && b.userData.capNear) put(b); else { off(b); b.userData.capIn = 0; ON[i] = ON[ON.length - 1]; ON.pop(); }
  }
}
capsFrame.one = (b) => { if (b.userData.capR) put(b); }; // outils (tools/pw/clip.mjs) : un corps posé à la main, matrices à jour
capsFrame.list = ON;

// Après toutes les retouches d'os (gfx_grip y compris) : proche -> inscrit ; loin -> éteint tout de suite (LOD qui va changer).
const last = ANIM_HOOKS.rigLast;
ANIM_HOOKS.rigLast = (R, L, u, dt, mesh) => {
  if (last) last(R, L, u, dt, mesh);
  const b = L && L.root, bu = b && b.userData; if (!bu || !bu.capR) return;
  bu.capNear = u.lodNear !== false ? 1 : 0;
  if (bu.capNear && !bu.capIn) { bu.capIn = 1; ON.push(b); } else if (!bu.capNear && bu.capOn) off(b);
};
