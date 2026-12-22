#!/usr/bin/env node
// tools/ctx.mjs — Lecture ciblée : la fiche d'un module ou le code d'une seule fonction, au lieu du fichier entier (moins de contexte lu).
//   node tools/ctx.mjs loco                   fiche : rôle, taille, exports (ligne), importe, importé par, tests qui en parlent
//   node tools/ctx.mjs loco.groundSmooth      le code de cette fonction ou constante, avec ses aides (`groundSmooth.cell = …`)
//   node tools/ctx.mjs loco.groundSmooth --use   où ce nom sert dans www/src (fichier:ligne, une ligne coupée par usage)
//   node tools/ctx.mjs --test 'Royaume'       le code du premier test de test.html dont le nom correspond (regex), avec ses lignes
//   node tools/ctx.mjs loco --tests           tous les tests qui parlent du module, avec leur ligne (pour test.mjs --only)
//   Plusieurs cibles à la suite : node tools/ctx.mjs loco relief.heightAt gait      --all : listes entières      --root /tmp/base : autre arbre
// Lit l'arbre de travail (la branche en cours) ; sur main, Graphify (graphify_node, graphify_callers, graphify_impact) répond aussi.
import path from 'path';
import fs from 'fs';
import { ROOT, read, www, srcDir, lineCount, testLists } from './lib/repo.mjs';
import { graph, testChunks, aliases, mentions } from './lib/deps.mjs';

const argv = process.argv.slice(2), has = (k) => argv.includes(k), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const root = path.resolve(arg('--root', ROOT)), ALL = has('--all'), CAP = ALL ? 1e9 : 12, cut = (s, n = 170) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const skip = new Set([arg('--root', null), arg('--test', null)]), targets = argv.filter((a) => !a.startsWith('--') && !skip.has(a));
const html = () => (html.t ??= read(path.join(www(root), 'test.html')));
const chunks = () => (chunks.t ??= testChunks(html()));
const few = (a, n = CAP) => a.slice(0, n).join(' ') + (a.length > n ? ` … (+${a.length - n}, --all)` : '');
let bad = 0;

if (has('--test')) {
  const re = new RegExp(arg('--test', '.'), 'i'), c = chunks().find((x) => re.test(x.name));
  if (!c) { console.log('Aucun test ne correspond à /' + re.source + '/'); bad = 1; } else {
    const body = c.text.slice(0, c.text.lastIndexOf('\n});') + 4).split('\n');
    console.log(`www/test.html:${c.line}-${c.line + body.length - 1}\n` + body.join('\n'));
  }
}
if (!targets.length && !has('--test')) { console.log(read(new URL(import.meta.url)).split('\n').slice(1, 10).join('\n')); process.exit(2); }

// Déclarations posées en colonne 0 : [{ name, at (ligne, de 0), end (exclue) }], dans l'ordre du fichier.
function tops(L) {
  const D = [];
  L.forEach((l, i) => { const m = /^(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function\*?|const|let|var|class)\s+([\w$]+)/.exec(l) || /^([\w$]+(?:\.[\w$]+)+)\s*=[^=]/.exec(l); if (m) D.push({ name: m[1], at: i }); else if (/^(?:import|export)\b/.test(l)) D.push({ name: '', at: i }); });
  D.forEach((d, k) => { let e = k + 1 < D.length ? D[k + 1].at : L.length; while (e > d.at + 1 && /^\s*(\/\/.*)?$/.test(L[e - 1])) e--; d.end = e; });
  return D;
}

for (const t of targets) {
  const [mod, ...rest] = t.replace(/\.js$/, '').split('.'), sym = rest.join('.'), file = path.join(srcDir(root), mod + '.js');
  if (!fs.existsSync(file)) { const G = graph(root), near = G.mods.filter((m) => m.includes(mod) || mod.includes(m)).slice(0, 12); console.log(`${mod}.js n'existe pas dans www/src` + (near.length ? ' ; voisins : ' + near.join(' ') : '')); bad = 1; continue; }
  const text = read(file), L = text.split('\n'), D = tops(L);
  if (sym && has('--use')) {
    const re = new RegExp('(^|[^\\w$.])' + sym.split('.').pop().replace(/\$/g, '\\$') + '\\b'), hits = [];
    for (const m of graph(root).mods) read(path.join(srcDir(root), m + '.js')).split('\n').forEach((l, i) => { if (re.test(l) && !/^\s*import\b/.test(l)) hits.push(`${m}.js:${i + 1}: ${cut(l.trim(), 150)}`); });
    console.log(`${t} : ${hits.length} ligne(s)\n` + hits.slice(0, ALL ? 1e9 : 25).join('\n') + (hits.length > 25 && !ALL ? `\n… (+${hits.length - 25}, --all)` : ''));
    continue;
  }
  if (sym) {
    let own = D.filter((d) => d.name === sym || d.name.startsWith(sym + '.'));
    const esc = sym.replace(/[.$]/g, '\\$&');
    if (!own.length) own = D.filter((d) => new RegExp('^(?:export\\s+)?(?:const|let|var)\\s.*[,\\s]' + esc + '\\s*=[^=]').test(L[d.at])).slice(0, 1); // `const A = 1, B = 2;`
    if (!own.length) {
      const from = new RegExp('import\\s*\\{[^}]*\\b' + esc + '\\b[^}]*\\}\\s*from\\s*[\'"]\\./(\\w+)\\.js').exec(text);
      console.log(`${mod}.js : pas de \`${sym}\`` + (from ? ` ici, il vient de ${from[1]}.js : node tools/ctx.mjs ${from[1]}.${sym}` : ' ; noms : ' + few(D.map((d) => d.name).filter(Boolean), ALL ? 1e9 : 60))); bad = 1; continue;
    }
    for (const d of own) { let a = d.at; while (a > 0 && /^\/\//.test(L[a - 1])) a--; console.log(`www/src/${mod}.js:${a + 1}-${d.end}\n` + L.slice(a, d.end).join('\n')); }
    continue;
  }
  const G = graph(root), A = aliases(html()), T = chunks().filter((c) => mentions(c.text.slice(0, c.text.lastIndexOf('\n});') + 4), A).has(mod));
  let core = ''; try { core = testLists(root).CORE.includes(mod) ? ' · CORE (pur)' : ''; } catch {}
  const role = L.filter((l) => /^\/\//.test(l)).slice(0, 2).map((l) => l.replace(/^\/\/\s?/, '')).join(' ').replace(/^www\/src\/\w+\.js\s*[—-]\s*/, ''), ex = D.filter((d) => /^export\b/.test(L[d.at]) && d.name);
  const helps = (n) => D.filter((d) => d.name.startsWith(n + '.')).map((d) => '.' + d.name.slice(n.length + 1) + ':' + (d.at + 1));
  console.log(`www/src/${mod}.js · ${lineCount(text)} lignes · ${(text.length / 1024).toFixed(1)} Ko${core}`);
  if (role) console.log('rôle : ' + cut(role, 260));
  console.log(`exports (${ex.length}) : ` + ex.map((d) => d.name + ':' + (d.at + 1) + (helps(d.name).length ? ' (' + helps(d.name).join(' ') + ')' : '')).join(' '));
  console.log(`importe (${G.out.get(mod).length}) : ` + few(G.out.get(mod), ALL ? 1e9 : 30));
  console.log(`importé par (${G.inn.get(mod).size}) : ` + few([...G.inn.get(mod)], ALL ? 1e9 : 20));
  const nT = has('--tests') || ALL ? 1e9 : 6;
  console.log(`tests (${T.length}) :` + (T.length ? '\n' + T.slice(0, nT).map((c) => `  L${c.line} ${cut(c.name, 110)}`).join('\n') + (T.length > nT ? `\n  … (+${T.length - nT}, --tests)` : '') : ' aucun n\'en parle (couvert par ses importeurs ou par le navigateur)'));
}
process.exit(bad);
