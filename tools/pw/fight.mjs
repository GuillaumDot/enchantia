#!/usr/bin/env node
// tools/pw/fight.mjs — Combats joués dans la vraie partie (Chromium) pour attraper les erreurs du rendu : bête au contact, deux
// compagnons recrues, tours du héros joués au hasard (frapper, coup de pied, s'éloigner pour provoquer une attaque d'opportunité,
// finir le tour). Sous Node la simulation seule passe ; une erreur levée par les effets (fx_router, hit_mark, gestes, caméra) ne se
// voit qu'ici. Même scénario dans WebKit (moteur de Safari) : tools/wk/fight.py. Scénario commun : tools/lib/fight_page.js.
//   node tools/pw/fight.mjs                         ours, 240 s de partie, pré près de Brumeval (graine 7)
//   node tools/pw/fight.mjs --beast 0 --secs 120    loup (beastVar 0-4 : loup, sanglier, ours, …) ; --at x,y ; --allies 2 ; --seed N
//   node tools/pw/fight.mjs --crit                  dés pipés vers le bas : coups portés et critiques bien plus fréquents
//   node tools/pw/fight.mjs --known                 le héros sait le nom de ses compagnons (recrutés en parlant : ext.kw, kin_know.js)
//   node tools/pw/fight.mjs --shot out.png          capture à la fin (avec --dpr 2 pour l'user)
//   node tools/pw/fight.mjs --ui                    tours joués au doigt comme sur le téléphone : toucher la bête deux fois (viser
//                                                   puis frapper), appui long (silhouette) puis une zone, une case, un bouton du combat
//                                                   au hasard (gestes, Plus, Ordres, Annuler, Fin tour), dégainer entre deux combats
//   node tools/pw/fight.mjs --ui --iphone           de plus : pas de navigator.vibrate et agent iPhone (vibreur d'iOS : native_bridge.tick)
// Sortie : compteurs (combats, coups, critiques, attaques d'opportunité) et chaque erreur de la page avec sa pile complète.
// Code de sortie 2 s'il y a eu une erreur.
import fs from 'fs';
import { openGame, run, shot, sleep } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const o = { at: opt('--at', '32,56').split(',').map(Number), beast: +opt('--beast', 2), allies: +opt('--allies', 2), crit: argv.includes('--crit'), known: argv.includes('--known') }, secs = +opt('--secs', 240);
const g = await openGame({ dpr: +opt('--dpr', 1), seed: +opt('--seed', 7) }), { page } = g, stacks = new Map(), ui = argv.includes('--ui'), did = {};
if (argv.includes('--iphone')) await page.evaluate(() => { delete Navigator.prototype.vibrate; Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1' }); });
let rs = 99991; const rnd = () => (rs = (Math.imul(rs, 1103515245) + 12345) >>> 0) / 4294967296, pick = (a) => a[(rnd() * a.length) | 0];
const cdp = ui ? await page.context().newCDPSession(page) : null, tap = (q) => page.touchscreen.tap(q[0], q[1]);
const hold = async (q, ms) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: q[0], y: q[1] }] }); await sleep(ms); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
const pts = async () => JSON.parse(await run(page, 'window.__fightKit.pts()'));
async function finger() { // un geste au doigt quand c'est au héros de jouer
  const P = await pts(); if (!P.turn) return; const r = rnd(), k = (x) => { did[x] = (did[x] || 0) + 1; };
  if (r < 0.3 && P.foe) { await tap(P.foe); await sleep(500); await tap(P.foe); k('viser puis frapper'); return; }
  if (r < 0.45 && P.foe) { await hold(P.foe, 800); await sleep(800); const Q = await pts(), z = Q.btns.filter((b) => /%|PA|contact/.test(b[0]) || /anat/.test(b[0])); if (z.length) { const b = pick(z); await tap([b[1], b[2]]); k('appui long : ' + b[0].slice(0, 10)); } else k('appui long sans silhouette'); return; }
  if (r < 0.6 && P.cells.length) { const q = pick(P.cells); await tap(q); await sleep(500); await tap(q); k('case'); return; }
  if (P.btns.length) { const b = r < 0.68 ? P.btns.find((x) => /Fin tour|Finir/.test(x[0])) || pick(P.btns) : pick(P.btns); await tap([b[1], b[2]]); k('bouton ' + b[0].slice(0, 16)); }
}
page.on('pageerror', (e) => { const k = String(e && e.message); if (!stacks.has(k)) stacks.set(k, String(e && e.stack || e)); });
const t0 = Date.now();
try {
  await page.evaluate(fs.readFileSync(new URL('../lib/fight_page.js', import.meta.url), 'utf8'));
  await run(page, `window.__fightKit.setup(${JSON.stringify(o)})`); await sleep(15000);
  if (ui) { await page.touchscreen.tap(20, 200); console.log('son :', await page.evaluate(() => import('./src/native_bridge.js').then((m) => m.unlockAudio()).then((c) => (c ? c.state : 'aucun')))); } // vrai toucher : le son part, comme sur le téléphone (voix, musique de combat)
  while (Date.now() - t0 < secs * 1000) {
    if (!(await run(page, 's.combat ? 1 : 0'))) {
      if (ui) { const w = (await pts()).btns.find((b) => /^wield/.test(b[0])); if (w) { await tap([w[1], w[2]]); did.dégainer = (did.dégainer || 0) + 1; await sleep(4000); } }
      await run(page, 'window.__fightKit.spawn()'); await sleep(1500);
    }
    if (ui) { await finger(); await sleep(400); } else { await run(page, 'window.__fightKit.play()'); await sleep(700); }
  }
  if (opt('--shot')) console.log('capture : ' + await shot(page, opt('--shot')));
  console.log('bilan :', await run(page, 'window.__fightKit.sum()')); if (ui) console.log('au doigt :', JSON.stringify(did));
} finally {
  for (const [k, v] of stacks) console.log('--- erreur : ' + k + '\n' + v);
  if (g.errors.length) console.log('erreurs de la page (console) :\n  ' + [...new Set(g.errors)].join('\n  '));
  await g.close();
}
console.log(`fait en ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(stacks.size ? 2 : 0);
