// www/src/item_pack.js — Les objets posés au sol, sur les étals et dans la main, modelés (www/models/item_pack.glb, fabriqué par
// scripts/make_items.mjs) : un maillage et un atlas pour les 32. Comme dans gear_pack.js, chaque objet y est rangé en trois lots de
// triangles : mat, métal, teinté (gris clair peint, multiplié ici par la couleur de la chose : métal du lingot et des pépites du
// minerai, boisson du flacon, potion de la fiole, drap de l'habit plié, matière de l'armure).
// itemPack(clé du jeu, n, échelle) rend un groupe prêt à poser (deux maillages au plus : mat, brillant ; n exemplaires côte à côte),
// ou null tant que le fichier n'est pas arrivé, sous Node, ou si l'objet n'a pas de modèle : l'appelant garde alors ses volumes
// simples (gfx_ground_items.js, gfx_ground_kit.js). À l'arrivée du fichier itemPack.rev change : ce qui est montré se refait.
// Repère d'un objet : posé à Y = 0, long selon X, à sa taille de la fiche (grossi par l'appelant comme les volumes simples).
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { patchDarkDioramaMaterial } from './gfx_materials.js';
import { TINT, level } from './gfx_ground_kit.js';
import { garb } from './textile.js';

const CUT = new Map(), NOW = [], _c = new THREE.Color(); let P = null, asked = null, MATS = null;
const WHITE = typeof document !== 'undefined' && typeof ImageData !== 'undefined' ? new ImageData(new Uint8ClampedArray([255, 255, 255, 255]), 1, 1) : null;
function atlas() { // un point blanc d'abord, l'atlas ensuite : les deux matières la gardent
  const t = new THREE.Texture(WHITE); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4;
  t.name = 'item_atlas'; if (WHITE) t.needsUpdate = true; return t;
}
const mats = () => MATS || (MATS = [patchDarkDioramaMaterial(new THREE.MeshLambertMaterial({ name: 'item_matte', vertexColors: true, map: itemPack.map }), { grain: false }),
  patchDarkDioramaMaterial(new THREE.MeshStandardMaterial({ name: 'item_shine', vertexColors: true, map: itemPack.map, roughness: 0.36, metalness: 0.5 }), { grain: false })]);

// Objet du jeu -> [modèle, couleur du lot teinté, 1 = lot teinté sans éclat, couleur du reste, échelle] ; null s'il n'a pas de modèle.
const ALIAS = { roast: 'meat', salt: 'grain_sack', wheat: 'grain_sack', wheat_seed: 'grain_sack', stew: 'bowl', porridge: 'bowl', herb: 'herbs', linen: 'cloth_roll', lockpick: 'lockpicks', paper: 'letter', chest: 'chest_small', pelt: 'hide', leather: 'hide', charcoal: 'ore' };
const LIQ = { ale: 0xb8853a, wine: 0x8a2a3c, mead: 0xe0b040, oil: 0xb8b040, water: 0x7aa8d8 }, POT = [0xb060d8, 0x40b888, 0xd84858, 0x4888d8, 0xd8b040];
const FUR = { pelt: 0x9a8670, leather: 0xffd2a4 }, SMALL = { salt: 0.6, wheat_seed: 0.6 }, COAL = 0x2a2a2e;
const SUIT = { gambeson: [0xb8a078, 1], leather: [0x8a5a34, 1], mail: [0x8e949c, 0], plate: [0xc2c8d0, 0] };
const HELM = { cap: [0x8a5a34, 1], skullcap: [TINT.iron, 0], nasal: [TINT.iron, 0], kettle: [TINT.iron, 0], bascinet: [TINT.steel, 0], greathelm: [TINT.steel, 0] };
function specOf(k) {
  if (LIQ[k]) return ['flask', LIQ[k]];
  if (ALIAS[k]) return [ALIAS[k], k === 'charcoal' ? COAL : undefined, k === 'charcoal' ? 1 : 0, FUR[k], SMALL[k] || 1];
  if (/^(potion|prep)_/.test(k)) { let h = 0; for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) >>> 0; return ['vial', POT[h % 5]]; }
  if (k.startsWith('wr_')) return [/^wr_(cpt|chro|abc|grim|jrn)_/.test(k) ? 'book' : 'letter']; // écrits (wr_store.js) : relié ou feuille cachetée
  if (k.startsWith('sc_')) return ['map']; if (k.startsWith('key_')) return ['key'];
  if (k.startsWith('cl_')) { const g = garb(k.slice(3)); return ['garb_folded', g ? g.col : 0xc8b890, 1]; } // habit cousu : à la teinte de son étoffe
  const u = k.lastIndexOf('_'), base = u < 0 ? k : k.slice(0, u), end = k.slice(u + 1);
  if (base === 'ore') return ['ore', end === 'coal' ? COAL : end === 'iron' ? 0xc8703c : TINT[end] || 0xb08a60, end === 'coal' ? 1 : 0];
  if (base === 'ingot') return ['ingot', TINT[end] || TINT.iron];
  if (base === 'helm') return HELM[end] ? ['helm_flat', ...HELM[end]] : null;
  if (SUIT[base]) return ['armor_folded', ...SUIT[base]];
  return P.items[k] ? [k] : null;
}

// Une géométrie par matière (mate, brillante) pour la liste L = [[modèle, x, z, lacet, échelle, teinte, terne, reste]] ; gardée sous `sig`.
function bake(sig, L) {
  let G = CUT.get(sig); if (G) return G;
  const B = [[[], [], [], [], []], [[], [], [], [], []]];
  for (const [m, x, z, yaw, s, c2, dull, c0] of L) {
    const it = P.items[m], [i0, a, b, d] = it.i, cs = Math.cos(yaw), sn = Math.sin(yaw), k = P.k * s;
    for (const [from, n, mat, hex] of [[i0, a, 0, c0], [i0 + a, b, 1, c0], [i0 + a + b, d, dull ? 0 : 1, c2]]) {
      if (!n) continue; const T = B[mat], at = new Map(); _c.setHex(hex ?? 0xffffff);
      for (let q = 0; q < n; q++) {
        const v = it.v[0] + P.idx.getX(from + q); let j = at.get(v);
        if (j === undefined) {
          j = T[0].length / 3; at.set(v, j); const px = P.pos.getX(v) * k, pz = P.pos.getZ(v) * k, nx = P.nor.getX(v), nz = P.nor.getZ(v);
          T[0].push(px * cs + pz * sn + x, P.pos.getY(v) * k, pz * cs - px * sn + z); T[1].push(nx * cs + nz * sn, P.nor.getY(v), nz * cs - nx * sn);
          T[2].push(P.uv.getX(v), P.uv.getY(v)); T[3].push(_c.r, _c.g, _c.b);
        }
        T[4].push(j);
      }
    }
  }
  G = B.map((T) => { if (!T[4].length) return null; const g = new THREE.BufferGeometry(); ['position', 'normal', 'uv', 'color'].forEach((n, i) => g.setAttribute(n, new THREE.Float32BufferAttribute(T[i], i === 2 ? 2 : 3))); g.setIndex(T[4]); g.computeBoundingSphere(); return g; });
  CUT.set(sig, G); return G;
}
const SLOT = [[0, 0, 0], [0.8, 0.45, 1.1], [-0.75, 0.55, 2.4], [0.1, -0.9, 3.9]]; // exemplaires d'un tas : écart en largeurs et profondeurs du modèle, lacet

export function itemPack(key, n = 1, scale = 1) {
  if (!P) { itemPack.load(); return null; }
  const sp = specOf(String(key)); if (!sp || !P.items[sp[0]]) return null;
  const [m, c2, dull = 0, c0, k = 1] = sp, b = P.items[m].box, w = (b[3] - b[0]) * k, d = (b[5] - b[2]) * k, N = Math.max(1, Math.min(n | 0, 4)), L = [];
  for (let i = 0; i < N; i++) L.push([m, SLOT[i][0] * w, SLOT[i][1] * d, SLOT[i][2], k, c2, dull, c0]);
  const G = bake([m, N, c2, dull, c0, k].join('|'), L), M = mats(), g = new THREE.Group();
  G.forEach((q, i) => { if (q) { const o = new THREE.Mesh(q, M[i]); o.receiveShadow = true; g.add(o); } });
  g.scale.setScalar(scale); g.userData.item = m; return g;
}
// Le tas de ground.js ({ shape, key, n, mix }) quand le pack sait le montrer : minerai, lingots, peaux et laine, herbes, bûches ou planches seules.
itemPack.heap = (g, scale = 1) => {
  const s = g.shape, k = s === 'wood' ? (g.mix.log && g.mix.plank ? '' : g.mix.plank ? 'plank' : 'log') : s === 'sheaf' ? (g.key === 'herb' ? 'herb' : '') : s === 'ore' || s === 'ingot' || s === 'hide' ? g.key : '';
  return k ? itemPack(k, s === 'ingot' ? (g.n > 3 ? 2 : 1) : level(g.n), scale) : null; // le lingot du pack est déjà une pile de trois
};
itemPack.has = (key) => !!(P && specOf(String(key)));
itemPack.model = (key) => { const sp = P && specOf(String(key)); return sp ? sp[0] : ''; };
itemPack.map = atlas(); itemPack.rev = 0;
itemPack.on = (f) => { NOW.push(f); if (P) f(); }; // f : à l'arrivée du fichier
itemPack.use = (gltf) => { // le fichier lu : aussi pour les planches et les tests, qui le chargent eux-mêmes ; use(null) l'oublie
  if (!gltf) { if (P) { P = null; CUT.clear(); itemPack.rev++; } asked = null; return false; }
  const n = gltf && gltf.scene && gltf.scene.getObjectByName('item_pack'); if (!n || !n.userData.items) return false;
  const g = n.geometry, A = g.attributes, m = n.material.map; P = { pos: A.position, nor: A.normal, uv: A.uv, idx: g.index, k: n.scale.x, items: n.userData.items }; CUT.clear();
  if (m && m.image) { const t = itemPack.map; t.dispose(); t.image = m.image; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; }
  itemPack.rev++; for (const f of NOW) f(); return true;
};
itemPack.load = () => asked || (asked = typeof document === 'undefined' ? Promise.resolve(false) // un seul essai par page ; sans fichier, les volumes simples restent
  : new Promise((res) => new GLTFLoader().load('./models/item_pack.glb', (g) => res(itemPack.use(g)), undefined, () => res(false))));
