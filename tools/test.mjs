#!/usr/bin/env node
// tools/test.mjs — Suite de test.html exécutée sous Node, comme le job CI « test » (même extraction, même __readSrc).
//   node tools/test.mjs                    toute la suite, en parallèle (un processus par cœur, 4 au plus)
//   node tools/test.mjs --only 'Arbo|sol'  seulement les tests dont le nom correspond (regex) : pour re-tester ce qui a échoué
//   node tools/test.mjs --changed [base]   seulement les tests atteints par le travail en cours : ceux qui parlent d'un module modifié
//                                          depuis la base (origin/main) ou d'un module qui l'importe, et les tests ajoutés ou modifiés.
//                                          Boucle de travail en quelques secondes ; la suite entière reste due avant un commit (check.mjs).
//   node tools/test.mjs --jobs 1           en série, exactement comme le CI (à faire si un test n'échoue qu'en parallèle)
//   node tools/test.mjs --times [12]       les N tests les plus lents (secondes), après la suite
//   node tools/test.mjs --root /tmp/base   la suite d'un autre arbre (worktree de main, par exemple)
//   node tools/test.mjs --seed 4242        la suite dans le monde d'une autre graine (bourgs et lieux ailleurs, monde de test 7 -> 4242)
//   node tools/test.mjs --gen 2            la suite dans le terrain des parties neuves (land.js ; 1 par défaut : le monde de référence, celui des parties d'avant)
//   node tools/test.mjs --list             noms des tests, sans les lancer
// Sortie courte : les échecs et le total ; les noms verts s'affichent jusqu'à 8 tests joués, ou tous avec --verbose.
// Parallèle : chaque processus déroule tout test.html, mais chaque test n'est joué que par le premier processus libre qui le
// réclame (porte posée sur `test()`) ; les autres le sautent comme --only. Résultats remis dans l'ordre de test.html.
// Code de sortie fidèle : 0 si tout est vert, 1 sinon (ne pas le masquer derrière `| tail`, écrire dans un fichier si besoin).
// Le script extrait est écrit dans www/ sous un nom temporaire puis effacé : www/__ci.mjs (suivi par git) n'est pas touché.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fork } from 'child_process';
import { pathToFileURL, fileURLToPath } from 'url';
import { ROOT, testScript, paint } from './lib/repo.mjs';
import { graph, reach, aliases, mentions, changed } from './lib/deps.mjs';

const argv = process.argv, has = (k) => argv.includes(k), arg = (k, d) => { const i = argv.indexOf(k); return i > 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const root = path.resolve(arg('--root', ROOT)), only = arg('--only', null), W = path.join(root, 'www') + path.sep;
const onlyRe = only ? new RegExp(only, 'i') : null, WORKER = has('--worker'), t0 = performance.now();
let code = testScript(root);

if (has('--list')) {
  for (const m of code.matchAll(/^await test\((['"`])((?:\\.|(?!\1).)*)\1/gm)) console.log(m[2].replace(/\\'/g, "'"));
  process.exit(0);
}
const HEAD = 'async function test(name, fn) {';
if (!code.includes(HEAD)) { console.error('test.html : `' + HEAD + '` introuvable : porte des tests impossible'); process.exit(2); }
// Porte : numéro d'appel, filtre --only, réclamation (en parallèle) ; puis le test d'origine, mesuré.
code = code.replace(HEAD, 'async function test(name, fn) { const G = globalThis.__G__, i = G.n++; if (!(await G.gate(i, name, fn))) return; const t = performance.now(); await __test0(name, fn); G.done(i, results[results.length - 1], performance.now() - t); }\nasync function __test0(name, fn) {');
globalThis.ENCHANTIA_GEN = +arg('--gen', 1); // génération du terrain (land.js) : 1 le monde de référence, 2 celui des parties neuves
const seed = arg('--seed', null); // graine du monde, posée avant tout import du jeu ; le monde principal des tests (graine 7) la suit, comme en jeu
if (seed !== null) { globalThis.ENCHANTIA_SEED = +seed >>> 0;
  // Tout appel qui bâtit un monde ou en lit les lieux avec la graine 7 suit ; les relevés de référence (landAt, zoneAt, fleuveAt, elev.at) gardent la 7.
  code = code.replace(/\b(createWorldState|createChunkCache|makeWorld|bakeWorld|isleOf|world|ruinList|ruinById|pastOf|featsIn|wildOf|wildById|sampleBiome)\(7(?=[,)])/g, `$1(${+seed >>> 0}`).replace(/\bmk\(7\)/g, `mk(${+seed >>> 0})`); }

// --changed : modules modifiés depuis la base, leurs importeurs directs, et les tests qui en parlent ou qui ont changé eux-mêmes.
let touch = null;
if (has('--changed')) {
  const C = changed(root, arg('--changed', null)), R = reach(graph(root), C.mods, 1), A = aliases(code);
  touch = { n: C.mods.size, list: [...C.mods].slice(0, 6).join(', ') + (C.mods.size > 6 ? '…' : ''), hit: (name, fn) => C.tests.has(name) || [...mentions(String(fn), A)].some((m) => R.has(m)) };
  if (!WORKER && !C.mods.size && !C.tests.size) { console.log(`Rien de modifié dans www/src ni dans test.html depuis ${C.base.slice(0, 7)} : aucun test à rejouer.`); process.exit(0); }
}
const want = (name, fn) => (!onlyRe || onlyRe.test(name)) && (!touch || touch.hit(name, fn));

// Déroule test.html dans ce processus avec la porte donnée ; rend le nombre d'appels à test().
async function runHere(gate, done) {
  const G = (globalThis.__G__ = { n: 0, gate, done });
  globalThis.__NODE__ = true;
  globalThis.__readSrc = (m) => fs.readFileSync(W + 'src/' + m + '.js', 'utf8');
  const tmp = W + `.test_${process.pid}.mjs`;
  fs.writeFileSync(tmp, code);
  try { await import(pathToFileURL(tmp).href); } finally { fs.rmSync(tmp, { force: true }); }
  return G.n;
}

if (WORKER) { // processus fils : réclame chaque test au parent, lui envoie chaque résultat
  const wait = new Map();
  process.on('message', (m) => { const r = wait.get(m.g); if (r) { wait.delete(m.g); r(m.ok); } });
  const gate = (i, name, fn) => (!want(name, fn) ? false : new Promise((res) => { wait.set(i, res); process.send({ c: i }); }));
  const n = await runHere(gate, (i, r, ms) => process.send({ d: [i, r, ms] }));
  process.send({ end: n }, () => process.exit(0));
} else {
  const rec = [], jobs = Math.max(1, +arg('--jobs', Math.min(4, os.cpus().length)) | 0);
  let broken = '';
  if (jobs === 1) await runHere((i, name, fn) => want(name, fn), (i, r, ms) => rec.push([i, r, ms]));
  else {
    const taken = new Set(), ends = [], self = fileURLToPath(import.meta.url);
    await Promise.all(Array.from({ length: jobs }, (_, k) => new Promise((res) => {
      const a = ['--worker', '--root', root].concat(only ? ['--only', only] : [], seed !== null ? ['--seed', seed] : [], ['--gen', String(globalThis.ENCHANTIA_GEN)], touch ? ['--changed'].concat(arg('--changed', null) || []) : []);
      const p = fork(self, a, { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
      p.on('message', (m) => {
        if (m.c !== undefined) { const ok = !taken.has(m.c); taken.add(m.c); p.send({ g: m.c, ok }); }
        else if (m.d) rec.push(m.d);
        else if (m.end !== undefined) ends.push(m.end);
      });
      p.on('exit', (c) => { if (c) broken += `processus ${k + 1} arrêté (code ${c}) ; `; res(); });
    })));
    if (new Set(ends).size > 1) broken += `numérotation des tests différente selon les processus (${[...new Set(ends)].join(' / ')}) : relancer avec --jobs 1 ; `;
    const got = new Set(rec.map((x) => x[0])), lost = [...taken].filter((i) => !got.has(i));
    if (lost.length) broken += `${lost.length} test(s) réclamé(s) sans résultat (n° ${lost.slice(0, 5).join(', ')}) ; `;
  }
  rec.sort((a, b) => a[0] - b[0]);
  const R = rec.map((x) => x[1]), ok = R.filter((r) => r[0]).length;
  const show = has('--verbose') || (R.length <= 8 && !has('--quiet'));
  for (const r of R) if (show || !r[0]) console.log((r[0] ? '✅ ' : '❌ ') + r[1] + (r[2] ? '\n   ' + r[2] : ''));
  if (broken) console.log(paint(31, 'Suite incomplète : ' + broken));
  const good = ok === R.length && !broken && (R.length > 0 || !!touch);
  const s = `${ok}/${R.length} tests verts en ${((performance.now() - t0) / 1000).toFixed(1)} s` + (jobs > 1 ? ` (${jobs} processus)` : '') + (only ? ` (filtre /${only}/)` : '') + (touch ? ` (atteints par ${touch.n} module(s) modifié(s)${touch.n ? ' : ' + touch.list : ''})` : '') + (seed !== null ? ` (graine ${seed})` : '');
  console.log(good ? paint(32, s) : paint(31, s + (ok < R.length ? ` : ${R.length - ok} en échec` : '')));
  if (touch && !R.length && !broken) console.log('Aucun test ne parle de ces modules ni de leurs importeurs directs : suite entière (node tools/test.mjs) ou navigateur (tools/pw/browser.mjs).');
  for (const [, r, ms] of rec.filter((x) => x[2] > 25000).sort((a, b) => b[2] - a[2]).slice(0, 3)) console.log(paint(33, `! test lent (${(ms / 1000).toFixed(0)} s) : ${r[1].slice(0, 70)} : node tools/prof.mjs --only '…' dit où part le temps`));
  if (has('--times')) {
    const n = +arg('--times', 12) || 12;
    for (const [, r, ms] of [...rec].sort((a, b) => b[2] - a[2]).slice(0, n)) console.log((ms / 1000).toFixed(2).padStart(7) + ' s  ' + r[1].slice(0, 100));
  }
  if (ok < R.length) {
    const names = R.filter((r) => !r[0]).map((r) => r[1].split('\n')[0].trim());
    const esc = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').slice(0, 40)).join('|');
    console.log(`Re-tester seulement ceux-là : node tools/test.mjs --only '${esc.replace(/'/g, "'\\''")}'`);
  }
  process.exit(good ? 0 : 1);
}
