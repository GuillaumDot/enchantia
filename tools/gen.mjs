#!/usr/bin/env node
// tools/gen.mjs — Bilan du générateur du monde sur plusieurs graines (bourgs, routes, ponts, clôtures, jardins, biomes, flore),
// sous Node, un processus par graine (le tracé se fait une fois par processus, à l'import de settlement.js).
//   node tools/gen.mjs [--seeds 7,4242,99,123] [--only 'ponts|jardins'] [--base /tmp/base] [--gen 1] [--zero] [--json]
// Chaque fichier de tools/gen/*.mjs est une section : `export default async (W) => ({ compteur: nombre, … })`, où
// W = { seed, imp(module) (null si le module manque : arbre de base plus ancien), grid, town, sites, land, c (cache de chunks), cell(x, y) }.
// Un compteur dont le nom commence par « ! » est un défaut (clôture vide, porte enfermée, sentier sur l'eau…) ; par « = » une
// empreinte qui ne doit pas bouger (ordre des lots et des objets : ids des sauvegardes).
// --base R : la même mesure sur l'arbre R (git worktree de main), colonnes avant → après ; code de sortie 1 si un défaut « ! »
// monte ou si une empreinte « = » change. Sans --base : code 0, les défauts sont seulement affichés.
// --gen G : la génération de terrain (land.js) ; 2 par défaut, celle des parties neuves ; 1 = celle des parties d'avant : la seule à comparer empreinte par
// empreinte à un arbre qui ne connaît pas encore la 2 (`--gen 1 --base …`).
// --zero : code 1 si un défaut « ! » n'est pas à zéro, ou si une graine ne se trace pas ; n'écrit que les lignes en faute (tools/check.mjs le lance sur la section zones).
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true) : d; };

if (opt('--one')) { // enfant : une graine, un arbre
  const seed = +opt('--seed', 7) >>> 0, root = opt('--root', path.resolve(HERE, '..')), only = opt('--only') ? new RegExp(opt('--only'), 'i') : null;
  globalThis.ENCHANTIA_SEED = seed; globalThis.ENCHANTIA_GEN = +opt('--gen', 2);
  const imp = async (m) => { try { return await import(pathToFileURL(path.join(root, 'www', 'src', m + '.js')).href); } catch (e) { if (e.code === 'ERR_MODULE_NOT_FOUND') return null; throw e; } };
  const t0 = performance.now(), grid = await imp('grid'), town = await imp('settlement'), ms = performance.now() - t0; // grid AVANT settlement (cycle d'imports)
  const sites = await imp('settle_sites'), land = await imp('settle_land'), c = grid.createChunkCache(seed, 64);
  const cell = (x, y) => { const v = grid.getCell(c, x, y); return { v, surf: v & 15, cover: (v >> 10) & 3, flags: (v >> 20) & 15 }; };
  const W = { seed, root, imp, grid, town, sites, land, c, cell }, out = { 'tracé (ms)': Math.round(ms) };
  for (const f of fs.readdirSync(path.join(HERE, 'gen')).filter((f) => f.endsWith('.mjs')).sort()) {
    const name = f.slice(0, -4); if (only && !only.test(name)) continue;
    try { const r = await (await import(pathToFileURL(path.join(HERE, 'gen', f)).href)).default(W); for (const k in r) out[`${name} · ${k.replace(/^[!=]/, '')}`] = [k[0] === '!' ? '!' : k[0] === '=' ? '=' : '', r[k]]; }
    catch (e) { out[`${name} · erreur`] = ['!', String(e.message).slice(0, 80)]; }
  }
  process.stdout.write('\n@@GEN' + JSON.stringify(out) + '\n'); process.exit(0);
}

const seeds = String(opt('--seeds', '7,4242,99,123')).split(',').map(Number), base = opt('--base'), JSONOUT = opt('--json'), ZERO = argv.includes('--zero');
let slots = 4; const wait = []; // 4 processus à la fois
const run = async (seed, root) => {
  const a = [fileURLToPath(import.meta.url), '--one', '--seed', String(seed)]; if (root) a.push('--root', root); if (opt('--only')) a.push('--only', opt('--only')); if (opt('--gen')) a.push('--gen', opt('--gen'));
  if (slots) slots--; else await new Promise((ok) => wait.push(ok));
  const r = await new Promise((ok) => { const o = { stdout: '', stderr: '' }, p = spawn(process.execPath, a); for (const k of ['stdout', 'stderr']) p[k].setEncoding('utf8').on('data', (d) => { o[k] += d; }); p.on('close', () => ok(o)); });
  if (wait.length) wait.shift()(); else slots++;
  const m = (r.stdout || '').match(/@@GEN(.*)\n/);
  if (process.env.GEN_LIST && r.stderr) console.error(r.stderr.trim());
  if (!m) { console.error(`graine ${seed}${root ? ' (base)' : ''} : échec\n${(r.stderr || '').slice(-600)}`); return null; }
  return JSON.parse(m[1]);
};
const res = {}; let fail = 0;
await Promise.all(seeds.map(async (s) => { const [now, old] = await Promise.all([run(s), base ? run(s, path.resolve(base)) : null]); res[s] = { now, base: old }; }));
if (JSONOUT) { console.log(JSON.stringify(res, null, 1)); process.exit(0); }
const keys = [...new Set(seeds.flatMap((s) => Object.keys(res[s].now || {})))], val = (o, k) => (o && k in o ? (Array.isArray(o[k]) ? o[k][1] : o[k]) : '—'), kind = (k) => { for (const s of seeds) { const v = (res[s].now || {})[k]; if (Array.isArray(v)) return v[0]; } return ''; };
if (ZERO) { // aucun défaut admis : une ligne par faute, rien d'autre
  const bad = seeds.flatMap((s) => (res[s].now ? keys.filter((k) => kind(k) === '!' && val(res[s].now, k) !== 0 && val(res[s].now, k) !== '—').map((k) => `graine ${s} · ${k} : ${val(res[s].now, k)}`) : [`graine ${s} : le monde ne se trace pas`]));
  if (!keys.some((k) => kind(k) === '!')) bad.push('aucun défaut mesuré : la section a changé de nom ?');
  console.log(bad.length ? bad.map((l) => '  ✗ ' + l).join('\n') : `  ✓ ${keys.filter((k) => kind(k) === '!').length} défauts à zéro sur les graines ${seeds.join(', ')}`); process.exit(bad.length ? 1 : 0);
}
const W0 = Math.max(...keys.map((k) => k.length)) + 2, cell = (s, k) => { const a = val(res[s].now, k), b = val(res[s].base, k); return base ? `${b} → ${a}` : String(a); };
const CW = Math.max(base ? 26 : 12, ...keys.flatMap((k) => seeds.map((s) => cell(s, k).length + 4))); // colonne élargie quand une valeur est un texte long (zones)
console.log(''.padEnd(W0) + seeds.map((s) => String('graine ' + s).padStart(CW)).join(''));
for (const k of keys) {
  let line = ((kind(k) === '!' ? '! ' : kind(k) === '=' ? '= ' : '  ') + k).padEnd(W0);
  for (const s of seeds) {
    const a = val(res[s].now, k), b = val(res[s].base, k); let mark = '';
    if (base && res[s].base && k in res[s].base) { if (kind(k) === '!' && typeof a === 'number' && a > b) { mark = ' ✗'; fail++; } if (kind(k) === '=' && a !== b) { mark = ' ✗'; fail++; } }
    if (kind(k) === '!' && typeof a !== 'number') { mark = ' ✗'; fail++; }
    line += (cell(s, k) + mark).padStart(CW);
  }
  console.log(line);
}
if (!res[seeds[0]].now) fail++;
console.log(fail ? `\n✗ ${fail} régression(s) : défaut en hausse, empreinte changée ou section en erreur` : base ? '\n✓ aucun défaut en hausse, empreintes égales' : '\n(« ! » : défauts du générateur ; --base R pour comparer à main)');
process.exit(fail ? 1 : 0);
