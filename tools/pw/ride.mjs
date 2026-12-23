#!/usr/bin/env node
// tools/pw/ride.mjs — Les attelages dans une vraie partie : pose deux charrettes face à face sur une grande route, le héros au
// bord de la route, note à chaque image où sont le cheval et la caisse, et prend des vues d'une caméra à part. Mesures : vitesse la plus basse
// en roulant, virage, écart entre brancards et cheval, roulis et tangage de la caisse, place dans la largeur de la route.
//   node tools/pw/ride.mjs /tmp/cap [--secs 14] [--views 6] [--road r,k] [--gap 24] [--seed 7] [--dpr 1] [--size 720x440] [--high 9] [--root <arbre>]
import fs from 'fs';
import path from 'path';
import { openGame, tp, hour, sleep, openEyes } from './lib.mjs';
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const secs = +opt('--secs', 14), views = +opt('--views', 6), road = opt('--road', ''), gap = +opt('--gap', 24), seed = +opt('--seed', 7), dpr = +opt('--dpr', 1), [w, h] = opt('--size', '720x440').split('x').map(Number), high = +opt('--high', 9), root = opt('--root', undefined), dir = argv[0];
if (!dir) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 6).join('\n')); process.exit(1); }
fs.mkdirSync(dir, { recursive: true });
const t0 = Date.now(), g = await openGame({ w, h, dpr, root, seed }), P = g.page;
try {
  await tp(P, 40, 52); await hour(P, 10); await sleep(3000); await openEyes(P);
  const W = await P.evaluate(async ([road, gap]) => { // deux attelages posés face à face, chacun sur sa voie, à « gap » cases l'un de l'autre ; ils se croisent d'eux-mêmes
    const S = await import('./src/state.js'), C = await import('./src/caravan.js'), Ln = await import('./src/cart_lane.js').catch(() => null), R = await import('./src/cart_road.js'), T = await import('./src/settlement.js'), s = window.__app.state;
    let [r, k] = road ? road.split(',').map(Number) : [T.ROADS.map((q, i) => [q.wide ? R.roadLen(i) : 0, i]).sort((a, b) => b[0] - a[0])[0][1], -1]; const lane = (d) => (Ln ? Ln.lanePath(s, r, d) : R.PATHS[r]), n = R.roadLen(r);
    if (k < 0) { let best = -1e9; for (let q = 20; q < n - 20; q++) { let f = 0; for (const d of [1, -1]) { const L = lane(d); for (let j = -gap; j <= gap; j++) if (s.blocked(L[(q + j) * 2], L[(q + j) * 2 + 1]) || C.cartAt(s, L[(q + j) * 2], L[(q + j) * 2 + 1])) f -= 9; } if (Ln) for (let j = -6; j <= 6; j++) f += Ln.laneAt.narrow(s, r, q + j) ? -2 : 1; if (f > best) { best = f; k = q; } } }
    const L = C.cartsOf(s).filter((c) => c.h >= 0 && c.drv >= 0 && c.st < 2).slice(0, 2); if (L.length < 2) return null;
    L.forEach((c, i) => { const d = i ? -1 : 1, P = lane(d), q = k - d * Math.round(gap / 2), e = s.ext[c.drv]; Object.assign(c, { r, d, k: q, x: P[q * 2], y: P[q * 2 + 1], cx: P[(q - d) * 2], cy: P[(q - d) * 2 + 1], st: 0, t: 0, stuck: 0, tw: 0 }); for (const f of ['by', 'kb', 'hs', 'pk', 'bog', 'cp', 'hb', 'tip', 'fix', 'rob', 'wh']) delete c[f]; S.setNpc(s, c.h, { gridX: c.x, gridY: c.y, bitFlags: S.getNpc(s, c.h, {}).bitFlags }); S.setNpc(s, c.drv, { gridX: c.cx, gridY: c.cy, bitFlags: S.getNpc(s, c.drv, {}).bitFlags }); if (e) e.cart = c.id; });
    return { r, k, ids: L.map((c) => c.id), m: 0 };
  }, [road, gap]);
  if (!W) { console.log('✗ moins de deux attelages'); process.exitCode = 2; throw 0; }
  await P.evaluate(async (W) => {
    const S = await import('./src/state.js'), R = await import('./src/cart_road.js'), C = await import('./src/caravan.js'), T = await import('./vendor/three.module.min.js'), a = window.__app, s = a.state, L = R.PATHS[W.r], k = Math.max(3, Math.min(L.length / 2 - 4, W.k)), x = L[k * 2], y = L[k * 2 + 1], dx = Math.sign(L[k * 2 + 4] - L[k * 2 - 4]), dy = Math.sign(L[k * 2 + 5] - L[k * 2 - 3]);
    for (let j = 5; j < 12; j++) for (const g of [1, -1]) { const u = x - dy * j * g, v = y + dx * j * g; if (!s.blocked(u, v)) { S.setNpc(s, s.playerIdx, { gridX: u, gridY: v }); j = 99; break; } }
    a.ctx.needsResync = true; const Q = (window.__ride = { L: [], x, y, dx, dy, ids: W.ids }), id = W.ids; let last = a.ctx.time; const draw = a.ctx.renderer.render.bind(a.ctx.renderer); // sans dessin entre deux vues : la vraie cadence du jeu
    a.ctx.renderer.render = (sc, cam) => { sc.updateMatrixWorld(); if (cam) cam.updateMatrixWorld(); };
    const f = () => { const now = a.ctx.time, dt = now - last; last = now; const G = a.ctx.world && a.ctx.world.carts; if (G) for (const c of C.cartsOf(s)) { const o = G.get(c.id), m = c.h >= 0 && a.ctx.entityMeshes.get(c.h + 1); if (o && m && m.visible && dt > 0) Q.L.push([c.id, now, dt, m.position.x, m.position.z, m.rotation.y, m.userData.spd || 0, o.position.x, o.position.z, o.rotation.x, o.rotation.y, o.rotation.z, c.x * 2, c.y * 2, c.st, o.userData.tied ? 1 : 0]); } requestAnimationFrame(f); }; f();
    window.__rideView = (high) => { const x = a.ctx, pos = id.map((i) => x.world && x.world.carts.get(i)).filter(Boolean).map((o) => o.position); if (!pos.length) return null; const c = new T.PerspectiveCamera(40, x.renderer.domElement.width / x.renderer.domElement.height, 0.1, 300), mx = pos.reduce((q, p) => q + p.x, 0) / pos.length, mz = pos.reduce((q, p) => q + p.z, 0) / pos.length, my = pos[0].y, sp = pos.length > 1 ? Math.min(22, Math.hypot(pos[0].x - pos[1].x, pos[0].z - pos[1].z)) : 0; c.position.set(mx - Q.dy * (high * 0.8) - Q.dx * (6 + sp * 0.7), my + high + sp * 0.35, mz + Q.dx * (high * 0.8) - Q.dy * (6 + sp * 0.7)); c.lookAt(mx, my + 0.6, mz); x.renderer.setRenderTarget(null); x.renderer.clear(); draw(x.scene, c); return x.renderer.domElement.toDataURL('image/png'); };
  }, W);
  console.log(`rencontre sur la route ${W.r}, vers la case ${W.k}, attelages ${W.ids.join(' et ')} (après ${W.m} min)`); const clock = () => P.evaluate(() => window.__app.ctx.time), upTo = async (q) => { for (let i = 0; i < 400 && (await clock()) < q; i++) await sleep(60); }; await openEyes(P); const c0 = (await clock()) + 2; await upTo(c0); await P.evaluate(() => { window.__ride.L.length = 0; });
  for (let i = 0; i < views; i++) { await upTo(c0 + (secs * (i + 1)) / views); const d = await P.evaluate((hi) => window.__rideView(hi), high); if (d) { const f = path.join(dir, `route_${i}.png`); fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64')); console.log(f); } }
  const L = await P.evaluate(() => window.__ride.L), by = new Map(); for (const e of L) (by.get(e[0]) || by.set(e[0], []).get(e[0])).push(e);
  for (const [id, E] of by) {
    let vmin = 9, vmax = 0, turn = 0, acc = 0, roll = 0, pit = 0, gap = 0, far = 0, stop = 0, v0 = null; const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    for (let i = 1; i < E.length; i++) { const a = E[i - 1], b = E[i], dt = b[2]; if (!(dt > 0.002) || dt > 0.6) { v0 = null; continue; } const v = Math.hypot(b[3] - a[3], b[4] - a[4]) / dt; if (b[14] === 0) { vmin = Math.min(vmin, v); vmax = Math.max(vmax, v); if (v < 0.2) stop++; } if (v0 !== null) acc = Math.max(acc, Math.abs(v - v0) / dt); v0 = v; turn = Math.max(turn, Math.abs(wrap(b[5] - a[5])) / dt); roll = Math.max(roll, Math.abs(b[11])); pit = Math.max(pit, Math.abs(b[9])); if (b[15]) gap = Math.max(gap, Math.abs(Math.hypot(b[3] - b[7], b[4] - b[8]) - Math.hypot(a[3] - a[7], a[4] - a[8]))); far = Math.max(far, Math.hypot(b[3] - b[12], b[4] - b[13])); }
    console.log(`n°${id} : ${E.length} images, vitesse ${vmin.toFixed(2)} à ${vmax.toFixed(2)} m/s, arrêté ${(100 * stop / E.length).toFixed(0)} %, à-coup ${acc.toFixed(1)} m/s², virage ${turn.toFixed(2)} rad/s, écart à sa case ${far.toFixed(2)} m, brancards ${(gap * 100).toFixed(1)} cm, roulis ${(roll * 57.3).toFixed(1)}°, tangage ${(pit * 57.3).toFixed(1)}°`);
  }
} catch (e) { if (e) throw e; } finally { if (g.errors.length) console.log('erreurs de la page :\n  ' + g.errors.slice(0, 6).join('\n  ')); await g.close(); }
console.log(`fait en ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(g.errors.length ? 2 : process.exitCode || 0);
