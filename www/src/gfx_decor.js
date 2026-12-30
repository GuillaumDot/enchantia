// www/src/gfx_decor.js — Le décor réagit (côté rendu) : l'herbe, les fougères et les buissons s'écartent et se couchent sous le pas des
// êtres (6 foulées envoyées au shader de vent, gfx_materials V_SWAY) ; l'arbre abattu frémit, bascule à l'opposé du bûcheron, s'écrase
// dans la poussière et les feuilles puis s'enfonce ; le buisson cueilli éclate en brindilles ; la roche minée vole en éclats.
import * as THREE from '../vendor/three.module.min.js';
import { GLOBAL_UNIFORMS } from './gfx_materials.js';
import { spawnParticles, spawnDecal, DECAL_KINDS } from './vfx3d.js';
import { spawnDebris } from './vfx_physics.js';
import { groundSmooth } from './loco.js'; // hauteur d'une case, exacte même hors de la fenêtre du relief

export const FELL = Object.freeze({ shake: 0.28, fall: 1.25, sink: 0.9 }); // durées (s) : frémit, tombe, s'enfonce
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _f = new THREE.Quaternion(), _ax = new THREE.Vector3();
const best = [], bd = [];

// Angle de chute (rad) à l'instant t : frémissement, bascule qui accélère, petit rebond à l'impact.
export function fellAngle(t) {
  if (t < FELL.shake) return Math.sin(t * 60) * 0.02 * (1 - t / FELL.shake);
  const k = Math.min(1, (t - FELL.shake) / FELL.fall), b = t - FELL.shake - FELL.fall;
  return k * k * 1.5 - (b > 0 && b < 0.3 ? Math.sin((b / 0.3) * Math.PI) * 0.06 : 0);
}

// Chaque image : les 6 êtres visibles les plus proches du point regardé foulent la végétation (force lissée, plus forte en courant).
export function stepTread(ctx, dt) {
  const U = GLOBAL_UNIFORMS.uTread.value, fx = ctx.focus.x, fz = ctx.focus.z, N = U.length; let n = 0;
  for (const [, m] of ctx.seen || ctx.entityMeshes) {
    if (!m.visible || m.userData.infant) continue;
    const d = (m.position.x - fx) ** 2 + (m.position.z - fz) ** 2; if (d > 400) continue;
    let k = n < N ? n++ : -1;
    if (k < 0) { k = 0; for (let j = 1; j < N; j++) if (bd[j] > bd[k]) k = j; if (bd[k] <= d) continue; }
    best[k] = m; bd[k] = d;
  }
  for (let j = 0; j < N; j++) {
    const u = U[j], m = j < n ? best[j] : null, sc = m ? m.scale.x || 1 : 1, w = m ? Math.min(1, 0.5 + (m.userData.spd || 0) * 0.2) : 0;
    if (m) { u.x = m.position.x; u.y = m.position.z; u.z = m.userData.beast ? 0.8 + sc * 0.4 : 1.05; }
    u.w += (w - u.w) * Math.min(1, dt * (m && Math.abs(u.w - w) > 0.5 ? 30 : 6)); best[j] = null;
  }
  return n;
}

function findTree(ctx, wx, wz) { // l'instance d'arbre plantée sur la case (avant que la resynchro ne la retire)
  let hit = null, hd = 1.6;
  for (const l of ctx.flora || []) {
    const a = l.im.instanceMatrix.array, g = l.im2 && l.im2.visible ? l.im2.geometry : l.im.geometry;
    if (!l.n || !g) continue;
    if (!g.boundingBox) g.computeBoundingBox();
    for (let i = 0; i < l.n; i++) {
      const o = i * 16, d = (a[o + 12] - wx) ** 2 + (a[o + 14] - wz) ** 2;
      if (d < hd && g.boundingBox.max.y * Math.hypot(a[o + 4], a[o + 5], a[o + 6]) > 2.4) { hd = d; hit = { l, i }; }
    }
  }
  return hit;
}

function fellTree(ctx, wx, wz, px, pz) {
  const D = ctx.decor || (ctx.decor = { falls: [], shakes: [] }), h = findTree(ctx, wx, wz); if (!h || D.falls.length >= 8) return false;
  const ims = [];
  for (const src of [h.l.im, h.l.im2]) {
    if (!src || !src.visible || !src.geometry.attributes.position) continue;
    const im = new THREE.InstancedMesh(src.geometry, src.material, 1); src.getMatrixAt(h.i, _m); im.setMatrixAt(0, _m);
    if (src.instanceColor) { src.getColorAt(h.i, _c); im.setColorAt(0, _c); }
    im.castShadow = src.castShadow; im.frustumCulled = false; ctx.scene.add(im); ims.push(im);
  }
  if (!ims.length) return false;
  ims[0].getMatrixAt(0, _m); const m0 = _m.clone(); m0.decompose(_p, _q, _s);
  let dx = _p.x - px, dz = _p.z - pz; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
  D.falls.push({ ims, m0, t: 0, dx, dz, h: (ims[ims.length - 1].geometry.boundingBox || { max: { y: 4 } }).max.y * _s.y, hit: false });
  spawnDebris(ctx.phys, _p.x, _p.y + 0.3, _p.z, 6, 2.5, 0x9a7a4a); // copeaux
  return true;
}
const _c = new THREE.Color();

// Le rang d'un arbre dans son calque ne tient que jusqu'au prochain tracé (syncChunks) : l'arbre abattu en sort, le suivant prend sa
// place. Écrire à ce rang sans vérifier plantait le voisin sur la souche, debout, pendant que l'arbre coupé tombait.
function rooted(sh) { // l'instance au rang sh.i est-elle encore l'arbre qu'on a frappé (même pied) ?
  const a = sh.l.im.instanceMatrix.array, o = sh.i * 16, e = sh.m0.elements;
  return sh.i < sh.l.n && a[o + 12] === e[12] && a[o + 14] === e[14];
}

function shakeRes(ctx, wx, wz) {
  const D = ctx.decor || (ctx.decor = { falls: [], shakes: [] }), h = findTree(ctx, wx, wz);
  if (!h || D.shakes.length >= 12) return;
  const on = D.shakes.find((q) => q.l === h.l && q.i === h.i); if (on && rooted(on)) { on.t = 0; return; } // il tremble encore du coup d'avant : sa pose droite est déjà notée
  h.l.im.getMatrixAt(h.i, _m);
  D.shakes.push({ l: h.l, i: h.i, m0: _m.clone(), t: 0, dur: 0.28 });
}

// Événements du cœur (main.onEvents) : 'res_hit' de work_act, 'placed' / 'harvest' d'interact_env.fell. Retourne le nombre d'effets lancés.
export function feedDecorFx(app, ev) {
  const ctx = app.ctx; let k = 0; if (!ctx || !ctx.scene) return 0;
  for (const e of ev) {
    if (e.t === 'res_hit') {
      const wx = e.x * 2, wz = e.y * 2, y = ctx.hmap ? groundSmooth.cell(ctx.hmap, e.x, e.y) || 0 : 0;
      k++;
      if (e.kind === 'tree') { shakeRes(ctx, wx, wz); spawnDebris(ctx.phys, wx, y + 0.6, wz, 5, 2.2, 0x9a7a4a); spawnParticles(ctx.vfx, 'dust', wx, y + 1.4, wz, 4, 0.5, 0.7); }
      else {
        const sc = Math.max(0.55, 0.65 + 0.35 * ((e.hp | 0) / Math.max(1, e.maxHp | 0)));
        const bo = ctx.build && ctx.build.objs && ctx.build.objs.get('o' + e.x + ',' + e.y);
        if (bo) bo.scale.setScalar(sc);
        spawnDebris(ctx.phys, wx, y + 0.3, wz, 7, 3.0, 0x77726a); spawnParticles(ctx.vfx, 'sparks', wx, y + 0.5, wz, 4, 0.4, 1.4); spawnDecal(ctx.vfx, DECAL_KINDS.crack, wx, wz, 0.9);
      }
      continue;
    }
    if (e.t !== 'placed' || e.kind !== 'harvest') continue;
    const wx = e.x * 2, wz = e.y * 2, actM = (e.by >= 0 ? ctx.entityMeshes.get(e.by + 1) : null) || ctx.entityMeshes.get(app.state.playerIdx + 1), y = ctx.hmap ? groundSmooth.cell(ctx.hmap, e.x, e.y) || 0 : 0;
    if (e.sub === 'tree') k += fellTree(ctx, wx, wz, actM ? actM.position.x : wx - 1, actM ? actM.position.z : wz);
    else if (e.sub === 'bush') { k++; spawnDebris(ctx.phys, wx, y + 0.2, wz, 8, 2.2, 0x3f5a2a); spawnParticles(ctx.vfx, 'dust', wx, y + 0.5, wz, 5, 0.6, 0.8); spawnDecal(ctx.vfx, DECAL_KINDS.leaves, wx, wz, 1.2); }
    else { k++; spawnDebris(ctx.phys, wx, y + 0.3, wz, 14, 4.2, 0x77726a); spawnParticles(ctx.vfx, 'dust', wx, y + 0.6, wz, 10, 0.9, 1.4, { size: 0.9 }); spawnParticles(ctx.vfx, 'sparks', wx, y + 0.7, wz, 4, 0.5, 1.6); spawnDecal(ctx.vfx, DECAL_KINDS.crack, wx, wz, 1.4); }
  }
  return k;
}

// Chaque image : arbres en train de tomber.
export function stepDecor(ctx, dt) {
  stepTread(ctx, dt);
  const D = ctx.decor; if (!D) return 0;
  if (D.shakes && D.shakes.length) {
    for (let i = D.shakes.length - 1; i >= 0; i--) {
      const sh = D.shakes[i]; sh.t += dt; if (!rooted(sh)) { D.shakes.splice(i, 1); continue; } // décor redessiné entre-temps : tout y est déjà droit
      sh.m0.decompose(_p, _q, _s);
      if (sh.t < sh.dur) { _ax.set(0, 0, 1); _f.setFromAxisAngle(_ax, Math.sin(sh.t * 55) * 0.045 * (1 - sh.t / sh.dur)); _q.premultiply(_f); }
      _m.compose(_p, _q, _s);
      for (const im of [sh.l.im, sh.l.im2]) { if (im) { im.setMatrixAt(sh.i, _m); im.instanceMatrix.needsUpdate = true; } }
      if (sh.t >= sh.dur) D.shakes.splice(i, 1);
    }
  }
  if (!D.falls.length) return 0;
  for (let i = D.falls.length - 1; i >= 0; i--) {
    const f = D.falls[i]; f.t += dt;
    const end = FELL.shake + FELL.fall, sink = Math.max(0, (f.t - end - 0.5) / FELL.sink);
    f.m0.decompose(_p, _q, _s); _ax.set(f.dz, 0, -f.dx); _f.setFromAxisAngle(_ax, fellAngle(f.t)); _q.premultiply(_f);
    if (sink > 0) { _p.y -= sink * 0.5; _s.multiplyScalar(Math.max(0.02, 1 - sink * sink)); }
    _m.compose(_p, _q, _s);
    for (const im of f.ims) { im.setMatrixAt(0, _m); im.instanceMatrix.needsUpdate = true; }
    if (!f.hit && f.t >= end) { // l'arbre touche le sol : poussière et feuilles le long du tronc
      f.hit = true;
      for (let j = 1; j <= 4; j++) { const d = f.h * j / 4.5, x = _p.x + f.dx * d, z = _p.z + f.dz * d; spawnParticles(ctx.vfx, 'dust', x, _p.y + 0.3, z, 4, 0.8, 1.1, { size: 0.9 }); if (j > 1) spawnDebris(ctx.phys, x, _p.y + 0.2, z, 4, 2.4, 0x3f5a2a); }
      spawnDecal(ctx.vfx, DECAL_KINDS.leaves, _p.x + f.dx * f.h * 0.7, _p.z + f.dz * f.h * 0.7, 2);
    }
    if (sink >= 1) { for (const im of f.ims) { ctx.scene.remove(im); im.dispose(); } D.falls.splice(i, 1); }
  }
  return D.falls.length;
}
