// www/src/bar_fx.js — Les obstacles à l'image : la réplique de celui qui juge, demande, accepte ou refuse (bar_say.js, événement bar) passe en
// bulle, un mot prévient le héros quand on s'adresse à lui ; un arbre qui s'abat soulève la poussière et s'entend, un tronc dégagé aussi. Les
// gestes sont tirés du même événement par gest_events.js. syncLogs pose les troncs couchés (road_log.js) dans la scène : fût, souche, houppier
// brisé, couchés comme la pente ; appelé avec les ouvrages du bourg (gfx_build.js, deux fois par seconde).
import { getNpc, hash2D } from './state.js';
import { barLine, barToast } from './bar_say.js';
import { feedCrowdFx } from './crowd_fx.js';
import { traitsOf } from './hero_traits.js';
import { meansOf } from './bar_mind.js';
import { logAt, logCells, LOGS } from './road_log.js';
import { showBark } from './npc_barks.js';
import { plateOf } from './ui_plate.js';
import { lifeToast } from './life_fx.js';
import { spawnParticles } from './vfx3d.js';
import { spawnDebris } from './vfx_physics.js';
import { groundSmooth } from './loco.js';

const N = {}, FAR = 34, gy = (ctx, x, y) => { const h = ctx.hmap ? groundSmooth(ctx.hmap, x * 2, y * 2) : 0; return Number.isFinite(h) ? h : 0; };

// Événements du cœur (main.onEvents). Retourne le nombre d'événements traités.
export function feedBarFx(app, ev) {
  const s = app.state, ctx = app.ctx; if (!s || !ctx || !ctx.entityMeshes) return 0; let k = feedCrowdFx(app, ev); // la foule (crowd_fx.js)
  for (const e of ev) {
    if (e.t === 'road_log') {
      k++; const g = e.how === 'fall' ? logAt(s, e.x, e.y) : null, C = g ? logCells(g) : [[e.x, e.y]]; if (ctx.build) ctx.build.t = 9; // l'ouvrage est resynchronisé tout de suite
      for (const [x, y] of C) { const h = gy(ctx, x, y); if (ctx.vfx) spawnParticles(ctx.vfx, 'dust', x * 2, h + 0.3, y * 2, 5, 0.9, 1.1); if (ctx.phys) spawnDebris(ctx.phys, x * 2, h + 0.4, y * 2, e.how === 'open' ? 6 : 3, 2.4, 0x8a6a42); }
      continue;
    }
    if (e.t !== 'bar' || !(e.idx >= 0)) continue; k++;
    const m = ctx.entityMeshes.get(getNpc(s, e.idx, N).entityId); if (e.idx === s.playerIdx || !m || !m.visible || !ctx.barks) continue;
    const M = meansOf(s, e.idx); if (M.beast) continue; const line = barLine(e, hash2D(e.idx, e.tick, s.seed | 0) >>> 0, M.k, M.lord);
    if (line) { showBark(ctx.barks, m, line, e.how === 'no' && e.why === 'grudge', e.how === 'aid' || e.how === 'no' ? 0.9 : 0, e.to !== undefined ? e.to : -1); m.userData.talkT = 2.2; } // la réponse vient après la demande
    const t = barToast(e, s.playerIdx, (plateOf(s, e.idx) || {}).name || 'Quelqu\'un'); if (t) lifeToast(app, t);
  }
  return k;
}

// Les troncs autour du héros. want(ctx, B, id, key, x, y, z, rot, sc) : gfx_build (crée, garde, retire). Retourne combien sont posés.
export function syncLogs(ctx, B, s, p, want) {
  let k = 0;
  for (const g of (s.w && s.w.lg) || []) {
    if (Math.max(Math.abs(g[0] - p.gridX), Math.abs(g[1] - p.gridY)) > FAR) continue;
    const q = logAt.thing(g), id = 'lg' + g[0] + ',' + g[1] + ',' + g[4], c = Math.cos(q.rot), z = -Math.sin(q.rot), h = LOGS.len * q.sx / 4, at = (t) => [g[0] + c * t, g[1] + z * t], a = at(-h), b = at(h), ya = gy(ctx, a[0], a[1]), yb = gy(ctx, b[0], b[1]), left = 1 - 0.45 * Math.min(1, g[5] / LOGS.work);
    const o = want(ctx, B, id, q.k, g[0] * 2, Math.max((ya + yb) / 2, gy(ctx, g[0], g[1]) - 0.12), g[1] * 2, q.rot, 1); if (!o) continue; k++;
    o.rotation.order = 'YXZ'; o.rotation.z = Math.atan2(yb - ya, h * 4); o.scale.set(q.sx * left, q.sy, q.sz); // il raccourcit à mesure qu'on le débite
    const e = at(h + 0.7), f = at(-h - 0.9); if (g[5] < LOGS.work * 0.6) want(ctx, B, id + 'h', 'bush_02', e[0] * 2, gy(ctx, e[0], e[1]) - 0.1, e[1] * 2, q.rot + 0.7, 1.25); want(ctx, B, id + 's', 'stump_01', f[0] * 2, gy(ctx, f[0], f[1]), f[1] * 2, q.rot, 1);
  }
  return k;
}
