// www/src/tree_pose.js — L'arbre d'une case, tel qu'on le voit (pur : ni rendu, ni page) : essence, place dans la case, cap, taille. Un
// seul tirage pour tous : gfx_flora.js le dessine, collide.js sait par où l'on passe, climb_site.js jusqu'où l'on monte. La case d'un
// arbre garde son drapeau Occ (il y a un tronc : abri, bois à couper, vue coupée), mais on ne bute que sur le tronc : elle ne se ferme
// que si, les racines ôtées, un corps n'y tient plus (foot.cellShut, mêmes mesures que le reste du décor).
// L'essence et la taille viennent de flora_kind.treeLook : vergers en rangs, bosquets de village, arbres de haie et de place, vétérans.
//   treePose(seed, x, y, b, fc, fk, out)   out : { lf calque de gfx_flora, k modèle, ox, oz (m, depuis le centre de la case), rot, sx, sy, sz, sp,
//                                          tp genre planté (treeLook.planted : -1 sauvage, 0 verger…) }
//   treePose.at(seed, x, y)                la même, biome et curiosité lus sur place (objet partagé : lire tout de suite)
//   treeShut(seed, x, y)                   la case de cet arbre se ferme-t-elle au pas ? (mémoire par case)
import { sampleBiome, treeSpecies, BIOME } from './biome.js';
import { featAt, featCode, FEAT, FC } from './biome_feat.js';
import { footDiscs, cellShut } from './foot.js';
import { treeLook } from './flora_kind.js';

export const TREE_KEY = Object.freeze({ pine: 'tree_pine', pine2: 'tree_pine_02', pine3: 'tree_pine_03', swamp: 'dead_tree_swamp', twisted: 'tree_twisted_01', dead: 'tree_dead_01',
  oak1: 'tree_oak_01', oak2: 'tree_oak_02', oak3: 'tree_oak_03', birch: 'tree_birch_01', willow: 'tree_willow_01' });
const OAK = ['oak1', 'oak2', 'oak3'], PINE = ['pine', 'pine2', 'pine3'], B = {}, P = {};
export const treeHash = (x, y, k) => { let h = (x * 374761393 + y * 668265263 + k * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const hc = treeHash;

export function treePose(seed, x, y, b, fc, fk, out = {}) {
  const h1 = hc(x, y, 11), h2 = hc(x, y, 12), h3 = hc(x, y, 13), bi = b.b, grove = fk === FEAT.GROVE, tp = grove ? -1 : treeLook.planted(x, y), sp = fc === FC.ASH ? 2 : grove ? 1 : treeLook.sp(b, h1, x, y), row = tp ? 1.1 : 0.275;
  const k = (0.85 + h2 * 0.6) * (grove ? 1.55 : treeSpecies.scale(b) * treeLook.grow(b, h2, x, y)), tall = 0.9 + h3 * 0.45, lf = grove ? OAK[(h3 * 3) | 0] : treeLook(b, sp, hc(x, y, 15), x, y), kf = lf === 'birch' ? 0.8 : lf ? 0.72 : 1; // feuillus (6,3 m) ramenés vers le sapin
  const bog = sp === 2 && (bi === BIOME.BOG || bi === BIOME.MARSH) && fc !== FC.ASH; // arbres noyés du marais
  out.leafy = !!lf; out.lf = lf || (sp === 0 ? PINE[(hc(x, y, 17) * 3) | 0] : sp === 1 ? 'twisted' : bog ? 'swamp' : 'dead'); out.k = TREE_KEY[out.lf]; out.sp = sp; out.tp = tp;
  out.ox = (h2 - 0.5) * row; out.oz = (h3 - 0.5) * row; out.rot = hc(x, y, 1) * 6.283; // jusqu'à 0,55 m du centre de la case : la forêt ne suit pas la trame ; un verger garde ses rangs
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
