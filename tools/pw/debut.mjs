#!/usr/bin/env node
// tools/pw/debut.mjs — Le début de partie, geste par geste, dans la vraie page (Chromium) : titre, premier toucher, rêve (façonner, visions,
// chute), réveil couché dans la scène, puis fermeture et reprise (dormeurs, Reprendre). Une capture par étape, et des mesures : d'où vient
// le monde (Worker ou fil principal, ms), heure, saison et temps du réveil, ce que porte le héros, heure retenue pendant la reprise.
//   node tools/pw/debut.mjs /tmp/debut [--seed 7] [--dpr 1] [--size 844x390] [--way drift|mix|all] [--kind slum|wolf|… (lieu choisi, --way all)]
//        [--when hiver,nuit (saison, heure choisies)] [--stop reve (s'arrêter avant la chute)] [--resume (jusqu'à la reprise)] [--save (attendre l'écriture)]
//        [--wake (rien n'est dessiné avant le réveil, tout ensuite : pour regarder un réveil en une minute ou deux)]
//        [--nodraw (dessins comptés mais pas faits : dix fois plus vite, pour les mesures seules)] [--init "js" (posé avant le jeu)]
//        [--eval "js" (app, s, ctx) joué juste avant de quitter]
import fs from 'fs';
import path from 'path';
import { launch, serve, shot, sleep, run } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, out = argv[0] && !argv[0].startsWith('--') ? argv[0] : '/tmp/debut';
const [w, h] = opt('--size', '844x390').split('x').map(Number), seed = +opt('--seed', 7), kind = opt('--kind', ''), when = opt('--when', '').split(',').filter(Boolean), way = opt('--way', kind || when.length ? 'all' : 'drift'); fs.mkdirSync(out, { recursive: true });
const g = await launch({ w, h, dpr: +opt('--dpr', 1) }), { page } = g, t0 = Date.now(), log = (k, v) => console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(6)} s  ${k}${v === undefined ? '' : ' : ' + (typeof v === 'string' ? v : JSON.stringify(v))}`);
const snap = async (k) => log('capture', await shot(page, path.join(out, k + '.png')));
const ready = async () => { await page.waitForFunction(() => { const t = document.getElementById('touch'); return t && !t.hidden; }, null, { timeout: 90000, polling: 50 }); await page.evaluate(() => import('./src/main.js').then((m) => { window.__app = m.appState; })); };
const hero = () => run(page, '(() => { const m = ctx.entityMeshes.get(s.playerIdx + 1); if (!m) return null; const v = m.position.clone(); v.y += 1; v.project(ctx.camera); return { x: +((v.x + 1) / 2).toFixed(2), y: +((1 - v.y) / 2).toFixed(2), pas: s.tick }; })()');
try {
  await page.addInitScript(({ seed }) => { if (!sessionStorage.getItem('enchantia.newworld')) globalThis.ENCHANTIA_SEED = seed >>> 0; }, { seed });
  if (argv.includes('--nodraw') || argv.includes('--wake')) await page.addInitScript(() => { for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const f = WebGL2RenderingContext.prototype[k]; WebGL2RenderingContext.prototype[k] = function (...a) { if (window.__draw) f.apply(this, a); }; } });
  if (opt('--init')) await page.addInitScript(opt('--init'));
  await serve(page, opt('--root') || undefined);
  await page.goto('http://g/index.html'); await ready(); await snap('1_titre'); log('titre', await page.evaluate(() => document.getElementById('welcome').innerText.replace(/\s+/g, ' ').trim()));
  await page.touchscreen.tap(w / 2, h * 0.7); await page.waitForFunction(() => document.querySelector('.dr-way'), null, { timeout: 120000 }); const tap = (q) => page.evaluate((q) => { const b = [...document.querySelectorAll(q)].find((x) => !x.disabled && !x.hidden); if (!b) throw new Error('bouton introuvable : ' + q); b.click(); }, q);
  await sleep(9000); await snap('2_brume'); await tap(`.dr-way[data-way="${way}"]`);
  if (way !== 'drift') {
    await sleep(4000); await snap('3_facon'); for (const q of ['.dr-sw[data-k="hairCol"][data-v="5"]', '.dr-a[data-k="hair"][data-v="long"]', '.dr-s[data-s="skin"]', '.dr-sw[data-k="skin"][data-v="3"]', '.dr-dice']) await tap(q); await sleep(5000); await snap('4_visage');
    const say = async (k, re) => { await tap(`.dr-w[data-w="${k}"]`); await page.evaluate(([k, re]) => { const b = [...document.querySelectorAll(`.dr-strip [data-k="${k}"]`)].find((x) => x.dataset.v === re || new RegExp(re, 'i').test(x.textContent)); if (!b) throw new Error('réponse introuvable : ' + re); b.click(); }, [k, re]); };
    if (kind) await say('life', kind); if (when[0]) await say('season', when[0]); if (when[1]) await say('hour', when[1]); await sleep(1500); await snap('5_passe'); if (way === 'mix' || opt('--stop') !== 'reve') await tap('.dr-go');
  }
  if (way !== 'all') for (let i = 0; i < 3; i++) { await page.waitForFunction(() => document.querySelector('.dr-omen'), null, { timeout: 120000 }); await sleep(3500); await snap('6_vision' + (i + 1)); log('vision (images dessinées : ' + (await run(page, 'ctx.dream.n')) + ')', await page.evaluate(() => [...document.querySelectorAll('.dr-omen')].map((b) => b.textContent))); if (i === 2 && opt('--stop') === 'reve') break; await tap(`.dr-omen[data-o="${(seed >> i) & 1}"]`); await page.waitForFunction(() => !document.querySelector('.dr-omen'), null, { timeout: 60000 }).catch(() => {}); }
  if (opt('--stop') === 'reve') throw 0;
  await page.waitForFunction(() => document.querySelector('.dr.dark'), null, { timeout: 60000 }); await sleep(700); await snap('7_chute'); log('dans le noir', await page.evaluate(() => (document.querySelector('.dr-line') || {}).textContent));
  await page.waitForFunction(() => window.__app.running && document.getElementById('wake') && !document.getElementById('welcome'), null, { timeout: 240000 }); if (argv.includes('--wake')) await page.evaluate(() => { window.__draw = 1; }); log('monde', await page.evaluate(() => import('./src/world_gen.js').then((m) => m.makeWorld.last)));
  log('réveil', await run(page, '({ kind: s.start.kind, fate: s.start.fate, mark: s.start.mark, at: [s.start.x, s.start.y], h: Math.floor(s.minute / 60) + "h" + s.minute % 60, jour: s.day, saison: s.season, temps: s.weather, pnj: s.npcCount })'));
  for (let i = 0, k = 0; i < 60 && (await page.evaluate(() => !!document.getElementById('wake'))); i++) { await sleep(1500); if (k < 2 && (await page.evaluate(() => { const e = document.getElementById('wake'); return !!e && /-?[1-9]\d/.test(e.children[1].style.transform); }))) await snap('8_yeux' + ++k); }
  await sleep(5000); await snap('9_debout'); log('héros', await run(page, '(() => { const o = s.playerIdx * 64, e = s.ext[s.playerIdx], u = ctx.entityMeshes.get(s.playerIdx + 1).userData; return { case: [s.dv.getInt16(o + 4, true), s.dv.getInt16(o + 6, true)], creating: !!app.creating, combat: !!s.combat, sac: e.inv, ceinture: e.belt, arme: e.gear && e.gear.weapon, nap: u.nap || null, anim: u.anim, dit: document.getElementById("hud").innerText.replace(/\\s+/g, " ").slice(0, 160) }; })()'));
  if (opt('--eval')) { log('eval', await run(page, opt('--eval'))); await snap('9_eval'); }
  if (argv.includes('--resume')) {
    const q = await run(page, '({ m: s.minute, seq: s.saveSeq })'); await page.evaluate(() => window.dispatchEvent(new Event('pagehide'))); // la page tourne ici au ralenti : on attend que la partie soit écrite avant de recharger
    const kept = () => page.evaluate(() => import('./src/save.js').then((m) => m.loadLocalTlv()).then((x) => (x ? x.saveSeq : 0))); let kq = 0; for (let i = 0; i < 40 && (kq = await kept()) <= (q.seq | 0); i++) await sleep(1000); log('partie gardée', { avant: q.seq | 0, apres: kq });
    await page.reload(); await ready(); await page.touchscreen.tap(w / 2, h * 0.6); for (let i = 0; i < 40 && !(await page.evaluate(() => !!document.getElementById('rest'))); i++) { await sleep(6000); if (i % 3 === 2) log('attente', await page.evaluate(() => ({ titre: !!document.getElementById('welcome'), charge: (document.querySelector('.ld') || {}).textContent, etat: (document.getElementById('boot') || {}).textContent, enCours: window.__app && window.__app.running, img: window.__app && window.__app.frames }))); }
    await page.waitForFunction(() => !document.getElementById('wake') && !document.getElementById('welcome'), null, { timeout: 120000 }).catch(() => {}); await sleep(9000); await snap('r1_reprise');
    log('dormeur à l\'écran', { heros: await hero(), cam: await run(page, '(() => { const c = ctx.cam; return { zoom: [+c.zoomT.toFixed(2), +c.zoomV.toFixed(2)], pitch: [+c.pitchT.toFixed(2), +c.pitch.toFixed(2)], pan: [+c.panX.toFixed(1), +c.panZ.toFixed(1)], plan: !!c.cine, calme: +c.idle.toFixed(1) }; })()') });
    log('reprise', { avant: q, apres: await run(page, '({ m: s.minute, mode: app.creating, combat: !!s.combat, dormeurs: s.ext.map((e, i) => (i === s.playerIdx || (e && (e.follow || e.tamed)) ? i : -1)).filter((i) => i >= 0).map((i) => { const m = ctx.entityMeshes.get(s.dv.getUint32(i * 64, true)), u = m && m.userData; return u && [i === s.playerIdx ? "héros" : e(i), u.anim, u.nap || u.act, u.rig ? 1 : 0]; function e(i) { return s.ext[i].name || (u.beast ? "bête" : i); } }) })') });
    await page.evaluate(() => document.getElementById('rest-set').click()); await sleep(2500); await snap('r2_reglages'); await page.evaluate(() => document.querySelector('.win-close').click()); await sleep(1500);
    await page.evaluate(() => document.getElementById('rest-go').click()); await sleep(1200); await snap('r3_reveil'); await sleep(9000); await snap('r4_debout');
    log('repris', await run(page, '({ m: s.minute, grace: s.graceT - s.tick, creating: app.creating, combat: !!s.combat, anim: ctx.entityMeshes.get(s.playerIdx + 1).userData.anim })'));
  }
} catch (e) { if (e !== 0) process.exitCode = 1; if (e !== 0) log('✗', String(e).slice(0, 400)); if (e !== 0) await snap('x_panne').catch(() => {}); } finally { if (g.errors.length) console.log('erreurs de la page :\n  ' + g.errors.slice(0, 6).join('\n  ')); await g.close(); }
process.exit(g.errors.length ? 2 : process.exitCode || 0);
