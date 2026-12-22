#!/usr/bin/env node
// tools/bodies.mjs — Gabarit de chaque être, mesuré sur son modèle (www/models/beast_*.glb, human_*.glb) : écrit www/src/body_data.js,
// seule source des tailles de corps (rayon en simulation et à l'écran, longueur, hauteur, œil). À relancer après make_beings.mjs.
//   node tools/bodies.mjs            mesure et écrit body_data.js
//   node tools/bodies.mjs --check    code de sortie 1 si body_data.js ne correspond plus aux modèles, ou si un modèle est mal posé
//   node tools/bodies.mjs --show     mesure et affiche, sans écrire ; --root DIR : un autre arbre
// r : demi-largeur du tronc (98e centile de |x| ; ni bras, ni ailes, ni bois, ni queue, ni équipement) ; zf / zb : museau et croupe (m
// devant / derrière l'origine, queue comprise pour qui n'a pas de pattes) ; h : hauteur sans bois ni cornes ; eye : hauteur de l'œil.
import fs from 'node:fs';
import path from 'node:path';
import { readGlb, restVertices } from './lib/glb.mjs';
import { ROOT, paint } from './lib/repo.mjs';

const arg = process.argv.slice(2), root = arg.includes('--root') ? path.resolve(arg[arg.indexOf('--root') + 1]) : ROOT, DIR = path.join(root, 'www', 'models'), OUT = path.join(root, 'www', 'src', 'body_data.js');
const TRUNK = /^(Spine|Hip\d|Hips|Chest)$/, up = (v) => Math.ceil(v * 100 - 0.05) / 100, p98 = (a) => { a.sort((u, v) => u - v); return a[Math.floor(a.length * 0.98)] || 0; }, bad = [];
const HUMANS = { human: 'human_base_m', human_f: 'human_base_f', child: 'human_child', child_f: 'human_child_f', infant: 'human_infant' };

function measure(key, file, beast) {
  const V = [], trunk = [], fat = []; let zf = 0, zb = 0, h = 0, w = 0, y0 = 9, ey = 0, en = 0, cx = 0;
  restVertices(readGlb(path.join(DIR, file + '.glb')), (x, y, z, bone, mat, node, morph) => {
    const eye = /^eye/.test(mat), horn = /antler|horn_|_horn$/.test(mat) && !/leg|beak/.test(mat); if (eye) { ey += y; en++; }
    V.push([x, y, z, bone]); y0 = Math.min(y0, y); if (!horn) h = Math.max(h, y);
    if (bone !== 'Tail' && !horn) { zf = Math.max(zf, z); zb = Math.max(zb, -z); } w = Math.max(w, Math.abs(x));
    if (!bone || TRUNK.test(bone)) { trunk.push(Math.abs(x)); cx += x; if (!beast) fat.push(Math.abs(morph('Fat')[0])); }
  });
  const r = p98(trunk), d = { r: up(r), zf: up(zf), zb: up(zb), h: up(h), eye: up(en ? ey / en : h * 0.925) };
  if (!beast) { d.w = up(w * 2); d.fat = Math.max(0, up(p98(fat) - r)); }
  if (y0 < -0.02 || y0 > 0.02) bad.push(`${key} : les pieds sont à ${y0.toFixed(3)} m du sol`);
  if (!/wyrm|eel/.test(key) && Math.abs(cx / trunk.length) > 0.02) bad.push(`${key} : le tronc n'est pas centré (${(cx / trunk.length).toFixed(3)} m)`);
  return d;
}

// Contrat d'une bête articulée (beast_quad.readyTemplate) : douze os sans rotation de repos, extras.quad ; un rigide porte _SEG ou rien.
const BONES = ['Root', 'Spine', 'Hip0', 'Knee0', 'Hip1', 'Knee1', 'Hip2', 'Knee2', 'Hip3', 'Knee3', 'Neck', 'Tail'];
function contract(k) {
  const J = readGlb(path.join(DIR, 'beast_' + k + '.glb')).json, sk = J.skins && J.skins[0];
  if (/^(chicken|wyrm|eel)$/.test(k)) { if (k !== 'chicken' && !J.meshes.some((m) => m.primitives.some((p) => p.attributes._SEG !== undefined))) bad.push(k + ' : attribut _SEG absent (ondulation)'); return; }
  const nm = sk ? sk.joints.map((j) => J.nodes[j]) : []; for (const b of BONES) { const n = nm.find((x) => x.name === b); if (!n) bad.push(`${k} : os ${b} absent`); else if (n.rotation && Math.abs(n.rotation[3]) < 0.9999) bad.push(`${k} : ${b} a une rotation de repos`); }
  if (!J.nodes.some((n) => n.extras && n.extras.quad && n.extras.quad.hipH > 0)) bad.push(k + ' : extras.quad absent');
}
// Le harnais (gfx_harness.TACK) touche le cheval : chaque point à moins de 9 cm de sa peau (mors, dos, flancs, croupe).
function tack() {
  const f = path.join(root, 'www', 'src', 'gfx_harness.js'), m = /TACK = Object\.freeze\((\{[^}]*\})\)/.exec(fs.readFileSync(f, 'utf8')); if (!m) return bad.push('gfx_harness.js : TACK introuvable');
  const T = new Function('return ' + m[1])(), V = []; restVertices(readGlb(path.join(DIR, 'beast_horse.glb')), (x, y, z) => V.push([x, y, z]));
  for (const k of ['girth', 'back', 'belly', 'bit', 'neck', 'key', 'hip', 'rump', 'croup', 'chin']) { const P = T[k], d = Math.min(...V.map((v) => Math.hypot(v[0] - P[0], v[1] - P[1], v[2] - P[2]))); if (d > 0.09) bad.push(`harnais : ${k} à ${d.toFixed(2)} m du cheval`); }
}

const kinds = fs.readdirSync(DIR).filter((f) => /^beast_\w+\.glb$/.test(f)).map((f) => f.slice(6, -4)).sort(), D = {};
for (const k of kinds) { D[k] = measure(k, 'beast_' + k, true); contract(k); } tack();
for (const k in HUMANS) D[k] = measure(k, HUMANS[k], false);
const line = (k) => `  ${k}: { ${Object.entries(D[k]).map(([f, v]) => `${f}: ${v}`).join(', ')} }`;
const text = `// www/src/body_data.js — Gabarit de chaque être mesuré sur son modèle 3D (CORE pur). ÉCRIT PAR tools/bodies.mjs : ne pas retoucher à la main.
// Adulte à l'échelle 1, au repos, en mètres. r : demi-largeur du tronc (sans bras, bois, ailes, queue ni équipement) ; zf / zb : du centre au
// museau / à la croupe ; h : hauteur sans les bois ; eye : hauteur de l'œil ; humains : w = largeur bras compris, fat = ce qu'un gros ajoute à r.
export const BODY_DATA = Object.freeze({
${Object.keys(D).map(line).join(',\n')}
});
`;
if (arg.includes('--show')) console.log(Object.keys(D).map(line).join('\n'));
const old = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
if (arg.includes('--check')) { if (old !== text) bad.push('body_data.js ne correspond plus aux modèles : node tools/bodies.mjs'); }
else if (!arg.includes('--show') && old !== text) { fs.writeFileSync(OUT, text); console.log('écrit : www/src/body_data.js'); }
for (const b of bad) console.log(paint(31, '✗ ') + b);
if (!bad.length) console.log(paint(32, '✓ ') + `${Object.keys(D).length} gabarits d'êtres mesurés`);
process.exitCode = bad.length ? 1 : 0;
