#!/usr/bin/env node
// tools/pw/barks.mjs — Les paroles dites hors dialogue sont-elles collées à celui qui parle ? Une vraie partie, au milieu des gens : chacun dit
// quelque chose, le héros marche, et à chaque image dessinée on mesure l'écart entre le bas de la bulle et la tête, telle qu'elle est à l'écran.
//   node tools/pw/barks.mjs                          place de Brumeval, 11 h, 12 s
//   node tools/pw/barks.mjs --shot /tmp/cap --dpr 2  une capture (héros arrêté) et une en marche
// Sortie : par habitant, l'écart de côté et en hauteur (px, médiane et pire) ; pointe : la bulle écartée montre-t-elle qui parle. Code 2 si une
// bulle est à plus de 40 px de sa tête, ou reste affichée pour quelqu'un hors de l'écran.
// Options : --at 40,52, --hour 11, --secs 12, --still (sans marcher), --zoom n (molette), --seed 7, --root <arbre>, --size 844x390
import fs from 'fs';
import path from 'path';
import { openGame, tp, hour, sleep, openEyes, shot } from './lib.mjs';
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const at = opt('--at', '40,52').split(',').map(Number), dir = opt('--shot'), [w, h] = opt('--size', '844x390').split('x').map(Number), secs = +opt('--secs', 12), z = +opt('--zoom', 0);
if (dir) fs.mkdirSync(dir, { recursive: true });
const t0 = Date.now(), g = await openGame({ w, h, thin: 0.4, dpr: +opt('--dpr', 1), seed: +opt('--seed', 7), root: opt('--root') }), P = g.page; let bad = 0;
await tp(P, at[0], at[1]); await hour(P, +opt('--hour', 11), 600);
for (let i = 0; i < Math.abs(z); i++) { await P.mouse.move(w / 2, h / 2); await P.mouse.wheel(0, z > 0 ? 400 : -400); await sleep(300); }
await sleep(9000); await openEyes(P);
await P.evaluate(async () => {
  const B = await import('./src/npc_barks.js'), T = await import('./vendor/three.module.min.js'), a = window.__app, s = a.state, C = a.ctx.camera, V = new T.Vector3(), LINE = ['Hm.', 'Les corbeaux ont encore pillé les semis.', 'Pas d\'histoires dans le hameau, étranger.', 'Belle journée… pour l\'instant.'];
  const M = window.__bk = { on: false, by: {}, frames: 0 }, raf = window.requestAnimationFrame.bind(window);
  const headOf = (m) => { const R = m.userData.rig, L = R && R.lods && R.lods[R.cur], b = L && L.root.getObjectByName('Head'); if (b) V.setFromMatrixPosition(b.matrixWorld); else V.set(m.position.x, m.position.y + 1.6, m.position.z); V.y += 0.12; V.project(C); return [(V.x * 0.5 + 0.5) * innerWidth, (-V.y * 0.5 + 0.5) * innerHeight, V.z]; };
  const m0 = (m) => { const R = m.userData.rig; return 'corps ' + m.position.x.toFixed(2) + ',' + m.position.z.toFixed(2) + ' niveau ' + (R ? R.cur : '-') + ' ' + (m.userData.anim || ''); };
  const look = () => { const b = a.ctx.barks; if (!b) return; M.frames++;
    for (const m of a.ctx.entityMeshes.values()) { const i = (m.userData.entityId | 0) - 1; if (!m.visible || i < 0 || i === s.playerIdx || m.userData.beast) continue; const p = headOf(m); if (p[0] > 20 && p[0] < innerWidth - 20 && p[1] > 20 && p[1] < innerHeight - 20 && p[2] < 1 && !b.slots.some((q) => q.mesh === m && q.life > 0) && b.slots.some((q) => q.life <= 0)) B.showBark(b, m, LINE[i % 4], false, 0, B.showBark.HEARD); }
    for (const q of b.slots) { if (q.life <= 0 || !q.mesh || q.d.style.display === 'none' || +q.d.style.opacity < 0.05) continue; const r = q.d.getBoundingClientRect(); if (!r.width) continue; const p = headOf(q.mesh), k = q.idx, o = M.by[k] || (M.by[k] = { dx: [], dy: [], off: 0, tail: 0, n: 0 }); o.n++;
      if (p[0] < -30 || p[0] > innerWidth + 30 || p[1] < -30 || p[1] > innerHeight + 30) { if (r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight) o.off++; continue; }
      o.dx.push(Math.max(r.left - p[0], 0, p[0] - r.right)); o.dy.push(Math.max(r.top - p[1], 0, p[1] - r.bottom)); const dd = Math.hypot(o.dx[o.dx.length - 1], o.dy[o.dy.length - 1]); if (dd > (o.w ? o.w[0] : 40)) o.w = [Math.round(dd), M.frames, 'tête ' + p.map((v) => v.toFixed(1)), 'retenue ' + [q.hx, q.hy, q.hr].map((v) => +(v || 0).toFixed(1)), 'bulle ' + [r.left, r.top, r.right, r.bottom].map(Math.round), q.side, q.d.style.opacity, a.ctx.entityMeshes.get(k + 1) === q.mesh ? '' : 'autre corps', m0(q.mesh)]; o.cx = (o.cx || []); o.cx.push(Math.abs((r.left + r.right) / 2 - p[0])); const t = q.d.querySelector('.bk-l'); if (t && t.getBoundingClientRect().height > 1) o.tail++; } };
  const tick = () => { if (M.on) look(); raf(tick); }; const old = a.ctx.renderer.render.bind(a.ctx.renderer); void old; raf(tick);
});
const walk = (on) => P.evaluate((on) => { for (const c of ['KeyD', 'KeyS']) window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: c, bubbles: true })); }, on);
await P.evaluate(() => { window.__bk.on = true; }); await sleep(2500); if (dir) await shot(P, path.join(dir, 'bulles-1.png'));
if (!argv.includes('--still')) await walk(true); await sleep(secs * 500); if (dir) await shot(P, path.join(dir, 'bulles-2.png')); await sleep(secs * 500); await walk(false);
const R = await P.evaluate(() => { window.__bk.on = false; const md = (a) => { const b = [...a].sort((x, y) => x - y); return b.length ? [Math.round(b[b.length >> 1]), Math.round(b[b.length - 1])] : [0, 0]; }; return { f: window.__bk.frames, L: Object.entries(window.__bk.by).map(([i, o]) => ({ i, n: o.n, dx: md(o.dx), dy: md(o.dy), cx: md(o.cx || []), off: o.off, tail: o.tail, w: o.w })) }; });
for (const o of R.L) { const far = Math.hypot(o.dx[1], o.dy[1]) > 40; if (far || o.off) bad++; console.log(`${far || o.off ? '✗' : '·'} habitant ${o.i} : ${o.n} images, hors de la bulle de ${o.dx.join('/')} px de côté, ${o.dy.join('/')} px en hauteur ; centre décalé de ${o.cx.join('/')} px${o.off ? ` ; affichée hors écran ${o.off} fois` : ''}${o.tail ? ` ; pointe ${o.tail}` : ''}`); if (o.w) console.log('    pire : ' + o.w.join(' ; ')); }
if (g.errors.length) console.log('erreurs de la page :\n  ' + g.errors.join('\n  '));
await g.close(); console.log(`${R.f} images, ${bad} bulle(s) décollée(s), fait en ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(bad || g.errors.length ? 2 : 0);
