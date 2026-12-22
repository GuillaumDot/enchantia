#!/usr/bin/env node
// tools/pw/walk.mjs — Se déplacer au milieu des gens, dans une vraie partie (Chromium), au clavier : le héros part du même point dans
// huit directions, touche tenue ; mesure ce qui l'arrête et les corps qui se traversent.
//   node tools/pw/walk.mjs --at 40,52 --hour 12 [--secs 9] [--seed 7] [--root /tmp/base]   avant/après contre un arbre de main
// Arrêts : temps passé touche tenue à moins de 0,25 m/s, rangé par cause : « départ » (le premier pas tarde), « corps » (un être à moins de 1 m, devant), « décor » (la case
// visée est fermée), « coin » (la case est prise par un être ou l'angle
// d'un mur), « rien » (aucune raison visible : le défaut à chasser). Traversées : images où deux corps debout ont leurs centres à
// moins de 0,38 m (deux poitrines l'une dans l'autre), héros d'un côté, passants entre eux de l'autre. Rien n'est dessiné pendant la
// mesure (60 images par seconde au lieu de 4 sous swiftshader). Comparer deux arbres, jamais un chiffre seul.
import { openGame, tp, hour, sleep, openEyes } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const [px, py] = opt('--at', '40,52').split(',').map(Number), secs = +opt('--secs', 9);
const g = await openGame({ w: 420, h: 200, dpr: 1, seed: +opt('--seed', 7), root: opt('--root') || undefined });
const DIR = [['KeyW'], ['KeyW', 'KeyD'], ['KeyD'], ['KeyS', 'KeyD'], ['KeyS'], ['KeyS', 'KeyA'], ['KeyA'], ['KeyW', 'KeyA']];
try {
  await tp(g.page, px, py); await hour(g.page, +opt('--hour', 12), 900); await sleep(+opt('--wait', 20) * 1000); await openEyes(g.page);
  await g.page.evaluate(async () => {
    const S = await import('./src/state.js'), s0 = window.__app.state;
    const W = window.__walk = { id: S.getNpc(s0, s0.playerIdx, {}).entityId, on: 0, t: 0, dist: 0, stop: { depart: 0, corps: 0, decor: 0, coin: 0, rien: 0 }, hero: 0, folk: 0, frames: 0, near: 0, at: {} };
    const E = window.__app, up = (o) => { const u = o.userData || {}; return o.visible && !u.quad && !u.dead && (u.rig || u.human || u.mv); };
    E.ctx.renderer.render = () => {}; // sans dessin : 60 images par seconde, la vraie cadence du jeu
    let last = 0, lx = 0, lz = 0, slow = 0, mx = 0, mz = 0;
    const step = (now) => {
      requestAnimationFrame(step); const s = E.state, c = E.ctx; if (!s || !c || !c.entityMeshes) return;
      const id = W.id, h = c.entityMeshes.get(id); if (!h) return;
      const dt = Math.min(0.5, (now - last) / 1000); last = now; const x = h.position.x, z = h.position.z, d = Math.hypot(x - lx, z - lz); lx = x; lz = z;
      if (!W.on) { slow = 0; return; } if (d > 3) return;
      W.frames++; W.t += dt; W.dist += d; if (d > 0.02) { mx = (x - W.sx) || mx; mz = (z - W.sz) || mz; }
      const P = []; for (const [k, o] of c.entityMeshes) if (up(o) && Math.hypot(o.position.x - x, o.position.z - z) < 12) P.push([k, o.position.x, o.position.z, o.position.y]);
      let front = 0; W.near += P.length - 1;
      for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
        const q = Math.hypot(P[i][1] - P[j][1], P[i][2] - P[j][2]); if (Math.abs(P[i][3] - P[j][3]) > 0.7) continue;
        const mine = P[i][0] === id || P[j][0] === id; if (mine && q < 1.1) front = 1; if (q < 0.38) { if (mine) W.hero++; else W.folk++; }
      }
      slow = dt > 0 && d / dt < 0.25 ? slow + dt : 0;
      if (slow > 0.4) { const q = S.getNpc(s, s.playerIdx, {}), D = E.joy.dir || { dx: 0, dy: 0 }, shut = s.blocked(q.gridX + D.dx, q.gridY + D.dy), who = !shut && s.blocked(q.gridX + D.dx, q.gridY + D.dy, s.playerIdx); const why = !D.dx && !D.dy ? 'depart' : front ? 'corps' : shut ? 'decor' : who ? 'coin' : 'rien'; W.stop[why] += dt; const k = why + ' ' + (x / 2).toFixed(1) + ',' + (z / 2).toFixed(1) + ' case ' + q.gridX + ',' + q.gridY + ' vers ' + D.dx + ',' + D.dy; W.at[k] = (W.at[k] || 0) + dt; }
    };
    requestAnimationFrame(step);
  });
  for (const keys of DIR) {
    await tp(g.page, px, py); await sleep(1500);
    await g.page.evaluate((keys) => { const W = window.__walk; W.key = keys.join('+'); for (const code of keys) window.dispatchEvent(new KeyboardEvent('keydown', { code })); W.on = 1; }, keys);
    await sleep(secs * 1000);
    await g.page.evaluate((keys) => { window.__walk.on = 0; for (const code of keys) window.dispatchEvent(new KeyboardEvent('keyup', { code })); }, keys);
  }
  const W = await g.page.evaluate(() => window.__walk), f = (v) => v.toFixed(1);
  console.log(`marche ${f(W.t)} s, ${f(W.dist)} m, ${W.frames} images, ${f(W.near / W.frames)} passants à moins de 12 m`);
  console.log(`arrêts : départ ${f(W.stop.depart)} s · corps ${f(W.stop.corps)} s · décor ${f(W.stop.decor)} s · coin ou être de la case ${f(W.stop.coin)} s · sans raison ${f(W.stop.rien)} s`);
  for (const [k, v] of Object.entries(W.at).sort((a, b) => b[1] - a[1]).slice(0, +opt('--list', 8))) console.log('   ' + f(v) + ' s ' + k);
  console.log(`corps l'un dans l'autre : héros ${W.hero} images · passants ${W.folk}`);
  const err = (g.errors || []).slice(0, 3); if (err.length) console.log('erreurs :', err);
} finally { await g.close(); }
