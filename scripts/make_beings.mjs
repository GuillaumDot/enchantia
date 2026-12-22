#!/usr/bin/env node
// scripts/make_beings.mjs — Fabrique les modèles des êtres (www/models/<clé>.glb) à partir de leurs fiches scripts/beings/species/*.mjs :
// un corps d'un seul tenant, sa texture peinte, son squelette et ses poids de peau. Déterministe : même fiche, même fichier.
//   node scripts/make_beings.mjs                 toutes les espèces
//   node scripts/make_beings.mjs wolf fox        celles-là seulement
//   --sheet /tmp/x.png   planche d'aperçu sans navigateur (trois quarts, profil, face, dessus) ; plusieurs espèces : x_<espèce>.png
//   --pose trot|walk|gallop|tuck|graze|look|rear   aperçu posé comme le pilote du jeu (défaut : rest) ; --poses : une planche par pose
//   --views q34,side,front,top,back,q34b,low       vues de la planche ; --cell 420x340
//   --board /tmp/b.png   planche complète en une image : repos (trois quarts, profil, face, dessus) + pas, galop, museau au sol, trois quarts arrière
//   --dry                n'écrit pas le .glb (aperçu seul) ; --out dossier (défaut www/models) ; --tex f.png : la texture à plat
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { buildBeing } from './beings/build.mjs';
import { sheet, writePng, draw } from './beings/soft.mjs';
import { posed, POSES } from './beings/pose.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '..'), SP = path.join(HERE, 'beings', 'species');
const argv = process.argv.slice(2), opt = (k, d = null) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; }, has = (k) => argv.includes('--' + k);
const VAL = ['sheet', 'pose', 'views', 'cell', 'out', 'tex', 'board'], kinds = argv.filter((a, i) => !a.startsWith('--') && !VAL.includes((argv[i - 1] || '').slice(2)));
const all = fs.readdirSync(SP).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4)).sort(), list = kinds.length ? kinds : all;
const out = path.resolve(opt('out', path.join(ROOT, 'www', 'models'))), sh = opt('sheet'), views = (opt('views', 'q34,side,front,top')).split(','), [cw, ch] = opt('cell', '420x340').split('x').map(Number);
function board(R, file) { // 4 × 2 vues à la même échelle
  const cells = [['rest', 'q34'], ['rest', 'side'], ['rest', 'front'], ['rest', 'top'], ['walk', 'side'], ['gallop', 'side'], ['graze', 'side'], ['look', 'q34b']], W = cw * 4, H = ch * 2, img = new Uint8Array(W * H * 4), m = R.mesh; let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (let i = 0; i < m.pos.length; i += 3) for (let j = 0; j < 3; j++) { mn[j] = Math.min(mn[j], m.pos[i + j]); mx[j] = Math.max(mx[j], m.pos[i + j]); }
  const fit = Math.min(cw, ch) * 0.8 / Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]);
  cells.forEach(([p, v], i) => draw(img, W, R.bones ? posed(R, p) : m, v, (i % 4) * cw, ((i / 4) | 0) * ch, cw, ch, { fit }));
  return writePng(file, W, H, img);
}
let bad = 0;
for (const k of list) {
  if (!all.includes(k)) { console.error('espèce inconnue : ' + k + ' (connues : ' + all.join(' ') + ')'); bad++; continue; }
  const def = (await import(pathToFileURL(path.join(SP, k + '.mjs')).href)).default;
  const R = buildBeing(def, { out: has('dry') ? null : path.join(out, def.key + '.glb') }), s = R.stats;
  console.log(`${k.padEnd(8)} ${String(s.tris).padStart(5)} tris ${String(s.verts).padStart(5)} sommets  L ${s.size[2].toFixed(2)} × l ${s.size[0].toFixed(2)} × H ${s.size[1].toFixed(2)} m  ${s.charts} nappes ${s.texelsPerM} tx/m rempli ${Math.round(s.fill * 100)} %` + (s.bytes ? `  ${(s.bytes / 1024).toFixed(0)} Ko (texture ${(s.texBytes / 1024).toFixed(0)} Ko ${s.mime})` : '') + (s.lost ? `  ⚠ ${s.lost} morceau(x) détaché(s) perdu(s)` : '') + `  ${s.ms} ms` + (R.extras.quad ? `  quad ${JSON.stringify(R.extras.quad)}` : ''));
  if (opt('board')) board(R, list.length > 1 ? opt('board').replace(/\.png$/, '_' + k + '.png') : opt('board'));
  if (opt('tex')) writePng(opt('tex'), R.tex.w, R.tex.h, R.tex.data);
  if (sh) { const base = list.length > 1 ? sh.replace(/\.png$/, '_' + k + '.png') : sh;
    for (const p of has('poses') ? Object.keys(POSES) : [opt('pose', 'rest')]) sheet(posed(R, p), has('poses') ? base.replace(/\.png$/, '_' + p + '.png') : base, { views, cw, ch }); }
}
process.exit(bad ? 1 : 0);
