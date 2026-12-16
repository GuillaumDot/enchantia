#!/usr/bin/env node
// scripts/make_notice_board.mjs — Fabrique www/models/notice_board.glb : le panneau d'affichage des bourgs (boards.js). Deux poteaux
// plantés dans des pierres, trois planches clouées, un auvent de bardeaux, des feuilles de travers (avis, prime au sceau rouge, gazette).
// Même format que les autres décors « custom » (signpost.glb) : un maillage, couleurs par sommet (COLOR_0), un matériau, 1 u = 1 m,
// pivot au sol, face avant vers +Z. Sans dépendance : géométrie three.js sous Node, GLB écrit à la main.
//   node scripts/make_notice_board.mjs [sortie=www/models/notice_board.glb]
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as THREE from '../www/vendor/three.module.min.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'www/models/notice_board.glb'));
const parts = [];
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); // aléa fixe : le modèle est reproductible

// Une pièce : géométrie, couleur (0xRRGGBB), position, rotation (x, y, z), avec une teinte qui varie un peu d'une face à l'autre.
function put(g, col, x, y, z, rx = 0, ry = 0, rz = 0, jitter = 0.06) {
  g = g.index ? g.toNonIndexed() : g; g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z);
  const c = new THREE.Color(col), n = g.attributes.position.count, C = new Float32Array(n * 4);
  for (let v = 0; v < n; v += 3) { const k = 1 + (rnd() - 0.5) * jitter * 2; for (let j = 0; j < 3; j++) C.set([Math.min(1, c.r * k), Math.min(1, c.g * k), Math.min(1, c.b * k), 1], (v + j) * 4); }
  g.setAttribute('color', new THREE.BufferAttribute(C, 4)); parts.push(g);
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (r0, r1, h, s = 7) => new THREE.CylinderGeometry(r0, r1, h, s);
const WOOD = 0x6a4a2e, DARK = 0x3e2a1a, OLD = 0x7a5a3a, STONE = 0x6e6a62, PAPER = 0xe6d6ae, PAPER2 = 0xd8c08a, INK = 0x2a1a0c, WAX = 0x8a1a10, IRON = 0x45484c;

// pierres au pied des poteaux, poteaux, traverse basse
for (const sx of [-0.92, 0.92]) {
  for (let k = 0; k < 4; k++) { const a = k * 1.7 + sx; put(new THREE.DodecahedronGeometry(0.13 + rnd() * 0.05, 0), STONE, sx + Math.cos(a) * 0.17, 0.07, Math.sin(a) * 0.17, rnd(), rnd(), rnd(), 0.12); }
  put(box(0.14, 2.42, 0.14), DARK, sx, 1.21, 0, 0, 0, sx * 0.012);
}
put(box(1.98, 0.1, 0.1), DARK, 0, 0.62, -0.02);
// trois planches du tableau, posées sur un cadre
for (let k = 0; k < 3; k++) put(box(1.78, 0.34, 0.05), [WOOD, OLD, WOOD][k], 0, 1.12 + k * 0.355, 0.0, 0, 0, (rnd() - 0.5) * 0.01, 0.1);
put(box(1.9, 0.07, 0.08), DARK, 0, 0.92, 0.01); put(box(1.9, 0.07, 0.08), DARK, 0, 1.98, 0.01);
// auvent : deux pans de bardeaux sur un faîte
put(box(2.3, 0.04, 0.5), DARK, 0, 2.32, 0.2, -0.45); put(box(2.3, 0.04, 0.42), DARK, 0, 2.3, -0.16, 0.5);
for (let k = 0; k < 7; k++) put(box(0.32, 0.03, 0.46), k & 1 ? OLD : WOOD, -0.96 + k * 0.32, 2.35, 0.21, -0.45, 0, (rnd() - 0.5) * 0.05, 0.12);
put(box(2.34, 0.06, 0.06), DARK, 0, 2.45, 0.02);
// feuilles clouées de travers : avis de recherche (portrait sombre), prime au sceau rouge, gazette en colonnes, deux billets
const sheet = (w, h, x, y, rz, col) => { put(box(w, h, 0.006), col, x, y, 0.032, 0, 0, rz, 0.03); put(cyl(0.018, 0.018, 0.02, 6), IRON, x, y + h / 2 - 0.035, 0.04, Math.PI / 2); };
sheet(0.42, 0.56, -0.58, 1.55, 0.05, PAPER); put(box(0.22, 0.26, 0.004), INK, -0.577, 1.6, 0.037, 0, 0, 0.05, 0.02); // portrait
for (let k = 0; k < 3; k++) put(box(0.3 - k * 0.05, 0.022, 0.004), INK, -0.59, 1.39 - k * 0.05, 0.037, 0, 0, 0.05, 0.02);
sheet(0.36, 0.44, -0.08, 1.6, -0.07, PAPER2); put(cyl(0.05, 0.05, 0.012, 10), WAX, -0.06, 1.45, 0.04, Math.PI / 2);
for (let k = 0; k < 4; k++) put(box(0.26, 0.018, 0.004), INK, -0.085 + k * 0.004, 1.7 - k * 0.055, 0.037, 0, 0, -0.07, 0.02);
sheet(0.52, 0.38, 0.52, 1.66, 0.03, PAPER); for (let c = 0; c < 2; c++) for (let k = 0; k < 6; k++) put(box(0.2, 0.014, 0.004), INK, 0.4 + c * 0.24, 1.76 - k * 0.045, 0.037, 0, 0, 0.03, 0.02);
sheet(0.3, 0.26, 0.2, 1.2, -0.12, PAPER2); sheet(0.26, 0.3, 0.66, 1.22, 0.09, PAPER); sheet(0.22, 0.2, -0.5, 1.12, 0.15, PAPER2);
put(new THREE.PlaneGeometry(0.16, 0.2), PAPER2, -0.82, 1.18, 0.06, 0.4, 0.3, 0.6); // un coin d'avis arraché qui pend

// Fusion : positions, normales, couleurs entrelacées (stride 32 : 12 + 12 + 8), indices uint16.
const V = parts.reduce((n, g) => n + g.attributes.position.count, 0), buf = Buffer.alloc(V * 32), idx = new Uint16Array(V);
let v = 0; const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
for (const g of parts) {
  g.computeVertexNormals(); const P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color;
  for (let k = 0; k < P.count; k++, v++) {
    const o = v * 32, p = [P.getX(k), P.getY(k), P.getZ(k)];
    p.forEach((q, j) => { buf.writeFloatLE(q, o + j * 4); min[j] = Math.min(min[j], q); max[j] = Math.max(max[j], q); });
    buf.writeFloatLE(N.getX(k), o + 12); buf.writeFloatLE(N.getY(k), o + 16); buf.writeFloatLE(N.getZ(k), o + 20);
    for (let j = 0; j < 4; j++) buf.writeUInt16LE(Math.round(C.getComponent(k, j) * 65535), o + 24 + j * 2);
    idx[v] = v;
  }
}
if (V > 65535) throw new Error('trop de sommets');
const ib = Buffer.from(idx.buffer), pad = (b, c = 0) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, c)]);
const bin = pad(Buffer.concat([buf, ib]));
const json = { asset: { generator: 'enchantia make_notice_board.mjs', version: '2.0' }, scene: 0, scenes: [{ name: 'Scene', nodes: [0] }], nodes: [{ name: 'notice_board', mesh: 0 }],
  meshes: [{ name: 'notice_board', primitives: [{ attributes: { POSITION: 0, NORMAL: 1, COLOR_0: 2 }, mode: 4, material: 0, indices: 3 }] }],
  materials: [{ name: 'notice_board_mat', doubleSided: true, pbrMetallicRoughness: { roughnessFactor: 0.9, metallicFactor: 0 } }],
  accessors: [{ type: 'VEC3', componentType: 5126, count: V, max, min, bufferView: 0, byteOffset: 0 }, { type: 'VEC3', componentType: 5126, count: V, bufferView: 0, byteOffset: 12 },
    { type: 'VEC4', componentType: 5123, count: V, normalized: true, bufferView: 0, byteOffset: 24 }, { type: 'SCALAR', componentType: 5123, count: V, bufferView: 1, byteOffset: 0 }],
  bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: buf.length, byteStride: 32, target: 34962 }, { buffer: 0, byteOffset: buf.length, byteLength: ib.length, target: 34963 }],
  buffers: [{ byteLength: bin.length }] };
const jb = pad(Buffer.from(JSON.stringify(json)), 0x20), head = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + jb.length + 8 + bin.length, 8);
jh.writeUInt32LE(jb.length, 0); jh.writeUInt32LE(0x4e4f534a, 4); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
fs.writeFileSync(OUT, Buffer.concat([head, jh, jb, bh, bin]));
console.log(`${path.relative(ROOT, OUT)} : ${V} sommets, ${(fs.statSync(OUT).size / 1024).toFixed(1)} Ko, ${max.map((q, j) => (q - min[j]).toFixed(2)).join(' x ')} m`);
