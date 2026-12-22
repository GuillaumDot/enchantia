#!/usr/bin/env node
// tools/prof.mjs — Où part le temps d'un test ou d'un script Node : profil CPU, fonctions les plus chères.
//   node tools/prof.mjs --only '^Cerveau commun'   un test de test.html (joué en série, comme le CI)
//   node tools/prof.mjs scripts/soak.mjs 7 5       n'importe quel script et ses arguments
//   --top 20                                       nombre de lignes par tableau
// « propre » : temps passé dans la fonction elle-même ; « cumulé » : elle et tout ce qu'elle appelle (lire celui-là pour trouver la boucle).
// Une mécanique par pas de simulation qui domine le cumulé est à borner (portée, distance) avant ses calculs chers.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { ROOT } from './lib/repo.mjs';

const argv = process.argv.slice(2), ti = argv.indexOf('--top'), top = ti >= 0 ? +argv.splice(ti, 2)[1] || 20 : 20;
if (!argv.length) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 6).join('\n')); process.exit(2); }
const cmd = argv[0].startsWith('--') ? [path.join(ROOT, 'tools', 'test.mjs'), '--jobs', '1', ...argv] : argv;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prof-'));
const r = spawnSync(process.execPath, ['--cpu-prof', '--cpu-prof-dir', dir, ...cmd], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });
console.log(((r.stdout || '') + (r.stderr || '')).trim().split('\n').slice(-2).join('\n'));
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.cpuprofile')).map((f) => path.join(dir, f)).sort((a, b) => fs.statSync(b).size - fs.statSync(a).size);
if (!files.length) { console.log('Aucun profil écrit (le script s\'est-il arrêté par process.exit dans un sous-processus ?)'); process.exit(1); }
const P = JSON.parse(fs.readFileSync(files[0], 'utf8')), byId = new Map(P.nodes.map((n) => [n.id, n])), par = new Map(), self = new Map(), cum = new Map();
for (const n of P.nodes) for (const c of n.children || []) par.set(c, n.id);
const name = (n) => (n.callFrame.functionName || '(anonyme)') + ' ' + (n.callFrame.url.split('/').pop() || '(node)') + (n.callFrame.lineNumber >= 0 ? ':' + (n.callFrame.lineNumber + 1) : '');
let tot = 0;
P.samples.forEach((id, i) => {
  const dt = P.timeDeltas[i], seen = new Set(); tot += dt;
  self.set(name(byId.get(id)), (self.get(name(byId.get(id))) || 0) + dt);
  for (let x = id; x !== undefined; x = par.get(x)) { const k = name(byId.get(x)); if (!seen.has(k)) { seen.add(k); cum.set(k, (cum.get(k) || 0) + dt); } }
});
const show = (title, M) => { console.log(`— ${title} (s, % du total)`); for (const [k, v] of [...M].filter(([k]) => !/^\(root\)|^\(program\)|^\(idle\)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, top)) console.log((v / 1e6).toFixed(2).padStart(8) + String(Math.round((100 * v) / tot)).padStart(4) + ' %  ' + k); };
console.log(`profil : ${(tot / 1e6).toFixed(1)} s`); show('cumulé', cum); show('propre', self);
fs.rmSync(dir, { recursive: true, force: true });
process.exit(r.status || 0);
