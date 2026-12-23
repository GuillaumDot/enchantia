#!/usr/bin/env node
// tools/pw/hud.mjs — Captures de l'interface en jeu, dans une seule partie (Chromium), pour juger l'épure avant/après :
//   explore  : héros au calme dans un bourg (HUD d'exploration, bouton du contexte)
//   combat   : tour du héros face à un brigand au contact (arc des gestes)
//   doigt    : le doigt posé sur la garde (ses points d'action battent)
//   case     : une case du sol visée (trajet, « Avancer », ce qu'il restera)
//   voix     : le bouton de la voix pressé (intimider, raisonner, narguer, céder)
//   viser    : appui long sur le brigand (silhouette des zones du corps)
//   plus     : le volet de tous les gestes, s'il existe
//   loin     : le brigand recule à cinq cases (« Aller frapper »), puis presque plus de points (loin2 : « S'approcher »)
//   autre    : le tour du brigand
//   node tools/pw/hud.mjs /tmp/apres                 écrit /tmp/apres_explore.png, _combat.png, …
//   node tools/pw/hud.mjs /tmp/avant --root /tmp/base   même chose sur un autre arbre (git worktree add /tmp/base origin/main)
// Options : --dpr 2 (pour l'user), --size 844x390 (iPhone en paysage), --seed 7, --at x,y (case du combat, défaut 36,55 à Brumeval),
// --only 'combat|voix' (étapes gardées ; le monde n'est dessiné que pour les captures), --safe 50,21 (marges de l'iPhone à encoche : côtés, bas), --nodraw (rien du monde n'est dessiné,
// l'interface seule : quelques minutes de moins ; les boutons et leurs chiffres sont les vrais). Les boutons sont pressés au vrai toucher (page.touchscreen), comme sur le téléphone.
import fs from 'fs';
import { openGame, tp, hour, run, shot, sleep, openEyes, cover } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const out = argv.find((a, i) => !a.startsWith('--') && (i === 0 || !argv[i - 1].startsWith('--')));
if (!out) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 12).join('\n')); process.exit(1); }
const [w, h] = opt('--size', '844x390').split('x').map(Number), at = opt('--at', '36,55').split(',').map(Number), only = new RegExp(opt('--only', '.'));
const g = await openGame({ w, h, dpr: +opt('--dpr', 1), root: opt('--root') || undefined, seed: +opt('--seed', 7), init: argv.includes('--nodraw') ? () => { for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = () => {}; } : undefined }), { page } = g, t0 = Date.now();
const still = (v) => page.evaluate((v) => { window.__still = v; return v ? 0 : new Promise((r) => { let n = 3; const f = () => (--n ? requestAnimationFrame(f) : r()); requestAnimationFrame(f); }); }, v); // entre deux captures, le monde vit sans être dessiné
const snap = async (k) => { if (!only.test(k)) return; await still(false); const c = await cover(page); console.log(`capture : ${await shot(page, `${out}_${k}.png`)}   interface ${c.all} % de l'écran, ${c.mid} % du centre`); await still(true); };
const btn = (re) => page.evaluate((src) => { const r = new RegExp(src); for (const b of document.querySelectorAll('#hud button, .anat button, .vx button')) { const q = b.getBoundingClientRect(); if (q.width && r.test((b.textContent || '') + ' ' + b.className + ' ' + (b.getAttribute('aria-label') || ''))) return [q.left + q.width / 2, q.top + q.height / 2]; } return null; }, re.source);
const tapBtn = async (re) => { const q = await btn(re); if (q) await page.touchscreen.tap(q[0], q[1]); return !!q; };
const [sx, sb] = opt('--safe', '0,0').split(',').map(Number); if (sx || sb) await page.addStyleTag({ content: `:root { --sal: ${sx}px !important; --sar: ${sx}px !important; --sab: ${sb}px !important; }` });
const cdp = await page.context().newCDPSession(page), finger = (type, q) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: q ? [{ x: q[0], y: q[1] }] : [] });
const myTurn = () => run(page, "import('./src/combat_flow.js').then((F) => !!(s.combat && F.myTurn(app) && app.cflow && app.cflow.phase === 'play' && !app.cflow.queue && !app.cflow.todo))");
try {
  await tp(page, at[0], at[1]); await hour(page, 11, 80); await sleep(18000); await openEyes(page);
  await snap('explore');
  await page.evaluate(() => { const G = WebGL2RenderingContext.prototype; for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const f = G[k]; G[k] = function (...a) { if (!window.__still) return f.apply(this, a); }; } }); await still(true);
  await page.evaluate(fs.readFileSync(new URL('../lib/fight_page.js', import.meta.url), 'utf8'));
  await run(page, 'window.__fightKit.setup({ pace: 0.3 })');
  const foe = await run(page, `Promise.all(['state', 'combat', 'data_world'].map((m) => import('./src/' + m + '.js'))).then(([S, C, D]) => { const FL = D.MATH_CAPS.FLAGS, p = S.getNpc(s, s.playerIdx, {});
    const f = S.dispatchIntent(s, { type: 'spawn', npc: { gridX: p.gridX + 1, gridY: p.gridY, faction: 3, bitFlags: FL.HOSTILE, hp: 60, maxHp: 60, level: 3, ageLife: 3 } });
    const e = s.ext[f] || (s.ext[f] = { perks: [], traits: [], inv: {}, gear: {}, spells: {}, points: 0 }); e.gear = Object.assign(e.gear || {}, { weapon: 'dagger_iron' }); e.role = 'bandit';
    window.__fight.foe = f; C.enterCombat(s, s.playerIdx); app.ctx.needsResync = true; return f; })`);
  console.log('brigand :', foe);
  for (let k = 0; k < 120 && !(await myTurn()); k++) await sleep(500); // les autres jouent d'abord (rythme du combat)
  await sleep(2500); await snap('combat');
  if (only.test('doigt')) { const q = await btn(/th-s.*(Parade|Garde|Vigilance|Esquive|Blocage)|(Parade|Garde|Vigilance|Esquive|Blocage).*th-s/); if (q) { await finger('touchStart', q); await sleep(700); await snap('doigt'); await finger('touchCancel'); await sleep(300); } }
  const ground = (dx, dy) => run(page, `import('./src/loco.js').then((L) => { return import('./src/state.js').then((T) => { const n = T.getNpc(s, s.playerIdx, {}), x = (n.gridX + ${dx}) * 2, z = (n.gridY + ${dy}) * 2, c = ctx.canvas.getBoundingClientRect(), v = ctx.camera.position.clone().set(x, L.groundSmooth(ctx.hmap, x, z), z).project(ctx.camera); return [c.left + (v.x * 0.5 + 0.5) * c.width, c.top + (-v.y * 0.5 + 0.5) * c.height]; }); })`);
  if (only.test('case')) { let q = null; for (const [dx, dy] of [[-2, 2], [-3, 0], [0, 3], [-2, -2]]) { q = await ground(dx, dy); if (q[0] > 60 && q[0] < w - 330 && q[1] > 90 && q[1] < h - 70) break; } await page.touchscreen.tap(q[0], q[1]); await sleep(1200); await snap('case'); await tapBtn(/Annuler/); await sleep(500); }
  if (await tapBtn(/Parler|Voix|Intimider|Raisonner|Narguer|Céder/)) { await sleep(600); if (!(await btn(/Narguer|Raisonner|Céder/))) { await tapBtn(/Parler|Voix|Intimider/); await sleep(600); } }
  await snap('voix');
  await page.touchscreen.tap(w * 0.45, h * 0.2); await sleep(2000);
  const P = JSON.parse(await run(page, 'window.__fightKit.pts()'));
  if (P.foe) { await finger('touchStart', P.foe); await sleep(800); await finger('touchEnd'); await sleep(800); }
  await snap('viser');
  await page.touchscreen.tap(8, h - 8); await sleep(400);
  if (await tapBtn(/Tous les gestes|Plus/)) { await sleep(700); await snap('plus'); await page.touchscreen.tap(w * 0.4, h * 0.35); await sleep(400); await tapBtn(/Annuler/); await sleep(400); }
  if (only.test('loin')) {
    const away = (ap) => run(page, `import('./src/state.js').then((S) => { const p = S.getNpc(s, s.playerIdx, {}), f = window.__fight.foe; for (const [dx, dy] of [[5, 0], [-5, 0], [0, 5], [0, -5], [4, 4], [-4, 4]]) if (!s.blocked(p.gridX + dx, p.gridY + dy, f)) { S.setNpc(s, f, { gridX: p.gridX + dx, gridY: p.gridY + dy }); break; } const cb = s.combat; cb.ap[cb.slots.indexOf(s.playerIdx)] = ${ap}; app.ctx.needsResync = true; })`);
    await away(10); await sleep(1500); await snap('loin'); await away(4); await sleep(1500); await snap('loin2');
  }
  if (only.test('autre')) { await tapBtn(/Finir le tour/); await sleep(1200); await snap('autre'); }
} finally {
  if (g.errors.length) console.log('erreurs de la page :\n  ' + [...new Set(g.errors)].join('\n  '));
  await g.close();
}
console.log(`fait en ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(g.errors.length ? 2 : 0);
