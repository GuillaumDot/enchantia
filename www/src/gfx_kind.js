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

// La cape : du col à la croupe, elle épouse le dos et tombe des deux côtés ; l'ourlet est en loques, la doublure rouge se voit au bord.
function cape() {
  const NU = 10, NV = 9, P = [], C = [], I = [], a = new THREE.Color(0x340a12), b = new THREE.Color(0x8e1820), c = new THREE.Color();
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
    const s = i / NU * 2 - 1, v = j / NV, w = Math.abs(s), hem = j === NV || w === 1 ? (u(i * 17 + j, 7) - 0.35) * 0.13 : 0, col = j === 0 ? 1 : 0;
    P.push(s * (0.13 + v * 0.17 + w * 0.05) * (col ? 1.35 : 1), 0.985 - v * 0.05 - v ** 3 * 0.34 - w ** 1.7 * (0.2 + 0.3 * v) + (col ? 0.17 * (0.75 + w * 0.5) : 0) + hem * 0.7, 0.43 - v * 1.18 + (col ? 0.07 - w * 0.1 : 0) - hem);
    c.copy(a).lerp(b, Math.max(col, j === NV || w === 1 ? 0.85 : v * 0.25)); C.push(c.r, c.g, c.b);
    if (i < NU && j < NV) { const o = j * (NU + 1) + i; I.push(o, o + 1, o + NU + 1, o + 1, o + NU + 2, o + NU + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}

// [nom, os, matière, géométrie] : les cotes sont celles des modèles beast_golem et beast_vampire au repos, avant vers +z.
const KIT = {
  golem: [['Eyes', 'Neck', () => glow('ice', 0x9fe8ff), () => eyes(0.085, 1.515, 0.955, 0.042)], ['Crystals', 'Spine', stone, () => crystals([[0.34, 1.78, 0.3, 0.42, -0.2, -0.5], [-0.36, 1.76, 0.22, 0.36, -0.2, 0.5], [0.05, 1.84, -0.05, 0.5, -0.5, 0], [-0.1, 1.55, -0.5, 0.34, -0.8, 0.1]], 4)]],
  vampire: [['Eyes', 'Neck', () => glow('blood', 0xff3a24), () => eyes(0.036, 0.812, 0.722, 0.019)], ['Cape', 'Spine', lit, cape]]
};
export function dressKind(g, kind) {
  const K = KIT[kind]; if (!K) return 0; g.updateMatrixWorld(true); let n = 0;
  for (const [name, at, m, make] of K) {
    const b = g.getObjectByName(at), k = kind + name; if (!b) continue; if (!GEO[k]) { GEO[k] = make(); GEO[k].userData.shared = 1; }
    const o = new THREE.Mesh(GEO[k], m()); o.name = 'Kind' + name; o.castShadow = name !== 'Eyes'; g.worldToLocal(b.getWorldPosition(_v)); o.position.copy(_v).negate(); b.add(o); n++; // au repos, un os n'a ni pente ni taille : la pièce garde ses cotes du modèle
  }
  return n;
}
