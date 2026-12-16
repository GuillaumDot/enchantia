#!/usr/bin/env node
// tools/test.mjs — Suite de test.html exécutée sous Node, comme le job CI « test » (même extraction, même __readSrc).
//   node tools/test.mjs                    toute la suite
//   node tools/test.mjs --only 'Arbo|sol'  seulement les tests dont le nom correspond (regex) : pour re-tester ce qui a échoué
//   node tools/test.mjs --root /tmp/base   la suite d'un autre arbre (worktree de main, par exemple)
//   node tools/test.mjs --seed 4242        la suite dans le monde d'une autre graine (bourgs et lieux ailleurs, monde de test 7 -> 4242)
//   node tools/test.mjs --list             noms des tests, sans les lancer
// Code de sortie fidèle : 0 si tout est vert, 1 sinon (ne pas le masquer derrière `| tail`, écrire dans un fichier si besoin).
// Le script extrait est écrit dans www/ sous un nom temporaire puis effacé : www/__ci.mjs (suivi par git) n'est pas touché.
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { ROOT, testScript, paint } from './lib/repo.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const root = path.resolve(arg('--root', ROOT)), only = arg('--only', null), W = path.join(root, 'www') + path.sep;
let code = testScript(root);

if (process.argv.includes('--list')) {
  for (const m of code.matchAll(/^await test\((['"`])((?:\\.|(?!\1).)*)\1/gm)) console.log(m[2].replace(/\\'/g, "'"));
  process.exit(0);
}
const HEAD = 'async function test(name, fn) {';
if (only) {
  if (!code.includes(HEAD)) { console.error('test.html : `' + HEAD + '` introuvable, --only impossible'); process.exit(2); }
  code = code.replace(HEAD, HEAD + ' if (!globalThis.__ONLY__.test(name)) return;');
  globalThis.__ONLY__ = new RegExp(only, 'i');
}
const seed = arg('--seed', null); // graine du monde, posée avant tout import du jeu ; le monde principal des tests (graine 7) la suit, comme en jeu
if (seed !== null) { globalThis.ENCHANTIA_SEED = +seed >>> 0; code = code.replace(/createWorldState\(7\)/g, `createWorldState(${+seed >>> 0})`).replace(/createChunkCache\(7,/g, `createChunkCache(${+seed >>> 0},`); }
globalThis.__NODE__ = true;
globalThis.__readSrc = (m) => fs.readFileSync(W + 'src/' + m + '.js', 'utf8');
const tmp = W + `.test_${process.pid}.mjs`, t0 = performance.now();
fs.writeFileSync(tmp, code);
let r;
try { await import(pathToFileURL(tmp).href); r = globalThis.__RESULTS__; } finally { fs.rmSync(tmp, { force: true }); }
if (!r) { console.error('test.html n\'a pas posé globalThis.__RESULTS__'); process.exit(1); }
const quiet = process.argv.includes('--quiet');
for (const l of r.lines) if (!quiet || l.startsWith('❌')) console.log(l);
const s = `${r.ok}/${r.total} tests verts en ${((performance.now() - t0) / 1000).toFixed(1)} s` + (only ? ` (filtre /${only}/)` : '') + (seed !== null ? ` (graine ${seed})` : '');
console.log(r.ok === r.total ? paint(32, s) : paint(31, s + ` : ${r.total - r.ok} en échec`));
if (r.ok !== r.total) {
  const names = r.lines.filter((l) => l.startsWith('❌')).map((l) => l.slice(2).split('\n')[0].trim());
  const esc = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').slice(0, 40)).join('|');
  console.log(`Re-tester seulement ceux-là : node tools/test.mjs --only '${esc.replace(/'/g, "'\\''")}'`);
}
process.exit(r.ok === r.total ? 0 : 1);
