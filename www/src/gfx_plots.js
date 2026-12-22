// www/src/gfx_plots.js — Les cultures autour du héros : le blé des fermes (farm_crop.js, tiré de l'économie) et les parcelles que le héros
// laboure lui-même (s.fields, ecology.farmAction), avec les modèles du jeu (elem_look.fieldLook : labour, pousses, trois stades). Un lot
// (InstancedMesh) par modèle, refait toutes les PLOTS_CFG.every secondes ou quand le héros avance : rien à chaque image.
import * as THREE from '../vendor/three.module.min.js';
import { hash2D } from './state.js';
import { groundSmooth } from './loco.js';
import { fieldLook } from './elem_look.js';
import { farmCrops, cropStage, cropLook } from './farm_crop.js';

export const PLOTS_CFG = Object.freeze({ cap: 80, far: 22, every: 2, sink: 0.07 }); // cap : carrés par modèle ; sink : le pied de la motte entre dans le sol
const KEYS = ['prop_field_tilled', 'prop_field_sprouts', 'crop_stage1', 'crop_stage2', 'crop_stage3'], UP = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4(), _w = new THREE.Matrix4(), _p = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _s = new THREE.Vector3();

function init(ctx) {
  const P = ctx.plots = { t: 0, x: 1e9, y: 1e9, lots: new Map(), n: 0 };
  for (const k of KEYS) ctx.townLoad(k).then((root) => { // le modèle arrive : ses pièces deviennent un lot
    if (ctx.plots !== P || !root) return;
    const L = { k, n: 0, parts: [] }; root.updateMatrixWorld(true);
    root.traverse((o) => { if (!o.isMesh) return; const im = new THREE.InstancedMesh(o.geometry, o.material, PLOTS_CFG.cap); im.count = 0; im.receiveShadow = true; im.frustumCulled = false; ctx.scene.add(im); L.parts.push({ im, w: o.matrixWorld.clone() }); });
    P.lots.set(k, L); P.t = 0;
  }, () => 0); // modèle absent : la terre nue reste
  return P;
}

function put(ctx, P, k, x, y, rot) { // un carré, posé à plat sur la pente
  const L = P.lots.get(k); if (!L || L.n >= PLOTS_CFG.cap) return;
  const h = ctx.hmap, X = x * 2, Z = y * 2, g = groundSmooth(h, X, Z); if (!Number.isFinite(g)) return;
  _n.set(groundSmooth(h, X - 0.8, Z) - groundSmooth(h, X + 0.8, Z), 1.6, groundSmooth(h, X, Z - 0.8) - groundSmooth(h, X, Z + 0.8)).normalize();
  _q.setFromUnitVectors(UP, _n).multiply(_r.setFromAxisAngle(UP, rot));
  _m.compose(_p.set(X, g - PLOTS_CFG.sink, Z), _q, _s.set(1, 0.92 + ((hash2D(x, y, 71) >>> 0) % 17) / 100, 1));
  for (const q of L.parts) q.im.setMatrixAt(L.n, _w.multiplyMatrices(_m, q.w));
  L.n++; P.n++;
}

// Par image : rien, sauf quand le délai est passé ou que le héros a changé de case. Retourne le nombre de carrés dessinés.
export function stepPlots(ctx, s, p, dt = 0.016) {
  if (!ctx || !ctx.scene || !ctx.townLoad || !ctx.hmap || !s) return 0;
  const P = ctx.plots || init(ctx), R = PLOTS_CFG.far; P.t -= dt;
  if (P.t > 0 && Math.abs(P.x - p.gridX) + Math.abs(P.y - p.gridY) < 3) return P.n;
  P.t = PLOTS_CFG.every; P.x = p.gridX; P.y = p.gridY; P.n = 0;
  for (const L of P.lots.values()) L.n = 0;
  for (const C of farmCrops()) {
    if (Math.abs(C.x - P.x) > R + 14 || Math.abs(C.y - P.y) > R + 14) continue;
    const st = cropStage(s, C), rot = Math.round(C.a / (Math.PI / 2)) * -Math.PI / 2; if (st <= 0) continue;
    for (let k = 0; k < C.cells.length; k++) { const c = C.cells[k]; if (Math.abs(c[0] - P.x) <= R && Math.abs(c[1] - P.y) <= R) put(ctx, P, cropLook(s, C, k, st), c[0], c[1], rot); }
  }
  for (const f of s.fields || []) if (Math.abs(f.x - P.x) <= R && Math.abs(f.y - P.y) <= R) put(ctx, P, fieldLook(f), f.x, f.y, 0);
  for (const L of P.lots.values()) for (const q of L.parts) { q.im.count = L.n; q.im.visible = L.n > 0; q.im.instanceMatrix.needsUpdate = true; }
  return P.n;
}

export function disposePlots(ctx) { // la géométrie et la matière sont celles du modèle partagé : on ne retire que les lots
  const P = ctx && ctx.plots; if (!P) return;
  for (const L of P.lots.values()) for (const q of L.parts) { ctx.scene.remove(q.im); q.im.dispose(); }
  ctx.plots = null;
}
