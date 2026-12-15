// www/src/gfx_ground_kit.js — Volumes des objets au sol : chaque forme est une liste de pièces simples (boîte, cylindre, cône,
// boule, roche, anneau, arc, dôme) fondues en une géométrie à couleurs de sommet, mate ou métal : un ou deux appels de dessin par
// tas. Ici les matières en vrac (bois, pierre, minerai, lingots, gerbes, peaux, os, pièces, flèches) et le sac ; les objets seuls
// sont dans gfx_ground_items.js. Une pièce = [forme, couleur, sx, sy, sz, x, y, z, rx, ry, rz, métal]. Unité : le mètre.
import * as THREE from '../vendor/three.module.min.js';
import { applyDarkDioramaRecipe } from './asset_manifest.js';

export const H = Math.PI / 2;
export const TINT = { wood: 0x8f6d44, bronze: 0xb8873f, iron: 0x9aa0a8, steel: 0xc6ccd4, silver: 0xe0e4ea, starsteel: 0x86a8ff, flesh: 0xc9a07c, coal: 0x1e1e22, copper: 0xc27a3c, gold: 0xe0b848 };
const BARK = 0x6b4a2e, CUT = 0xcfa96c, PLANK = 0xb08a58, STONE = 0x8f8c86, STONE2 = 0x74716c, CLOTH = 0xa27c4a, ROPE = 0xd2bc8e, BONE = 0xe2dac2, SHAFT = 0xb89868;
const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color();
const BASE = {}, GEO = new Map(), MAT = {}, LIFT = 1.35; // palette Dark Diorama très sombre : on relève les teintes pour que l'objet se détache du sol
const MAKE = { box: () => new THREE.BoxGeometry(1, 1, 1), cyl: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 8), tap: () => new THREE.CylinderGeometry(0.26, 0.5, 1, 8), cone: () => new THREE.ConeGeometry(0.5, 1, 7),
  sph: () => new THREE.IcosahedronGeometry(0.5, 1), rock: () => new THREE.DodecahedronGeometry(0.5, 0), tor: () => new THREE.TorusGeometry(0.5, 0.09, 5, 12), arc: () => new THREE.TorusGeometry(0.5, 0.045, 4, 10, Math.PI),
  dome: () => new THREE.SphereGeometry(0.5, 8, 4, 0, Math.PI * 2, 0, H) };
const prim = (k) => BASE[k] || (BASE[k] = ((g) => (g.index ? g.toNonIndexed() : g))(MAKE[k]()));

function bake(parts) { // -> [géométrie mate, géométrie métal] (null si vide)
  const T = [[[], [], []], [[], [], []]];
  for (const [k, col, sx, sy, sz, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, metal = 0] of parts) {
    const g = prim(k), P = g.attributes.position, Nn = g.attributes.normal, o = T[metal ? 1 : 0];
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz)); _n.getNormalMatrix(_m); _c.setHex(col);
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i); const sh = (0.78 + 0.22 * (_v.y + 0.5)) * LIFT; // le dessous un peu plus sombre : le volume se lit sans texture
      _v.applyMatrix4(_m); o[0].push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(Nn, i).applyMatrix3(_n).normalize(); o[1].push(_v.x, _v.y, _v.z);
      o[2].push(_c.r * sh, _c.g * sh, _c.b * sh);
    }
  }
  return T.map((o) => { if (!o[0].length) return null; const g = new THREE.BufferGeometry(); ['position', 'normal', 'color'].forEach((a, i) => g.setAttribute(a, new THREE.Float32BufferAttribute(o[i], 3))); g.computeBoundingSphere(); return g; });
}

// Objet 3D d'une liste de pièces ; `sig` met la géométrie en cache (deux tas identiques la partagent).
export function buildParts(sig, parts, scale = 1) {
  let G = GEO.get(sig); if (!G) { G = bake(typeof parts === 'function' ? parts() : parts); GEO.set(sig, G); }
  const fresh = !MAT.a; if (fresh) { MAT.a = new THREE.MeshStandardMaterial({ name: 'ground_matte', vertexColors: true }); MAT.b = new THREE.MeshStandardMaterial({ name: 'ground_shine', vertexColors: true }); }
  const g = new THREE.Group();
  if (G[0]) g.add(new THREE.Mesh(G[0], MAT.a)); if (G[1]) g.add(new THREE.Mesh(G[1], MAT.b));
  applyDarkDioramaRecipe(g, {}); g.scale.setScalar(scale);
  if (fresh || MAT.b.metalness !== 0.5) { MAT.b.metalness = 0.5; MAT.b.roughness = 0.36; } // métal lisible sans carte d'environnement (0,85 le rendait noir)
  return g;
}
buildParts.stats = () => ({ shapes: GEO.size });

export const level = (n) => (n <= 1 ? 1 : n <= 3 ? 2 : n <= 7 ? 3 : 4); // 1 · 2-3 · 4-7 · 8 et plus : le tas grossit par paliers
const jit = (i, k) => (((i * 73 + k * 151) % 17) / 17 - 0.5); // écart fixe : deux tas de même contenu sont identiques

function wood(g) { // bûches en pyramide (écorce + cœur clair aux deux bouts), planches empilées à côté
  const L = Math.min(g.mix.log | 0, 6), P = Math.min(g.mix.plank | 0, 6), out = [], slot = [[-0.25, 0.12], [0, 0.12], [0.25, 0.12], [-0.125, 0.33], [0.125, 0.33], [0, 0.54]], oz = L && P ? -0.22 : 0;
  for (let i = 0; i < L; i++) { const [z, y] = L <= 2 ? [(i - (L - 1) / 2) * 0.26, 0.12] : slot[i], a = jit(i, 1) * 0.12, x = jit(i, 2) * 0.1; out.push(['cyl', BARK, 0.23, 0.96, 0.23, x, y, z + oz, 0, a, H], ['cyl', CUT, 0.17, 0.985, 0.17, x, y, z + oz, 0, a, H]); }
  for (let i = 0; i < P; i++) out.push(['box', i & 1 ? PLANK : 0xa07c4c, 1.05, 0.045, 0.2, jit(i, 3) * 0.08, 0.03 + i * 0.05, (L ? 0.5 : 0) + jit(i, 4) * 0.06, 0, jit(i, 5) * 0.22, 0]);
  return out;
}
function stone(g) { // cailloux en tas, pierres taillées en assise
  const S = Math.min(g.mix.stone | 0, 6), B = Math.min(g.mix.stone_block | 0, 5), out = [], R = [[0, 0, 0.36, 0], [0.3, 0.12, 0.27, 0], [-0.27, 0.16, 0.3, 0], [0.06, -0.3, 0.25, 0], [0.08, 0.02, 0.24, 0.26], [-0.1, -0.08, 0.2, 0.24]];
  for (let i = 0; i < S; i++) { const [x, z, r, y] = R[i]; out.push(['rock', i % 3 ? STONE : STONE2, r, r * 0.74, r * 0.9, x, r * 0.3 + y, z + (B ? -0.2 : 0), i * 1.3, i * 2.1, 0]); }
  for (let i = 0; i < B; i++) out.push(['box', i & 1 ? 0xaaa69e : 0x9c9890, 0.36, 0.2, 0.24, (i % 2 - 0.5) * 0.4 * (i < 4 ? 1 : 0), 0.1 + (i >> 1) * 0.21, (S ? 0.36 : 0) + ((i >> 1) & 1) * 0.06, 0, (i >> 1) & 1 ? H : jit(i, 6) * 0.1, 0]);
  return out;
}
function ore(g) { // gangue sombre piquée de minerai à sa couleur ; charbon : blocs noirs
  const tint = TINT[g.key === 'charcoal' ? 'coal' : g.key.slice(4)] || 0x8a5a44, n = level(g.n) + 1, out = [], R = [[0, 0, 0.34], [0.28, 0.1, 0.25], [-0.24, 0.15, 0.27], [0.04, -0.27, 0.22], [0.06, 0.02, 0.2]];
  const coal = tint === TINT.coal, iron = g.key === 'ore_iron';
  for (let i = 0; i < n; i++) { const [x, z, r] = R[i], y = i === 4 ? 0.3 : r * 0.3; out.push(['rock', coal ? 0x26262a : 0x5e5852, r, r * 0.78, r * 0.92, x, y, z, i * 1.7, i * 0.9, 0]);
    if (!coal) for (let k = 0; k < 2; k++) out.push(['rock', iron ? 0xa8603c : tint, r * 0.34, r * 0.3, r * 0.34, x + Math.cos(i * 2 + k * 2.6) * r * 0.36, y + r * 0.22, z + Math.sin(i * 2 + k * 2.6) * r * 0.36, k, i, 0, iron ? 0 : 1]); }
  return out;
}
function ingot(g) { // lingots croisés par lits de deux
  const n = Math.min(g.n, 6), c = TINT[g.key.slice(6)] || TINT.iron, out = [];
  for (let i = 0; i < n; i++) { const lay = i >> 1, side = (i & 1) - 0.5, solo = n === 1 ? 0 : 1; out.push(['box', c, 0.34, 0.085, 0.14, lay & 1 ? 0 : side * 0.19 * solo, 0.045 + lay * 0.09, lay & 1 ? side * 0.19 : 0, 0, lay & 1 ? H : 0, 0, 1]); }
  return out;
}
const PLANT = { wheat: [0xd0ae54, 0xe0c46c], reed: [0x7f8e4c, 0x9a8a5a], flax: [0x9aa27a, 0x9cb0d8], fodder: [0xa09450, 0xb0a460], herb: [0x4f8040, 0x79a85a] };
function sheaf(g) { // gerbes liées, couchées côte à côte
  const n = Math.min(level(g.n), 3), [c, c2] = PLANT[g.key] || PLANT.wheat, out = [], small = g.key === 'herb' ? 0.6 : 1;
  for (let i = 0; i < n; i++) { const z = (i - (n - 1) / 2) * 0.26 * small, a = jit(i, 7) * 0.3; out.push(['tap', c, 0.2 * small, 0.7 * small, 0.2 * small, 0, 0.1 * small + (i === 2 ? 0.02 : 0), z, 0, a, H], ['sph', c2, 0.3 * small, 0.24 * small, 0.3 * small, 0.36 * small * Math.cos(a), 0.11 * small, z - 0.36 * small * Math.sin(a)], ['cyl', ROPE, 0.19 * small, 0.05, 0.19 * small, 0, 0.1 * small, z, 0, a, H]); }
  return out;
}
const SKIN = { pelt: 0x6e5238, hide: 0xa07e58, leather: 0x7c5230, wool: 0xe2dcc8 };
function hide(g) { // peaux à plat l'une sur l'autre, la dernière roulée ; laine en flocons
  const c = SKIN[g.key] || SKIN.hide, n = level(g.n), out = [];
  if (g.key === 'wool') { for (let i = 0; i < n + 1; i++) out.push(['sph', c, 0.3, 0.24, 0.3, Math.cos(i * 2.1) * 0.17, 0.12 + (i === 3 ? 0.16 : 0), Math.sin(i * 2.1) * 0.17]); return out; }
  out.push(['cyl', c, 0.82, 0.035, 0.6, 0, 0.02, 0, 0, 0.4, 0], ['box', c, 0.2, 0.03, 0.16, 0.42, 0.02, 0.2, 0, 0.9, 0], ['box', c, 0.2, 0.03, 0.16, -0.4, 0.02, -0.22, 0, 0.5, 0]);
  if (n > 1) out.push(['cyl', 0x8a6a4a, 0.66, 0.035, 0.5, 0.06, 0.055, -0.04, 0, -0.5, 0]);
  if (n > 2) out.push(['cyl', c, 0.17, 0.62, 0.17, -0.02, 0.16, 0.05, 0, 0.9, H], ['cyl', 0xd8c8a8, 0.13, 0.64, 0.13, -0.02, 0.16, 0.05, 0, 0.9, H]);
  return out;
}
function bone(g) { // os longs croisés ; bois de cerf et défenses : pointes courbes
  const n = Math.min(g.n, 4), out = [];
  for (let i = 0; i < n; i++) {
    const a = i * 1.15 + 0.3, x = jit(i, 8) * 0.2, z = jit(i, 9) * 0.2, y = 0.05 + i * 0.03;
    if (g.key === 'bones') { out.push(['cyl', BONE, 0.05, 0.5, 0.05, x, y, z, 0, a, H]); for (const e of [-1, 1]) out.push(['sph', BONE, 0.1, 0.085, 0.1, x + Math.cos(a) * 0.25 * e, y, z - Math.sin(a) * 0.25 * e]); }
    else out.push(['cone', g.key === 'tusk' ? 0xece6d2 : 0xc8b490, 0.09, 0.5, 0.09, x, y + 0.03, z, 0.25, a, H], ['cone', g.key === 'tusk' ? 0xece6d2 : 0xc8b490, 0.06, 0.26, 0.06, x + Math.cos(a) * 0.1, y + 0.12, z - Math.sin(a) * 0.1, 0.9, a, H - 0.7]);
  }
  return out;
}
function coin(g) { // pièces éparses autour d'une petite pile
  const n = Math.min(3 + level(g.n) * 3, 14), out = [];
  for (let i = 0; i < n; i++) { const st = i < 3, r = st ? 0 : 0.09 + (i - 3) * 0.022, a = i * 2.4; out.push(['cyl', i % 4 === 1 ? 0xd89a50 : TINT.copper, 0.12, 0.016, 0.12, Math.cos(a) * r, st ? 0.01 + i * 0.017 : 0.01, Math.sin(a) * r, st ? 0 : jit(i, 1) * 0.3, 0, st ? 0 : jit(i, 2) * 0.3, 1]); }
  return out;
}
function arrows(g) { // botte liée : fûts, pointes de fer, empennage (rouge pour les carreaux)
  const n = Math.min(Math.max(2, level(g.n) * 2), 7), bolt = g.key === 'bolt', len = bolt ? 0.42 : 0.78, out = [];
  for (let i = 0; i < n; i++) {
    const z = (i - (n - 1) / 2) * 0.035, y = 0.03 + (i % 3) * 0.022, a = jit(i, 3) * 0.1, cx = Math.cos(a), sx = Math.sin(a);
    out.push(['cyl', SHAFT, 0.018, len, 0.018, 0, y, z, 0, a, H], ['cone', TINT.iron, 0.04, 0.09, 0.04, cx * (len / 2 + 0.04), y, z - sx * (len / 2 + 0.04), 0, a, -H, 1], ['box', bolt ? 0xb04030 : 0xe6dfd0, 0.12, 0.05, 0.006, -cx * (len / 2 - 0.07), y, z + sx * (len / 2 - 0.07), 0, a, 0]);
  }
  out.push(['cyl', ROPE, 0.11, 0.03, n * 0.035 + 0.08, 0, 0.05, 0, 0, 0, H]);
  return out;
}
export function sack(n) { // sac de toile noué, affaissé ; il grossit avec ce qu'il contient
  const S = n <= 3 ? 0.17 : n <= 8 ? 0.21 : 0.26;
  return [['sph', CLOTH, S * 2.1, S * 1.75, S * 2, 0, S * 0.78, 0], ['sph', 0x8e6c40, S * 1.5, S * 1.2, S * 1.45, 0.02, S * 1.42, 0.01], ['tap', 0xb08a56, S * 0.6, S * 0.42, S * 0.6, 0.03, S * 2.2, 0.02, Math.PI, 0, 0.18],
    ['tor', ROPE, S * 0.52, S * 0.52, S * 0.9, 0.03, S * 2.0, 0.02, H, 0, 0], ['box', 0x74562f, S * 0.5, S * 0.42, 0.02, S * 0.2, S * 0.75, S * 0.99, -0.12, 0.2, 0.1], ['sph', CLOTH, S * 0.9, S * 0.5, S * 0.8, -S * 0.75, S * 0.26, S * 0.3]];
}
export const HEAPS = { wood, stone, ore, ingot, sheaf, hide, bone, coin, arrows };
