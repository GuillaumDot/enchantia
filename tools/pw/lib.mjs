// tools/pw/lib.mjs — Le jeu dans Chromium sans serveur : chaque requête http://g/… est servie depuis www/ par page.route
// (un serveur http en arrière-plan est bloqué dans ces conteneurs). Utilisé par shot.mjs, perf.mjs, browser.mjs.
//   const { page, close } = await openGame({ root, w: 844, h: 390, dpr: 1, seed: 7 }); await tp(page, 40, 52); await shot(page, 'x.png');
// Pièges connus : cliquer par evaluate (el.click()) — elementHandle.click() dépasse le délai sous swiftshader ; waitForFunction avec
// une fonction async rend une promesse, donc « vrai » tout de suite : prédicats synchrones seulement ; pas de `//` dans le code passé
// à evaluate s'il est aplati sur une ligne ; ne pas lancer deux navigateurs à la fois (swiftshader prend tout le processeur).
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { ROOT } from '../lib/repo.mjs';

const MIME = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg', glb: 'model/gltf-binary', mp3: 'audio/mpeg', ogg: 'audio/ogg', svg: 'image/svg+xml', wasm: 'application/wasm' };

export async function playwright() {
  try { return (await import('playwright')).default || (await import('playwright')); } catch (e) { /* pas dans node_modules : chemins globaux */ }
  for (const d of [process.env.NODE_PATH, '/opt/node-tools/node_modules', '/usr/lib/node_modules', '/usr/local/lib/node_modules'].filter(Boolean).flatMap((x) => x.split(':'))) {
    try { return createRequire(path.join(d, 'x.js'))('playwright'); } catch (e) { /* suivant */ }
  }
  throw new Error('playwright introuvable (NODE_PATH ?)');
}

// Sert root/www sous http://g/ (et https://g/ : contexte sûr, pour AudioWorklet) ; extra(urlPath) peut rendre { body, type } pour une page
// fabriquée (ex. /__imports.html).
export async function serve(page, root = ROOT, extra = null) {
  const W = path.join(root, 'www');
  await page.route(/^https?:\/\/g\//, async (route) => {
    const u = new URL(route.request().url()), p = decodeURIComponent(u.pathname), x = extra && extra(p);
    if (x) return route.fulfill({ status: 200, contentType: x.type || 'text/html', body: x.body });
    const f = path.join(W, p.endsWith('/') ? p + 'index.html' : p);
    if (!f.startsWith(W) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: '' });
    route.fulfill({ status: 200, contentType: MIME[path.extname(f).slice(1)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
}

export async function launch({ w = 844, h = 390, dpr = 1, touch = true, secure = false } = {}) { // secure : service workers bloqués (openGame sert alors en https://g/)
  const pw = await playwright(), browser = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: touch, ...(secure ? { serviceWorkers: 'block' } : {}) });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')));
  page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  return { browser, context, page, errors, close: () => browser.close() };
}

// Ouvre le jeu et lance une partie : #create, attente du rêve (#begin, invisible), réveil tout de suite au départ de la graine. seed = graine du monde (bourgs,
// lieux et terrain : les mêmes que sous Node avec cette graine) ; elle fige aussi Date.now jusque-là
// (même monde pour deux versions comparées) ; perf : mesure du temps JS de chaque image (rAF) dès le chargement.
// gen : génération du terrain (land.js : 2 = parties neuves, par défaut ; 1 = parties d'avant), ou la variable d'environnement ENCHANTIA_GEN pour n'importe quel outil d'ici.
export async function openGame({ root = ROOT, seed = 7, gen = +process.env.ENCHANTIA_GEN || 2, wait = 60000, ...o } = {}) {
  const g = await launch(o), { page } = g;
  await page.addInitScript(({ seed, gen }) => {
    globalThis.ENCHANTIA_GEN = gen; if (seed != null) globalThis.ENCHANTIA_SEED = seed >>> 0; // graine du monde (boot.js la respecte) : mêmes bourgs que `node tools/map.mjs --seed`
    const now = Date.now.bind(Date); let frozen = seed != null; Date.now = () => (frozen ? 1.7e12 + seed * 86400000 : now()); window.__unfreeze = () => { frozen = false; };
    const raf = window.requestAnimationFrame.bind(window); window.__pf = []; window.__calls = [];
    window.requestAnimationFrame = (cb) => raf((t) => { const a = performance.now(); cb(t); window.__pf.push(performance.now() - a); const r = window.__app && window.__app.ctx && window.__app.ctx.renderer; if (r) window.__calls.push(r.info.render.calls); });
  }, { seed, gen });
  if (o.thin) { page.thin = [o.thin, o.dpr || 1]; await page.addInitScript((k) => { let v = k; Object.defineProperty(window, 'devicePixelRatio', { get: () => v, set: (x) => { v = x; }, configurable: true }); }, o.thin); } // thin : 0.4 : le jeu dessine en petit (lancement et images bien plus rapides), shot() repasse en net le temps de la capture
  if (o.init) await page.addInitScript(o.init); // sonde posée avant le jeu (fluid.mjs : appels WebGL comptés)
  await serve(page, root);
  await page.goto(`${o.secure ? 'https' : 'http'}://g/index.html`); // secure : contexte sûr (AudioWorklet), service worker bloqué
  await page.waitForFunction(() => document.getElementById('create'), null, { timeout: wait });
  await page.evaluate(() => import('./src/main.js').then((m) => { window.__app = m.appState; }));
  await page.waitForFunction(() => window.__app && window.__app.intro, null, { timeout: wait }); // boot.js tire la graine puis charge le jeu : attendre que le titre soit branché avant de cliquer
  await page.evaluate(() => document.getElementById('create').click());
  await page.waitForFunction(() => document.getElementById('begin'), null, { timeout: wait });
  if (o.create) { await page.evaluate(() => { const w = document.querySelector('.dr-way[data-way="mix"]'); if (w) w.click(); window.__unfreeze(); }); await page.waitForFunction(() => document.querySelector('.dr-sw'), null, { timeout: wait }); return g; } // rester dans le rêve, à façonner le héros (.dr-way : une version d'avant, --root ; teint, mem, leak --create)
  if (!o.wake) await page.evaluate(() => import('./src/wake_view.js').then((m) => { m.WAKEV.d = 0.05; m.WAKEV.wait = 0; })); // paupières (PR 106) : 1 à 3 images/s en swiftshader -> plus d'une minute d'écran noir ; wake: true pour les garder
  await page.evaluate(() => { document.getElementById('begin').click(); window.__unfreeze(); });
  await page.waitForFunction(() => window.__app && window.__app.running && !window.__app.creating && window.__app.ctx, null, { timeout: wait });
  if (!o.entry) await page.evaluate(() => { const a = window.__app, s = a.state, e = a.entry; a.move = a.entry = null; if (!e) return; return import('./src/state.js').then((S) => { S.setNpc(s, s.playerIdx, { gridX: e.to.x, gridY: e.to.y }); a.ctx.needsResync = true; a.ctx.cam.panX = a.ctx.cam.panZ = 0; a.ctx.cam.zoomT = 1.1; s.ext[s.playerIdx].inv.satchel = 1; }); }); // il est déjà arrivé, avec une besace (les scénarios remplissent son sac) ; entry : garder l'entrée à pied, sans sac
  if (!o.scenes) await page.evaluate(() => { window.__app.sceneOff = true; }); // ni arrivée dans un lieu ni caméra contemplative (gfx_scene.js) pendant une capture ; scenes: true pour les garder (tools/pw/scenes.mjs)
  // Le héros ouvre les yeux (wake_view.js) : image par image sous swiftshader cela prend des minutes, la capture est noire et la caméra
  // du réveil écrase le zoom demandé. On laisse les paupières se fermer, puis on joue le réveil d'un trait (deux passes : voile, réveil).
  for (let k = 0; k < 2; k++) {
    await page.waitForFunction(() => document.getElementById('wake'), null, { timeout: 3000 }).catch(() => {});
    await page.evaluate(() => import('./src/wake_view.js').then((W) => { for (let i = 0; i < 900 && W.closeEyes.open(); i++) W.stepWake(window.__app, 0.05); }));
  }
  await page.evaluate(() => { const p = window.__app.ctx.perf; if (p) p.cool = 1e9; }); // pas de baisse de Tier pendant les captures
  await openEyes(page); // paupières du réveil (wake_view.js, PR 106) : sous swiftshader elles mettent une minute à s'ouvrir, l'image reste noire
  return g;
}

// Ouvre tout de suite les yeux du héros (écran noir du réveil, wake_view.js) : après le départ, un sommeil, un évanouissement.
export const openEyes = (page) => page.evaluate(() => import('./src/wake_view.js').then((m) => { for (let i = 0; i < 3; i++) m.stepWake(window.__app, 60); }).catch(() => null));
// Téléporte le héros (cases) ; la scène se recale à la prochaine image.
export const tp = (page, x, y) => page.evaluate(([x, y]) => import('./src/state.js').then((S) => { const a = window.__app, s = a.state; S.setNpc(s, s.playerIdx, { gridX: x, gridY: y }); a.ctx.needsResync = true; }), [x, y]);
// Heure du jeu (0-24, minutes permises : 18.5) ; tenue tant que hold > 0 s.
export const hour = (page, h, hold = 0) => page.evaluate(([h, hold]) => { const s = window.__app.state, m = Math.round(h * 60) % 1440; s.minute = m; if (hold) { const id = setInterval(() => { s.minute = m; }, 200); setTimeout(() => clearInterval(id), hold * 1000); } }, [h, hold]);
// Exécute du JS dans la page avec `app`, `s` (état), `ctx` (rendu) ; rend la valeur (JSON).
export const run = (page, js) => page.evaluate((js) => { const app = window.__app, s = app && app.state, ctx = app && app.ctx; return (0, eval)('(function(app, s, ctx){ return (' + js + '); })')(app, s, ctx); }, js);
// Part de l'écran que l'interface couvre vraiment (textes, fonds, bordures, images ; disques comptés ronds) : { all, mid } en %, mid = le centre
// de la scène (x 20 à 80 %, y 15 à 75 %), là où l'action se joue. tools/pw/hud.mjs et hudstill.mjs l'écrivent sous chaque capture.
export const cover = (page, sel = '#hud, #toast') => page.evaluate((sel) => {
  const Q = 3, W = Math.ceil(innerWidth / Q), H = Math.ceil(innerHeight / Q), M = new Uint8Array(W * H), clear = (c) => /^rgba\(.*, 0\)$|^transparent$/.test(c);
  const walk = (e, op) => { const c = getComputedStyle(e); if (c.display === 'none') return; op *= +c.opacity; if (op < 0.06) return;
    const r = e.getBoundingClientRect(), txt = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (r.width && c.visibility !== 'hidden' && (txt || e.tagName === 'CANVAS' || !clear(c.backgroundColor) || c.backgroundImage !== 'none' || (parseFloat(c.borderTopWidth) && !clear(c.borderTopColor)))) {
      const round = c.borderTopLeftRadius === '50%', cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
      for (let y = Math.max(0, Math.floor(r.top / Q)); y < Math.min(H, r.bottom / Q); y++) for (let x = Math.max(0, Math.floor(r.left / Q)); x < Math.min(W, r.right / Q); x++) if (!round || ((x * Q - cx) / r.width) ** 2 + ((y * Q - cy) / r.height) ** 2 <= 0.25) M[y * W + x] = 1; }
    for (const k of e.children) walk(k, op); };
  for (const e of document.querySelectorAll(sel)) walk(e, 1);
  let all = 0, mid = 0, nm = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const m = x > W * 0.2 && x < W * 0.8 && y > H * 0.15 && y < H * 0.75; all += M[y * W + x]; if (m) { nm++; mid += M[y * W + x]; } }
  return { all: +(100 * all / M.length).toFixed(1), mid: +(100 * mid / nm).toFixed(1) };
}, sel);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const crisp = (page, k) => page.evaluate(async (k) => { const c = window.__app.ctx, n = c.renderer.info.render.frame; window.devicePixelRatio = k; c.basePR = k; c.perf.apply(1); for (let i = 0; i < 400 && c.renderer.info.render.frame < n + 2; i++) await new Promise((r) => setTimeout(r, 100)); }, k);
export async function shot(page, file, clip = null) { fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true }); if (page.thin) await crisp(page, page.thin[1]); await page.screenshot({ path: file, timeout: 150000, ...(clip ? { clip } : {}) }); if (page.thin) await crisp(page, page.thin[0]); return file; }

// Temps JS par image et appels de dessin sur `secs` secondes (après remise à zéro).
export async function measure(page, secs = 8) {
  await page.evaluate(() => { window.__pf.length = 0; window.__calls.length = 0; });
  await sleep(secs * 1000);
  return page.evaluate(() => {
    const a = window.__pf.slice().sort((x, y) => x - y), c = window.__calls, n = a.length, avg = a.reduce((x, y) => x + y, 0) / Math.max(1, n);
    return { frames: n, js: +avg.toFixed(2), p95: +(a[Math.floor(n * 0.95)] || 0).toFixed(2), calls: Math.round(c.reduce((x, y) => x + y, 0) / Math.max(1, c.length)), tier: window.__app.ctx.tier, heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null };
  });
}
