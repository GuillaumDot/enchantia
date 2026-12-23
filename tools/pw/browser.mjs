#!/usr/bin/env node
// tools/pw/browser.mjs — Ce que Node ne voit pas : chaque module importé pour de vrai dans Chromium (import nommé qui n'existe plus,
// cycle d'imports en TDZ, chaîne de shader cassée par un commentaire), la suite test.html dans la page (contexte neuf, jamais après
// index.html : la sauvegarde de pagehide fausse le test Dual-Slot), puis une partie lancée avec ses 4 fenêtres. Code 1 au moindre défaut.
//   node tools/pw/browser.mjs [--root <arbre>] [--no-game]
//   node tools/pw/browser.mjs --only 'Dialogue|Patience'   seulement ces tests de test.html dans la page (les parties DOM), sans imports ni partie
import fs from 'fs';
import path from 'path';
import { ROOT, testLists } from '../lib/repo.mjs';
import { launch, serve, openGame, sleep, tp, hour } from './lib.mjs';

const argv = process.argv.slice(2), root = argv.includes('--root') ? argv[argv.indexOf('--root') + 1] : ROOT, only = argv.includes('--only') ? argv[argv.indexOf('--only') + 1] : null;
const HEAD = 'async function test(name, fn) {', filtered = () => ({ body: fs.readFileSync(path.join(root, 'www', 'test.html'), 'utf8').replace(HEAD, `${HEAD} if (!new RegExp(${JSON.stringify(only)}, 'i').test(name)) return;`) });
let bad = 0;
const say = (okk, m) => { console.log((okk ? '✓ ' : '✗ ') + m); if (!okk) bad++; };

// 1. Import réel de chaque module (main.js et boot.js exclus : ils lancent le jeu ; ils sont couverts par la partie plus bas).
if (!only) {
  const mods = testLists(root).ALL.filter((m) => m !== 'main' && m !== 'boot');
  const page = `<!DOCTYPE html><script type="importmap">{ "imports": { "three": "./vendor/three.module.min.js" } }</script><script type="module">
  window.__IMP = []; for (const m of ${JSON.stringify(mods)}) { try { await import('./src/' + m + '.js'); } catch (e) { window.__IMP.push(m + ' : ' + (e && e.message)); } } window.__DONE = 1;</script>`;
  const g = await launch({ w: 400, h: 300 }); await serve(g.page, root, (p) => (p === '/__imports.html' ? { body: page } : null));
  await g.page.goto('http://g/__imports.html'); await g.page.waitForFunction(() => window.__DONE, null, { timeout: 180000 });
  const errs = await g.page.evaluate(() => window.__IMP); await g.close();
  say(!errs.length, errs.length ? 'imports en échec :\n   ' + errs.join('\n   ') : `${mods.length} modules importés dans Chromium`);
}
// 2. test.html dans la page.
{
  const g = await launch({ w: 400, h: 300 }); await serve(g.page, root, (p) => (only && p === '/test.html' ? filtered() : null));
  await g.page.goto('http://g/test.html'); await g.page.waitForFunction(() => window.__RESULTS__, null, { timeout: 600000 });
  const r = await g.page.evaluate(() => window.__RESULTS__); await g.close();
  say(r.ok === r.total, `test.html dans Chromium : ${r.ok}/${r.total}` + (r.ok === r.total ? '' : '\n   ' + r.lines.filter((l) => l.startsWith('❌')).join('\n   ')));
}
// 3. Une partie : lancement, 10 s de jeu, les 4 fenêtres, un bourg en plein jour ; aucune erreur de page, aucun os de coordonnée invalide
// (un NaN dans la marche ne lève rien : le corps perd ses jambes ; seule la foule d'un bourg le montre).
if (!argv.includes('--no-game') && !only) {
  const g = await openGame({ root, w: 844, h: 390 });
  await sleep(10000);
  for (const k of ['character', 'map', 'kin', 'sys']) { await g.page.evaluate((k) => import('./src/ui_menus.js').then((m) => m.openWindow(window.__app, k)), k); await sleep(1200); await g.page.keyboard.press('Escape'); }
  await tp(g.page, 40, 52); await hour(g.page, 10, 60); await sleep(12000);
  const L = await g.page.evaluate(async () => { const bad = {}; let n = 0; for (let k = 0; k < 12; k++) { n = 0; for (const [id, m] of window.__app.ctx.entityMeshes) m.traverse((o) => { if (!o.isBone) return; n++; if (!Number.isFinite(o.quaternion.x + o.position.x + o.position.y + o.position.z)) bad[id] = o.name; }); await new Promise((r) => setTimeout(r, 400)); } return { n, bad: Object.entries(bad) }; });
  say(L.n > 100 && !L.bad.length, L.bad.length ? `os invalides (NaN) chez ${L.bad.length} êtres : ${L.bad.slice(0, 5).map((q) => q.join(' ')).join(', ')}` : `bourg en plein jour : ${L.n} os affichés, tous valides`);
  await sleep(500); await g.close();
  say(!g.errors.length, g.errors.length ? 'erreurs en jeu :\n   ' + g.errors.join('\n   ') : 'partie lancée, 4 fenêtres ouvertes, aucune erreur');
}
process.exit(bad ? 1 : 0);
