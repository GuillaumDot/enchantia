// www/src/gfx_yard.js — La réserve du bourg à l'écran (Three) : un seul dessin par cour, refait quand un tas change ; et les bûches qui attendent à la coupe.
// Matière et attributs sont ceux des bâtiments (gfx_works.js) : aucun programme de plus sur l'iPhone.
//   syncYards(ctx, s, p)   deux fois par seconde (gfx_build.stepBuild)
import * as THREE from '../vendor/three.module.min.js';
import { heightAt } from './relief.js';
import { SETTLEMENTS } from './settlement.js';
import { Clay } from './frame_geo.js';
import { DIR4, worksOf } from './works.js';
import { courtOfWork } from './backyard.js';
import { courtGeo } from './court_geo.js';
import { yardOf, pilesOf, deckOf } from './town_yard.js';
import { pileGeo } from './yard_geo.js';
import { syncWorks } from './gfx_works.js';

const FAR = 52, _m = new THREE.Matrix4();
function show(ctx, G, id, sig, x, y, rot, piles, fill) { // piles : les tas ; ou fill(C, h) : h(x, z) la hauteur du sol, en repère local
  const o = G.get(id); if (o && o.sig === sig) return o; if (o) drop(ctx, G, id); const C = Clay(), c = Math.cos(rot), n = Math.sin(rot), h0 = heightAt(ctx.grid, x, y);
  if (fill) fill(C, (lx, lz) => heightAt(ctx.grid, x + (lx * c + lz * n) / 2, y + (lz * c - lx * n) / 2) - h0); else for (const q of piles) { const dx = (q.x - x) * 2, dz = (q.y - y) * 2; pileGeo(C, q.k, q.n, dx * c - dz * n, dx * n + dz * c, heightAt(ctx.grid, q.x, q.y) - h0, q.x * 7 + q.y * 13); }
  const im = C.p.length ? syncWorks.solid(ctx, C, _m.makeRotationY(rot).setPosition(x * 2, h0, y * 2)) : null; if (C.p.length && !im) return null; if (im) { im.userData.key = 'yard'; ctx.scene.add(im); } G.set(id, { sig, im }); return o;
}
function drop(ctx, G, id) { const o = G.get(id); if (o && o.im) { ctx.scene.remove(o.im); o.im.geometry.dispose(); o.im.dispose(); } G.delete(id); }

export function syncYards(ctx, s, p) {
  const F = ctx.yardFx || (ctx.yardFx = { s: null, m: new Map() }), G = F.m; if (F.s !== s) { for (const id of [...G.keys()]) drop(ctx, G, id); F.s = s; } if (!ctx.grid || !ctx.townLoad) return 0; const seen = new Set();
  for (const T of SETTLEMENTS) {
    if (!(T.r > 0) || Math.max(Math.abs(T.x - p.gridX), Math.abs(T.y - p.gridY)) > FAR + T.r + 20) continue;
    const Y = yardOf(s, T.id); if (Y && Math.max(Math.abs(Y.x - p.gridX), Math.abs(Y.y - p.gridY)) <= FAR) { const P = pilesOf(s, T.id), d = DIR4[Y.r]; seen.add('y' + T.id); show(ctx, G, 'y' + T.id, P.map((q) => q.k + q.n + ',' + q.x).join('|'), Y.x, Y.y, Math.atan2(d[0], d[1]), P); }
    const D = deckOf(s, T.id); if (D && Math.max(Math.abs(D.x - p.gridX), Math.abs(D.y - p.gridY)) <= FAR) { seen.add('d' + T.id); show(ctx, G, 'd' + T.id, 'd' + D.n, D.x, D.y, T.spots.lumber.a || 0, [D]); }
  }
  for (const q of worksOf(s)) { // les arrière-cours des maisons neuves
    if (!q.b || q.d === undefined || Math.max(Math.abs(q.x - p.gridX), Math.abs(q.y - p.gridY)) > FAR) continue; const C = courtOfWork(s, q); if (!C) continue; const d = DIR4[q.r], id = 'c' + q.i; seen.add(id);
    show(ctx, G, id, C.kind + C.stage + '/' + Math.round(C.grow * 5), q.x + d[0] * (1 - q.p), q.y + d[1] * (1 - q.p), Math.atan2(d[0], d[1]), null, (K, h) => courtGeo(K, C, h, q.i * 37));
  }
  for (const id of [...G.keys()]) if (!seen.has(id)) drop(ctx, G, id); return G.size;
}
