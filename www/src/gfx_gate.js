// www/src/gfx_gate.js — Portails des enceintes (Three) : deux battants de chêne ferré qui pivotent vers l'intérieur du bourg, comme
// ceux d'un château, la barre posée de ce côté quand la porte est close, la herse dans sa rainure côté dehors. Le battant peint dans le
// modèle castle_gate_z5 (toujours fermé : le héros passait au travers) est masqué, y compris quand le .glb arrive après coup.
// 3 maillages de plus par portail, partagés par tous (géométries et matériaux créés une fois).
import * as THREE from '../vendor/three.module.min.js';
import { isOpen } from './doors.js';
import { resolveSoundAsset } from './native_bridge.js';

const C = 2, DOOR_W = 1.64, DOOR_H = 2.8, DEPTH = 0.62, OPEN_A = 1.62; // ouverture du modèle (m, avant échelle), battants à 0,62 m vers l'intérieur, ~93°
const BAKED = /gate_wood|iron_band/; // battant et ferrures peints dans castle_gate_z5 ; repli procédural : boîte nommée 'gate'
let G = null;
function kit() { // un battant 1 x 1 x 1 (mis à l'échelle), la barre, deux matériaux sombres
  if (G) return G;
  const wood = new THREE.MeshStandardMaterial({ color: 0x3d2b1c, roughness: 0.92, metalness: 0 }), iron = new THREE.MeshStandardMaterial({ color: 0x2e2c29, roughness: 0.6, metalness: 0.5 });
  const leaf = new THREE.BoxGeometry(1, 1, 1); leaf.translate(0.5, 0.5, 0); // pivot sur le gond (x = 0), pied au sol
  const bar = new THREE.BoxGeometry(1, 1, 1); bar.translate(0, 0.5, 0);
  return (G = { wood, iron, leaf, bar });
}

// Habille le portail g (gfx_town) : a = castle_gate_z5, b = herse. Retourne le groupe des battants (à ajouter aux pièces du bourg).
export function dressGate(ctx, a, b, g, sx, sy) {
  const K = kit(), w = DOOR_W * sx / 2, h = DOOR_H * sy, phi = Math.atan2(-Math.cos(g.a), -Math.sin(g.a)); // x local = le long du mur, z local = vers le bourg
  const grp = new THREE.Group(); grp.position.set(g.x * C, a ? a.position.y : 0, g.y * C); grp.rotation.y = phi;
  const L = [];
  for (const sd of [-1, 1]) {
    const pv = new THREE.Group(); pv.position.set(sd * w, 0, DEPTH);
    const m = new THREE.Mesh(K.leaf, K.wood); m.scale.set(-sd * w * 0.99, h, 0.14); m.castShadow = true; pv.add(m); grp.add(pv); L.push(pv); // le battant gauche s'étend vers +x, le droit vers -x
  }
  const bar = new THREE.Mesh(K.bar, K.iron); bar.scale.set(w * 2.3, 0.16, 0.16); bar.position.set(0, h * 0.45, DEPTH + 0.16); grp.add(bar);
  grp.userData = { town: 1, vr: 0 }; ctx.scene.add(grp);
  if (b) { b.position.x += Math.cos(g.a) * 0.45; b.position.z += Math.sin(g.a) * 0.45; } // herse dans sa rainure, côté dehors (m)
  return { grp, L, bar, f: 0 };
}

stepGates.broke = null; // f(s, porte) : 1 si elle a cédé au bélier (gfx_ost.js)
function hideBaked(a) { // le modèle peut être remplacé à l'arrivée du .glb : on recommence quand ses enfants changent
  const n = a.children.length + (a.children[0] ? a.children[0].id : 0); if (a.userData.gk === n) return;
  a.userData.gk = n;
  a.traverse((o) => { if (o.isMesh && (BAKED.test((o.material && o.material.name) || '') || o.name === 'gate')) o.visible = false; });
}

const linked = (o, a) => { for (; o; o = o.parent) if (o === a) return true; return false; };
// Par frame : battants (vers l'intérieur), barre (posée quand c'est clos), herse ; grincement à portée d'oreille.
export function stepGates(ctx, s, dt, px, py) {
  for (const q of ctx.gateProps || []) {
    if (!q.g) { hideBaked(q.d); continue; } // porte de château, sans herse ni horaire (gfx_town.openWay)
    const on = isOpen(s, 'g' + q.g.id), near = Math.abs(q.g.x - px) < 14 && Math.abs(q.g.y - py) < 14;
    if (q.on !== undefined && q.on !== on && near) resolveSoundAsset('door_creak')();
    q.on = on;
    if (!linked(q.pv, q.a)) q.pv = q.a.getObjectByName('Pivot_Lift') || q.a.children[0]; // le .glb remplace le modèle provisoire : l'ancien pivot ne tient plus rien
    const pv = q.pv;
    if (pv) pv.position.y += ((on ? 2.25 : 0) - pv.position.y) * Math.min(1, dt * (on ? 2.2 : 3.5));
    if (q.d) hideBaked(q.d);
    const D = q.dr; if (!D) continue;
    D.f += ((on ? 1 : 0) - D.f) * Math.min(1, dt * (on ? 1.6 : 2.4));
    D.L[0].rotation.y = -OPEN_A * D.f; D.L[1].rotation.y = OPEN_A * D.f; // les deux battants s'ouvrent vers le bourg
    const br = stepGates.broke ? stepGates.broke(s, q.g) : 0; if (D.sh > 0) { D.sh = Math.max(0, D.sh - dt * 3); const k = Math.sin(D.sh * 25) * 0.05 * D.sh; D.L[0].rotation.y -= k; D.L[1].rotation.y += k; } // le bélier la secoue (ost_fx.js)
    D.br = (D.br || 0) + (br - (D.br || 0)) * Math.min(1, dt * 5); D.L[0].rotation.z = D.br * 0.1; D.L[1].rotation.x = D.br * 1.42; if (D.br > 0.01) D.L[1].rotation.y = OPEN_A * D.f * (1 - D.br); // enfoncée : un battant à terre, l'autre pend
    D.bar.visible = D.f < 0.04 && !br;
  }
}
