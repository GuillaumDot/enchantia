// scripts/beings/gear/pack.mjs — L'armurerie en un seul fichier : cases des objets rangées dans un atlas, tous les sommets dans un seul
// maillage (positions sur 16 bits, normales 8, UV 16), et dans extras.items ce qu'il faut pour en tirer un objet :
// { clé: { v: [premier, nombre], i: [premier, mat, métal, métal teinté] (indices relatifs à v, rangés en trois lots), s: { … } (fourreau) } }.
import fs from 'fs';
import { encodeTexture } from '../glb.mjs';
export const PLAIN = 32; // coin bas droit laissé blanc (uv 1, 1) : les volumes simples du jeu (gfx_carry_kit) partagent la matière de l'atlas

// Range les cases (carrées) par tailles décroissantes en étagères ; rend { w, h, at: Map clé -> [x, y, taille], fill }.
export function shelves(cells, W = 2048) {
  const at = new Map(); let x = 0, y = 0, h = 0, area = 0; for (const [k, s] of cells.slice().sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))) { if (x + s > W) { x = 0; y += h; h = 0; } if (!h) h = s; at.set(k, [x, y, s]); x += s; area += s * s; }
  let H = 256; while (H < y + h || (H - y - h < PLAIN && x > W - PLAIN)) H *= 2; return { w: W, h: H, at, fill: area / (W * H) };
}
export function atlas(items) {
  const L = shelves(items.map((it) => [it.key, it.tex.w])), img = new Uint8Array(L.w * L.h * 4).fill(255);
  for (const it of items) { const [x, y, s] = L.at.get(it.key); for (let j = 0; j < s; j++) img.set(it.tex.data.subarray(j * s * 4, (j + 1) * s * 4), ((y + j) * L.w + x) * 4); }
  return { ...L, data: img };
}
export function writePack(file, items, A, quality = 88) {
  const pos = [], nor = [], uv = [], idx = [], out = {}; let M = 0; for (const it of items) for (const k in it.nodes) for (const v of it.nodes[k].pos) M = Math.max(M, Math.abs(v));
  const put = (m, cell) => { const v0 = pos.length / 3, i0 = idx.length, n = m.pos.length / 3, T = [[], [], []];
    for (let i = 0; i < n * 3; i++) { pos.push(Math.round(m.pos[i] / M * 32767)); nor.push(Math.max(-127, Math.min(127, Math.round(m.nor[i] * 127)))); } for (let i = 0; i < n; i++) { uv.push(Math.round((cell[0] + m.uv[i * 2] * cell[2]) / A.w * 65535), Math.round((cell[1] + m.uv[i * 2 + 1] * cell[2]) / A.h * 65535)); }
    for (let t = 0; t < m.tri.length; t += 3) T[m.tint[m.tri[t]] & 1 ? 2 : m.tint[m.tri[t]] & 2 ? 1 : 0].push(m.tri[t], m.tri[t + 1], m.tri[t + 2]); idx.push(...T[0], ...T[1], ...T[2]); return { v: [v0, n], i: [i0, T[0].length, T[1].length, T[2].length] }; };
  for (const it of items) { const c = A.at.get(it.key), r = put(it.nodes.arm, c); if (it.nodes.sheath) r.s = put(it.nodes.sheath, c); out[it.key] = r; }
  const nv = pos.length / 3, chunks = [], views = []; let off = 0;
  const view = (buf, stride) => { const pad = (4 - buf.length % 4) % 4; views.push({ buffer: 0, byteOffset: off, byteLength: buf.length, ...(stride ? { byteStride: stride, target: 34962 } : {}) }); chunks.push(buf, Buffer.alloc(pad)); off += buf.length + pad; return views.length - 1; };
  const pb = Buffer.alloc(nv * 8), nb = Buffer.alloc(nv * 4), ub = Buffer.alloc(nv * 4), mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (let i = 0; i < nv; i++) { for (let j = 0; j < 3; j++) { const v = pos[i * 3 + j]; pb.writeInt16LE(v, i * 8 + j * 2); nb.writeInt8(nor[i * 3 + j], i * 4 + j); if (v < mn[j]) mn[j] = v; if (v > mx[j]) mx[j] = v; } ub.writeUInt16LE(uv[i * 2], i * 4); ub.writeUInt16LE(uv[i * 2 + 1], i * 4 + 2); }
  const ib = Buffer.from(Uint16Array.from(idx).buffer), tex = encodeTexture(A, quality), acc = [ // POSITION normalisée : le nœud la remet à l'échelle M
    { bufferView: view(pb, 8), componentType: 5122, normalized: true, count: nv, type: 'VEC3', min: mn, max: mx }, { bufferView: view(nb, 4), componentType: 5120, normalized: true, count: nv, type: 'VEC3' }, { bufferView: view(ub, 4), componentType: 5123, normalized: true, count: nv, type: 'VEC2' },
    { bufferView: view(ib), componentType: 5123, count: idx.length, type: 'SCALAR' }];
  const ext = ['KHR_mesh_quantization', ...(tex.mime === 'image/webp' ? ['EXT_texture_webp'] : [])], json = { asset: { generator: 'enchantia scripts/make_gear.mjs', version: '2.0' }, extensionsUsed: ext, extensionsRequired: ext, scene: 0, scenes: [{ nodes: [0] }],
    nodes: [{ name: 'gear_pack', mesh: 0, scale: [M, M, M], extras: { items: out, scale: M } }], meshes: [{ name: 'gear_pack', primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0, mode: 4 }] }],
    materials: [{ name: 'gear_atlas', pbrMetallicRoughness: { baseColorTexture: { index: 0 }, roughnessFactor: 0.8, metallicFactor: 0 } }], samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }], images: [{ name: 'gear_albedo', mimeType: tex.mime, bufferView: view(tex.bytes) }],
    textures: [tex.mime === 'image/webp' ? { sampler: 0, extensions: { EXT_texture_webp: { source: 0 } } } : { sampler: 0, source: 0 }], accessors: acc, bufferViews: views };
  const bin = Buffer.concat(chunks); json.buffers = [{ byteLength: bin.length }]; let jb = Buffer.from(JSON.stringify(json)); jb = Buffer.concat([jb, Buffer.alloc((4 - jb.length % 4) % 4, 0x20)]);
  const u32 = (...a) => { const b = Buffer.alloc(a.length * 4); a.forEach((v, i) => b.writeUInt32LE(v, i * 4)); return b; }, all = Buffer.concat([u32(0x46546c67, 2, 28 + jb.length + bin.length, jb.length, 0x4e4f534a), jb, u32(bin.length, 0x004e4942), bin]);
  fs.writeFileSync(file, all); return { bytes: all.length, verts: nv, tris: idx.length / 3, tex: tex.bytes.length, scale: M };
}
