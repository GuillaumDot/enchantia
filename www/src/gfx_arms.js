// www/src/gfx_arms.js — L'arme ou le bouclier en 3D, prêt à tenir (arms_shape.js -> géométrie fondue, couleurs de sommet, mat + métal :
// un ou deux appels de dessin, géométrie partagée par clé). Convention pour le fil « équipement porté » (gfx_carry) : origine = prise
// de la main, +Y vers la pointe ou la tête, +Z = tranchant (hache) ou face avant (bouclier) ; arc : branches sur ±Y, corde côté -Z ;
// arbalète : arbrier sur +Y, arc sur ±X. Une Group neuve par appel (à garder par être ou à cloner).
import * as THREE from '../vendor/three.module.min.js';
import { buildParts } from './gfx_ground_kit.js';
import { armParts } from './arms_shape.js';
import { armOf } from './arms.js';

// THREE.Group de l'arme `key` (falchion_iron, kite_steel…) ; null si ce n'est ni une arme ni un bouclier. userData.arm = fiche arms.js.
export function armMesh(key) {
  const parts = armParts(key); if (!parts || !parts.length) return null;
  const inner = buildParts('arm:' + key, parts), g = new THREE.Group();
  inner.rotation.z = Math.PI / 2; // couchée le long de +X (arms_shape) -> debout le long de +Y, le tranchant reste sur +Z
  g.add(inner); g.name = 'Arm_' + key; g.userData.arm = armOf(key);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}
// Longueur de l'arme en mètres (fiche arms.js), pour placer un fourreau ou une sangle sans mesurer la géométrie.
armMesh.len = (key) => { const a = armOf(key); return a ? a.len || 0 : 0; };
