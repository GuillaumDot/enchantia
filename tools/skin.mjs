#!/usr/bin/env node
// tools/skin.mjs — Les poids des pièces portées (www/models/hm_*.glb, LOD0 et LOD1) après cloth_fit.fitSkirt, mesurés sur les vrais
// sommets, sans navigateur : ce que le jeu fait au chargement (human_rig.bindPiece), rejoué en mémoire. Cherche ce qui finit par
// traverser en mouvement : un sommet de manche (lié au bras ou à la main dans le modèle) qui reçoit un poids de cuisse suit la jambe
// au lieu du bras ; une pièce à pans (variante _f) absente de la table FIT pend du bassin comme une planche.
//   node tools/skin.mjs                 une ligne par pièce : sommets repris, sommets de bras qui suivent une jambe, part au plus
//   node tools/skin.mjs --check         code de sortie 1 s'il reste un sommet de bras lié à une jambe ou une variante oubliée
//   node tools/skin.mjs --only robe     filtre sur le nom ; --root /tmp/base : les modèles et cloth_fit.js d'un autre arbre (avant/après)
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { ROOT } from './lib/repo.mjs';

const argv = process.argv.slice(2), opt = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; }, CHECK = argv.includes('--check');
const BASE = opt('--root') || ROOT, ONLY = opt('--only'), DIR = path.join(BASE, 'www', 'models');
const { FIT, fitSkirt } = await import(pathToFileURL(path.join(BASE, 'www', 'src', 'cloth_fit.js')).href);
const ARM = /^(UpperArm|LowerArm|Hand)_/, LEG = /^(UpperLeg|LowerLeg|Foot)_/;

function glb(file) { // { json, bin } d'un .glb (comme tools/foot.mjs)
  const b = fs.readFileSync(file), jl = b.readUInt32LE(12), json = JSON.parse(b.subarray(20, 20 + jl).toString('utf8'));
  const o = 20 + jl, bl = b.readUInt32LE(o); return { json, bin: b.subarray(o + 8, o + 8 + bl) };
}
const N = { 5126: [4, (d, o) => d.readFloatLE(o), 1], 5122: [2, (d, o) => d.readInt16LE(o), 32767], 5123: [2, (d, o) => d.readUInt16LE(o), 65535], 5120: [1, (d, o) => d.readInt8(o), 127], 5121: [1, (d, o) => d.readUInt8(o), 255], 5125: [4, (d, o) => d.readUInt32LE(o), 1] };
function read(g, ai, comps) { // accesseur -> Float64Array (normalisé si besoin)
  const a = g.json.accessors[ai], v = g.json.bufferViews[a.bufferView], [sz, rd, mx] = N[a.componentType];
  const stride = v.byteStride || sz * comps, base = (v.byteOffset || 0) + (a.byteOffset || 0), out = new Float64Array(a.count * comps);
  for (let i = 0; i < a.count; i++) for (let c = 0; c < comps; c++) { const x = rd(g.bin, base + i * stride + c * sz); out[i * comps + c] = a.normalized ? x / mx : x; }
  return out;
}
const attr = (arr, k) => ({ count: arr.length / k, array: arr, getX: (i) => arr[i * k], getY: (i) => arr[i * k + 1], getZ: (i) => arr[i * k + 2], setX: (i, v) => { arr[i * k] = v; }, setZ: (i, v) => { arr[i * k + 2] = v; },
  getComponent: (i, c) => arr[i * k + c], setComponent: (i, c, v) => { arr[i * k + c] = v; } });
const wOf = (SI, SW, i, bones, re) => { let s = 0; for (let c = 0; c < 4; c++) if (re.test(bones[SI.getComponent(i, c)] || '')) s += SW.getComponent(i, c); return s; };

const files = fs.readdirSync(DIR).filter((f) => /^hm_.*\.glb$/.test(f) && (!ONLY || f.includes(ONLY))).sort(), rows = [];
for (const f of files) {
  const key = f.replace(/(_lod1)?\.glb$/, ''), g = glb(path.join(DIR, f)), skin = g.json.skins && g.json.skins[0]; if (!skin) continue;
  const bones = skin.joints.map((j) => g.json.nodes[j].name);
  for (const m of g.json.meshes) for (const p of m.primitives) {
    const A = p.attributes; if (A.JOINTS_0 === undefined || A.WEIGHTS_0 === undefined) continue;
    const wa = g.json.accessors[A.WEIGHTS_0], W = read(g, A.WEIGHTS_0, 4); if (wa.componentType !== 5126 && !wa.normalized) for (let i = 0; i < W.length; i++) W[i] /= N[wa.componentType][2];
    const geo = { attributes: { position: attr(read(g, A.POSITION, 3), 3), skinIndex: attr(read(g, A.JOINTS_0, 4), 4), skinWeight: attr(W, 4) } }, SI = geo.attributes.skinIndex, SW = geo.attributes.skinWeight;
    const arm0 = Float64Array.from({ length: SI.count }, (_, i) => wOf(SI, SW, i, bones, ARM)), leg0 = Float64Array.from({ length: SI.count }, (_, i) => wOf(SI, SW, i, bones, LEG));
    const n = fitSkirt(key, geo, bones); let bad = 0, worst = 0, mixed = 0;
    for (let i = 0; i < SI.count; i++) {
      const add = wOf(SI, SW, i, bones, LEG) - leg0[i]; if (add <= 1e-4) continue;
      if (arm0[i] > 1e-4) { bad++; worst = Math.max(worst, add); if (arm0[i] < 0.5) mixed++; }
    }
    rows.push({ f, key, v: SI.count, n, bad, mixed, worst, fit: !!FIT[key] });
  }
}
const lost = rows.filter((r) => !r.fit && /_f$/.test(r.key) && FIT[r.key.replace(/_f$/, '')]); // variante (femme) d'une pièce à pans, oubliée
let total = 0;
for (const r of rows) { total += r.bad; if (r.n || r.bad || lost.includes(r)) console.log(`${r.f.padEnd(28)} ${String(r.v).padStart(5)} sommets · repris ${String(r.n).padStart(4)} · bras -> jambe ${r.bad}${r.bad ? ` (dont ${r.mixed} à moins de 50 % de bras, au plus ${(r.worst * 100).toFixed(2)} %)` : ''}${lost.includes(r) ? ' · ABSENTE de FIT' : ''}`); }
console.log(`${rows.length} pièces · ${total} sommets de bras ou de main qui suivent une jambe · ${lost.length} variantes à pans absentes de FIT`);
if (CHECK && (total || lost.length)) process.exit(1);
