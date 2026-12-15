#!/usr/bin/env node
// tools/links.mjs — Points LINK : ce qu'un module lit chez les fils voisins, et si le voisin le fournit (sur main ou dans une PR).
//   node tools/links.mjs                       arbre courant
//   node tools/links.mjs --prs 85 86 91 …      main + têtes de ces PR (lues dans git, sans copie de travail)
//   node tools/links.mjs --open                main + toutes les PR ouvertes (gh api)
//   node tools/links.mjs --open --write        écrit docs/LINKS.md ; --md : markdown sur la sortie ; --strict : code 1 si un nom ne colle pas
// Trois formes reconnues : registre `const WANT = Object.freeze({ module: ['fonction', …] })` (talk_links, judge_links, wr_links :
// import dynamique, ask() rend null si absent) ; objet `export const LINK = { module: null }` rempli à la fusion (cart_road) et ses
// usages `LINK.module.fonction` ; crochet `fonction.hook = null` posé par un autre fil (haul.keeperOf.hook). Plus les commentaires
// « à brancher » / « à la fusion ». État : sur main, dans une PR, ou introuvable (module absent, ou fonction absente = nom à accorder).
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { ROOT, srcModules, srcText, exportsOf, ok, warn } from './lib/repo.mjs';

const argv = process.argv.slice(2), has = (k) => argv.includes(k);
const git = (...a) => spawnSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28, input: a.at(-1) === '--batch' ? catIn : undefined });
let catIn = '';
const slug = (() => { const u = (git('remote', 'get-url', 'origin').stdout || '').trim().replace(/\.git$/, '').split('/'); return u.slice(-2).join('/'); })();

// Arbres à lire : [{ label, files: Map(module -> texte) }]
const trees = [];
const prIds = has('--open')
  ? JSON.parse(spawnSync('gh', ['api', `repos/${slug}/pulls?state=open&per_page=100`], { encoding: 'utf8' }).stdout || '[]').map((p) => String(p.number)).sort()
  : has('--prs') ? argv.slice(argv.indexOf('--prs') + 1).filter((a) => /^\d+$/.test(a)) : [];
if (!prIds.length) trees.push({ label: 'arbre courant', files: new Map(srcModules().map((m) => [m, srcText(m)])) });
else {
  git('fetch', '-q', 'origin', 'main');
  const refs = [['main', (git('rev-parse', 'FETCH_HEAD').stdout || '').trim()]];
  for (const id of prIds) {
    const pr = JSON.parse(spawnSync('gh', ['api', `repos/${slug}/pulls/${id}`], { encoding: 'utf8' }).stdout || '{}');
    if (!pr.head) { warn(`PR ${id} illisible`); continue; }
    git('fetch', '-q', 'origin', pr.head.ref); refs.push([`PR ${id}`, (git('rev-parse', 'FETCH_HEAD').stdout || '').trim()]);
  }
  for (const [label, sha] of refs) {
    const names = (git('ls-tree', '-r', '--name-only', sha, '--', 'www/src').stdout || '').split('\n').filter((f) => f.endsWith('.js'));
    catIn = names.map((f) => `${sha}:${f}`).join('\n') + '\n';
    const buf = git('cat-file', '--batch').stdout, files = new Map(); let at = 0;
    for (const f of names) { const nl = buf.indexOf('\n', at), size = +buf.slice(at, nl).split(' ')[2]; const body = Buffer.from(buf.slice(nl + 1)).subarray(0, size).toString(); files.set(path.basename(f, '.js'), body); at = nl + 1 + body.length + 1; }
    trees.push({ label, files });
  }
}

// Ce que chaque module fournit : exports + propriétés attachées (slopeAt.rise = …), par arbre.
const provides = (t, m) => { const x = t.files.get(m); if (x == null) return null; const s = new Set(exportsOf(x)); // + export { a, b as c } from … (réexport, hors EXPORTS figés)
  for (const r of x.matchAll(/export\s*\{([^}]*)\}/g)) for (const n of r[1].split(',')) { const k = n.trim().split(/\s+as\s+/).pop(); if (k) s.add(k); }
  for (const p of x.matchAll(/^(\w+)\.(\w+)\s*=/gm)) s.add(p[1] + '.' + p[2]); return s; };
function where(m, f) { // [labels où (m, f) existe], et si le module existe quelque part
  const at = [], mod = []; for (const t of trees) { const p = provides(t, m); if (!p) continue; mod.push(t.label); if (p.has(f)) at.push(t.label); }
  return { at, mod };
}

// Demandes : { from, kind, mod, fn, note }
const asks = [], todo = [], seen = new Set();
for (const t of trees) for (const [m, x] of t.files) {
  const key = (a) => { const k = a.join('|'); if (seen.has(k)) return false; seen.add(k); return true; };
  const w = /const WANT = Object\.freeze\((\{[\s\S]*?\n\})\);/.exec(x);
  if (w) { let o = {}; try { o = vm.runInNewContext('(' + w[1] + ')'); } catch (e) { warn(`${m} : WANT illisible`); }
    for (const [mod, fns] of Object.entries(o)) for (const fn of fns) if (key([m, mod, fn])) asks.push({ from: m, kind: 'registre', mod, fn, by: t.label }); }
  const L = /export const LINK = \{([^}]*)\}/.exec(x);
  if (L) for (const mod of [...L[1].matchAll(/(\w+):/g)].map((q) => q[1])) {
    const users = [...t.files].filter(([, y]) => y === x || new RegExp(`import \\{[^}]*\\bLINK\\b[^}]*\\} from '\\./${m}\\.js'`).test(y));
    const fns = new Set(); for (const [, y] of users) for (const u of y.matchAll(new RegExp(`LINK\\.${mod}\\.(\\w+)(?:\\.(\\w+)\\()?`, 'g'))) fns.add(u[2] ? u[1] + '.' + u[2] : u[1]);
    const plugged = [...t.files.values()].some((y) => new RegExp(`LINK\\.${mod}\\s*=[^=]`).test(y));
    for (const fn of fns.size ? fns : ['?']) if (key([m, mod, fn])) asks.push({ from: m, kind: plugged ? 'LINK (branché)' : 'LINK (à brancher)', mod, fn, by: t.label });
  }
  for (const h of x.matchAll(/^(\w+)\.hook = null;/gm)) {
    const plugged = [...t.files.values()].some((y) => new RegExp(`${h[1]}\\.hook\\s*=\\s*(?!null)`).test(y));
    const mod = (/owner\.js/.test(x) && 'owner') || '?';
    if (key([m, h[1], 'hook'])) asks.push({ from: m, kind: plugged ? 'crochet (branché)' : 'crochet (à brancher)', mod, fn: `${h[1]}.hook ← ${mod === 'owner' ? 'ownerOf' : '?'}`, by: t.label, hook: true });
  }
  for (const [i, l] of x.split('\n').entries()) if (/à brancher|à la fusion|quand il sera sur main|quand il est là/.test(l) && !/^\s*\/\/ www\/src/.test(l) && key([m, 'todo', i])) todo.push(`${m}.js:${i + 1} (${t.label}) : ${l.replace(/^.*?\/\/\s?/, '').trim().slice(0, 150)}`);
}

let bad = 0;
const rows = asks.map((a) => {
  const fn = a.hook ? 'ownerOf' : a.fn.replace(/^\?$/, '');
  const { at, mod } = a.mod === '?' ? { at: [], mod: [] } : where(a.mod, fn);
  const st = at.length ? (at.includes('main') ? '✓ sur main' : '✓ ' + at.join(', ')) : mod.length ? '✗ fonction absente (module dans ' + mod.join(', ') + ') : nom à accorder' : '✗ module introuvable';
  if (st.startsWith('✗ fonction')) bad++;
  return `| ${a.from} | ${a.kind} | ${a.mod}.js | ${a.fn} | ${st} | ${a.by} |`;
});
const md = [`# Points LINK entre modules`, '', `Généré par \`node tools/links.mjs${prIds.length ? ' --open --write' : ' --write'}\` le ${new Date().toISOString().slice(0, 10)} sur : ${trees.map((t) => t.label).join(', ')}.`,
  'Un point LINK = un module qui lit une fonction d\'un module d\'un autre fil, sans dépendre de sa présence (il marche seul sur main).', '',
  '## Convention', '',
  '- Lecture isolée : un registre `<domaine>_links.js` (modèle : `talk_links.js`) avec `WANT = Object.freeze({ module: [\'fonction\'] })`, import dynamique une fois, `ask(\'fonction\', …)` rend `null` si le module manque, si la fonction manque ou si elle lève.',
  '- Branchement à la fusion : `export const LINK = { module: null }` rempli d\'une ligne par la fusion, ou crochet `fonction.hook = null` posé par le fil fournisseur.',
  '- Les noms dans WANT font foi : le fil fournisseur exporte ces noms-là, ou la fusion d\'harmonisation accorde l\'un à l\'autre. À l\'harmonisation, les imports dynamiques peuvent devenir statiques.',
  '- Une ligne « ✗ fonction absente » = les deux fils n\'ont pas le même nom : à accorder avant ou pendant la fusion (sinon `ask` rend `null` en silence).', '',
  `## Demandes (${asks.length})`, '', '| demandeur | forme | module voisin | fonction | état | vu dans |', '|---|---|---|---|---|---|', ...rows, '',
  `## Notes « à brancher » dans le code (${todo.length})`, '', ...(todo.length ? todo.map((x) => '- ' + x) : ['- aucune']), ''].join('\n');
if (has('--write')) { fs.mkdirSync(path.join(ROOT, 'docs'), { recursive: true }); fs.writeFileSync(path.join(ROOT, 'docs', 'LINKS.md'), md); ok(`docs/LINKS.md écrit : ${asks.length} demandes, ${bad} nom(s) à accorder`); }
else if (has('--md')) console.log(md);
else { for (const r of rows) console.log(r.replace(/^\| |\s\|$/g, '').split(' | ').join('  ·  ')); console.log(`${asks.length} demandes, ${bad} nom(s) à accorder, ${todo.length} notes « à brancher »`); }
process.exit(has('--strict') && bad ? 1 : 0);
