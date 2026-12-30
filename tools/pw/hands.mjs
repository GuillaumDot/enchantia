#!/usr/bin/env node
// tools/pw/hands.mjs — La main qui frôle, s'appuie, tâtonne, se brûle (hand_near.js), mesurée dans une vraie partie : combien de fois chacun de ces
// gestes, à combien de la surface voulue arrive la main, et les traces au sol (traces.js).
//   node tools/pw/hands.mjs [--at 40,52] [--hour 10] [--secs 30] [--drunk] [--shot out.png] [--dpr 2] [--traces] [--seed 7]
// --drunk : tous éméchés (ils se tiennent aux murs) ; --shot : la première main posée, vue de près ; --traces : une de chaque aux pieds du héros.
import { openGame, tp, hour, shot, sleep } from './lib.mjs';
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : d; }, has = (k) => A.includes(k);
const [w, h] = opt('--size', '844x390').split('x').map(Number), t0 = Date.now(), g = await openGame({ w, h, dpr: +opt('--dpr', 1), seed: +opt('--seed', 7), thin: 0.4 });
try {
  const at = opt('--at', '40,52').split(',').map(Number); await tp(g.page, at[0], at[1]); await hour(g.page, +opt('--hour', 10), 300); await sleep(5000);
  const R = await g.page.evaluate(async ({ secs, drunk, traces, stop }) => {
    const app = window.__app, s = app.state, ctx = app.ctx, st = await import('./src/state.js'), TR = await import('./src/traces.js'), T = await import('./vendor/three.module.min.js'), v = new T.Vector3(), C = {}, D = [];
    const p = st.getNpc(s, s.playerIdx, {}); if (drunk) for (let i = 0; i < s.npcCount; i++) { const n = st.getNpc(s, i, {}); if (i !== s.playerIdx && n.bitFlags & 1) st.setNpc(s, i, { intox: 130 }); }
    if (traces) { let k = 0; for (const q of ['mug', 'bone', 'shard', 'spill', 'mug']) { const a = k++ * 1.25; TR.leaveTrace(s, q, p.gridX + Math.sin(a) * 0.9, p.gridY + Math.cos(a) * 0.9, -1, { sp: 0.1 }); } }
    let walk = 0, seen = 0, hit = null; const t1 = performance.now();
    while (performance.now() - t1 < secs * 1000 && !hit) {
      await new Promise((r) => requestAnimationFrame(r));
      for (const it of ctx.npcLife.near) {
        const m = it.mesh, u = m.userData, S = u.hnS; if (it.d2 > 42 || u.beast) continue; seen++; if (u.spd > 0.3) walk++; if (!S || !S.how) continue; C[S.how] = (C[S.how] | 0) + 1;
        const r = u.reach; if (!S.near || !r || r.t < r.a) continue; const b = u.rig.lods[u.rig.cur].root.getObjectByName(S.sd > 0 ? 'Hand_L' : 'Hand_R'); b.getWorldPosition(v); D.push(Math.hypot(v.x - S.x, v.y - S.y, v.z - S.z));
        if (stop && r.t > r.a + 0.3) hit = { i: it.i, how: S.how, x: m.position.x, y: m.position.y, z: m.position.z, yaw: m.rotation.y, sd: S.sd };
      }
    }
    if (hit) app.paused = true; D.sort((a, b) => a - b); return { gestes: C, mesures: D.length, mediane: +(D[D.length >> 1] || 0).toFixed(3), p95: +(D[(D.length * 0.95) | 0] || 0).toFixed(3), marcheurs: walk, vus: seen, hit, traces: ctx.traceM ? ctx.traceM.size : 0 };
  }, { secs: +opt('--secs', 30), drunk: has('--drunk'), traces: has('--traces'), stop: !!opt('--shot') && !has('--traces') });
  console.log(JSON.stringify(R));
  if (opt('--shot')) { if (has('--traces')) for (let i = 0; i < 4; i++) { await g.page.mouse.move(w / 2, h / 2); await g.page.mouse.wheel(0, -400); await sleep(300); } console.log('capture : ' + await shot(g.page, opt('--shot'))); }
} finally { if (g.errors.length) console.log('erreurs de la page :\n  ' + g.errors.slice(0, 6).join('\n  ')); await g.close(); }
console.log(`fait en ${((Date.now() - t0) / 1000).toFixed(0)} s`);
