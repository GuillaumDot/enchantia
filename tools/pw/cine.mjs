#!/usr/bin/env node
// tools/pw/cine.mjs — Captures du cinéma du combat dans une vraie partie (Chromium), boutons pressés au vrai toucher :
//   ouverture : entrée en combat, zoom sur l'adversaire      dezoom : la grue recule sur toute la mêlée
//   parole    : le héros intimide (gros plan, sa réplique)    riposte : par-dessus son épaule, la cible répond (tour raté exprès)
//   node tools/pw/cine.mjs /tmp/cine            écrit /tmp/cine_ouverture.png, _dezoom.png, _parole.png, _riposte.png
// Options : --dpr 2 (pour l'user), --size 844x390, --seed 7, --trace (état du réalisateur après l'ouverture), --at x,y (défaut -52,14 : la colline, loin du guet qui finirait le combat), --root <arbre>, --only 'parole'.
// Sous swiftshader un plan dure 10-20 s réelles : on attend l'état du réalisateur (ctx.cine.beat), pas une durée.
import fs from 'fs';
import { openGame, tp, hour, run, shot, sleep, openEyes } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const out = argv.find((a, i) => !a.startsWith('--') && (i === 0 || !argv[i - 1].startsWith('--')));
if (!out) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 8).join('\n')); process.exit(1); }
const [w, h] = opt('--size', '844x390').split('x').map(Number), at = opt('--at', '-52,14').split(',').map(Number), only = new RegExp(opt('--only', '.'));
const g = await openGame({ w, h, dpr: +opt('--dpr', 1), root: opt('--root') || undefined, seed: +opt('--seed', 7) }), { page } = g, t0 = Date.now();
const snap = async (k) => { if (only.test(k)) console.log('capture : ' + await shot(page, `${out}_${k}.png`)); };
const until = async (js, sec = 60) => { for (let k = 0; k < sec * 4; k++) { if (await run(page, js)) return true; await sleep(250); } console.log('pas atteint : ' + js); return false; };
const beat = (k, t = 0.4) => until(`!!(app.ctx.cine && app.ctx.cine.on && app.ctx.cine.beat === '${k}' && app.ctx.cine.t > ${t})`);
const btn = (re) => page.evaluate((src) => { const r = new RegExp(src); for (const b of document.querySelectorAll('#hud button')) { const q = b.getBoundingClientRect(); if (q.width && r.test((b.textContent || '') + ' ' + (b.getAttribute('aria-label') || ''))) return [q.left + q.width / 2, q.top + q.height / 2]; } return null; }, re.source);
const myTurn = () => run(page, "import('./src/combat_flow.js').then((F) => !!(s.combat && F.myTurn(app) && app.cflow && app.cflow.phase === 'play' && !app.cflow.queue && !app.cflow.todo))");
try {
  await tp(page, at[0], at[1]); await hour(page, 11, 80); await sleep(18000); await openEyes(page);
  await page.evaluate(fs.readFileSync(new URL('../lib/fight_page.js', import.meta.url), 'utf8'));
  await run(page, 'window.__fightKit.setup({ pace: 0.3 })');
  await run(page, `Promise.all(['state', 'combat', 'data_world'].map((m) => import('./src/' + m + '.js'))).then(([S, C, D]) => { const FL = D.MATH_CAPS.FLAGS, p = S.getNpc(s, s.playerIdx, {});
    const f = S.dispatchIntent(s, { type: 'spawn', npc: { gridX: p.gridX + 4, gridY: p.gridY + 2, faction: 3, bitFlags: FL.HOSTILE, hp: 60, maxHp: 60, level: 3, ageLife: 3 } });
    const e = s.ext[f] || (s.ext[f] = { perks: [], traits: [], inv: {}, gear: {}, spells: {}, points: 0 }); e.gear = Object.assign(e.gear || {}, { weapon: 'dagger_iron' }); e.role = 'bandit';
    window.__fight.foe = f; app.ctx.needsResync = true; setTimeout(() => C.enterCombat(s, s.playerIdx), 1500); return f; })`);
  if (await beat('champ', 0.9)) await snap('ouverture');
  if (argv.includes('--trace')) for (let k = 0; k < 40; k++) { console.log(await run(page, "JSON.stringify((({ on, beat, kind, mode, t, life, a, b, hold }) => ({ on, beat, kind, mode, t: +t.toFixed(2), life: +(+life).toFixed(2), a, b, hold, q: app.ctx.cine.q.length, cb: !!s.combat }))(app.ctx.cine))")); await sleep(500); } // --trace : l'état du réalisateur, deux fois par seconde
  if (await beat('large', 1.4)) await snap('dezoom');
  for (let k = 0; k < 240 && !(await myTurn()); k++) { if (!(await run(page, '!!s.combat'))) { console.log('combat fini avant le tour du héros'); break; } await sleep(500); }
  await until('!(app.ctx.cine && app.ctx.cine.on)', 40); await sleep(800);
  await run(page, '(s._rng0 = s.rng, s.rng = () => 0.995, 1)'); // le mot ne porte pas : la cible riposte
  const v = await btn(/Intimider|Narguer|Raisonner/); if (v) await page.touchscreen.tap(v[0], v[1]); else console.log('pas de bouton de la voix');
  if (await beat('proche', 0.9)) await snap('parole');
  await run(page, '(s.rng = s._rng0, 1)');
  if (await beat('epaule', 0.9)) await snap('riposte');
  console.log('boutons pendant le plan :', await run(page, "[...document.querySelectorAll('#hud .th-b:not(.th-out)')].filter((b) => b.offsetParent).map((b) => b.getAttribute('aria-label') || b.textContent).join(' | ')"));
} finally {
  if (g.errors.length) console.log('erreurs de la page :\n  ' + [...new Set(g.errors)].join('\n  '));
  await g.close();
}
console.log(`fait en ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(g.errors.length ? 2 : 0);
