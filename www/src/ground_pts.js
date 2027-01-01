// www/src/ground_pts.js — Points d'appui lus sur le vrai modèle 3D (ground_guard.js) : pour la main, le pied et la tête, les sommets de
// toutes les pièces habillées (peau, bottes, gants, cheveux) qui suivent cet os seul (poids >= 0,9), ramenés dans le repère de l'os à la
// pose de liaison (boneInverse x bindMatrix x position), et réduits aux plus saillants dans 26 directions (axes, arêtes, diagonales du cube). Les doigts
// repliés, la semelle d'une botte, des cheveux longs : ce qui touche le sol en premier est un vrai sommet, pas une boule devinée. Calculé
// une fois par tenue (body.userData.fitKey, gfx_layers.js), gardé pour tous les corps qui la portent.
import * as THREE from '../vendor/three.module.min.js';
import { zoneOfBone } from './gfx_marks.js';

export const GPTS = Object.freeze({ bones: ['Hand_L', 'Hand_R', 'Foot_L', 'Foot_R', 'Head'], w: 0.9, max: 2400, keep: 64 }); // os lus ; poids d'un sommet rigide ; sommets lus par pièce au plus ; tenues gardées
const DIRS = []; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) DIRS.push(new THREE.Vector3(x, y, z).normalize());
const CACHE = new Map(), v = new THREE.Vector3(), M = new THREE.Matrix4();

// root : racine du corps riggé. Rend { Hand_L: Float32Array(3 n), ... } (repère local de l'os, unités du modèle) ; os sans sommet : absent.
export function contactPts(root) {
  const key = root.userData && root.userData.fitKey;
  if (key && CACHE.has(key)) return CACHE.get(key);
  const best = {}; // os -> [score par direction, point]
  root.traverse((m) => {
    if (!m.isSkinnedMesh || !m.skeleton || m.userData.fused) return; // corps fondu (rig_fuse.js) : ses morceaux suffisent
    const g = m.geometry, P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight; if (!P || !SI || !SW) return;
    const idx = GPTS.bones.map((n) => m.skeleton.bones.findIndex((b) => b.name === n)), of = m.skeleton.bones.map((b) => GPTS.bones.indexOf(zoneOfBone.host(b))), W = [0, 0, 0, 0, 0], st = Math.max(1, Math.ceil(P.count / GPTS.max));
    if (idx.every((i) => i < 0)) return;
    for (let k = 0; k < P.count; k += st) {
      W.fill(0); for (let c = 0; c < 4; c++) { const j = of[SI.getComponent(k, c)]; if (j >= 0) W[j] += SW.getComponent(k, c); } // doigts et orteils comptent pour leur main, leur pied
      const j = W.findIndex((w) => w >= GPTS.w), bi = j < 0 ? -1 : idx[j]; if (bi < 0) continue;
      const n = GPTS.bones[j], B = best[n] || (best[n] = DIRS.map(() => [-Infinity, null]));
      v.fromBufferAttribute(P, k).applyMatrix4(M.multiplyMatrices(m.skeleton.boneInverses[bi], m.bindMatrix));
      for (let d = 0; d < DIRS.length; d++) { const sc = v.dot(DIRS[d]); if (sc > B[d][0]) { B[d][0] = sc; B[d][1] = v.clone(); } }
    }
  });
  const out = {};
  for (const n in best) { const pts = []; for (const [, p] of best[n]) if (p && !pts.some((q) => q.distanceToSquared(p) < 1e-6)) pts.push(p); out[n] = Float32Array.from(pts.flatMap((p) => [p.x, p.y, p.z])); }
  if (key) { if (CACHE.size >= GPTS.keep) CACHE.delete(CACHE.keys().next().value); CACHE.set(key, out); }
  return out;
}
