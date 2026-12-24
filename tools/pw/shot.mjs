#!/usr/bin/env node
// tools/pw/shot.mjs — Captures du jeu en une commande (Chromium swiftshader, page.route, graine figée).
//   node tools/pw/shot.mjs out.png --at 40,52 --hour 12 --wait 20        place de Brumeval à midi
//   node tools/pw/shot.mjs out.png --win character --size 844x390 --dpr 2  fenêtre Fiche, pour l'user (DPR 2)
//   node tools/pw/shot.mjs --steps plan.json                              scénario : [{ "at": [x, y], "hour": 18, "wait": 15,
//        "eval": "app.ctx.zoom = 3", "win": "map", "shot": "a.png" }, …] (les étapes s'enchaînent dans la même partie)
// Options : --root <arbre> (worktree de main pour un avant/après), --seed 7, --wait s après téléport (défaut 18 : le monde se
// recharge), --eval "js" (app, s, ctx connus), --zoom n (molette, + = dézoom), --night (minuit tenu),
// --thin 0.4 (la partie tourne à cette netteté, 5 à 10 fois plus vite ; les captures restent nettes). Erreurs de la page affichées.
// Lieux graine 7 : Brumeval 40,52 ; Gué-du-Moulin -3,103 ; Port-aux-Saules 144,96 ; ponts du Fleuve commun 95,-30 et -67,-32 ; colline -52,14. Les bourgs changent
// avec la graine : node tools/map.mjs find --seed N.
import fs from 'fs';
import { openGame, tp, hour, run, shot, sleep, openEyes } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const [w, h] = opt('--size', '844x390').split('x').map(Number);
let steps;
if (opt('--steps')) steps = JSON.parse(fs.readFileSync(opt('--steps'), 'utf8'));
else {
  const out = argv.find((a, i) => !a.startsWith('--') && (i === 0 || !argv[i - 1].startsWith('--')));
  if (!out) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 10).join('\n')); process.exit(1); }
  steps = [{ at: opt('--at') && opt('--at').split(',').map(Number), hour: opt('--hour') != null ? +opt('--hour') : argv.includes('--night') ? 0 : null, wait: +opt('--wait', opt('--at') ? 18 : 6), eval: opt('--eval'), win: opt('--win'), zoom: opt('--zoom') && +opt('--zoom'), shot: out }];
}
const t0 = Date.now(), g = await openGame({ w, h, dpr: +opt('--dpr', 1), root: opt('--root') || undefined, seed: +opt('--seed', 7), thin: +opt('--thin', 0) || undefined });
try {
  for (const st of steps) {
    if (st.at) await tp(g.page, st.at[0], st.at[1]);
    if (st.hour != null) await hour(g.page, st.hour, (st.wait || 0) + 60);
    if (st.zoom) for (let i = 0; i < Math.abs(st.zoom); i++) { await g.page.mouse.move(w / 2, h / 2); await g.page.mouse.wheel(0, st.zoom > 0 ? 400 : -400); await sleep(400); }
    if (st.wait) await sleep(st.wait * 1000);
    await openEyes(g.page); // un sommeil pendant l'attente referme les yeux
    if (st.eval) console.log('eval :', JSON.stringify(await run(g.page, st.eval)));
    if (st.win) { await g.page.evaluate((k) => import('./src/ui_menus.js').then((m) => m.openWindow(window.__app, k)), st.win); await sleep(1500); }
    if (st.shot) console.log('capture : ' + await shot(g.page, st.shot));
  }
} finally {
  if (g.errors.length) console.log('erreurs de la page :\n  ' + g.errors.join('\n  '));
  await g.close();
}
console.log(`fait en ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(g.errors.length ? 2 : 0);
