#!/usr/bin/env node
// tools/pw/debut.mjs — Le début de partie, geste par geste, dans la vraie page (Chromium) : titre, premier toucher au milieu de l'écran,
// chargement, encart de création, entrée par le bas de l'image, puis fermeture et reprise (dormeurs, Reprendre). Une capture par étape,
// et des mesures : d'où vient le monde (Worker ou fil principal, ms), trajet du héros à l'écran, heure retenue pendant la reprise.
//   node tools/pw/debut.mjs /tmp/debut [--seed 7] [--dpr 1] [--size 844x390] [--only titre|creation|entree|reprise] [--resume (jusqu'à la reprise)]
//        [--nodraw (dessins comptés mais pas faits : dix fois plus vite, pour les mesures seules)] [--init "js" (posé avant le jeu)]
//        [--eval "js" (app, s, ctx) joué juste avant de quitter] [--kind slum|comer|wolf|hermit|convoy (départ imposé)]
import fs from 'fs';
import path from 'path';
import { launch, serve, shot, sleep, run } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, out = argv[0] && !argv[0].startsWith('--') ? argv[0] : '/tmp/debut';
const [w, h] = opt('--size', '844x390').split('x').map(Number), seed = +opt('--seed', 7), kind = ['slum', 'comer', 'wolf', 'hermit', 'convoy'].indexOf(opt('--kind', '')); fs.mkdirSync(out, { recursive: true });
const g = await launch({ w, h, dpr: +opt('--dpr', 1) }), { page } = g, t0 = Date.now(), log = (k, v) => console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(6)} s  ${k}${v === undefined ? '' : ' : ' + (typeof v === 'string' ? v : JSON.stringify(v))}`);
const snap = async (k) => log('capture', await shot(page, path.join(out, k + '.png')));
const ready = async () => { await page.waitForFunction(() => { const t = document.getElementById('touch'); return t && !t.hidden; }, null, { timeout: 90000, polling: 50 }); await page.evaluate(() => import('./src/main.js').then((m) => { window.__app = m.appState; })); };
const hero = () => run(page, '(() => { const m = ctx.entityMeshes.get(s.playerIdx + 1); if (!m) return null; const v = m.position.clone(); v.y += 1; v.project(ctx.camera); return { x: +((v.x + 1) / 2).toFixed(2), y: +((1 - v.y) / 2).toFixed(2), pas: s.tick }; })()');
try {
  await page.addInitScript(({ seed }) => { if (!sessionStorage.getItem('enchantia.newworld')) globalThis.ENCHANTIA_SEED = seed >>> 0; }, { seed });
  if (argv.includes('--nodraw')) await page.addInitScript(() => { for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = function () {}; });
  if (opt('--init')) await page.addInitScript(opt('--init'));
  await serve(page, opt('--root') || undefined, kind >= 0 ? (p) => (p.endsWith('/hero_start.js') ? { type: 'text/javascript', body: fs.readFileSync(path.join(opt('--root') || process.cwd(), 'www', p), 'utf8').replace('pickScene(s, salt)', `pickScene(s, salt, ${kind})`) } : null) : null);
  await page.goto('http://g/index.html'); await ready(); await snap('1_titre'); log('titre', await page.evaluate(() => document.getElementById('welcome').innerText.replace(/\s+/g, ' ').trim()));
  await page.touchscreen.tap(w / 2, h * 0.7); await page.waitForFunction(() => document.querySelector('.ld'), null, { timeout: 5000, polling: 20 }); await snap('2_chargement');
  await page.waitForFunction(() => document.getElementById('begin'), null, { timeout: 240000 }); log('monde', await page.evaluate(() => import('./src/world_gen.js').then((m) => m.makeWorld.last)));
  log('départ', await run(page, '({ kind: s.start.kind, mark: s.start.mark, at: [s.start.x, s.start.y], from: s.start.from, spot: s.start.spot, minute: s.minute, pnj: s.npcCount })'));
  await page.waitForFunction(() => !document.getElementById('wake'), null, { timeout: 120000 }).catch(() => {}); await sleep(6000); await snap('3_creation');
  await page.evaluate(() => { const c = (q) => document.querySelector(q).click(); document.querySelectorAll('.nh-sw')[3].click(); c('[data-k="hair"]'); c('[data-k="beard"]'); c('[data-k="origin"]'); }); await sleep(3500); await snap('4_choix'); log('héros caché', await hero());
  await page.evaluate(() => document.getElementById('begin').click()); const T = []; let k = 0;
  for (let i = 0; i < 60; i++) { await sleep(1500); const p = await hero(); T.push([p.x, p.y]); if (p.y < 0.98 && k === 0) { k = 1; await snap('5_entree'); } else if (p.y < 0.72 && k === 1) { k = 2; await snap('6_entree'); } if (!(await run(page, '!!app.entry'))) break; } log('arrivé', await run(page, '(() => { const o = s.playerIdx * 64; return { case: [s.dv.getInt16(o + 4, true), s.dv.getInt16(o + 6, true)], voulu: [s.start.x, s.start.y], combat: !!s.combat }; })()'));
  if (await page.evaluate(() => !!window.__trace)) log('trace', await page.evaluate(() => window.__trace.slice(-6)));
  log('trajet à l\'écran (x, y ; y 1 = bas)', T.filter((v, i) => i % 3 === 0 || i === T.length - 1)); await sleep(5000); await snap('7_arrive');
  if (argv.includes('--resume')) {
    if (opt('--eval')) log('eval', await run(page, opt('--eval')));
    const q = await run(page, '({ m: s.minute, seq: s.saveSeq })'); await page.evaluate(() => window.dispatchEvent(new Event('pagehide'))); // la page tourne ici au ralenti : on attend que la partie soit écrite avant de recharger
    const kept = () => page.evaluate(() => import('./src/save.js').then((m) => m.loadLocalTlv()).then((x) => (x ? x.saveSeq : 0))); let kq = 0; for (let i = 0; i < 40 && (kq = await kept()) <= (q.seq | 0); i++) await sleep(1000); log('partie gardée', { avant: q.seq | 0, apres: kq });
    await page.reload(); await ready(); await page.touchscreen.tap(w / 2, h * 0.6); for (let i = 0; i < 40 && !(await page.evaluate(() => !!document.getElementById('rest'))); i++) { await sleep(6000); if (i % 3 === 2) log('attente', await page.evaluate(() => ({ titre: !!document.getElementById('welcome'), neuve: !!document.getElementById('begin'), charge: (document.querySelector('.ld') || {}).textContent, etat: (document.getElementById('boot') || {}).textContent, enCours: window.__app && window.__app.running, img: window.__app && window.__app.frames }))); }
    await page.waitForFunction(() => !document.getElementById('wake') && !document.getElementById('welcome'), null, { timeout: 120000 }).catch(() => {}); await sleep(9000); await snap('8_reprise');
    log('dormeur à l\'écran', { heros: await hero(), cam: await run(page, '(() => { const c = ctx.cam; return { zoom: [+c.zoomT.toFixed(2), +c.zoomV.toFixed(2)], pitch: [+c.pitchT.toFixed(2), +c.pitch.toFixed(2)], pan: [+c.panX.toFixed(1), +c.panZ.toFixed(1)], plan: !!c.cine, calme: +c.idle.toFixed(1) }; })()') });
    log('reprise', { avant: q, apres: await run(page, '({ m: s.minute, mode: app.creating, combat: !!s.combat, dormeurs: s.ext.map((e, i) => (i === s.playerIdx || (e && (e.follow || e.tamed)) ? i : -1)).filter((i) => i >= 0).map((i) => { const m = ctx.entityMeshes.get(s.dv.getUint32(i * 64, true)), u = m && m.userData; return u && [i === s.playerIdx ? "héros" : e(i), u.anim, u.nap || u.act, u.rig ? 1 : 0]; function e(i) { return s.ext[i].name || (u.beast ? "bête" : i); } }) })') });
    await page.evaluate(() => document.getElementById('rest-set').click()); await sleep(2500); await snap('9_reglages'); await page.evaluate(() => document.querySelector('.win-close').click()); await sleep(1500);
    await page.evaluate(() => document.getElementById('rest-go').click()); await sleep(1200); await snap('10_reveil'); await sleep(9000); await snap('11_debout');
    log('repris', await run(page, '({ m: s.minute, grace: s.graceT - s.tick, creating: app.creating, combat: !!s.combat, anim: ctx.entityMeshes.get(s.playerIdx + 1).userData.anim })'));
  }
} catch (e) { process.exitCode = 1; log('✗', String(e).slice(0, 400)); await snap('x_panne').catch(() => {}); } finally { if (g.errors.length) console.log('erreurs de la page :\n  ' + g.errors.slice(0, 6).join('\n  ')); await g.close(); }
process.exit(g.errors.length ? 2 : process.exitCode || 0);
