#!/usr/bin/env node
// tools/pw/barks.mjs — Les paroles dites hors dialogue sont-elles collées à celui qui parle ? Une vraie partie, au milieu des gens : chacun dit
// quelque chose, le héros marche, et à chaque image dessinée on mesure l'écart entre le bas de la bulle et la tête, telle qu'elle est à l'écran.
//   node tools/pw/barks.mjs                          place de Brumeval, 11 h, 12 s
//   node tools/pw/barks.mjs --shot /tmp/cap --dpr 2  une capture (héros arrêté) et une en marche
//   node tools/pw/barks.mjs --fight                  en plein combat, un brigand visé du doigt : les paroles passent-elles sous la bulle d'aperçu,
//                                                    l'ordre de jeu, les portraits ou le journal ? La bulle d'aperçu et le marqueur tiennent-ils sur lui ?
// Sortie : par habitant, l'écart de côté et en hauteur (px, médiane et pire), les images où elle est à côté de la tête, celles où elle passe sous un bouton ou un portrait. Code 2 si une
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
      o.dx.push(Math.max(r.left - p[0], 0, p[0] - r.right)); o.dy.push(Math.max(r.top - p[1], 0, p[1] - r.bottom)); const dd = Math.hypot(o.dx[o.dx.length - 1], o.dy[o.dy.length - 1]); if (dd > (o.w ? o.w[0] : 40)) o.w = [Math.round(dd), M.frames, 'tête ' + p.map((v) => v.toFixed(1)), 'retenue ' + [q.hx, q.hy, q.hr].map((v) => +(v || 0).toFixed(1)), 'bulle ' + [r.left, r.top, r.right, r.bottom].map(Math.round), q.side, q.d.style.opacity, a.ctx.entityMeshes.get(k + 1) === q.mesh ? '' : 'autre corps', m0(q.mesh)]; o.cx = (o.cx || []); o.cx.push(Math.abs((r.left + r.right) / 2 - p[0])); const t = q.d.querySelector('.bk-l'); if (t && q.side && q.side !== 'up') o.tail++; if (+q.d.style.opacity > 0.5 && B.stepBarks.hud(b, 0).some((x) => Math.min(r.right, x.x + x.bw / 2) - Math.max(r.left, x.x - x.bw / 2) > 3 && Math.min(r.bottom, x.y) - Math.max(r.top, x.y - x.bh) > 3)) o.hud = (o.hud || 0) + 1; } };
  const tick = () => { if (M.on) look(); raf(tick); }; const old = a.ctx.renderer.render.bind(a.ctx.renderer); void old; raf(tick);
});
if (argv.includes('--fight')) { // le combat : brigand au contact, à mon tour, visé d'un vrai toucher ; lui et les gens autour parlent pendant ce temps
  await P.evaluate(fs.readFileSync(new URL('../lib/fight_page.js', import.meta.url), 'utf8'));
  await P.evaluate(async () => {
    await window.__fightKit.setup({ pace: 0.3 }); const [S, C, D] = await Promise.all(['state', 'combat', 'data_world'].map((m) => import('./src/' + m + '.js'))), app = window.__app, s = app.state, p = S.getNpc(s, s.playerIdx, {}), FL = D.MATH_CAPS.FLAGS;
    const f = S.dispatchIntent(s, { type: 'spawn', npc: { gridX: p.gridX - 1, gridY: p.gridY, faction: 3, bitFlags: FL.HOSTILE, hp: 60, maxHp: 60, level: 3, ageLife: 3 } }), e = s.ext[f] || (s.ext[f] = { perks: [], traits: [], inv: {}, gear: {}, spells: {}, points: 0 });
    e.gear = Object.assign(e.gear || {}, { weapon: 'dagger_iron' }); e.role = 'bandit'; window.__fight.foe = f; C.enterCombat(s, s.playerIdx); app.ctx.needsResync = true;
  });
  const mine = () => P.evaluate(() => import('./src/combat_flow.js').then((F) => { const a = window.__app; return !!(a.state.combat && F.myTurn(a) && a.cflow && a.cflow.phase === 'play' && !a.cflow.queue && !a.cflow.todo); }));
  for (let k = 0; k < 120 && !(await mine()); k++) await sleep(500);
  const aimed = () => P.evaluate(() => { const q = window.__app.hud.pending; return !!(q && q.key === 'n' + window.__fight.foe && document.querySelector('.cbt-aim.on')); }); await sleep(4000); // la caméra se pose
  for (let k = 0; k < 5 && !(await aimed()); k++) { const K = JSON.parse(await P.evaluate(() => window.__fightKit.pts())); if (K.foe) await P.touchscreen.tap(K.foe[0], K.foe[1]); await sleep(900); if (argv.includes('--verbose')) console.log(`touché ${K.foe}, à moi ${K.turn}, visé ${await aimed()}, ` + await P.evaluate(() => { const a = window.__app; return JSON.stringify([a.hud.pending, !!(a.anat && a.anat.root), a.cflow && [a.cflow.phase, a.cflow.aim, a.cflow.target], a.state.combat && a.state.combat.ap.slice(0, 2)]); })); } const R = await P.evaluate((ms) => new Promise((done) => import('./src/npc_barks.js').then((B) => import('./src/ui_plate.js').then((U) => import('./vendor/three.module.min.js').then((T) => {
    const a = window.__app, s = a.state, V = new T.Vector3(), o = { n: 0, seen: 0, on: {}, aim: [], ring: a.ia && a.ia.mk ? 0 : -1, foe: 0 }, t0 = performance.now(), hits = (r, q) => Math.min(r.right, q.right) - Math.max(r.left, q.left) > 2 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 2;
    const say = (i, l) => { const m = a.ctx.entityMeshes.get(i + 1); if (m && m.visible) B.showBark(a.ctx.barks, m, l, i === window.__fight.foe, 0, B.showBark.HEARD); };
    const f = () => { const b = a.ctx.barks, foe = window.__fight.foe; o.n++; if (o.n % 40 === 1) { say(foe, 'Ta bourse, ou je te saigne !'); for (const m of a.ctx.entityMeshes.values()) { const i = m.userData.entityId - 1; if (i >= 0 && i !== foe && i !== s.playerIdx && !m.userData.beast && b.slots.some((q) => q.life <= 0)) say(i, 'À la garde ! On se bat sur la place !'); } }
      const H = [['aperçu', '.cbt-aim.on'], ['ordre de jeu', '.cbt-init'], ['journal', '.cbt-l'], ['portrait', '.pp-face'], ['barres', '.pp-hp']].flatMap(([k, q]) => [...document.querySelectorAll('#hud ' + q)].map((e) => [k, e.getBoundingClientRect()])).filter((x) => x[1].width);
      for (const q of b.slots) { if (q.life <= 0 || q.d.style.display === 'none' || +q.d.style.opacity < 0.3) continue; const r = q.t.getBoundingClientRect(); if (!r.width || r.right < 0 || r.left > innerWidth || r.bottom < 0 || r.top > innerHeight) continue; o.seen++; if (q.idx === foe) o.foe++; for (const [k, x] of H) if (hits(r, x)) o.on[k] = (o.on[k] || 0) + 1; }
      const m = a.ctx.entityMeshes.get(foe + 1), A = document.querySelector('.cbt-aim.on'); if (m && A) { const h = U.plateOf.head(m, {}); V.set(h.x, h.y, h.z).project(a.ctx.camera); const r = A.getBoundingClientRect(), x = (V.x * 0.5 + 0.5) * innerWidth, y = (-V.y * 0.5 + 0.5) * innerHeight; o.aim.push(Math.round(Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)))); }
      if (o.ring >= 0 && a.ia.mk.ring.visible) o.ring++; if (performance.now() - t0 < ms) requestAnimationFrame(f); else done(o); }; requestAnimationFrame(f);
  })))), secs * 1000);
  if (dir) await shot(P, path.join(dir, 'bulles-combat.png')); const over = Object.entries(R.on), L = R.aim.slice().sort((x, y) => x - y);
  console.log(`${over.length ? '✗' : '·'} combat : ${R.n} images, ${R.seen} paroles lues (${R.foe} du brigand)${over.length ? ', par-dessus : ' + over.map(([k, n]) => `${k} ${n} fois` ).join(', ') : ', aucune sur l\'interface'} ; bulle d'aperçu à ${L.length ? L[L.length >> 1] + '/' + L[L.length - 1] : '-'} px de sa tête (médiane/pire, ${L.length} images) ; marqueur d'exploration allumé ${Math.max(0, R.ring)} fois`);
  if (g.errors.length) console.log('erreurs de la page :\n  ' + g.errors.join('\n  ')); await g.close(); console.log(`fait en ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(over.length || g.errors.length ? 2 : 0);
}
const walk = (on) => P.evaluate((on) => { for (const c of ['KeyD', 'KeyS']) window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: c, bubbles: true })); }, on);
await P.evaluate(() => { window.__bk.on = true; }); await sleep(2500); if (dir) await shot(P, path.join(dir, 'bulles-1.png'));
if (!argv.includes('--still')) await walk(true); await sleep(secs * 500); if (dir) await shot(P, path.join(dir, 'bulles-2.png')); await sleep(secs * 500); await walk(false);
const R = await P.evaluate(() => { window.__bk.on = false; const md = (a) => { const b = [...a].sort((x, y) => x - y); return b.length ? [Math.round(b[b.length >> 1]), Math.round(b[b.length - 1])] : [0, 0]; }; return { f: window.__bk.frames, L: Object.entries(window.__bk.by).map(([i, o]) => ({ i, n: o.n, dx: md(o.dx), dy: md(o.dy), cx: md(o.cx || []), off: o.off, tail: o.tail, hud: o.hud | 0, w: o.w })) }; });
for (const o of R.L) { const far = Math.hypot(o.dx[1], o.dy[1]) > 40; if (far || o.off) bad++; console.log(`${far || o.off ? '✗' : '·'} habitant ${o.i} : ${o.n} images, hors de la bulle de ${o.dx.join('/')} px de côté, ${o.dy.join('/')} px en hauteur ; centre décalé de ${o.cx.join('/')} px${o.off ? ` ; affichée hors écran ${o.off} fois` : ''}${o.tail ? ` ; à côté de la tête ${o.tail}` : ''}${o.hud ? ` ; sous l'interface ${o.hud} fois` : ''}`); if (o.w) console.log('    pire : ' + o.w.join(' ; ')); }
if (g.errors.length) console.log('erreurs de la page :\n  ' + g.errors.join('\n  '));
await g.close(); console.log(`${R.f} images, ${bad} bulle(s) décollée(s), fait en ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(bad || g.errors.length ? 2 : 0);
