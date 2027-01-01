// www/src/gfx_heft.js — Les objets déplacés à l'écran. Un objet poussé, tiré ou rangé (movables.js : événement obj_move) glisse d'une
// case à l'autre au lieu de sauter, soulève un peu de poussière, et reste où on l'a mis : à chaque retour d'un bourg dans la scène
// (streaming de gfx_town) ou à la reprise d'une partie, il est reposé à sa case. Celui qui pousse ou tire vient au contact, les mains
// sur l'objet, et l'objet avance à son pas (gfx_contact.js règle l'attente t.w et la durée t.d du glissement). Les bulles et le bandeau
// viennent des phrases d'interact_heft.js. Ce qu'on porte à bras : gfx_tote.js.
// gfx_town garde pour chaque objet son rang (rec.mv : pièce seule ou instances d'un lot) : aucun maillage en plus, aucun draw call.
import * as THREE from '../vendor/three.module.min.js';
import { getNpc, hash2D } from './state.js';
import { displaced, objById, MOVE } from './movables.js';
import { stepToteGfx, feedToteFx } from './gfx_tote.js'; // porté à bras : l'objet dans les bras, les mains dessus
import { forceWord } from './heft.js';
import { heightAt } from './relief.js';
import { footOf } from './gfx_found.js';
import { fitOf } from './found.js';
import { stuckText, reactText } from './interact_heft.js';
import { spawnParticles } from './vfx3d.js';
import { showBark } from './npc_barks.js';
import { lifeToast } from './life_fx.js';
import { WILD } from './wild_mv.js';
import { bumpReset } from './bumps.js';
import { footBumps } from './foot_bumps.js';

const C = 2, Y0 = 0.1, SLIDE = 0.34, N = {}, FT = {}, _o = new THREE.Object3D(), _m = new THREE.Matrix4(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const st = (ctx) => ctx.heft || (ctx.heft = { on: new Map(), tw: [], lean: [], t: 0 }); // on : objets affichés hors place ; tw : glissements ; lean : habitants arc-boutés
const handle = (ctx, o) => { const rec = o.id >= WILD.base ? ctx.wildObjs && ctx.wildObjs.get(Math.floor((o.id - WILD.base) / WILD.per)) : ctx.townObjs && ctx.townObjs.get(o.t); return (rec && !rec.dead && rec.mv.get(o.pi)) || null; }; // bourg (gfx_town) ou dehors (gfx_feat)
function bump(ctx, h, o, x, y) { // ses bosses (bumps.js) le suivent : rien sous les pieds là où il était ; dans des bras, nulle part
  const f = h.fb || (h.p && h.p.fb), B = ctx.bumps; if (!f || !B) return; bumpReset(B, 'g', o.id); // ses formes, dures ou souples (foot_bumps.js)
  const r = o.rec; if (r && r[4] & (MOVE.HELD | MOVE.GONE)) return;
  const w = spot(ctx, o, h, x, y); footBumps(B, f[0], w[0], w[2], f[1], f[2], f[3], o.id, f[4]);
}

function place(h, wx, wy, wz, done, tx = 0, tz = 0) { // pose la pièce, ou chaque instance du lot, au point monde donné (tx, tz : couché comme la pente)
  h.gone = 0; if (h.a) { h.a.position.set(wx, wy, wz); h.a.rotation.set(tx, h.a.rotation.y, tz, 'YXZ'); return; }
  const p = h.p; if (p.lamp) p.lamp.position.set(wx, wy, wz); _o.position.set(wx, wy, wz); _o.rotation.set(tx, p.rot, tz, 'YXZ'); _o.scale.set(p.sx, p.sy ?? (h.key.startsWith('pillar') ? p.sx : 1), p.sz); _o.updateMatrix();
  for (const q of h.parts) { q.im.setMatrixAt(q.i, _m.multiplyMatrices(_o.matrix, q.w)); q.im.instanceMatrix.needsUpdate = true; q.im.computeBoundingSphere(); if (q.im.parent) q.im.parent.userData.bs = null; } // son voisinage (gfx_town.near) s'étend avec elle
}
function hide(h) { h.gone = 1; if (h.a) { h.a.position.y = -80; return; } if (h.p && h.p.lamp) h.p.lamp.position.y = -80; for (const q of h.parts) { q.im.setMatrixAt(q.i, ZERO); q.im.instanceMatrix.needsUpdate = true; } } // dans un sac (obj_use : MOVE.GONE) : nulle part
// Point monde d'un objet posé sur la case (x, y) : il garde le décalage qu'il avait dans sa case d'origine (rien n'est au cordeau).
function spot(ctx, o, h, x, y) { // posé sur le relief comme gfx_town (found.js) : couché comme la pente, rien dans le sol (w.tx, w.tz : inclinaison)
  const gx = x + h.p.x - o.hx, gy = y + h.p.y - o.hy, key = h.key || (h.a && h.a.userData.key), fp = key && ctx.grid ? footOf.known(key) : null;
  if (!fp) { const w = [gx * C, ctx.grid ? heightAt(ctx.grid, gx, gy) : Y0, gy * C]; w.tx = w.tz = 0; return w; }
  const f = fitOf(ctx.grid, key, gx, gy, h.p.rot ?? (h.a ? h.a.rotation.y : 0), fp, h.p.sx || 1, h.p.sz || h.p.sx || 1, FT), w = [gx * C, f.y, gy * C]; w.tx = f.tx; w.tz = f.tz; if (o.rec && o.rec[4] & MOVE.FELL && o.rec[1] === x && o.rec[2] === y) { w[1] += 0.32; w.tx += 1.5; } return w; // renversé dans un combat (sf_decor.js)
}

function slide(ctx, s, e) {
  const o = objById(s, e.id), h = o && !o.st ? handle(ctx, o) : null; if (!h) return;
  const S = st(ctx), a = spot(ctx, o, h, e.fx, e.fy), b = spot(ctx, o, h, e.x, e.y);
  S.tw = S.tw.filter((t) => t.h !== h); h.cx = e.x; h.cy = e.y;
  if (e.home) S.on.delete(o.id); else S.on.set(o.id, h);
  bump(ctx, h, o, e.x, e.y); if (o.rec && o.rec[4] & MOVE.GONE) { hide(h); return; }
  if (e.far) { place(h, b[0], b[1], b[2], true, b.tx, b.tz); return; }
  S.tw.push({ h, a, b, k: 0, id: o.id, p: null });
  if (ctx.vfx) spawnParticles(ctx.vfx, 'dust', a[0], a[1] + 0.15, a[2], 4, 0.5, 0.5);
}

function sync(ctx, s) { // deux fois par seconde : ce qui est hors place l'est aussi à l'écran (bourg revenu dans la scène, partie reprise, lot chargé)
  const S = st(ctx), live = new Set();
  for (const r of displaced(s)) {
    const o = objById(s, r[0]), h = o && handle(ctx, o); live.add(r[0]);
    if (!h) { S.on.delete(r[0]); continue; }
    if (r[4] & MOVE.GONE) { if (!h.gone) { hide(h); bump(ctx, h, o, r[1], r[2]); } S.on.set(r[0], h); h.cx = r[1]; h.cy = r[2]; continue; }
    if (h.cx === r[1] && h.cy === r[2] && !h.gone) continue;
    const b = spot(ctx, o, h, r[1], r[2]); place(h, b[0], b[1], b[2], true, b.tx, b.tz); h.cx = r[1]; h.cy = r[2]; S.on.set(r[0], h); bump(ctx, h, o, r[1], r[2]);
  }
  for (const [id, h] of S.on) {
    if (live.has(id)) continue;
    const o = objById(s, id); S.on.delete(id);
    if (o && handle(ctx, o) === h && !S.tw.some((t) => t.h === h)) { const b = spot(ctx, o, h, o.hx, o.hy); place(h, b[0], b[1], b[2], true, b.tx, b.tz); h.cx = h.cy = undefined; bump(ctx, h, o, o.hx, o.hy); }
  }
}

const H = { handle, place, spot, st, hide }; // aides prêtées à gfx_tote.js (porter à bras) et gfx_use.js (assis : stepHeftGfx.H)

// Par image (render3d.renderFrame.world). p : le héros.
export function stepHeftGfx(ctx, s, p, dt) {
  const S = st(ctx);
  if ((S.t -= dt) <= 0 && !s.events.some((e) => e.t === 'obj_move')) { S.t = 0.5; sync(ctx, s); } // pas pendant qu'un déplacement attend d'être montré (il glisserait deux fois)
  for (let i = S.tw.length - 1; i >= 0; i--) {
    const t = S.tw[i]; if (t.w > 0) { t.w -= dt; continue; } // il attend que celui qui pousse ait les mains dessus (gfx_contact.js)
    t.k = Math.min(1, t.k + dt / (t.d || SLIDE)); // t.d : au pas de celui qui le déplace
    const k = t.k * t.k * (3 - 2 * t.k), a = t.a, b = t.b;
    t.p = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; // le marqueur le suit (interact_fx.js)
    place(t.h, t.p[0], t.p[1], t.p[2], t.k >= 1, (a.tx || 0) + ((b.tx || 0) - (a.tx || 0)) * k, (a.tz || 0) + ((b.tz || 0) - (a.tz || 0)) * k);
    if (t.k >= 1) S.tw.splice(i, 1);
  }
  stepToteGfx(ctx, s, p, dt, H); // ce qu'on porte à bras suit son porteur (gfx_tote.js) ; qui pousse ou tire vient au contact (gfx_contact.js)
  return S.tw.length;
}
stepHeftGfx.H = H;

// Événements du cœur (main.onEvents). Retourne le nombre d'événements traités.
export function feedHeftFx(app, ev) {
  const s = app.state, ctx = app.ctx; let k = 0;
  for (const e of ev) {
    if (e.t === 'obj_move') {
      k++; slide(ctx, s, e); // celui qui le pousse ou le tire : gfx_contact.js (par feedToteFx)
    } else if (e.t === 'obj_stuck' && e.idx === s.playerIdx) { k++; lifeToast(app, (e.slip ? 'Ça t\'échappe des mains. ' : '') + stuckText(e, e.n | 0)); }
    else if (e.t === 'obj_react') {
      k++; const m = ctx.entityMeshes.get(getNpc(s, e.idx, N).entityId);
      if (showBark.there(m) && ctx.barks) { showBark(ctx.barks, m, reactText(e.kind, e.k, hash2D(e.idx, e.tick, s.seed | 0)), e.kind === 'mine' || e.kind === 'mess'); m.userData.talkT = 2.4; }
    } else if (e.t === 'force_up' && e.idx === s.playerIdx) { k++; lifeToast(app, `Tes bras forcissent : force ${e.f} (${forceWord(e.f).toLowerCase()}).`); }
  }
  return k + feedToteFx(app, ev, H); // soulevé, posé, lâché (gfx_tote.js)
}
