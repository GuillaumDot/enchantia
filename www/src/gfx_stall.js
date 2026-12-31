// www/src/gfx_stall.js — Les étals garnis à l'écran : ce que chaque vendeur a vraiment à vendre (stall_hero.laidOut), posé sur son
// comptoir (stall_show.layGoods), et qui diminue à chaque vente. Personne, ou remballé : planches nues. Un seul maillage instancié par
// sorte d'objet pour tous les étals proches (deux si l'objet a du métal) ; relu deux fois par seconde, refait seulement si quelque chose
// a bougé (une vente, un étal poussé : gfx_heft donne sa place). Formes : gfx_ground_items, gear_pack pour les outils, UNIT ci-dessous.
import * as THREE from '../vendor/three.module.min.js';
import { stallsOf } from './stall_site.js';
import { laidOut } from './stall_hero.js';
import { layGoods, SHOW } from './stall_show.js';
import { objById } from './movables.js';
import { stepHeftGfx } from './gfx_heft.js';
import { buildParts, HEAPS, H } from './gfx_ground_kit.js';
import { itemParts } from './gfx_ground_items.js';
import { gearShow } from './gfx_gear_show.js';
import { gearPack } from './gear_pack.js'; import { itemPack } from './item_pack.js';

export const STAND = Object.freeze({ far: 20, every: 0.5, cap: 48, big: 1.2 }); // cases où l'on voit la marchandise ; s entre deux relectures ; exemplaires par sorte (doublé au besoin) ; grossissement
const CLOTH = 0xa27c4a, WOOD = 0x8f6d44, BARK = 0x6b4a2e, CUT = 0xcfa96c, ROPE = 0xd2bc8e;
const bag = (c, c2 = c) => [['tap', CLOTH, 0.3, 0.22, 0.3, 0, 0.11, 0], ['tor', 0x8e6c40, 0.27, 0.27, 0.5, 0, 0.22, 0, H], ['dome', c, 0.25, 0.13, 0.25, 0, 0.21, 0], ['rock', c2, 0.07, 0.06, 0.07, 0.04, 0.275, 0.03], ['rock', c, 0.06, 0.05, 0.06, -0.05, 0.27, -0.02]]; // sac ouvert, plein
// Ce qui au sol fait un tas, vu à la pièce sur un comptoir.
const UNIT = {
  herb: () => [...[-2, -1, 0, 1, 2].flatMap((i) => [['cone', i & 1 ? 0x6f9a4e : 0x4f8040, 0.075, 0.2, 0.05, 0.1, 0.035 + (i & 1) * 0.02, i * 0.035, 0, i * -0.16, -H], ['cyl', 0x7a8a4a, 0.012, 0.16, 0.012, -0.08, 0.025, i * 0.012, 0, i * -0.05, H]]), ['cyl', ROPE, 0.06, 0.02, 0.08, -0.03, 0.03, 0, 0, 0, H]], // un bouquet lié
  wheat: () => bag(0xd8b45c), wool: () => bag(0xe6e0d0), ore_coal: () => bag(0x26262a, 0x34343a), ore_iron: () => bag(0x5e5852, 0xa8603c), salt: () => bag(0xeeeae0),
  log: () => [['cyl', BARK, 0.15, 0.52, 0.15, 0, 0.075, 0, 0, 0, H], ['cyl', CUT, 0.12, 0.53, 0.12, 0, 0.075, 0, 0, 0, H]],
  branch: () => [...[0, 1, 2, 3, 4].map((i) => ['cyl', i & 1 ? 0x7a5a3a : BARK, 0.035, 0.5, 0.035, 0, 0.03 + (i > 2 ? 0.05 : 0), (i > 2 ? i - 3.5 : i - 1) * 0.05, 0, (i - 2) * 0.05, H]), ['cyl', ROPE, 0.13, 0.03, 0.16, 0, 0.045, 0, 0, 0, H]],
  plank: () => [['box', 0xb08a58, 0.8, 0.03, 0.14, 0, 0.015, 0]],
  hide: () => [['box', 0xa07e58, 0.34, 0.035, 0.28, 0, 0.02, 0], ['cyl', 0x8a6a4a, 0.05, 0.28, 0.05, 0.17, 0.025, 0, H]], pelt: () => [['box', 0x6e5238, 0.34, 0.06, 0.26, 0, 0.03, 0], ['cyl', 0x82664a, 0.08, 0.26, 0.08, 0.16, 0.045, 0, H], ['cyl', 0x82664a, 0.07, 0.26, 0.07, -0.16, 0.04, 0, H]],
  leather: () => [['cyl', 0x7c5230, 0.1, 0.32, 0.1, 0, 0.05, 0, 0, 0, H]], arrow: () => HEAPS.arrows({ key: 'arrow', n: 3 }), bolt: () => HEAPS.arrows({ key: 'bolt', n: 3 }), linen: () => [['cyl', 0xd8d0bc, 0.1, 0.32, 0.1, 0, 0.05, 0, 0, 0, H]]
};
const TRAY = () => [['box', 0x7a5a38, 1, 0.012, 1, 0, 0.006, 0], ['box', WOOD, 1, 0.05, 0.04, 0, 0.025, 0.48], ['box', WOOD, 1, 0.05, 0.04, 0, 0.025, -0.48], ['box', WOOD, 0.03, 0.05, 1, 0.485, 0.025, 0], ['box', WOOD, 0.03, 0.05, 1, -0.485, 0.025, 0]];

const _m = new THREE.Matrix4(), _w = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _b = new THREE.Box3(), MT = new Map(), KIND = new Map();
const own = (m) => { let c = MT.get(m); if (!c) { c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.name = 'stall_' + m.name; MT.set(m, c); } return c; }; // sa matière à lui : partagée avec des maillages simples, elle changerait de programme à chaque image

// Une sorte d'objet : { L: [[géométrie, matière]], w, h, d, ox, oy, oz } (centrée, posée à 0, à sa taille d'étal).
function kindOf(k) {
  const gear = gearShow.model(k), rev = (gear ? (gearPack.rev ? 2 : 1) : 0) + (itemPack.rev ? 4 : 0); let K = KIND.get(k); if (K && K.rev === rev) return K;
  const o = (gear && gearShow(k, 'ground')) || (k !== 'tray' && itemPack(k)) || (k === 'tray' ? buildParts('stall:tray', TRAY) : UNIT[k] ? buildParts('stall:' + k, UNIT[k]) : buildParts('item:' + k, () => itemParts(k))), L = [], real = !!o.isMesh; o.scale.setScalar(1); _b.setFromObject(o);
  o.traverse((q) => { if (q.isMesh) L.push([q.geometry, Array.isArray(q.material) ? q.material.map(own) : own(q.material)]); });
  const z = k === 'tray' ? 1 : real ? 1 : STAND.big; K = { rev, L, z, w: (_b.max.x - _b.min.x) * z, h: (_b.max.y - _b.min.y) * z, d: (_b.max.z - _b.min.z) * z, ox: -(_b.max.x + _b.min.x) / 2, oy: -_b.min.y, oz: -(_b.max.z + _b.min.z) / 2 };
  KIND.set(k, K); return K;
}
function meshes(ctx, G, k, need) { // les maillages instanciés de k, assez grands
  const K = kindOf(k); let M = G.im.get(k); if (M && M.rev === K.rev && M.cap >= need) return M;
  if (M) for (const im of M.L) { ctx.scene.remove(im); im.dispose(); }
  const cap = Math.max(STAND.cap, need * 2); M = { rev: K.rev, cap, n: 0, L: K.L.map(([g, m]) => { const im = new THREE.InstancedMesh(g, m, cap); im.count = 0; im.receiveShadow = true; im.name = 'stall:' + k; im.userData.noGrip = 1; ctx.scene.add(im); return im; }) };
  G.im.set(k, M); return M;
}

// Où l'étal est dessiné : sa place, ou en plein glissement quand on le pousse (gfx_heft) ; sa marchandise ne le devance pas.
function where(ctx, ob, h) {
  const hf = stepHeftGfx.H, t = hf.st(ctx).tw.find((q) => q.h === h); if (!t) return hf.spot(ctx, ob, h, ob.x, ob.y);
  const k = t.k * t.k * (3 - 2 * t.k), mix = (a, b) => (a || 0) + ((b || 0) - (a || 0)) * k, w = t.a.map((v, i) => mix(v, t.b[i])); w.tx = mix(t.a.tx, t.b.tx); w.tz = mix(t.a.tz, t.b.tz); return w;
}
function sync(ctx, s, p, G, moving) {
  const S = [], hf = stepHeftGfx.H; let sig = gearPack.rev + ':' + itemPack.rev;
  for (const o of stallsOf.all()) {
    if (Math.max(Math.abs(o.x - p.gridX), Math.abs(o.y - p.gridY)) > STAND.far) continue;
    const ob = objById(s, o.id), h = ob && hf.handle(ctx, ob); if (!h || h.gone) continue; const L = laidOut(s, o.id); if (!L.length) continue;
    const w = moving ? where(ctx, ob, h) : null; sig += `|${o.id}:${w ? w.map((v) => v.toFixed(3)) : ob.x + ',' + ob.y}:${L.join(';')}`; S.push([o, L, w, ob, h]);
  }
  if (sig === G.sig) return false; G.sig = sig; const N = new Map(), put = (k, m) => { let a = N.get(k); if (!a) N.set(k, a = []); a.push(m); };
  for (const [o, L, w0, ob, h] of S) {
    const w = w0 || where(ctx, ob, h); _w.compose(_p.set(w[0], w[1], w[2]), _q.setFromEuler(_e.set(w.tx || 0, o.rot, w.tz || 0, 'YXZ')), _s.set(1, 1, 1)); const g = layGoods(L, kindOf);
    for (const [k, gx, gy, gz, a] of g.at) { const K = kindOf(k); put(k, new THREE.Matrix4().multiplyMatrices(_w, _m.compose(_p.set(gx, gy, gz), _q.setFromEuler(_e.set(0, a, 0, 'XYZ')), _s.setScalar(K.z))).multiply(_m.makeTranslation(K.ox, K.oy, K.oz))); }
    for (const [gx, gz, gw, gd] of g.trays) put('tray', new THREE.Matrix4().multiplyMatrices(_w, _m.compose(_p.set(gx, SHOW.top, gz), _q.identity(), _s.set(gw, 1, gd))));
  }
  for (const [k, A] of N) { const M = meshes(ctx, G, k, A.length); M.n = A.length; for (const im of M.L) { A.forEach((m, i) => im.setMatrixAt(i, m)); im.count = A.length; im.visible = true; im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); } }
  for (const [k, M] of G.im) if (!N.has(k)) { M.n = 0; for (const im of M.L) { im.count = 0; im.visible = false; } }
  return true;
}
// Par image (render3d.renderFrame.world), après gfx_heft.
export function stepStallGfx(ctx, s, p, dt) {
  const G = ctx.stl || (ctx.stl = { im: new Map(), sig: '', t: 0 }); const tw = stepHeftGfx.H.st(ctx).tw.length; if (((G.t -= dt) > 0 && !tw) || s.events.some((e) => e.t === 'obj_move')) return false; G.t = tw ? 0 : STAND.every; return sync(ctx, s, p, G, tw > 0); // un meuble glisse : à chaque image
}
stepStallGfx.where = where; // l'ardoise pend à son auvent (gfx_slate.js)
stepStallGfx.stats = (ctx) => { let kinds = 0, items = 0; for (const M of ctx.stl ? ctx.stl.im.values() : []) if (M.n) { kinds++; items += M.n; } return { kinds, items }; };
