#!/usr/bin/env node
// tools/pw/fluid.mjs — Fluidité d'une vraie partie (Chromium) : le héros marche, chaque image est chronométrée, et les images longues
// sont attribuées à leur cause (profil CPU). Les appels WebGL de dessin sont comptés mais pas exécutés : le jeu tourne à pleine cadence
// (sous swiftshader le dessin prend 300 ms et cache tout le reste). Mesure donc le TRAVAIL DU PROCESSEUR et ce qui est envoyé à la carte
// graphique (dessins, triangles, programmes compilés, octets) ; le temps de la carte graphique d'un iPhone reste à voir sur l'iPhone.
//   node tools/pw/fluid.mjs --at 40,52 --secs 24 [--hour 12] [--seed 7] [--root /tmp/base] [--top 14] [--still] [--slow 10] [--json f.json]
//   --who : à la fin, qui est dessiné (scène et ombres) : dessins et triangles par sorte d'objet
//   --eval f.js : joué dans la page avant la mesure, pour poser une scène ; (app, s, ctx, I) avec I('module') qui rend un module du jeu ; window.__note est affiché à la fin
//   --tier N : qualité forcée (0 = celle où tombe un iPhone qui peine) · --gl : chaque sorte d'appel WebGL par image, ceux qui ATTENDENT la carte graphique
//     (réponse demandée : sur iPhone, un aller-retour vers le processus graphique), et les envois de textures ou de tampons au milieu d'une passe (elle est coupée)
//   --alt module.fonction : met et ôte cette coupure (fonction.off) toutes les 5 s dans la même partie, et compare les deux moitiés (le bruit de la machine s'annule) ; ex. view_fx.viewFrame
//   --still : le héros ne bouge pas · --slow N : seuil d'une image longue (ms) · --warm s : attente avant la mesure (10)
import fs from 'fs';
import { openGame, tp, hour, sleep, openEyes } from './lib.mjs';
import { readProfile, tally, peaks } from '../lib/cpuprof.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, has = (k) => argv.includes(k);
const [px, py] = opt('--at', '40,52').split(',').map(Number), secs = +opt('--secs', 24), SLOW = +opt('--slow', 10), top = +opt('--top', 14);

function probe() { // dans la page, avant le jeu
  const G = window.__gl = { off: 1, draws: 0, tris: 0, links: 0, bytes: 0, tex: 0, linkAt: [] }, P = WebGL2RenderingContext.prototype;
  const wrap = (k, f) => { const o = P[k]; P[k] = function (...a) { return f.call(this, o, a); }; };
  let V = '', B = null; G.pass = {}; wrap('viewport', function (o, a) { V = a[2] + 'x' + a[3]; return o.apply(this, a); }); wrap('bindFramebuffer', function (o, a) { B = a[1]; return o.apply(this, a); });
  const cnt = (mode, n, k = 1) => { const q = (G.pass[(B ? 'tampon ' : 'écran ') + V] ||= [0, 0]); q[0]++; q[1] += (mode === 4 ? n / 3 : 0) * k; G.draws++; G.tris += (mode === 4 ? n / 3 : 0) * k; };
  wrap('drawElements', function (o, a) { cnt(a[0], a[1]); if (!G.off) o.apply(this, a); });
  wrap('drawArrays', function (o, a) { cnt(a[0], a[2]); if (!G.off) o.apply(this, a); });
  wrap('drawElementsInstanced', function (o, a) { cnt(a[0], a[1], a[4]); if (!G.off) o.apply(this, a); });
  wrap('drawArraysInstanced', function (o, a) { cnt(a[0], a[2], a[3]); if (!G.off) o.apply(this, a); });
  wrap('linkProgram', function (o, a) { G.links++; G.linkAt.push(performance.now()); return o.apply(this, a); });
  for (const k of ['bufferData', 'bufferSubData']) wrap(k, function (o, a) { const d = a[k === 'bufferData' ? 1 : 2]; G.bytes += typeof d === 'number' ? 0 : a.length > 3 && a[4] ? a[4] * (d.BYTES_PER_ELEMENT || 1) : (d && d.byteLength) || 0; return o.apply(this, a); });
  for (const k of ['texImage2D', 'texSubImage2D', 'texSubImage3D', 'texImage3D']) wrap(k, function (o, a) { G.tex++; return o.apply(this, a); });
  const F = window.__fl = { on: 0, f: [] }, raf = window.requestAnimationFrame.bind(window); // [début, fin, dessins, triangles, programmes, octets, textures]
  window.requestAnimationFrame = (cb) => raf((t) => { const b = [G.draws, G.tris, G.links, G.bytes, G.tex], t0 = performance.now(); cb(t); if (F.on) F.f.push([t0, performance.now(), G.draws - b[0], G.tris - b[1], G.links - b[2], G.bytes - b[3], G.tex - b[4]]); });
  if (window.__glAll) { G.k = {}; G.cut = {}; let inPass = 0; const D = /^draw/, U = /^(texSub|texImage|bufferSub|bufferData|generateMipmap|copyTex)/; // --gl
    for (const k of Object.getOwnPropertyNames(P)) { const d = Object.getOwnPropertyDescriptor(P, k); if (typeof d.value !== 'function' || k === 'constructor') continue; const o = P[k]; P[k] = function (...a) { if (F.on) { G.k[k] = (G.k[k] || 0) + 1; if (k === 'bindFramebuffer' || k === 'clear') inPass = 0; else if (D.test(k)) inPass = 1; else if (inPass && U.test(k)) { G.cut[k] = (G.cut[k] || 0) + 1; inPass = 0; } } return o.apply(this, a); }; } }
  window.__sync = function __sync() { const t = performance.now(); while (performance.now() - t < 12); return t; };
}
const GL = has('--gl') ? `window.__glAll = 1; (${probe})()` : probe;
const g = await openGame({ w: 844, h: 390, dpr: 1, seed: +opt('--seed', 7), root: opt('--root') || undefined, init: GL });
const pct = (a, q) => a.length ? a[Math.min(a.length - 1, Math.floor(a.length * q))] : 0, f1 = (v) => v.toFixed(1);
try {
  await tp(g.page, px, py); if (opt('--hour')) await hour(g.page, +opt('--hour'), 0);
  if (opt('--tier')) await g.page.evaluate((t) => { const a = window.__app; a.setQuality(t); }, +opt('--tier'));
  if (opt('--eval')) await g.page.evaluate(async (js) => { const app = window.__app; await (0, eval)('(async (app, s, ctx, I) => {' + js + '\n})')(app, app.state, app.ctx, (n) => import('/src/' + n + '.js')); }, fs.readFileSync(opt('--eval'), 'utf8'));
  await sleep(+opt('--warm', 10) * 1000); await openEyes(g.page);
  const cdp = await g.context.newCDPSession(g.page); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 }); await cdp.send('Profiler.start');
  const t0 = await g.page.evaluate(() => { const t = window.__sync(); window.__fl.f.length = 0; window.__fl.on = 1; window.__gl.pass = {}; return t; });
  await g.page.evaluate(() => { // qui est montré, et qui l'est vraiment à l'écran (4 fois par seconde)
    const W = window.__who = { n: 0, on: 0, scr: 0, un: 0, near: 0 }; window.__whoT = setInterval(() => { const c = window.__app.ctx, cam = c.camera; W.n++;
      for (const m of c.entityMeshes.values()) { if (m.userData.unseen) W.un++; if (!m.visible) continue; W.on++; if (m.userData.lodNear) W.near++; const v = m.position.clone(); v.y += 1; v.project(cam); if (v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.15) W.scr++; } }, 250); });
  if (opt('--alt')) await g.page.evaluate(async (k) => { const [m, f] = k.split('.'), fn = (await import('/src/' + m + '.js'))[f]; window.__alt = []; const flip = () => { fn.off = !fn.off; window.__alt.push([performance.now(), fn.off]); }; flip(); window.__altT = setInterval(flip, 5000); }, opt('--alt'));
  const LAP = [['KeyW'], ['KeyD'], ['KeyS'], ['KeyA']], step = secs / 8; // un grand carré, deux fois : les mêmes cases revues au second tour
  for (let k = 0; k < 8; k++) {
    const down = has('--still') ? [] : LAP[k & 3];
    await g.page.evaluate((c) => c.forEach((code) => window.dispatchEvent(new KeyboardEvent('keydown', { code }))), down);
    await sleep(step * 1000);
    await g.page.evaluate((c) => c.forEach((code) => window.dispatchEvent(new KeyboardEvent('keyup', { code }))), down);
  }
  const F = await g.page.evaluate(() => { window.__fl.on = 0; const s = window.__app.state; return { f: window.__fl.f, pass: window.__gl.pass, tier: window.__app.ctx.tier, npc: s.npcCount, at: (() => { const o = window.__app.ctx.entityMeshes.get(s.dv.getUint32(s.playerIdx * 64, true)); return [o.position.x / 2, o.position.z / 2].map((v) => v.toFixed(0)).join(','); })(), sync: window.__syncN || 0, heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : 0 }; });
  if (F.f.length < 9) throw new Error('aucune image : ' + (g.errors.slice(0, 3).join(' | ') || 'la page ne tourne pas'));
  const { profile } = await cdp.send('Profiler.stop'), P = readProfile(profile), off = P.align(F.f, P.first('__sync') - t0 * 1000);
  const fr = F.f, js = fr.map((x) => x[1] - x[0]).sort((a, b) => a - b), gap = fr.slice(1).map((x, i) => x[0] - fr[i][0]).sort((a, b) => a - b), n = fr.length, sum = (k) => fr.reduce((a, x) => a + x[k], 0);
  console.log(`${n} images en ${f1((fr[n - 1][1] - fr[0][0]) / 1000)} s · Tier ${F.tier} · ${F.npc} êtres · héros en ${F.at} · tas ${F.heap} Mo`);
  console.log(`travail par image : moyenne ${f1(js.reduce((a, b) => a + b, 0) / n)} ms · médiane ${f1(pct(js, 0.5))} · p95 ${f1(pct(js, 0.95))} · p99 ${f1(pct(js, 0.99))} · pire ${f1(js[n - 1])}`);
  console.log(`écart entre images : p95 ${f1(pct(gap, 0.95))} · p99 ${f1(pct(gap, 0.99))} · pire ${f1(gap[gap.length - 1])} · plus de 25 ms : ${gap.filter((x) => x > 25).length} · plus de 50 ms : ${gap.filter((x) => x > 50).length}`);
  console.log(`carte graphique, par image : ${Math.round(sum(2) / n)} dessins · ${Math.round(sum(3) / n / 1000)} k triangles · ${Math.round(sum(5) / n / 1024)} Ko envoyés ; en tout ${sum(4)} programmes compilés, ${sum(6)} textures`);
  if (opt('--alt')) { const A = await g.page.evaluate(() => { clearInterval(window.__altT); return window.__alt; }), R = { true: [0, 0, 0, 0, []], false: [0, 0, 0, 0, []] };
    for (const x of fr) { let k = A.length - 1; while (k > 0 && A[k][0] > x[0]) k--; if (x[0] - A[k][0] < 2000) continue; const r = R[A[k][1]]; r[0]++; r[1] += x[1] - x[0]; r[2] += x[2]; r[3] += x[3]; r[4].push(x[1] - x[0]); } // le fondu passé
    for (const [k, r] of Object.entries(R)) console.log(`${k === 'true' ? 'sans' : 'avec'} ${opt('--alt')} : ${f1(r[1] / r[0])} ms (médiane ${f1(pct(r[4].sort((a, b) => a - b), 0.5))}) · ${Math.round(r[2] / r[0])} dessins · ${Math.round(r[3] / r[0] / 1000)} k triangles · ${r[0]} images`); }
  const note = await g.page.evaluate(() => window.__note && JSON.stringify(window.__note)); if (note) console.log('note : ' + note); // ce que --eval a voulu garder (window.__note)
  const W = await g.page.evaluate(() => { clearInterval(window.__whoT); return window.__who; }); console.log(`êtres, en moyenne : ${f1(W.on / W.n)} montrés, dont ${f1(W.scr / W.n)} à l'écran et ${f1(W.near / W.n)} animés de près ; ${f1(W.un / W.n)} hors de la vue du héros`);
  for (const [k, v] of Object.entries(F.pass).sort((a, b) => b[1][1] - a[1][1])) console.log(`   ${k.padEnd(18)} ${f1(v[0] / n)} dessins · ${Math.round(v[1] / n / 1000)} k triangles`);
  if (has('--gl')) { const G = await g.page.evaluate(() => [window.__gl.k, window.__gl.cut]), S = /^(get|is|check|clientWait|readPixels|finish|fenceSync)/; const L = Object.entries(G[0]).sort((a, b) => b[1] - a[1]);
    console.log(`— appels WebGL par image : ${Math.round(L.reduce((a, x) => a + x[1], 0) / n)}`); console.log('   ' + L.slice(0, 24).map(([k, v]) => k + ' ' + f1(v / n)).join(' · '));
    console.log('   qui attendent la carte graphique (en tout) : ' + (L.filter(([k]) => S.test(k)).map(([k, v]) => k + ' ' + v).join(' · ') || 'aucun')); console.log('   passes coupées par un envoi (par image) : ' + (Object.entries(G[1]).map(([k, v]) => k + ' ' + f1(v / n)).join(' · ') || 'aucune')); }
  const pk = peaks();
  const all = tally(), slow = tally(), out = tally(); let ns = 0; const worst = [];
  for (let i = 0; i < n; i++) {
    const a = fr[i][0] * 1000 + off, b = fr[i][1] * 1000 + off; P.sum(a, b, all); pk.add(P.sum(a, b));
    if (i + 1 < n) P.sum(b, fr[i + 1][0] * 1000 + off, out); // entre deux images : modèles déballés, réponses du Worker, minuteries
    if (fr[i][1] - fr[i][0] >= SLOW) { ns++; P.sum(a, b, slow); worst.push([fr[i][1] - fr[i][0], i, P.sum(a, b)]); }
  }
  const SK = /^\((root|idle|program)\)|^frame main|^\(anonyme\) (fluid|<|UtilityScript|$)|^\(anonyme\)$|^window\.|requestAnimationFrame/;
  const show = (t, T, k, div) => { console.log(`— ${t}`); for (const [nm, v] of T.top(k, top, SK)) console.log(f1(v / 1000 / div).padStart(8) + ' ms ' + String(Math.round(100 * v / T.tot)).padStart(3) + ' %  ' + nm); };
  show('toutes les images, cumulé (ms par image)', all, 'cum', n); show('toutes les images, propre', all, 'self', n);
  if (ns) show(`${ns} images de plus de ${SLOW} ms, cumulé (ms par image longue)`, slow, 'cum', ns);
  show(`entre les images, cumulé (ms en tout, ${f1(out.tot / 1000)} ms)`, out, 'cum', 1);
  console.log('— à-coups : ms dans sa pire image · images où elle passe 3 ms · ms en tout'); pk.show(top * 2);
  worst.sort((a, b) => b[0] - a[0]); console.log('— les pires images');
  for (const [ms, i, T] of worst.slice(0, 8)) console.log(`${f1(ms).padStart(8)} ms image ${i}${fr[i][4] ? ' · ' + fr[i][4] + ' programmes' : ''}${fr[i][6] ? ' · ' + fr[i][6] + ' textures' : ''} : ` + T.top('cum', 60, SK).filter(([, v]) => v > ms * 250).slice(0, 7).map(([k, v]) => k + ' ' + f1(v / 1000)).join(' > '));
  if (has('--who')) for (const [t, L] of Object.entries(await g.page.evaluate(async () => { // une image observée : renderBufferDirect sert la scène et les ombres
    const c = window.__app.ctx, r = c.renderer, o0 = r.renderBufferDirect, R = { scène: {}, ombres: {}, 'programmes réévalués': {} }, seen = new WeakSet(); let cur = '';
    const spy = (m) => { if (seen.has(m)) return; seen.add(m); const k0 = m.customProgramCacheKey; m.customProgramCacheKey = function () { const v = R['programmes réévalués'][cur] || (R['programmes réévalués'][cur] = [0, 0, 0]); v[0]++; return k0.call(this); }; };
    const T = new Map(), M = await import('./src/asset_manifest.js');
    for (const [id, m] of c.entityMeshes) m.traverse((o) => T.set(o, (m.userData.beast ? 'bête ' + m.userData.kind : 'gens') + (m.visible ? '' : ' caché')));
    const key = (o) => T.get(o) || o.name || (o.parent && o.parent.name) || (o.isInstancedMesh ? 'lot ' : '') + ((o.material && (o.material.name || o.material.type)) || o.type);
    r.renderBufferDirect = function (cam, sc, geo, mat, obj, grp) { const q = cam === c.camera ? R.scène : R.ombres, k = key(obj), v = q[k] || (q[k] = [0, 0, 0]), ix = geo.index ? geo.index.count : geo.attributes.position.count, n = grp ? Math.min(grp.count, ix) : Math.min(ix, geo.drawRange.count); v[0]++; v[1] += n / 3 * (obj.isInstancedMesh ? obj.count : 1); cur = (cam === c.camera ? 'scène ' : 'ombres ') + mat.type + ' · ' + k + (obj.isSkinnedMesh ? ' (os)' : obj.isInstancedMesh ? ' (lot)' : ''); spy(mat); v[2] += obj.isInstancedMesh ? obj.count : 1; return o0.apply(this, arguments); };
    await new Promise((k) => setTimeout(k, 60)); let f = 0; await new Promise((k) => { for (const q of Object.values(R)) for (const x in q) delete q[x]; const go = () => (++f > 30 ? k() : requestAnimationFrame(go)); go(); });
    r.renderBufferDirect = o0; return Object.fromEntries(Object.entries(R).map(([t, q]) => [t, Object.entries(q).map(([k, v]) => [k, v[0] / f, v[1] / f, v[2] / f]).sort((a, b) => b[2] - a[2] || b[1] - a[1])]));
  }))) { console.log(`— ${t} : ${Math.round(L.reduce((a, x) => a + x[1], 0))} dessins, ${Math.round(L.reduce((a, x) => a + x[2], 0) / 1000)} k triangles (dessins · k triangles · exemplaires · quoi)`); for (const x of L.slice(0, +opt('--who', 0) || 30)) console.log(f1(x[1]).padStart(7) + f1(x[2] / 1000).padStart(8) + f1(x[3]).padStart(8) + '  ' + x[0]); }
  if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify({ frames: fr, tier: F.tier }));
  if (opt('--prof')) fs.writeFileSync(opt('--prof'), JSON.stringify(profile));
  if (g.errors.length) console.log('erreurs :', g.errors.slice(0, 3));
} finally { await g.close(); }
