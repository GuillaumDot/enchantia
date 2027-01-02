#!/usr/bin/env node
// scripts/make_humans.mjs — Atelier des humains : corps (homme, femme, enfants, nourrisson), armures, casques, habits, coiffures.
//   node scripts/make_humans.mjs [clés] [--dir www/models] [--from dossier des modèles d'origine] [--jobs 4]     sans clé : tout
//   clés : human_base_m …, hm_tunic … (les deux niveaux de détail), ou les mots corps, habits
// Le squelette, les prises et les clips viennent du fichier déjà servi (hglb.graft) ; seule la peau est refaite. Modules : scripts/beings/human/.
// `sculpt` : un corps sculpté à la main (Blender), vu de près avec son squelette complet ; de loin, celui des volumes.
import { crane } from './beings/human/sculpt/crane.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { man, woman, child, ADULT, CHILD } from './beings/human/flesh.mjs';
import { buildBody } from './beings/human/body.mjs';
import { writeFace, saveGeo } from './beings/human/face.mjs';
import { writeSkin } from './beings/human/sculpt/peau.mjs';
import { writeId } from './beings/human/sculpt/identite.mjs';
import { buildInfant } from './beings/human/infant.mjs';
import { spawn } from 'node:child_process';
import { withBones, restBones } from './beings/human/sculpt/bones.mjs';
import { moveBones } from './beings/human/sculpt/tete.mjs';
import { WEAR, sewPiece } from './beings/human/wear/build.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), DIR = path.resolve(opt('--dir', path.join(ROOT, 'www/models'))), FROM = path.resolve(opt('--from', path.join(ROOT, 'www/models')));
const head = (x, y) => (y > 1.55 ? 4 : Math.abs(x) > 0.255 && y < 0.92 ? 2.5 : 1), small = (x, y) => (y > 0.86 ? 4 : Math.abs(x) > 0.14 && y < 0.52 ? 2 : 1);
const BODY = {
  human_base_m: { sheet: man, tris: 5200, face: 'sculpt_m', sculpt: 'homme.glb', head: 'm', cut: 1.535 }, human_base_m_lod1: { sheet: man, tris: 1700, face: 'adult_m' }, human_base_f: { sheet: woman, tris: 5200, unit: 17 / 18, face: 'sculpt_f', sculpt: 'femme.glb', head: 'f', cut: 1.54 }, human_base_f_lod1: { sheet: woman, tris: 1700, unit: 17 / 18, face: 'adult_f' },
  human_child: { sheet: () => child(), tris: 5200, kid: 1, face: 'sculpt_c', sculpt: 'enfant.glb', head: 'c', cut: 0.847 }, human_child_f: { sheet: () => child(true), tris: 5200, kid: 1, face: 'sculpt_cf', sculpt: 'enfant.glb', head: 'cf', cut: 0.847 },
  human_child_lod1: { src: 'human_child', sheet: () => child(), tris: 2300, kid: 1, face: 'child' }, human_child_f_lod1: { src: 'human_child_f', sheet: () => child(true), tris: 2300, kid: 1, face: 'child_f' }, human_infant: { infant: 1 },
};
crane.dir = DIR;
const GEO = path.join(DIR, '../src/face_data.js'); // repères des visages, à côté des modèles servis (un essai dans un autre --dir n'y touche pas)
const JOBS = +opt('--jobs', 0) || 0, words = argv.filter((a) => a[0] !== '-'), all = [...Object.keys(BODY), ...Object.keys(WEAR)], want = words.length ? all.filter((k) => words.includes(k) || words.includes(k in BODY ? 'corps' : 'habits')) : all;
for (const w of words) if (!/^(corps|habits)$/.test(w) && !all.includes(w)) { console.error('clé inconnue : ' + w); process.exit(1); }
if (JOBS > 1) { // autant de processus que demandé, chacun ses pièces
  const codes = [], skull = (k) => /^human_base_[mf]$/.test(k); // les deux têtes d'abord : cheveux et barbes se posent dessus (sculpt/crane.mjs)
  for (const set of [want.filter(skull), want.filter((k) => !skull(k))]) { const L = Array.from({ length: JOBS }, () => []); set.forEach((k, i) => L[i % JOBS].push(k)); codes.push(...await Promise.all(L.filter((l) => l.length).map((l) => new Promise((res) => spawn(process.execPath, [fileURLToPath(import.meta.url), ...l, '--dir', DIR, '--from', FROM, ...(argv.includes('--no-skin') ? ['--no-skin'] : [])], { stdio: 'inherit' }).on('exit', res))))); } process.exit(codes.some((c) => c) ? 1 : 0);
}
for (const k of want) {
  const t = Date.now(), said = (r, n) => console.log(`${n} : ${r.tris} triangles, ${r.verts} sommets, ${(r.bytes / 1024).toFixed(0)} Ko, ${((Date.now() - t) / 1000).toFixed(1)} s`);
  if (WEAR[k]) { for (const lod of [0, 1]) said(sewPiece(k, lod, FROM, DIR), k + (lod ? '_lod1' : '')); continue; }
  const d = BODY[k], f = path.join(FROM, (d.src || k) + '.glb');
  if (d.infant) { const r = buildInfant(f, path.join(DIR, k + '.glb'), path.join(DIR, '../textures/humans/face_infant_albedo.webp')); saveGeo(GEO, 'infant', r.geo); said(r, k); continue; }
  const tmp = d.sculpt && path.join(os.tmpdir(), `${k}_${process.pid}.glb`), stone = d.sculpt && path.join(ROOT, 'scripts/beings/human/sculpt', d.sculpt), bones = tmp && restBones(stone, d.kid ? CHILD : ADULT, d.unit); if (tmp) { bones.finish = d.finish; if (d.head) { moveBones(bones, d.head); bones.cut = bones.face.cut = d.cut; } withBones(f, tmp, bones.bones, d.unit); } // corps sculpté : les 57 os ajoutés sous ceux du fichier servi
  const r = buildBody({ src: tmp || f, sculpt: stone, skeleton: bones, morphSrc: path.join(FROM, (d.src || k).replace('_lod1', '') + '.glb'), out: path.join(DIR, k + '.glb'), B: d.sheet(), J: d.kid ? CHILD : ADULT, h: d.kid ? 0.0028 : 0.004, tris: d.tris, m: d.kid ? 0.58 : 1, unit: d.unit, bind: !!d.kid, weight: d.kid ? small : head }); if (tmp) fs.unlinkSync(tmp);
  if (d.face) saveGeo(GEO, d.face, writeFace(d.face, r, path.join(DIR, '../textures/humans', `face_${d.face}_albedo.webp`), bones && bones.face, d.head && ((file) => { if (!argv.includes('--no-skin')) writeSkin(d.head, file); })), d.head && writeId(d.head, r, path.join(DIR, '../textures/humans', `face_${d.face}_id.webp`))); said(r, k);
}
