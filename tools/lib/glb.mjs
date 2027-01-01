// tools/lib/glb.mjs — Lecture d'un .glb sous Node, sans three.
//   glb(file) (= readGlb)    { json, bin }          accessor(g, i) (= read)   accesseur -> Float64Array (stride, normalisé, quantifié)
//   tris(g)                  triangles en repère du modèle ; chacun porte sa matière .mat, son nœud .node, .soft si la matière est découpée ou
//                            transparente (feuillage)
//   socks(g)                 nœuds vides « sock_* » (points d'abord)
//   badFloats(g)             nombres invalides (NaN, infini) par attribut, ou null
//   worlds(g)                matrice monde de chaque nœud
//   restVertices(g, fn)      sommets de la pose de repos APRÈS habillage par le squelette (matrice des os x inverse de liaison), comme le jeu les dessine
import fs from 'node:fs';
const CT = { 5120: [1, 'readInt8', 127], 5121: [1, 'readUInt8', 255], 5122: [2, 'readInt16LE', 32767], 5123: [2, 'readUInt16LE', 65535], 5125: [4, 'readUInt32LE', 1], 5126: [4, 'readFloatLE', 1] };
const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

export function glb(file) {
  const b = fs.readFileSync(file), jl = b.readUInt32LE(12), json = JSON.parse(b.subarray(20, 20 + jl).toString('utf8')), o = 20 + jl;
  return { json, bin: o + 8 <= b.length ? b.subarray(o + 8, o + 8 + b.readUInt32LE(o)) : Buffer.alloc(0) };
}
export function accessor(g, i) {
  const a = g.json.accessors[i], n = NC[a.type], out = new Float64Array(a.count * n); if (a.bufferView === undefined) return out;
  const v = g.json.bufferViews[a.bufferView], [sz, fn, mx] = CT[a.componentType], st = v.byteStride || sz * n, base = (v.byteOffset || 0) + (a.byteOffset || 0), k = a.normalized ? 1 / mx : 1;
  for (let e = 0; e < a.count; e++) for (let c = 0; c < n; c++) { const x = g.bin[fn](base + e * st + c * sz) * k; out[e * n + c] = a.normalized ? Math.max(-1, x) : x; }
  return out;
}
// Nombres invalides (NaN, infini) rangés dans un .glb : { 'maille.ATTRIBUT': combien } ou null. Chaque puce les lit à sa façon : la peau numérotée NaN sortait juste sous Chromium, blanche sur iPhone.
export function badFloats(g) {
  const N = {}, out = {}; for (const m of g.json.meshes || []) for (const p of m.primitives) for (const t of [p.attributes, ...(p.targets || [])]) for (const k in t) N[t[k]] = m.name + '.' + k;
  (g.json.accessors || []).forEach((a, i) => {
    if (a.componentType !== 5126 || a.bufferView === undefined) return;
    const v = g.json.bufferViews[a.bufferView], n = NC[a.type], st = v.byteStride || 4 * n, base = (v.byteOffset || 0) + (a.byteOffset || 0); let k = 0;
    for (let e = 0; e < a.count; e++) for (let c = 0; c < n; c++) if ((g.bin[base + e * st + c * 4 + 3] & 127) === 127 && g.bin[base + e * st + c * 4 + 2] > 127) k++;
    if (k) out[N[i] || 'accesseur ' + i] = k;
  });
  return Object.keys(out).length ? out : null;
}
export { glb as readGlb, accessor as read };
const mul = (a, b) => { const r = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let l = 0; l < 4; l++) for (let k = 0; k < 4; k++) r[c * 4 + l] += a[k * 4 + l] * b[c * 4 + k]; return r; };
const local = (n) => {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1], [tx, ty, tz] = n.translation || [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0, 2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
};
export function worlds(g) {
  const N = g.json.nodes || [], W = new Array(N.length), walk = (i, M) => { W[i] = mul(M, local(N[i])); for (const c of N[i].children || []) walk(c, W[i]); };
  const child = new Set(N.flatMap((n) => n.children || [])); N.forEach((_, i) => { if (!child.has(i)) walk(i, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); });
  return W;
}
// Os du jeu de chaque articulation d'une peau : un os ajouté au corps sculpté (doigt, orteil, paupière…) compte pour celui dont il descend.
const GAME = /^(Hips|Spine|Chest|Neck|Head|Cape|(Upper|Lower)(Arm|Leg)_[LR]|(Hand|Foot)_[LR])$/;
export function hostBones(J, sk) {
  if (!sk.joints.some((j) => J.nodes[j].name === 'Index1_L')) return sk.joints.map((j) => J.nodes[j].name); // bêtes, habits, corps à 17 os
  const up = new Map(); J.nodes.forEach((n, i) => (n.children || []).forEach((c) => up.set(c, i)));
  return sk.joints.map((j) => { let i = j; while (i !== undefined && !GAME.test(J.nodes[i].name || '')) i = up.get(i); return J.nodes[i === undefined ? j : i].name; });
}
// Chaque sommet dessiné au repos : fn(x, y, z, os dominant ou '', nom de matière, attributs, indice, morphs(nom) -> [dx, dy, dz])
export function restVertices(g, fn) {
  const W = worlds(g), J = g.json;
  J.nodes.forEach((n, ni) => {
    if (n.mesh === undefined) return;
    const m = J.meshes[n.mesh], sk = n.skin !== undefined ? J.skins[n.skin] : null, names = sk ? hostBones(J, sk) : null;
    const ibm = sk ? accessor(g, sk.inverseBindMatrices) : null, M = sk ? sk.joints.map((j, k) => mul(W[j], Array.from(ibm.subarray(k * 16, k * 16 + 16)))) : null, tn = (m.extras && m.extras.targetNames) || [];
    for (const p of m.primitives) {
      const P = accessor(g, p.attributes.POSITION), Jn = sk ? accessor(g, p.attributes.JOINTS_0) : null, Wg = sk ? accessor(g, p.attributes.WEIGHTS_0) : null, mat = p.material !== undefined ? J.materials[p.material].name || '' : '';
      const T = (p.targets || []).map((t) => (t.POSITION !== undefined ? accessor(g, t.POSITION) : null));
      for (let i = 0; i < P.length / 3; i++) {
        const at = (px, py, pz) => { let x = 0, y = 0, z = 0, s = 0; for (let c = 0; c < (sk ? 4 : 1); c++) { const w = sk ? Wg[i * 4 + c] : 1; if (!w) continue; const A = sk ? M[Jn[i * 4 + c]] : W[ni]; s += w;
          x += w * (A[0] * px + A[4] * py + A[8] * pz + A[12]); y += w * (A[1] * px + A[5] * py + A[9] * pz + A[13]); z += w * (A[2] * px + A[6] * py + A[10] * pz + A[14]); } return [x / s, y / s, z / s]; };
        let bj = 0; if (sk) for (let c = 1; c < 4; c++) if (Wg[i * 4 + c] > Wg[i * 4 + bj]) bj = c;
        const q = at(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
        fn(q[0], q[1], q[2], sk ? names[Jn[i * 4 + bj]] : '', mat, n.name || '', (name) => { const t = T[tn.indexOf(name)]; return t ? at(P[i * 3] + t[i * 3], P[i * 3 + 1] + t[i * 3 + 1], P[i * 3 + 2] + t[i * 3 + 2]) : q; });
      }
    }
  });
}
export function tris(g) { // tous les triangles du modèle, en repère du modèle : [[x,y,z] x3]
  const T = [], J = g.json, walk = (ni, M, np) => {
    const n = J.nodes[ni], W = mul(M, local(n)), nm = (np ? np + '/' : '') + (n.name || '');
    if (n.mesh !== undefined) for (const p of J.meshes[n.mesh].primitives) {
      if (p.mode !== undefined && p.mode !== 4) continue;
      const P = accessor(g, p.attributes.POSITION), cnt = P.length / 3, I = p.indices !== undefined ? accessor(g, p.indices) : Float64Array.from({ length: cnt }, (_, i) => i);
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
