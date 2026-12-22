// tools/lib/glb.mjs — Lecture d'un .glb sans three : JSON, accesseurs, triangles en repère du modèle (chaque triangle porte sa
// matière .mat, son nœud .node, .soft si la matière est découpée ou transparente : feuillage), nœuds vides « sock_* » (points d'abord).
import fs from 'fs';

export function glb(file) { // { json, bin } d'un .glb
  const b = fs.readFileSync(file), jl = b.readUInt32LE(12), json = JSON.parse(b.subarray(20, 20 + jl).toString('utf8'));
  const o = 20 + jl, bl = b.readUInt32LE(o); return { json, bin: b.subarray(o + 8, o + 8 + bl) };
}
const N = { 5126: [4, (d, o) => d.readFloatLE(o), 1], 5122: [2, (d, o) => d.readInt16LE(o), 32767], 5123: [2, (d, o) => d.readUInt16LE(o), 65535], 5120: [1, (d, o) => d.readInt8(o), 127], 5121: [1, (d, o) => d.readUInt8(o), 255], 5125: [4, (d, o) => d.readUInt32LE(o), 1] };
export function read(g, ai, comps) { // accesseur -> tableau de nombres (normalisé si besoin)
  const a = g.json.accessors[ai], v = g.json.bufferViews[a.bufferView], [sz, rd, mx] = N[a.componentType];
  const stride = v.byteStride || sz * comps, base = (v.byteOffset || 0) + (a.byteOffset || 0), out = new Float64Array(a.count * comps);
  for (let i = 0; i < a.count; i++) for (let c = 0; c < comps; c++) { const x = rd(g.bin, base + i * stride + c * sz); out[i * comps + c] = a.normalized ? Math.max(-1, x / mx) : x; }
  return out;
}
const mul = (A, B) => { const C = new Array(16).fill(0); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) C[c * 4 + r] += A[k * 4 + r] * B[c * 4 + k]; return C; };
function local(n) { // matrice (colonnes) d'un nœud
  if (n.matrix) return n.matrix.slice();
  const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1], [tx, ty, tz] = n.translation || [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0, 2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
}
export function tris(g) { // tous les triangles du modèle, en repère du modèle : [[x,y,z] x3]
  const T = [], J = g.json, walk = (ni, M, np) => {
    const n = J.nodes[ni], W = mul(M, local(n)), nm = (np ? np + '/' : '') + (n.name || '');
    if (n.mesh !== undefined) for (const p of J.meshes[n.mesh].primitives) {
      if (p.mode !== undefined && p.mode !== 4) continue;
      const P = read(g, p.attributes.POSITION, 3), cnt = P.length / 3, I = p.indices !== undefined ? read(g, p.indices, 1) : Float64Array.from({ length: cnt }, (_, i) => i);
      const V = (i) => [W[0] * P[i * 3] + W[4] * P[i * 3 + 1] + W[8] * P[i * 3 + 2] + W[12], W[1] * P[i * 3] + W[5] * P[i * 3 + 1] + W[9] * P[i * 3 + 2] + W[13], W[2] * P[i * 3] + W[6] * P[i * 3 + 1] + W[10] * P[i * 3 + 2] + W[14]];
      const mt = (J.materials || [])[p.material] || {}, soft = !!mt.alphaMode && mt.alphaMode !== 'OPAQUE';
      for (let i = 0; i + 2 < I.length; i += 3) { const t = [V(I[i]), V(I[i + 1]), V(I[i + 2])]; t.mat = mt.name || ''; t.node = nm; t.soft = soft; T.push(t); }
    }
    for (const c of n.children || []) walk(c, W, nm);
  };
  const sc = J.scenes[J.scene || 0], I4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; for (const r of sc.nodes) walk(r, I4, '');
  return T;
}
export function socks(g) { // points d'abord écrits par scripts/decor/kit.mjs : { nom: [x, y, z, lacet en degrés] }
  const o = {}; for (const n of g.json.nodes || []) if (/^sock_/.test(n.name || '') && n.mesh === undefined) { const t = n.translation || [0, 0, 0], q = n.rotation || [0, 0, 0, 1]; o[n.name.slice(5)] = [...t, Math.round((2 * Math.atan2(q[1], q[3]) * 180) / Math.PI)]; }
  return o;
}
