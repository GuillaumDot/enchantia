#!/usr/bin/env node
// scripts/make_items.mjs — Fabrique le pack des objets posés au sol et sur les étals (scripts/beings/items/*.mjs) :
// un seul maillage et un atlas 1024 × 1024 embarqué dans www/models/item_pack.glb, sur le modèle exact de scripts/make_gear.mjs.
//   node scripts/make_items.mjs                       écrit www/models/item_pack.glb ; --dry n'écrit rien
//   node scripts/make_items.mjs --board b.png         planche trois quarts + dessus, avec corps témoin de 1,80 m
//   node scripts/make_items.mjs --atlas a.png         atlas 1024 × 1024 à plat ; --list les clés
//   node scripts/make_items.mjs --tiny t.png --dry    chaque objet à 5 points d'écran de haut : deux masses de couleur ou une seule (✗)
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { buildItem } from './beings/gear/build.mjs';
import { shelves, PLAIN } from './beings/gear/pack.mjs';
import { encodeTexture } from './beings/glb.mjs';
import { draw, writePng } from './beings/soft.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2), opt = (k, d = null) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; }, has = (k) => argv.includes('--' + k);
const defs = [];
for (const f of ['food', 'craft', 'misc']) defs.push(...(await import('./beings/items/' + f + '.mjs')).default);
const seen = new Set();
for (const d of defs) { if (seen.has(d.key)) { console.error('clé en double : ' + d.key); process.exit(1); } seen.add(d.key); }
if (has('list')) { console.log(defs.map((d) => d.key).join(' ')); process.exit(0); }

const items = []; let bad = 0;
for (const d of defs) {
  try {
    const R = buildItem(d);
    if (R.stats.tris < 60 || R.stats.tris > 250) throw new Error(R.stats.tris + ' triangles hors plage 60..250');
    items.push(R);
    console.log(`${d.key.padEnd(14)} ${String(R.stats.tris).padStart(3)} tris  ${String(R.stats.verts).padStart(3)} sommets  ${String(R.stats.texelsPerM).padStart(4)} texels/m  box ${R.extras.arm.box.map((v) => v.toFixed(2)).join(' ')}`);
  } catch (e) { bad++; console.log('✗ ' + d.key + ' : ' + e.message.replace(/^fiche \S+ : /, '')); }
}
if (bad) process.exit(1);

// Atlas 1024 × 1024 exact (cases 128 × 128)
function buildAtlas1024(list) {
  const L = shelves(list.map((it) => [it.key, it.tex.w]), 1024);
  const w = 1024, h = Math.max(1024, L.h), img = new Uint8Array(w * h * 4).fill(255);
  for (const it of list) { const [x, y, s] = L.at.get(it.key); for (let j = 0; j < s; j++) img.set(it.tex.data.subarray(j * s * 4, (j + 1) * s * 4), ((y + j) * w + x) * 4); }
  return { w, h, at: L.at, fill: list.reduce((a, it) => a + it.tex.w * it.tex.w, 0) / (w * h), data: img };
}

function writeItemPack(file, list, A, quality = 88) {
  const pos = [], nor = [], uv = [], idx = [], out = {}; let M = 0;
  for (const it of list) for (const v of it.nodes.arm.pos) M = Math.max(M, Math.abs(v));
  for (const it of list) {
    const m = it.nodes.arm, cell = A.at.get(it.key), v0 = pos.length / 3, i0 = idx.length, n = m.pos.length / 3, T = [[], [], []];
    for (let i = 0; i < n * 3; i++) { pos.push(Math.round(m.pos[i] / M * 32767)); nor.push(Math.max(-127, Math.min(127, Math.round(m.nor[i] * 127)))); }
    for (let i = 0; i < n; i++) uv.push(Math.round((cell[0] + m.uv[i * 2] * cell[2]) / A.w * 65535), Math.round((cell[1] + m.uv[i * 2 + 1] * cell[2]) / A.h * 65535));
    for (let t = 0; t < m.tri.length; t += 3) T[m.tint[m.tri[t]] & 1 ? 2 : m.tint[m.tri[t]] & 2 ? 1 : 0].push(m.tri[t], m.tri[t + 1], m.tri[t + 2]);
    idx.push(...T[0], ...T[1], ...T[2]);
    out[it.key] = { v: [v0, n], i: [i0, T[0].length, T[1].length, T[2].length], box: it.extras.arm.box };
  }
  const nv = pos.length / 3, chunks = [], views = []; let off = 0;
  const view = (buf, stride) => { const pad = (4 - buf.length % 4) % 4; views.push({ buffer: 0, byteOffset: off, byteLength: buf.length, ...(stride ? { byteStride: stride, target: 34962 } : {}) }); chunks.push(buf, Buffer.alloc(pad)); off += buf.length + pad; return views.length - 1; };
  const pb = Buffer.alloc(nv * 8), nb = Buffer.alloc(nv * 4), ub = Buffer.alloc(nv * 4), mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (let i = 0; i < nv; i++) { for (let j = 0; j < 3; j++) { const v = pos[i * 3 + j]; pb.writeInt16LE(v, i * 8 + j * 2); nb.writeInt8(nor[i * 3 + j], i * 4 + j); if (v < mn[j]) mn[j] = v; if (v > mx[j]) mx[j] = v; } ub.writeUInt16LE(uv[i * 2], i * 4); ub.writeUInt16LE(uv[i * 2 + 1], i * 4 + 2); }
  const ib = Buffer.from(Uint16Array.from(idx).buffer), tex = encodeTexture(A, quality);
  const acc = [
    { bufferView: view(pb, 8), componentType: 5122, normalized: true, count: nv, type: 'VEC3', min: mn, max: mx },
    { bufferView: view(nb, 4), componentType: 5120, normalized: true, count: nv, type: 'VEC3' },
    { bufferView: view(ub, 4), componentType: 5123, normalized: true, count: nv, type: 'VEC2' },
    { bufferView: view(ib), componentType: 5123, count: idx.length, type: 'SCALAR' }
  ];
  const ext = ['KHR_mesh_quantization', ...(tex.mime === 'image/webp' ? ['EXT_texture_webp'] : [])];
  const json = {
    asset: { generator: 'enchantia scripts/make_items.mjs', version: '2.0' }, extensionsUsed: ext, extensionsRequired: ext,
    scene: 0, scenes: [{ nodes: [0] }],
    nodes: [{ name: 'item_pack', mesh: 0, scale: [M, M, M], extras: { items: out, scale: M } }],
    meshes: [{ name: 'item_pack', primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0, mode: 4 }] }],
    materials: [{ name: 'item_atlas', pbrMetallicRoughness: { baseColorTexture: { index: 0 }, roughnessFactor: 0.82, metallicFactor: 0 } }],
    samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }],
    images: [{ name: 'item_albedo', mimeType: tex.mime, bufferView: view(tex.bytes) }],
    textures: [tex.mime === 'image/webp' ? { sampler: 0, extensions: { EXT_texture_webp: { source: 0 } } } : { sampler: 0, source: 0 }],
    accessors: acc, bufferViews: views
  };
  const bin = Buffer.concat(chunks); json.buffers = [{ byteLength: bin.length }];
  let jb = Buffer.from(JSON.stringify(json)); jb = Buffer.concat([jb, Buffer.alloc((4 - jb.length % 4) % 4, 0x20)]);
  const u32 = (...a) => { const b = Buffer.alloc(a.length * 4); a.forEach((v, i) => b.writeUInt32LE(v, i * 4)); return b; };
  const all = Buffer.concat([u32(0x46546c67, 2, 28 + jb.length + bin.length, jb.length, 0x4e4f534a), jb, u32(bin.length, 0x004e4942), bin]);
  fs.writeFileSync(file, all); return { bytes: all.length, verts: nv, tris: idx.length / 3, tex: tex.bytes.length, scale: M };
}

// Planche : 2 vues par objet (trois quarts + dessus) + corps témoin de 1,80 m à l'échelle à droite
if (opt('board')) {
  const S = +opt('cell', 140), cols = 8, rows = Math.ceil(items.length / cols), W = cols * S * 2 + S * 2, H = rows * S;
  const img = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) { img[i * 4] = 32; img[i * 4 + 1] = 36; img[i * 4 + 2] = 44; img[i * 4 + 3] = 255; }
  items.forEach((it, i) => {
    const m = it.nodes.arm, col = [];
    for (let j = 0; j < m.pos.length; j += 3) { const g = m.tint[j / 3] & 1 ? 0.68 : 1; col.push(g, g, g); }
    const mesh = { pos: m.pos, nor: m.nor, uv: m.uv, col, tri: m.tri, tex: it.tex };
    const cx = (i % cols) * S * 2, cy = Math.floor(i / cols) * S;
    draw(img, W, mesh, [0.75, 0.55, 0.85], cx, cy, S, S);       // trois quarts
    draw(img, W, mesh, [0.02, 1.0, 0.12], cx + S, cy, S, S);    // dessus
  });
  // Corps témoin de 1,80 m + quelques objets à ses pieds à vraie échelle
  const wit = buildItem({ key: 'witness', family: 'bag', tex: 96, tris: 400, tint: () => false, paint: () => [0.52, 0.54, 0.58], parts: (K) => {
    K.lathe([[0, 0], [0.16, 0], [0.14, 0.85], [0.22, 1.38], [0.18, 1.48], [0.06, 1.54], [0.11, 1.66], [0.08, 1.78], [0, 1.8]], { seg: 10, squash: [1.1, 0.68], uv: 'roll', tag: 'body', mat: 'cloth' });
  } });
  const wm = wit.nodes.arm, wcol = new Array(wm.pos.length).fill(1);
  draw(img, W, { pos: wm.pos, nor: wm.nor, uv: wm.uv, col: wcol, tri: wm.tri, tex: wit.tex }, [0.55, 0.35, 1], cols * S * 2, 0, S * 2, H);
  writePng(opt('board'), W, H, img); console.log('planche : ' + opt('board'));
}

// Lisibilité de loin : chaque objet ramené à 5 points d'écran de haut (vue trois quarts), puis agrandi 14 fois. Mesure sur ces points :
// les points pleins partagés en deux masses de couleur ; écart sous 100 ou petite masse sous 20 % : une seule masse (✗), l'objet ne tient alors que par sa silhouette.
const DEMO = { flask: [0.5, 0.2, 0.28], vial: [0.72, 0.12, 0.2], ore: [0.76, 0.48, 0.24], garb_folded: [0.3, 0.42, 0.62] }; // teinte d'essai des lots teintés
if (opt('tiny')) {
  const S = 140, Z = 14, cols = 8, rows = Math.ceil(items.length / cols), CW = 9 * Z, W = cols * CW, H = rows * CW, out = new Uint8Array(W * H * 4), BG = [32, 36, 44]; let weak = 0;
  for (let i = 0; i < W * H; i++) out.set([...BG, 255], i * 4);
  items.forEach((it, n) => {
    const m = it.nodes.arm, col = [], t = DEMO[it.key] || [0.68, 0.68, 0.68], img = new Uint8Array(S * S * 4);
    for (let i = 0; i < S * S; i++) img.set([...BG, 255], i * 4);
    for (let j = 0; j < m.pos.length; j += 3) col.push(...(m.tint[j / 3] & 1 ? t : [1, 1, 1]));
    draw(img, S, { pos: m.pos, nor: m.nor, uv: m.uv, col, tri: m.tri, tex: it.tex }, [0.75, 0.55, 0.85], 0, 0, S, S);
    const full = (x, y) => { const k = (y * S + x) * 4; return img[k] !== BG[0] || img[k + 1] !== BG[1] || img[k + 2] !== BG[2]; };
    let x0 = S, x1 = 0, y0 = S, y1 = 0; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (full(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const f = (y1 - y0 + 1) / 5, nx = Math.min(9, Math.ceil((x1 - x0 + 1) / f)), P = [];
    for (let py = 0; py < 5; py++) for (let px = 0; px < nx; px++) {
      const c = [0, 0, 0]; let k = 0, tot = 0;
      for (let y = Math.floor(y0 + py * f); y < y0 + (py + 1) * f && y <= y1; y++) for (let x = Math.floor(x0 + px * f); x < x0 + (px + 1) * f && x < S; x++) { tot++; const q = (y * S + x) * 4; for (let a = 0; a < 3; a++) c[a] += img[q + a]; if (full(x, y)) k++; }
      const rgb = c.map((v) => Math.round(v / (tot || 1))); if (k > tot * 0.6) P.push(rgb);
      const ox = (n % cols) * CW + px * Z, oy = Math.floor(n / cols) * CW + (py + 2) * Z; for (let y = 0; y < Z; y++) for (let x = 0; x < Z; x++) out.set([...rgb, 255], ((oy + y) * W + ox + x) * 4);
    }
    // deux masses : les points pleins partagés en deux groupes (2-moyennes, départ sur les deux plus éloignés)
    let A = P[0], B = P[0], far = 0; for (const a of P) for (const b of P) { const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); if (d > far) { far = d; A = a; B = b; } }
    let nb = 0; for (let k = 0; k < 6; k++) { const sa = [0, 0, 0, 0], sb = [0, 0, 0, 0]; for (const c of P) { const t = Math.hypot(c[0] - A[0], c[1] - A[1], c[2] - A[2]) <= Math.hypot(c[0] - B[0], c[1] - B[1], c[2] - B[2]) ? sa : sb; t[0] += c[0]; t[1] += c[1]; t[2] += c[2]; t[3]++; } if (sa[3]) A = sa.slice(0, 3).map((v) => v / sa[3]); if (sb[3]) B = sb.slice(0, 3).map((v) => v / sb[3]); nb = Math.min(sa[3], sb[3]); }
    const gap = Math.round(Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2])), part = Math.round(100 * nb / P.length), low = gap < 100 || part < 20; if (low) weak++; // indice, pas un verdict : une pomme ou une clé se lisent par leur seule silhouette
    console.log(`${low ? '✗' : '✓'} ${it.key.padEnd(14)} points pleins ${String(P.length).padStart(2)}  deux masses écartées de ${String(gap).padStart(3)}, la petite ${String(part).padStart(2)} %`);
  });
  writePng(opt('tiny'), W, H, out); console.log(`à 5 points : ${weak} objet(s) d'une seule masse de couleur ; planche à regarder : ${opt('tiny')}`);
}

const A = buildAtlas1024(items);
console.log(`atlas ${A.w} × ${A.h}, rempli à ${Math.round(A.fill * 100)} %`);
if (opt('atlas')) { writePng(opt('atlas'), A.w, A.h, A.data); console.log('atlas : ' + opt('atlas')); }
if (!has('dry')) {
  const out = opt('out', path.join(ROOT, 'www/models/item_pack.glb'));
  const r = writeItemPack(out, items, A);
  console.log(`${path.relative(ROOT, out)} : ${(r.bytes / 1024).toFixed(1)} Ko (atlas ${(r.tex / 1024).toFixed(1)} Ko), ${r.verts} sommets, ${r.tris} triangles`);
}
