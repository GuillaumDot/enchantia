// www/src/gfx_human.js — Humain procédural détaillé (≈2-3k tris) à partir d'un look (npc_look.js).
// Pièces fusionnées par os (Body, Head, 4 membres) en couleurs de sommets : 2 matériaux partagés (tissu/peau + métal),
// donc autant de draw calls qu'avant malgré ~60 pièces. Noms RIG_SPEC conservés (Pivot_*, Mesh_*, Socket_*).
import * as THREE from '../vendor/three.module.min.js';
import { patchDarkDioramaMaterial } from './gfx_materials.js';

const PI = Math.PI, BASE = {}, BAKED = new Map(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _c = new THREE.Color();
let MATS = null;
function mats() {
  return MATS || (MATS = [patchDarkDioramaMaterial(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { rimLight: true }),
    patchDarkDioramaMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.7 }), { rimLight: true }),
    patchDarkDioramaMaterial(new THREE.MeshLambertMaterial({ color: 0x6a1010 }), {}), patchDarkDioramaMaterial(new THREE.MeshLambertMaterial({ color: 0x6b4a2a }), {})]);
}
const base = (k, f) => BASE[k] || (BASE[k] = f());
const SPH = (w = 10, h = 8, ps = 0, pl = 2 * PI, ts = 0, tl = PI) => base(`s${w}${h}${ps.toFixed(2)}${pl.toFixed(2)}${ts.toFixed(2)}${tl.toFixed(2)}`, () => new THREE.SphereGeometry(1, w, h, ps, pl, ts, tl));
const CYL = (rt, rb, n = 8, open = false, ts = 0, tl = 2 * PI) => base(`c${rt}${rb}${n}${open}${ts.toFixed(2)}${tl.toFixed(2)}`, () => new THREE.CylinderGeometry(rt, rb, 1, n, 1, open, ts, tl));
const CAP = (r, l) => base(`k${r}${l}`, () => new THREE.CapsuleGeometry(r, l, 2, 7));
const BOX = () => base('b', () => new THREE.BoxGeometry(1, 1, 1));
const CONE = (n = 6) => base('n' + n, () => new THREE.ConeGeometry(1, 1, n));
const TOR = (t, n = 10) => base(`t${t}${n}`, () => new THREE.TorusGeometry(1, t, 4, n));

// P(liste, géométrie unitaire, couleur, position, échelle, rotation, métal)
function P(L, g, hex, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, metal = 0) { L.push([g, hex, x, y, z, sx, sy, sz, rx, ry, rz, metal]); }
function bake(key, L, ao = 0.3) { // fusion + couleurs de sommets + occlusion verticale factice
  if (BAKED.has(key)) return BAKED.get(key);
  L.sort((a, b) => a[11] - b[11]);
  let nv = 0, ni = 0; for (const p of L) { nv += p[0].attributes.position.count; ni += p[0].index.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = new Uint16Array(ni), out = new THREE.BufferGeometry();
  let v = 0, i = 0, y0 = 1e9, y1 = -1e9, g0 = 0, cur = 0;
  const nm = new THREE.Matrix3(), tv = new THREE.Vector3();
  for (const p of L) {
    if (p[11] !== cur) { out.addGroup(g0, i - g0, 0); g0 = i; cur = p[11]; }
    const g = p[0], n = g.attributes.position.count;
    _m.compose(tv.set(p[2], p[3], p[4]), _q.setFromEuler(_e.set(p[8], p[9], p[10])), new THREE.Vector3(p[5], p[6], p[7])); nm.getNormalMatrix(_m);
    _c.setHex(p[1]);
    for (let j = 0; j < n; j++) {
      tv.fromBufferAttribute(g.attributes.position, j).applyMatrix4(_m); pos.set([tv.x, tv.y, tv.z], (v + j) * 3); y0 = Math.min(y0, tv.y); y1 = Math.max(y1, tv.y);
      tv.fromBufferAttribute(g.attributes.normal, j).applyMatrix3(nm).normalize(); nor.set([tv.x, tv.y, tv.z], (v + j) * 3);
      col.set([_c.r, _c.g, _c.b], (v + j) * 3);
    }
    for (let j = 0; j < g.index.count; j++) idx[i++] = g.index.array[j] + v;
    v += n;
  }
  out.addGroup(g0, i - g0, cur);
  for (let j = 0; j < nv; j++) { const k = 1 - ao + ao * Math.min(1, Math.max(0, (pos[j * 3 + 1] - y0) / (y1 - y0 || 1))); col[j * 3] *= k; col[j * 3 + 1] *= k; col[j * 3 + 2] *= k; }
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere(); if (BAKED.size > 96) for (const [k, o] of BAKED) { BAKED.delete(k); o.dispose(); if (BAKED.size <= 64) break; } // encore portée : three la renvoie d'elle-même
  BAKED.set(key, out); return out;
}
// Une pièce du corps simple, cuite seulement si on la regarde : la plupart des habitants sont loin, et le corps détaillé (.glb) prend la
// place du simple avant qu'on ne le voie. Cuire les 800 au départ coûtait 25 Mo et un tiers de seconde.
const EMPTY = new THREE.BufferGeometry();
function mesh(name, key, fill, ao, parent, x = 0, y = 0, z = 0) {
  const M = mats(), o = new THREE.Mesh(EMPTY, M[0]), put = (k, v) => Object.defineProperty(o, k, { value: v, writable: true, enumerable: true, configurable: true });
  const cook = () => { let g = BAKED.get(key); if (!g) { const L = []; fill(L); g = bake(key, L, ao); } o.raw = false; put('geometry', g); put('material', g.groups.length > 1 || g.groups[0].materialIndex ? [M[0], M[1]] : M[0]); };
  for (const k of ['geometry', 'material']) Object.defineProperty(o, k, { enumerable: true, configurable: true, get() { cook(); return o[k]; }, set(v) { cook(); o[k] = v; } });
  o.raw = true; o.name = name; o.position.set(x, y, z); parent.add(o); return o; // raw : pas encore cuite (le préchauffage de wake_view.js saute les lointaines)
}

const LONG = /^(robe|gown|habit)$/; // jusqu'aux pieds
function torso(L, k) { // corps fixe : buste, bassin, ceinture, surcouche, armure, cape, objets de dos
  const b = k.build, sh = b.sh, th = b.thick, hip = b.hip, ax = 0.3 * sh, shirt = k.bare ? k.skin : LONG.test(k.over) ? k.overCol : k.shirt, met = k.metal;
  P(L, SPH(), shirt, 0, 1.55, -0.01, 0.17 * sh, 0.07, 0.11); // trapèzes
  P(L, SPH(), shirt, 0, 1.36, 0, 0.235 * sh * th, 0.21, 0.145 * th);
  if (k.sex) for (const s of [-1, 1]) P(L, SPH(8, 6), shirt, s * 0.07, 1.31, 0.085, 0.068, 0.06, 0.055);
  P(L, CYL(0.2, 0.17), shirt, 0, 1.12, 0, th * sh, 0.34, 0.7 * th);
  if (b.belly > 0) P(L, SPH(), shirt, 0, 1.1, 0.02 + 0.03 * b.belly, (0.17 + 0.03 * b.belly) * th, 0.17, 0.12 + 0.04 * b.belly);
  P(L, CYL(0.175, 0.17), k.pants, 0, 0.9, 0, hip, 0.18, 0.74);
  for (const s of [-1, 1]) P(L, SPH(8, 6), shirt, s * (ax - 0.025), 1.5, 0, 0.075 * th, 0.07, 0.075 * th);
  P(L, CYL(1, 1, 10), k.belt, 0, 0.97, 0, 0.182 * hip, 0.05, 0.135); P(L, BOX(), k.trim || 0x8a8070, 0, 0.97, 0.13, 0.05, 0.045, 0.02, 0, 0, 0, 1);
  P(L, BOX(), k.belt, 0.15 * hip, 0.9, 0.08, 0.08, 0.09, 0.05, 0, -0.5);
  const ov = k.overCol;
  if (k.over === 'vest') P(L, SPH(10, 6, PI / 2 + 0.38, 2 * PI - 0.76, 0, PI * 0.72), ov, 0, 1.36, 0, 0.255 * sh * th, 0.23, 0.16 * th);
  else if (k.over === 'tabard') { for (const z of [0.165, -0.155]) P(L, BOX(), ov, 0, 0.98, z * th, 0.3 * sh, 0.95, 0.02); P(L, BOX(), k.trim || 0xb09030, 0, 1.3, 0.18 * th, 0.1, 0.12, 0.01); }
  else if (k.over === 'apron') { P(L, BOX(), 0x4a3020, 0, 0.98, 0.165 * th, 0.3, 0.85, 0.025); P(L, BOX(), 0x3a2418, 0, 1.5, 0.13, 0.26, 0.025, 0.02); }
  else if (LONG.test(k.over)) { P(L, CYL(0.2, 0.34, 12, true), ov, 0, 0.5, 0, hip, 0.9, 0.85); P(L, BOX(), k.trim || k.belt, 0, 1.1, 0.15, 0.06, 0.7, 0.02); }
  else if (k.over === 'rags') { P(L, CYL(0.19, 0.27, 9, true), ov, 0, 0.76, 0, hip, 0.36, 0.8); P(L, BOX(), ov, 0, 1.3, 0.13 * th, 0.06, 0.55, 0.03, 0, 0, 0.7); }
  else P(L, CYL(0.18, 0.23, 10, true), shirt, 0, 0.83, 0, hip, 0.22, 0.78);
  if (k.armor === 1) { P(L, SPH(), 0x6a5438, 0, 1.33, 0, 0.25 * sh * th, 0.24, 0.16 * th); for (const y of [1.2, 1.3, 1.42]) P(L, TOR(0.06, 12), 0x4a3a26, 0, y, 0, 0.22 * sh * th, 0.14 * th, 1, PI / 2); }
  if (k.armor >= 2) { P(L, SPH(), met, 0, 1.34, 0, 0.25 * sh * th, 0.23, 0.16 * th, 0, 0, 0, 1); P(L, CYL(0.19, 0.25, 10, true), met, 0, 0.82, 0, hip, 0.32, 0.78, 0, 0, 0, 1); }
  if (k.armor === 3) { P(L, SPH(10, 8, 0, PI), met, 0, 1.3, 0.02, 0.24 * sh * th, 0.26, 0.17 * th, 0, -PI / 2, 0, 1); P(L, CYL(1, 1, 10), met, 0, 1.6, 0, 0.11, 0.08, 0.1, 0, 0, 0, 1); }
  if (k.armor >= 2) for (const s of [-1, 1]) P(L, SPH(8, 6, 0, 2 * PI, 0, PI / 2), k.armor === 3 ? met : 0x4a3020, s * (ax + 0.02), 1.53, 0, 0.13, 0.1, 0.12, 0, 0, -s * 0.35, k.armor === 3 ? 1 : 0);
  if (k.cloak) { P(L, CYL(0.21, 0.36, 12, true, PI * 0.45, PI * 1.1), k.cloak, 0, 0.98, -0.02, sh, 1.15, 0.8); if (k.fur) P(L, TOR(0.45, 12), 0x5a4834, 0, 1.56, -0.01, 0.2 * sh, 0.15, 0.4, PI / 2); }
  const bk = k.back;
  if (bk === 'quiver') { P(L, CYL(1, 1, 7), 0x4a3020, 0.1, 1.25, -0.21, 0.055, 0.55, 0.055, 0, 0, -0.4); P(L, CONE(5), 0xd8d0c0, 0.22, 1.55, -0.21, 0.05, 0.1, 0.05, 0, 0, -0.4); }
  else if (bk === 'pack' || bk === 'bigpack') { const big = bk === 'bigpack' ? 1 : 0; P(L, BOX(), 0x5a4230, 0, 1.22 + big * 0.05, -0.24 - big * 0.06, 0.3 + big * 0.14, 0.34 + big * 0.36, 0.16 + big * 0.12); P(L, CYL(1, 1, 8), 0x7a6a5a, 0, 1.43 + big * 0.42, -0.24 - big * 0.06, 0.075, 0.36 + big * 0.1, 0.075, 0, 0, PI / 2); if (big) { P(L, SPH(7, 5), 0x8a5a3a, 0.14, 1.1, -0.45, 0.09, 0.1, 0.09); P(L, CYL(1, 1, 6), 0x4a3a2a, -0.24, 1.2, -0.3, 0.02, 1.1, 0.02); } }
  else if (bk === 'basket') { P(L, CYL(0.17, 0.12, 9, true), 0xb8964e, 0, 1.3, -0.26, 1, 0.32, 1); P(L, TOR(0.08, 10), 0x8a6a3a, 0, 1.46, -0.26, 0.17, 0.17, 1, PI / 2); }
  else if (bk === 'satchel') { P(L, BOX(), 0x5a3e26, -0.19, 0.98, 0.0, 0.07, 0.16, 0.16); P(L, BOX(), 0x3a2618, 0, 1.28, 0.14 * th, 0.04, 0.62, 0.02, 0, 0, -0.75); }
  else if (bk === 'bedroll') P(L, CYL(1, 1, 8), 0x6a6458, 0, 1.15, -0.22, 0.085, 0.42, 0.085, 0, 0, PI / 2);
}

function headParts(L, k) { // tête locale (centre du crâne) : visage, cheveux, barbe, coiffe
  const s = k.skin, hc = k.hair.color, g = { coif: 'skullcap', bascinet: 'skullcap', greathelm: 'nasal' }[k.head] || k.head, hm = k.metal;
  P(L, CYL(1, 1, 7), s, 0, -0.19, 0, 0.058, 0.16, 0.058);
  P(L, SPH(12, 10), s, 0, 0, 0, 0.13, 0.15, 0.14); P(L, SPH(), s, 0, -0.07, 0.03, 0.1 * (k.sex ? 0.9 : 1), 0.08, 0.1);
  P(L, BOX(), s, 0, -0.012, 0.142, 0.03, 0.06, 0.04, -0.25); for (const x of [-1, 1]) P(L, SPH(6, 5), s, x * 0.128, -0.005, 0, 0.018, 0.04, 0.03);
  for (const x of [-1, 1]) { P(L, SPH(6, 5), k.eye, x * 0.045, 0.018, 0.122, 0.018, 0.014, 0.012); P(L, BOX(), hc, x * 0.047, 0.045, 0.128, 0.05, 0.012, 0.02, 0, 0, x * 0.12); }
  if (k.paint) for (const x of [-1, 1]) for (const d of [0, 0.025]) P(L, BOX(), k.paint, x * (0.05 + d), -0.035, 0.122 - d * 0.6, 0.012, 0.065, 0.012, 0, x * 0.4, 0);
  if (k.scar) P(L, BOX(), 0xa05a50, -0.06, -0.03, 0.12, 0.01, 0.07, 0.01, 0, 0, 0.3);
  const covered = /hood|cowl|kettle|nasal|horned|skullcap|fur/.test(g), st = k.hair.style;
  if (!covered && st !== 'bald') {
    P(L, SPH(10, 6, 0, 2 * PI, 0, PI * (st === 'topknot' ? 0.35 : 0.55)), hc, 0, 0.012, -0.012, 0.142 * (st === 'wild' || st === 'curly' ? 1.12 : 1), 0.163, 0.154);
    if (st === 'long' || st === 'bob') P(L, SPH(8, 6), hc, 0, -0.08, -0.08, 0.13, 0.2, 0.075);
    if (st === 'pony' || st === 'braid') P(L, CAP(0.03, 0.18), hc, 0, -0.1, -0.17, 1, 1, 1, 0.4);
    if (st === 'bun' || st === 'topknot') P(L, SPH(7, 5), hc, 0, st === 'bun' ? 0.07 : 0.16, st === 'bun' ? -0.14 : -0.03, 0.06, 0.055, 0.06);
  }
  if (k.beard === 'full' || k.beard === 'short') { const f = k.beard === 'full' ? 1 : 0.8; P(L, SPH(), hc, 0, -0.09 - 0.02 * f, 0.07, 0.11 * f, 0.1 * f, 0.08 * f); }
  if (k.beard !== 'none') P(L, BOX(), hc, 0, -0.048, 0.135, 0.085, 0.022, 0.025);
  if (k.beard === 'goatee') P(L, CONE(5), hc, 0, -0.17, 0.1, 0.03, 0.08, 0.03, PI);
  const hd = k.headCol || 0x3a3430;
  if (g === 'hood' || g === 'cowl') { P(L, SPH(10, 8, PI / 2 + 0.75, 2 * PI - 1.5, 0, PI * 0.72), hd, 0, 0.01, -0.01, 0.165, 0.18, 0.17); P(L, CYL(0.14, 0.27, 10, true), hd, 0, -0.2, -0.02, 1, 0.16, 0.9); if (g === 'cowl') P(L, CONE(6), hd, 0, 0.2, -0.08, 0.08, 0.18, 0.08, -0.5); }
  else if (g === 'kettle') { P(L, SPH(10, 6, 0, 2 * PI, 0, PI / 2), hm, 0, 0.03, 0, 0.165, 0.15, 0.165, 0, 0, 0, 1); P(L, CYL(1, 1, 12), hm, 0, 0.03, 0, 0.26, 0.015, 0.26, 0, 0, 0, 1); }
  else if (g === 'nasal' || g === 'horned') { P(L, SPH(10, 7, 0, 2 * PI, 0, PI * 0.56), hm, 0, 0.02, 0, 0.158, 0.19, 0.162, 0, 0, 0, 1); P(L, BOX(), hm, 0, -0.03, 0.155, 0.022, 0.1, 0.02, 0, 0, 0, 1); if (g === 'horned') for (const x of [-1, 1]) P(L, CONE(6), 0xd8ccb0, x * 0.17, 0.12, 0, 0.035, 0.2, 0.035, 0, 0, -x * 0.9); }
  else if (g === 'skullcap' || g === 'fur') P(L, g === 'fur' ? CYL(1, 1, 10) : SPH(10, 5, 0, 2 * PI, 0, PI / 2), g === 'fur' ? 0x5a4834 : 0x4a3020, 0, g === 'fur' ? 0.08 : 0.02, -0.005, g === 'fur' ? 0.16 : 0.152, g === 'fur' ? 0.12 : 0.16, 0.16);
  else if (g === 'cap') { P(L, SPH(10, 5, 0, 2 * PI, 0, PI / 2), k.overCol, 0, 0.04, -0.01, 0.152, 0.12, 0.158); P(L, CYL(1, 1, 8, false, -0.9, 1.8), k.overCol, 0, 0.04, 0.03, 0.17, 0.012, 0.17); }
  else if (g === 'straw') { P(L, CONE(12), 0xc2a060, 0, 0.12, 0, 0.34, 0.16, 0.34); P(L, CYL(1, 1, 10), 0xa88848, 0, 0.08, 0, 0.15, 0.08, 0.15); }
  else if (g === 'circlet') P(L, TOR(0.1, 12), 0x9a7a3a, 0, 0.06, 0, 0.145, 0.15, 1, PI / 2, 0, 0, 1);
  else if (g === 'bandana') { P(L, SPH(10, 4, PI / 2 - 1, 2, PI * 0.55, PI * 0.3), hd, 0, 0, 0.005, 0.14, 0.155, 0.152); P(L, SPH(10, 4, 0, 2 * PI, 0, PI * 0.38), hd, 0, 0.035, -0.008, 0.148, 0.15, 0.158); }
  if (k.armor === 2 && /kettle|nasal|horned/.test(g)) P(L, CYL(0.15, 0.2, 10, true), hm, 0, -0.14, -0.01, 1, 0.14, 1, 0, 0, 0, 1);
}

function limb(L, k, arm) { // membre local au pivot (vers -Y)
  const t = k.build.thick * (k.sex ? 0.88 : 1), met = k.metal, sl = k.bare ? k.skin : LONG.test(k.over) ? k.overCol : k.shirt;
  if (arm) {
    P(L, CAP(0.068, 0.28), k.armor >= 2 ? met : sl, 0, -0.15, 0, t, 1, t, 0, 0, 0, k.armor >= 2 ? 1 : 0);
    P(L, CAP(0.058, 0.24), k.rolled || k.bare ? k.skin : sl, 0, -0.45, 0.01, t, 1, t);
    if (k.armor >= 1 || k.gloves) P(L, CYL(0.068, 0.062, 8), k.armor === 3 ? met : 0x4a3020, 0, -0.52, 0.01, t, 0.12, t, 0, 0, 0, k.armor === 3 ? 1 : 0);
    if (k.armor === 3) P(L, SPH(7, 5), met, 0, -0.33, -0.02, 0.07, 0.06, 0.07, 0, 0, 0, 1);
    P(L, SPH(8, 6), k.gloves ? 0x3a2618 : k.skin, 0, -0.655, 0.012, 0.055, 0.075, 0.042);
  } else {
    const h = Math.sqrt(k.build.hip);
    P(L, CAP(0.088, 0.3), k.pants, 0, -0.2, 0, t * h, 1, t * h);
    P(L, CAP(0.066, 0.28), k.pants, 0, -0.52, 0, t, 1, t);
    const bt = k.poor ? 0x7a6a58 : k.boots;
    P(L, CYL(0.074, 0.08, 8), bt, 0, -0.64, 0.005, t, 0.26, t); P(L, BOX(), bt, 0, -0.77, 0.045, 0.1, 0.07, 0.21); P(L, BOX(), 0x1e1610, 0, -0.795, 0.045, 0.104, 0.015, 0.214);
    if (k.armor === 3) { P(L, SPH(7, 5), met, 0, -0.39, 0.05, 0.065, 0.06, 0.05, 0, 0, 0, 1); P(L, CYL(0.078, 0.084, 8, false, -1.4, 2.8), met, 0, -0.6, 0.006, t, 0.2, t, 0, 0, 0, 1); }
  }
}

function tool(k) { // outil tenu (si pas d'arme .glb) : bâton, marteau, houe, lanterne, dague, masse, canne
  const L = [], w = 0x5a4030, iron = 0x7a7e84;
  switch (k.tool) {
    case 'staff': P(L, CYL(0.022, 0.028, 6), w, 0, 0.12, 0, 1, 1.75, 1); P(L, SPH(7, 5), k.role === 'cultist' ? 0x8a2030 : 0x9ab0c8, 0, 1.02, 0, 0.05, 0.06, 0.05, 0, 0, 0, 1); break;
    case 'stick': P(L, CYL(0.016, 0.022, 5), 0x6a5038, 0, -0.1, 0.02, 1, 1.4, 1, 0.08); break;
    case 'hammer': P(L, CYL(0.018, 0.02, 6), w, 0, -0.12, 0, 1, 0.42, 1); P(L, BOX(), iron, 0, -0.34, 0, 0.07, 0.07, 0.16, 0, 0, 0, 1); break;
    case 'hoe': P(L, CYL(0.018, 0.02, 6), w, 0, 0, 0, 1, 1.5, 1); P(L, BOX(), iron, 0, 0.74, 0.07, 0.12, 0.03, 0.14, 0.3, 0, 0, 1); break;
    case 'lantern': P(L, CYL(0.004, 0.004, 4), iron, 0, -0.07, 0, 1, 0.12, 1); P(L, BOX(), 0x2a2420, 0, -0.2, 0, 0.1, 0.14, 0.1, 0, 0, 0, 1); P(L, BOX(), 0xffd890, 0, -0.2, 0, 0.08, 0.1, 0.11); break;
    case 'dagger': P(L, BOX(), iron, 0, -0.2, 0, 0.035, 0.24, 0.008, 0, 0, 0, 1); P(L, BOX(), 0x3a2618, 0, -0.02, 0, 0.03, 0.1, 0.03); break;
    case 'mace': P(L, CYL(0.02, 0.02, 6), w, 0, -0.18, 0, 1, 0.5, 1); P(L, SPH(7, 5), iron, 0, -0.44, 0, 0.07, 0.07, 0.07, 0, 0, 0, 1); break;
    default: return null;
  }
  const g = bake('tool:' + k.tool + k.role, L, 0), o = new THREE.Mesh(g, g.groups.length > 1 ? mats().slice(0, 2) : mats()[g.groups[0].materialIndex]); o.name = 'Tool'; return o;
}

export function buildHumanModel(k) {
  const root = new THREE.Group(), body = new THREE.Group(), M = mats(); body.name = 'Body'; root.add(body);
  const sig = (o) => JSON.stringify(o), b = k.build, kb = sig([k.build, k.skin, k.shirt, k.pants, k.belt, k.over, k.overCol, k.armor, k.metal, k.trim, k.cloak, k.fur, k.back, k.bare, k.sex]);
  mesh('Mesh_Torso', 't' + kb, (L) => torso(L, k), 0.3, body);
  mesh('Mesh_Head', 'h' + sig([k.skin, k.hair, k.beard, k.head, k.headCol, k.paint, k.scar, k.metal, k.armor, k.sex, k.overCol]), (L) => headParts(L, k), 0.2, body, 0, 1.84, 0);
  const kl = sig([b.thick, b.hip, k.sex, k.skin, k.shirt, k.pants, k.boots, k.over, k.overCol, k.armor, k.metal, k.bare, k.rolled, k.gloves, k.poor]);
  const ax = 0.3 * b.sh, lx = 0.11 * b.hip;
  for (const [l, x, y, arm] of [['ArmL', ax, 1.53, 1], ['ArmR', -ax, 1.53, 1], ['LegL', lx, 0.8, 0], ['LegR', -lx, 0.8, 0]]) {
    const piv = new THREE.Group(); piv.name = 'Pivot_' + l; piv.position.set(x, y, 0); body.add(piv);
    mesh('Mesh_' + l, (arm ? 'a' : 'l') + kl, (L) => limb(L, k, !!arm), arm ? 0.25 : 0.35, piv);
    const st = new THREE.Mesh(CYL(0.1, 0.11, 7), M[2]); st.scale.y = 0.16; st.name = 'Mesh_Stump_' + l; st.position.y = -0.05; st.visible = false; piv.add(st);
    const pr = new THREE.Mesh(CYL(0.05, 0.08, 6), M[3]); pr.scale.y = 0.66; pr.name = 'Mesh_Prosthetic_' + l; pr.position.y = -0.38 - (l[0] === 'L' ? 0.05 : 0); pr.visible = false; piv.add(pr);
  }
  const sR = new THREE.Object3D(); sR.name = 'Socket_HandR'; sR.position.set(0, -0.7, 0.1); body.getObjectByName('Pivot_ArmR').add(sR);
  const sL = new THREE.Object3D(); sL.name = 'Socket_HandL'; sL.position.set(0, -0.7, 0.1); body.getObjectByName('Pivot_ArmL').add(sL);
  for (const [n, x, y, z] of [['Socket_Back', 0, 1.3, -0.25], ['Socket_Head', 0, 2.05, 0], ['Socket_Lantern', 0.35, 0.95, 0.2]]) { const o = new THREE.Object3D(); o.name = n; o.position.set(x, y, z); body.add(o); }
  const tl = !k.weapon && tool(k); if (tl) { tl.position.set(0, 0.045, -0.09); sR.add(tl); }
  root.userData.height = k.height;
  return root;
}
buildHumanModel.cacheSize = () => BAKED.size;
