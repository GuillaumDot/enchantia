// www/src/fall_fx.js — Ce qui tombe d'un bâtiment, à l'écran (Three) : la charpente craque et penche, puis chaque pièce perdue (panneau, ferme, pan de toit) se
// détache pour de bon : un mur bascule, une ferme s'abat, le toit plonge ; la poussière monte où elles touchent, et les gravats ne se montrent qu'alors.
//   feedFallFx(app, ev)  événements du cœur (raise_fx.feedWorksFx)      stepFallFx(app, dt)  chaque image (raise_fx.stepWorksFx)
import * as THREE from '../vendor/three.module.min.js';
import { getNpc, hash2D } from './state.js';
import { frameOf } from './frame.js';
import { wearSkin } from './frame_skin.js';
import { carcass } from './frame_geo.js';
import { spawnPuff } from './vfx_elem.js';
import { syncWorks } from './gfx_works.js';

const MAX = 26, L = [], TILT = new Map(), N = {}, _a = new THREE.Matrix4(), _b = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
const h01 = (i, k) => (hash2D(i, k, 0xfa11) >>> 0) / 4294967296;

function spawn(ctx, W, i, by) { // la pièce i seule, dans le repère du bâtiment
  const F = W.L.F, a = new Uint8Array(F.N), p = F.part[i]; a[i] = 3; const S = syncWorks.skin(W), C = carcass(F, a, {}), parts = [{ pos: C.p, nrm: C.n, col: C.c, surf: C.s }], soot = W.q.sc ? () => W.q.sc / 9 : null; for (const k of ['wall', 'roof']) { const o = wearSkin(F, S[k], a, soot); if (o.n) parts.push(o); }
  const sum = (k) => { let n = 0; for (const o of parts) n += o[k].length; const v = new Float32Array(n); let q = 0; for (const o of parts) { v.set(o[k], q); q += o[k].length; } return v; }, g = { pos: sum('pos'), nrm: sum('nrm'), col: sum('col'), surf: sum('surf') }; if (!g.pos.length) return;
  const im = syncWorks.piece(W, g), c = frameOf.at(F, i), up = p === 'wall' || p === 'post' || p === 'door' || p === 'base', r = h01(i, W.q.i), out = up ? (r < 0.6 ? 1 : -1) : 0; im.frustumCulled = false; W.grp.add(im);
  // axe de bascule : le pied du mur, ou une horizontale au hasard pour ce qui vient d'en haut
  const ax = up ? new THREE.Vector3(c[4] * out, 0, -c[3] * out) : new THREE.Vector3(Math.cos(r * 6.28), 0, Math.sin(r * 6.28)); if (ax.lengthSq() < 0.1) ax.set(1, 0, 0);
  L.push({ im, W, up, ax: ax.normalize(), c: up ? [c[0], p === 'wall' && F.stone ? F.eave / 2 : 0, c[2]] : [c[0], c[1], c[2]], a: 0.02 + r * 0.04, v: 0, y: 0, vy: 0, w: (0.5 + r) * (r < 0.5 ? 1 : -1), t: -r * 0.12, end: 0, n: p === 'truss' || p === 'wall' ? 9 : 5 }); W.falling = (W.falling | 0) + 1;
}
function pose(o) { _q.setFromAxisAngle(o.ax, o.a); _a.compose(_v.set(o.c[0], o.c[1] + o.y, o.c[2]), _q, ONE); _b.makeTranslation(-o.c[0], -o.c[1], -o.c[2]); o.im.setMatrixAt(0, _a.multiply(_b).premultiply(o.W.M)); o.im.instanceMatrix.needsUpdate = true; }
function land(ctx, o) { if (!ctx.elemFx) return; _v.set(o.c[0] + (o.up ? o.ax.z * -1.1 : 0), 0.25, o.c[2] + (o.up ? o.ax.x * 1.1 : 0)).applyMatrix4(o.W.M); spawnPuff(ctx.elemFx, 'dust', _v.x, _v.y, _v.z, o.n, 1.3); }
function done(o) { const W = o.W; W.grp.remove(o.im); o.im.geometry.dispose(); o.im.dispose(); if (--W.falling <= 0) { W.falling = 0; W.rev = -1; } }

export function stepFallFx(app, dt) {
  const ctx = app.ctx, h = Math.min(dt, 0.05);
  for (let k = L.length - 1; k >= 0; k--) {
    const o = L[k]; if (syncWorks.at(ctx, o.W.q.i) !== o.W) { o.im.geometry.dispose(); o.im.dispose(); L.splice(k, 1); continue; } if ((o.t += h) < 0) { pose(o); continue; }
    if (o.end) { if ((o.end -= h) <= 0) { done(o); L.splice(k, 1); } continue; }
    if (o.up) { o.v += Math.sin(Math.max(0.06, o.a)) * 7.5 * h; o.a += o.v * h; if (o.c[1] > 0 && o.a > 0.3) { o.vy -= 9.8 * h; o.y = Math.max(0.3 - o.c[1], o.y + o.vy * h); } if (o.a >= 1.5 && o.y <= 0.31 - o.c[1]) { o.a = 1.52; o.end = 0.35; land(ctx, o); } else if (o.a > 1.52) o.a = 1.52; } // un mur bascule sur son pied ; l'assise du haut glisse et tombe avec lui
    else { o.vy -= 9.8 * h; o.y += o.vy * h; o.a += o.w * h * Math.min(1, -o.vy / 4); if (o.y <= 0.35 - o.c[1]) { o.y = 0.35 - o.c[1]; o.end = 0.35; land(ctx, o); } }
    pose(o);
  }
  for (const [W, T] of TILT) { // elle craque : elle penche, par à-coups, jusqu'à ce que tout soit tombé
    T.t += h; if (syncWorks.at(ctx, W.q.i) !== W) { TILT.delete(W); continue; } const on = T.t < 1.7 || W.falling, to = on ? 0.03 * Math.min(1, T.t) + 0.004 * Math.sin(T.t * 31) * (T.t < 1.7 ? 1 : 0.3) : 0; T.a += (to - T.a) * Math.min(1, h * 6);
    if (!on && T.a < 0.0008) { W.grp.matrixAutoUpdate = true; W.grp.position.set(0, 0, 0); W.grp.quaternion.identity(); TILT.delete(W); continue; }
    _v.setFromMatrixPosition(W.M); _q.setFromAxisAngle(T.ax, T.a); W.grp.quaternion.copy(_q); W.grp.position.copy(_v).sub(_v.clone().applyQuaternion(_q)); // autour de son pied
  }
  return L.length;
}
stepFallFx.busy = () => L.length + TILT.size;

export function feedFallFx(app, ev) {
  const s = app.state, ctx = app.ctx; let k = 0; if (!ctx || !ctx.scene || s.playerIdx < 0) return 0;
  for (const e of ev) {
    if (e.t !== 'work_fall' && e.t !== 'work_creak' && e.t !== 'work_hit') continue; const p = getNpc(s, s.playerIdx, N), d = Math.max(Math.abs(p.gridX - e.x), Math.abs(p.gridY - e.y)); if (d > 50) continue; k++;
    let W = syncWorks.at(ctx, e.id); if (!W) { syncWorks(ctx, s, p); W = syncWorks.at(ctx, e.id); } if (!W) continue;
    if (e.t === 'work_hit') { const q = syncWorks.point(W, e.i); if (ctx.elemFx) spawnPuff(ctx.elemFx, 'dust', q.x, Math.min(q.y, W.P.h + 1.4), q.z, 3, 0.5); continue; }
    if (e.t === 'work_creak') { if (!TILT.has(W)) { const r = h01(e.id, 3) * 6.28; TILT.set(W, { t: 0, a: 0, ax: new THREE.Vector3(Math.cos(r), 0, Math.sin(r)) }); } continue; }
    if (!W.falling) W.z0 = W.zs || null; for (const i of e.list) if (L.length < MAX) spawn(ctx, W, i, e.by); W.swing(W.leaf); // la pièce quitte le mur à l'instant où elle tombe ; ses gravats attendent qu'elle touche
  }
  return k;
}
