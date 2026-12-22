// scripts/beings/gear/build.mjs — D'une fiche d'objet (items/*.mjs, contrat en tête de scripts/make_gear.mjs) à son maillage et à sa
// case de texture : solides de l'établi (kit.mjs) -> normales par coin (arêtes vives gardées) -> nappes rangées dans la case carrée
// de la fiche (les longues nappes sont coupées en bandes : une épée d'un mètre tient dans 192 texels) -> texture peinte texel par
// texel (paint(c, P)) avec l'ombre de contact entre pièces (rayons courts, objet et fourreau chacun pour soi) -> sommets (position,
// normale, UV dans la case, teinte et métal : _TINT) -> points nommés et mesures (extras du nœud). L'atlas et le .glb : pack.mjs.
// Le point peint c : { p [x, y, z], n [nx, ny, nz] (et x, y, z, nx, ny, nz), tag, mat, node 'arm' | 'sheath', part (rang du solide),
//   ao (1 dégagé … 0 enfoui), edge (0 au plat … 1 sur une arête vive saillante, sur edgeW mètres), u, v (mètres dans la nappe :
//   déroulé = u autour, v le long ; à plat = les deux axes du plan), s, t (0..1 autour et le long, nappes déroulées seulement) }.
import { makeKit, V } from './kit.mjs';
import * as PAINT from './paint.mjs';

export const GUTTER = 2, PAD = 2, SIZES = [96, 128, 192, 256], FAMILIES = ['weapon', 'shield', 'tool', 'bag'], BUDGET = { weapon: 800, shield: 800, tool: 520, bag: 1160 }, SHEATH_MAX = 300;
const METALS = new Set(['steel', 'iron', 'bronze', 'brass', 'silver']); // sommet _TINT : bit 0 teinté par la matière de l'objet, bit 1 métal (brillant)
const { add, sub, mul, dot, cross, len, norm, sstep } = V, cl = (x) => Math.max(-1, Math.min(1, x)), r4 = (v) => Math.round(v * 1e4) / 1e4;

function shade(s) { // normales par coin, et par arête : saillie (0 plate ou rentrante … 1 fil de lame) lue par c.edge
  const fn = [], inc = s.pos.map(() => []), E = new Map(), N = s.pos.length;
  s.tris.forEach((t, i) => { const p = t.v.map((v) => s.pos[v]), m = cross(sub(p[1], p[0]), sub(p[2], p[0])), ar = len(m); fn.push(mul(m, 1 / (ar || 1)));
    t.ang = [0, 1, 2].map((j) => Math.acos(cl(dot(norm(sub(p[(j + 1) % 3], p[j])), norm(sub(p[(j + 2) % 3], p[j]))))));
    t.eh = [0, 1, 2].map((j) => ar / (len(sub(p[(j + 2) % 3], p[(j + 1) % 3])) || 1)); // hauteur du sommet j au-dessus de l'arête d'en face
    t.v.forEach((v, j) => { inc[v].push([i, j]); E.set(v * N + t.v[(j + 1) % 3], [i, j]); }); });
  const cs = Math.cos(s.crease * Math.PI / 180);
  s.tris.forEach((t, i) => {
    t.n = t.v.map((v) => { let n = [0, 0, 0]; for (const [o, j] of inc[v]) if (dot(fn[i], fn[o]) >= cs) n = add(n, mul(fn[o], s.tris[o].ang[j])); return norm(n); });
    t.es = [0, 1, 2].map((j) => { const tw = E.get(t.v[(j + 1) % 3] * N + t.v[j]); if (!tw) return 0; // es[j] : arête en face du sommet (j + 2) % 3
      const o = s.tris[tw[0]], opp = s.pos[o.v[(tw[1] + 2) % 3]], th = Math.acos(cl(dot(fn[i], fn[tw[0]]))) * 180 / Math.PI;
      return dot(fn[i], sub(opp, s.pos[t.v[j]])) < -1e-9 && th >= Math.min(s.crease, 45) ? Math.min(1, 0.25 + 0.75 * (th - 30) / 120) : 0; }); });
}

// Range les nappes de tous les solides dans la case de `size` texels : finesse commune (texels par mètre × den du solide) cherchée
// par dichotomie ; une nappe plus longue que la case est coupée en bandes le long de ses carreaux. Pose t.px (coins en texels).
function layout(solids, size) {
  const inner = size - 2 * GUTTER, charts = new Map(), quads = new Map(); let area = 0;
  for (const s of solids) { const d = typeof s.den === 'number' ? [s.den, s.den] : s.den;
    for (const t of s.tris) { const rolled = t.key[0] === 'R' || t.key[0] === 'S'; t.m = t.uv.map((c) => [c[0] * d[0], c[1] * (rolled ? d[1] : d[0])]);
      const k = s.uid + ':' + t.key; let ch = charts.get(k); if (!ch) charts.set(k, (ch = { k, tris: [] })); ch.tris.push(t);
      const qk = s.uid + ':' + t.q; let q = quads.get(qk); if (!q) quads.set(qk, (q = [0, 0, 0])); for (const m of t.m) { q[0] += m[0]; q[1] += m[1]; q[2]++; } t.qc = q;
      area += Math.abs((t.m[1][0] - t.m[0][0]) * (t.m[2][1] - t.m[0][1]) - (t.m[1][1] - t.m[0][1]) * (t.m[2][0] - t.m[0][0])) / 2; } }
  const bb = (tris) => { const mn = [1e9, 1e9], mx = [-1e9, -1e9]; for (const t of tris) for (const m of t.m) for (let j = 0; j < 2; j++) { if (m[j] < mn[j]) mn[j] = m[j]; if (m[j] > mx[j]) mx[j] = m[j]; } return { mn, w: mx[0] - mn[0], h: mx[1] - mn[1] }; };
  for (const ch of charts.values()) Object.assign(ch, bb(ch.tris));
  const pieces = (D) => { const out = [], maxM = (inner - 2 * PAD - 1) / D;
    for (const ch of charts.values()) { let ok = false;
      for (let extra = 0; extra < 4 && !ok; extra++) { const nx = Math.max(1, Math.ceil(ch.w / maxM)) + (ch.w >= ch.h ? extra : 0), ny = Math.max(1, Math.ceil(ch.h / maxM)) + (ch.w >= ch.h ? 0 : extra), G = new Map();
        if (nx === 1 && ny === 1) G.set(0, ch.tris); else for (const t of ch.tris) { const g = Math.min(nx - 1, Math.floor((t.qc[0] / t.qc[2] - ch.mn[0]) / (ch.w / nx || 1))) + nx * Math.min(ny - 1, Math.floor((t.qc[1] / t.qc[2] - ch.mn[1]) / (ch.h / ny || 1))); if (!G.has(g)) G.set(g, []); G.get(g).push(t); }
        const P = [...G].sort((a, b) => a[0] - b[0]).map(([g, tris]) => ({ key: ch.k + '/' + g, tris, ...bb(tris) })); ok = P.every((p) => p.w <= maxM && p.h <= maxM); if (ok) out.push(...P); }
      if (!ok) return null; }
    return out; };
  const pack = (D) => { const pc = pieces(D); if (!pc) return null;
    const R = pc.map((p) => { const w = Math.ceil(p.w * D) + 2 * PAD, h = Math.ceil(p.h * D) + 2 * PAD, rot = h > w; return { p, w: rot ? h : w, h: rot ? w : h, rot }; }).sort((a, b) => b.h - a.h || b.w - a.w || (a.p.key < b.p.key ? -1 : 1));
    const shelves = []; let y = 0;
    for (const r of R) { let sh = shelves.find((q) => q.x + r.w <= inner && r.h <= q.h); if (!sh) { if (y + r.h > inner || r.w > inner) return null; sh = { x: 0, y, h: r.h }; shelves.push(sh); y += r.h; } r.x = sh.x; r.y = sh.y; sh.x += r.w; }
    return R; };
  let hi = Math.sqrt(inner * inner / (area || 1)), lo = hi / 2, best = null;
  while (!(best = pack(lo))) { lo /= 1.4; if (lo < hi / 400) throw new Error('dépliage : les nappes ne tiennent pas dans la case de ' + size); }
  for (let it = 0; it < 18; it++) { const m = (lo + hi) / 2, r = pack(m); if (r) { lo = m; best = r; } else hi = m; }
  for (const r of best) for (const t of r.p.tris) t.px = t.m.map((m) => { const a = (m[0] - r.p.mn[0]) * lo + PAD, b = (m[1] - r.p.mn[1]) * lo + PAD; return [GUTTER + r.x + (r.rot ? b : a), GUTTER + r.y + (r.rot ? a : b)]; });
  return { density: lo, charts: best.length };
}

const RAYS = [[0, 0, 1, 1], ...[0, 1, 2, 3, 4, 5].map((k) => { const a = k * Math.PI / 3 + 0.3, e = k & 1 ? 0.95 : 0.6; return [Math.cos(a) * Math.sin(e), Math.sin(a) * Math.sin(e), Math.cos(e), 0.8]; })];
function hit(o, p, d, R) { // rayon p + t d contre le triangle o ; rend t ou -1
  const e1 = o.e1, e2 = o.e2, hx = d[1] * e2[2] - d[2] * e2[1], hy = d[2] * e2[0] - d[0] * e2[2], hz = d[0] * e2[1] - d[1] * e2[0], det = e1[0] * hx + e1[1] * hy + e1[2] * hz; if (det > -1e-14 && det < 1e-14) return -1;
  const f = 1 / det, sx = p[0] - o.a[0], sy = p[1] - o.a[1], sz = p[2] - o.a[2], u = f * (sx * hx + sy * hy + sz * hz); if (u < 0 || u > 1) return -1;
  const qx = sy * e1[2] - sz * e1[1], qy = sz * e1[0] - sx * e1[2], qz = sx * e1[1] - sy * e1[0], v = f * (d[0] * qx + d[1] * qy + d[2] * qz); if (v < 0 || u + v > 1) return -1;
  const t = f * (e2[0] * qx + e2[1] * qy + e2[2] * qz); return t > 1e-5 && t < R ? t : -1;
}

function bake(solids, def, size) {
  const S = size, img = new Uint8Array(S * S * 4), done = new Uint8Array(S * S), R = def.ao ?? 0.025, aoK = def.aoK ?? 0.6, EW = def.edgeW ?? 0.006, occ = {};
  for (const s of solids) for (const t of s.tris) { const [a, b, c] = t.v.map((v) => s.pos[v]), cen = mul(add(add(a, b), c), 1 / 3); t.o = { a, e1: sub(b, a), e2: sub(c, a), cen, rad: Math.max(len(sub(a, cen)), len(sub(b, cen)), len(sub(c, cen))) }; (occ[s.node] || (occ[s.node] = [])).push(t.o); }
  const c = { p: [0, 0, 0], n: [0, 0, 0], x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, tag: '', mat: '', node: '', part: 0, ao: 1, edge: 0, u: 0, v: 0, s: 0, t: 0 }, near = [], d = [0, 0, 0], o0 = [0, 0, 0];
  for (const s of solids) { c.tag = s.tag; c.mat = s.mat; c.node = s.node; c.part = s.uid;
    for (const t of s.tris) {
      const [A, B, C] = t.v.map((v) => s.pos[v]), [ax, ay] = t.px[0], [bx, by] = t.px[1], [dx, dy] = t.px[2], area = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax); if (Math.abs(area) < 1e-9) continue;
      const cand = R > 0 && aoK > 0 ? occ[s.node].filter((o) => o !== t.o && len(sub(o.cen, t.o.cen)) < o.rad + t.o.rad + R) : [];
      const X0 = Math.max(0, Math.floor(Math.min(ax, bx, dx)) - 1), X1 = Math.min(S - 1, Math.ceil(Math.max(ax, bx, dx)) + 1), Y0 = Math.max(0, Math.floor(Math.min(ay, by, dy)) - 1), Y1 = Math.min(S - 1, Math.ceil(Math.max(ay, by, dy)) + 1), e = 0.75 / Math.sqrt(Math.abs(area));
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
        const px = x + 0.5, py = y + 0.5; let w0 = ((bx - px) * (dy - py) - (by - py) * (dx - px)) / area, w1 = ((dx - px) * (ay - py) - (dy - py) * (ax - px)) / area, w2 = 1 - w0 - w1;
        if (w0 < -e || w1 < -e || w2 < -e) continue;
        const i = y * S + x, inside = w0 >= 0 && w1 >= 0 && w2 >= 0; if (done[i] === 2 || (done[i] === 1 && !inside)) continue;
        w0 = Math.max(0, w0); w1 = Math.max(0, w1); w2 = Math.max(0, w2); const ws = w0 + w1 + w2; w0 /= ws; w1 /= ws; w2 /= ws; const W = [w0, w1, w2];
        for (let j = 0; j < 3; j++) { c.p[j] = w0 * A[j] + w1 * B[j] + w2 * C[j]; c.n[j] = w0 * t.n[0][j] + w1 * t.n[1][j] + w2 * t.n[2][j]; }
        const nl = Math.hypot(c.n[0], c.n[1], c.n[2]) || 1; c.n[0] /= nl; c.n[1] /= nl; c.n[2] /= nl; c.x = c.p[0]; c.y = c.p[1]; c.z = c.p[2]; c.nx = c.n[0]; c.ny = c.n[1]; c.nz = c.n[2];
        c.u = w0 * t.uv[0][0] + w1 * t.uv[1][0] + w2 * t.uv[2][0]; c.v = w0 * t.uv[0][1] + w1 * t.uv[1][1] + w2 * t.uv[2][1]; c.s = w0 * t.uv[0][2] + w1 * t.uv[1][2] + w2 * t.uv[2][2]; c.t = w0 * t.uv[0][3] + w1 * t.uv[1][3] + w2 * t.uv[2][3];
        c.edge = 0; for (let j = 0; j < 3; j++) if (t.es[j]) { const k = (j + 2) % 3, v = t.es[j] * (1 - sstep(0, EW, W[k] * t.eh[k])); if (v > c.edge) c.edge = v; }
        let shadow = 0;
        if (cand.length) { near.length = 0; for (const o of cand) if (Math.hypot(o.cen[0] - c.p[0], o.cen[1] - c.p[1], o.cen[2] - c.p[2]) < o.rad + R) near.push(o);
          if (near.length) { const tx = V.perp(c.n, [0.3, 1, 0.2]), ty = cross(c.n, tx); let sum = 0, wsum = 0; for (let j = 0; j < 3; j++) o0[j] = c.p[j] + c.n[j] * 2e-4;
            for (const r of RAYS) { for (let j = 0; j < 3; j++) d[j] = tx[j] * r[0] + ty[j] * r[1] + c.n[j] * r[2]; let best = 0; for (const o of near) { const h = hit(o, o0, d, R); if (h > 0) { const k = 1 - h / R; if (k > best) best = k; } } sum += best * r[3]; wsum += r[3]; }
            shadow = sum / wsum; } }
        c.ao = 1 - shadow; const rgb = def.paint(c, PAINT), k = 1 - aoK * shadow;
        img[i * 4] = Math.max(0, Math.min(255, rgb[0] * k * 255)); img[i * 4 + 1] = Math.max(0, Math.min(255, rgb[1] * k * 255)); img[i * 4 + 2] = Math.max(0, Math.min(255, rgb[2] * k * 255)); img[i * 4 + 3] = 255; done[i] = inside ? 2 : 1;
      }
    } }
  let cur = done.map((v) => (v ? 1 : 0)), filled = 0; for (let i = 0; i < S * S; i++) filled += cur[i];
  for (let it = 0; it < PAD + GUTTER + 2; it++) { const nx = Uint8Array.from(cur); // étale les bords des nappes (filtrage, mipmaps)
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x; if (cur[i]) continue; let r = 0, g = 0, b = 0, n = 0;
      for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const xx = x + k, yy = y + j; if (xx < 0 || yy < 0 || xx >= S || yy >= S) continue; const o = yy * S + xx; if (cur[o]) { r += img[o * 4]; g += img[o * 4 + 1]; b += img[o * 4 + 2]; n++; } }
      if (n) { img[i * 4] = r / n; img[i * 4 + 1] = g / n; img[i * 4 + 2] = b / n; img[i * 4 + 3] = 255; nx[i] = 1; } }
    cur = nx; }
  let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < S * S; i++) if (cur[i]) { r += img[i * 4]; g += img[i * 4 + 1]; b += img[i * 4 + 2]; n++; }
  for (let i = 0; i < S * S; i++) if (!cur[i]) { img[i * 4] = r / n; img[i * 4 + 1] = g / n; img[i * 4 + 2] = b / n; img[i * 4 + 3] = 255; } // le reste de la case : teinte moyenne de l'objet
  return { w: S, h: S, data: img, fill: filled / (S * S) };
}

function assemble(solids, node, size, tintOf) { // sommets uniques par (solide, point, normale, texel)
  const key = new Map(), pos = [], nor = [], uv = [], tint = [], tri = [], mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (const s of solids) { if (s.node !== node) continue; const tv = tintOf(s) | (METALS.has(s.mat) ? 2 : 0);
    for (const t of s.tris) for (let j = 0; j < 3; j++) { const p = s.pos[t.v[j]], n = t.n[j], q = t.px[j], k = s.uid + ',' + t.v[j] + ',' + Math.round(n[0] * 127) + ',' + Math.round(n[1] * 127) + ',' + Math.round(n[2] * 127) + ',' + Math.round(q[0] * 32) + ',' + Math.round(q[1] * 32); let i = key.get(k);
      if (i === undefined) { i = pos.length / 3; key.set(k, i); pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]); uv.push(q[0] / size, q[1] / size); tint.push(tv); for (let a = 0; a < 3; a++) { if (p[a] < mn[a]) mn[a] = p[a]; if (p[a] > mx[a]) mx[a] = p[a]; } }
      tri.push(i); } }
  return { pos: Float64Array.from(pos), nor: Float64Array.from(nor), uv: Float64Array.from(uv), tint: Uint8Array.from(tint), tri: Uint32Array.from(tri), box: [...mn, ...mx].map(r4) };
}

function extremes(S) { // haut et bas du nœud : milieu des sommets à moins d'un millimètre du sommet extrême
  let lo = 1e9, hi = -1e9; for (const s of S) for (const p of s.pos) { if (p[1] < lo) lo = p[1]; if (p[1] > hi) hi = p[1]; }
  const mean = (f) => { let a = [0, 0, 0], n = 0; for (const s of S) for (const p of s.pos) if (f(p[1])) { a = add(a, p); n++; } return mul(a, 1 / (n || 1)); };
  return { tip: mean((y) => y > hi - 1e-3), butt: mean((y) => y < lo + 1e-3) };
}
const roundPts = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v).map(([k, v]) => [k, Array.isArray(v[0]) ? v.map((q) => (Array.isArray(q[0]) ? q.map((w) => w.map(r4)) : q.map(r4))) : v.map(r4)]));

// Fabrique l'objet d'une fiche. Rend { key, def, nodes { arm, sheath? } (maillages : pos, nor, uv dans la case 0..1, tint, tri, box),
// tex { w, h, data RGBA } (la case), extras { arm, sheath? } (sans la case de l'atlas : pack.mjs l'ajoute), stats }.
export function buildItem(def) {
  const who = 'fiche ' + (def && def.key), bad = (m) => { throw new Error(who + ' : ' + m); };
  if (!def || !/^[a-z][a-z0-9_]*$/.test(def.key || '')) bad('clé absente ou mal formée');
  if (!FAMILIES.includes(def.family)) bad('family doit être ' + FAMILIES.join(' | ')); if (!SIZES.includes(def.tex)) bad('tex doit être ' + SIZES.join(' | '));
  if (!(def.tris > 0) || def.tris > BUDGET[def.family]) bad('tris (budget) doit être entre 1 et ' + BUDGET[def.family]);
  for (const f of ['parts', 'paint', 'tint']) if (typeof def[f] !== 'function') bad(f + '() manque');
  const t0 = Date.now(), K = makeKit('arm'); def.parts(K); let KS = null; if (def.sheath) { KS = makeKit('sheath', K); def.sheath.parts(KS, K); }
  const solids = [...K.S, ...(KS ? KS.S : [])]; if (!K.S.length) bad('parts() n\'a rien fabriqué');
  solids.forEach((s, i) => { s.uid = i; if (!s.closed || !(s.vol > 0)) bad('solide « ' + s.tag + ' » (n° ' + i + ') ouvert ou retourné'); shade(s); });
  const L = layout(solids, def.tex), tex = bake(solids, def, def.tex), tintOf = (q) => (def.tint(q.tag, q.mat) ? 1 : 0), arm = assemble(solids, 'arm', def.tex, tintOf), sheath = KS ? assemble(solids, 'sheath', def.tex, tintOf) : null;
  if (arm.tri.length / 3 > def.tris) bad(arm.tri.length / 3 + ' triangles pour un budget de ' + def.tris);
  if (sheath && sheath.tri.length / 3 > (def.sheath.tris || SHEATH_MAX)) bad('fourreau : ' + sheath.tri.length / 3 + ' triangles pour un budget de ' + (def.sheath.tris || SHEATH_MAX));
  // points nommés : règles automatiques, puis repères posés par les aides (K.mark), puis points(G) de la fiche
  const held = def.family !== 'bag', ex = extremes(K.S); let m = 0, cg = [0, 0, 0]; for (const s of K.S) { m += s.rho * s.vol; cg = add(cg, mul(s.cen, s.rho * s.vol)); } cg = mul(cg, 1 / (m || 1));
  const tagBox = (tag) => { const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (const s of solids) if (s.tag === tag) for (const p of s.pos) for (let j = 0; j < 3; j++) { if (p[j] < mn[j]) mn[j] = p[j]; if (p[j] > mx[j]) mx[j] = p[j]; } return [...mn, ...mx]; };
  let pts = { ...(held ? { grip: [0, 0, 0] } : {}), tip: ex.tip, butt: ex.butt, cg, ...K.marks, ...(KS && KS.marks.mouth ? { mouth: KS.marks.mouth } : {}) };
  if (def.points) pts = { ...pts, ...def.points({ marks: K.marks, box: arm.box, cg, tagBox, K }) };
  pts = roundPts(pts); const dist = (a, b) => r4(len(sub(a, b)));
  const extras = { arm: { key: def.key, family: def.family, len: held ? dist(pts.tip, pts.grip) : r4(pts.tip[1] - pts.butt[1]), box: arm.box, tris: arm.tri.length / 3, points: pts } };
  if (sheath) { const sp = roundPts({ mouth: KS.marks.mouth, tip: KS.marks.tip || extremes(KS.S).tip, ...(def.sheath.points ? def.sheath.points({ marks: KS.marks, box: sheath.box }) : {}) });
    extras.sheath = { key: def.key, family: def.family, part: 'sheath', len: sp.mouth && sp.tip ? dist(sp.tip, sp.mouth) : 0, box: sheath.box, tris: sheath.tri.length / 3, points: sp }; }
  const stats = { key: def.key, family: def.family, tris: extras.arm.tris, sheathTris: sheath ? extras.sheath.tris : 0, verts: arm.pos.length / 3 + (sheath ? sheath.pos.length / 3 : 0), solids: solids.length, charts: L.charts, texelsPerM: Math.round(L.density), fill: +tex.fill.toFixed(2), mass: +(m * 1000).toFixed(2), ms: Date.now() - t0 };
  return { key: def.key, def, nodes: { arm, ...(sheath ? { sheath } : {}) }, tex, extras, stats };
}
