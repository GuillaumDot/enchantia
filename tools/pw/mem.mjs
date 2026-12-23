#!/usr/bin/env node
// tools/pw/mem.mjs — Mémoire d'une vraie partie (Chromium, écran d'un iPhone 13 mini) : le héros va de bourg en bourg, deux fois le même
// tour, et à chaque halte on pèse ce que Safari compte pour tuer la page : tas JS et tableaux (après ramasse-miettes), tampons, textures
// et cibles de rendu WebGL encore vivants, sons décodés, toiles 2D. Le 2e tour revoit les mêmes lieux : ce qui y monte encore est une fuite.
// Les dessins sont comptés mais pas exécutés (comme fluid.mjs). Chromium n'est pas Safari : la pente et les postes sont sûrs, pas le total.
//   node tools/pw/mem.mjs [--stops 6] [--stay 4] [--laps 2] [--at 40,52 --still] [--seed 7] [--root /tmp/base] [--dpr 3] [--who] [--json f.json]
//   node tools/pw/mem.mjs --create 60 [--root /tmp/base]      l'écran de création : on essaie des teints et des coiffures à la suite
//   --who : à la fin, à qui sont les tampons et les textures (par sorte d'objet) et les sons gardés
import fs from 'fs';
import { openGame, tp, sleep, openEyes } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, has = (k) => argv.includes(k);
const CREATE = +opt('--create', 0), STOPS = +opt('--stops', 6), STAY = +opt('--stay', 4), LAPS = +opt('--laps', 2), MB = 1048576;

function probe() { // dans la page, avant le jeu
  const M = window.__mem = { buf: 0, tex: 0, rb: 0, nb: 0, nt: 0, prog: 0, gl: 0, snd: 0, nsnd: 0, lost: 0, up: 0 }, P = WebGL2RenderingContext.prototype;
  const wrap = (k, f) => { const o = P[k]; if (o) P[k] = function (...a) { return f.call(this, o, a); }; };
  const B = new WeakMap(), T = new WeakMap(), R = new WeakMap(), S = new WeakMap(), st = (g) => S.get(g) || (S.set(g, { b: {}, t: {}, u: 0, r: null, vao: new Map(), v: null }), S.get(g));
  const BPP = { 6408: 4, 32856: 4, 35907: 4, 34842: 8, 34836: 16, 33323: 2, 33321: 1, 33325: 2, 33327: 4, 33326: 4, 33328: 8, 35056: 4, 33190: 4, 33189: 2, 36012: 4, 36013: 8, 35898: 4, 32849: 4, 6407: 4, 33319: 2, 6403: 1 };
  const bpp = (f) => BPP[f] || 4;
  for (const [k, d] of [['drawElements', 0], ['drawArrays', 0], ['drawElementsInstanced', 0], ['drawArraysInstanced', 0]]) wrap(k, () => d);
  wrap('bindVertexArray', function (o, a) { const s = st(this); s.v = a[0]; return o.apply(this, a); });
  wrap('bindBuffer', function (o, a) { const s = st(this); if (a[0] === 34963) s.vao.set(s.v, a[1]); else s.b[a[0]] = a[1]; return o.apply(this, a); });
  wrap('bufferData', function (o, a) { const s = st(this), b = a[0] === 34963 ? s.vao.get(s.v) : s.b[a[0]], n = typeof a[1] === 'number' ? a[1] : a[1] ? a[1].byteLength : 0; if (b) { M.buf += n - (B.get(b) || 0); if (!B.has(b)) M.nb++; B.set(b, n); } return o.apply(this, a); });
  wrap('deleteBuffer', function (o, a) { if (B.has(a[0])) { M.buf -= B.get(a[0]); M.nb--; B.delete(a[0]); } return o.apply(this, a); });
  wrap('activeTexture', function (o, a) { st(this).u = a[0]; return o.apply(this, a); });
  wrap('bindTexture', function (o, a) { const s = st(this); s.t[s.u + '/' + a[0]] = a[1]; return o.apply(this, a); });
  const cur = (g, t) => { const s = st(g); return s.t[s.u + '/' + (t >= 34069 && t <= 34074 ? 34067 : t)]; };
  const put = (t, key, n) => { if (!t) return; let e = T.get(t); if (!e) { e = { l: {}, n: 0 }; T.set(t, e); M.nt++; } const d = n - (e.l[key] || 0); e.l[key] = n; e.n += d; M.tex += d; };
  wrap('texStorage2D', function (o, a) { let n = 0, w = a[3], h = a[4]; for (let i = 0; i < a[1]; i++) { n += w * h * bpp(a[2]); w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); } put(cur(this, a[0]), 's', n * (a[0] === 34067 ? 6 : 1)); return o.apply(this, a); });
  wrap('texStorage3D', function (o, a) { put(cur(this, a[0]), 's', a[3] * a[4] * a[5] * bpp(a[2]) * (a[1] > 1 ? 4 / 3 : 1)); return o.apply(this, a); });
  wrap('texImage2D', function (o, a) { const src = a.length < 9 ? a[5] : null, w = src ? src.width || src.videoWidth || 0 : a[3], h = src ? src.height || 0 : a[4]; put(cur(this, a[0]), a[0] + ':' + a[1], w * h * bpp(a[2])); return o.apply(this, a); });
  wrap('generateMipmap', function (o, a) { const t = cur(this, a[0]), e = t && T.get(t); if (e && !e.l.s) put(t, 'mip', (e.l[a[0] + ':0'] || 0) / 3); return o.apply(this, a); });
  wrap('deleteTexture', function (o, a) { const e = T.get(a[0]); if (e) { M.tex -= e.n; M.nt--; T.delete(a[0]); } return o.apply(this, a); });
  wrap('bindRenderbuffer', function (o, a) { st(this).r = a[1]; return o.apply(this, a); });
  const rb = (g, n) => { const r = st(g).r; if (r) { M.rb += n - (R.get(r) || 0); R.set(r, n); } };
  wrap('renderbufferStorage', function (o, a) { rb(this, a[2] * a[3] * bpp(a[1])); return o.apply(this, a); });
  wrap('renderbufferStorageMultisample', function (o, a) { rb(this, a[3] * a[4] * bpp(a[2]) * Math.max(1, a[1])); return o.apply(this, a); });
  wrap('deleteRenderbuffer', function (o, a) { if (R.has(a[0])) { M.rb -= R.get(a[0]); R.delete(a[0]); } return o.apply(this, a); });
  wrap('linkProgram', function (o, a) { M.prog++; return o.apply(this, a); }); wrap('deleteProgram', function (o, a) { M.prog--; return o.apply(this, a); });
  const C = window.__canv = []; const gc = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (k, ...a) { const c = gc.call(this, k, ...a); if (c && !this.__seen) { this.__seen = 1; C.push([new WeakRef(this), k]); if (/webgl/.test(k)) M.gl++; } return c; };
  const A = window.BaseAudioContext && BaseAudioContext.prototype, L = window.__snd = [];
  if (A) { const d = A.decodeAudioData; A.decodeAudioData = function (...a) { M.dec = (M.dec || 0) + 1; const p = d.apply(this, a); p.then((b) => L.push(new WeakRef(b)), () => 0); return p; }; const cb = A.createBuffer; A.createBuffer = function (...a) { const b = cb.apply(this, a); L.push(new WeakRef(b)); return b; }; }
  // --who : d'où viennent les tableaux et les textures encore vivants (pile d'appels du module)
  const who = (k) => { const f = (new Error().stack || '').split('\n').slice(3).map((l) => (l.match(/at (?:new )?([\w.<>$ ]*) ?\(?.*?\/([\w.]+\.js):(\d+)/) || []).slice(1)).filter((a) => a.length); const own = f.filter((a) => !/three|Loader|BufferGeometryUtils/.test(a[1])).slice(0, 3); return k + ' < ' + (own.length ? own : f.slice(0, 3)).map((a) => a[0].trim() + ' ' + a[1] + ':' + a[2]).join(' < '); };
  const TR = window.__tr = { a: [], t: new Map() };
  if (window.__who) {
    for (const k of ['Float32Array', 'Uint8Array', 'Uint16Array', 'Uint32Array', 'Int16Array', 'Uint8ClampedArray', 'Int8Array']) { const O = window[k]; window[k] = new Proxy(O, { construct(t, a, nt) { const r = Reflect.construct(t, a, nt === window[k] ? t : nt); if (r.byteLength > 4096 && !(a[0] instanceof ArrayBuffer)) TR.a.push([new WeakRef(r.buffer), r.byteLength, who(k)]); return r; } }); O.prototype.constructor = window[k]; }
    const sl = ArrayBuffer.prototype.slice; ArrayBuffer.prototype.slice = function (...a) { const r = sl.apply(this, a); if (r.byteLength > 4096) TR.a.push([new WeakRef(r), r.byteLength, who('slice')]); return r; };
    const ab = Response.prototype.arrayBuffer; Response.prototype.arrayBuffer = function () { const u = this.url.replace(/.*\/(\w+)\/([a-z]+)[^/]*$/, '$1/$2*'); const p = ab.call(this); p.then((r) => TR.a.push([new WeakRef(r), r.byteLength, 'fichier ' + u]), () => 0); return p; };
    for (const k of ['texStorage2D', 'texImage2D', 'texStorage3D']) wrap(k, function (o, a) { const r = o.apply(this, a), t = cur(this, a[0]); if (t && !TR.t.has(t)) TR.t.set(t, who(k === 'texStorage3D' ? '3D ' + a[3] + 'x' + a[4] + 'x' + a[5] : k === 'texStorage2D' ? a[3] + 'x' + a[4] : (a.length < 9 ? (a[5] ? a[5].width + 'x' + a[5].height : '?') : a[3] + 'x' + a[4]))); return r; });
    wrap('deleteTexture', function (o, a) { TR.t.delete(a[0]); return o.apply(this, a); });
    window.__tell = () => {
      const sum = (it) => { const G = new Map(), seen = new Set(); for (const [o, n, k] of it) { if (!o || seen.has(o)) continue; seen.add(o); const e = G.get(k) || [0, 0]; e[0] += n; e[1]++; G.set(k, e); } return [...G].sort((x, y) => y[1][0] - x[1][0]).slice(0, 26).map(([k, [n, c]]) => `${(n / 1048576).toFixed(1).padStart(7)} Mo ×${c} ${k}`).join('\n'); };
      return 'Tableaux vivants, par origine :\n' + sum(TR.a.map(([w, n, k]) => [w.deref(), n, k])) + '\nTextures vivantes, par origine :\n' + sum([...TR.t].map(([t, k]) => [t, (T.get(t) || { n: 0 }).n, k]));
    };
  }
  window.__weigh = () => {
    let snd = 0, n = 0; for (const w of L) { const b = w.deref(); if (b) { n++; snd += b.length * b.numberOfChannels * 4; } }
    let c2 = 0, nc = 0, scr = 0; for (const [w, k] of C) { const c = w.deref(); if (!c) continue; if (/webgl/.test(k)) scr += c.width * c.height * 4 * 3; else { nc++; c2 += c.width * c.height * 4; } }
    return { ...M, snd, nsnd: n, c2, nc, scr };
  };
}

const g = await openGame({ w: 812, h: 375, dpr: +opt('--dpr', 3), seed: +opt('--seed', 7), root: opt('--root') || undefined, create: CREATE > 0, init: has('--who') ? `window.__who = 1; (${probe})()` : probe });
const f0 = (v) => (v / MB).toFixed(0).padStart(5);
try {
  const cdp = await g.context.newCDPSession(g.page); await cdp.send('HeapProfiler.enable');
  const rows = [], weigh = async (name) => {
    await cdp.send('HeapProfiler.collectGarbage'); const h = await cdp.send('Runtime.getHeapUsage'), m = await g.page.evaluate(() => { const a = window.__app; return { ...window.__weigh(), tier: a.ctx.tier, npc: a.state.npcCount, mesh: a.ctx.entityMeshes.size, rigs: [...a.ctx.entityMeshes.values()].filter((o) => o.userData.rig && o.userData.rig.flow).length, day: a.state.day, min: a.state.minute }; });
    const js = h.usedSize, arr = h.backingStorageSize || 0, tot = js + arr + m.buf + m.tex + m.rb + m.snd + m.c2 + m.scr;
    rows.push({ name, js, arr, ...m, tot });
    console.log(`${name.padEnd(22)} total ${f0(tot)} | tas ${f0(js)} tableaux ${f0(arr)} | tampons ${f0(m.buf)} (${m.nb}) textures ${f0(m.tex)} (${m.nt}) cibles ${f0(m.rb)} écran ${f0(m.scr)} | sons ${f0(m.snd)} (${m.nsnd}) toiles ${f0(m.c2)} (${m.nc}) | ${m.prog} prog · ${m.gl} ctx · ${m.rigs} corps détaillés`);
  };
  console.log(`Mo vivants · écran 812 × 375 × ${opt('--dpr', 3)}`); await weigh('départ');
  if (CREATE) for (let k = 1; k <= CREATE; k++) { // vrais boutons du volet, l'un après l'autre
    await g.page.evaluate((k) => { const S = [...document.querySelectorAll('.nh-sw, .nc-sw')], B = [...S, document.querySelector('[data-k="hair"]')].filter(Boolean); if (!S.length) throw new Error('boutons introuvables'); B[k % B.length].click(); }, k); await sleep(400);
    if (k % Math.ceil(CREATE / 3) === 0) await weigh(`${k} essais`);
  }
  const towns = CREATE ? [] : has('--at') || has('--still') ? [['sur place', ...opt('--at', '40,52').split(',').map(Number)]] : await g.page.evaluate((n) => import('./src/settlement.js').then((m) => { const T = m.SETTLEMENTS, k = Math.max(1, Math.floor(T.length / n)); return T.filter((t, i) => i % k === 0).slice(0, n).map((t) => [t.name || t.id || '?', t.x, t.y]); }), STOPS);
  for (let l = 0; l < LAPS; l++) for (const [name, x, y] of towns) {
    if (!has('--still') || !l) await tp(g.page, x, y); await openEyes(g.page);
    for (const code of has('--still') ? [null] : ['KeyW', 'KeyD', 'KeyS', 'KeyA']) {
      if (code) await g.page.evaluate((c) => window.dispatchEvent(new KeyboardEvent('keydown', { code: c })), code);
      await sleep(STAY * 250);
      if (code) await g.page.evaluate((c) => window.dispatchEvent(new KeyboardEvent('keyup', { code: c })), code);
    }
    await weigh(`tour ${l + 1} ${name}`.slice(0, 22));
  }
  const a = rows[0], b = rows[towns.length], c = rows[rows.length - 1];
  if (LAPS > 1 && !CREATE) console.log(`1er tour : +${f0(b.tot - a.tot).trim()} Mo (découverte) · tours suivants, mêmes lieux : +${f0(c.tot - b.tot).trim()} Mo (fuite si grand)`);
  if (has('--who')) console.log(await g.page.evaluate(() => window.__tell()) + '\n' + await g.page.evaluate(() => {
    const ctx = window.__app.ctx, G = new Map(), seen = new Set(), add = (k, n) => { const e = G.get(k) || [0, 0]; e[0] += n; e[1]++; G.set(k, e); };
    const geo = (o) => { const q = o.geometry; if (!q || seen.has(q)) return 0; seen.add(q); let n = 0; for (const at of [...Object.values(q.attributes), q.index]) { if (!at) continue; const ar = (at.data || at).array; if (!ar || seen.has(ar)) continue; seen.add(ar); n += ar.byteLength; } if (o.instanceMatrix) n += o.instanceMatrix.array.byteLength; return n; };
    const owner = (o) => { let p = o, u = null; while (p && p !== ctx.scene) { if (p.userData && (p.userData.beast !== undefined || p.userData.look)) u = p; if (p.parent === ctx.scene) { u = u || p; break; } p = p.parent; } return u ? (u.userData.beast ? 'bête ' : u.userData.look ? 'humain ' : (u.name || u.type) + ' / ') : '? '; };
    ctx.scene.traverse((o) => { const n = geo(o); if (n) add(owner(o) + (o.name || o.type).replace(/[_\d]+$/, ''), n); });
    const J = [...G].sort((x, y) => y[1][0] - x[1][0]).slice(0, 30).map(([k, [n, c]]) => `${(n / 1048576).toFixed(1).padStart(7)} Mo ×${c} ${k}`);
    return 'Tampons de la scène, par sorte :\n' + J.join('\n');
  }));
  if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify(rows));
  if (g.errors.length) console.log('erreurs : ' + g.errors.slice(0, 5).join('\n'));
} finally { await g.close(); }
