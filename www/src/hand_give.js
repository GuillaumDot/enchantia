// www/src/hand_give.js — L'objet qu'une main tend et que l'autre prend (rendu). Le modèle est celui de l'objet au sol (gfx_gear_show,
// gfx_ground_items, gfx_ground_kit) : une miche, une hachette, un lingot, une fiole ; les pièces passent dans une bourse, ce qui n'a pas
// de modèle dans un paquet ficelé. À la taille d'une main et lisible à la caméra de jeu (un petit objet grossi jusqu'à ×1,4, une matière en
// vrac réduite). Les objets vivent dans la scène, pas dans l'os : rien à rattacher au changement de LOD. Ils sont réutilisés, un par clé et
// par usage simultané : rien ne s'accumule.
//  - handItem(key) : l'objet prêt (Group, origine au creux de la paume) ; handItem.free(o) : le rendre ; handItem.kind(key) : sa forme.
import * as THREE from '../vendor/three.module.min.js';
import { familyOf } from './ground.js';
import { buildParts, HEAPS, TINT } from './gfx_ground_kit.js';
import { itemParts } from './gfx_ground_items.js';
import { gearShow } from './gfx_gear_show.js'; import { gearPack } from './gear_pack.js'; import { itemPack } from './item_pack.js';
import './gfx_grip.js'; // ses crochets de main d'abord : l'objet se pose sur la main finie (duo_fx.js)

export const HAND = Object.freeze({ up: 1.4, small: 0.3, bulk: 0.46, long: 0.7 }); // grossi au plus de `up` pour faire `small` m ; vrac ramené à `bulk` ; au-delà de `long`, tenu par le milieu
const POOL = new Map(), box = new THREE.Box3(), v = new THREE.Vector3(), LEATHER = 0x7c5230, ROPE = 0xd2bc8e;
const PURSE = () => [['sph', LEATHER, 0.17, 0.15, 0.16, 0, 0.075, 0], ['tap', LEATHER, 0.08, 0.05, 0.08, 0, 0.165, 0, Math.PI], ['tor', ROPE, 0.075, 0.075, 0.3, 0, 0.145, 0, Math.PI / 2], ['cyl', TINT.copper, 0.045, 0.01, 0.045, 0.07, 0.1, 0.05, 0.9, 0, 0.3, 1], ['cyl', TINT.gold, 0.045, 0.01, 0.045, -0.02, 0.196, 0.01, 0.2, 0, 0.2, 1]];

handItem.kind = (key) => (/^(copper|coin|coins|silver|gold)$/.test(key) ? 'purse' : familyOf(key) || 'item');
function build(key) {
  const k = handItem.kind(key), g = new THREE.Group();
  const one = { shape: k, key, n: 1, mix: { [key]: 1 } };
  const o = k === 'purse' ? itemPack('purse') || buildParts('hand:purse', PURSE) : k !== 'item' && HEAPS[k] ? itemPack.heap(one) || buildParts('hand:' + key, () => HEAPS[k](one)) : gearShow.group(key, 'ground') || itemPack(key) || buildParts('item:' + key, () => itemParts(key));
  o.updateMatrixWorld(true); box.setFromObject(o); box.getSize(v); const L = Math.max(v.x, v.y, v.z) || 0.3, bulk = k !== 'item' && k !== 'purse';
  const sc = k === 'purse' ? 1 : bulk ? Math.min(1, HAND.bulk / L) : L > HAND.long ? 1 : L > HAND.bulk ? HAND.bulk / L : Math.min(HAND.up, Math.max(1, HAND.small / L));
  o.scale.multiplyScalar(sc); box.getCenter(v); o.position.set(-v.x * sc, L > HAND.long ? -v.y * sc : -box.min.y * sc - 0.02, -v.z * sc); // au creux de la paume ; un long manche, par son milieu
  g.add(o); g.userData = { hand: key, size: L * sc, sc, busy: false, rev: gearPack.rev + ':' + itemPack.rev }; g.traverse((c) => { if (c.isMesh) { c.castShadow = false; c.frustumCulled = false; } });
  return g;
}

export function handItem(key) {
  const k = String(key || 'parcel'), L = POOL.get(k) || (POOL.set(k, []), POOL.get(k));
  for (let i = L.length - 1; i >= 0; i--) if (!L[i].userData.busy && L[i].userData.rev !== gearPack.rev + ':' + itemPack.rev) L.splice(i, 1); // les modèles viennent d'arriver : refait avec eux
  let o = L.find((x) => !x.userData.busy); if (!o) { o = build(k); L.push(o); }
  o.userData.busy = true; o.visible = false; o.scale.setScalar(0.001); return o;
}
handItem.free = (o) => { if (!o) return; o.removeFromParent(); o.visible = false; o.userData.busy = false; };
handItem.stats = () => { let made = 0, busy = 0; for (const L of POOL.values()) for (const o of L) { made++; if (o.userData.busy) busy++; } return { keys: POOL.size, made, busy }; };
