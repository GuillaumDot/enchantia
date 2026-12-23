#!/usr/bin/env node
// tools/pw/rampart.mjs — Qui marche sur les remparts, dans une vraie partie (Chromium) : les pieds de chaque guetteur contre la pierre dessinée
// (rayon vertical), ce qui le traverse (mur, tour), ses à-coups (saut d'une image à l'autre), et des vues prises d'une caméra à part.
//   node tools/pw/rampart.mjs --at 40,52 --hour 10 --follow 40                   suit les rondes 40 s, image par image (rendu coupé : ~1 min)
//   node tools/pw/rampart.mjs --at 40,52 --hour 23 --out /tmp/cap --max 2        vues (out : des champs, in : du bourg, along : le long du chemin, wide : de loin, air : d'en haut)
//   node tools/pw/rampart.mjs --at 40,52 --hero                                  le héros monte par le premier escalier, fait 12 cases, redescend
// Options : --clear (ciel dégagé), --trace (chaque mesure hors seuil), --seed 7, --dpr 1, --size 844x480, --fast 6 (minutes de jeu jouées d'un coup avant de mesurer), --root <arbre>, --views out,in,along.
// Code de sortie 1 si un guetteur flotte ou s'enfonce de plus de 15 cm, marche dans la pierre, ou saute ; 2 si la page a une erreur.
import fs from 'fs';
import path from 'path';
import { openGame, tp, hour, sleep, shot, openEyes } from './lib.mjs';
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
if (argv.includes('--help')) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 9).join('\n')); process.exit(0); }
const at = opt('--at', '40,52').split(',').map(Number), H = +opt('--hour', 10), follow = +opt('--follow', 0), out = opt('--out'), max = +opt('--max', 2), fast = +opt('--fast', 6), hero = argv.includes('--hero'), [w, h] = opt('--size', out ? '844x480' : '320x200').split('x').map(Number);
const g = await openGame({ w, h, dpr: +opt('--dpr', 1), root: opt('--root') || undefined, seed: +opt('--seed', 7) }), P = g.page, T0 = Date.now(), lap = (t) => console.log(`[${((Date.now() - T0) / 1000).toFixed(0)} s] ${t}`);

await P.evaluate(async () => { // outils posés dans la page
  const T = await import('./vendor/three.module.min.js'), S = await import('./src/state.js'), C = await import('./src/sim_core.js'), W = await import('./src/ward.js'), a = window.__app;
  const key = (o) => { for (let q = o; q; q = q.parent) if (q.userData && q.userData.key) return String(q.userData.key).replace(/^batch_/, ''); return o.name || ''; }, STONE = /castle_wall|wall_wood|watchtower|castle_gate/;
  const rc = new T.Raycaster(), D = new T.Vector3(0, -1, 0), O = new T.Vector3(), R = window.__rp = { objs: [] };
  R.collect = () => { R.objs = []; for (const r of a.ctx.townObjs.values()) for (const o of [...r.pieces, ...r.groups]) if (o.visible !== false) o.traverse((q) => { if (q.isMesh && STONE.test(key(q))) { q.updateMatrixWorld(true); R.objs.push(q); } }); return R.objs.length; };
  R.up = () => (a.state.wd && a.state.wd.up) || {};
  R.mesh = (i) => a.ctx.entityMeshes.get(S.getNpc(a.state, i, {}).entityId);
  R.feet = (p) => { O.set(p.x, p.y + 1.2, p.z); rc.set(O, D); rc.far = 9; const q = rc.intersectObjects(R.objs, false)[0]; return q ? [+(q.distance - 1.2).toFixed(2), key(q.object)] : [null, '']; };
  R.through = (p) => { for (let k = 0; k < 4; k++) { const d = new T.Vector3(Math.cos(k * Math.PI / 2 + 0.4), 0, Math.sin(k * Math.PI / 2 + 0.4)); O.set(p.x + d.x * 0.9, p.y + 1.15, p.z + d.z * 0.9); d.negate(); rc.set(O, d); rc.far = 0.8; const e = rc.intersectObjects(R.objs, false)[0]; if (e && e.distance > 0.02) { O.set(p.x, p.y + 1.15, p.z); d.negate(); rc.set(O, d); rc.far = 0.16; const f = rc.intersectObjects(R.objs, false)[0]; if (f) return key(f.object); } } return ''; };
  R.follow = (sec) => new Promise((done) => { // une mesure par image ; les pieds une image sur six
    const M = new Map(), t0 = performance.now(); let lt = t0, f = 0; const rr = a.ctx.renderer, r0 = rr.render; rr.render = (sc) => sc.updateMatrixWorld();
    const tick = (t) => { const dt = Math.max(0.004, (t - lt) / 1000); lt = t; f++;
      const F = a.rpfx; if (F) for (const [m, q] of F.on) { if (!m.visible) continue; const p = m.position, e = M.get(q.i) || { n: 0, gap: 0, bad: 0, thr: '', jy: 0, v: 0, dist: 0, up: 0, lad: 0, anim: {}, ex: '' }; M.set(q.i, e); e.n++; if (!Number.isFinite(p.x + p.y + p.z + m.rotation.y)) { e.nan = (e.nan | 0) + 1; continue; }
        if (e.p && dt < 0.2) { const d = Math.hypot(p.x - e.p[0], p.z - e.p[2]); e.dist += d; if (d > Math.max(0.12, dt * 7)) e.jump = (e.jump || 0) + 1; const y = Math.abs(p.y - e.p[1]); if (y > Math.max(e.jy, 0)) { e.jy = +y.toFixed(3); } }
        e.p = [p.x, p.y, p.z]; const U = m.userData, nm = q.lad ? 'échelle' : U.anim || '?'; e.anim[nm] = (e.anim[nm] | 0) + 1; e.lad += q.lad ? 1 : 0; e.up += q.w && q.w.up && !q.lad ? 1 : 0;
        if (f % 6 === 0 && !q.lad) { const g = R.feet(p); if (g[0] !== null && !(U.lift > 4.5 && g[0] > 2)) { // (au-dessus de la trappe d'une tour : le rayon tombe à l'étage)
          const lim = q.w && q.w.up ? 0.32 : 0.15; if (Math.abs(g[0]) > Math.abs(e.gap)) { e.gap = g[0]; e.ex = `${g[1]} en ${(p.x / 2).toFixed(1)},${(p.z / 2).toFixed(1)}${q.w && q.w.up ? ' (marches)' : ''}`; } if (Math.abs(g[0]) > lim) { e.bad++; (e.tr || (e.tr = [])).push([+((t - t0) / 1000).toFixed(1), g[0], g[1], +U.lift.toFixed(2), q.k, q.hi, q.q.length, q.w ? [+q.w.h.toFixed(2), q.w.p ? q.w.p.k : 'sol', q.w.up ? 1 : 0, +Math.hypot(q.w.x - p.x, q.w.z - p.z).toFixed(2)] : 0]); } } const th = q.w && q.w.up ? '' : R.through(p); if (th) { e.thr = th; e.tn = (e.tn | 0) + 1; } } }
      if (t - t0 < sec * 1000) requestAnimationFrame(tick); else { rr.render = r0; done({ f, L: [...M].map(([i, e]) => ({ i, ...e, p: 0 })) }); } };
    requestAnimationFrame(tick); });
  R.play = (n, H, W0) => { const s = a.state; for (let k = 0; k < n; k++) { if (W0) s.weather = 0; C.simTick(s); s.minute = Math.round(H * 60) % 1440; } };
  R.stand = () => { const s = a.state, p = S.getNpc(s, s.playerIdx, {}); let b = null, bd = 1e9; for (const k in R.up()) { const n = S.getNpc(s, +k, {}), d = Math.hypot(n.gridX - p.gridX, n.gridY - p.gridY); if (d < bd) { bd = d; b = n; } } if (!b) return; for (let r = 3; r < 9; r++) for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (Math.max(Math.abs(x), Math.abs(y)) === r && !s.blocked(b.gridX + x, b.gridY + y)) { S.setNpc(s, s.playerIdx, { gridX: b.gridX + x, gridY: b.gridY + y }); return; } };
  // Vue du guetteur i par la caméra du jeu (lumière, brume et couleurs du jeu), tenue à côté de lui jusqu'à R.view.off().
  R.view = (i, kind) => { const x = a.ctx, m = R.mesh(i), u = R.up()[i]; if (!m || !u) return false; const t = W.placeById(u.p), p = m.position, l = Math.hypot(p.x - t.x * 2, p.z - t.y * 2) || 1, nx = (p.x - t.x * 2) / l, nz = (p.z - t.y * 2) / l;
    const q = { out: [nx * 8 - nz * 4, 1.2, nz * 8 + nx * 4], in: [-nx * 7 - nz * 4, 3, -nz * 7 + nx * 4], along: [-nx * 1.2 - nz * 6, 2.6, -nz * 1.2 + nx * 6], wide: [nx * 20 - nz * 10, 6, nz * 20 + nx * 10], air: [nx * 26, 24, nz * 26] }[kind], c = x.camera;
    delete c.updateMatrixWorld; const up = c.updateMatrixWorld.bind(c), k = kind === 'air' ? 1 : 0; const H = R.mesh(a.state.playerIdx); c.updateMatrixWorld = (f) => { if (H) H.visible = false; c.position.set(p.x + q[0], p.y + q[1], p.z + q[2]); c.lookAt(k ? t.x * 2 : p.x, p.y + 0.9, k ? t.y * 2 : p.z); up(f); };
    R.view.off = () => { delete c.updateMatrixWorld; }; return true; };
});
let bad = 0;
const say = (r) => { console.log(`${r.L.length} corps suivi(s), ${r.f} images`); for (const e of r.L) { const ko = e.nan || e.bad > 2 || (e.tn | 0) > 2 || e.jump || e.jy > 0.25; bad += ko ? 1 : 0; console.log(`${ko ? '✗' : '✓'} ${e.i} : ${e.nan ? `corps sans position (NaN) sur ${e.nan} images, ` : ''}${e.dist.toFixed(0)} m, pire écart des pieds ${e.gap} m sur ${e.ex}${e.bad ? ` (${e.bad} mesures hors seuil)` : ''}${e.thr ? `, traverse ${e.thr} ×${e.tn}` : ''}, saut ${e.jy} m en hauteur${e.jump ? `, ${e.jump} à-coups` : ''} ; ${Object.entries(e.anim).map(([k, n]) => `${k} ${(100 * n / e.n).toFixed(0)} %`).join(', ')}`); if (argv.includes('--trace')) for (const x of (e.tr || []).slice(0, 14)) console.log('     ' + JSON.stringify(x)); } };
try {
  await tp(P, ...at); await hour(P, H, 600); await P.evaluate(([n, H, c]) => window.__rp.play(n, H, c), [fast * 10, H, argv.includes('--clear')]); if (!hero) await P.evaluate(() => window.__rp.stand()); lap('à son poste');
  await P.waitForFunction(() => { const c = window.__app.ctx; return c.townObjs.size && ![...c.townObjs.values()].some((r) => r.solo && r.solo.length); }, null, { timeout: 90000, polling: 500 });
  await openEyes(P); await sleep(1500); lap(`${await P.evaluate(() => window.__rp.collect())} pièces de rempart`);
  if (hero) {
    const r = await P.evaluate(async () => { const V = await import('./src/ward_posts.js'), I = await import('./src/interact_ward.js'), S = await import('./src/state.js'), W = await import('./src/ward.js'), a = window.__app, s = a.state, p = S.getNpc(s, s.playerIdx, {}); let id = 0, bd = 1e9; for (const k in s.wd.P) { const t = W.placeById(+k), P = s.wd.P[k]; if (!t || !P.ups.length) continue; const d = Math.hypot(t.x - p.gridX, t.y - p.gridY); if (d < bd) { bd = d; id = +k; } }
      const P = V.postsOf(s, id), q = P.ups[0]; (s.wd.perm || (s.wd.perm = {}))[id] = s.day; S.setNpc(s, s.playerIdx, { gridX: q.x, gridY: q.y }); await new Promise((r) => setTimeout(r, 1500)); const it = I.findWardAction(s, S.getNpc(s, s.playerIdx, {})), f = window.__rp.follow(26), u = I.useWard(s, s.playerIdx, it); window.__up = [u.text];
      setTimeout(() => { let k = 0; const go = setInterval(() => { const U = s.wd.up[s.playerIdx]; if (!U || k++ > 12) return clearInterval(go); const o = P.M.pos[P.M.nx[P.M.to[U.k] ?? U.k]], n = S.getNpc(s, s.playerIdx, {}); if (o && !s.blocked(o.cx, o.cy, s.playerIdx)) S.setNpc(s, s.playerIdx, { gridX: o.cx, gridY: o.cy }); }, 700); }, 7000);
      setTimeout(() => { const n = S.getNpc(s, s.playerIdx, {}); window.__up.push(I.findWardAction(s, n).text); const d = I.useWard(s, s.playerIdx, { sub: 'top' }, 'w_down'); window.__up.push(d.text); }, 18000);
      const z = await f; z.L = z.L.filter((e) => e.i === s.playerIdx); return z; });
    say(r); console.log((await P.evaluate(() => window.__up)).join(' | '));
  }
  if (follow) { say(await P.evaluate((n) => window.__rp.follow(n), follow)); lap('suivi'); }
  if (out) { fs.mkdirSync(out, { recursive: true }); await P.addStyleTag({ content: 'body *:not(canvas):not(:has(canvas)) { visibility: hidden !important }' }); await P.evaluate(() => { const g = window.__app.ctx.renderer.domElement; for (const c of document.querySelectorAll('canvas')) if (c !== g) c.style.visibility = 'hidden'; }); for (const i of (await P.evaluate(() => Object.keys(window.__rp.up()).filter((k) => { const m = window.__rp.mesh(+k); return m && m.visible; }))).slice(0, max)) for (const k of opt('--views', 'out,in,along').split(',')) { if (await P.evaluate(([i, k]) => window.__rp.view(+i, k), [i, k])) { await sleep(1800); const f = path.join(out, `garde${i}_${k}.png`); await shot(P, f); console.log(f); } } await P.evaluate(() => window.__rp.view.off && window.__rp.view.off()); lap('vues'); }
} finally { if (g.errors.length) console.log('erreurs de la page :\n  ' + g.errors.slice(0, 6).join('\n  ')); await g.close(); }
process.exit(g.errors.length ? 2 : bad ? 1 : 0);
