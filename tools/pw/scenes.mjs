#!/usr/bin/env node
// tools/pw/scenes.mjs — Captures des scènes de la caméra dans une vraie partie (Chromium), déclenchées par le jeu lui-même :
//   arrivee   : il arrive aux portes de Brumeval (lieu remis à découvrir)     contrechamp : on lui pose une question, la caméra passe sur lui
//   calme     : téléphone posé (dernier toucher vieux de 40 s), 1er et 2e plan   panorama : un point remarquable vu de près
//   victoire  : le dernier ennemi tombe (tour), puis le vainqueur debout         mort : la grue au-dessus du héros
//   --trace : l'état du combat pendant « victoire »
//   node tools/pw/scenes.mjs /tmp/sc              écrit /tmp/sc_arrivee.png, _contrechamp.png, _calme.png, _calme2.png…
// Options : --only 'arrivee|calme', --dpr 2 (pour l'user : la partie reste à 1, la photo seule est fine), --site x,y (combat), --size 844x390, --hour 17, --seed 7, --root <arbre>.
// Sous swiftshader une seconde de caméra en dure 5 à 10 : on attend l'état du réalisateur (ctx.cine.kind, t), pas une durée.
import fs from 'fs';
import { openGame, tp, hour, run, shot as photo, sleep, openEyes } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const out = argv.find((a, i) => !a.startsWith('--') && (i === 0 || !argv[i - 1].startsWith('--')));
if (!out) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 10).join('\n')); process.exit(1); }
const [w, h] = opt('--size', '844x390').split('x').map(Number), only = new RegExp(opt('--only', '.'));
const dpr = +opt('--dpr', 1), g = await openGame({ w, h, scenes: true, dpr, root: opt('--root') || undefined, seed: +opt('--seed', 7) }), { page } = g, t0 = Date.now(), miss = [];
const state = () => run(page, "JSON.stringify((({ on, kind, mode, t, life, title }) => ({ on, kind, mode, t: +t.toFixed(1), life, title }))(app.ctx.cine || { t: 0 }))");
const until = async (js, sec = 90) => { for (const end = Date.now() + sec * 1000; Date.now() < end; await sleep(250)) if (await run(page, js)) return true; return false; };
const scale = (k) => run(page, `(app.ctx.basePR = ${k}, app.ctx.perf.apply(${k > 1 ? 1 : 'app.ctx.perf.scale || 1'}), app.ctx.frame)`);
const shot = async (pg, file) => { // la partie se joue à DPR 1 ; la finesse ne sert qu'à l'instant de la photo (3 images), sinon chaque scène dure quatre fois plus
  if (dpr < 2) return photo(pg, file); const f = await scale(dpr); await until(`app.ctx.frame > ${f + 2}`, 40); const r = await photo(pg, file); await scale(1); return r; };
const kind = (k, t = 1.5, sec = 90) => until(`!!(app.ctx.cine && app.ctx.cine.on && (app.ctx.cine.kind === '${k}' || app.ctx.cine.beat === '${k}') && app.ctx.cine.t > ${t})`, sec);
const snap = async (name, k, t, sec) => { if (await kind(k, t, sec)) console.log('capture : ' + await shot(page, `${out}_${name}.png`), await state()); else { miss.push(name); console.log(`pas atteint : ${name} (${k})`, await state()); } };
const quiet = "(() => { const c = app.ctx.cine; if (c) c.on = false; app.touchT = performance.now(); return 1; })()"; // rend la vue de jeu
const hold = () => run(page, "(clearInterval(window.__touch), app.touchT = performance.now(), window.__touch = setInterval(() => { app.touchT = performance.now(); }, 2000), 1)"); // l'écran est tenu, sauf pour la scène « calme »
const SCN = {
  async arrivee() {
    await run(page, "import('./src/repute.js').then((R) => { s.settings.vu = R.PLACES.map((p) => p.id); const t = R.PLACES.find((p) => p.name === 'Brumeval') || R.PLACES[0], k = Math.ceil((t.r + 5) / Math.SQRT2); window.__pl = [t.x + k, t.y + k, t.id]; return 1; })");
    const [x, y] = await run(page, 'window.__pl'); await tp(page, x, y); await sleep(20000); await openEyes(page);
    await run(page, '(s.settings.vu = s.settings.vu.filter((i) => i !== window.__pl[2]), 1)'); await page.keyboard.down('ArrowUp'); await until('app.ctx.cine && app.ctx.cine.on', 40); await page.keyboard.up('ArrowUp'); // il marche vers les portes, touche tenue
    console.log('départ :', await state(), await run(page, "JSON.stringify([app.ctx.cine.title, app.ctx.cine.sub])"));
    await snap('arrivee', 'arrivee', 3.4);
  },
  async panorama() { await run(page, quiet); await run(page, "(s.events.push({ t: 'mark', k: 1, x: 40, y: 52, n: 1 }), 1)"); await snap('panorama', 'pano', 4); },
  async contrechamp() {
    await tp(page, 36, 55); await sleep(20000); await openEyes(page);
    console.log(await run(page, "Promise.all(['state', 'ui_dialog', 'npc_look'].map((m) => import('./src/' + m + '.js'))).then(([ST, UD, LK]) => { const me = s.playerIdx, p = ST.getNpc(s, me, {}); let best = -1, bd = 1e9; for (let i = 0; i < s.npcCount; i++) { const n = ST.getNpc(s, i, {}); if (i === me || !(n.bitFlags & 1) || n.bitFlags & 6402 || (n.ageLife & 7) < 3 || n.faction !== 1 || (s.ext[i] || {}).follow) continue; const d = Math.abs(n.gridX - p.gridX) + Math.abs(n.gridY - p.gridY); if (d < bd) { bd = d; best = i; } } ST.setNpc(s, best, { gridX: p.gridX + 1, gridY: p.gridY }); app.acc = -1e6; UD.openDialog(app, best); return app.dlg.full; })"));
    await until("app.dlg && app.dlg.shown >= app.dlg.full.length", 60); await snap('contrechamp', 'ecoute', 1.6, 150); await run(page, "import('./src/ui_dialog.js').then((m) => (m.closeDialog || m.closeDlg || (() => 0))(app))"); await run(page, '(app.acc = 0, 1)');
  },
  async calme() {
    await tp(page, 41, 58); await sleep(18000); await openEyes(page); await run(page, '(clearInterval(window.__touch), app.touchT = performance.now() - 40000, 1)');
    await until("app.ctx.cine && app.ctx.cine.sc && app.ctx.cine.sc.calm && app.ctx.cine.t > 5", 120); console.log('capture : ' + await shot(page, out + '_calme.png'), await state()); await run(page, '(app.ctx.cine.t = 99, 1)'); // plan suivant tout de suite
    await until("app.ctx.cine.calmN > 0 && app.ctx.cine.t > 6", 150); console.log('capture : ' + await shot(page, out + '_calme2.png'), await state());
    await page.touchscreen.tap(w / 2, h / 2); await sleep(1500); console.log('après un toucher :', await state(), 'ordre de marche :', await run(page, '!!app.move')); await hold();
  },
  async victoire() {
    await tp(page, ...opt('--site', '36,98').split(',').map(Number)); await hour(page, 11, 90); await sleep(18000); await openEyes(page);
    await page.evaluate(fs.readFileSync(new URL('../lib/fight_page.js', import.meta.url), 'utf8')); await run(page, 'window.__fightKit.setup({ pace: 0.3 })');
    await run(page, `Promise.all(['state', 'combat', 'data_world'].map((m) => import('./src/' + m + '.js'))).then(([S, C, D]) => { const FL = D.MATH_CAPS.FLAGS, p = S.getNpc(s, s.playerIdx, {}); s.rng = () => 0.02;
      const f = S.dispatchIntent(s, { type: 'spawn', npc: { gridX: p.gridX + 1, gridY: p.gridY, faction: 3, bitFlags: FL.HOSTILE, hp: 1, maxHp: 60, level: 1, ageLife: 3 } }); window.__fight.foe = f; app.ctx.needsResync = true; setTimeout(() => C.enterCombat(s, s.playerIdx), 1500); return f; })`);
    console.log('combat :', await until('!!s.combat', 60)); run(page, "(async () => { const F = await import('./src/combat_flow.js'); for (const t = Date.now(); s.combat && Date.now() - t < 170000; await new Promise((r) => setTimeout(r, 400))) if (F.myTurn(app) && app.cflow && app.cflow.phase === 'play' && !app.cflow.queue && !app.cflow.todo) F.combatApproach(app, window.__fight.foe, { kind: 'attack', targetIdx: window.__fight.foe, part: 1 }); return 1; })()").catch((e) => console.log('jeu :', String(e).slice(0, 160)));
    if (argv.includes('--trace')) for (let k = 0; k < 20; k++) { console.log(await state(), await run(page, "JSON.stringify([!!s.combat, window.__fight.last.slice(-2), app.cflow && app.cflow.phase, app.slow])")); await sleep(3000); }
    await snap('dernier', 'orbite', 0.9, 150); await until('!(app.ctx.cine && app.ctx.cine.on)', 60); console.log('fin du tour :', await until("!s.combat || (((T) => (T.fin.hidden ? T.main : T.fin).click())(app.hud.th), 0)", 60)); // le vrai bouton
    await snap('victoire', 'vainqueur', 1.2, 120);
  },
  async mort() {
    await run(page, quiet); await run(page, "import('./src/state.js').then((S) => { const i = s.playerIdx, n = S.getNpc(s, i, {}); S.setNpc(s, i, { hp: 0, bitFlags: (n.bitFlags & ~1) | 2 }); s.events.push({ t: 'death', idx: i, by: -1, tick: s.tick }); return 1; })");
    await run(page, "(document.head.insertAdjacentHTML('beforeend', '<style id=__dy>.dy{visibility:hidden!important}</style>'), 1)"); // l'écran de succession attend 2,4 s d'horloge : ici, le temps de la grue
    await snap('mort', 'gisant', 1.6, 90); await run(page, "(document.getElementById('__dy').remove(), 1)"); await sleep(9000); console.log('capture : ' + await shot(page, out + '_mort2.png'), await state());
  }
};
try {
  if (dpr > 1) await scale(1);
  await hold();
  await hour(page, +opt('--hour', 17), 90);
  for (const k of Object.keys(SCN)) if (only.test(k)) await SCN[k]();
} finally {
  if (g.errors.length) console.log('erreurs de la page :\n  ' + [...new Set(g.errors)].join('\n  '));
  await g.close();
}
console.log(`fait en ${((Date.now() - t0) / 1000).toFixed(0)} s${miss.length ? ' ; pas atteint : ' + miss.join(', ') : ''}`);
process.exit(g.errors.length || miss.length ? 2 : 0);
