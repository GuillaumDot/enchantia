#!/usr/bin/env node
// tools/pw/oldsave.mjs — Une partie écrite par une version d'avant se reprend-elle avec celle-ci ? Ouvre l'ancienne, commence une partie,
// la quitte, sert la nouvelle sur la même origine, touche le titre, puis « Reprendre ». Dessins sautés : une demi-minute.
//   git worktree add /tmp/ancien origin/main && node tools/pw/oldsave.mjs /tmp/ancien [--root .] [--seed 7]      rend 1 si une étape manque
import { launch, serve, sleep, run } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, old = argv[0], root = opt('--root', process.cwd()), seed = +opt('--seed', 7);
if (!old || old.startsWith('--')) { console.error('usage : node tools/pw/oldsave.mjs <ancien arbre> [--root .] [--seed 7]'); process.exit(1); }
const g = await launch({ w: 422, h: 195 }), { page } = g, t0 = Date.now(), log = (k, v) => console.log(((Date.now() - t0) / 1000).toFixed(1), k, v === undefined ? '' : JSON.stringify(v));
try {
  await page.addInitScript((seed) => { if (!sessionStorage.getItem('enchantia.newworld') && !sessionStorage.getItem('oldsave.relue')) globalThis.ENCHANTIA_SEED = seed >>> 0; for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = function () {}; }, seed);
  await serve(page, old); await page.goto('http://g/index.html');
  await page.waitForFunction(() => document.getElementById('create') && !document.getElementById('create').disabled, null, { timeout: 60000 }); await page.evaluate(() => import('./src/main.js').then((m) => { window.__app = m.appState; })); await page.waitForFunction(() => window.__app.intro, null, { timeout: 60000 }); log('ancien titre');
  await page.evaluate(() => document.getElementById('create').click()); await page.waitForFunction(() => document.getElementById('begin'), null, { timeout: 60000 }); await page.evaluate(() => document.getElementById('begin').click());
  await page.waitForFunction(() => window.__app && window.__app.running && window.__app.ctx && window.__app.ctx.frame > 3, null, { timeout: 60000 }); await page.evaluate(() => import('./src/wake_view.js').then((m) => { m.WAKEV.d = 0.05; m.WAKEV.wait = 0; })); await sleep(3000);
  log('ancienne partie', await run(page, '({ m: s.minute, nom: s.ext[s.playerIdx].name, sac: Object.keys(s.ext[s.playerIdx].inv || {}).length, pnj: s.npcCount })'));
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await sleep(4000); log('écrite', await page.evaluate(() => import('./src/save.js').then((m) => m.loadLocalTlv()).then((x) => x && x.saveSeq)));
  await page.unroute('**/*').catch(() => {}); await serve(page, root); await page.evaluate(() => sessionStorage.setItem('oldsave.relue', '1')); await page.reload(); // graine et terrain : lus dans la partie, comme chez le joueur
  await page.waitForFunction(() => { const t = document.getElementById('touch'); return t && !t.hidden; }, null, { timeout: 60000 }); await page.evaluate(() => import('./src/main.js').then((m) => { window.__app = m.appState; })); log('titre neuf'); await page.touchscreen.tap(200, 120);
  await page.waitForFunction(() => document.getElementById('rest'), null, { timeout: 60000 }); await sleep(3000);
  log('reprise', await run(page, '({ m: s.minute, mode: app.creating, nom: s.ext[s.playerIdx].name, pnj: s.npcCount, anim: ctx.entityMeshes.get(s.playerIdx + 1).userData.anim })'));
  await page.evaluate(() => document.getElementById('rest-go').click()); await sleep(5000);
  log('repris', await run(page, '({ m: s.minute, graine: globalThis.ENCHANTIA_SEED, terrain: globalThis.ENCHANTIA_GEN, creating: app.creating, anim: ctx.entityMeshes.get(s.playerIdx + 1).userData.anim, sac: Object.keys(s.ext[s.playerIdx].inv || {}).length })'));
} catch (e) { log('✗', String(e).slice(0, 400)); process.exitCode = 1; } finally { if (g.errors.length) log('erreurs', g.errors.slice(0, 5)); await g.close(); }
process.exit(process.exitCode || (g.errors.length ? 2 : 0));
