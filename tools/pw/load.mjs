#!/usr/bin/env node
// tools/pw/load.mjs — Temps de chargement (Chromium) : de la page vide au titre, du titre au volet de création, de « Commencer » à la partie
// qui tourne, puis les premières secondes de jeu. Pour chaque étape : durée, travail du processeur (profil par fonction), fichiers demandés,
// plus longue tâche d'un trait (écran figé). Dessins WebGL comptés mais pas exécutés (comme fluid.mjs) : sous swiftshader ils cacheraient tout.
// Les fichiers passent par page.route : la part « réseau » n'est pas celle d'un iPhone, le travail du processeur si (à un facteur près).
//   node tools/pw/load.mjs [--root /tmp/base] [--top 12] [--after 8 (secondes de jeu observées)] [--seed 7] [--prof f.cpuprofile]
import fs from 'fs';
import { launch, serve, sleep } from './lib.mjs';
import { readProfile, tally } from '../lib/cpuprof.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const top = +opt('--top', 12), after = +opt('--after', 8), seed = +opt('--seed', 7), f1 = (v) => v.toFixed(1);
const g = await launch({ w: 844, h: 390, dpr: 1 }), { page } = g;
await page.addInitScript((seed) => {
  globalThis.ENCHANTIA_SEED = seed; const P = WebGL2RenderingContext.prototype, L = window.__ld = { links: 0, draws: 0, long: [] };
  for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) P[k] = function () { L.draws++; };
  const o = P.linkProgram; P.linkProgram = function (p) { L.links++; return o.call(this, p); };
  new PerformanceObserver((l) => { for (const e of l.getEntries()) L.long.push([e.startTime, e.duration]); }).observe({ entryTypes: ['longtask'] });
  window.__mark = function __mark() { const t = performance.now(); while (performance.now() - t < 3); return t; };
}, seed);
let files = 0, bytes = 0; page.on('response', (r) => { files++; bytes += +(r.headers()['content-length'] || 0); });
await serve(page, opt('--root') || undefined);
const cdp = await g.context.newCDPSession(page); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
const steps = [], t0 = Date.now(); let last = t0;
await page.goto('about:blank'); await cdp.send('Profiler.start');
const step = async (name) => { const now = Date.now(), s = await page.evaluate(() => [performance.now(), window.__ld.links, window.__ld.draws]); steps.push({ name, ms: now - last, page: s[0], links: s[1], draws: s[2], files }); last = now; };
try {
  last = Date.now(); await page.goto('http://g/index.html');
  await page.waitForFunction(() => { const w = document.getElementById('welcome'); return w && !w.classList.contains('loading'); }, null, { timeout: 90000, polling: 30 }); await step('page vide → titre prêt');
  await page.evaluate(() => { document.getElementById('create').click(); }); await page.waitForFunction(() => document.getElementById('begin'), null, { timeout: 60000, polling: 30 }); await step('titre → création');
  await page.evaluate(() => { document.getElementById('begin').click(); });
  await page.evaluate(() => import('./src/main.js').then((m) => { window.__app = m.appState; }));
  await page.waitForFunction(() => window.__app.running && !window.__app.creating && window.__app.ctx && window.__app.ctx.frame > 3, null, { timeout: 90000, polling: 30 }); await step('Commencer → partie qui tourne');
  await sleep(after * 1000); await step(`${after} premières secondes de jeu`);
  const mk = await page.evaluate(() => window.__mark()), long = await page.evaluate(() => window.__ld.long), { profile } = await cdp.send('Profiler.stop'), P = readProfile(profile);
  const SK = /^\((root|idle|program)\)|^\(anonyme\)$|^window\./, zero = P.first('__mark') - mk * 1000; // horloge de la page dans celle du profil
  let a = 0; for (const s of steps) {
    const T = tally(); P.sum(zero + a * 1000, zero + s.page * 1000, T); const L = long.filter((x) => x[0] >= a - 50 && x[0] < s.page).map((x) => x[1]).sort((x, y) => y - x);
    console.log(`\n■ ${s.name} : ${s.ms} ms · processeur ${f1(T.tot / 1000)} ms · ${s.files} fichiers en tout · ${s.links} programmes · tâches d'un trait > 50 ms : ${L.length} (pire ${f1(L[0] || 0)}, somme ${f1(L.reduce((p, v) => p + v, 0))})`);
    for (const k of ['cum', 'self']) { console.log(k === 'cum' ? '  cumulé' : '  propre'); for (const [nm, v] of T.top(k, top, SK)) console.log(f1(v / 1000).padStart(9) + ' ms  ' + nm); }
    a = s.page;
  }
  if (opt('--prof')) fs.writeFileSync(opt('--prof'), JSON.stringify(profile));
  if (g.errors.length) console.log('erreurs :', g.errors.slice(0, 3));
} finally { await g.close(); }
