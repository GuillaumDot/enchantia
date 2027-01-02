// scripts/beings/glb.mjs — Écrit un être en .glb (glTF 2.0 binaire) : un maillage skinné (une primitive par matière, toutes sur la même
// texture embarquée), son squelette (os sans rotation de repos : seulement des translations, comme ceux que beast_quad.js posait),
// et dans extras du nœud racine ce que le jeu doit savoir du corps (quad : hauteur de hanche, demi-largeur, museau ; body : emprise).
// Normales sur 8 bits (KHR_mesh_quantization), UV sur 16 bits, os et poids sur 8 bits : ~30 octets par sommet.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { writePng } from './soft.mjs';

// Texture RGBA -> WebP (Pillow) ; à défaut PNG. Rend { mime, bytes }.
export function encodeTexture(tex, quality = 86, alpha = false, exact = false) { // exact : sans perte (table de nombres)
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'being-')), png = path.join(tmp, 't.png'), webp = path.join(tmp, 't.webp'); writePng(png, tex.w, tex.h, tex.data);
  const r = spawnSync('python3', ['-c', 'import sys\nfrom PIL import Image\nImage.open(sys.argv[1]).convert(sys.argv[4]).save(sys.argv[2], "WEBP", quality=int(sys.argv[3]), alpha_quality=100, method=6, exact=True, lossless=len(sys.argv) > 5)', png, webp, String(quality), alpha ? 'RGBA' : 'RGB', ...(exact ? ['x'] : [])]);
  const ok = r.status === 0 && fs.existsSync(webp), out = ok ? { mime: 'image/webp', bytes: fs.readFileSync(webp) } : { mime: 'image/png', bytes: fs.readFileSync(png) };
  fs.rmSync(tmp, { recursive: true, force: true }); return out;
}

export function writeGlb(file, { name, bones = null, prims, texture = null, extras = {} }) {
  const chunks = [], views = [], acc = []; let off = 0;
  const view = (buf, target) => { const pad = (4 - (buf.length % 4)) % 4; views.push({ buffer: 0, byteOffset: off, byteLength: buf.length, ...(target ? { target } : {}) }); chunks.push(buf, Buffer.alloc(pad)); off += buf.length + pad; return views.length - 1; };
  const accessor = (a) => { acc.push(a); return acc.length - 1; };
  const f32 = (arr) => Buffer.from(Float32Array.from(arr).buffer);
  const P = prims.map((p) => {
    const n = p.pos.length / 3, mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const v = Math.fround(p.pos[i * 3 + j]); if (v < mn[j]) mn[j] = v; if (v > mx[j]) mx[j] = v; }
    const nb = Buffer.alloc(n * 4); for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) nb.writeInt8(Math.max(-127, Math.min(127, Math.round(p.nor[i * 3 + j] * 127))), i * 4 + j);
    const A = { POSITION: accessor({ bufferView: view(f32(p.pos), 34962), componentType: 5126, count: n, type: 'VEC3', min: mn, max: mx }), NORMAL: accessor({ bufferView: view(nb, 34962), componentType: 5120, normalized: true, count: n, type: 'VEC3' }) };
    views[acc[A.NORMAL].bufferView].byteStride = 4;
    if (p.uv) { const ub = Buffer.alloc(n * 4); for (let i = 0; i < n * 2; i++) ub.writeUInt16LE(Math.max(0, Math.min(65535, Math.round(p.uv[i] * 65535))), i * 2); A.TEXCOORD_0 = accessor({ bufferView: view(ub, 34962), componentType: 5123, normalized: true, count: n, type: 'VEC2' }); }
    if (bones && p.joints) {
      const jb = Buffer.alloc(n * 4), wb = Buffer.alloc(n * 4);
      for (let i = 0; i < n; i++) { const w = [0, 1, 2, 3].map((j) => Math.round(p.weights[i * 4 + j] * 255)); let s = w[0] + w[1] + w[2] + w[3], m = 0; for (let j = 1; j < 4; j++) if (w[j] > w[m]) m = j; w[m] += 255 - s; // somme exacte : 255
        for (let j = 0; j < 4; j++) { jb[i * 4 + j] = w[j] ? p.joints[i * 4 + j] : 0; wb[i * 4 + j] = w[j]; } }
      A.JOINTS_0 = accessor({ bufferView: view(jb, 34962), componentType: 5121, count: n, type: 'VEC4' }); A.WEIGHTS_0 = accessor({ bufferView: view(wb, 34962), componentType: 5121, normalized: true, count: n, type: 'VEC4' });
    }
    for (const k in p.attrs || {}) A[k] = accessor({ bufferView: view(f32(p.attrs[k]), 34962), componentType: 5126, count: n, type: 'SCALAR' });
    if (n > 65535) throw new Error(name + ' : trop de sommets dans ' + p.mat.name);
    const ib = Buffer.from(Uint16Array.from(p.tri).buffer);
    return { attributes: A, indices: accessor({ bufferView: view(ib, 34963), componentType: 5123, count: p.tri.length, type: 'SCALAR' }), mode: 4 };
  });
  const webp = texture && texture.mime === 'image/webp', json = { asset: { generator: 'enchantia scripts/make_beings.mjs', version: '2.0' }, extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'], scene: 0, scenes: [{ name: 'Scene', nodes: [0] }] };
  if (texture) { json.images = [{ name: 'albedo', mimeType: texture.mime, bufferView: view(texture.bytes) }]; json.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }];
    json.textures = [webp ? { sampler: 0, extensions: { EXT_texture_webp: { source: 0 } } } : { sampler: 0, source: 0 }]; if (webp) { json.extensionsUsed.push('EXT_texture_webp'); json.extensionsRequired.push('EXT_texture_webp'); } }
  json.materials = prims.map((p) => ({ name: p.mat.name, doubleSided: false, pbrMetallicRoughness: { ...(texture ? { baseColorTexture: { index: 0 } } : {}), roughnessFactor: p.mat.rough ?? 0.9, metallicFactor: 0 }, ...(p.mat.emissive ? { emissiveFactor: p.mat.emissive } : {}) }));
  P.forEach((p, i) => { p.material = i; });
  json.meshes = [{ name, primitives: P }];
  json.nodes = [{ name, children: [1], extras }, { name: name + '_mesh', mesh: 0 }];
  if (bones) {
    const base = 2, ib = Buffer.alloc(bones.length * 64);
    bones.forEach((b, i) => { const par = b.parent >= 0 ? bones[b.parent].pos : [0, 0, 0], node = { name: b.name, translation: [b.pos[0] - par[0], b.pos[1] - par[1], b.pos[2] - par[2]] }; json.nodes.push(node);
      const m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -b.pos[0], -b.pos[1], -b.pos[2], 1]; m.forEach((v, j) => ib.writeFloatLE(v, i * 64 + j * 4)); });
    bones.forEach((b, i) => { if (b.parent >= 0) (json.nodes[base + b.parent].children || (json.nodes[base + b.parent].children = [])).push(base + i); else json.nodes[0].children.push(base + i); });
    json.skins = [{ name: name + '_skin', joints: bones.map((_, i) => base + i), skeleton: base + bones.findIndex((b) => b.parent < 0), inverseBindMatrices: accessor({ bufferView: view(ib), componentType: 5126, count: bones.length, type: 'MAT4' }) }];
    json.nodes[1].skin = 0;
  }
  json.accessors = acc; json.bufferViews = views;
  const bin = Buffer.concat(chunks); json.buffers = [{ byteLength: bin.length }];
  let jb = Buffer.from(JSON.stringify(json)); jb = Buffer.concat([jb, Buffer.alloc((4 - (jb.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + jb.length + 8 + bin.length, 8);
  jh.writeUInt32LE(jb.length, 0); jh.writeUInt32LE(0x4e4f534a, 4); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  fs.writeFileSync(file, Buffer.concat([head, jh, jb, bh, bin]));
  return fs.statSync(file).size;
}
