// tools/lib/deps.mjs — Qui importe qui dans www/src, et quels tests de test.html parlent de quels modules.
// Sert à tools/ctx.mjs (lecture ciblée) et à tools/test.mjs --changed (tests atteints par le travail en cours).
import { spawnSync } from 'child_process';
import path from 'path';
import { ROOT, read, www, srcModules, srcText } from './repo.mjs';

// Voisins importés par un module : `from './x.js'`, `import './x.js'`, `import('./x.js')`.
export const importsOf = (t) => [...new Set([...t.matchAll(/(?:from|import)\s*\(?\s*['"`]\.\/(\w+)\.js['"`]/g)].map((x) => x[1]))];

// { mods, out : module -> importés, inn : module -> importeurs }
export function graph(root = ROOT) {
  const mods = srcModules(root), out = new Map(), inn = new Map(mods.map((m) => [m, new Set()]));
  for (const m of mods) { const o = importsOf(srcText(m, root)).filter((x) => inn.has(x)); out.set(m, o); for (const x of o) inn.get(x).add(m); }
  return { mods, out, inn };
}

// Les modules donnés et ceux qui les importent, jusqu'à `depth` pas (Infinity : de proche en proche).
export function reach(G, start, depth = Infinity) {
  const seen = new Set(); let ring = [...start].filter((m) => G.inn.has(m));
  for (let d = 0; ring.length && d <= depth; d++) { const next = []; for (const m of ring) if (!seen.has(m)) { seen.add(m); next.push(...G.inn.get(m)); } ring = next; }
  return seen;
}

const TEST = /^await test\((['"`])((?:\\.|(?!\1).)*)\1/gm;
// Tests de test.html dans l'ordre : nom (tel que reçu par test()), ligne dans le fichier, texte jusqu'au test suivant.
export function testChunks(html = read(path.join(www(), 'test.html'))) {
  const hits = [...html.matchAll(TEST)], end = html.lastIndexOf('</script>'); let line = 1, at = 0;
  return hits.map((m, i) => {
    for (let k = html.indexOf('\n', at); k >= 0 && k < m.index; k = html.indexOf('\n', k + 1)) line++;
    at = m.index;
    return { name: m[2].replace(/\\(.)/g, '$1'), line, text: html.slice(m.index, i + 1 < hits.length ? hits[i + 1].index : end) };
  });
}

// Noms posés hors des tests (`const { a, b: c } = M.x` ou `= await import(SRC + 'x.js')`) : nom -> module.
export function aliases(html = read(path.join(www(), 'test.html'))) {
  const A = new Map();
  for (const m of html.matchAll(/^const \{([^}]*)\} = (?:M\.(\w+)|await import\(SRC \+ '(\w+)\.js'\))/gm)) for (const p of m[1].split(',')) { const n = p.split(':').pop().trim(); if (n) A.set(n, m[2] || m[3]); }
  return A;
}

// Modules dont parle un texte de test : M.x, 'x.js', __readSrc('x'), et les noms posés hors des tests.
export function mentions(t, A = null) {
  const s = new Set([...t.matchAll(/\bM\.(\w+)|['"`/](\w+)\.js\b|\b(?:__readSrc|src)\(\s*['"`](\w+)['"`]/g)].map((x) => x[1] || x[2] || x[3]));
  if (A) for (const [n, m] of A) if (!s.has(m) && new RegExp('\\b' + n.replace(/\$/g, '\\$') + '\\b').test(t)) s.add(m);
  return s;
}

const git = (root, ...a) => (spawnSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 }).stdout || '');
// Travail en cours contre une base (défaut : merge-base avec origin/main), commits + fichiers non commités + nouveaux fichiers.
// Rend { base, mods : modules de www/src touchés, tests : noms des tests de test.html ajoutés ou modifiés }.
export function changed(root = ROOT, base = null) {
  base = base || git(root, 'merge-base', 'HEAD', 'origin/main').trim() || 'HEAD';
  const files = (git(root, 'diff', '--name-only', base) + git(root, 'ls-files', '--others', '--exclude-standard')).split('\n').filter(Boolean);
  const mods = new Set(files.filter((f) => /^www\/src\/\w+\.js$/.test(f)).map((f) => path.basename(f, '.js'))), tests = new Set();
  if (files.includes('www/test.html')) {
    const old = new Map(testChunks(git(root, 'show', base + ':www/test.html')).map((c) => [c.name, c.text]));
    for (const c of testChunks(read(path.join(www(root), 'test.html')))) if (old.get(c.name) !== c.text) tests.add(c.name);
  }
  return { base, mods, tests };
}
