#!/usr/bin/env node
// tools/pw/ouvrage.mjs — Un bâtiment qui monte ou qui tombe, vu en vraie partie : le premier chantier du monde prend tour à tour chaque état (cordeau,
// tranchée, pied, poteaux, charpente, couverture, murs, achevée ; ou brèche, toit crevé, brûlée, ruine, réparée) et une caméra à part le photographie.
//   node tools/pw/ouvrage.mjs planche.png [--set bati|mal] [--k house_z1_02] [--size 3x3] [--only 'poteaux|murs'] [--view 480x360] [--dpr 1] [--hour 10] [--back] [--live 20]
// --age 30,70,105,130 : une maison du bourg à ces usures (entropy.js), telle qu'on la croise ; --chute : on abat ses murs, une image toutes les 0,9 s.
// --live n [--from poteaux] : ensuite, l'équipe à l'ouvrage, quatre vues à n minutes de jeu d'écart.
import fs from 'fs';
import { openGame, tp, hour, sleep, openEyes } from './lib.mjs';
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; }, flag = (k) => { const i = argv.indexOf(k); if (i >= 0) argv.splice(i, 1); return i >= 0; };
const set = opt('--set', 'bati'), k = opt('--k', ''), size = opt('--size', ''), only = opt('--only', ''), dpr = +opt('--dpr', 1), [w, h] = opt('--view', '480x360').split('x').map(Number), hr = +opt('--hour', 10), back = flag('--back'), live = +opt('--live', 0);let out = argv[0];
if (!out) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 6).join('\n')); process.exit(1); }
const age = opt('--age', ''), chute = flag('--chute'); const from = opt('--from', 'poteaux'); const ST = { bati: ['cordeau', 'tranchée', 'pied', 'poteaux', 'charpente', 'couverture', 'murs', 'achevée'], mal: ['brèche', 'toit crevé', 'brûlée', 'ruine', 'réparée'] }[set].filter((n) => !only || new RegExp(only).test(n));
const t0 = Date.now(), g = await openGame({ w, h, dpr, thin: undefined }), P = g.page, shots = [];
try {
  const at = await P.evaluate(() => { const q = window.__app.state.w.wk.l[0]; return [q.x, q.y, q.r]; }), D = [[0, 1], [1, 0], [0, -1], [-1, 0]][at[2]];
  await tp(P, at[0] + D[0] * 4, at[1] + D[1] * 4); await hour(P, hr, live ? 0 : 600); await sleep(5000); await openEyes(P);
  await P.evaluate(async ([k, size]) => {
    const [W, F, G, R, T] = await Promise.all(['src/works', 'src/frame', 'src/gfx_works', 'src/room_fit', 'vendor/three.module.min'].map((m) => import('./' + m + '.js'))), a = window.__app, s = a.state, x = a.ctx, [nw, np] = size ? size.split('x').map(Number) : [0, 0];
    let q = s.w.wk.l[0]; if (k || size) { const o = { ...q }; W.dropWork(s, q); q = W.openWork(s, { x: o.x, y: o.y, r: o.r, w: nw || o.w, p: np || o.p, c: 0, k: k || o.k, t: o.t }, { b: 1, cw: 5, g: 0 }); }
    window.__q = q; const L = () => W.liveOf(s, q), draw = x.renderer.render.bind(x.renderer), P0 = () => s.players ? s.players[0] : null; x.renderer.render = (sc, cam) => { window.__cam = cam; if (window.__free) return draw(sc, cam); sc.updateMatrixWorld(); if (cam) cam.updateMatrixWorld(); };
    window.__stage = (n) => {
      const l = L(), f = l.F, all = (ps) => l.a.map((_, i) => (ps.includes(f.part[i]) ? 3 : 0)), O = F.PHASES[f.mat]; let v = null; q.m = [6, 14, 12, 6]; q.g = f.n; delete q.d; delete q.sc;
      if (n === 'cordeau') { v = all([]); q.g = 0; } else if (n === 'tranchée') v = all([]); else if (n === 'pied') v = all(['base']); else if (n === 'poteaux') { v = all(['base', 'post']); if (!f.stone) for (let i = 0; i < 3; i++) v[f.off.plate + i] = 3; }
      else if (n === 'charpente') v = all(O.slice(0, O.indexOf('truss') + 1)); else if (n === 'couverture') { v = all(O.slice(0, O.indexOf('truss') + 1)); for (let i = 0; i < f.w * f.dp; i++) if (i % f.A !== 1) v[f.off.roof + i] = 3; }
      else if (n === 'murs') { v = all(['base', 'post', 'plate', 'truss', 'roof']); for (let i = 0; i < f.n; i++) if (f.stone || i % 3) v[f.off.wall + i] = 3; } else { v = all(F.PARTS); q.m = [0, 0, 0, 0]; }
      if (n === 'brèche') { v[f.off.wall + 1] = 1; v[f.off.wall + 2] = 0; if (f.stone) v[f.off.post + 2] = 1; } else if (n === 'toit crevé') { v[f.off.roof] = 0; v[f.off.roof + 1] = 1; v[f.off.roof + f.A] = 1; } else if (n === 'ruine') { for (let i = 0; i < f.N; i++) if ((i * 7) % 5 < 3 && !/base/.test(f.part[i])) v[i] = 0; F.settle(f, v); } else if (n === 'réparée') { for (let i = 0; i < f.N; i++) if ((i * 7) % 5 < 2) v[i] = 2; } else if (n === 'brûlée') { q.sc = 8; for (let i = 0; i < f.w * f.dp; i++) if (i % 2) v[f.off.roof + i] = 0; }
      W.setPieces(s, q, [...v.keys()], (_, i) => v[i]); if (!['achevée'].includes(n)) return; W.finishWork(s, q);
    };
    window.__look = (sd, el = 0.42, dist = 1) => { const q = window.__q;
      G.syncWorks(x, s, { gridX: q.x, gridY: q.y }); G.syncWorks(x, s, { gridX: q.x, gridY: q.y }); const e = G.syncWorks.at(x, q.i); if (!e) return null; const M = e.M.elements, d = W.DIR4[q.r], R0 = (6.5 + Math.max(q.w, q.p) * 1.7) * dist, an = Math.atan2(d[0], d[1]) + sd, cam = new T.PerspectiveCamera(42, x.renderer.domElement.width / x.renderer.domElement.height, 0.1, 300);
      cam.position.set(M[12] + Math.sin(an) * R0, M[13] + 1.6 + R0 * el, M[14] + Math.cos(an) * R0); cam.lookAt(M[12], M[13] + 1.7, M[14]); cam.updateMatrixWorld(); x.scene.updateMatrixWorld(); x.renderer.setRenderTarget(null); x.renderer.clear(); draw(x.scene, cam); return x.renderer.domElement.toDataURL('image/png');
    };
  }, [k, size]);
  for (const n of ST) { await P.evaluate((n) => { window.__app.state.weather = 0; window.__stage(n); }, n); let d = null; for (let i = 0; i < 12 && !d; i++) { d = await P.evaluate((sd) => window.__look(sd), back ? 2.5 : 0.6); if (!d) await sleep(700); } if (d) shots.push([n, d]); else console.log('✗ rien à voir : ' + n); }
  if (age || chute) { // une vraie maison du bourg, choisie près du chantier
    const L = await P.evaluate(async () => { const [E, I, S] = await Promise.all(['entropy', 'interiors', 'settlement'].map((m) => import('./src/' + m + '.js'))), s = window.__app.state, q = window.__q; let b = null, bd = 1e9; for (const T of S.SETTLEMENTS) for (const l of T.lots || []) { if (l.part || l.kind !== 'house' || l.neo) continue; const room = Math.min(...T.lots.filter((o) => o !== l).map((o) => Math.hypot(o.x - l.x, o.y - l.y))), d = Math.hypot(l.x - q.x, l.y - q.y) - 14 * Math.min(9, room); if (d < bd && I.roomAt(Math.round(l.x), Math.round(l.y))) { bd = d; b = l; } } window.__key = E.lotKey(b); window.__lot = b; return [Math.round(b.x), Math.round(b.y), b.door]; });
    await tp(P, L[2][0] + 3, L[2][1] + 3); await sleep(1200); await openEyes(P); const eye = (sd, el, di) => P.evaluate(async ([sd, el, di]) => { const W = await import('./src/works.js'), l = window.__lot, q = W.workAt(window.__app.state, Math.round(l.x), Math.round(l.y)); if (!q) return null; window.__q = q; return window.__look(sd, el, di); }, [sd, el, di]);
    for (const w of (age || '').split(',').filter(Boolean)) { await P.evaluate(async (w) => { const E = await import('./src/entropy.js'); E.addWear(window.__app.state, window.__key, w, true); }, +w); let d = null; for (let i = 0; i < 12 && !d; i++) { await sleep(600); d = await eye(0.6, 0.45, 1); } if (d) shots.push(['usure ' + w, d]); }
    if (chute) { await P.evaluate(async () => { const E = await import('./src/entropy.js'), s = window.__app.state; E.addWear(s, window.__key, 0, true); }); await sleep(1500);
      await P.evaluate(async () => { const [C, W, F] = await Promise.all(['collapse', 'works', 'frame'].map((m) => import('./src/' + m + '.js'))), s = window.__app.state, l = window.__lot, q = W.workOn(s, Math.round(l.x), Math.round(l.y)), L = W.liveOf(s, q), O = L.F.off; window.__q = q; const list = []; for (let k = 0; k < L.F.L; k++) { const u = L.F.under(k); list.push(O.wall + u, O.post + u, O.post + ((u + 1) % L.F.n)); } C.breakPieces(s, q, list, { by: -1 }); });
      for (let i = 0; i < 8; i++) { await sleep(900); const d = await eye(0.6, 0.45, 1); if (d) shots.push(['chute ' + i, d]); } }
  }
  if (live) { // le temps passe d'un coup (cœur seul), puis l'image suit quelques secondes : l'équipe à l'ouvrage, caméra sur qui travaille
    await P.evaluate((n) => { window.__stage(n); window.__q.m = [3, 8, 6, 4]; const s = window.__app.state; s.w.wk.l[0].cw = 5; }, from);
    for (let i = 0; i < 4; i++) {
      const w = await P.evaluate(async (min) => { const C = await import('./src/sim_core.js'), s = window.__app.state; for (let k = 0; k < min * 10; k++) { C.simTick(s); if (s.combat) break; } const R = [...s.wt.workAct.values()].filter((r) => r.wk === window.__q.i); return [Math.floor(s.minute / 60) + ' h ' + (s.minute % 60 | 0), window.__q.m, R.map((r) => [r.idx, r.kind, r.part, r.k, r.active, r.load, r.h])]; }, live);
      console.log(JSON.stringify(w)); await sleep(3500); shots.push(['équipe, ' + w[0], await P.evaluate((sd) => window.__look(sd, 0.34, 0.9), [2.4, 0.5, -0.8, 1.6][i])]);
    }
  }
  const S = await g.browser.newPage({ viewport: { width: Math.min(4, shots.length) * (w + 6) + 6, height: 100 }, deviceScaleFactor: dpr });
  await S.setContent(`<body style="margin:6px;background:#1c1712;display:grid;grid-template-columns:repeat(${Math.min(4, shots.length)},${w}px);gap:6px;font:15px Georgia;color:#f0d9a8">${shots.map(([n, d]) => `<div><img src="${d}" style="width:${w}px;display:block"><div style="text-align:center;padding:4px">${n}</div></div>`).join('')}</body>`); await S.waitForTimeout(400); await S.screenshot({ path: out, fullPage: true }); console.log(out + ` : ${shots.length} états`);
} finally { if (g.errors.length) console.log('erreurs de la page :\n  ' + g.errors.slice(0, 6).join('\n  ')); await g.close(); }
console.log(`fait en ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(g.errors.length ? 2 : 0);
