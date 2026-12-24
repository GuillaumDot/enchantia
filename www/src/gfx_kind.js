// www/src/gfx_kind.js — Ce qui distingue de loin deux bêtes au même corps : le golem porte au dos et au poitrail les cristaux qui le tiennent debout, le
// vampire sa cape au col dressé ; tous deux ont le regard qui luit, la nuit surtout. Posé une fois sur les os du modèle chargé (asset_manifest.upgradeBeast) :
// deux ou trois pièces par bête, géométries et matières partagées, rien par image.
//   dressKind(g, kind) -> nombre de pièces posées (0 : cette bête n'a rien à elle)      g : le groupe skinné de beast_quad.rigBeastGlb, au repos
import * as THREE from '../vendor/three.module.min.js';
import { hash2D } from './state.js';
import { patchDarkDioramaMaterial } from './gfx_materials.js';

const u = (i, k) => (hash2D(i, k, 0x6b1d) >>> 0) / 4294967296, GEO = {}, MAT = {}, _v = new THREE.Vector3();
const mat = (k, make) => MAT[k] || (MAT[k] = make());
const glow = (k, c) => mat(k, () => new THREE.MeshBasicMaterial({ color: c, fog: false })); // un regard se voit à travers la brume et la nuit
const lit = () => mat('cape', () => patchDarkDioramaMaterial(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { rimLight: true }));
const stone = () => mat('crystal', () => patchDarkDioramaMaterial(new THREE.MeshStandardMaterial({ color: 0x3f8fae, emissive: 0x2fb4e0, emissiveIntensity: 0.85, roughness: 0.18, flatShading: true }), { rimLight: true }));

function mergeGeometries(L) { // bout à bout, sans indices (pas de BufferGeometryUtils dans vendor/)
  const A = L.map((g) => g.toNonIndexed()), g = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) { const n = A.reduce((s, a) => s + a.attributes[k].array.length, 0), out = new Float32Array(n); let o = 0; for (const a of A) { out.set(a.attributes[k].array, o); o += a.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(out, 3)); }
  return g;
}
function eyes(x, y, z, r) { const L = [-1, 1].map((s) => new THREE.SphereGeometry(r, 7, 5).scale(1.25, 0.8, 0.7).translate(s * x, y, z)); return mergeGeometries(L); }

// Une grappe d'aiguilles plantées dans la pierre : at = [x, y, z, taille, penchant x, penchant z].
function crystals(at, n) {
  const L = [], q = new THREE.Quaternion(), e = new THREE.Euler();
  at.forEach(([x, y, z, k, ax, az], j) => { for (let i = 0; i < n; i++) { const h = k * (0.55 + u(j * 9 + i, 1) * 0.75), g = new THREE.ConeGeometry(h * 0.2, h, 5, 1).translate(0, h * 0.38, 0); q.setFromEuler(e.set(ax + (u(j * 9 + i, 2) - 0.5) * 1.1, u(i, 3) * 6.28, az + (u(j * 9 + i, 4) - 0.5) * 1.1)); L.push(g.applyQuaternion(q).translate(x + (u(j * 9 + i, 5) - 0.5) * k * 0.6, y, z + (u(j * 9 + i, 6) - 0.5) * k * 0.6)); } });
  return mergeGeometries(L);
}

// La cape : agrafée au col, elle passe la bosse du dos et tombe derrière la redingote, ses bords ramenés vers l'avant ; l'ourlet est en loques,
// la doublure rouge se voit au bord. BACK : [y, z, demi-largeur] du milieu du dos, du haut du col à l'ourlet.
const BACK = [[1.5, 0.05, 0.13], [1.425, 0.03, 0.15], [1.42, -0.08, 0.215], [1.33, -0.2, 0.235], [1.18, -0.3, 0.235], [0.98, -0.41, 0.24], [0.78, -0.49, 0.255], [0.58, -0.54, 0.275], [0.38, -0.58, 0.295], [0.2, -0.62, 0.31]];
function cape() {
  const NU = 10, NV = BACK.length - 1, P = [], C = [], I = [], a = new THREE.Color(0x340a12), b = new THREE.Color(0x8e1820), c = new THREE.Color();
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
    const s = i / NU * 2 - 1, v = j / NV, w = Math.abs(s), [y, z, r] = BACK[j], hem = j === NV || w === 1 && j > 1 ? (u(i * 17 + j, 7) - 0.35) * 0.09 : 0, col = j === 0, sh = Math.max(0, 1 - Math.abs(j - 2) / 2);
    P.push(s * r * (1 - 0.12 * w * w), y + (col ? w * w * 0.03 : -w * w * 0.05 * sh) + (j === NV ? hem : 0), z + w ** 2.2 * (col ? 0.1 : 0.13 + 0.05 * sh) + (j === NV ? 0 : hem * 0.5) - (i % 2 ? 0.02 * v : 0)); // plis creux un rang sur deux
    c.copy(a).lerp(b, Math.max(col ? 1 : 0, j === NV || w === 1 ? 0.85 : v * 0.25)); C.push(c.r, c.g, c.b);
    if (i < NU && j < NV) { const o = j * (NU + 1) + i; I.push(o, o + 1, o + NU + 1, o + 1, o + NU + 2, o + NU + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}

// [nom, os, matière, géométrie] : les cotes sont celles des modèles beast_golem et beast_vampire au repos, avant vers +z.
const KIT = {
  golem: [['Eyes', 'Neck', () => glow('ice', 0x9fe8ff), () => eyes(0.085, 1.67, 1.02, 0.036)], ['Crystals', 'Spine', stone, () => crystals([[0.2, 1.84, 0.02, 0.4, -0.35, -0.4], [-0.22, 1.8, -0.06, 0.36, -0.4, 0.45], [0.02, 1.76, -0.2, 0.5, -0.6, 0], [-0.08, 1.44, -0.46, 0.34, -0.85, 0.1]], 4)]],
  vampire: [['Eyes', 'Neck', () => glow('blood', 0xff3a24), () => eyes(0.031, 1.452, 0.504, 0.0125)], ['Cape', 'Spine', lit, cape]]
};
export function dressKind(g, kind) {
  const K = KIT[kind]; if (!K) return 0; g.updateMatrixWorld(true); let n = 0;
  for (const [name, at, m, make] of K) {
    const b = g.getObjectByName(at), k = kind + name; if (!b) continue; if (!GEO[k]) { GEO[k] = make(); GEO[k].userData.shared = 1; }
    const o = new THREE.Mesh(GEO[k], m()); o.name = 'Kind' + name; o.castShadow = name !== 'Eyes'; g.worldToLocal(b.getWorldPosition(_v)); o.position.copy(_v).negate(); b.add(o); n++; // au repos, un os n'a ni pente ni taille : la pièce garde ses cotes du modèle
  }
  return n;
}
