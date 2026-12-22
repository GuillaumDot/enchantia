#!/usr/bin/env node
// scripts/make_gear.mjs — Fabrique l'équipement (armes, boucliers, outils, sacs et fardeaux) à partir des fiches scripts/beings/gear/items :
// un modèle texturé par objet de base, tous dans www/models/gear_pack.glb (un maillage, un atlas), et leurs mesures dans
// www/src/gear_data.js (longueur, pointe, talon, prise, encombrement). Déterministe : mêmes fiches, même fichier.
//   node scripts/make_gear.mjs                       tout ; --dry n'écrit rien ; --out fichier.glb
//   node scripts/make_gear.mjs sword axe --dry --board /tmp/b.png    planche sans navigateur (profil et trois quarts), teinte fer
//   --atlas /tmp/a.png  l'atlas à plat ; --list  les clés ; --cell 200
// Fiche (coat.mjs item) : { key, family weapon | shield | tool | bag, tex (case de l'atlas), tris (budget), parts(K), paint(c, P), tint(tag, mat),
// sheath?, points? }. Repère d'une arme ou d'un outil : origine = prise de la main maîtresse, +Y vers la pointe ou le fer, +Z le tranchant ;
// bouclier : face +Z, haut +Y ; arc : corde côté -Z ; arbalète : dessus vers -Z ; sac : origine au contact du dos, +Z s'éloigne du corps.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { buildItem } from './beings/gear/build.mjs';
import { atlas, writePack } from './beings/gear/pack.mjs';
import { draw, writePng } from './beings/soft.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), argv = process.argv.slice(2), opt = (k, d = null) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; }, has = (k) => argv.includes('--' + k);
const VAL = ['out', 'board', 'atlas', 'cell'], want = argv.filter((a, i) => !a.startsWith('--') && !VAL.includes((argv[i - 1] || '').slice(2)));
const defs = []; for (const f of ['blades', 'hafted', 'poles', 'ranged', 'shields', 'tools', 'bags']) defs.push(...(await import('./beings/gear/items/' + f + '.mjs')).default);
const seen = new Set(); for (const d of defs) { if (seen.has(d.key)) { console.error('clé en double : ' + d.key); process.exit(1); } seen.add(d.key); }
if (has('list')) { console.log(defs.map((d) => d.key).join(' ')); process.exit(0); }
const list = want.length ? defs.filter((d) => want.includes(d.key) || want.includes(d.family)) : defs, items = []; let bad = 0;
for (const d of list) try { const R = buildItem(d); items.push(R); console.log(`${d.key.padEnd(12)} ${String(R.stats.tris).padStart(4)}/${d.tris} tris${R.stats.sheathTris ? ' + ' + R.stats.sheathTris : ''}  ${R.stats.verts} sommets  ${R.stats.texelsPerM} texels/m  long ${R.extras.arm.len}`); } catch (e) { bad++; console.log('✗ ' + d.key + ' : ' + e.message.replace(/^fiche \S+ : /, '')); }
if (opt('board')) { // une case par objet : profil (plan du coup) ; les longs objets sont couchés
  const S = +opt('cell', 200), cols = Math.min(8, Math.max(1, Math.ceil(Math.sqrt(items.length * 1.6)))), rows = Math.ceil(items.length / cols), W = cols * S, img = new Uint8Array(W * rows * S * 4);
  items.forEach((it, i) => { const pos = [], nor = [], uv = [], col = [], tri = []; for (const k of ['arm', 'sheath']) { const m = it.nodes[k]; if (!m) continue; const o = pos.length / 3, dz = k === 'sheath' ? -0.2 * Math.max(0.35, m.box[4] - m.box[1]) : 0; for (let j = 0; j < m.pos.length; j += 3) { pos.push(m.pos[j], m.pos[j + 1], m.pos[j + 2] + dz); const g = m.tint[j / 3] & 1 ? 0.62 : 1; col.push(g, g, g); } nor.push(...m.nor); uv.push(...m.uv); for (const t of m.tri) tri.push(t + o); }
    draw(img, W, { pos, nor, uv, col, tri, tex: it.tex }, it.def.family === 'bag' || it.def.family === 'shield' ? [0.6, 0.3, 1] : [1, 0.12, 0.35], (i % cols) * S, Math.floor(i / cols) * S, S, S); });
  writePng(opt('board'), W, rows * S, img); console.log('planche : ' + opt('board'));
}
if (bad) process.exit(1);
const A = atlas(items); console.log(`atlas ${A.w} × ${A.h}, rempli à ${Math.round(A.fill * 100)} %`); if (opt('atlas')) writePng(opt('atlas'), A.w, A.h, A.data);
if (!has('dry') && !want.length) {
  const out = path.resolve(opt('out', path.join(ROOT, 'www', 'models', 'gear_pack.glb'))), r = writePack(out, items, A); console.log(`${out} : ${items.length} objets, ${r.tris} triangles, ${r.verts} sommets, ${Math.round(r.bytes / 1024)} Ko (texture ${Math.round(r.tex / 1024)} Ko)`);
  const n2 = (v) => String(Math.round(v * 1000) / 1000), row = (it) => { const e = it.extras.arm, p = e.points, b = e.box, sh = it.extras.sheath; return `  ${it.key}: D(${n2(p.tip[1])}, ${n2(p.butt[1])}, [${b.map(n2)}]${p.grip2 || sh ? `, ${p.grip2 ? '[' + p.grip2.map(n2) + ']' : 0}` : ''}${sh ? `, [${n2(sh.box[1])}, ${n2(sh.box[4])}]` : ''})`; };
  fs.writeFileSync(path.join(ROOT, 'www', 'src', 'gear_data.js'), `// www/src/gear_data.js — Mesures de l'équipement, ÉCRITES par scripts/make_gear.mjs sur les modèles eux-mêmes (ne pas éditer à la main) :
// une seule source pour l'arme en main, au fourreau, au sol et dans la simulation. Repère : origine = prise de la main, +Y vers la pointe.
// GEAR_DATA[base] = { tip, butt (m le long de Y), len (hors tout), box [x0, y0, z0, x1, y1, z1], g2 (seconde main) | 0, sh [chape, bout] du fourreau | 0 }.
const D = (tip, butt, box, g2 = 0, sh = 0) => Object.freeze({ tip, butt, len: Math.round((box[4] - box[1]) * 1000) / 1000, box: Object.freeze(box), g2, sh });
export const GEAR_DATA = Object.freeze({
${items.map(row).join(',\n')}
});
`); console.log('www/src/gear_data.js écrit');
}
