#!/usr/bin/env node
// tools/keys.mjs — Réglages lus qui n'existent plus : une PR renomme une clé d'une table exportée (PGAIT.swRun), une autre la lit
// encore ; la fusion est sans conflit, la valeur est undefined, et le calcul rend NaN (jambes cassées de la v22.8, PR 201 × 202).
//   node tools/keys.mjs [--root <arbre>]    liste les lectures sans clé, code 1 s'il y en a (lancé par tools/check.mjs)
// Tables : export const NOM = { … } (gelée ou non). Une clé posée ailleurs (NOM.cle = …) compte comme existante.
import fs from 'fs';
import path from 'path';
import { pathToFileURL, fileURLToPath } from 'url';

const at = process.argv.indexOf('--root'), ROOT = at > 0 ? path.resolve(process.argv[at + 1]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(ROOT, 'www', 'src'), files = fs.readdirSync(dir).filter((f) => f.endsWith('.js')), T = {}, own = {}, set = new Set();
for (const f of files) {
  T[f] = fs.readFileSync(path.join(dir, f), 'utf8').replace(/(^|\s)\/\/.*$/gm, '$1');
  for (const m of T[f].matchAll(/^export const ([A-Z][A-Z0-9_]*) = (?:Object\.freeze\()?\{/gm)) (own[f] = own[f] || []).push(m[1]);
}
const tab = {}; let miss = 0;
for (const f in own) { try { const M = await import(pathToFileURL(path.join(dir, f)).href); for (const n of own[f]) if (M[n] && typeof M[n] === 'object') tab[f + ':' + n] = M[n]; } catch { miss++; } }
const reads = [];
for (const f of files) {
  const from = {}; for (const n of own[f] || []) from[n] = f + ':' + n;
  for (const m of T[f].matchAll(/import \{([^}]*)\} from '\.\/([\w]+\.js)'/g)) for (const q of m[1].split(',')) { const [a, b] = q.trim().split(/\s+as\s+/); if (tab[m[2] + ':' + a]) from[b || a] = m[2] + ':' + a; }
  for (const m of T[f].matchAll(/(?<![\w.$'"])([A-Z][A-Z0-9_]*)\.([a-zA-Z_]\w*)(\s*(?:\|\||\?\?|&&)?=(?![=>]))?/g)) { const k = from[m[1]]; if (!k || !tab[k]) continue; if (m[3]) set.add(k + '.' + m[2]); else if (!(m[2] in tab[k])) reads.push([k, m[2], f]); }
}
const bad = [...new Set(reads.filter(([k, p]) => !set.has(k + '.' + p)).map(([k, p, f]) => `${f} lit ${k.split(':')[1]}.${p}, absent de ${k.split(':')[0]}`))];
if (bad.length) console.log(bad.join('\n')); else console.log(`${Object.keys(tab).length} tables de réglages, chaque clé lue existe${miss ? ` (${miss} modules non chargés)` : ''}`);
process.exit(bad.length ? 1 : 0);
