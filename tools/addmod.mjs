#!/usr/bin/env node
// tools/addmod.mjs — Ajouter, synchroniser ou retirer un module dans les listes partagées (sw.js hors ligne, test.html ALL/CORE/EXPORTS).
//   node tools/addmod.mjs foo bar --block "objets au sol"         ajoute foo et bar (exports lus dans www/src/foo.js)
//   node tools/addmod.mjs foo --core --block "monde"               foo est pur (cœur headless) : aussi dans CORE
//   node tools/addmod.mjs foo --new "Ce que fait le module" --core  crée www/src/foo.js (en-tête) puis l'ajoute
//   node tools/addmod.mjs --sync [foo …]                           réécrit EXPORTS depuis les exports réels (tous si aucun nom)
//   node tools/addmod.mjs --rm foo                                 retire foo des deux fichiers (renommage, module supprimé)
// Les ajouts vont dans un bloc de domaine à part (`MODULES.push(...) // domaine` dans sw.js, `// >>> domaine … // <<< domaine`
// dans test.html) : deux fils qui ajoutent chacun leur bloc ne se heurtent pas, la fusion n'a qu'à garder les deux.
// Chaque écriture est vérifiée en relisant les listes (vm) : si le résultat n'est pas exactement l'attendu, rien n'est écrit.
import fs from 'fs';
import path from 'path';
import { ROOT, www, srcDir, srcText, exportsOf, testLists, swLists, ok, ko } from './lib/repo.mjs';

const argv = process.argv.slice(2), opt = (k) => { const i = argv.indexOf(k); if (i < 0) return null; const v = argv[i + 1]; argv.splice(i, v && !v.startsWith('--') ? 2 : 1); return v && !v.startsWith('--') ? v : true; };
const SYNC = opt('--sync'), RM = opt('--rm'), CORE = opt('--core'), NEW = opt('--new'), BLOCK = opt('--block');
const names = argv.filter((a) => !a.startsWith('--')).concat([SYNC, RM].filter((x) => typeof x === 'string'));
const SW = path.join(www(), 'sw.js'), TH = path.join(www(), 'test.html');
const q = (a) => a.map((m) => `'${m}'`).join(', ');
const die = (m) => { ko(m); process.exit(1); };
const same = (a, b) => [...a].sort().join() === [...b].sort().join();

// Écrit le fichier seulement si les listes relues valent exactement l'attendu.
function commit(file, text, expect) {
  const old = fs.readFileSync(file, 'utf8'); fs.writeFileSync(file, text);
  try { const bad = expect(); if (bad) throw new Error(bad); } catch (e) { fs.writeFileSync(file, old); die(`${path.basename(file)} non modifié : ${e.message}`); }
}
const header = (t) => t.slice(0, t.indexOf('\nconst assert ='));

if (SYNC) { // EXPORTS = exports réels, en gardant l'ordre existant et en ajoutant les nouveaux à la fin
  const L = testLists(), list = names.length ? names : L.ALL; let t = fs.readFileSync(TH, 'utf8'), n = 0;
  for (const m of list) {
    const real = exportsOf(srcText(m)), cur = (L.EXPORTS[m] || '').split(' ').filter(Boolean);
    if (same(cur, real)) continue;
    const want = cur.filter((x) => real.includes(x)).concat(real.filter((x) => !cur.includes(x))).join(' ');
    const re = new RegExp(`(^|[\\s{,])(${m}:\\s*')([^']*)(')`, 'gm'), hits = [...header(t).matchAll(re)];
    if (hits.length !== 1) die(`${m} : ${hits.length} entrées EXPORTS trouvées (1 attendue), à corriger à la main`);
    const h = hits[0], at = h.index + h[1].length + h[2].length;
    t = t.slice(0, at) + want + t.slice(at + h[3].length); n++;
    console.log(`  ${m} : ${want}`);
  }
  if (n) commit(TH, t, () => { const E = testLists().EXPORTS; for (const m of list) if (!same((E[m] || '').split(' ').filter(Boolean), exportsOf(srcText(m)))) return m + ' toujours faux'; });
  ok(n ? `EXPORTS synchronisés : ${n} module(s)` : 'EXPORTS déjà exacts'); process.exit(0);
}

if (!names.length) die('usage : node tools/addmod.mjs <module…> [--core] [--block "domaine"] [--new "description"] | --sync [module…] | --rm module');
const S0 = swLists(), L0 = testLists();

if (RM) {
  const m = RM, drop = (t, lines) => t.split('\n').map((l, i) => (lines(l, i) ? l.replace(new RegExp(`'${m}',\\s*|,\\s*'${m}'(?=[\\],)])|(?<=\\()'${m}'(?=\\))`, 'g'), '') : l)).join('\n');
  let s = fs.readFileSync(SW, 'utf8');
  s = drop(s, (l) => /MODULES|ASSETS|\.map\(\(m\)/.test(l) || /^\s+'/.test(l));
  s = s.replace(/^MODULES\.push\(\);.*\n/m, ''); // bloc vidé
  commit(SW, s, () => (swLists().src.includes(m) ? 'encore listé' : !same(swLists().src, S0.src.filter((x) => x !== m)) ? 'autre module touché' : null));
  let t = fs.readFileSync(TH, 'utf8'); const hd = header(t);
  let h2 = drop(hd, (l) => !/^\s*\w+:\s*'/.test(l) || /push\(|const (CORE|ALL|P)\b/.test(l));
  const whole = new RegExp(`^[ \\t]*${m}:\\s*'[^']*',?[ \\t]*\\n`, 'm'); // entrée seule sur sa ligne : la ligne part
  h2 = whole.test(h2) ? h2.replace(whole, '') : h2.replace(new RegExp(`(^|[\\s{,])${m}:\\s*'[^']*',?[ \\t]?`, 'm'), '$1');
  h2 = h2.replace(/^\/\/ >>> (.+) : listes ajoutées à part, pour ne pas heurter les lignes partagées \(tools\/addmod\.mjs\)\n(CORE\.push\(\); )?ALL\.push\(\);\nObject\.assign\(EXPORTS, \{\n *\}\);\n\/\/ <<< \1\n/m, ''); // bloc vidé
  commit(TH, h2 + t.slice(hd.length), () => { const L = testLists(); return L.ALL.includes(m) || L.CORE.includes(m) || L.EXPORTS[m] != null ? 'encore listé' : !same(L.ALL, L0.ALL.filter((x) => x !== m)) ? 'autre module touché' : null; });
  ok(`${m} retiré de sw.js et test.html (le fichier www/src/${m}.js n'est pas effacé)`); process.exit(0);
}

for (const m of names) {
  if (!/^[a-z][a-z0-9_]*$/.test(m)) die(`nom invalide : ${m} (minuscules, chiffres, _)`);
  const f = path.join(srcDir(), m + '.js');
  if (!fs.existsSync(f)) {
    if (!NEW) die(`www/src/${m}.js n'existe pas (ajouter --new "description" pour le créer)`);
    fs.writeFileSync(f, `// www/src/${m}.js — ${NEW === true ? 'à décrire' : NEW}${CORE ? ' (pur : 0 DOM/Three/aléa, cœur headless)' : ''}\n`);
    ok(`créé www/src/${m}.js`);
  }
}
const block = BLOCK && BLOCK !== true ? BLOCK : 'module ' + names[0];
if (/[<>]/.test(block)) die('nom de bloc sans < ni >');

// sw.js : ligne `MODULES.push(...); // bloc`, créée après le dernier MODULES.push si absente.
const addSw = names.filter((m) => !S0.src.includes(m));
if (addSw.length) {
  const lines = fs.readFileSync(SW, 'utf8').split('\n'), tag = ` // ${block}`;
  let i = lines.findIndex((l) => l.startsWith('MODULES.push(') && l.endsWith(tag));
  if (i >= 0) lines[i] = lines[i].replace(/\);(?= \/\/)/, `, ${q(addSw)});`);
  else {
    let k = lines.map((l, j) => (l.startsWith('MODULES.push(') ? j : -1)).filter((j) => j >= 0).pop();
    if (k == null) k = lines.findIndex((l) => l.startsWith('const ASSETS')) - 1;
    lines.splice(k + 1, 0, `MODULES.push(${q(addSw)});${tag}`);
  }
  commit(SW, lines.join('\n'), () => (same(swLists().src, S0.src.concat(addSw)) ? null : 'listes inattendues'));
  ok(`sw.js : ${addSw.join(', ')} (bloc « ${block} »)`);
}

// test.html : bloc canonique `// >>> bloc` … `// <<< bloc` juste avant `const assert =`.
const addT = names.filter((m) => !L0.ALL.includes(m)), addC = CORE ? names.filter((m) => !L0.CORE.includes(m)) : [];
if (addT.length || addC.length) {
  let t = fs.readFileSync(TH, 'utf8'); const open = `// >>> ${block}`, close = `// <<< ${block}`;
  const model = { core: [], all: [], exp: {} }, mk = (k) => { const r = new RegExp(`^${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( :|$)`, 'm').exec(t); return r ? r.index : -1; }, a = mk(open), b = mk(close);
  if (a >= 0) { // bloc existant : seulement s'il est au format canonique (écrit par cet outil)
    const body = t.slice(t.indexOf('\n', a) + 1, b);
    if (!/^(CORE\.push\([^)]*\); )?ALL\.push\(/.test(body)) die(`le bloc « ${block} » de test.html n'est pas au format de l'outil : choisir un autre --block`);
    const toks = (s) => [...(s || '').matchAll(/'(\w+)'/g)].map((x) => x[1]);
    model.core = toks((/CORE\.push\(([^)]*)\)/.exec(body) || [])[1]); model.all = toks((/ALL\.push\(([^)]*)\)/.exec(body) || [])[1]);
    for (const x of body.matchAll(/^\s+(\w+): '([^']*)'/gm)) model.exp[x[1]] = x[2];
  }
  for (const m of addC) model.core.push(m);
  for (const m of addT) { model.all.push(m); model.exp[m] = exportsOf(srcText(m)).join(' '); }
  const ex = Object.entries(model.exp).map(([k, v]) => `  ${k}: '${v}'`).join(',\n');
  const txt = `${open} : listes ajoutées à part, pour ne pas heurter les lignes partagées (tools/addmod.mjs)\n` + (model.core.length ? `CORE.push(${q(model.core)}); ` : '') + `ALL.push(${q(model.all)});\nObject.assign(EXPORTS, {\n${ex} });\n${close}\n`;
  if (a >= 0) t = t.slice(0, a) + txt + t.slice(b + close.length + 1);
  else { const at = t.indexOf('\nconst assert =') + 1; t = t.slice(0, at) + txt + t.slice(at); }
  commit(TH, t, () => { const L = testLists(); return !same(L.ALL, L0.ALL.concat(addT)) ? 'ALL inattendu' : !same(L.CORE, L0.CORE.concat(addC)) ? 'CORE inattendu' : null; });
  ok(`test.html : ${addT.concat(addC.filter((m) => !addT.includes(m))).join(', ')} (bloc « ${block} »${addC.length ? ', CORE' : ''})`);
}
if (!addSw.length && !addT.length && !addC.length) ok('déjà listé partout');
console.log('Ensuite : node tools/check.mjs --fast');
