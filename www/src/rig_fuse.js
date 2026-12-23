// www/src/rig_fuse.js — Le corps d'un humain en un seul dessin (fluidité, iPhone).
// Un corps .glb a six morceaux (tête, torse, bras, jambes) de même matière et de mêmes os : six dessins par passe, et deux passes (scène,
// ombres). Ici ils sont mis bout à bout dans « Mesh_Corps », et les six sont masqués ; ils restent là pour tout ce qui les cherche par leur
// nom (couches d'habits, visage, membres). Les morphs sont déjà figés dans les positions (gfx_layers.js). Un membre perdu : Mesh_Corps s'efface et les morceaux reviennent, moins celui qui manque.
import * as THREE from '../vendor/three.module.min.js';

const PARTS = ['Mesh_Torso', 'Mesh_Head', 'Mesh_ArmL', 'Mesh_ArmR', 'Mesh_LegL', 'Mesh_LegR'], BASE = new WeakMap(); // géométries d'origine d'un modèle -> formes fondues
const origin = (g) => (g.userData && g.userData.fit0) || g; // avant le rangement des couches (gfx_layers.js), qui ne change que les positions

function joinAttr(L) { // attributs de même nature mis bout à bout ; null s'ils diffèrent
  const a = L[0]; if (L.some((b) => !b || b.isInterleavedBufferAttribute || b.itemSize !== a.itemSize || b.normalized !== a.normalized || b.array.constructor !== a.array.constructor)) return null;
  const out = new a.array.constructor(L.reduce((n, b) => n + b.count * b.itemSize, 0)); let i = 0;
  for (const b of L) { out.set(b.count * b.itemSize === b.array.length ? b.array : b.array.subarray(0, b.count * b.itemSize), i); i += b.count * b.itemSize; }
  return new THREE.BufferAttribute(out, a.itemSize, a.normalized);
}

function baseOf(L) { // forme fondue des géométries d'origine : tout sauf les positions sert à toutes les tenues
  let B = BASE.get(L[0]); if (B !== undefined) return B; BASE.set(L[0], null);
  const g = new THREE.BufferGeometry(), names = Object.keys(L[0].attributes);
  for (const k of names) { const a = joinAttr(L.map((q) => q.attributes[k])); if (!a) return null; g.setAttribute(k, a); }
  if (L.some((q) => !q.index || Object.keys(q.attributes).length !== names.length)) return null;
  const idx = []; let v = 0; for (const q of L) { for (let i = 0; i < q.index.count; i++) idx.push(v + q.index.getX(i)); v += q.attributes.position.count; }
  g.setIndex(idx); BASE.set(L[0], B = { g }); return B;
}

function shapeOf(P) { // forme du corps tel qu'il est rangé sous ses habits : une par tenue, rendue avec elle (gfx_layers.js, .fz)
  const G = P.map((o) => o.geometry), B = baseOf(G.map(origin)), own = G.find((g) => g !== origin(g)); if (!B) return null;
  if (!own) return B.g;
  const key = G.map((g) => g.id).join(), u = own.userData; if (u.fz && u.fz.userData.key === key) return u.fz;
  const pos = joinAttr(G.map((g) => g.attributes.position)); if (!pos) return null;
  const f = new THREE.BufferGeometry(); f.index = B.g.index; for (const k in B.g.attributes) f.setAttribute(k, k === 'position' ? pos : B.g.attributes[k]);
  f.userData = { base: B.g, key }; let o = 0; // les morceaux masqués relisent leurs positions dans celles du corps fondu : une seule copie
  for (const g of G) { const n = g.attributes.position.count * 3; if (g !== origin(g) && g.attributes.position !== origin(g).attributes.position) g.setAttribute('position', new THREE.BufferAttribute(pos.array.subarray(o, o + n), 3)); o += n; }
  return (u.fz = f);
}

export function fuseBody(body) { // fond (ou refond après un rhabillage) le corps ; rend le maillage, ou null si les morceaux ne s'y prêtent pas
  const P = PARTS.map((n) => body.getObjectByName(n)), T = P[0], u = body.userData; let m = u.fused || null;
  if (P.some((o) => !o || !o.isSkinnedMesh || o.material !== T.material || o.skeleton !== T.skeleton)) return null;
  const g = shapeOf(P); if (!g) return null;
  if (!m) {
    m = u.fused = new THREE.SkinnedMesh(g, T.material); m.name = 'Mesh_Corps'; m.userData.fused = 1; m.castShadow = m.receiveShadow = true; m.boundingSphere = T.boundingSphere; m.layers.mask = T.layers.mask;
    m.morphTargetDictionary = T.morphTargetDictionary; m.morphTargetInfluences = T.morphTargetInfluences; T.parent.add(m);
  }
  m.geometry = g; m.material = T.material; m.bind(T.skeleton, T.bindMatrix); fuseBody.split(body, u.lost | 0);
  return m;
}
fuseBody.split = (body, lost) => { // lost : bits des membres perdus (ArmL, ArmR, LegL, LegR) ; entier : un seul dessin
  const m = body.userData.fused; body.userData.lost = lost; if (!m) return;
  m.visible = !lost; PARTS.forEach((n, i) => { const o = body.getObjectByName(n); if (o) o.visible = !!lost && !(i > 1 && (lost >> (i - 2)) & 1); });
};
