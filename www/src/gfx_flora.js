// www/src/gfx_flora.js — Végétation par biome (biome.js) : arbres Grok (sapin, tordu, mort), souches, roseaux, rochers,
// herbes, fleurs, fougères, buissons, cailloux. 1 InstancedMesh par calque (≈ 12 draw calls), placement par hash (déterministe, 0 alloc).
// Les .glb sont « cuits » en une géométrie unique (couleurs de sommets x couleur matériau) et remplacent le repli dès leur arrivée.
import * as THREE from '../vendor/three.module.min.js';
import { patchDarkDioramaMaterial, GLOBAL_UNIFORMS } from './gfx_materials.js';
import { getAssetSync, getInstancedSource } from './asset_manifest.js';
import { sampleBiome, treeSpecies, BIOME } from './biome.js';

// [nom, clé glb | null, max instances, vent, ombre portée, tramage feuillage]
const LAYERS = [
  ['pine', 'tree_pine', 700, 1, 1, 1], ['twisted', 'tree_twisted_01', 320, 1, 1, 1], ['dead', 'tree_dead_01', 220, 0, 1, 0],
  ['stump', 'stump_01', 140, 0, 1, 0], ['reeds', 'reeds_01', 360, 1, 0, 0], ['rock', 'rock_large', 300, 0, 1, 0],
  ['grass', null, 3200, 1, 0, 0], ['flower', null, 900, 1, 0, 0], ['fern', null, 900, 1, 0, 0],
  ['bush', null, 700, 1, 1, 1], ['brush', null, 500, 1, 0, 0], ['pebble', null, 600, 0, 0, 0]
];
const LI = {}; LAYERS.forEach((l, i) => { LI[l[0]] = i; });
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const _c = new THREE.Color(), _v = new THREE.Vector3(), _nm = new THREE.Matrix3(), _w = new THREE.Color(1, 1, 1), S = {};
const hc = (x, y, k) => { let h = (x * 374761393 + y * 668265263 + k * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// Teintes (linéaires après x0.55 « Dark Diorama ») : herbe par biome, fleurs, feuillage.
const GRASS = [0x8a9a48, 0x6a7c3c, 0x587038, 0x84804a, 0x8e8652, 0x968050];
const FLOWERS = [0xd8c060, 0xe8e4d8, 0x9a6ab8, 0xc05040, 0x7a90d0];

function bake(root, upNormals) { // fusionne tous les maillages (matrices, quantification, couleurs) en 1 géométrie
  root.updateMatrixWorld(true);
  const P = [], N = [], C = [], I = []; let base = 0;
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, col = g.attributes.color;
    const mc = (Array.isArray(o.material) ? o.material[0] : o.material).color || _w;
    _nm.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < pos.count; i++) {
      _v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); P.push(_v.x, _v.y, _v.z);
      if (upNormals || !nor) N.push(0, 1, 0); else { _v.fromBufferAttribute(nor, i).applyMatrix3(_nm).normalize(); N.push(_v.x, _v.y, _v.z); }
      if (col) C.push(mc.r * col.getX(i), mc.g * col.getY(i), mc.b * col.getZ(i)); else C.push(mc.r, mc.g, mc.b);
    }
    if (g.index) for (let j = 0; j < g.index.count; j++) I.push(g.index.getX(j) + base);
    else for (let j = 0; j < pos.count; j++) I.push(j + base);
    base += pos.count;
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); out.setIndex(base > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1));
  out.computeBoundingSphere();
  return out;
}

function blades(grp, n, w, h, bend, hex, spread) { // touffe : lames dégradées (pied sombre -> pointe claire), courbées
  const m = new THREE.MeshBasicMaterial({ color: hex });
  for (let i = 0; i < n; i++) {
    const g = new THREE.PlaneGeometry(w, h, 1, 2).translate(0, h / 2, 0), p = g.attributes.position, c = [];
    for (let j = 0; j < p.count; j++) { const t = p.getY(j) / h; p.setZ(j, t * t * bend); p.setX(j, p.getX(j) * (1 - t * 0.85)); c.push(0.62 + t * 0.5, 0.66 + t * 0.5, 0.6 + t * 0.35); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    const o = new THREE.Mesh(g, m); o.rotation.y = i * 2.4; o.position.set(Math.cos(i * 2.4) * spread * (i % 2 ? 1 : 0.5), 0, Math.sin(i * 2.4) * spread * (i % 2 ? 0.5 : 1)); grp.add(o);
  }
  return grp;
}

function proc(name) { // replis procéduraux (aucun .glb pour ces calques)
  const g = new THREE.Group(), M = (hex) => new THREE.MeshBasicMaterial({ color: hex });
  if (name === 'grass') blades(g, 10, 0.09, 0.5, 0.16, 0xffffff, 0.3);
  else if (name === 'fern') blades(g, 8, 0.22, 0.85, 0.45, 0x4a7034, 0.03);
  else if (name === 'flower') for (let i = 0; i < 6; i++) { const o = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), M(0xffffff)); o.position.set(Math.cos(i * 2.4) * 0.18 * (1 + (i & 1)), 0.26 + (i % 3) * 0.07, Math.sin(i * 2.4) * 0.18 * (1 + (i & 1))); o.scale.y = 0.55; g.add(o); }
  else if (name === 'bush') for (let i = 0; i < 4; i++) { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42 - i * 0.04, 0), M(i & 1 ? 0x34482a : 0x3e5530)); o.position.set((i % 2 - 0.5) * 0.5, 0.3 + (i >> 1) * 0.22, ((i >> 1) - 0.5) * 0.4); o.scale.y = 0.8; g.add(o); }
  else if (name === 'brush') for (let i = 0; i < 7; i++) { const o = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.03, 0.9, 3).translate(0, 0.45, 0), M(0x3a2c1e)); o.rotation.set(0, i * 0.9, 0.35 + (i % 3) * 0.2, 'YXZ'); g.add(o); }
  else for (let i = 0; i < 3; i++) { const o = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16 - i * 0.03, 0), M(0x5e5a52)); o.position.set((i - 1) * 0.22, 0.05, (i % 2) * 0.15); o.scale.y = 0.6; g.add(o); }
  return g;
}

export function createFlora(ctx) {
  ctx.flora = LAYERS.map(([name, key, max, sway, cast, dither]) => {
    const glb = key ? getAssetSync(key) : null; // lance aussi le chargement du .glb
    const geo = bake(glb || proc(name), name === 'grass' || name === 'flower' || name === 'fern');
    const mat = patchDarkDioramaMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.02, side: key ? THREE.FrontSide : THREE.DoubleSide }), { sway: !!sway, dither: !!dither });
    const im = new THREE.InstancedMesh(geo, mat, max);
    im.count = 0; im.frustumCulled = false; im.castShadow = !!cast; im.receiveShadow = true; im.setColorAt(0, _w);
    ctx.scene.add(im);
    return { im, key, max, n: 0, procedural: !glb || !!(glb.userData && glb.userData.procedural) };
  });
  ctx.floraKind = -1;
  return ctx.flora;
}

export function beginFlora(ctx) { for (const l of ctx.flora) l.n = 0; }

function put(ctx, layer, x, y, gy, k, sx, sy, sz, ox, oz, tint) {
  const l = ctx.flora[LI[layer]]; if (l.n >= l.max) return;
  _q.setFromAxisAngle(_up, hc(x, y, k) * 6.283);
  _p.set(x * 2 + ox, gy, y * 2 + oz); _s.set(sx, sy, sz); _m.compose(_p, _q, _s);
  l.im.setMatrixAt(l.n, _m); l.im.setColorAt(l.n++, tint);
}

// Une case : décor selon biome + surface + couverture. Renvoie le micro-relief (m) à ajouter à la hauteur du bloc de sol.
export function addFloraCell(ctx, seed, x, y, v, top) {
  const surf = v & 15, cover = (v >> 10) & 3, b = sampleBiome(seed, x, y, S), bi = b.b;
  ctx.floraKind = -1;
  if (surf === 4) return 0;
  const rel = surf === 2 ? 0 : (b.r - 0.5) * 0.3, gy = top + rel, tier = ctx.tier | 0, winter = GLOBAL_UNIFORMS.uWinterFactor.value > 0.45;
  if (surf === 0) ctx.floraKind = (bi === BIOME.DEEPWOOD && b.r > 0.55) || (bi === BIOME.MARSH && b.r > 0.6) ? 3 : bi === BIOME.HEATH ? (b.r < 0.35 ? 1 : 9) // mousse / boue / herbe sèche
    : bi === BIOME.DEEPWOOD || (bi === BIOME.PINEWOOD && b.f > 0.45) ? 10 : -1; // litière de feuilles sous couvert
  else if (surf === 1 && bi === BIOME.HIGHLAND) ctx.floraKind = 7;
  if ((v >>> 24 && (v >> 20) & 3) || (v >> 4) & 7) return rel; // structure ou élément actif : sol nu
  const h1 = hc(x, y, 11), h2 = hc(x, y, 12), h3 = hc(x, y, 13), jx = (h2 - 0.5) * 1.1, jz = (h3 - 0.5) * 1.1;
  const dark = bi === BIOME.DEEPWOOD ? 0.82 : bi === BIOME.HIGHLAND ? 0.9 : 1;
  if (cover === 2) { // arbre (case bloquante côté gameplay)
    const sp = treeSpecies(b, h1), k = 0.85 + h2 * 0.6, tall = 0.9 + h3 * 0.45;
    _c.setRGB(dark * (0.9 + h3 * 0.2), dark * (0.92 + h2 * 0.16), dark * (0.9 + h1 * 0.15));
    put(ctx, sp === 0 ? 'pine' : sp === 1 ? 'twisted' : 'dead', x, y, gy, 1, k, k * tall, k, jx * 0.4, jz * 0.4, _c);
    if ((bi === BIOME.PINEWOOD || bi === BIOME.DEEPWOOD) && h2 < 0.55) put(ctx, 'fern', x, y, gy, 2, 0.8 + h1, 0.8 + h3 * 0.5, 0.8 + h1, -jz, jx, _c.setScalar(dark));
    return rel;
  }
  const wet = b.e < 0.24 || bi === BIOME.MARSH, forest = bi === BIOME.PINEWOOD || bi === BIOME.DEEPWOOD;
  if (cover === 1) { // broussailles : roseaux au bord de l'eau, buissons en forêt / prairie, branchages secs en lande
    if (wet) put(ctx, 'reeds', x, y, gy, 3, 0.9 + h1 * 0.5, 0.9 + h2 * 0.6, 0.9 + h1 * 0.5, jx, jz, _w);
    else if (bi === BIOME.HEATH || bi === BIOME.HIGHLAND) put(ctx, 'brush', x, y, gy, 3, 0.7 + h1 * 0.6, 0.7 + h2 * 0.5, 0.7 + h1 * 0.6, jx, jz, _w);
    else put(ctx, 'bush', x, y, gy, 3, 0.8 + h1 * 0.7, 0.7 + h2 * 0.6, 0.8 + h3 * 0.6, jx, jz, _c.setRGB(dark * (0.85 + h3 * 0.3), dark * (0.9 + h1 * 0.2), dark * 0.9));
  }
  if (surf === 3 || surf === 6) { // affleurements rocheux
    if (h1 < 0.4) put(ctx, 'rock', x, y, gy - 0.1, 4, 0.45 + h2 * 0.5, 0.4 + h3 * 0.6, 0.45 + h3 * 0.4, jx, jz, _c.setScalar(0.85 + h2 * 0.3));
    else if (h1 < 0.75) put(ctx, 'pebble', x, y, gy, 5, 1 + h2, 1, 1 + h3, jx, jz, _w);
    return rel;
  }
  if (surf === 2) { if (h1 < 0.06) put(ctx, 'pebble', x, y, gy, 5, 0.7, 0.7, 0.7, jx * 1.4, jz * 1.4, _w); return rel; }
  const hr = hc(x, y, 14);
  if (hr < (bi === BIOME.HIGHLAND ? 0.05 : bi === BIOME.HEATH ? 0.03 : 0.008) && b.c < 0.5) put(ctx, 'rock', x, y, gy - 0.15, 6, 0.3 + h1 * 0.35, 0.3 + h2 * 0.4, 0.3 + h3 * 0.3, jx, jz, _c.setScalar(0.9 + h1 * 0.2));
  else if (forest && hr > 0.955) put(ctx, 'stump', x, y, gy, 6, 0.9 + h1 * 0.4, 0.9 + h2 * 0.3, 0.9 + h1 * 0.4, jx, jz, _w);
  if (wet && cover !== 1 && h3 < 0.3) put(ctx, 'reeds', x, y, gy, 7, 0.7 + h1 * 0.4, 0.7 + h2 * 0.4, 0.7 + h1 * 0.4, -jx, -jz, _w);
  if (forest && cover !== 1 && h2 < (bi === BIOME.DEEPWOOD ? 0.5 : 0.28)) put(ctx, 'fern', x, y, gy, 8, 0.7 + h3 * 0.6, 0.6 + h1 * 0.6, 0.7 + h3 * 0.6, jz, -jx, _c.setScalar(dark));
  if (surf === 1 && h2 < 0.15) put(ctx, 'pebble', x, y, gy, 5, 0.8 + h1 * 0.6, 0.8, 0.8 + h3 * 0.6, jx, jz, _w);
  if (surf !== 0 && !(surf === 1 && wet)) return rel;
  // tapis d'herbe : 1 à 3 touffes selon biome et Tier (la moitié en hiver), teinte du biome légèrement variée
  const dens = (bi === BIOME.MEADOW ? 3 : bi === BIOME.DEEPWOOD ? 1 : 2) - (tier === 0 ? 1 : 0) + (tier === 2 ? 1 : 0);
  const gc = GRASS[bi];
  for (let i = 0; i < dens; i++) {
    const a = hc(x, y, 20 + i), c2 = hc(x, y, 30 + i);
    if (winter && a < 0.5) continue;
    _c.setHex(gc).multiplyScalar(0.85 + c2 * 0.35);
    put(ctx, 'grass', x, y, gy, 20 + i, 0.8 + a * 0.7, 0.7 + c2 * 0.8, 0.8 + a * 0.7, (a - 0.5) * 1.8, (c2 - 0.5) * 1.8, _c);
  }
  const fl = bi === BIOME.MEADOW ? 0.3 : bi === BIOME.HEATH ? 0.18 : bi === BIOME.PINEWOOD ? 0.05 : 0;
  if (!winter && h3 < fl) {
    const pal = bi === BIOME.HEATH ? 2 : (hc(x >> 2, y >> 2, 40) * FLOWERS.length) | 0; // fleurs en taches d'une même couleur
    put(ctx, 'flower', x, y, gy, 9, 1 + h1 * 0.6, 0.8 + h2 * 0.6, 1 + h1 * 0.6, jz, jx, _c.setHex(FLOWERS[pal]).multiplyScalar(0.8));
  }
  return rel;
}

export function commitFlora(ctx) {
  for (const l of ctx.flora) { l.im.count = l.n; l.im.instanceMatrix.needsUpdate = true; if (l.im.instanceColor) l.im.instanceColor.needsUpdate = true; }
}

export function upgradeFlora(ctx) { // .glb Grok arrivé : remplace la géométrie de repli (1 calque par frame au plus)
  if (!ctx.flora) return false;
  for (const l of ctx.flora) {
    if (!l.key || !l.procedural || !getInstancedSource(l.key)) continue;
    const a = getAssetSync(l.key); if (!a || a.userData.procedural) continue;
    l.im.geometry.dispose(); l.im.geometry = bake(a, false); l.procedural = false;
    return true;
  }
  return false;
}
