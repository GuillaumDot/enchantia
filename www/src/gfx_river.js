// www/src/gfx_river.js — Ce que les artères montrent près du héros (rendu) : les barges marchandes du fleuve (river_barge.js), leur batelier debout à bord,
// les ballots de leur cargaison, et les bouches du souterrain (sewer_fx.js : égouts des bourgs, porches de pierre ailleurs). Posé par
// gfx_build.js deux fois par seconde avec son `want` ; entre deux poses, syncRiver.frame fait glisser la barge au fil de l'eau, sans à-coup.
//   syncRiver(ctx, B, s, p, { want, waterY, groundY })      syncRiver.frame(ctx, B, s, dt)
import { bargesOf } from './river_barge.js';
import { syncMouths } from './sewer_fx.js';

const FAR = 30, TAU = Math.PI * 2, LOAD = ['prop_crate', 'prop_barrel', 'prop_crate_02'];
const turn = (a, b, k) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; return a + d * k; };

export function syncRiver(ctx, B, s, p, H) {
  const L = B.riv || (B.riv = new Map()); L.forEach((q) => { q.seen = false; }); let n = 0;
  if (p.gridX < -1024 || p.gridX > 1024) return 0;
  for (const b of bargesOf(s)) {
    if (Math.abs(b.x - p.gridX) > FAR || Math.abs(b.y - p.gridY) > FAR) continue; let q = L.get(b.id); const rot = Math.atan2(b.dx, b.dy);
    if (!q) L.set(b.id, q = { x: b.x * 2, z: b.y * 2, r: rot }); q.seen = true; q.tx = b.x * 2; q.tz = b.y * 2; q.tr = rot; q.moor = b.moor; q.y = H.waterY(ctx, b.x, b.y, q.y ?? 0); if (Math.hypot(q.tx - q.x, q.tz - q.z) > 14) { q.x = q.tx; q.z = q.tz; q.r = rot; }
    q.o = H.want(ctx, B, 'barge' + b.id, 'boat_barque', q.x, q.y, q.z, q.r, 1.5); let c = 0; for (const k in b.g) c += b.g[k]; const m = Math.min(3, Math.ceil(c / 8)); q.c = [];
    for (let i = 0; i < m; i++) q.c.push(H.want(ctx, B, 'bargo' + b.id + i, LOAD[i], q.x, q.y, q.z, q.r + i, 0.7)); q.who = b.who; n++;
  }
  L.forEach((q, k) => { if (!q.seen) L.delete(k); }); return n + syncMouths(ctx, B, s, p, H);
}
syncRiver.frame = (ctx, B, s, dt) => {
  syncMouths.frame(B, dt); if (!B.riv || !B.riv.size) return; const k = 1 - Math.exp(-dt * 1.6);
  B.riv.forEach((q) => {
    q.x += (q.tx - q.x) * k; q.z += (q.tz - q.z) * k; q.r = turn(q.r, q.tr, k); const y = q.y + Math.sin(B.time * 1.1 + q.r) * 0.03; if (q.o) { q.o.position.set(q.x, y, q.z); q.o.rotation.y = q.r; }
    q.c.forEach((c, i) => { if (c) { const d = -0.9 + i * 0.75; c.position.set(q.x + Math.sin(q.r) * d, y + 0.28, q.z + Math.cos(q.r) * d); } });
    const m = q.who >= 0 && ctx.entityMeshes.get(s.dv.getUint32(q.who * 64, true)); if (m) { m.position.set(q.x + Math.sin(q.r) * 1.7, y + 0.35, q.z + Math.cos(q.r) * 1.7); m.rotation.y = q.r; } // à la barre
  });
};
