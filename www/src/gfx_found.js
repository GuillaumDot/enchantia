// www/src/gfx_found.js — Rendu des fondations de found.js : emprise au sol lue une fois par modèle (le bas des murs, pas
// l'avant-toit), matrice d'instance cisaillée (le rempart suit la pente) et soubassements de pierre d'un bourg en un seul
// InstancedMesh (1 draw call de plus par bourg).
import * as THREE from '../vendor/three.module.min.js';
import { fitOf } from './found.js';

const C = 2, FP = new Map(), FIT = {}, _v = new THREE.Vector3(), _o = new THREE.Object3D(), _h = new THREE.Matrix4(), _s = new THREE.Matrix4();
let BOX = null, STONE = null;

export function footOf(key, root) { // { x0, x1, z0, z1 } en mètres du modèle : sommets à moins de 0,8 m de sa base
  if (FP.has(key)) return FP.get(key);
  root.updateMatrixWorld(true);
  const each = (fn) => root.traverse((o) => { const p = o.isMesh && o.geometry.attributes.position; if (p) for (let i = 0; i < p.count; i++) fn(_v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld)); });
  let y0 = Infinity; each((v) => { if (v.y < y0) y0 = v.y; });
  const f = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity }; let n = 0;
  each((v) => { if (v.y > y0 + 0.8) return; n++; f.x0 = Math.min(f.x0, v.x); f.x1 = Math.max(f.x1, v.x); f.z0 = Math.min(f.z0, v.z); f.z1 = Math.max(f.z1, v.z); });
  const r = n > 2 && f.x1 > f.x0 && f.z1 > f.z0 ? f : null; FP.set(key, r); return r;
}

footOf.known = (key) => FP.get(key) || null; // emprise déjà lue (gfx_heft : un objet poussé se repose comme gfx_town l'a posé)

// Pose chaque entrée {x, y, rot, sx, sz} sur le relief : p.h (base), p.k (pente le long du mur) ; soubassements ajoutés à pl.
footOf.fit = function fitEach(grid, key, fp, list, pl) {
  for (const p of list) {
    if (p.fix) continue; // barque : posée sur l'eau par l'appelant
    fitOf(grid, key, p.x, p.y, p.rot || 0, fp, p.sx || 1, p.sz || p.sx || 1, FIT); p.h = FIT.y; p.k = FIT.k; p.tx = FIT.tx; p.tz = FIT.tz; // posé : couché comme la pente
    if (FIT.pl && pl) pl.push({ x: p.x, y: p.y, rot: p.rot || 0, k: FIT.k, ...FIT.pl });
  }
};

footOf.mat = function matOf(out, p, sx, sy, sz, wm) { // T · R · cisaillement · échelle · nœud du modèle
  _o.position.set(p.x * C, p.h, p.y * C); _o.rotation.set(p.tx || 0, p.rot || 0, p.tz || 0, 'YXZ'); _o.scale.set(1, 1, 1); _o.updateMatrix(); out.copy(_o.matrix);
  if (p.k) out.multiply(_h.set(1, 0, 0, 0, p.k, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)); // y += k · x local : la base suit la pente
  out.multiply(_s.makeScale(sx, sy, sz)); return wm ? out.multiply(wm) : out;
};

footOf.plinths = function plinths(list) { // soubassements : cube unité posé sur sa base, cisaillé comme le mur qu'il porte
  if (!list.length) return null;
  BOX = BOX || new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  STONE = STONE || new THREE.MeshStandardMaterial({ color: 0x4e4941, roughness: 1 });
  const im = new THREE.InstancedMesh(BOX, STONE, list.length), m = new THREE.Matrix4(); im.castShadow = im.receiveShadow = true;
  list.forEach((q, i) => {
    footOf.mat(m, { x: q.x, y: q.y, rot: q.rot, h: 0, k: q.k }, 1, 1, 1, null);
    im.setMatrixAt(i, m.multiply(_s.makeTranslation(q.cx, q.y0, q.cz)).multiply(_h.makeScale(q.w, Math.max(0.05, q.y1 - q.y0), q.d)));
  });
  im.computeBoundingSphere(); return im;
};
