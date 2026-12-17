#!/usr/bin/env node
// tools/pw/hud.mjs — Captures de l'interface en jeu, dans une seule partie (Chromium), pour juger l'épure avant/après :
//   explore  : héros au calme dans un bourg (HUD d'exploration, bouton du contexte)
//   combat   : tour du héros face à un brigand au contact (arc des gestes)
//   voix     : le bouton de la voix pressé (intimider, raisonner, narguer, céder)
//   viser    : appui long sur le brigand (silhouette des zones du corps)
//   plus     : le volet de tous les gestes, s'il existe
//   node tools/pw/hud.mjs /tmp/apres                 écrit /tmp/apres_explore.png, _combat.png, …
//   node tools/pw/hud.mjs /tmp/avant --root /tmp/base   même chose sur un autre arbre (git worktree add /tmp/base origin/main)
// Options : --dpr 2 (pour l'user), --size 844x390 (iPhone en paysage), --seed 7, --at x,y (case du combat, défaut 36,55 à Brumeval),
// --only 'combat|voix' (étapes gardées). Les boutons sont pressés au vrai toucher (page.touchscreen), comme sur le téléphone.
import fs from 'fs';
import { openGame, tp, hour, run, shot, sleep, openEyes } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const out = argv.find((a, i) => !a.startsWith('--') && (i === 0 || !argv[i - 1].startsWith('--')));
if (!out) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 12).join('\n')); process.exit(1); }
const [w, h] = opt('--size', '844x390').split('x').map(Number), at = opt('--at', '36,55').split(',').map(Number), only = new RegExp(opt('--only', '.'));
const g = await openGame({ w, h, dpr: +opt('--dpr', 1), root: opt('--root') || undefined, seed: +opt('--seed', 7) }), { page } = g, t0 = Date.now();
const snap = async (k) => { if (only.test(k)) console.log('capture : ' + await shot(page, `${out}_${k}.png`)); };
const btn = (re) => page.evaluate((src) => { const r = new RegExp(src); for (const b of document.querySelectorAll('#hud button, .anat button, .vx button')) { const q = b.getBoundingClientRect(); if (q.width && r.test((b.textContent || '') + ' ' + b.className + ' ' + (b.getAttribute('aria-label') || ''))) return [q.left + q.width / 2, q.top + q.height / 2]; } return null; }, re.source);
const tapBtn = async (re) => { const q = await btn(re); if (q) await page.touchscreen.tap(q[0], q[1]); return !!q; };
const myTurn = () => run(page, "import('./src/combat_flow.js').then((F) => !!(s.combat && F.myTurn(app) && app.cflow && app.cflow.phase === 'play' && !app.cflow.queue && !app.cflow.todo))");
try {
  await tp(page, at[0], at[1]); await hour(page, 11, 80); await sleep(18000); await openEyes(page);
  await snap('explore');
  await page.evaluate(fs.readFileSync(new URL('../lib/fight_page.js', import.meta.url), 'utf8'));
  await run(page, 'window.__fightKit.setup({ pace: 0.3 })');
  const foe = await run(page, `Promise.all(['state', 'combat', 'data_world'].map((m) => import('./src/' + m + '.js'))).then(([S, C, D]) => { const FL = D.MATH_CAPS.FLAGS, p = S.getNpc(s, s.playerIdx, {});
    const f = S.dispatchIntent(s, { type: 'spawn', npc: { gridX: p.gridX + 1, gridY: p.gridY, faction: 3, bitFlags: FL.HOSTILE, hp: 60, maxHp: 60, level: 3, ageLife: 3 } });
    const e = s.ext[f] || (s.ext[f] = { perks: [], traits: [], inv: {}, gear: {}, spells: {}, points: 0 }); e.gear = Object.assign(e.gear || {}, { weapon: 'dagger_iron' }); e.role = 'bandit';
    window.__fight.foe = f; C.enterCombat(s, s.playerIdx); app.ctx.needsResync = true; return f; })`);
  console.log('brigand :', foe);
  for (let k = 0; k < 120 && !(await myTurn()); k++) await sleep(500); // les autres jouent d'abord (rythme du combat)
  await sleep(2500); await snap('combat');
  if (await tapBtn(/Parler|Voix|Intimider|Raisonner|Narguer|Céder/)) { await sleep(600); if (!(await btn(/Narguer|Raisonner|Céder/))) { await tapBtn(/Parler|Voix|Intimider/); await sleep(600); } }
  await snap('voix');
  await page.touchscreen.tap(w * 0.45, h * 0.2); await sleep(500);
  const P = JSON.parse(await run(page, 'window.__fightKit.pts()'));
  if (P.foe) { const cdp = await page.context().newCDPSession(page); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: P.foe[0], y: P.foe[1] }] }); await sleep(800); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(800); }
  await snap('viser');
  await page.touchscreen.tap(8, h - 8); await sleep(400);
  if (await tapBtn(/Tous les gestes|Plus/)) { await sleep(700); await snap('plus'); }
} finally {
  if (g.errors.length) console.log('erreurs de la page :\n  ' + [...new Set(g.errors)].join('\n  '));
  await g.close();
}
console.log(`fait en ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(g.errors.length ? 2 : 0);
