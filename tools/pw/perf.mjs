#!/usr/bin/env node
// tools/pw/perf.mjs — Temps JS par image et appels de dessin, version courante contre une base (avant/après), au même endroit,
// même graine, passes en série (jamais deux navigateurs à la fois). Swiftshader varie d'environ 10 % entre deux passes de la même
// version : au moins 2 passes par version avant de parler de régression ; rien de tout cela ne remplace une mesure sur iPhone.
//   node tools/pw/perf.mjs                         départ du héros, arbre courant seul
//   node tools/pw/perf.mjs --base origin/main      + la même mesure sur origin/main (worktree créé dans /tmp, réutilisé)
//   node tools/pw/perf.mjs --base origin/main --at 40,52 --passes 3 --secs 10 --size 320x148
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { ROOT } from '../lib/repo.mjs';
import { openGame, tp, measure, sleep } from './lib.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const [w, h] = opt('--size', '320x148').split('x').map(Number), passes = +opt('--passes', 2), secs = +opt('--secs', 8), at = opt('--at');
const roots = [['courant', ROOT]];
if (opt('--base')) roots.push(['base ' + opt('--base'), worktree(opt('--base'))]);

function worktree(ref) { // copie de travail détachée de ref, réutilisée d'une mesure à l'autre
  const git = (...a) => spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' });
  if (ref.startsWith('origin/')) git('fetch', '-q', 'origin', ref.slice(7));
  const sha = (git('rev-parse', ref).stdout || '').trim(); if (!sha) throw new Error('référence inconnue : ' + ref);
  const dir = path.join(os.tmpdir(), 'enchantia-base-' + sha.slice(0, 7));
  if (!fs.existsSync(dir)) { const r = git('worktree', 'add', '-q', '--detach', dir, sha); if (r.status) throw new Error(r.stderr); }
  return dir;
}

const res = {};
for (let p = 1; p <= passes; p++) for (const [label, root] of roots) {
  const g = await openGame({ w, h, root, seed: +opt('--seed', 7) });
  try {
    if (at) { const [x, y] = at.split(',').map(Number); await tp(g.page, x, y); }
    await sleep(+opt('--warm', 12) * 1000);
    const m = await measure(g.page, secs); (res[label] = res[label] || []).push(m);
    console.log(`passe ${p} · ${label.padEnd(18)} JS ${String(m.js).padStart(6)} ms/image (p95 ${m.p95}) · ${m.calls} appels · ${m.frames} images · Tier ${m.tier}${m.heap ? ' · tas ' + m.heap + ' Mo' : ''}${g.errors.length ? ' · ERREURS ' + g.errors.length : ''}`);
  } finally { await g.close(); }
}
const avg = (a, k) => a.reduce((x, y) => x + y[k], 0) / a.length;
const lines = Object.entries(res).map(([l, a]) => [l, avg(a, 'js'), avg(a, 'calls')]);
for (const [l, js, c] of lines) console.log(`moyenne ${l.padEnd(18)} ${js.toFixed(2)} ms/image · ${Math.round(c)} appels`);
if (lines.length === 2) console.log(`écart courant / base : JS ${(((lines[0][1] / lines[1][1]) - 1) * 100).toFixed(0)} %, appels ${(((lines[0][2] / lines[1][2]) - 1) * 100).toFixed(0)} % (bruit swiftshader ≈ ±10 %)`);
