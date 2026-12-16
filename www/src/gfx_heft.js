// www/src/gfx_heft.js — Les objets déplacés à l'écran. Un objet poussé, tiré ou rangé (movables.js : événement obj_move) glisse d'une
// case à l'autre au lieu de sauter, soulève un peu de poussière, et reste où on l'a mis : à chaque retour d'un bourg dans la scène
// (streaming de gfx_town) ou à la reprise d'une partie, il est reposé à sa case. Celui qui pousse se penche (u.strain, loco.js), le
// héros dès qu'il s'arc-boute, l'habitant quand il range. Les bulles et le bandeau viennent des phrases d'interact_heft.js.
// gfx_town garde pour chaque objet son rang (rec.mv : pièce seule ou instances d'un lot) : aucun maillage en plus, aucun draw call.
import * as THREE from '../vendor/three.module.min.js';
import { getNpc, hash2D } from './state.js';
import { displaced, objById } from './movables.js';
import { forceWord } from './heft.js';
import { heightAt } from './relief.js';
import { stuckText, reactText } from './interact_heft.js';
import { faceToward } from './loco.js';
import { playAction } from './anim3d.js';
import { spawnParticles } from './vfx3d.js';
import { showBark } from './npc_barks.js';
import { lifeToast } from './life_fx.js';
import { WILD } from './wild_mv.js';
import { bumpReset, bumpAdd } from './bumps.js';

const C = 2, Y0 = 0.1, SLIDE = 0.34, N = {}, _o = new THREE.Object3D(), _m = new THREE.Matrix4();
const st = (ctx) => ctx.heft || (ctx.heft = { on: new Map(), tw: [], lean: [], t: 0 }); // on : objets affichés hors place ; tw : glissements ; lean : habitants arc-boutés
const handle = (ctx, o) => { const rec = o.id >= WILD.base ? ctx.wildObjs && ctx.wildObjs.get(Math.floor((o.id - WILD.base) / WILD.per)) : ctx.townObjs && ctx.townObjs.get(o.t); return (rec && !rec.dead && rec.mv.get(o.pi)) || null; }; // bourg (gfx_town) ou dehors (gfx_feat)
const bump = (h, id, home) => { if (!h.ba) return; bumpReset(h.ba[0], 'g', id); if (home) bumpAdd(...h.ba); }; // la bosse (bumps.js) suit l'objet : rien sous les pieds à la place qu'il a quittée

function place(h, wx, wy, wz, done) { // pose la pièce, ou chaque instance du lot, au point monde donné
  if (h.a) { h.a.position.set(wx, wy, wz); return; }
  const p = h.p; _o.position.set(wx, wy, wz); _o.rotation.set(0, p.rot, 0); _o.scale.set(p.sx, p.sy ?? (h.key.startsWith('pillar') ? p.sx : 1), p.sz); _o.updateMatrix();
  for (const q of h.parts) { q.im.setMatrixAt(q.i, _m.multiplyMatrices(_o.matrix, q.w)); q.im.instanceMatrix.needsUpdate = true; if (done) q.im.computeBoundingSphere(); }
}
// Point monde d'un objet posé sur la case (x, y) : il garde le décalage qu'il avait dans sa case d'origine (rien n'est au cordeau).
function spot(ctx, o, h, x, y) { const gx = x + h.p.x - o.hx, gy = y + h.p.y - o.hy; return [gx * C, ctx.grid ? heightAt(ctx.grid, gx, gy) : Y0, gy * C]; } // posé sur le relief (relief.js), comme gfx_town

function slide(ctx, s, e) {
  const o = objById(s, e.id), h = o && !o.st ? handle(ctx, o) : null; if (!h) return;
  const S = st(ctx), a = spot(ctx, o, h, e.fx, e.fy), b = spot(ctx, o, h, e.x, e.y);
  S.tw = S.tw.filter((t) => t.h !== h); h.cx = e.x; h.cy = e.y;
  if (e.home) S.on.delete(o.id); else S.on.set(o.id, h);
  bump(h, o.id, e.home);
  if (e.far) { place(h, b[0], b[1], b[2], true); return; }
  S.tw.push({ h, a, b, k: 0 });
  if (ctx.vfx) spawnParticles(ctx.vfx, 'dust', a[0], a[1] + 0.15, a[2], 4, 0.5, 0.5);
}

function sync(ctx, s) { // deux fois par seconde : ce qui est hors place l'est aussi à l'écran (bourg revenu dans la scène, partie reprise, lot chargé)
  const S = st(ctx), live = new Set();
  for (const r of displaced(s)) {
    const o = objById(s, r[0]), h = o && handle(ctx, o); live.add(r[0]);
    if (!h) { S.on.delete(r[0]); continue; }
    if (h.cx === r[1] && h.cy === r[2]) continue;
    const b = spot(ctx, o, h, r[1], r[2]); place(h, b[0], b[1], b[2], true); h.cx = r[1]; h.cy = r[2]; S.on.set(r[0], h); bump(h, r[0], false);
  }
  for (const [id, h] of S.on) {
    if (live.has(id)) continue;
    const o = objById(s, id); S.on.delete(id);
    if (o && handle(ctx, o) === h && !S.tw.some((t) => t.h === h)) { const b = spot(ctx, o, h, o.hx, o.hy); place(h, b[0], b[1], b[2], true); h.cx = h.cy = undefined; bump(h, id, true); }
  }
}

// Par image (render3d.renderFrame.world). p : le héros.
export function stepHeftGfx(ctx, s, p, dt) {
  const S = st(ctx);
  if ((S.t -= dt) <= 0) { S.t = 0.5; sync(ctx, s); }
  for (let i = S.tw.length - 1; i >= 0; i--) {
    const t = S.tw[i]; t.k = Math.min(1, t.k + dt / SLIDE);
    const k = t.k * t.k * (3 - 2 * t.k), a = t.a, b = t.b;
    place(t.h, a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, t.k >= 1);
    if (t.k >= 1) S.tw.splice(i, 1);
  }
  const B = s.wt && s.wt.mv ? s.wt.mv.bump : null, pm = ctx.entityMeshes.get(p.entityId), on = !!B && B.id != null && s.tick - B.tk <= 3;
  if (pm) { // le héros s'arc-boute : buste en avant, tourné vers l'objet, le geste de pousser (clips_act : push)
    if (on && !S.was) playAction(pm, 'push'); S.was = on;
    const u = pm.userData; u.strain = (u.strain || 0) + ((on ? 0.26 + 0.04 * Math.sin((ctx.time || 0) * 9) : 0) - (u.strain || 0)) * Math.min(1, dt * 10);
    if (on) faceToward(pm, (p.gridX + B.dx) * C, (p.gridY + B.dy) * C);
  }
  for (let i = S.lean.length - 1; i >= 0; i--) { // un habitant qui pousse : penché une seconde
    const q = S.lean[i]; q.t -= dt; q.m.userData.strain = q.t > 0 ? 0.24 * Math.min(1, q.t / 0.3) : 0;
    if (q.t <= 0) S.lean.splice(i, 1);
  }
  return S.tw.length;
}

// Événements du cœur (main.onEvents). Retourne le nombre d'événements traités.
export function feedHeftFx(app, ev) {
  const s = app.state, ctx = app.ctx; let k = 0;
  for (const e of ev) {
    if (e.t === 'obj_move') {
      k++; slide(ctx, s, e);
      const m = e.by >= 0 && e.by !== s.playerIdx && !e.far ? ctx.entityMeshes.get(getNpc(s, e.by, N).entityId) : null;
      if (m && m.visible) { faceToward(m, e.x * C, e.y * C); playAction(m, 'push'); const S = st(ctx); if (!S.lean.some((q) => q.m === m && (q.t = 1))) S.lean.push({ m, t: 1 }); }
    } else if (e.t === 'obj_stuck' && e.idx === s.playerIdx) { k++; lifeToast(app, (e.slip ? 'Ça t\'échappe des mains. ' : '') + stuckText(e, e.n | 0)); }
    else if (e.t === 'obj_react') {
      k++; const m = ctx.entityMeshes.get(getNpc(s, e.idx, N).entityId);
      if (m && m.visible && ctx.barks) { showBark(ctx.barks, m, reactText(e.kind, e.k, hash2D(e.idx, e.tick, s.seed | 0)), e.kind === 'mine' || e.kind === 'mess'); m.userData.talkT = 2.4; }
    } else if (e.t === 'force_up' && e.idx === s.playerIdx) { k++; lifeToast(app, `Tes bras forcissent : force ${e.f} (${forceWord(e.f).toLowerCase()}).`); }
  }
  return k;
}
