#!/usr/bin/env node
// tools/pw/cartlook.mjs — L'état d'une charrette vu en vraie partie : un attelage est arrêté sur la route, prend tour à tour chaque état
// (roue cassée à droite, à gauche, roue de fortune, caisse branlante, à bout, rapiécée, essieu rompu, ouvrages du roulier, épave remise
// en état) et une caméra à part le photographie de trois quarts. Une planche par défaut ; --one garde aussi chaque vue.
//   node tools/pw/cartlook.mjs planche.png [--only 'roue|essieu'] [--seed 7] [--dpr 1] [--size 480x330] [--hour 10] [--back] [--one] [--root <arbre>]
import fs from 'fs';
import { openGame, tp, hour, sleep, openEyes } from './lib.mjs';
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; }, flag = (k) => { const i = argv.indexOf(k); if (i >= 0) argv.splice(i, 1); return i >= 0; };
const only = opt('--only', ''), seed = +opt('--seed', 7), dpr = +opt('--dpr', 1), [w, h] = opt('--size', '480x330').split('x').map(Number), hr = +opt('--hour', 10), root = opt('--root'), back = flag('--back'), one = flag('--one'), out = argv[0];
if (!out) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 6).join('\n')); process.exit(1); }
const ST = [['saine', {}], ['roue cassée, à gauche', { wh: 2, ws: 1, wr: 60 }], ['roue cassée, à droite', { wh: 2, ws: -1, wr: 60 }], ['roue de fortune', { wh: 1, ws: 1, wr: 30 }], ['roues qui ont du jeu', { wr: 95 }], ['caisse branlante', { bd: 50 }], ['caisse à bout', { bd: 90 }], ['caisse rapiécée', { bd: 10, pt: 1 }],
  ['essieu rompu, il attend', { bk: 5 }], ['il taille une roue', { wh: 2, ws: 1, fix: 9e3 }], ['il graisse l\'essieu', { dry: 50, jb: ['grease', 9e3] }], ['il recloue la caisse', { bd: 50, jb: ['nail', 9e3] }], ['il remonte l\'essieu', { bk: 5, jb: ['axle', 9e3] }], ['chez le charron, à la roue', { wh: 1, ws: 1, sh: [0, 9e3] }], ['épave', { st: 2 }], ['épave remise en état', { st: 2, ok: 1, pt: 1, bd: 30 }]].filter(([k]) => !only || new RegExp(only, 'i').test(k));
const t0 = Date.now(), g = await openGame({ w, h, dpr, root, seed }), P = g.page, shots = [];
try {
  await tp(P, 40, 52); await hour(P, hr); await sleep(2500); await openEyes(P);
  const at = await P.evaluate(async () => { // un attelage posé au milieu d'un bout de route droit et dégagé, le héros à dix cases
    const [S, C, L, R, T] = await Promise.all(['src/state', 'src/caravan', 'src/cart_lane', 'src/cart_road', 'vendor/three.module.min'].map((m) => import('./' + m + '.js'))), a = window.__app, s = a.state, h = s.playerIdx;
    const c = C.cartsOf(s).find((q) => q.st < 2 && q.drv >= 0 && q.h >= 0); let best = null;
    for (let r = 0; r < R.PATHS.length && !best; r++) for (let q = 25; q < R.roadLen(r) - 25; q++) { const P = L.lanePath(s, r, 1), p = (j) => [P[(q + j) * 2], P[(q + j) * 2 + 1]], [x, y] = p(0), dx = p(4)[0] - p(-4)[0], dy = p(4)[1] - p(-4)[1]; if (Math.abs(dx) !== 8 && Math.abs(dy) !== 8) continue; if (dx && dy) continue; let ok = true; for (let j = -5; j <= 5 && ok; j++) for (let i = -5; i <= 5 && ok; i++) if (s.blocked(x + i, y + j, h)) ok = false; if (ok) { best = { r, k: q, x, y, cx: p(-1)[0], cy: p(-1)[1] }; break; } }
    if (!best) return null; const keep = { ...best, d: 1, st: 1, w: 9e5, stuck: 0, t: 0 }, F = ['bog', 'tip', 'fix', 'wh', 'ws', 'bk', 'jb', 'sh', 'hs', 'cp', 'by', 'kb', 'off', 'pt', 'bd', 'dry', 'wr', 'ok', 'rot'];
    window.__put = (o) => { for (const k of F) delete c[k]; const drv = c.drv, hz = c.h; Object.assign(c, keep, o); window.__o = o; return [drv, hz]; };
    setInterval(() => { Object.assign(c, keep, window.__o || {}); for (const [i, x, y] of [[c.drv, c.cx, c.cy], [c.h, c.x, c.y]]) S.setNpc(s, i, { gridX: x, gridY: y, fatigue: 0, hunger: 0, bitFlags: S.getNpc(s, i, {}).bitFlags & ~(4 | 2048 | 8192) }); }, 60);
    s.ext[c.drv].cart = c.id; const dx = best.x - best.cx, dy = best.y - best.cy; for (let j = 6; j < 11; j++) { const u = best.x - dy * j, v = best.y + dx * j; if (!s.blocked(u, v, h)) { S.setNpc(s, h, { gridX: u, gridY: v }); break; } } a.ctx.needsResync = true;
    const draw = a.ctx.renderer.render.bind(a.ctx.renderer); a.ctx.renderer.render = (sc, cam) => { sc.updateMatrixWorld(); if (cam) cam.updateMatrixWorld(); };
    window.__look = (side) => { const x = a.ctx, o = x.world && x.world.carts.get(c.id); if (!o) return null; const y = o.userData.yaw || 0, sn = Math.sin(y), cs = Math.cos(y), p = o.position, l = 3.4 * side, f = -2.9, cam = new T.PerspectiveCamera(42, x.renderer.domElement.width / x.renderer.domElement.height, 0.1, 300); cam.position.set(p.x + cs * l + sn * f, p.y + 2.3, p.z - sn * l + cs * f); cam.lookAt(p.x + sn * 0.2, p.y + 0.55, p.z + cs * 0.2); x.renderer.setRenderTarget(null); x.renderer.clear(); draw(x.scene, cam); return x.renderer.domElement.toDataURL('image/png'); };
    return best;
  });
  if (!at) throw new Error('pas de route droite et dégagée'); console.log(`charrette posée en ${at.cx},${at.cy} (route ${at.r}, case ${at.k})`); await sleep(9000);
  for (const [name, o] of ST) { await P.evaluate((o) => { window.__app.state.weather = 0; window.__put(o); }, o); await sleep(4200); await openEyes(P); const d = await P.evaluate((sd) => window.__look(sd), back ? -1 : 1); if (d) shots.push([name, d]); else console.log('✗ rien à voir : ' + name); }
  if (one) for (const [name, d] of shots) fs.writeFileSync(out.replace(/\.png$/, '') + '_' + name.normalize('NFD').replace(/[^a-z]+/gi, '_') + '.png', Buffer.from(d.split(',')[1], 'base64'));
  const B = g.browser, S = await B.newPage({ viewport: { width: Math.min(4, shots.length) * (w + 6) + 6, height: 100 }, deviceScaleFactor: dpr });
  await S.setContent(`<body style="margin:6px;background:#1c1712;display:grid;grid-template-columns:repeat(${Math.min(4, shots.length)},${w}px);gap:6px;font:15px Georgia;color:#f0d9a8">${shots.map(([n, d]) => `<div><img src="${d}" style="width:${w}px;display:block"><div style="text-align:center;padding:4px">${n}</div></div>`).join('')}</body>`); await S.waitForTimeout(400); await S.screenshot({ path: out, fullPage: true }); console.log(out + ` : ${shots.length} états`);
} finally { if (g.errors.length) console.log('erreurs de la page :\n  ' + g.errors.slice(0, 6).join('\n  ')); await g.close(); }
console.log(`fait en ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(g.errors.length ? 2 : 0);
