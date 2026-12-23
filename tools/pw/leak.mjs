#!/usr/bin/env node
// tools/pw/leak.mjs — Corps perdus : les corps retirés du monde (essai de la création, habitant loin rendu par body_reap.js, tenue changée)
// que quelque chose garde encore en mémoire, et QUI les garde (chemin depuis la racine, par un instantané du tas de Chromium).
//   node tools/pw/leak.mjs --create 24 [--root /tmp/base]      l'écran de création : 24 teints essayés à la suite
//   node tools/pw/leak.mjs --stops 4 [--stay 5] [--seed 7]     de bourg en bourg, avec délai de body_reap ramené à 1 s
// Attendu : 0 à la création, 5 au plus en voyage (tableau de travail réutilisé, dernier regardé : ils passent). Une liste de module, une fonction née dans une boucle d'événements (elle garde tout ce qui l'entoure) sont les coupables usuels.
import { openGame, tp, openEyes, sleep } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, CREATE = +opt('--create', 0), STOPS = +opt('--stops', 4), STAY = +opt('--stay', 5);
const init = () => { for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = () => {}; }; // rien n'est dessiné : swiftshader mettrait des minutes

async function snapshot(cdp) {
  const out = [], on = (e) => out.push(e.chunk); cdp.on('HeapProfiler.addHeapSnapshotChunk', on); await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false }); cdp.off('HeapProfiler.addHeapSnapshotChunk', on);
  return JSON.parse(out.join(''));
}

function holders(H, cls) { // plus court chemin de la racine à chaque objet de la classe, sans les liens faibles : [[chemin, nombre]]
  const F = H.snapshot.meta, nf = F.node_fields.length, ef = F.edge_fields.length, NT = F.node_types[0], ET = F.edge_types[0], n = H.nodes, e = H.edges, st = H.strings, cnt = n.length / nf, eo = F.node_fields.indexOf('edge_count');
  const first = new Uint32Array(cnt + 1); for (let i = 0; i < cnt; i++) first[i + 1] = first[i] + n[i * nf + eo];
  const par = new Int32Array(cnt).fill(-1), pe = new Int32Array(cnt), Q = [0]; par[0] = 0;
  const type = (k) => ET[e[k * ef]], edge = (k) => (type(k) === 'element' || type(k) === 'hidden' ? '[]' : st[e[k * ef + 1]]);
  for (let q = 0; q < Q.length; q++) for (let i = Q[q], k = first[i]; k < first[i + 1]; k++) {
    if (type(k) === 'weak' || (type(k) === 'internal' && /part of key|WeakMap/.test(st[e[k * ef + 1]]))) continue;
    const j = e[k * ef + 2] / nf; if (par[j] < 0) { par[j] = i; pe[j] = k; Q.push(j); }
  }
  const G = new Map(); for (let i = 0; i < cnt; i++) {
    if (st[n[i * nf + 1]] !== cls || NT[n[i * nf]] !== 'object' || par[i] < 0) continue;
    const P = []; for (let j = i, g = 0; j && g < 24; g++) { P.push(edge(pe[j]) + ' de ' + st[n[par[j] * nf + 1]].replace(/ @\d+/, '').slice(0, 32)); j = par[j]; } const s = P.slice(1).join(' ← '); G.set(s, (G.get(s) || 0) + 1);
  }
  return [...G].sort((a, b) => b[1] - a[1]);
}

const g = await openGame({ w: 812, h: 375, dpr: 1, seed: +opt('--seed', 7), root: opt('--root') || undefined, init, create: CREATE > 0 });
let bad = 0; try {
  const cdp = await g.context.newCDPSession(g.page); await cdp.send('HeapProfiler.enable');
  await g.page.evaluate(() => { // chaque corps détaillé porte une étiquette ; on retient son adresse sans le retenir
    class CorpsPerdu { } const W = window.__w = [], M = window.__app.ctx.entityMeshes;
    window.__mark = () => { for (const [id, m] of M) if (!m.userData.__tag && m.userData.rig && m.userData.rig.flow) { m.userData.__tag = new CorpsPerdu(); W.push([id, new WeakRef(m)]); } };
    window.__lost = () => { let gone = 0, held = 0; for (const [id, w] of W) { const m = w.deref(); if (!m) gone++; else if (M.get(id) !== m) held++; else delete m.userData.__tag; } return [W.length, gone, held]; };
  });
  if (CREATE) for (let k = 1; k <= CREATE; k++) { await g.page.evaluate((k) => { window.__mark(); const B = [...document.querySelectorAll('.nh-sw, .nc-sw')]; if (!B.length) throw new Error('boutons introuvables'); B[k % B.length].click(); }, k); await sleep(400); }
  else {
    await g.page.evaluate(() => import('./src/body_reap.js').then((m) => { m.REAP.after = 1; m.REAP.keep = 0; }, () => 0));
    const T = await g.page.evaluate((n) => import('./src/settlement.js').then((m) => { const L = m.SETTLEMENTS, k = Math.max(1, Math.floor(L.length / n)); return L.filter((t, i) => i % k === 0).slice(0, n).map((t) => [t.x, t.y]); }), STOPS);
    for (const [x, y] of T) { await tp(g.page, Math.round(x), Math.round(y)); await openEyes(g.page); for (let k = 0; k < STAY * 2; k++) { await sleep(500); await g.page.evaluate(() => window.__mark()); } }
  }
  await sleep(1500); await cdp.send('HeapProfiler.collectGarbage'); const [all, gone, held] = await g.page.evaluate(() => window.__lost()); bad = held;
  console.log(`${all} corps détaillés vus · ${gone} rendus · ${held} retirés du monde mais encore en mémoire`);
  if (held) for (const [p, c] of holders(await snapshot(cdp), 'CorpsPerdu').slice(0, 8)) console.log(`  ×${c} ${p}`);
  if (g.errors.length) console.log('erreurs : ' + g.errors.slice(0, 5).join('\n'));
} finally { await g.close(); }
process.exitCode = bad > (CREATE ? 0 : 5) ? 1 : 0;
