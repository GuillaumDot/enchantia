#!/usr/bin/env node
// scripts/make_decor.mjs — Fabrique les modèles du décor (arbres, maisons, murs, meubles, objets) : www/models/<clé>.glb.
// Chaque famille est un fichier scripts/decor/<famille>.mjs qui exporte MODELS = { clé: { spec, build(m) } } ; l'atelier commun est
// scripts/decor/kit.mjs. Chaque modèle a son contrat (spec : emprise, hauteur, triangles, nœuds, points d'abord), vérifié ici.
//   node scripts/make_decor.mjs                 tout refaire
//   node scripts/make_decor.mjs 'barrel|oak'    une partie (expression régulière sur la clé)
//   node scripts/make_decor.mjs --only trees    une famille (nom du fichier)
//   node scripts/make_decor.mjs --out /tmp/x    écrire ailleurs (essais) ; --list : mesures sans écrire ; --check : code 1 si un contrat casse
import fs from 'fs';
import path from 'path';
import { Model, ROOT } from './decor/kit.mjs';
import { perchOf } from './decor/perch.mjs';

const A = process.argv.slice(2), val = (f) => (A.includes(f) ? A[A.indexOf(f) + 1] : null), out = val('--out'), fam = val('--only'), list = A.includes('--list');
const re = new RegExp(A.find((a, i) => !a.startsWith('--') && !['--out', '--only'].includes(A[i - 1])) || '.'), dir = path.join(ROOT, 'scripts/decor');
let n = 0, bad = 0, kb = 0;
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.mjs') && !/^(kit|peek|perch|house_kit)\.mjs$/.test(f)).sort()) {
  if (fam && f !== fam + '.mjs') continue;
  const { MODELS } = await import(path.join(dir, f));
  for (const [key, def] of Object.entries(MODELS || {})) {
    if (!re.test(key)) continue;
    const m = new Model(key, def.spec || {}); def.build(m);
    const c = m.check(), r = (v) => v.toFixed(2); let w = list ? null : m.write(out || undefined);
    const p = w && perchOf(path.join(out || path.join(ROOT, 'www/models'), key + '.glb')); // perchoir dans une branche ou à côté de son appui : ramené au meilleur appui voisin
    if (p && p.best && p.best[3] > p.free - (p.dy === null || Math.abs(p.dy) >= 0.1 ? 9 : 0)) { m.socks.find((q) => q.name === 'sock_perch').at = p.best.slice(0, 3); w = m.write(out || undefined); }
    console.log(`${key.padEnd(26)} ${r(c.size[0])} x ${r(c.size[2])} x ${r(c.size[1])} m  emprise ${c.slice ? `${r(c.slice[2] - c.slice[0])} x ${r(c.slice[3] - c.slice[1])}` : 'aucune'}  ${String(c.tris).padStart(5)} tri${w ? `  ${w.kb.toFixed(0)} Ko` : ''}${c.bad.length ? '  ✗ ' + c.bad.join(' ; ') : ''}`);
    n++; bad += c.bad.length ? 1 : 0; kb += w ? w.kb : 0;
  }
}
console.log(`${n} modèle(s)${kb ? `, ${(kb / 1024).toFixed(2)} Mo` : ''}${bad ? `, ${bad} hors contrat` : ''}`);
if (bad && A.includes('--check')) process.exit(1);
