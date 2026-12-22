// www/src/gear_pack.js — Les armes, boucliers, outils et sacs modelés (www/models/gear_pack.glb, fabriqué par scripts/make_gear.mjs) :
// un maillage pour tous, une texture pour tous. Chaque objet y est rangé en trois lots de triangles : mat (bois, cuir, toile), métal
// (laiton, fer noir) et métal teinté (gris clair peint, multiplié par la couleur de la matière : bronze, fer, acier, argent…). Ici on
// découpe l'objet demandé en pièces du kit [géométrie, couleur, matrice, métal] : gfx_carry_kit les fond avec le reste, sur les mêmes
// matériaux et dans le même appel de dessin. Tant que le fichier n'est pas arrivé (ou sous Node), gearPack rend null et chaque appelant
// garde ses volumes simples ; à l'arrivée gearPack.rev change et ce qui est porté se remonte.
// Repère d'un objet : origine = prise de la main (arme, outil), +Y vers la pointe ou le fer, +Z tranchant ou face ; sac : origine au
// contact du corps, +Z s'en éloigne. Mesures : gear_data.js.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';

const CUT = new Map(), NOW = [], ID = new THREE.Matrix4(); let P = null, asked = null;
const WHITE = typeof document !== 'undefined' && typeof ImageData !== 'undefined' ? new ImageData(new Uint8ClampedArray([255, 255, 255, 255]), 1, 1) : null;

// La texture commune : un point blanc d'abord, l'atlas ensuite. Les matériaux du kit (et leurs copies, gfx_grip.solidMat) la gardent.
function atlas() {
  const t = new THREE.Texture(WHITE); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4;
  t.name = 'gear_atlas'; if (WHITE) t.needsUpdate = true; return t;
}

// Sommets d'un lot (indices relatifs à v0) recopiés dans une géométrie à part : seuls ceux dont le lot se sert.
function lot(v0, i0, n) {
  if (!n) return null;
  const at = new Map(), src = [], idx = new Uint16Array(n);
  for (let k = 0; k < n; k++) { const v = P.idx.getX(i0 + k); let j = at.get(v); if (j === undefined) { j = src.length; at.set(v, j); src.push(v0 + v); } idx[k] = j; }
  const pos = new Float32Array(src.length * 3), nor = new Float32Array(src.length * 3), uv = new Float32Array(src.length * 2);
  src.forEach((v, j) => {
    pos[j * 3] = P.pos.getX(v) * P.k; pos[j * 3 + 1] = P.pos.getY(v) * P.k; pos[j * 3 + 2] = P.pos.getZ(v) * P.k;
    nor[j * 3] = P.nor.getX(v); nor[j * 3 + 1] = P.nor.getY(v); nor[j * 3 + 2] = P.nor.getZ(v); uv[j * 2] = P.uv.getX(v); uv[j * 2 + 1] = P.uv.getY(v);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.userData.atlas = 1; return g;
}
function cut(key, sheath) {
  const k = sheath ? key + '|s' : key; let c = CUT.get(k); if (c) return c;
  const it = sheath ? P.items[key].s : P.items[key], [i0, a, b, d] = it.i; c = [lot(it.v[0], i0, a), lot(it.v[0], i0 + a, b), lot(it.v[0], i0 + a + b, d)]; CUT.set(k, c); return c;
}

// Pièces de l'objet `key` (base d'arme, t_<outil>, sac…) ; o : { met : couleur du métal teinté, wood : arme de bois (rien ne brille),
// sheath : 1 dans son fourreau, 2 le fourreau seul }. null tant que le fichier n'est pas là ou si l'objet n'y est pas.
export function gearPack(key, o = {}) {
  if (!P) { gearPack.load(); return null; }
  const it = P.items[key]; if (!it) return null;
  const out = [], add = (c) => { if (c[0]) out.push([c[0], 0xffffff, ID, 0]); if (c[1]) out.push([c[1], 0xffffff, ID, 1]); if (c[2]) out.push([c[2], o.met ?? 0x80848a, ID, o.wood ? 0 : 1]); };
  if (o.sheath !== 2 || !it.s) add(cut(key, 0)); if (o.sheath && it.s) add(cut(key, 1));
  return out;
}
gearPack.has = (key) => !!(P && P.items[key]);
gearPack.map = atlas(); gearPack.rev = 0;
gearPack.on = (f) => { NOW.push(f); if (P) f(); }; // f : à l'arrivée du fichier
gearPack.use = (gltf) => { // le fichier lu : aussi pour les planches et les tests, qui le chargent eux-mêmes
  const n = gltf && gltf.scene && gltf.scene.getObjectByName('gear_pack'); if (!n || !n.userData.items) return false;
  const g = n.geometry, A = g.attributes, m = n.material.map; P = { pos: A.position, nor: A.normal, uv: A.uv, idx: g.index, k: n.scale.x, items: n.userData.items }; CUT.clear();
  if (m && m.image) { const t = gearPack.map; t.dispose(); t.image = m.image; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; }
  gearPack.rev++; for (const f of NOW) f(); return true;
};
gearPack.load = () => asked || (asked = typeof document === 'undefined' ? Promise.resolve(false) // un seul essai par page ; sans fichier, les volumes simples restent
  : new Promise((res) => new GLTFLoader().load('./models/gear_pack.glb', (g) => res(gearPack.use(g)), undefined, () => res(false))));
