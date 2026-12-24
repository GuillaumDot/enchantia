// www/src/gfx_flora_bake.js — Cuisson de la végétation pour gfx_flora : fusion des maillages en 1 géométrie (+ UV),
// replis procéduraux, et chargement des espèces « à cartes » Grok (Bloc 4) : tronc opaque + cartes de feuilles (atlas partagé).
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { patchDarkDioramaMaterial } from './gfx_materials.js';

const _v = new THREE.Vector3(), _nm = new THREE.Matrix3(), _w = new THREE.Color(1, 1, 1), DARK = 0.55; // recette Dark Diorama : couleur x0.55
const cards = new Map(); let loader = null, atlas = null;

// filter(o) : ne garde que certains maillages (cartes = maillages texturés, tronc = le reste). k : facteur de couleur.
export function bake(root, upNormals, filter, k = 1) {
  root.updateMatrixWorld(true);
  const P = [], N = [], C = [], U = [], I = [], S = []; let base = 0; // S : atlas du décor (_SURF), 0 = rien
  root.traverse((o) => {
    if (!o.isMesh || (filter && !filter(o))) return;
    const g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, col = g.attributes.color, uv = g.attributes.uv, sf = g.attributes._surf;
    const mc = (Array.isArray(o.material) ? o.material[0] : o.material).color || _w;
    _nm.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < pos.count; i++) {
      _v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); P.push(_v.x, _v.y, _v.z);
      if (upNormals || !nor) N.push(0, 1, 0); else { _v.fromBufferAttribute(nor, i).applyMatrix3(_nm).normalize(); N.push(_v.x, _v.y, _v.z); }
      if (col) C.push(k * mc.r * col.getX(i), k * mc.g * col.getY(i), k * mc.b * col.getZ(i)); else C.push(k * mc.r, k * mc.g, k * mc.b);
      if (uv) U.push(uv.getX(i), uv.getY(i)); else U.push(0, 0);
      if (sf) S.push(sf.getX(i), sf.getY(i), sf.getZ(i), sf.getW(i)); else S.push(0, 0, 0, 0);
    }
    if (g.index) for (let j = 0; j < g.index.count; j++) I.push(g.index.getX(j) + base);
    else for (let j = 0; j < pos.count; j++) I.push(j + base);
    base += pos.count;
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); out.setAttribute('_surf', new THREE.Uint16BufferAttribute(S, 4));
  out.setIndex(base > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1));
  out.computeBoundingSphere();
  return out;
}

function blades(grp, n, w, h, bend, hex, spread) { // touffe : lames dégradées (pied sombre -> pointe claire), courbées
  const m = new THREE.MeshBasicMaterial({ color: hex });
  for (let i = 0; i < n; i++) {
    const g = new THREE.PlaneGeometry(w, h, 1, 2).translate(0, h / 2, 0), p = g.attributes.position, c = [];
    for (let j = 0; j < p.count; j++) { const t = p.getY(j) / h; p.setZ(j, t * t * bend); p.setX(j, p.getX(j) * (1 - t * 0.85)); c.push(0.62 + t * 0.5, 0.66 + t * 0.5, 0.6 + t * 0.35); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    const o = new THREE.Mesh(g, m); o.rotation.y = i * 2.4; o.position.set(Math.cos(i * 2.4) * spread * (i % 2 ? 1 : 0.5), 0, Math.sin(i * 2.4) * spread * (i % 2 ? 0.5 : 1)); grp.add(o);
  }
  return grp;
}

export function proc(name) { // replis procéduraux (pas de .glb, ou .glb pas encore arrivé)
  const g = new THREE.Group(), M = (hex) => new THREE.MeshBasicMaterial({ color: hex });
  if (name === 'grass') blades(g, 10, 0.09, 0.5, 0.16, 0xffffff, 0.3);
  else if (name === 'fern' || name === 'tuft') blades(g, 8, 0.22, 0.85, 0.45, 0x4a7034, 0.03);
  else if (name === 'flower') for (let i = 0; i < 6; i++) { const o = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), M(0xffffff)); o.position.set(Math.cos(i * 2.4) * 0.18 * (1 + (i & 1)), 0.26 + (i % 3) * 0.07, Math.sin(i * 2.4) * 0.18 * (1 + (i & 1))); o.scale.y = 0.55; g.add(o); }
  else if (name === 'bush') for (let i = 0; i < 4; i++) { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42 - i * 0.04, 0), M(i & 1 ? 0x34482a : 0x3e5530)); o.position.set((i % 2 - 0.5) * 0.5, 0.3 + (i >> 1) * 0.22, ((i >> 1) - 0.5) * 0.4); o.scale.y = 0.8; g.add(o); }
  else if (name === 'lily' || name === 'lilyp') for (let i = 0; i < 3; i++) { const o = new THREE.Mesh(new THREE.CircleGeometry(0.22 - i * 0.05, 9, 0.5, 5.6).rotateX(-Math.PI / 2), M(i & 1 ? 0x56723a : 0x4c6a34)); o.position.set((i - 1) * 0.3, i * 0.004, ((i * 7) % 3 - 1) * 0.22); o.rotation.y = i * 2.1; g.add(o); } // feuilles de nénuphar (encoche)
  else if (name === 'brush' || name === 'reedbank') for (let i = 0; i < 7; i++) { const o = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.03, 0.9, 3).translate(0, 0.45, 0), M(0x3a2c1e)); o.rotation.set(0, i * 0.9, 0.35 + (i % 3) * 0.2, 'YXZ'); g.add(o); }
  else if (name === 'tree') { // feuillu de repli : fût + 3 masses
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 2.6, 5).translate(0, 1.3, 0), M(0x4a3a2a)));
    for (let i = 0; i < 3; i++) { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(1.3 - i * 0.2, 0), M(i & 1 ? 0x3e5a2c : 0x4a6634)); o.position.set((i - 1) * 0.6, 3 + (i & 1) * 0.6, (i % 2) * 0.4 - 0.2); g.add(o); }
  } else for (let i = 0; i < 3; i++) { const o = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16 - i * 0.03, 0), M(0x5e5a52)); o.position.set((i - 1) * 0.22, 0.05, (i % 2) * 0.15); o.scale.y = 0.6; g.add(o); }
  return g;
}

function leafAtlas() { // un seul THREE.Texture pour toutes les espèces (GLTFLoader en créerait un par .glb)
  if (atlas) return atlas;
  atlas = new THREE.Texture(); atlas.flipY = false; atlas.colorSpace = THREE.SRGBColorSpace; // convention glTF
  atlas.wrapS = atlas.wrapT = THREE.ClampToEdgeWrapping; atlas.anisotropy = 4;
  if (typeof Image !== 'undefined') { const img = new Image(); img.onload = () => { atlas.image = img; atlas.needsUpdate = true; }; img.src = './textures/veg_leaf_atlas.webp'; }
  return atlas;
}

// Matériau d'un calque : cartes = atlas + alphaTest + double face (alphaMode MASK) ; sinon opaque à couleurs de sommets.
export function floraMaterial(cardsOn, side, sway, dither) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.02, side });
  if (cardsOn) { m.map = leafAtlas(); m.alphaTest = 0.5; m.transparent = false; m.side = THREE.DoubleSide; }
  return patchDarkDioramaMaterial(m, { sway: !!sway, dither: !!dither, decor: !cardsOn });
}

// Espèce à cartes : { trunk, leaves } (géométries, null si absent) une fois le .glb arrivé ; null tant qu'il charge ou s'il manque.
export function loadCards(key) {
  if (cards.has(key)) return cards.get(key).v;
  const e = { v: null }; cards.set(key, e);
  if (typeof document === 'undefined') return null;
  if (!loader) loader = new GLTFLoader();
  loader.load(`./models/${key}.glb`, (g) => {
    const isCard = (o) => !!(o.material && o.material.map), has = { c: 0, t: 0 };
    g.scene.traverse((o) => { if (o.isMesh) { if (isCard(o)) has.c++; else has.t++; } });
    e.v = { trunk: has.t ? bake(g.scene, false, (o) => !isCard(o), DARK) : null, leaves: has.c ? bake(g.scene, false, isCard, DARK) : null };
    g.scene.traverse((o) => { if (o.isMesh && o.material && o.material.map) o.material.map.dispose(); }); // textures propres au .glb : inutiles
  }, undefined, () => { e.v = { failed: true }; }); // repli silencieux : le procédural reste
  return null;
}
