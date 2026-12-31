#!/usr/bin/env node
// scripts/nanite/build.mjs — ESSAI (jamais fusionné) : un bâtiment du décor refait « à la Nanite ».
// 1) Détail : chaque triangle du .glb est recoupé là où le relief de sa matière le demande (jusqu'à 3 cm), puis chaque sommet est enfoncé selon
//    le relief de sa matière (les mêmes hauteurs que l'atlas du décor : joints de pierre, tuiles, planches).
// 2) Morceaux : la surface est découpée en grappes de 128 triangles ; des groupes de grappes voisines sont simplifiés de moitié
//    (bords du groupe figés, donc sans fente entre voisins), redécoupés, et ainsi de suite : un arbre de finesses.
// Chaque grappe porte son erreur et celle de son parent : le jeu dessine celles dont l'erreur passe sous le pixel (nanite_lab.js).
//   python3 scripts/make_decor_atlas.py --out /tmp/a.webp --heights /tmp/nan/heights.f32
//   node scripts/nanite/build.mjs bldg_store bldg_workshop [--edge 0.04 --max 0.25 --tol 0.008 --amp 2] [--meshopt /tmp/meshopt/node_modules/meshoptimizer/index.js] [--out www/models/nanite]
import fs from 'fs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const keys = argv.filter((a, i) => !a.startsWith('--') && (i === 0 || !argv[i - 1].startsWith('--')));
const { MeshoptSimplifier: S, MeshoptClusterizer: K } = await import(opt('--meshopt', '/tmp/meshopt/node_modules/meshoptimizer/index.js')); await S.ready; await K.ready;
const EDGE = +opt('--edge', 0.04), MAXE = +opt('--max', 0.25), TOL = +opt('--tol', 0.008), OUT = opt('--out', 'www/models/nanite'), HN = 208, H = new Float32Array(fs.readFileSync(opt('--heights', '/tmp/nan/heights.f32')).buffer);
const TILE = [1.6, 1.2, 2, 2, 2, 2, 2.4, 1.6, 2, 1.2, 2.4, 0.8, 1, 2, 0.5, 2]; // gfx_decor_tex.DECOR_TILE
const AMP = [0.004, 0.004, 0.012, 0.008, 0.010, 0.014, 0.002, 0.014, 0.010, 0.006, 0.02, 0.001, 0.006, 0.008, 0.001, 0.006].map((x) => x * +opt('--amp', 2)); // mètres par écart-type du relief

function height(c, u, v) { // la lecture du shader (decorTap) : colonne = fract(u / T), ligne = 1 - fract(v / T), bilinéaire, périodique
  const T = TILE[c]; let fx = u / T, fy = v / T; fx -= Math.floor(fx); fy = 1 - (fy - Math.floor(fy));
  const x = fx * HN - 0.5, y = fy * HN - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), ax = x - x0, ay = y - y0, o = c * HN * HN, w = (n) => ((n % HN) + HN) % HN;
  const a = H[o + w(y0) * HN + w(x0)], b = H[o + w(y0) * HN + w(x0 + 1)], d = H[o + w(y0 + 1) * HN + w(x0)], e = H[o + w(y0 + 1) * HN + w(x0 + 1)];
  return (a * (1 - ax) + b * ax) * (1 - ay) + (d * (1 - ax) + e * ax) * ay;
}

function readGlb(file) {
  const b = fs.readFileSync(file), jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl)), bin = b.subarray(20 + jl + 8);
  const acc = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], sz = { 5126: 4, 5123: 2, 5125: 4, 5121: 1 }[a.componentType], st = v.byteStride || n * sz, out = new Float64Array(a.count * n);
    for (let k = 0; k < a.count; k++) for (let q = 0; q < n; q++) { const p = (v.byteOffset || 0) + (a.byteOffset || 0) + k * st + q * sz; out[k * n + q] = a.componentType === 5126 ? bin.readFloatLE(p) : sz === 2 ? bin.readUInt16LE(p) : sz === 4 ? bin.readUInt32LE(p) : bin[p]; }
    return out; };
  return j.meshes.map((m) => { const p = m.primitives[0], A = p.attributes; return { mat: j.materials[p.material].name, P: acc(A.POSITION), N: acc(A.NORMAL), C: acc(A.COLOR_0), F: acc(A._SURF), I: acc(p.indices) }; });
}

function refine(m) { // recoupe toute arête plus longue que sa cible ; la règle ne dépend que de l'arête : deux voisins la coupent au même point, pas de fente
  const V = { P: Array.from(m.P), N: Array.from(m.N), C: Array.from(m.C), F: Array.from(m.F) }, W = [], L = [], wm = new Map(), n0 = m.P.length / 3;
  for (let v = 0; v < n0; v++) { const k = [0, 1, 2].map((q) => Math.round(V.P[v * 3 + q] * 1e4)).join(); let w = wm.get(k); if (w === undefined) { wm.set(k, w = L.length); L.push(0); } W.push(w); }
  const mid = new Map(), wmid = new Map(); let T = Array.from(m.I);
  const len = (a, b) => Math.hypot(V.P[a * 3] - V.P[b * 3], V.P[a * 3 + 1] - V.P[b * 3 + 1], V.P[a * 3 + 2] - V.P[b * 3 + 2]);
  const hh = (c, u, v) => Math.max(-2.6, Math.min(1.2, height(c, u, v))), wk = (a, b) => (W[a] < W[b] ? W[a] * 16777216 + W[b] : W[b] * 16777216 + W[a]);
  const dev = (a, b) => { const c = V.F[a * 4] - 1; if (c < 0 || c > 15 || V.F[a * 4 + 1] <= 2) return 0; // écart du relief à la droite a-b, en mètres : là où il est nul, inutile de recouper
    const ua = (V.F[a * 4 + 1] - 32768) / 512, va = (V.F[a * 4 + 2] - 32768) / 512, ub = (V.F[b * 4 + 1] - 32768) / 512, vb = (V.F[b * 4 + 2] - 32768) / 512, ha = hh(c, ua, va), hb = hh(c, ub, vb); let m = 0;
    for (const t of [0.25, 0.5, 0.75]) m = Math.max(m, Math.abs(hh(c, ua + (ub - ua) * t, va + (vb - va) * t) - ha - (hb - ha) * t)); return m * AMP[c]; };
  let need = new Set(); const cut = (a, b) => need.has(wk(a, b)), want = (a, b) => { const l = len(a, b); if (l > MAXE || (l > EDGE && dev(a, b) > TOL)) need.add(wk(a, b)); };
  const split = (a, b) => { const k = a < b ? a * 16777216 + b : b * 16777216 + a; let v = mid.get(k); if (v !== undefined) return v; v = V.P.length / 3; mid.set(k, v);
    for (const q of [0, 1, 2]) { V.P.push((V.P[a * 3 + q] + V.P[b * 3 + q]) / 2); V.N.push((V.N[a * 3 + q] + V.N[b * 3 + q]) / 2); }
    for (const q of [0, 1, 2, 3]) { V.C.push((V.C[a * 4 + q] + V.C[b * 4 + q]) / 2); V.F.push(q === 0 ? V.F[a * 4] : (V.F[a * 4 + q] + V.F[b * 4 + q]) / 2); }
    const q = wk(a, b); let w = wmid.get(q); if (w === undefined) { wmid.set(q, w = L.length); L.push(0); } W.push(w); return v; };
  for (let pass = 0; pass < 24; pass++) {
    const O = []; let did = 0; need = new Set(); for (let t = 0; t < T.length; t += 3) { want(T[t], T[t + 1]); want(T[t + 1], T[t + 2]); want(T[t + 2], T[t]); } // une arête se décide pour ses deux côtés à la fois
    for (let t = 0; t < T.length; t += 3) {
      const a = T[t], b = T[t + 1], c = T[t + 2], ab = cut(a, b), bc = cut(b, c), ca = cut(c, a), n = ab + bc + ca;
      if (!n) { O.push(a, b, c); continue; } did++;
      const x = ab ? split(a, b) : -1, y = bc ? split(b, c) : -1, z = ca ? split(c, a) : -1;
      if (n === 3) O.push(a, x, z, x, b, y, z, y, c, x, y, z);
      else if (n === 1) { if (ab) O.push(a, x, c, x, b, c); else if (bc) O.push(a, b, y, a, y, c); else O.push(a, b, z, z, b, c); }
      else if (!ab) O.push(a, b, y, a, y, z, z, y, c); else if (!bc) O.push(a, x, z, x, b, c, x, c, z); else O.push(a, x, c, x, b, y, x, y, c);
    }
    T = O; if (!did) break;
  }
  return { V, W, T: Uint32Array.from(T), nw: L.length };
}

function displace(r) { // enfonce chaque point selon le relief de sa matière ; les copies d'un même point (coutures) reçoivent le même déplacement moyen
  const { V, W, T } = r, n = W.length, D = new Float64Array(r.nw * 4), P = new Float32Array(n * 3), G = 0.08, cnt = new Map(), grid = new Map(), fade = new Float32Array(r.nw).fill(-1);
  for (let t = 0; t < T.length; t += 3) for (const [a, b] of [[T[t], T[t + 1]], [T[t + 1], T[t + 2]], [T[t + 2], T[t]]]) { const k = W[a] < W[b] ? W[a] * 16777216 + W[b] : W[b] * 16777216 + W[a]; cnt.set(k, (cnt.get(k) || 0) + 1); }
  const first = new Int32Array(r.nw).fill(-1); for (let v = 0; v < n; v++) if (first[W[v]] < 0) first[W[v]] = v;
  const cell = (x, y, z) => Math.floor(x / G) * 73856093 + Math.floor(y / G) * 19349663 + Math.floor(z / G) * 83492791;
  for (const [k, c] of cnt) if (c === 1) for (const w of [Math.floor(k / 16777216), k % 16777216]) { const v = first[w] * 3, q = cell(V.P[v], V.P[v + 1], V.P[v + 2]); let a = grid.get(q); if (!a) grid.set(q, a = []); a.push(v); } // bord libre d'une pièce : il ne bouge pas, sinon un jour s'ouvre avec sa voisine
  const edge = (w) => { if (fade[w] >= 0) return fade[w]; const v = first[w] * 3, x = V.P[v], y = V.P[v + 1], z = V.P[v + 2]; let m = G;
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const o of grid.get(cell(x + i * G, y + j * G, z + k * G)) || []) m = Math.min(m, Math.hypot(V.P[o] - x, V.P[o + 1] - y, V.P[o + 2] - z));
    const f = m / G; return (fade[w] = f * f * (3 - 2 * f)); };
  for (let v = 0; v < n; v++) { const c = V.F[v * 4] - 1, w = W[v] * 4; D[w + 3]++; if (c < 0 || c > 15 || V.F[v * 4 + 1] <= 2) continue;
    const h = Math.max(-2.6, Math.min(1.2, height(c, (V.F[v * 4 + 1] - 32768) / 512, (V.F[v * 4 + 2] - 32768) / 512))), d = Math.max(-0.05, (h - 1.2) * AMP[c]), l = Math.hypot(V.N[v * 3], V.N[v * 3 + 1], V.N[v * 3 + 2]) || 1;
    for (const q of [0, 1, 2]) D[w + q] += V.N[v * 3 + q] / l * d; }
  for (let v = 0; v < n; v++) { const w = W[v] * 4, f = edge(W[v]) / D[w + 3]; for (const q of [0, 1, 2]) P[v * 3 + q] = V.P[v * 3 + q] + D[w + q] * f; }
  return P;
}

function dag(P, T, W) { // l'arbre des grappes
  const C = [], sph = (idx) => { const b = K.computeClusterBounds(idx, P, 3); return { s: [b.centerX, b.centerY, b.centerZ, b.radius], cone: [b.coneAxisX, b.coneAxisY, b.coneAxisZ, b.coneCutoff] }; };
  const cut = (idx, e, gs) => { const mb = K.buildMeshlets(idx, P, 3, 255, 128, 0.25), ids = [];
    for (let i = 0; i < mb.meshletCount; i++) { const m = K.extractMeshlet(mb, i), ix = new Uint32Array(m.triangles.length); for (let k = 0; k < ix.length; k++) ix[k] = m.vertices[m.triangles[k]];
      const b = sph(ix); ids.push(C.length); C.push({ ix, own: b.s, cone: b.cone, e, s: gs || b.s, pe: 1e30, ps: b.s }); }
    return ids; };
  const merge = (list) => { let x = 0, y = 0, z = 0; for (const s of list) { x += s[0]; y += s[1]; z += s[2]; } x /= list.length; y /= list.length; z /= list.length; let r = 0; for (const s of list) r = Math.max(r, Math.hypot(s[0] - x, s[1] - y, s[2] - z) + s[3]); return [x, y, z, r]; };
  let cur = cut(T, 0, null), levels = [cur.length];
  for (let lv = 0; lv < 20 && cur.length > 2; lv++) {
    const by = new Map(), sets = cur.map((id) => new Set(Array.from(C[id].ix, (v) => W[v]))); // grappes voisines : celles qui partagent des points
    sets.forEach((st, i) => { for (const w of st) { let a = by.get(w); if (!a) by.set(w, a = []); a.push(i); } });
    const used = new Uint8Array(cur.length), next = []; let tin = 0, tout = 0;
    const order = cur.map((_, i) => i).sort((a, b) => C[cur[a]].own[0] + C[cur[a]].own[2] * 7 - C[cur[b]].own[0] - C[cur[b]].own[2] * 7);
    for (const i of order) { if (used[i]) continue; used[i] = 1; const g = [i];
      while (g.length < 4) { const sc = new Map(); for (const k of g) for (const w of sets[k]) { const a = by.get(w); if (a.length > 1) for (const o of a) if (!used[o]) sc.set(o, (sc.get(o) || 0) + 1); }
        let best = -1, bs = 0; for (const [o, n] of sc) if (n > bs) { bs = n; best = o; } if (best < 0) break; used[best] = 1; g.push(best); }
      const ids = g.map((k) => cur[k]), tot = ids.reduce((n, id) => n + C[id].ix.length, 0), all = new Uint32Array(tot); let o = 0; for (const id of ids) { all.set(C[id].ix, o); o += C[id].ix.length; }
      tin += tot; const [sm, err] = S.simplify(all, P, 3, Math.floor(tot / 6) * 3, 1e3, ['LockBorder', 'ErrorAbsolute']);
      if (sm.length > tot * 0.78) { next.push(...ids); tout += tot; continue; } // bords figés trop nombreux : ces grappes retenteront leur chance avec d'autres voisines
      const gs = merge(ids.map((id) => C[id].s)), ge = Math.max(...ids.map((id) => C[id].e)) + err + 1e-6;
      for (const id of ids) { C[id].pe = ge; C[id].ps = gs; } next.push(...cut(sm, ge, gs)); tout += sm.length; }
    levels.push(next.length); if (tout > tin * 0.93) break; cur = next;
  }
  cur = C.map((c, i) => i).filter((i) => C[i].pe >= 1e30);
  for (let k = 0; k < 14; k++) { // au sommet : tout ce qui reste forme un seul groupe (plus de bord figé entre voisins), divisé par deux à chaque niveau, jusqu'au poids du modèle léger
    const tot = cur.reduce((n, id) => n + C[id].ix.length, 0); if (tot < 1500 * 3) break;
    const all = new Uint32Array(tot); let o = 0; for (const id of cur) { all.set(C[id].ix, o); o += C[id].ix.length; }
    const [sm, err] = S.simplify(all, P, 3, Math.floor(tot / 6) * 3, 1e3, ['ErrorAbsolute']); if (sm.length > tot * 0.85) break;
    const gs = merge(cur.map((id) => C[id].s)), ge = Math.max(...cur.map((id) => C[id].e)) + err + 1e-6;
    for (const id of cur) { C[id].pe = ge; C[id].ps = gs; } cur = cut(sm, ge, gs); levels.push(-cur.length);
  }
  return { C, levels };
}

fs.mkdirSync(OUT, { recursive: true });
for (const key of keys) {
  const t0 = Date.now(), meshes = [], bufs = []; let off = 0; const put = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), o = off; bufs.push(b); off += b.length; const pad = (4 - off % 4) % 4; if (pad) { bufs.push(Buffer.alloc(pad)); off += pad; } return o; };
  for (const m of readGlb(`www/models/${key}.glb`)) {
    const r = refine(m), P = displace(r), { C, levels } = dag(P, r.T, r.W), nv = r.W.length;
    const N = new Int8Array(nv * 4), Co = new Uint16Array(nv * 4), F = new Uint16Array(nv * 4);
    for (let v = 0; v < nv; v++) { const l = Math.hypot(r.V.N[v * 3], r.V.N[v * 3 + 1], r.V.N[v * 3 + 2]) || 1; for (const q of [0, 1, 2]) N[v * 4 + q] = Math.round(r.V.N[v * 3 + q] / l * 127); for (const q of [0, 1, 2, 3]) { Co[v * 4 + q] = Math.round(r.V.C[v * 4 + q]); F[v * 4 + q] = Math.round(r.V.F[v * 4 + q]); } }
    const ni = C.reduce((n, c) => n + c.ix.length, 0), I = new Uint32Array(ni), CL = new Float32Array(C.length * 20); let o = 0;
    C.forEach((c, i) => { I.set(c.ix, o); CL.set([o, c.ix.length, ...c.own, ...c.cone, ...c.s, c.e, ...c.ps, c.pe], i * 20); o += c.ix.length; });
    let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let v = 0; v < nv; v++) for (const q of [0, 1, 2]) { lo[q] = Math.min(lo[q], P[v * 3 + q]); hi[q] = Math.max(hi[q], P[v * 3 + q]); }
    meshes.push({ mat: m.mat, base: m.I.length / 3, tris: r.T.length / 3, nv, nc: C.length, ni, levels, box: [...lo, ...hi], pos: put(P), nrm: put(N), col: put(Co), surf: put(F), idx: put(I), cl: put(CL) });
    console.log(`${key} · ${m.mat} : ${m.I.length / 3} → ${r.T.length / 3} triangles, ${nv} sommets, ${C.length} grappes, niveaux ${levels.join(' ')}`);
  }
  let head = Buffer.from(JSON.stringify({ key, edge: EDGE, meshes })); head = Buffer.concat([head, Buffer.alloc((4 - head.length % 4) % 4, 32)]);
  const h8 = Buffer.alloc(8); h8.writeUInt32LE(0x4e414e31, 0); h8.writeUInt32LE(head.length, 4);
  fs.writeFileSync(`${OUT}/${key}.nan`, Buffer.concat([h8, head, ...bufs]));
  console.log(`${key} : ${((8 + head.length + off) / 1048576).toFixed(1)} Mo en ${((Date.now() - t0) / 1000).toFixed(0)} s (le .glb : ${(fs.statSync(`www/models/${key}.glb`).size / 1024).toFixed(0)} Ko)`);
}
