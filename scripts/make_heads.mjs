#!/usr/bin/env node
// scripts/make_heads.mjs — Têtes humaines : lit la base anatomique de MakeHuman (CC0 : maillage, corpulences, âges, traits) et en tire
// scripts/beings/human/sculpt/tetes.json, la seule chose que l'atelier des corps lit ensuite (make_humans.mjs, sculpt/tete.mjs).
//   node scripts/make_heads.mjs --mh <dossier mpfb2> [--tris 4200]
// Où la trouver : paquet PyPI « anny » (roue, dossier anny/data/mpfb2 ; sa LICENSE.md = CC0 1.0). Rien n'en est exécuté, rien d'autre n'en est gardé.
// Une seule topologie pour les quatre têtes : moitié gauche allégée puis mise en miroir ; chaque sommet est un mélange de sommets de la base,
// si bien que toute forme de MakeHuman (sexe, âge, origine, nez, mâchoire…) s'y lit sans rien refaire.
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { decimate } from './beings/qem.mjs';
import { KINDS, TRAITS, AGES, SIZE } from './beings/human/sculpt/traits.mjs';
import { nearestOn } from './beings/human/sculpt/near.mjs';
import { packTable } from './beings/human/sculpt/pack.mjs';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i < 0 ? d : argv[i + 1]; };
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), MH = opt('--mh'), TRIS = +opt('--tris', 4200); if (!MH) { console.error('--mh <dossier mpfb2> manque'); process.exit(1); }
const rd = (f) => fs.readFileSync(path.join(MH, f)), json = (f) => JSON.parse(rd(f));

// la base : sommets, coordonnées de texture, faces par groupe
const V = [], VT = [], F = []; { let g = ''; for (const l of rd('3dobjs/base.obj').toString().split('\n')) { const a = l.trim().split(/\s+/); if (a[0] === 'v') V.push(+a[1], +a[2], +a[3]); else if (a[0] === 'vt') VT.push(+a[1], +a[2]); else if (a[0] === 'g') g = a[1]; else if (a[0] === 'f') F.push({ g, v: a.slice(1).map((s) => +s.split('/')[0] - 1), t: a.slice(1).map((s) => +s.split('/')[1] - 1) }); } }
const memo = new Map(), target = (n) => { let o = memo.get(n); if (!o) { o = []; for (const l of zlib.gunzipSync(rd('targets/' + n + '.target.gz')).toString().split('\n')) { const a = l.trim().split(/\s+/); if (a.length >= 4 && a[0][0] !== '#') o.push(a.map(Number)); } memo.set(n, o); } return o; };
const shape = (list, P = new Float64Array(V.length)) => { for (const [n, w] of list) for (const [i, x, y, z] of target(n)) { P[i * 3] += x * w; P[i * 3 + 1] += y * w; P[i * 3 + 2] += z * w; } return P; };
const groups = json('mesh_metadata/basemesh_vertex_groups.json'), ids = (n) => groups[n].flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i)), mean = (P, L) => [0, 1, 2].map((k) => L.reduce((s, i) => s + P[i * 3 + k], 0) / L.length);
const MIR = new Map(rd('mesh_metadata/hm08.mirror').toString().split('\n').map((l) => l.trim().split(/\s+/).slice(0, 2).map(Number)).filter((a) => a.length === 2).flatMap(([a, b]) => [[a, b], [b, a]])), mir = (i) => (MIR.has(i) ? MIR.get(i) : i);

// les quatre têtes, œil gauche à sa place : x depuis le milieu, y et z depuis le centre de l'œil, à l'échelle du jeu
const LE = ids('joint-l-eye'), T = {}; for (const k in KINDS) { const P = shape(KINDS[k], Float64Array.from(V)), e = mean(P, LE), s = SIZE[k]; T[k] = { s, e, P: P.map((v, i) => { const q = (v - (i % 3 ? e[i % 3] : 0)) * s; return i % 3 === 1 && q < 0 && k[0] === 'c' ? q * 0.92 : q; }) }; } // enfant : bas du visage un peu plus court
const N = V.length / 3, M = new Float64Array(V.length); for (const k in T) for (let i = 0; i < M.length; i++) M[i] += T[k].P[i] / Object.keys(T).length; // tête moyenne : c'est elle qu'on allège
for (let i = 0; i < N; i++) { const j = mir(i); if (j < i) continue; const a = [0, 1, 2].map((c) => (M[i * 3 + c] * (c ? 1 : 1) + M[j * 3 + c] * (c ? 1 : -1)) / 2); for (let c = 0; c < 3; c++) { M[i * 3 + c] = i === j && !c ? 0 : a[c]; M[j * 3 + c] = i === j && !c ? 0 : a[c] * (c ? 1 : -1); } }

// îlots de la base : 0 visage et crâne, 1 cou, 2 dedans de la bouche, 3 fond de l'orbite (jeté)
const par = new Map(), find = (a) => { while (par.get(a) !== a) { par.set(a, par.get(par.get(a))); a = par.get(a); } return a; }, body = F.filter((f) => f.g === 'body');
for (const f of body) for (const t of f.t) if (!par.has(t)) par.set(t, t); for (const f of body) for (const t of f.t) par.set(find(t), find(f.t[0]));
const size = new Map(); for (const f of body) { const r = find(f.t[0]), y = Math.max(...f.v.map((i) => M[i * 3 + 1])); const q = size.get(r) || size.set(r, { n: 0, y: -9, x: 0 }).get(r); q.n++; q.y = Math.max(q.y, y); q.x += f.v.reduce((s, i) => s + M[i * 3], 0); }
const tops = [...size].filter(([, q]) => q.y > -0.09).sort((a, b) => b[1].n - a[1].n), ILE = new Map(); tops.forEach(([r, q]) => ILE.set(r, q.n > 3500 ? 1 : q.n > 1000 ? 0 : Math.abs(q.x / q.n) > 0.05 ? 3 : 2));
const LOW = opt('--low', -0.215), tri = [], ile = [], vt = []; // moitié gauche, jusqu'au bas du cou
for (const f of body) { const L = ILE.get(find(f.t[0])); if (L === undefined || L === 3 || f.v.some((i) => M[i * 3] < -1e-5 || M[i * 3 + 1] < LOW || Math.abs(M[i * 3]) > 0.1)) continue; for (let k = 1; k + 1 < f.v.length; k++) { tri.push(f.v[0], f.v[k], f.v[k + 1]); vt.push(f.t[0], f.t[k], f.t[k + 1]); ile.push(L); } }

// allègement : yeux, lèvres et nez gardés, crâne (sous les cheveux) et cou allégés
const DW = json('rigs/standard/weights.default.json').weights, jw0 = new Map(); for (const b in DW) if (/^(jaw|oris01|oris07)/.test(b)) for (const [i, q] of DW[b]) jw0.set(i, (jw0.get(i) || 0) + q);
const ex = mean(M, LE)[0], my = (() => { let b = [-9, 0]; for (const i of new Set(tri)) if (M[i * 3] < 1e-5 && M[i * 3 + 2] > 0.012 && (jw0.get(i) || 0) > 0.5 && M[i * 3 + 1] > b[0]) b = [M[i * 3 + 1], M[i * 3 + 2]]; return b; })(); // haut de la lèvre du bas, au milieu
const w = (x, y, z) => { const e = Math.hypot(x - ex, y, 0), m = Math.hypot(x * 0.75, y - my[0]), n = Math.hypot(x, y + 0.036, 0); if (z < -0.02 && x < 0.07) return y > -0.06 ? 0.35 : 0.8; if (x > 0.066 && Math.abs(y + 0.012) < 0.045 && z < 0) return 3.2; if (z < my[1] - 0.022 && m < 0.03) return 0.3; return e < 0.024 ? 26 : m < 0.026 ? 26 : n < 0.028 ? 15 : y > 0.045 ? 1.5 : y < -0.12 ? 1.5 : 6; };
const keep = new Map(), pos = [], back = []; for (const i of tri) if (!keep.has(i)) { keep.set(i, back.length); back.push(i); pos.push(M[i * 3], M[i * 3 + 1], M[i * 3 + 2]); }
const low = decimate({ pos, tri: tri.map((i) => keep.get(i)) }, TRIS / 2, { weight: w, rim: 1 }), nl = low.pos.length / 3, mid = []; for (let i = 0; i < nl; i++) { mid[i] = Math.abs(low.pos[i * 3]) < 2e-4; if (mid[i]) low.pos[i * 3] = 0; }

// chaque sommet gardé = mélange de trois sommets de la base ; chaque triangle a son îlot, chaque coin sa place dans la texture de la base
const near = nearestOn(M, tri), by = [0, 1, 2].map((L) => nearestOn(M, tri, (t) => ile[t] === L)), mix = [], out = { src: [], uv: [], tri: [], ile: [], weld: [] }, K = new Map();
for (let i = 0; i < nl; i++) { const h = near(low.pos.subarray(i * 3, i * 3 + 3)); mix.push(h.q.map((q, k) => [tri[h.t * 3 + k], q]).filter((a) => a[1] > 1e-6)); }
const put = (i, L, side, p) => { const k = i + '|' + L + '|' + (side || 1); let v = K.get(k); if (v !== undefined) return v; const h = by[L](p), uv = [0, 0]; h.q.forEach((q, c) => { uv[0] += q * VT[vt[h.t * 3 + c] * 2]; uv[1] += q * VT[vt[h.t * 3 + c] * 2 + 1]; }); v = out.src.length; K.set(k, v); out.src.push(side < 0 && !mid[i] ? mix[i].map(([a, q]) => [mir(a), q]) : mix[i]); out.weld.push(side < 0 && !mid[i] ? i + nl : i); out.uv.push(L ? null : [side * (uv[1] - AX), uv[0]]); return v; };
const AX = (() => { let s = 0, n = 0; for (let t = 0; t < tri.length; t++) if (!ile[(t / 3) | 0] && Math.abs(M[tri[t] * 3]) < 1e-5 && M[tri[t] * 3 + 2] > 0.02) { s += VT[vt[t] * 2 + 1]; n++; } return s / n; })(), sgn = (() => { let s = 0; for (let t = 0; t < tri.length; t++) if (!ile[(t / 3) | 0]) s += VT[vt[t] * 2 + 1] - AX; return Math.sign(s); })();
const seam = (i, p) => mid[i] && p[2] < 0.01; // couture du derrière de la tête : deux places dans la texture
for (let t = 0; t < low.tri.length; t += 3) { const v = [0, 1, 2].map((k) => low.tri[t + k]), P = v.map((i) => Array.from(low.pos.subarray(i * 3, i * 3 + 3))), c = [0, 1, 2].map((k) => (P[0][k] + P[1][k] + P[2][k]) / 3), L = ile[near(c).t]; for (const s of [1, -1]) { const q = v.map((i, k) => put(i, L, s < 0 && !mid[i] ? -1 : s < 0 && seam(i, P[k]) ? -1 : 1, P[k])); out.tri.push(...(s > 0 ? q : [q[0], q[2], q[1]])); out.ile.push(L); } }
const uvAll = out.uv.map((u) => u && [u[0] * sgn, u[1]]);

// poids des os du visage : mâchoire de la base, le reste par distance aux repères (sculpt/tete.mjs)
const J = json('rigs/standard/weights.default.json').weights, share = (re) => { const a = new Float64Array(N); for (const b in J) if (re.test(b)) for (const [i, q] of J[b]) a[i] += q; return a; }, jaw = share(/^(jaw|oris01|oris07|oris02|oris06\.|tongue|special04)/), neck = share(/^(neck|spine|clavicle|shoulder)/), lips = new Float64Array(N);
const at = (A, m) => m.reduce((s, [i, q]) => s + A[i] * q, 0), at3 = (A, m) => [0, 1, 2].map((k) => m.reduce((s, [i, q]) => s + A[i * 3 + k] * q, 0));
const nrm = (P) => { const n = new Float64Array(P.length); for (const f of body) { const [a, b, c, d] = [f.v[0], f.v[1], f.v[2], f.v[3] ?? f.v[2]], u = [0, 1, 2].map((k) => P[c * 3 + k] - P[a * 3 + k]), v = [0, 1, 2].map((k) => P[d * 3 + k] - P[b * 3 + k]), x = f.v.length < 4 ? [0, 1, 2].map((k) => P[b * 3 + k] - P[a * 3 + k]) : u, y = f.v.length < 4 ? u : v, z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; for (const i of new Set(f.v)) for (let k = 0; k < 3; k++) n[i * 3 + k] += z[k]; } for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; for (let k = 0; k < 3; k++) n[i + k] /= l; } return n; };

// la tête entière de la base (îlot du visage), pour peindre la peau : sommets, faces, place dans la texture
const full = { v: [], tri: [], uv: [] }, fk = new Map(); for (const f of body) { if (ILE.get(find(f.t[0])) !== 0) continue; const q = f.v.map((i, c) => { const k = i + '|' + f.t[c]; if (!fk.has(k)) { fk.set(k, full.v.length); full.v.push(i); full.uv.push([(VT[f.t[c] * 2 + 1] - AX) * sgn, VT[f.t[c] * 2]]); } return fk.get(k); }); for (let k = 1; k + 1 < q.length; k++) full.tri.push(q[0], q[k], q[k + 1]); }
// lèvres : masque de la base (textures/mpfb_lips.jpg, lu par Python et PIL), réduit à sa case ; coin de la bouche : le sommet que « coins levés » déplace le plus
const LB = [0.885, 0.49, 0.937, 0.545]; const mask = JSON.parse(execFileSync('python3', ['-I', '-c', `from PIL import Image;import json;i=Image.open(${JSON.stringify(path.join(MH, 'textures/mpfb_lips.jpg'))}).convert('L');w,h=i.size;b=${JSON.stringify(LB)};print(json.dumps(list(i.crop((int(b[0]*w),int(b[1]*h),int(b[2]*w),int(b[3]*h))).resize((104,112)).getdata())))`]).toString());
const corner = target('mouth/mouth-angles-up').filter((a) => M[a[0] * 3] > 0).sort((a, b) => Math.hypot(b[1], b[2], b[3]) - Math.hypot(a[1], a[2], a[3]))[0][0];
const lash = ['l', 'r'].map((s) => [2, 1].map((n) => { const g = F.filter((f) => f.g === `helper-${s}-eyelashes-${n}`).map((f) => f.v), v = [...new Set(g.flat())]; return { v, f: g.map((q) => q.map((i) => v.indexOf(i))) }; })); // [gauche, droite][haut, bas]

const A = {}; A.low = { n: out.src.length, weld: out.weld, uv: uvAll.map((u) => u || [9, 9]).flat(), tri: out.tri, ile: out.ile, jaw: out.src.map((m) => at(jaw, m)), neck: out.src.map((m) => at(neck, m)) };
A.full = { n: full.v.length, tri: full.tri, uv: full.uv.flat(), jaw: full.v.map((i) => jaw[i]) }; A.lash = lash.map((s) => s.map((q) => ({ n: q.v.length, f: q.f.flat() }))); A.lips = { box: [LB[0], 1 - LB[3] - AX, LB[2], 1 - LB[1] - AX].map((v) => v), w: 104, h: 112, m: mask }; A.kind = {};
for (const k in T) {
  const { P, s } = T[k], n = nrm(P), sex = k === 'f' || k === 'cf' ? 'female' : 'male', kid = k[0] === 'c', o = { eye: mean(P, LE)[0], corner: [0, 1, 2].map((c) => P[corner * 3 + c]), r: Math.min(...ids('helper-l-eye').map((i) => Math.hypot(P[i * 3] - mean(P, LE)[0], P[i * 3 + 1], P[i * 3 + 2]))), pos: out.src.flatMap((m) => at3(P, m)), nor: out.src.flatMap((m) => at3(n, m)), full: full.v.flatMap((i) => [0, 1, 2].map((c) => P[i * 3 + c])), fnor: full.v.flatMap((i) => [0, 1, 2].map((c) => n[i * 3 + c])), lash: lash.map((q) => q.map((h) => h.v.flatMap((i) => [0, 1, 2].map((c) => P[i * 3 + c])))) };
  const delta = (list) => { const D = shape(list), e = mean(D, LE); for (let i = 0; i < D.length; i++) D[i] = (D[i] - (i % 3 ? e[i % 3] : 0)) * s; return out.src.flatMap((m) => at3(D, m)); }; // un trait ne déplace pas les yeux : hauteur et profondeur de l'œil retirées
  o.trait = {}; for (const [name, list] of Object.entries(TRAITS(sex, kid))) o.trait[name] = delta(list); o.age = {}; for (const [name, list] of Object.entries(AGES(sex, kid))) o.age[name] = delta(list); A.kind[k] = o;
}
const f = path.join(ROOT, 'scripts/beings/human/sculpt/tetes.json'); fs.writeFileSync(f, packTable(A)); console.log(`${nl} sommets par moitié, ${out.src.length} sommets, ${out.tri.length / 3} triangles (${[0, 1, 2].map((L) => out.ile.filter((i) => i === L).length).join(' / ')}), pleine ${full.tri.length / 3}, bouche y ${my[0].toFixed(4)} z ${my[1].toFixed(4)}, axe ${AX.toFixed(3)} ${sgn}, ${(fs.statSync(f).size / 1024).toFixed(0)} Ko`);
