// scripts/beings/human/hglb.mjs — Greffe de maillage dans un .glb humain : on garde du fichier servi le squelette (nœuds, os, matrices de
// liaison, prises, clips), octet pour octet, et on remplace la peau. Un modèle refait reste donc animé, habillé et armé comme avant.
import fs from 'node:fs';
import { readGlb, accessor } from '../../../tools/lib/glb.mjs';
export { readGlb, accessor };
export const MORPHS = ['Thin', 'Stocky', 'Tall', 'Fat', 'Athletic', 'Belly', 'Shoulders', 'Old'];
const SZ = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

// src : fichier modèle ; meshes : { nom du nœud: geo | null (retiré) } ; un nœud absent de meshes garde son maillage.
// geo : { pos, nor, uv, col (gris 0..1 ou RVB), jnt, wgt, reg, morph [8 × Float32Array | null], idx, mat, small (forme ignorée sous ce déplacement) } ; rename : { ancien: nouveau } (nœuds, mailles, matières)
export function graft(src, out, meshes, { rename = {}, extras = null, mats = null, nodes = {} } = {}) {
  const g = readGlb(src), J = JSON.parse(JSON.stringify(g.json)), A = [], V = [], bufs = []; let len = 0;
  const put = (buf, target) => { const p = (4 - (len % 4)) % 4; if (p) { bufs.push(Buffer.alloc(p)); len += p; } V.push({ buffer: 0, byteOffset: len, byteLength: buf.length, ...(target ? { target } : {}) }); bufs.push(buf); len += buf.length; return V.length - 1; };
  const raw = (i, target) => { // accesseur gardé : recopié serré, sans conversion
    const a = J.accessors[i], n = NC[a.type] * SZ[a.componentType], o = { ...a }; delete o.byteOffset; if (a.sparse) throw new Error('accesseur creux');
    if (a.bufferView !== undefined) { const v = J.bufferViews[a.bufferView], st = v.byteStride || n, b0 = (v.byteOffset || 0) + (a.byteOffset || 0), b = Buffer.alloc(n * a.count); for (let e = 0; e < a.count; e++) g.bin.copy(b, e * n, b0 + e * st, b0 + e * st + n); o.bufferView = put(b, target); }
    A.push(o); return A.length - 1;
  };
  const memo = new Map(), keep = (i, t) => { if (!memo.has(i)) memo.set(i, raw(i, t)); return memo.get(i); };
  const add = (arr, type, ct, o = {}) => { if (ct === 5126 && arr.some((v) => !Number.isFinite(v))) throw new Error('nombre invalide dans un attribut ' + type + ' (région sans numéro ?)'); A.push({ bufferView: put(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), o.target || 34962), componentType: ct, count: arr.length / NC[type], type, ...(o.normalized ? { normalized: true } : {}), ...(o.min ? { min: o.min, max: o.max } : {}) }); return A.length - 1; };
  const zero = (count) => { A.push({ componentType: 5126, count, type: 'VEC3', min: [0, 0, 0], max: [0, 0, 0] }); return A.length - 1; };
  const box = (p) => { const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i++) { mn[i % 3] = Math.min(mn[i % 3], p[i]); mx[i % 3] = Math.max(mx[i % 3], p[i]); } return { min: mn, max: mx }; };
  const M = [], prim = (o) => {
    const n = o.pos.length / 3, u8 = (a, k) => { const r = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) r[i] = Math.max(0, Math.min(255, Math.round(a[i] * k))); return r; };
    const col = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const c = o.col.length === n ? [o.col[i], o.col[i], o.col[i]] : [o.col[i * 3], o.col[i * 3 + 1], o.col[i * 3 + 2]]; col.set([...c, 1], i * 4); }
    const pos = Float32Array.from(o.pos), at = { POSITION: add(pos, 'VEC3', 5126, box(pos)), NORMAL: add(Float32Array.from(o.nor), 'VEC3', 5126), TEXCOORD_0: add(Float32Array.from(o.uv || new Float32Array(n * 2)), 'VEC2', 5126), COLOR_0: add(u8(col, 255), 'VEC4', 5121, { normalized: true }) };
    if (o.jnt) { at.JOINTS_0 = add(Uint8Array.from(o.jnt), 'VEC4', 5121); at.WEIGHTS_0 = add(Uint8Array.from(o.wgt), 'VEC4', 5121, { normalized: true }); }
    at._REGION = add(Float32Array.from(o.reg), 'SCALAR', 5126); if (o.row && o.row.some((v) => v)) at._ROW = add(Float32Array.from(o.row), 'SCALAR', 5126);
    const p = { attributes: at, indices: add(n < 65536 ? Uint16Array.from(o.idx) : Uint32Array.from(o.idx), 'SCALAR', n < 65536 ? 5123 : 5125, { target: 34963 }), material: o.mat || 0 };
    if (o.morph) p.targets = o.morph.map((d) => { const f = d && Float32Array.from(d); return { POSITION: f && f.some((v) => Math.abs(v) > (o.small || 1e-5)) ? add(f, 'VEC3', 5126, box(f)) : zero(n) }; });
    return p;
  };
  const drop = new Set();
  J.nodes.forEach((n, i) => {
    if (n.mesh === undefined) return; const m = J.meshes[n.mesh], o = meshes[n.name];
    if (o === null) { delete n.mesh; delete n.skin; drop.add(i); return; }
    const old = m.primitives.map((p) => (o ? null : { ...p, attributes: Object.fromEntries(Object.entries(p.attributes).map(([k, a]) => [k, keep(a, 34962)])), indices: keep(p.indices, 34963), targets: p.targets && p.targets.map((t) => Object.fromEntries(Object.entries(t).map(([k, a]) => [k, keep(a, 34962)]))) }));
    M.push({ ...m, name: rename[m.name] || m.name, primitives: o ? (Array.isArray(o) ? o : [o]).map(prim) : old }); if (o && (Array.isArray(o) ? o[0] : o).morph) M[M.length - 1].extras = { ...(m.extras || {}), targetNames: MORPHS }; n.mesh = M.length - 1;
  });
  for (const s of J.skins || []) s.inverseBindMatrices = keep(s.inverseBindMatrices);
  for (const a of J.animations || []) for (const s of a.samplers) { s.input = keep(s.input); s.output = keep(s.output); }
  for (const n of J.nodes) { if (nodes[n.name]) Object.assign(n, nodes[n.name]); if (rename[n.name]) n.name = rename[n.name]; if (n.children) n.children = n.children.filter((c) => !drop.has(c)); }
  if (mats) J.materials = mats; for (const m of J.materials || []) if (rename[m.name]) m.name = rename[m.name];
  J.meshes = M; J.accessors = A; J.bufferViews = V; if (extras) J.scenes[0].extras = extras;
  while (len % 4) { bufs.push(Buffer.alloc(1)); len++; } J.buffers = [{ byteLength: len }];
  // les nœuds retirés restent dans la liste (indices des os et des clips inchangés), hors de la scène
  const js = Buffer.from(JSON.stringify(J)), jp = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 32)]), hd = Buffer.alloc(20), bh = Buffer.alloc(8), bin = Buffer.concat(bufs);
  hd.writeUInt32LE(0x46546c67, 0); hd.writeUInt32LE(2, 4); hd.writeUInt32LE(28 + jp.length + bin.length, 8); hd.writeUInt32LE(jp.length, 12); hd.writeUInt32LE(0x4e4f534a, 16); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  fs.writeFileSync(out, Buffer.concat([hd, jp, bh, bin])); return fs.statSync(out).size;
}

// Sommets d'un maillage nommé : { pos, morph [8] } (repère de liaison)
export function meshOf(g, name) {
  const n = g.json.nodes.find((k) => k.name === name); if (!n || n.mesh === undefined) return null; const p = g.json.meshes[n.mesh].primitives[0], tn = g.json.meshes[n.mesh].extras.targetNames;
  return { pos: accessor(g, p.attributes.POSITION), morph: MORPHS.map((k) => { const t = p.targets && p.targets[tn.indexOf(k)]; return t ? accessor(g, t.POSITION) : null; }) };
}
