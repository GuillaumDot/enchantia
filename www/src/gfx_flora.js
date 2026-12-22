// www/src/gfx_flora.js — Végétation par biome (biome.js) : arbres Grok (sapin, tordu, mort, chênes, bouleau, saule), souches, roseaux,
// rochers, herbes, fleurs, fougères, buissons, cailloux. 1 InstancedMesh par calque, placement par hash (déterministe, 0 alloc).
// Les .glb sont « cuits » (gfx_flora_bake.js) et remplacent le repli dès leur arrivée. Calques à cartes (Bloc 4) : 2 InstancedMesh,
// tronc opaque fixe + cartes de feuilles (atlas veg_leaf_atlas, alphaTest, double face, vent).
import * as THREE from '../vendor/three.module.min.js';
import { roomAt } from './interiors.js';
import { patchDarkDioramaMaterial, SURF_KIND } from './gfx_materials.js';
import { getAssetSync, getInstancedSource } from './asset_manifest.js';
import { bake, proc, floraMaterial, loadCards } from './gfx_flora_bake.js';
import { treeSpecies, BIOME } from './biome.js';
import { wildCell } from './wild.js'; import { natureCut, seasonLeaf } from './gfx_flora_life.js';
import { roadWeeds, waterFlora, saplingOf } from './gfx_flora_wild.js'; import { groundFlora } from './gfx_flora_meadow.js';
import { edgeFlora } from './gfx_flora_edge.js'; import { treeLook, lowBiome } from './flora_kind.js'; import { floraCap } from './flora_cap.js';
import { featAt, featCode, FEAT, FC } from './biome_feat.js'; import { getCell } from './grid.js';
import { groundSmooth } from './loco.js';
import { bumpReg, bumpReset, bumpAdd } from './bumps.js';

// [nom, clé glb | null, max instances, vent, ombre portée, tramage feuillage, repli si calque à cartes (Bloc 4)]
const LAYERS = [
  ['pine', 'tree_pine', 520, 1, 1, 1], ['pine2', 'tree_pine_02', 340, 1, 1, 1], ['pine3', 'tree_pine_03', 340, 1, 1, 1], ['swamp', 'dead_tree_swamp', 160, 0, 1, 0], ['twisted', 'tree_twisted_01', 320, 1, 1, 1], ['dead', 'tree_dead_01', 220, 0, 1, 0],
  ['stump', 'stump_01', 140, 0, 1, 0], ['reeds', 'reeds_01', 560, 1, 0, 0], ['rock', 'rock_large', 300, 0, 1, 0], ['log', 'log_fallen_01', 90, 0, 1, 0], ['mush', 'mushroom_cluster_01', 140, 0, 0, 0], ['lily', null, 320, 0, 0, 0],
  ['flower', null, 900, 1, 0, 0], ['brush', null, 500, 1, 0, 0], ['pebble', null, 600, 0, 0, 0], // v22.2 : joncs de berge, touffe des sols mouillés, nénuphars, souche fraîche, filon entamé
  ['reedbank', 'prop_reeds_bank', 420, 1, 0, 0], ['tuft', 'prop_wetland_tuft', 420, 1, 0, 0], ['lilyp', 'prop_water_lilies', 200, 0, 0, 0], ['stumpn', 'prop_stump_notched', 60, 0, 1, 0], ['veinm', 'prop_ore_vein_mined', 40, 0, 1, 0],
  ['grass1', 'grass_clump_01', 1700, 1, 0, 0, 'grass'], ['grass2', 'grass_clump_02', 1700, 1, 0, 0, 'grass'], ['fern', 'fern_01', 900, 1, 0, 0, 'fern'],
  ['bush1', 'bush_01', 380, 1, 1, 1, 'bush'], ['bush2', 'bush_02', 380, 1, 1, 1, 'bush'], ['bush3', 'bush_03', 380, 1, 1, 1, 'bush'],
  ['oak1', 'tree_oak_01', 280, 1, 1, 1, 'tree'], ['oak2', 'tree_oak_02', 280, 1, 1, 1, 'tree'], ['oak3', 'tree_oak_03', 280, 1, 1, 1, 'tree'],
  ['birch', 'tree_birch_01', 380, 1, 1, 1, 'tree'], ['willow', 'tree_willow_01', 280, 1, 1, 1, 'tree']
];
const LI = {}; LAYERS.forEach((l, i) => { LI[l[0]] = i; });
const REG = [0, 0.09, 0.16, 0.27, 0.46]; // taille d'un arbre abattu qui repousse, par jour (stades pousse -> jeune arbre)
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const _c = new THREE.Color(), _w = new THREE.Color(1, 1, 1), EMPTY = new THREE.BufferGeometry();
const hc = (x, y, k) => { let h = (x * 374761393 + y * 668265263 + k * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const LEAFY = /^(reedbank|tuft|lilyp)$/; // feuilles des .glb v22.2 : double face

const BUSH = ['bush1', 'bush2', 'bush3'], OAK = ['oak1', 'oak2', 'oak3'], PINE = ['pine', 'pine2', 'pine3'];

export function createFlora(ctx) {
  const mk = (geo, mat, max, cast) => {
    const im = new THREE.InstancedMesh(geo, mat, max);
    im.count = 0; im.frustumCulled = false; im.castShadow = !!cast; im.receiveShadow = true; im.setColorAt(0, _w);
    ctx.scene.add(im); return im;
  };
  ctx.flora = LAYERS.map(([name, key, max, sway, cast, dither, fb]) => {
    const L = floraLayer(mk, name, key, floraCap(name, max), sway, cast, dither, fb); if (NO_GRIP.test(name)) L.im.userData.noGrip = true; L.name = name; return L; // herbes, fleurs, buissons : pas des prises (climb_grip.js)
  });
  ctx.floraKind = -1;
  return ctx.flora;
}
const NO_GRIP = /^(reed|tuft|mush|lily|flower|brush|pebble|grass|fern|bush)/;
function floraLayer(mk, name, key, max, sway, cast, dither, fb) {
  if (fb) { // calque à cartes : repli procédural (im) puis tronc (im) + feuilles (im2) dès que le .glb est cuit
    loadCards(key);
    const im = mk(bake(proc(fb), fb !== 'tree' && fb !== 'bush'), floraMaterial(false, THREE.DoubleSide, sway && fb !== 'tree', dither), max, cast);
    const im2 = mk(EMPTY, floraMaterial(true, THREE.DoubleSide, sway, dither), max, cast); im2.visible = false;
    return { im, im2, key, max, n: 0, procedural: true, cards: true };
  }
  const glb = key ? getAssetSync(key) : null; // lance aussi le chargement du .glb
  const geo = bake(glb || proc(name), name === 'flower' || name === 'lily');
  const mat = patchDarkDioramaMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.02, side: key && !LEAFY.test(name) ? THREE.FrontSide : THREE.DoubleSide }), { sway: !!sway, dither: !!dither }); // feuilles des .glb v22.2 : double face
  return { im: mk(geo, mat, max, cast), key, max, n: 0, procedural: !glb || !!(glb.userData && glb.userData.procedural) };
}

export function beginFlora(ctx) { for (const l of ctx.flora) l.n = 0; if (!ctx.bumps) ctx.bumps = ctx.hmap.bumps = bumpReg(); bumpReset(ctx.bumps, 'f'); floraCap.begin(ctx); } // bosses : bumps.js (loco, pieds)
const BUMPY = { rock: 'dome', stump: 'flat', stumpn: 'flat', veinm: 'dome', log: 'log' }, _b = new THREE.Box3();
const TRUNK_R = { pine: 0.28, pine2: 0.28, pine3: 0.26, oak1: 0.34, oak2: 0.36, oak3: 0.34, birch: 0.2, willow: 0.36, twisted: 0.3, dead: 0.24, swamp: 0.32 }; // rayon réel du tronc (m), jamais le feuillage
function bump(ctx, l, shape, px, py, pz, sx, sy, sz, a) { // la bosse que fait ce rocher, cette souche, ce tronc : sa vraie section au sol
  const g = l.im.geometry; if (l.bbg !== g) { if (!g.boundingBox) g.computeBoundingBox(); l.bb = _b.copy(g.boundingBox).clone(); l.bbg = g; }
  const b = l.bb, k = shape === 'log' ? 1 : 0.85, ex = (b.max.x - b.min.x) * 0.5 * sx * k, ez = (b.max.z - b.min.z) * 0.5 * sz * k, mx = (b.max.x + b.min.x) * 0.5 * sx, mz = (b.max.z + b.min.z) * 0.5 * sz, c = Math.cos(a), s = Math.sin(a);
  const h = py + b.max.y * sy - groundSmooth(ctx.hmap, px, pz), along = ex >= ez; // l'axe long du modèle : x ou z local
  bumpAdd(ctx.bumps, 'f', px + mx * c + mz * s, pz - mx * s + mz * c, along ? a + Math.PI / 2 : a, along ? ex : ez, along ? ez : ex, h, shape);
}

let LEAF = null; const _l = new THREE.Color();
function emit(ctx, layer, x, y, k, px, py, pz, sx, sy, sz, tint) {
  const l = ctx.flora[LI[layer]]; if (!floraCap.room(l, x, y, k)) return; // calque plein : éclaircie partout, jamais une bande vide
  const a = hc(x, y, k) * 6.283; _q.setFromAxisAngle(_up, a);
  if (BUMPY[layer] && ctx.bumps) bump(ctx, l, BUMPY[layer], px, py, pz, sx, sy, sz, a);
  else if (TRUNK_R[layer] && sx >= 0.35 && ctx.bumps) { const tr = TRUNK_R[layer] * sx; bumpAdd(ctx.bumps, 'f', px, pz, a, tr, tr, 3 * sy, 'cyl'); }
  _p.set(px, py, pz); _s.set(sx, sy, sz); _m.compose(_p, _q, _s);
  l.im.setMatrixAt(l.n, _m); l.im.setColorAt(l.n, tint);
  if (l.im2) { l.im2.setMatrixAt(l.n, _m); l.im2.setColorAt(l.n, LEAF || tint); } // feuillage de saison (gfx_flora_life.js), le tronc garde sa teinte
  l.n++;
}
const put = (ctx, layer, x, y, gy, k, sx, sy, sz, ox, oz, tint) => emit(ctx, layer, x, y, k, x * 2 + ox, gy + groundSmooth(ctx.gmap, x * 2 + ox, y * 2 + oz) - G0, y * 2 + oz, sx, sy, sz, tint); // posé sur la pente, pas à la hauteur du centre de la case
const F = { put, putAbs: (ctx, layer, x, y, wy, k, sx, sy, sz, ox, oz, tint) => emit(ctx, layer, x, y, k, x * 2 + ox, wy, y * 2 + oz, sx, sy, sz, tint) }; // putAbs : à la surface de l'eau

let G0 = 0; // hauteur du sol au centre de la case en cours
// Une case : décor selon biome + surface + couverture, posé sur le relief continu (top = hauteur du sol au centre de la case).
export function addFloraCell(ctx, seed, x, y, v, top) {
  const surf = v & 15, cover = (v >> 10) & 3, b = lowBiome.at(seed, x, y), bi = b.b;
  ctx.floraKind = -1; G0 = top;
  if (surf === 4) { const i = ((y & 63) << 6) | (x & 63); if (ctx.wmap && !(cover === 3)) waterFlora(F, ctx, x, y, b, ctx.wmap[i], top); return 0; } // eau : roseaux, nénuphars (pas sous un pont)
  if ((v >> 20) & 1 && roomAt(x, y)) return 0; // sol d'une maison visitable : ni herbe ni relief (gfx_interior)
  const rel = 0, gy = top, st = wildCell(ctx.grid, x, y, v); // stade de reconquête (wild.js)
  const ft = featAt(seed, x, y), fc = ft ? featCode(ft, x, y, featAt.d) : 0, fk = ft ? ft.k : 0; // curiosité naturelle (biome_feat.js)
  if (surf === 0) ctx.floraKind = fc === FC.ASH ? 4 : fk === FEAT.GROVE || fk === FEAT.STONES ? 3 : (bi === BIOME.DEEPWOOD && b.r > 0.55) || ((bi === BIOME.MARSH || bi === BIOME.BOG) && b.r > 0.6) ? 3 : bi === BIOME.HEATH ? (b.r < 0.35 ? 1 : 9) // cendre / mousse / boue / herbe sèche
    : bi === BIOME.DEEPWOOD || (bi === BIOME.PINEWOOD && b.f > 0.45) || (bi === BIOME.BIRCH && b.f > 0.5) || (st === 4 && b.m > 0.4 && bi !== BIOME.HEATH) ? 10 : bi === BIOME.SHORE ? 9 : -1; // litière de feuilles sous couvert et sous le fourré
  else if (surf === 1) ctx.floraKind = fc === FC.ASH ? 4 : fc === FC.FLOOR && fk === FEAT.RUIN ? 7 : bi === BIOME.HIGHLAND ? 7 : bi === BIOME.SHORE ? SURF_KIND.sand : -1; // cendre, dallage, sable
  const el = (v >> 4) & 7; if ((getCell.sidx(v) && (v >> 20) & 3) || (el && el !== 7)) return rel; // structure ou élément actif : sol nu ; le grisou (7) ne se voit pas, le rocher reste
  const h1 = hc(x, y, 11), h2 = hc(x, y, 12), h3 = hc(x, y, 13), jx = (h2 - 0.5) * 1.1, jz = (h3 - 0.5) * 1.1;
  const cut = ctx.grid && ctx.grid.cut, rc = cut && cut[x + ',' + y]; // ressource récoltée (interact_env) : souche, branches cassées, gravats
  if (rc) {
    if (rc[0] === 'tree') { const e = 5 - (rc[2] - (ctx.grid.day | 0)); put(ctx, e <= 1 ? 'stumpn' : 'stump', x, y, gy, 1, 1 + h1 * 0.3, 0.9 + h2 * 0.3, 1 + h1 * 0.3, jx, jz, _w); // abattu d'hier ou d'aujourd'hui : entaille au bois clair, copeaux
      if (e >= 1 && e <= 4) put(ctx, saplingOf(b, h3), x, y, gy, 2, REG[e], REG[e], REG[e], -jz * 0.6, jx * 0.6, _w); } // l'arbre abattu repousse par stades
    else if (rc[0] === 'bush') put(ctx, 'brush', x, y, gy, 3, 0.45 + h1 * 0.2, 0.3 + h2 * 0.15, 0.45 + h3 * 0.2, jx, jz, _c.setRGB(0.55, 0.45, 0.32));
    else if (rc[0] === 'grass') { if (rc[2] - (ctx.grid.day | 0) >= 2) put(ctx, 'brush', x, y, gy - 0.04, 3, 0.7 + h1 * 0.3, 0.12, 0.35 + h2 * 0.15, jx, jz, _c.setRGB(0.78, 0.68, 0.42)); } // andain du jour de fauche
    else if (rc[0] === 'fall' || rc[0] === 'seed' || rc[0] === 'snag') natureCut(F, ctx, rc, x, y, gy, saplingOf(b, h3), h1, h2, h3, jx, jz); // chablis, semis, chicot (forest_life.js)
    else if (rc[0] === 'rubble') { put(ctx, 'pebble', x, y, gy, 5, 1.6 + h2, 1.2, 1.6 + h3, jx, jz, _w); if (rc[1] === 1) put(ctx, 'veinm', x, y, gy - 0.04, 4, 0.42 + h2 * 0.08, 0.34 + h3 * 0.08, 0.42 + h1 * 0.08, -jz, jx, _w); else put(ctx, 'rock', x, y, gy - 0.05, 4, 0.18 + h2 * 0.1, 0.12 + h3 * 0.1, 0.2 + h1 * 0.1, -jz, jx, _c.setScalar(0.8)); } // filon de minerai vidé (rc[1] = 1) : ce qu'il en reste
  }
  const dark = fc === FC.ASH ? 0.42 : lowBiome.shade(b);
  if (cover === 3 && fc === FC.BLOCK && fk !== FEAT.STONES && fk !== FEAT.RUIN) { put(ctx, 'rock', x, y, gy - 0.2, 4, 1 + h2 * 0.5, 0.9 + h3 * 0.9, 1 + h1 * 0.5, jx * 0.3, jz * 0.3, _c.setScalar(0.8 + h2 * 0.3)); return rel; } // chaos, tanière
  if (cover === 2) { // arbre (case bloquante côté gameplay)
    const grove = fk === FEAT.GROVE, tp = grove ? -1 : treeLook.planted(x, y), sp = fc === FC.ASH ? 2 : grove ? 1 : treeLook.sp(b, h1, x, y), k = (0.85 + h2 * 0.6) * (grove ? 1.55 : treeSpecies.scale(b) * treeLook.grow(b, h2, x, y)), row = tp ? 1 : 0.25, tall = 0.9 + h3 * 0.45;
    const sv = b.st - 0.5; _c.setRGB(dark * (0.9 + h3 * 0.12 + sv * 0.14), dark * (0.93 + h2 * 0.1 - sv * 0.06), dark * (0.88 + h1 * 0.1 - sv * 0.1)); // teinte du peuplement, un peu de chaque arbre
    const lf = grove ? OAK[(h3 * 3) | 0] : treeLook(b, sp, hc(x, y, 15), x, y), kf = lf === 'birch' ? 0.8 : lf ? 0.72 : 1; // feuillus à cartes (6,3 m) ramenés vers le sapin
    const bogT = sp === 2 && (bi === BIOME.BOG || bi === BIOME.MARSH) && fc !== FC.ASH; // arbres noyés du marais
    LEAF = lf ? seasonLeaf(_l.copy(_c), ctx.grid.fs | 0, hc(x, y, 18), st === 0) : null; // feuillus : printemps, automne roux, hiver ; vergers en fleurs
    put(ctx, lf || (sp === 0 ? PINE[(hc(x, y, 17) * 3) | 0] : sp === 1 ? 'twisted' : bogT ? 'swamp' : 'dead'), x, y, gy, 1, k * kf, k * tall * kf, k * kf, jx * row, jz * row, _c); LEAF = null; // jusqu'à 0,55 m du centre de la case : la forêt ne suit plus la trame ; un verger garde ses rangs
    if (tp < 0 && (bi === BIOME.PINEWOOD || bi === BIOME.DEEPWOOD) && h2 < 0.55) put(ctx, 'fern', x, y, gy, 2, 0.5 + h1 * 0.5, 0.9 + h3 * 0.6, 0.5 + h1 * 0.5, -jz, jx, _c.setScalar(dark));
    return rel;
  }
  const wet = b.e < 0.24 || b.w > 0.55 || bi === BIOME.MARSH || bi === BIOME.BOG || fc === FC.SHORE;
  if (cover === 1) { // broussailles : roseaux au bord de l'eau, buissons en forêt / prairie, branchages secs en lande
    if (wet) put(ctx, h3 < 0.5 ? 'reedbank' : 'reeds', x, y, gy, 3, 0.9 + h1 * 0.5, 0.9 + h2 * 0.6, 0.9 + h1 * 0.5, jx, jz, _w);
    else if (bi === BIOME.HEATH || bi === BIOME.HIGHLAND || bi === BIOME.SHORE) put(ctx, 'brush', x, y, gy, 3, 0.7 + h1 * 0.6, 0.7 + h2 * 0.5, 0.7 + h1 * 0.6, jx, jz, _w);
    else put(ctx, BUSH[(hc(x, y, 16) * 3) | 0], x, y, gy, 3, 0.8 + h1 * 0.7, 0.7 + h2 * 0.6, 0.8 + h3 * 0.6, jx, jz, seasonLeaf(_c.setRGB(dark * (0.85 + h3 * 0.3), dark * (0.9 + h1 * 0.2), dark * 0.9), ctx.grid.fs | 0, h2, false));
  }
  if (surf === 3 || surf === 6) { // affleurements rocheux
    if (h1 < 0.4) put(ctx, 'rock', x, y, gy - 0.1, 4, 0.45 + h2 * 0.5, 0.4 + h3 * 0.6, 0.45 + h3 * 0.4, jx, jz, _c.setScalar(0.85 + h2 * 0.3));
    else if (h1 < 0.75) put(ctx, 'pebble', x, y, gy, 5, 1 + h2, 1, 1 + h3, jx, jz, _w);
    return rel;
  }
  if (surf === 9 || surf === 2) { // dalles de ville nettes, route et son gravier ; lieu délaissé : les herbes reprennent
    if (st) roadWeeds(F, ctx, x, y, gy, b, st); else if (surf === 2 && h1 < 0.06) put(ctx, 'pebble', x, y, gy, 5, 0.7, 0.7, 0.7, jx * 1.4, jz * 1.4, _w);
    return rel;
  }
  if (!edgeFlora(F, ctx, x, y, gy, b, v, st)) groundFlora(F, ctx, x, y, gy, b, v, st, ft, fc, cover); // lieu tenu par les hommes (gfx_flora_edge.js), sinon la nature (gfx_flora_meadow.js)
  return rel;
}

export function commitFlora(ctx) {
  for (const l of ctx.flora) for (const im of l.im2 ? [l.im, l.im2] : [l.im]) {
    im.count = l.n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }
  floraCap.sent(ctx);
}

export function upgradeFlora(ctx) { // .glb Grok arrivé : remplace la géométrie de repli (1 calque par frame au plus)
  if (!ctx.flora) return false;
  for (const l of ctx.flora) {
    if (l.cards) { // espèce à cartes : tronc opaque (absent pour herbes, fougère, buissons) + cartes de feuilles
      if (!l.procedural) continue;
      const v = loadCards(l.key); if (!v) continue;
      l.procedural = false; if (v.failed) continue; // .glb absent : le repli reste
      l.im.geometry.dispose(); l.im.geometry = v.trunk || EMPTY; l.im.visible = !!v.trunk;
      if (v.trunk) { l.im.material.dispose(); l.im.material = floraMaterial(false, THREE.FrontSide, false, LAYERS[ctx.flora.indexOf(l)][5]); }
      if (v.leaves) { l.im2.geometry = v.leaves; l.im2.visible = true; }
      return true;
    }
    if (!l.key || !l.procedural || !getInstancedSource(l.key)) continue;
    const a = getAssetSync(l.key); if (!a || a.userData.procedural) continue;
    l.im.geometry.dispose(); l.im.geometry = bake(a, false); l.procedural = false;
    return true;
  }
  return false;
}
