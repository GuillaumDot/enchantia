#!/usr/bin/env node
// tools/check.mjs — Toutes les règles du dépôt en une commande, code de sortie fidèle (0 = tout bon).
//   node tools/check.mjs                 règles + suite test.html sous Node (graine 7) + tracé des zones sur trois autres graines (gen.mjs --only zones --zero)
//   node tools/check.mjs --fast          règles seules (quelques secondes)
//   node tools/check.mjs --browser       + import réel de chaque module dans Chromium et suite test.html dans la page
//   node tools/check.mjs --soak 7 70     + soak du monde complet (graine, jours) : sauvegarde < 90 Ko, déterminisme
//   node tools/check.mjs --base origin/main   base des lignes modifiées (défaut : merge-base avec origin/main)
//   node tools/check.mjs --fast --all    cherche les commentaires suspects dans tous les modules, pas seulement les lignes modifiées
// Règles : syntaxe (node --check), 220 lignes par module, chaque module dans sw.js ET test.html (ALL + EXPORTS exacts),
// CORE pur (0 three/DOM/audio/fetch), 0 Math.random même en commentaire, versions sw.js = index.html, doublons de listes,
// aucun nombre invalide (NaN) dans un .glb, aucun champ d'ext qui soit liste chez l'un et objet chez l'autre quand l'un des deux est modifié.
// Avertissements (n'échouent pas) : commentaire `//` qui semble avaler du code sur une ligne modifiée, clé ext d'une lettre majuscule,
// champ d'ext rangé sous deux autres genres par deux modules dont un modifié (ext.kn : {points} contre 5 : plantage au premier mélange).
import { spawn, spawnSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { glb, badFloats } from './lib/glb.mjs';
import { ROOT, srcDir, srcModules, srcText, lineCount, exportsOf, testLists, swLists, versions, dups, extFieldsOf, ok, ko, warn } from './lib/repo.mjs';

const argv = process.argv, has = (k) => argv.includes(k), arg = (k, d) => { const i = argv.indexOf(k); return i > 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
let fails = 0;
const fail = (m) => { fails++; ko(m); };
const mods = srcModules(), T0 = performance.now();

// 1. Syntaxe : node --check en parallèle (un processus par fichier, comme le CI).
// Les modules du jeu sont lus en module ES (stdin) : `node --check x.js` en script laisse passer un `const` déclaré deux fois dans une fonction.
const check = (f) => new Promise((res) => {
  const mod = f.startsWith(srcDir()), p = spawn(process.execPath, mod ? ['--input-type=module', '--check'] : ['--check', f]); let e = '';
  if (mod) fs.createReadStream(f).pipe(p.stdin);
  p.stderr.on('data', (d) => (e += d)); p.on('close', (c) => res(c ? (mod ? path.basename(f) + ' : ' : '') + e.trim().split('\n').slice(0, 4).join('\n') : null));
});
const files = mods.map((m) => path.join(srcDir(), m + '.js')).concat(path.join(ROOT, 'www', 'sw.js'));
const errs = []; let at = 0;
await Promise.all(Array.from({ length: Math.max(2, os.cpus().length) }, async () => { while (at < files.length) { const f = files[at++], e = await check(f); if (e) errs.push(e); } }));
errs.length ? errs.forEach((e) => fail('syntaxe : ' + e)) : ok(`syntaxe : ${files.length} fichiers`);

// 1 bis. Gabarit des êtres : body_data.js égal aux modèles, squelettes au contrat, harnais posé sur le cheval (tools/bodies.mjs).
{ const r = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'bodies.mjs'), '--check'], { encoding: 'utf8' }); if (r.status) fail('gabarits (tools/bodies.mjs) :\n' + r.stdout.trim()); else ok('gabarits : tailles des êtres mesurées sur leurs modèles'); }
// 1 bis, suite. Voile sous l'aisselle : un corps ou un habit maillé bras baissés s'étire bras levé (tools/veil.mjs).
{ const r = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'veil.mjs'), '--check'], { encoding: 'utf8' }); if (r.status) fail('aisselle (tools/veil.mjs) :\n' + (r.stdout || r.stderr).trim()); else ok('aisselle : bras levé, ni corps ni habit ne s\'étire en voile'); }
// 1 ter. Réglage renommé par une PR, encore lu par une autre : undefined, puis NaN (tools/keys.mjs).
{ const r = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'keys.mjs')], { encoding: 'utf8' }); if (r.status) fail('réglages (tools/keys.mjs) :\n' + (r.stdout + r.stderr).trim()); else ok('réglages : ' + r.stdout.trim()); }
// 1 quater. Nombre invalide (NaN, infini) dans un modèle : chaque puce le lit à sa façon (peau juste sous Chromium, blanche sur iPhone).
{ const D = path.join(ROOT, 'www', 'models'), L = fs.readdirSync(D, { recursive: true }).filter((f) => f.endsWith('.glb')), n0 = fails; for (const f of L) { const b = badFloats(glb(path.join(D, f))); if (b) fail(`modèle ${f} : nombres invalides, ${Object.entries(b).map(([k, n]) => k + ' ' + n).join(', ')}`); } if (fails === n0) ok(`modèles : ${L.length} .glb sans nombre invalide`); }

// 2. 220 lignes, Math.random, pureté du CORE.
const T = Object.fromEntries(mods.map((m) => [m, srcText(m)]));
const long = mods.filter((m) => lineCount(T[m]) > 220);
long.length ? long.forEach((m) => fail(`${m}.js : ${lineCount(T[m])} lignes (> 220) : découper en un module voisin`)) : ok('220 lignes au plus par module');
const rnd = mods.filter((m) => /Math\.random|SharedArrayBuffer/.test(T[m]));
rnd.length ? fail('Math.random ou SharedArrayBuffer (même en commentaire) : ' + rnd.join(', ')) : ok('0 Math.random (aléa = createPrng / hash2D)');

// 3. Listes partagées : sw.js (hors ligne) et test.html (ALL, CORE, EXPORTS).
let L, S;
try { L = testLists(); S = swLists(); } catch (e) { fail('listes illisibles : ' + e.message); }
if (L && S) {
  const all = new Set(L.ALL), sw = new Set(S.src), n0 = fails;
  for (const m of mods) {
    if (!sw.has(m)) fail(`${m} absent de sw.js (pas servi hors ligne) : node tools/addmod.mjs ${m}`);
    if (!all.has(m)) fail(`${m} absent de test.html ALL : node tools/addmod.mjs ${m}`);
    else if (L.EXPORTS[m] == null) fail(`${m} sans entrée EXPORTS : node tools/addmod.mjs ${m}`);
    else if (L.EXPORTS[m].split(' ').sort().join(' ') !== exportsOf(T[m]).sort().join(' ')) fail(`${m} : EXPORTS ≠ exports réels : node tools/addmod.mjs --sync ${m}`);
  }
  for (const m of new Set([...L.ALL, ...L.CORE, ...S.src])) if (!T[m]) fail(`${m} listé mais www/src/${m}.js n'existe pas`);
  for (const m of L.CORE) if (!all.has(m)) fail(`${m} dans CORE mais pas dans ALL`);
  for (const m of L.CORE) if (T[m] && /three|document\.|window\.|AudioContext|fetch\(/.test(T[m])) fail(`${m} est dans CORE mais touche three/DOM/audio/fetch`);
  for (const [k, a] of [['sw.js ASSETS', S.ASSETS], ['test.html ALL', L.ALL], ['test.html CORE', L.CORE]]) { const d = dups(a); if (d.length) fail(`${k} : doublons ${d.join(', ')}`); }
  for (const k of Object.keys(L.EXPORTS)) if (!all.has(k)) fail(`EXPORTS.${k} sans module dans ALL`);
  if (fails === n0) ok(`listes : ${mods.length} modules dans sw.js et test.html, EXPORTS exacts, CORE pur (${L.CORE.length})`);
}
const V = versions();
V.ver && V.ver === V.cache ? ok(`version ${V.ver} (sw.js CACHE = index.html #ver)`) : fail(`versions différentes : sw.js ${V.cache}, index.html #ver ${V.ver}`);

// 4. Avertissements sur les lignes modifiées depuis la base : `//` qui avale du code, clé ext d'une lettre majuscule.
const git = (...a) => spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' });
const baseRef = arg('--base', null), mb = baseRef || (git('merge-base', 'HEAD', 'origin/main').stdout || '').trim();
if (mb) {
  const diff = has('--all') ? mods.map((m) => `+++ b/www/src/${m}.js\n@@ -0 +1 @@\n` + T[m].split('\n').map((l) => '+' + l).join('\n')).join('\n') : git('diff', '-U0', mb, '--', 'www/src').stdout || '';
  let file = '', ln = 0, nw = 0;
  for (const l of diff.split('\n')) {
    if (l.startsWith('+++ ')) { file = l.slice(6); continue; }
    const h = /^@@ -\S+ \+(\d+)/.exec(l); if (h) { ln = +h[1]; continue; }
    if (!l.startsWith('+') || l.startsWith('+++')) continue;
    const code = l.slice(1), c = commentAt(code);
    if (c >= 0 && swallows(code.slice(c + 2))) { warn(`${file}:${ln} : ce commentaire // semble contenir du code (avalé ?) : ${code.trim().slice(0, 110)}`); nw++; }
    const up = /\bext(?:\[[^\]]+\])?\.([A-Z])\b/.exec(code); if (up) { warn(`${file}:${ln} : ext.${up[1]} : les clés d'une lettre majuscule sont réservées aux alias de save.js`); nw++; }
    ln++;
  }
  const touched = new Set((has('--all') ? mods.map((m) => m + '.js') : (git('diff', '--name-only', mb, '--', 'www/src').stdout || '').split('\n').map((f) => path.basename(f))).filter(Boolean)), X = new Map();
  for (const m of mods) for (const [k, g] of extFieldsOf(T[m])) (X.get(k) || X.set(k, new Map()).get(k)).set(m + '.js', g);
  for (const [k, M] of X) { // une liste contre un objet : l'un efface ou plante l'autre (ext.pk : recettes contre poste de garde, toutes oubliées à minuit), donc une erreur
    const K = new Set([...M.values()].flatMap((g) => [...g])); if (K.size < 2 || ![...M.keys()].some((f) => touched.has(f))) continue; nw++;
    (K.has('liste') && K.has('objet') ? fail : warn)(`ext.${k} : ${[...M].map(([f, g]) => f + ' ' + [...g].join('/')).join(', ')} : deux genres sous un même nom (l'un plante sur la valeur de l'autre) : renommer l'un`);
  }
  if (!nw) ok(has('--all') ? 'tous les modules : aucun commentaire suspect' : `lignes modifiées depuis ${/^[0-9a-f]{40}$/.test(mb) ? mb.slice(0, 7) : mb} : aucun commentaire suspect`);
}

// 5. Suites (processus séparés, sortie en direct).
const run = (label, cmd, a) => { console.log(`— ${label} : ${[path.relative(ROOT, cmd) || cmd, ...a].join(' ')}`); const r = spawnSync(process.execPath, [cmd, ...a], { cwd: ROOT, stdio: 'inherit' }); if (r.status !== 0) fail(`${label} en échec (code ${r.status})`); };
run('formes mesurées sur les modèles', path.join(ROOT, 'tools', 'foot.mjs'), ['--check']); run('perchoirs', path.join(ROOT, 'tools', 'foot.mjs'), ['--perch']); // un .glb refait sans remesurer : on se cogne ou l'on grimpe dans le vide
if (!has('--fast')) run('suite test.html (Node)', path.join(ROOT, 'tools', 'test.mjs'), ['--quiet']);
if (!has('--fast')) run('zones, îles, fleuve et égouts sur trois autres graines', path.join(ROOT, 'tools', 'gen.mjs'), ['--only', 'zones|egouts', '--seeds', '4242,99,123', '--zero']); // la suite ne trace que la graine 7 ; avec elle, ces trois-là couvrent les 15 variantes et les deux côtés du Grand Pont
if (has('--browser')) run('navigateur', path.join(ROOT, 'tools', 'pw', 'browser.mjs'), []);
if (has('--soak')) run('soak', path.join(ROOT, 'scripts', 'soak.mjs'), [arg('--soak', '7'), argv[argv.indexOf('--soak') + 2] && !argv[argv.indexOf('--soak') + 2].startsWith('--') ? argv[argv.indexOf('--soak') + 2] : '70']);

console.log(fails ? `\n${fails} défaut(s) en ${((performance.now() - T0) / 1000).toFixed(0)} s` : `\nTout est bon en ${((performance.now() - T0) / 1000).toFixed(0)} s`);
process.exit(fails ? 1 : 0);

// Texte de commentaire qui ressemble à du code collé derrière : `x;` sans espace avant le point-virgule (le français écrit « ; »)
// suivi d'une instruction, ou commentaire qui finit par `x;` / `);` et contient une affectation ou un appel.
function swallows(c) {
  const t = c.trim();
  return /[\w$)\]'"`];\s*(const |let |var |if ?\(|for ?\(|return\b|[\w$.[\]]+\s*[-+*|&]?=[^=>]|[\w$.]+\()/.test(t) || (/[\w$)\]'"`];\s*\}?\s*$/.test(t) && /[\w$\])]\s*[-+*]?=[^=>]|[\w$]\(/.test(t));
}

// Position du `//` de commentaire hors chaîne (approximatif : ', ", ` et regex simples), -1 sinon.
function commentAt(s) {
  let q = '';
  for (let i = 0; i < s.length - 1; i++) {
    const ch = s[i];
    if (q) { if (ch === '\\') i++; else if (ch === q) q = ''; continue; }
    if (ch === "'" || ch === '"' || ch === '`') q = ch;
    else if (ch === '/' && s[i + 1] === '/' && s[i - 1] !== ':') return i;
  }
  return -1;
}
