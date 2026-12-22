#!/usr/bin/env node
// scripts/decor/peek.mjs — Regarder un modèle .glb sans l'ouvrir : taille, emprise de la tranche où passe un corps (0,12-1,8 m),
// nœuds, points d'abord, et par matière : triangles, teinte moyenne (hex sRGB de COLOR_0), boîte. Sert à refaire un modèle en
// gardant ce que le jeu en attend (nœuds, pivots, matières) et à comparer l'ancien et le nouveau.
//   node scripts/decor/peek.mjs prop_barrel [autre_clé…]      (clé de www/models, ou chemin d'un .glb ; --root /tmp/base : autre arbre)
import path from 'path';
import { glb, read, tris, socks } from '../../tools/lib/glb.mjs';
import { ROOT } from './kit.mjs';

const A = process.argv.slice(2), ri = A.indexOf('--root'), root = ri >= 0 ? A.splice(ri, 2)[1] : ROOT, r2 = (v) => Math.round(v * 100) / 100;
const hex = (c) => '#' + c.map((v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0')).join('');
for (const k of A) {
  const g = glb(k.endsWith('.glb') ? k : path.join(root, 'www/models', k + '.glb')), T = tris(g), J = g.json, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], s = [1e9, 1e9, -1e9, -1e9], M = new Map();
  for (const t of T) {
    const m = M.get(t.mat + ' @ ' + t.node) || M.set(t.mat + ' @ ' + t.node, { n: 0, b: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9] }).get(t.mat + ' @ ' + t.node); m.n++;
    for (const p of t) for (let j = 0; j < 3; j++) { b[j] = Math.min(b[j], p[j]); b[j + 3] = Math.max(b[j + 3], p[j]); m.b[j] = Math.min(m.b[j], p[j]); m.b[j + 3] = Math.max(m.b[j + 3], p[j]); }
    if (!t.soft && Math.max(t[0][1], t[1][1], t[2][1]) >= 0.12 && Math.min(t[0][1], t[1][1], t[2][1]) <= 1.8) for (const p of t) { s[0] = Math.min(s[0], p[0]); s[1] = Math.min(s[1], p[2]); s[2] = Math.max(s[2], p[0]); s[3] = Math.max(s[3], p[2]); }
  }
  const col = new Map(); // teinte moyenne par matière
  for (const me of J.meshes || []) for (const p of me.primitives) if (p.attributes.COLOR_0 !== undefined) {
    const n = J.accessors[p.attributes.COLOR_0].type === 'VEC4' ? 4 : 3, C = read(g, p.attributes.COLOR_0, n), nm = ((J.materials || [])[p.material] || {}).name || '', a = col.get(nm) || col.set(nm, [0, 0, 0, 0]).get(nm);
    for (let i = 0; i < C.length; i += n) { a[0] += C[i]; a[1] += C[i + 1]; a[2] += C[i + 2]; a[3]++; }
  }
  console.log(`${k} : ${r2(b[3] - b[0])} x ${r2(b[5] - b[2])} x ${r2(b[4] - b[1])} m (l x p x h), x ${r2(b[0])}..${r2(b[3])}, z ${r2(b[2])}..${r2(b[5])}, y ${r2(b[1])}..${r2(b[4])} ; ${T.length} triangles`);
  console.log(`  tranche 0,12-1,8 m (boîte large, sans découpe) : x ${r2(s[0])}..${r2(s[2])}, z ${r2(s[1])}..${r2(s[3])}`);
  console.log('  nœuds : ' + (J.nodes || []).map((n) => n.name + (n.translation ? ` (${n.translation.map(r2).join(', ')})` : '')).join(' · '));
  const so = socks(g); if (Object.keys(so).length) console.log('  abords : ' + Object.entries(so).map(([n, v]) => `${n} [${v.map(r2).join(', ')}]`).join(' · '));
  for (const [nm, m] of M) { const c = col.get(nm.split(' @ ')[0]); console.log(`  ${nm.padEnd(38)} ${String(m.n).padStart(5)} tri  ${c && c[3] ? hex(c.slice(0, 3).map((v) => v / c[3])) : '-------'}  x ${r2(m.b[0])}..${r2(m.b[3])}  y ${r2(m.b[1])}..${r2(m.b[4])}  z ${r2(m.b[2])}..${r2(m.b[5])}`); }
}
