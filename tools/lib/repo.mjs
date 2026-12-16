// tools/lib/repo.mjs — Lecture (sans rien modifier) de ce que les outils partagent : modules de www/src, listes de sw.js
// (MODULES, ASSETS, CACHE) et de test.html (CORE, ALL, EXPORTS), exports réels d'un module, noms d'événements émis.
// Les listes sont évaluées, pas devinées à la regex : on exécute l'en-tête de test.html (jusqu'à `const assert`) et sw.js
// dans un bac à sable vm, ce qui suit exactement les blocs `// >>> domaine` et les `MODULES.push(...)` ajoutés par les fils.
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const www = (root = ROOT) => path.join(root, 'www');
export const srcDir = (root = ROOT) => path.join(root, 'www', 'src');
export const read = (f) => fs.readFileSync(f, 'utf8');
export const srcText = (m, root = ROOT) => read(path.join(srcDir(root), m + '.js'));

// Modules présents dans www/src (sans extension), triés.
export function srcModules(root = ROOT) {
  return fs.readdirSync(srcDir(root)).filter((f) => f.endsWith('.js')).map((f) => f.slice(0, -3)).sort();
}

// Même règle que le test « Arbo » de test.html : nombre de lignes et exports figés (function, const, let).
export const lineCount = (t) => t.split('\n').length - (t.endsWith('\n') ? 1 : 0);
export const exportsOf = (t) => [...t.matchAll(/export\s+(?:async\s+)?(?:function|const|let)\s+(\w+)/g)].map((x) => x[1]);

// Code du <script type="module"> de test.html.
export function testScript(root = ROOT) {
  const m = read(path.join(www(root), 'test.html')).match(/<script type="module">([\s\S]*?)<\/script>/);
  if (!m) throw new Error('test.html : <script type="module"> introuvable');
  return m[1];
}

// { CORE, ALL, EXPORTS } tels que test.html les construit (blocs de domaine compris).
export function testLists(root = ROOT, code = testScript(root)) {
  const cut = code.indexOf('\nconst assert =');
  if (cut < 0) throw new Error('test.html : ligne `const assert =` introuvable (fin des listes)');
  const box = { globalThis: {} }; box.globalThis = box;
  return vm.runInNewContext(code.slice(0, cut) + '\n;({ CORE, ALL, EXPORTS })', box, { filename: 'test.html' });
}

// { MODULES, ASSETS, CACHE, src } de sw.js ; src = modules servis hors ligne (toute entrée ./src/x.js d'ASSETS).
export function swLists(root = ROOT) {
  const box = { self: { addEventListener() {}, location: { origin: '' } }, caches: {}, fetch() {}, URL };
  const r = vm.runInNewContext(read(path.join(www(root), 'sw.js')) + '\n;({ MODULES, ASSETS, CACHE })', box, { filename: 'sw.js' });
  r.src = r.ASSETS.map((a) => /^\.\/src\/(\w+)\.js$/.exec(a)).filter(Boolean).map((x) => x[1]);
  return r;
}

// Version affichée à l'écran titre (index.html #ver) et version du cache (sw.js CACHE) : doivent être égales.
export function versions(root = ROOT) {
  const ver = (read(path.join(www(root), 'index.html')).match(/id="ver"[^>]*>v?([\d.]+)</) || [])[1];
  const cache = (read(path.join(www(root), 'sw.js')).match(/CACHE\s*=\s*'enchantia-v([\d.]+)'/) || [])[1];
  return { ver, cache };
}

// Noms d'événements émis par un texte source : { t: 'nom', ... } (pushEvent, dispatch, files d'événements).
export const eventsOf = (t) => [...new Set([...t.matchAll(/\bt:\s*'([a-z][a-z0-9_]*)'/g)].map((x) => x[1]))];

// États qu'un module pose sur le corps d'un être (mesh.userData : « u.nom = … », « u.nom || (u.nom = … ») : deux fils qui prennent le
// même nom s'écrasent l'un l'autre, et seul le navigateur le voit (u.grip : escalade et prise en main, lot 121-115-116).
// Champs d'ext écrits par un module, avec le genre de la valeur (objet, liste, nombre, texte) : deux modules qui rangent deux genres sous un
// même nom plantent au premier mélange (ext.kn : points de maîtrise {…} contre niveau de connaissance 5 ; iPhone : « Attempted to assign
// to readonly property »). Variables lues : e et toute variable posée depuis s.ext[…] ou ext(s, …). Approximatif : sert aux avertissements.
const kindOf = (v) => (/^\[/.test(v) ? 'liste' : /^\{/.test(v) ? 'objet' : /^['"`]/.test(v) ? 'texte' : /^(true|false)\b/.test(v) ? '' : /^[-\d(]|^Math\.|\|\s*0\b|<<|>>/.test(v) ? 'nombre' : '');
export function extFieldsOf(t) {
  const vars = new Set(['e']), out = new Map();
  for (const m of t.matchAll(/(?:const|let|,)\s*(\w+)\s*=\s*\(?(?:s\d?\.ext\[|ext\(s)/g)) vars.add(m[1]);
  for (const v of vars) for (const m of t.matchAll(new RegExp(`\\b${v}\\.([a-z]\\w{0,5})\\s*=(?![=>])\\s*([^;,)]{0,30})`, 'g'))) { const g = kindOf(m[2].trim()); if (g) (out.get(m[1]) || out.set(m[1], new Set()).get(m[1])).add(g); }
  return out;
}
export const statesOf = (t) => [...new Set([...t.matchAll(/(?:\bu|\buserData)\.([A-Za-z_]\w*)\s*=(?![=>])/g)].map((x) => x[1]))];

// Doublons d'une liste.
export const dups = (a) => [...new Set(a.filter((x, i) => a.indexOf(x) !== i))];

// Sortie colorée simple (désactivée si NO_COLOR ou hors terminal).
const C = process.stdout.isTTY && !process.env.NO_COLOR;
export const paint = (code, s) => (C ? `\x1b[${code}m${s}\x1b[0m` : s);
export const ok = (s) => console.log(paint(32, '✓ ') + s);
export const ko = (s) => console.log(paint(31, '✗ ') + s);
export const warn = (s) => console.log(paint(33, '! ') + s);
