// www/src/tree_pose.js — L'arbre d'une case, tel qu'on le voit (pur : ni rendu, ni page) : essence, place dans la case, cap, taille. Un
// seul tirage pour tous : gfx_flora.js le dessine, collide.js sait par où l'on passe, climb_site.js jusqu'où l'on monte. La case d'un
// arbre garde son drapeau Occ (il y a un tronc : abri, bois à couper, vue coupée), mais on ne bute que sur le tronc : elle ne se ferme
// que si, les racines ôtées, un corps n'y tient plus (foot.cellShut, mêmes mesures que le reste du décor).
//   treePose(seed, x, y, b, fc, fk, out)   out : { lf calque de gfx_flora, k modèle, ox, oz (m, depuis le centre de la case), rot, sx, sy, sz, sp }
//   treePose.at(seed, x, y)                la même, biome et curiosité lus sur place (objet partagé : lire tout de suite)
//   treeShut(seed, x, y)                   la case de cet arbre se ferme-t-elle au pas ? (mémoire par case)
import { sampleBiome, treeSpecies, BIOME } from './biome.js';
import { featAt, featCode, FEAT, FC } from './biome_feat.js';
import { footDiscs, cellShut } from './foot.js';

export const TREE_KEY = Object.freeze({ pine: 'tree_pine', pine2: 'tree_pine_02', pine3: 'tree_pine_03', swamp: 'dead_tree_swamp', twisted: 'tree_twisted_01', dead: 'tree_dead_01',
  oak1: 'tree_oak_01', oak2: 'tree_oak_02', oak3: 'tree_oak_03', birch: 'tree_birch_01', willow: 'tree_willow_01' });
const OAK = ['oak1', 'oak2', 'oak3'], PINE = ['pine', 'pine2', 'pine3'], B = {}, P = {};
export const treeHash = (x, y, k) => { let h = (x * 374761393 + y * 668265263 + k * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const hc = treeHash;

function broadleaf(b, sp, h) { // feuillus selon biome, eau proche et température (sinon sapin / tordu / mort de treeSpecies)
  const bi = b.b; if (sp === 2) return null;
  if (sp === 1 && b.w > 0.5 && bi !== BIOME.HIGHLAND && h < 0.7) return 'willow'; // ripisylve : saules au bord des rivières et lacs
  if (bi === BIOME.MEADOW) return b.t < 0.38 ? (h < 0.5 ? 'birch' : null) : h < 0.3 ? 'birch' : OAK[(h * 10) % 3 | 0];
  if (bi === BIOME.PINEWOOD) return sp === 0 && h < 0.12 ? 'birch' : null;
  if (bi === BIOME.DEEPWOOD) return sp === 1 && h < 0.8 ? OAK[(h * 30) % 3 | 0] : null; // chênaie sombre ; le tordu (pyramide basse) reste rare
  if (bi === BIOME.MARSH) return sp === 1 && (h < 0.85 || b.w > 0.5) ? 'willow' : null; // marais : saules partout près de l'eau
  if (bi === BIOME.HEATH) return sp === 1 && h < 0.4 ? 'birch' : null;
  if (bi === BIOME.BIRCH) return sp === 1 ? (h < 0.82 ? 'birch' : OAK[(h * 30) % 3 | 0]) : null; // boulaie : troncs blancs, quelques chênes
  if (bi === BIOME.SHORE) return 'willow';
  return null;
}

export function treePose(seed, x, y, b, fc, fk, out = {}) {
  const h1 = hc(x, y, 11), h2 = hc(x, y, 12), h3 = hc(x, y, 13), bi = b.b, grove = fk === FEAT.GROVE, sp = fc === FC.ASH ? 2 : grove ? 1 : treeSpecies(b, h1);
  const k = (0.85 + h2 * 0.6) * (grove ? 1.55 : treeSpecies.scale(b)), tall = 0.9 + h3 * 0.45, lf = grove ? OAK[(h3 * 3) | 0] : broadleaf(b, sp, hc(x, y, 15)), kf = lf === 'birch' ? 0.8 : lf ? 0.72 : 1; // feuillus (6,3 m) ramenés vers le sapin
  const bog = sp === 2 && (bi === BIOME.BOG || bi === BIOME.MARSH) && fc !== FC.ASH; // arbres noyés du marais
  out.leafy = !!lf; out.lf = lf || (sp === 0 ? PINE[(hc(x, y, 17) * 3) | 0] : sp === 1 ? 'twisted' : bog ? 'swamp' : 'dead'); out.k = TREE_KEY[out.lf]; out.sp = sp;
  out.ox = (h2 - 0.5) * 1.1; out.oz = (h3 - 0.5) * 1.1; out.rot = hc(x, y, 1) * 6.283; // jusqu'à 0,55 m du centre de la case : la forêt ne suit pas la trame
  out.sx = out.sz = k * kf; out.sy = k * tall * kf; return out;
}
treePose.at = (seed, x, y, out = P) => { const ft = featAt(seed, x, y), fc = ft ? featCode(ft, x, y, featAt.d) : 0; return treePose(seed, x, y, sampleBiome(seed, x, y, B), fc, ft ? ft.k : 0, out); };

const MEMO = new Map(); let memoSeed = -1;
export function treeShut(seed, x, y) {
  if (seed !== memoSeed || MEMO.size > 60000) { MEMO.clear(); memoSeed = seed; }
  const c = (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0; let v = MEMO.get(c);
  if (v === undefined) { const p = treePose.at(seed, x, y); MEMO.set(c, v = cellShut.close(footDiscs.any(p.k, x + p.ox / 2, y + p.oz / 2, p.rot, p.sx, p.sz), x, y)); }
  return v;
}
