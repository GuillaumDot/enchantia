// www/src/gfx_shadow.js — Ombres portées au juste prix (fluidité, iPhone).
// 1) Three.js dessine toutes les ombres avec UN matériau de profondeur : dès que deux objets voisins ne sont pas de la même sorte (lot
//    instancié, corps à os, pièce rigide, visage à formes), il réévalue son programme, 25 fois par image dans un bourg (un quart du
//    travail d'une image). Ici un matériau par sorte : plus aucune réévaluation, mêmes programmes, mêmes ombres.
// 2) Ce qui colle au corps (barbe, gants, calotte, jambières, gilet) n'ajoute rien à l'ombre du corps qui le porte : l'ombre a 3 cm par
//    point, ces pièces dépassent la peau de moins de 5 cm (mesuré sur les modèles). Elles reçoivent l'ombre et n'en jettent plus.
// 3) Une maison a une pièce par matière (enduit, bois, pierre, tuile) ; son ombre n'en a pas besoin : shadowMerge les fond en une seule
//    forme, dessinée une fois, sur un calque que seule la passe d'ombre regarde.
import * as THREE from '../vendor/three.module.min.js';
import { sendBones } from './gfx_send.js';

export const SHADOW_ONLY = 1 << 7; // calque des formes fondues
const KINDS = new Map(), NONE = { get: () => null, set() {}, configurable: true };
const THIN = /^hm_(bascinet|beard_\w+|cap|circlet|coif|fur|gloves|greaves|hair_bun|hair_short|hair_crop|hair_thin|pauldrons_\w+|skullcap|vest|biggin|tuque|doublet)$/;
export const thinPiece = (key) => THIN.test(key);

const cut = (m) => m.alphaTest > 0 || m.displacementMap; // découpé ou déplacé : three garde son propre chemin (une copie par matériau)
export function shadowKind(o) { // sorte d'un objet pour l'ombre : tout ce qui change le programme de profondeur, et rien d'autre ; -1 = chemin de three
  const m = o.material, g = o.geometry; if (!m || !g || o.isBatchedMesh || o.morphTexture || (Array.isArray(m) ? m.some(cut) : cut(m))) return -1;
  const A = g.morphAttributes, p = A.position || A.normal || A.color;
  return (o.isInstancedMesh ? (o.instanceColor ? 3 : 1) : 0) + (o.isSkinnedMesh ? 4 : 0) + (A.position ? 8 : 0) + (A.normal ? 16 : 0) + (A.color ? 32 : 0) + (p ? p.length * 64 : 0);
}
function depthOf(k) {
  let m = KINDS.get(k); if (m) return m;
  m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.BackSide }); m.name = 'ombre_' + k; // face arrière : ce que la passe d'ombre demande presque toujours, donc le programme préparé par shadowMerge.warm
  Object.defineProperty(m, 'map', NONE); Object.defineProperty(m, 'alphaMap', NONE); // three y recopie la texture de l'objet : inutile sans découpe
  KINDS.set(k, m); return m;
}

export function installShadowKinds(renderer) { // tout Mesh sans matériau de profondeur à lui reçoit celui de sa sorte ; la passe d'ombre voit aussi son calque
  const R = renderer.shadowMap, draw = R.render, P = THREE.Mesh.prototype; sendBones.install(renderer);
  R.render = (lights, scene, cam) => { sendBones.flush(renderer); const m = cam.layers.mask; cam.layers.mask = m | SHADOW_ONLY; draw.call(R, lights, scene, cam); cam.layers.mask = m; };
  if (Object.getOwnPropertyDescriptor(P, 'customDepthMaterial')) return;
  Object.defineProperty(P, 'customDepthMaterial', { configurable: true,
    get() { const k = shadowKind(this); return k < 0 ? undefined : depthOf(k); },
    set(v) { Object.defineProperty(this, 'customDepthMaterial', { value: v, writable: true, configurable: true, enumerable: true }); } });
}

const FUSED = new WeakMap(), _v = new THREE.Vector3(), SIDES = [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide];
const fusable = (o) => !Array.isArray(o.material) && !cut(o.material) && !o.isSkinnedMesh && !o.morphTargetInfluences && o.visible;
export function shadowMerge(root, ms) { // pièces opaques d'un modèle (repère du modèle) -> ses formes d'ombre, une par sens de face ; celles qui ne se fondent pas gardent leur ombre
  let out = FUSED.get(root); if (out) return out;
  FUSED.set(root, out = { fused: [], own: new Set(ms) });
  for (const side of SIDES) {
    const L = ms.filter((o) => fusable(o) && (o.material.shadowSide ?? o.material.side) === side); if (L.length < 2) continue;
    let nv = 0, ni = 0; for (const o of L) { const g = o.geometry; nv += g.attributes.position.count; ni += (g.index || g.attributes.position).count; }
    const pos = new Float32Array(nv * 3), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let v = 0, i = 0;
    for (const o of L) {
      const g = o.geometry, p = g.attributes.position, x = g.index, flip = o.matrixWorld.determinant() < 0;
      for (let k = 0; k < p.count; k++) _v.fromBufferAttribute(p, k).applyMatrix4(o.matrixWorld).toArray(pos, (v + k) * 3);
      const n = x ? x.count : p.count; for (let k = 0; k < n; k++) { const q = flip ? k - (k % 3) + 2 - (k % 3) : k; idx[i + k] = v + (x ? x.getX(q) : q); }
      v += p.count; i += n; out.own.delete(o);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.Mesh(g, new THREE.MeshDepthMaterial({ side, depthPacking: THREE.RGBADepthPacking })); m.name = 'ombre'; m.layers.mask = SHADOW_ONLY; out.fused.push(m);
  }
  return out;
}
const FACE = [THREE.BackSide, THREE.FrontSide, THREE.DoubleSide]; // la face d'ombre que three tire de la face dessinée
const RT = {}; // tampon d'un point : la passe d'ombre dessine dans une texture, et cela aussi fait partie du programme
shadowMerge.warm = (renderer, scene, cam) => { // compile d'avance le programme d'ombre de chaque sorte d'objet présente
  const seen = new Set(), old = renderer.getRenderTarget(), fog = scene.fog; scene.fog = null; // la passe d'ombre n'a pas de brouillard
  renderer.setRenderTarget(RT.t || (RT.t = new THREE.WebGLRenderTarget(1, 1)));
  scene.traverse((o) => {
    if (!o.isMesh || !o.castShadow || o.children.length) return; const k = shadowKind(o); if (k < 0) return;
    const m = o.material, d = depthOf(k), side = m.shadowSide ?? FACE[m.side], id = k + '/' + side; if (seen.has(id)) return; seen.add(id);
    const was = d.side; d.side = side; o.material = d; renderer.compile(o, cam, scene); o.material = m; d.side = was;
  });
  scene.fog = fog; renderer.setRenderTarget(old); return seen.size;
};
