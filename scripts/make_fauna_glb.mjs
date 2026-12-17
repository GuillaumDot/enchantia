#!/usr/bin/env node
// scripts/make_fauna_glb.mjs — Fabrique les modèles de la faune de fauna.js : www/models/beast_{fox,lynx,chamois,roe,ghoul}.glb.
// Même format que les bêtes Grok (beast_wolf.glb) : maillage statique, une primitive par matériau nommé (fur, claw_dark, eye_amber… :
// gfx_surface lit la matière dans le nom), couleurs par sommet (COLOR_0), 1 u = 1 m, pieds à Y = 0, museau vers +Z. Chaque pièce est
// une composante à part (cuisse, canon, patte, tête, oreille, queue) pour que beast_quad.rigBeastGlb les reconnaisse et pose le
// squelette : 4 pièces touchent le sol (une par patte), la tête est en avant des pattes avant, la queue en arrière des pattes arrière.
// Échelle : le jeu multiplie l'adulte par 1,3 (anim3d.buildBeast) ; le loup Grok fait 1,04 m de haut.
//   node scripts/make_fauna_glb.mjs [fox lynx chamois roe ghoul]
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as THREE from '../www/vendor/three.module.min.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); // aléa fixe : modèles reproductibles
let P = null; // pièces de la bête en cours, par matériau : { nom: [géométries] }

// Une pièce : géométrie, matériau, couleur, position ; sc : étirement (x, y, z) ; rot : rotation (x, y, z) ; jit : variation de teinte.
function put(g, mat, col, [x, y, z], sc = [1, 1, 1], rot = [0, 0, 0], jit = 0.07) {
  g = g.index ? g.toNonIndexed() : g; g.scale(...sc); g.rotateX(rot[0]); g.rotateY(rot[1]); g.rotateZ(rot[2]); g.translate(x, y, z);
  const c = new THREE.Color(col), n = g.attributes.position.count, C = new Float32Array(n * 4);
  for (let v = 0; v < n; v += 3) { const k = 1 + (rnd() - 0.5) * jit * 2; for (let j = 0; j < 3; j++) C.set([Math.min(1, c.r * k), Math.min(1, c.g * k), Math.min(1, c.b * k), 1], (v + j) * 4); }
  g.setAttribute('color', new THREE.BufferAttribute(C, 4)); (P[mat] || (P[mat] = [])).push(g);
}
const ball = (r, w = 8, h = 6) => new THREE.SphereGeometry(r, w, h);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cone = (r, h, s = 6) => new THREE.ConeGeometry(r, h, s);
const cyl = (r0, r1, h, s = 7) => new THREE.CylinderGeometry(r0, r1, h, s);
const both = (f) => { f(1); f(-1); }; // pièce paire : gauche (+x) puis droite

// Patte : canon (touche le sol), pied, cuisse au-dessus ; x, z : colonne ; h : hauteur du canon ; t : [largeur, hauteur, profondeur] de la cuisse.
function leg(x, z, h, w, t, coat, low, foot, footMat = 'claw_dark') {
  put(box(w, h, w), 'fur', low, [x, h / 2 + 0.004, z], [1, 1, 1], [0, 0, 0], 0.05);
  put(foot(), footMat, 0x1c1814, [x, 0.012, z + 0.012]);
  put(box(...t), 'fur', coat, [x, h + t[1] / 2 - 0.02, z - 0.005]);
}

const BEASTS = {
  fox() { // roux, plastron et bout de queue blancs, chaussettes noires ; 0,64 m aux oreilles
    const R = 0xb2531d, W = 0xe8dcc8, K = 0x1e1612;
    put(ball(1, 10, 8), 'fur', R, [0, 0.36, 0], [0.13, 0.125, 0.3]);
    put(ball(1, 8, 6), 'fur', W, [0, 0.31, 0.17], [0.095, 0.09, 0.12]);
    put(cyl(0.07, 0.08, 0.16), 'fur', R, [0, 0.41, 0.29], [1, 1, 1], [0.9, 0, 0]);
    for (const [z, t] of [[0.19, [0.07, 0.15, 0.08]], [-0.19, [0.085, 0.17, 0.12]]]) both((s) => leg(0.068 * s, z, 0.2, 0.045, t, R, K, () => box(0.055, 0.024, 0.08)));
    put(ball(1, 9, 7), 'fur', R, [0, 0.45, 0.42], [0.1, 0.09, 0.1]);
    put(cone(0.055, 0.16, 7), 'fur', R, [0, 0.43, 0.54], [1, 1, 0.85], [Math.PI / 2, 0, 0]);
    put(box(0.07, 0.025, 0.1), 'fur', W, [0, 0.4, 0.51]);
    put(ball(0.018, 6, 4), 'nose_dark', K, [0, 0.43, 0.62]);
    both((s) => { put(cone(0.04, 0.11, 4), 'fur', R, [0.05 * s, 0.56, 0.4], [1, 1, 0.5], [-0.2, 0, -0.22 * s]); put(ball(0.014, 6, 4), 'eye_amber', 0xc08a20, [0.045 * s, 0.47, 0.5]); });
    put(cyl(0.06, 0.04, 0.42, 8), 'fur', R, [0, 0.27, -0.5], [1, 1, 1], [1.2, 0, 0]);
    put(ball(1, 8, 6), 'fur', W, [0, 0.2, -0.72], [0.055, 0.055, 0.08]);
  },
  lynx() { // fauve tacheté, haut sur pattes, grosses pattes, oreilles à pinceaux, collerette, queue courte au bout noir ; 0,92 m aux pinceaux
    const C = 0x9c8263, L = 0xcbb89a, K = 0x221a14, S = 0x4a3826;
    put(ball(1, 10, 8), 'fur', C, [0, 0.52, 0], [0.17, 0.165, 0.36]);
    put(ball(1, 8, 6), 'fur', L, [0, 0.45, 0.08], [0.13, 0.1, 0.26]);
    for (let k = 0; k < 10; k++) { const a = rnd() * Math.PI - Math.PI / 2, z = (rnd() - 0.5) * 0.46; put(ball(0.022, 5, 4), 'fur_dark', S, [Math.sin(a) * 0.165, 0.52 + Math.cos(a) * 0.15, z], [1, 0.7, 1.2]); }
    put(cyl(0.09, 0.1, 0.18), 'fur', C, [0, 0.6, 0.34], [1, 1, 1], [0.8, 0, 0]);
    for (const [z, t] of [[0.25, [0.09, 0.2, 0.1]], [-0.25, [0.11, 0.24, 0.16]]]) both((s) => leg(0.09 * s, z, 0.32, 0.07, t, C, C, () => ball(1, 7, 5).scale(0.06, 0.035, 0.075), 'fur_paw'));
    put(ball(1, 10, 8), 'fur', C, [0, 0.7, 0.5], [0.12, 0.11, 0.11]);
    put(ball(1, 9, 6), 'fur_ruff', L, [0, 0.66, 0.46], [0.16, 0.13, 0.06]);
    put(box(0.1, 0.07, 0.09), 'fur', L, [0, 0.66, 0.6]);
    put(ball(0.02, 6, 4), 'nose_dark', 0x3a2420, [0, 0.69, 0.65]);
    both((s) => { put(cone(0.04, 0.12, 4), 'fur', C, [0.07 * s, 0.83, 0.47], [1, 1, 0.45], [-0.1, 0, -0.15 * s]); put(cyl(0.004, 0.006, 0.07, 4), 'fur_dark', K, [0.075 * s, 0.92, 0.47]);
      put(ball(0.02, 6, 4), 'eye_amber', 0xb89a30, [0.055 * s, 0.73, 0.59]); });
    put(cyl(0.045, 0.04, 0.14, 7), 'fur', C, [0, 0.56, -0.43], [1, 1, 1], [1.25, 0, 0]);
    put(ball(0.04, 6, 5), 'fur_dark', K, [0, 0.53, -0.51]);
  },
  chamois() { // brun, ligne dorsale et pattes plus sombres, face blanche à bandeaux noirs, cornes en crochet ; 1,18 m aux cornes
    const B = 0x7a5434, D = 0x3c2a1c, W = 0xe6dccb, K = 0x1a1410;
    put(ball(1, 10, 8), 'fur', B, [0, 0.66, 0], [0.19, 0.21, 0.42]);
    put(box(0.04, 0.03, 0.7), 'fur_dark', D, [0, 0.87, -0.02]);
    put(cyl(0.08, 0.1, 0.32), 'fur', B, [0, 0.86, 0.38], [1, 1, 1], [0.55, 0, 0]);
    for (const [z, t] of [[0.3, [0.1, 0.24, 0.12]], [-0.3, [0.12, 0.26, 0.16]]]) both((s) => leg(0.1 * s, z, 0.42, 0.055, t, B, D, () => box(0.07, 0.05, 0.09), 'hoof_dark'));
    put(box(0.14, 0.15, 0.24), 'fur', W, [0, 1.0, 0.58], [1, 1, 1], [0.35, 0, 0]);
    both((s) => { put(box(0.02, 0.04, 0.22), 'fur_dark', K, [0.06 * s, 0.99, 0.6], [1, 1, 1], [0.35, 0, 0]); put(ball(0.018, 6, 4), 'eye_amber', 0x8a6020, [0.072 * s, 1.03, 0.56]);
      put(cone(0.03, 0.1, 4), 'fur', B, [0.09 * s, 1.09, 0.5], [1, 1, 0.5], [0, 0, -1.1 * s]);
      put(cyl(0.012, 0.018, 0.14, 5), 'horn_bone', K, [0.035 * s, 1.15, 0.52], [1, 1, 1], [-0.15, 0, 0]); put(cyl(0.006, 0.012, 0.07, 5), 'horn_bone', K, [0.035 * s, 1.21, 0.48], [1, 1, 1], [-1.7, 0, 0]); });
    put(ball(0.022, 6, 4), 'nose_dark', K, [0, 0.95, 0.7]);
    put(cone(0.035, 0.1, 6), 'fur', D, [0, 0.74, -0.47], [1, 1, 1], [-1.9, 0, 0]);
  },
  roe() { // chevreuil : brun-roux, miroir blanc à la croupe, museau noir et menton blanc, grandes oreilles, pattes fines ; 0,98 m aux oreilles
    const B = 0x8c5532, D = 0x4a2e1c, W = 0xeae2d4, K = 0x16110d;
    put(ball(1, 10, 8), 'fur', B, [0, 0.56, 0], [0.15, 0.17, 0.36]);
    put(ball(1, 8, 6), 'fur', W, [0, 0.57, -0.32], [0.11, 0.12, 0.07]);
    put(box(0.035, 0.025, 0.6), 'fur_dark', D, [0, 0.72, -0.02]);
    put(cyl(0.06, 0.085, 0.32), 'fur', B, [0, 0.76, 0.33], [1, 1, 1], [0.45, 0, 0]);
    for (const [z, t] of [[0.25, [0.08, 0.2, 0.1]], [-0.25, [0.1, 0.24, 0.15]]]) both((s) => leg(0.08 * s, z, 0.38, 0.04, t, B, D, () => box(0.05, 0.04, 0.07), 'hoof_dark'));
    put(ball(1, 9, 7), 'fur', B, [0, 0.93, 0.5], [0.075, 0.08, 0.11]);
    put(box(0.07, 0.07, 0.13), 'fur', D, [0, 0.89, 0.6], [1, 1, 1], [0.3, 0, 0]);
    put(box(0.05, 0.02, 0.06), 'fur', W, [0, 0.85, 0.62]);
    put(ball(0.025, 6, 4), 'nose_dark', K, [0, 0.9, 0.67]);
    both((s) => { put(cone(0.045, 0.14, 5), 'fur', B, [0.07 * s, 1.03, 0.46], [1, 1, 0.45], [-0.2, 0, -0.5 * s]); put(ball(0.017, 6, 4), 'eye_amber', 0x2a1a10, [0.058 * s, 0.96, 0.56]); });
    put(cone(0.025, 0.06, 5), 'fur', W, [0, 0.6, -0.38], [1, 1, 1], [-1.9, 0, 0]);
  },
  ghoul() { // charognard gris-vert à quatre pattes : longs bras griffus devant, jambes repliées derrière, échine en saillie, yeux qui luisent
    const F = 0x7a8270, D = 0x4e5446, K = 0x201c18, I = 0xc8bc98;
    put(ball(1, 10, 8), 'skin_ghoul', F, [0, 0.78, -0.02], [0.2, 0.19, 0.44], [-0.18, 0, 0]);
    for (let k = 0; k < 6; k++) put(ball(0.035, 5, 4), 'bone_spine', I, [0, 0.96 + k * 0.008, -0.3 + k * 0.11], [1, 0.8, 1.3]);
    both((s) => { for (let k = 0; k < 4; k++) put(box(0.02, 0.02, 0.2), 'skin_ghoul', D, [0.19 * s, 0.74 + k * 0.045, 0.05 - k * 0.06], [1, 1, 1], [0, 0.35 * s, 0.4 * s]); });
    put(cyl(0.07, 0.09, 0.22), 'skin_ghoul', F, [0, 0.9, 0.42], [1, 1, 1], [1.2, 0, 0]);
    both((s) => { // bras : avant-bras au sol, main à trois griffes ; bras au-dessus
      put(box(0.07, 0.48, 0.07), 'skin_ghoul', D, [0.17 * s, 0.245, 0.38]); put(box(0.12, 0.028, 0.13), 'skin_ghoul', D, [0.17 * s, 0.014, 0.41]);
      for (const c of [-0.035, 0, 0.035]) put(cone(0.012, 0.07, 4), 'claw_dark', K, [0.17 * s + c, 0.012, 0.5], [1, 1, 1], [Math.PI / 2, 0, 0]);
      put(box(0.085, 0.3, 0.09), 'skin_ghoul', F, [0.17 * s, 0.62, 0.38]);
    });
    both((s) => { // jambes repliées : tibia au sol, long pied, cuisse
      put(box(0.08, 0.36, 0.08), 'skin_ghoul', D, [0.15 * s, 0.185, -0.38]); put(box(0.1, 0.035, 0.22), 'skin_ghoul', D, [0.15 * s, 0.018, -0.31]);
      put(box(0.11, 0.3, 0.14), 'skin_ghoul', F, [0.15 * s, 0.5, -0.39], [1, 1, 1], [0.3, 0, 0]);
    });
    put(ball(1, 9, 7), 'skin_ghoul', F, [0, 0.94, 0.66], [0.12, 0.12, 0.14]);
    put(box(0.13, 0.05, 0.14), 'skin_ghoul', D, [0, 0.84, 0.7], [1, 1, 1], [0.3, 0, 0]);
    for (const x of [-0.04, -0.013, 0.013, 0.04]) put(cone(0.009, 0.04, 4), 'teeth_bone', I, [x, 0.88, 0.77], [1, 1, 1], [Math.PI, 0, 0]);
    both((s) => { put(ball(0.022, 6, 4), 'eye_glow', 0xd8e060, [0.05 * s, 0.97, 0.77]); put(cone(0.03, 0.12, 4), 'skin_ghoul', F, [0.12 * s, 1.0, 0.6], [1, 1, 0.5], [0, 0, -1.2 * s]); });
  }
};
const MAT = { eye_amber: { r: 0.3, e: 0.25 }, eye_glow: { r: 0.2, e: 0.9 }, nose_dark: { r: 0.5 }, horn_bone: { r: 0.6 }, teeth_bone: { r: 0.55 }, bone_spine: { r: 0.7 } };

function write(kind) {
  P = {}; BEASTS[kind]();
  const names = Object.keys(P), chunks = [], prims = [], acc = [], views = []; let off = 0; const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
  for (const name of names) {
    const gs = P[name], V = gs.reduce((n, g) => n + g.attributes.position.count, 0), buf = Buffer.alloc(V * 32); let v = 0; const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (const g of gs) {
      g.computeVertexNormals(); const Pp = g.attributes.position, N = g.attributes.normal, C = g.attributes.color;
      for (let k = 0; k < Pp.count; k++, v++) {
        const o = v * 32, p = [Pp.getX(k), Pp.getY(k), Pp.getZ(k)];
        p.forEach((q, j) => { buf.writeFloatLE(q, o + j * 4); mn[j] = Math.min(mn[j], q); mx[j] = Math.max(mx[j], q); min[j] = Math.min(min[j], q); max[j] = Math.max(max[j], q); });
        buf.writeFloatLE(N.getX(k), o + 12); buf.writeFloatLE(N.getY(k), o + 16); buf.writeFloatLE(N.getZ(k), o + 20);
        for (let j = 0; j < 4; j++) buf.writeUInt16LE(Math.round(C.getComponent(k, j) * 65535), o + 24 + j * 2);
      }
    }
    if (V > 65535) throw new Error(kind + ' : trop de sommets pour ' + name);
    const ib = Buffer.from(Uint16Array.from({ length: V }, (_, i) => i).buffer), ibp = Buffer.concat([ib, Buffer.alloc((4 - (ib.length % 4)) % 4)]); // indices : beast_quad relie les triangles d'une pièce par eux
    const a = acc.length, bv = views.length; chunks.push(buf, ibp);
    views.push({ buffer: 0, byteOffset: off, byteLength: buf.length, byteStride: 32, target: 34962 }, { buffer: 0, byteOffset: off + buf.length, byteLength: ib.length, target: 34963 }); off += buf.length + ibp.length;
    acc.push({ type: 'VEC3', componentType: 5126, count: V, max: mx, min: mn, bufferView: bv, byteOffset: 0 }, { type: 'VEC3', componentType: 5126, count: V, bufferView: bv, byteOffset: 12 },
      { type: 'VEC4', componentType: 5123, count: V, normalized: true, bufferView: bv, byteOffset: 24 }, { type: 'SCALAR', componentType: 5123, count: V, bufferView: bv + 1, byteOffset: 0 });
    prims.push({ attributes: { POSITION: a, NORMAL: a + 1, COLOR_0: a + 2 }, indices: a + 3, mode: 4, material: prims.length });
  }
  const materials = names.map((n) => { const m = MAT[n] || {}; return { name: n, doubleSided: true, pbrMetallicRoughness: { roughnessFactor: m.r || 0.9, metallicFactor: 0 }, ...(m.e ? { emissiveFactor: [m.e * 0.6, m.e * 0.5, m.e * 0.1] } : {}) }; });
  const pad = (b, c = 0) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, c)]), bin = pad(Buffer.concat(chunks));
  const json = { asset: { generator: 'enchantia make_fauna_glb.mjs', version: '2.0' }, scene: 0, scenes: [{ name: 'Scene', nodes: [0] }], nodes: [{ name: 'beast_' + kind, mesh: 0 }],
    meshes: [{ name: 'beast_' + kind, primitives: prims }], materials, accessors: acc, bufferViews: views, buffers: [{ byteLength: bin.length }] };
  const jb = pad(Buffer.from(JSON.stringify(json)), 0x20), head = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + jb.length + 8 + bin.length, 8);
  jh.writeUInt32LE(jb.length, 0); jh.writeUInt32LE(0x4e4f534a, 4); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  const out = path.join(ROOT, 'www/models/beast_' + kind + '.glb'); fs.writeFileSync(out, Buffer.concat([head, jh, jb, bh, bin]));
  console.log(`${path.relative(ROOT, out)} : ${names.length} matériaux, ${(fs.statSync(out).size / 1024).toFixed(1)} Ko, ${max.map((q, j) => (q - min[j]).toFixed(2)).join(' x ')} m`);
}

for (const k of (process.argv.length > 2 ? process.argv.slice(2) : Object.keys(BEASTS))) write(k);
