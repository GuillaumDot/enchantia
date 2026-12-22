// www/src/gfx_carry_kit.js — Les armes portées, en volumes simples fusionnés (couleurs de sommets, 2 matériaux : cuir/bois et métal).
// Chaque objet a son origine à la poignée (ou au point d'attache) et son grand axe vers +Y (vers la pointe, le fer, le haut) : la
// convention des armes .glb tenues en main et du catalogue du fil Variété (gfx_arms.armMesh). Lame à plat dans le plan XY.
// Fourreau de cuir avec bouterolle et chape de métal ; espadon nu sanglé (façon Berserk) ; arc, arbalète, fronde, bouclier, bocle,
// carquois. Les sacs, outils et fardeaux sont dans gfx_carry_gear.js. place() pose un objet dans le repère d'un os ; bakeKit() fusionne
// tout ce qu'un os porte en une seule géométrie (un appel de dessin par os), gardée en cache par empreinte.
import * as THREE from '../vendor/three.module.min.js';
import { patchDarkDioramaMaterial } from './gfx_materials.js';
import { gearPack } from './gear_pack.js'; // les objets modelés ; ici, les volumes simples qui les remplacent tant que le fichier n'est pas arrivé

const G = {}, BAKED = new Map(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _sc = new THREE.Vector3(), _c = new THREE.Color(), _nm = new THREE.Matrix3();
let MATS = null;
export const KC = Object.freeze({ wood: 0x4e3e2e, dark: 0x2a2018, leather: 0x4a3424, leather2: 0x30221a, rope: 0x7e7058, cloth: 0x5a5244, linen: 0x968c74, straw: 0x948050, feather: 0xc8c0b0 });
export const METAL = Object.freeze({ wood: 0x8a6a42, bronze: 0xb07a3c, iron: 0x80848a, steel: 0xa2a8b0, silver: 0xccd0d8, starsteel: 0x90aee0 });

export function kitMats() {
  return MATS || (MATS = [patchDarkDioramaMaterial(new THREE.MeshLambertMaterial({ vertexColors: true, map: gearPack.map }), { rimLight: true }),
    patchDarkDioramaMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, map: gearPack.map, roughness: 0.4, metalness: 0.65 }), { rimLight: true })]);
}
const geo = (k, f) => G[k] || (G[k] = f());
export const BOX = () => geo('b', () => new THREE.BoxGeometry(1, 1, 1));
export const CYL = (n = 8, rt = 1, rb = 1) => geo(`c${n}|${rt}|${rb}`, () => new THREE.CylinderGeometry(rt, rb, 1, n));
export const SPH = (w = 8, h = 6) => geo(`s${w}|${h}`, () => new THREE.SphereGeometry(1, w, h));
export const CONE = (n = 6) => geo('n' + n, () => new THREE.ConeGeometry(1, 1, n));
export const TOR = (t = 0.15, n = 12, arc = Math.PI * 2) => geo(`t${t}|${n}|${arc.toFixed(2)}`, () => new THREE.TorusGeometry(1, t, 4, n, arc));

// Une pièce : géométrie unitaire, couleur, position, échelle, rotation (Euler XYZ), métal (0/1).
export function put(L, g, hex, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, metal = 0) {
  L.push([g, hex, new THREE.Matrix4().compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _sc.set(sx, sy, sz)), metal ? 1 : 0]);
}
// Pose les pièces d'un objet (repère local) dans le repère d'un os : position, rotation, échelle.
export function place(out, L, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) {
  _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _sc.set(s, s, s));
  for (const p of L) out.push([p[0], p[1], _m.clone().multiply(p[2]), p[3]]);
  return out;
}

// Fusion : une géométrie, deux groupes (0 cuir/bois, 1 métal), ombrage vertical léger. Cache par clé (borné). Un volume simple prend le
// coin blanc de l'atlas (uv 1, 1) : seule sa couleur compte ; un objet modelé (geo.userData.atlas) garde ses uv.
gearPack.on(() => BAKED.clear());
export function bakeKit(key, L) {
  let g = BAKED.get(key); if (g) return g;
  L.sort((a, b) => a[3] - b[3]);
  let nv = 0, ni = 0; for (const p of L) { nv += p[0].attributes.position.count; ni += p[0].index.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), uv = new Float32Array(nv * 2).fill(1), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  g = new THREE.BufferGeometry(); let v = 0, i = 0, g0 = 0, cur = L.length ? L[0][3] : 0, y0 = 1e9, y1 = -1e9;
  for (const p of L) {
    if (p[3] !== cur) { g.addGroup(g0, i - g0, cur); g0 = i; cur = p[3]; }
    const s = p[0], n = s.attributes.position.count; _nm.getNormalMatrix(p[2]); _c.setHex(p[1]);
    for (let j = 0; j < n; j++) {
      _v.fromBufferAttribute(s.attributes.position, j).applyMatrix4(p[2]); pos[(v + j) * 3] = _v.x; pos[(v + j) * 3 + 1] = _v.y; pos[(v + j) * 3 + 2] = _v.z; y0 = Math.min(y0, _v.y); y1 = Math.max(y1, _v.y);
      _v.fromBufferAttribute(s.attributes.normal, j).applyMatrix3(_nm).normalize(); nor[(v + j) * 3] = _v.x; nor[(v + j) * 3 + 1] = _v.y; nor[(v + j) * 3 + 2] = _v.z;
      col[(v + j) * 3] = _c.r; col[(v + j) * 3 + 1] = _c.g; col[(v + j) * 3 + 2] = _c.b;
    }
    if (s.userData.atlas) uv.set(s.attributes.uv.array, v * 2);
    for (let j = 0; j < s.index.count; j++) idx[i++] = s.index.array[j] + v;
    v += n;
  }
  g.addGroup(g0, i - g0, cur);
  for (let j = 0; j < nv; j++) { const k = 0.82 + 0.18 * Math.min(1, Math.max(0, (pos[j * 3 + 1] - y0) / (y1 - y0 || 1))); col[j * 3] *= k; col[j * 3 + 1] *= k; col[j * 3 + 2] *= k; }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
  if (BAKED.size > 160) { for (const [k, o] of BAKED) { BAKED.delete(k); o.dispose(); if (BAKED.size <= 100) break; } }
  BAKED.set(key, g); return g;
}
export function kitMesh(g, name = 'Carry') {
  const M = kitMats(), o = new THREE.Mesh(g, g.groups.length > 1 ? M : M[g.groups[0] ? g.groups[0].materialIndex : 0]);
  o.name = name; o.castShadow = true; o.userData.carry = 1; return o;
}

// --- Armes (o.met : couleur du métal, o.wood : arme de bois, o.s : échelle) ---
function hilt(L, s, met, wood) {
  put(L, CYL(7, 0.018, 0.02), KC.leather2, 0, 0, 0, s, 0.24 * s, s); // poignée gainée
  put(L, BOX(), met, 0, 0.13 * s, 0, 0.2 * s, 0.026, 0.036 * s, 0, 0, 0, !wood);
  put(L, SPH(6, 5), met, 0, -0.15 * s, 0, 0.03 * s, 0.03 * s, 0.03 * s, 0, 0, 0, !wood);
}
function blade(L, len, s, met, wood, w = 0.05) {
  put(L, BOX(), met, 0, 0.14 * s + len / 2, 0, w * s, len, 0.011 * s, 0, 0, 0, !wood);
  put(L, CONE(4), met, 0, 0.14 * s + len + 0.035 * s, 0, w * 0.5 * s, 0.07 * s, 0.006 * s, 0, Math.PI / 4, 0, !wood);
}
function scabbard(L, len, s) { // fourreau de cuir : bouterolle de métal au bout, chape à l'entrée, deux passants
  put(L, BOX(), KC.leather, 0, 0.15 * s + len / 2, 0, 0.066 * s, len, 0.027 * s);
  put(L, BOX(), METAL.bronze, 0, 0.16 * s, 0, 0.074 * s, 0.045, 0.032 * s, 0, 0, 0, 1);
  put(L, CONE(4), METAL.bronze, 0, 0.15 * s + len + 0.025, 0, 0.04 * s, 0.06, 0.02 * s, Math.PI, Math.PI / 4, 0, 1);
  for (const k of [0.24, 0.4]) put(L, BOX(), KC.leather2, 0, (0.15 + k) * s, 0, 0.074 * s, 0.03, 0.034 * s);
}
const W = {
  sword: (L, o) => { if (o.empty) return scabbard(L, 0.78, 1); hilt(L, 1, o.met, o.wood); if (o.sh) scabbard(L, 0.78, 1); else blade(L, 0.76, 1, o.met, o.wood); },
  dagger: (L, o) => { if (o.empty) return scabbard(L, 0.27, 0.6); hilt(L, 0.55, o.met, o.wood); if (o.sh) scabbard(L, 0.27, 0.6); else blade(L, 0.25, 0.6, o.met, o.wood); },
  greatsword: (L, o) => { // espadon nu, sanglé : la lame large, la longue poignée, la courroie de cuir
    put(L, CYL(7, 0.02, 0.022), KC.leather2, 0, -0.06, 0, 1, 0.42, 1); put(L, BOX(), o.met, 0, 0.17, 0, 0.3, 0.035, 0.05, 0, 0, 0, !o.wood);
    put(L, SPH(6, 5), o.met, 0, -0.3, 0, 0.04, 0.04, 0.04, 0, 0, 0, !o.wood); blade(L, 1.12, 1.35, o.met, o.wood, 0.06);
    put(L, BOX(), KC.leather, 0, 0.42, -0.012, 0.11, 0.05, 0.02);
  },
  axe: (L, o) => { put(L, CYL(6, 0.018, 0.02), KC.wood, 0, 0.37, 0, 1, 0.94, 1); put(L, BOX(), o.met, 0.065, 0.74, 0, 0.12, 0.13, 0.022, 0, 0, 0, !o.wood); put(L, BOX(), o.met, 0.13, 0.74, 0, 0.02, 0.19, 0.016, 0, 0, 0, !o.wood); },
  mace: (L, o) => { put(L, CYL(6, 0.017, 0.02), KC.wood, 0, 0.26, 0, 1, 0.72, 1); put(L, SPH(7, 5), o.met, 0, 0.64, 0, 0.055, 0.065, 0.055, 0, 0, 0, !o.wood);
    for (let k = 0; k < 4; k++) put(L, BOX(), o.met, 0, 0.64, 0, 0.13, 0.1, 0.014, 0, k * Math.PI / 4, 0, !o.wood); },
  spear: (L, o) => { put(L, CYL(6, 0.016, 0.018), KC.wood, 0, 0.53, 0, 1, 2.12, 1); put(L, CONE(4), o.met, 0, 1.71, 0, 0.032, 0.24, 0.012, 0, 0, 0, !o.wood);
    put(L, CYL(6, 0.02, 0.02), o.met, 0, 1.58, 0, 1, 0.04, 1, 0, 0, 0, !o.wood); put(L, CYL(6, 0.019, 0.016), o.met, 0, -0.52, 0, 1, 0.05, 1, 0, 0, 0, !o.wood); },
  bow: (L) => { put(L, BOX(), KC.leather2, 0, 0, 0, 0.035, 0.18, 0.04); // poignée, deux branches courbes, corde
    for (const d of [-1, 1]) { put(L, BOX(), KC.wood, 0, d * 0.3, -0.035, 0.03, 0.3, 0.024, d * 0.28); put(L, BOX(), KC.wood, 0, d * 0.55, -0.1, 0.024, 0.24, 0.02, d * 0.5); }
    put(L, BOX(), KC.linen, 0, 0, -0.15, 0.004, 1.26, 0.004); },
  crossbow: (L, o) => { put(L, BOX(), KC.wood, 0, 0.2, 0, 0.05, 0.72, 0.06); put(L, BOX(), o.met, 0, 0.5, 0, 0.62, 0.04, 0.03, 0, 0, 0, 1);
    put(L, BOX(), KC.linen, 0, 0.45, 0.02, 0.58, 0.004, 0.004); put(L, TOR(0.2, 8), o.met, 0, 0.6, 0, 0.05, 0.05, 0.05, 0, 0, 0, 1); },
  sling: (L) => { put(L, SPH(6, 5), KC.leather, 0, -0.1, 0, 0.04, 0.03, 0.025); put(L, BOX(), KC.rope, -0.02, 0.02, 0, 0.004, 0.24, 0.004, 0, 0, 0.1); put(L, BOX(), KC.rope, 0.02, 0.02, 0, 0.004, 0.24, 0.004, 0, 0, -0.1); },
  shield: (L, o) => { // rond de bois cerclé (ou de métal), umbo ; face avant vers +Z
    put(L, CYL(14, 0.38, 0.38), o.wood ? KC.wood : o.met, 0, 0, 0, 1, 0.035, 1, Math.PI / 2, 0, 0, !o.wood);
    put(L, BOX(), o.paint || 0x6a2a22, 0, 0, 0.019, 0.7, 0.12, 0.004); put(L, TOR(0.06, 18), METAL.iron, 0, 0, 0, 0.38, 0.38, 0.5, 0, 0, 0, 1);
    put(L, SPH(8, 5), METAL.iron, 0, 0, 0.03, 0.075, 0.075, 0.05, 0, 0, 0, 1); put(L, BOX(), KC.leather2, 0, 0, -0.03, 0.05, 0.5, 0.012); },
  quiver: (L, o) => { // carquois de cuir et empennes (carreaux : plus court, plumes sombres)
    const h = o.bolt ? 0.36 : 0.5; put(L, CYL(8, 0.06, 0.055), KC.leather, 0, h / 2, 0, 1, h, 1); put(L, CYL(8, 0.064, 0.064), KC.leather2, 0, h - 0.02, 0, 1, 0.04, 1);
    for (let k = 0; k < 5; k++) put(L, BOX(), o.bolt ? 0x3a3a3a : k & 1 ? 0x8a2a1a : KC.feather, Math.cos(k * 1.3) * 0.03, h + 0.06, Math.sin(k * 1.3) * 0.03, 0.006, 0.1, 0.022, 0, k, 0);
  }
};
// Pièces d'une arme (repère local). kind : base d'arme ; o : { met, wood, sh (au fourreau), empty (fourreau vide), paint, bolt }.
// L'objet modelé d'abord, tourné dans le repère du kit : tranchant vers +X (il est vers +Z dans gear_pack) ; boucliers, arcs, arbalète et
// carquois ont déjà la bonne face. La fronde rangée est sa forme repliée.
const FACE = /^(shield|buckler|kite|pavise|bow|longbow|crossbow|quiver)/;
export function armParts(kind, o = {}) {
  const p = gearPack(kind === 'quiver' && o.bolt ? 'quiver_bolt' : kind, { met: o.met, wood: o.wood, sheath: o.empty || kind === 'sling' ? 2 : o.sh ? 1 : 0 });
  if (p) return FACE.test(kind) ? p : place([], p, 0, 0, 0, 0, Math.PI / 2, 0);
  const L = [], f = W[kind] || W.mace; f(L, o); return L;
}
armParts.has = (k) => !!W[k] || gearPack.has(k);
