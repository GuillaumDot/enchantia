#!/usr/bin/env node
// tools/fences.mjs — Clôtures et murets tracés (fence_line.js) des bourgs et des lieux, vus sous Node (même tracé que le jeu).
//   node tools/fences.mjs [--seed 7] [--list 12] [--town brumeval]
// Pour chaque tracé t.fences (champs, pâtures, vergers, cimetières, basses-cours, jardins, enclos des lieux) :
//   route   une lisse passe sur une route, une rue, une place ou une porte (clôture dessinée en travers d'un chemin)
//   maison  une lisse entre dans une parcelle bâtie ou un rempart ;  eau  un poteau ou une lisse dans l'eau
//   perce   case sous une lisse que rien ne bloque (on traverserait la clôture)
//   vide    tracé sans aucune lisse après ajustement ;  barrières : poteaux de barrière (chemin qui passe) ; battants : entrées d'enclos
// Code de sortie 1 si une lisse coupe une route, entre dans une maison, trempe dans l'eau ou se laisse traverser.
import { pathToFileURL } from 'url';
import { srcDir } from './lib/repo.mjs';

const imp = (m) => import(pathToFileURL(srcDir() + '/' + m + '.js').href);
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const seed = +opt('--seed', 7) >>> 0; globalThis.ENCHANTIA_SEED = seed;
const [grid, town, sites, land, feat] = await Promise.all(['grid', 'settlement', 'settle_sites', 'settle_land', 'settle_feat'].map(imp));
const c = grid.createChunkCache(seed, 64), TC = town.TC, want = opt('--town'), N = +opt('--list', 12);
const bad = { route: [], maison: [], eau: [], perce: [], vide: [] };
let runs = 0, posts = 0, spans = 0, gates = 0, leaves = 0, stone = 0;
for (const t of [...town.SETTLEMENTS, ...sites.SITES]) for (const r of t.fences || []) {
  if (want && t.key !== want) continue; runs++; if (r.k === 'stone') stone++;
  const q = r.q || [], why = new Set(), at = `${t.key}@${(q[0] ?? r.p[0]).toFixed(1)},${(q[1] ?? r.p[1]).toFixed(1)}`;
  if (r.leaf) leaves++;
  for (let i = 0; i < q.length; i += 3) {
    posts++; if (q[i + 2] & 2) gates++;
    if (land.wetAt(q[i], q[i + 1]) || feat.townWet(Math.round(q[i]), Math.round(q[i + 1])) === 1) why.add('eau');
    if (!(q[i + 2] & 1)) continue;
    spans++; const j = i + 3 < q.length ? i + 3 : 0, ax = q[i], ay = q[i + 1], bx = q[j], by = q[j + 1], n = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.2);
    for (let k = 0; k <= n; k++) {
      const x = Math.round(ax + (bx - ax) * k / n), y = Math.round(ay + (by - ay) * k / n), tc = town.townCell(x, y), v = grid.getCell(c, x, y), fl = (v >> 20) & 15;
      if (tc >= TC.ROAD || fl & 4) why.add('route'); else if (tc === TC.LOT || tc === TC.WALL) why.add('maison');
      if ((v & 15) === 4 && !(fl & 4)) why.add('eau');
      if (!(fl & 1) && tc < TC.ROAD) why.add('perce');
    }
  }
  if (!q.some((v, i) => i % 3 === 2 && v & 1)) why.add('vide');
  for (const w of why) bad[w].push(at);
}
console.log(`graine ${seed}${want ? ' (' + want + ')' : ''} : ${runs} tracés (${stone} murets), ${posts} poteaux, ${spans} travées, ${gates} poteaux de barrière, ${leaves} battants`);
for (const [w, l] of Object.entries(bad)) console.log(`  ${w.padEnd(7)} ${String(l.length).padStart(4)}` + (l.length ? '  ' + l.slice(0, N).join(' ') : ''));
process.exit(bad.route.length + bad.maison.length + bad.eau.length + bad.perce.length ? 1 : 0);
