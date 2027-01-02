// scripts/beings/human/body.mjs — Assemble un corps humain : chair maillée, coupée aux limites de matière et de membre, membres fermés
// (un bras tranché se retire sans trou), moignons et prothèses au même diamètre, poids, corpulences, puis greffe sur le squelette servi.
import { skinOf, border, nearest, centre, shade } from './form.mjs';
import { makeMorphs, pack, shareOf, LIMBS } from './skin.mjs';
import { graft, readGlb, accessor } from './hglb.mjs';
import { worlds } from '../../../tools/lib/glb.mjs';
import { aPose, blend, at4, mul4, normalBack } from './apose.mjs';
import { sculpted } from './sculpt/mesh.mjs';

const PARTS = [...LIMBS, 'Torso', 'Head'];

// o : { src, out, B, J, h, tris, m échelle des jointures, unit (17/18 pour la femme), bind (enfant : pose de repos -> repère de liaison), weight,
//       sculpt : .glb d'un corps sculpté à la main (sculpt/), dont la peau remplace celle des volumes ; src porte alors les os ajoutés }
export function buildBody(o) {
  const m = o.m || 1, pose = aPose(o.B, o.J, m), { B, J, W } = pose, J0 = o.J, unit = o.unit || 1, g = readGlb(o.src), names = g.json.skins[0].joints.map((j) => g.json.nodes[j].name);
  const headY = m < 1 ? 0.855 : 1.54, lod0 = o.tris > 2000;
  const h = lod0 ? Math.min(o.h, m < 1 ? 0.0025 : 0.0033) : o.h;
  const weight = (x, y, z) => {
    if (y > headY) {
      if (!lod0) return z > 0.01 * m ? 5 : 3;
      const face = z > 0.015 * m ? (m < 1 ? 26 : 16) : (Math.abs(x) > 0.062 * m && Math.abs(z) < 0.03 * m ? (m < 1 ? 13 : 9) : (m < 1 ? 6 : 4));
      return face;
    }
    return o.weight ? o.weight(...pose.rest(x, y, z)) : 1;
  };
  const levels = [...[0, 2, 3].map((t) => border(B, 'tag', t)), ...LIMBS.map((L) => border(B, 'part', L)), border(B, 'part', 'Head')], Z = o.sculpt ? sculpted(o.sculpt, o.skeleton, pose, J0, LIMBS, unit) : null, S = Z || skinOf(B, { h, tris: lod0 ? o.tris : Math.round(o.tris * (/human_base_m_lod1\.glb$/.test(String(o.src)) ? 0.90 : 0.96)), weight, levels });
  const Mo = makeMorphs(o.morphSrc ? readGlb(o.morphSrc) : g, o.bind ? 1 : unit), nt = S.tri.length / 3, part = [], reg = [];
  for (let t = 0; t < nt; t++) { const c = centre(S.pos, S.tri, t * 3), q = nearest(B, ...c); part.push(Z && Z.head ? (Z.head[t] ? 'Head' : q.part === 'Head' ? 'Torso' : q.part) : q.part); reg.push(Z ? Z.reg[t] : q.tag); }
  const P = { ...pose.R }, P0 = {}; let unHead = (x, y) => [x / unit, y / unit]; if (o.bind) { // enfant : pose de repos -> repère de liaison -> bras écartés
    const Wd = worlds(g), sk = g.json.skins[0], ib = accessor(g, sk.inverseBindMatrices), H = []; sk.joints.forEach((j, k) => { const b = mul4(Wd[j], Array.from(ib.subarray(k * 16, k * 16 + 16))); if (names[k] === 'Head') H.push(...b); P0[names[k]] = b; P[names[k]] = pose.R[names[k]] ? mul4(pose.R[names[k]], b) : b; });
    unHead = (x, y) => [H[0] * x + H[4] * y + H[12], H[1] * x + H[5] * y + H[13]]; }
  const apart = (x, y, z) => { const d = B.dist(x, y, z); return (a, b, c) => B.dist(a, b, c) - d; }, skin = (i) => (Z ? [i, ...at(i), [Z.nor[i * 3], Z.nor[i * 3 + 1], Z.nor[i * 3 + 2]], Z.list[i], Z.full[i]] : [i, ...at(i)]), sv = (i) => { const [k, ...a] = skin(i); return vert('s' + k, ...a); };
  const cache = new Map(), vert = (key, x, y, z, n0, list0, full) => { // un sommet complet : place, normale, ombre, os, corpulences
    let v = cache.get(key); if (v) return v; const gs = (y > headY ? 0.0024 : 0.0015) * (m < 1 ? 0.7 : 1), n = n0 || B.grad(x, y, z, gs, [0, 0, 0]), list = list0 || W(x, y, z), jw = [[], []]; pack(full ? Object.entries(full) : list, names, jw[0], jw[1]);
    const [A, I] = blend(P, list), p = at4(I, [x, y, z]), nb = normalBack(A, n), q0 = o.bind ? at4(blend(P0, list)[0], p) : p; // retour à la pose de repos
    const h = key[0] === 's' && Z && Z.org && Z.org[+key.slice(1)] ? +key.slice(1) : -1;
    v = { q: p, p: p.map((q) => q * unit), n: nb, c: 0.5 + 0.34 * shade(Z ? apart(x, y, z) : B.dist, x, y, z, n, 0.045 * m), j: jw[0], w: jw[1], d: Mo(...p, shareOf(list, y, J.Head[1])), uv: Z && Z.org ? [0, 0] : [0.5 + Math.atan2(q0[0], q0[2]) / (2 * Math.PI), Math.max(0, Math.min(1, q0[1] / 1.8))] }; if (h >= 0) { headVert(v, Z, h, I, unit); v.c += (0.84 - v.c) * Math.min(1, Z.lid(h) * 1.4); } cache.set(key, v); return v;
  };
  const rows = [], rowOf = new Map(), row = (v) => { if (v.h === undefined) return 0; let r = rowOf.get(v.h); if (!r) { rows.push(v); rowOf.set(v.h, r = rows.length); } return r; }; // rang d'un sommet de tête dans la table des traits (sculpt/identite.mjs)
  const out = {}, make = () => ({ row: [], pos: [], nor: [], uv: [], col: [], jnt: [], wgt: [], reg: [], morph: Array.from({ length: 8 }, () => []), idx: [], n: 0, map: new Map() });
  const push = (G, key, v, r) => { let i = G.map.get(key); if (i !== undefined) return i; i = G.n++; G.map.set(key, i); G.pos.push(...v.p); G.nor.push(...v.n); G.uv.push(...v.uv); G.col.push(v.c); G.jnt.push(...v.j); G.wgt.push(...v.w); G.reg.push(r); G.row.push(row(v)); v.d.forEach((d, k) => G.morph[k].push(...d)); return i; };
  const at = (i) => [S.pos[i * 3], S.pos[i * 3 + 1], S.pos[i * 3 + 2]], rings = {};
  for (const L of PARTS) {
    const G = (out[L] = make()), edge = new Map();
    for (let t = 0; t < nt; t++) { if (part[t] !== L) continue; const T = [S.tri[t * 3], S.tri[t * 3 + 1], S.tri[t * 3 + 2]]; const cut = Z && Z.org && T.some((i) => !sv(i).uv[1]) && T.some((i) => sv(i).uv[1]) && (T.some((i) => Z.dark[i]) ? 'd' : 'n'); // à cheval sur deux pavés : dedans de la bouche, ou cou nu
      for (const i of T) G.idx.push(push(G, i + '|' + reg[t] + (cut || ''), cut ? { ...sv(i), uv: cut === 'd' ? [0.25, 0] : [0, 0] } : sv(i), reg[t])); for (let k = 0; k < 3; k++) { const a = T[k], b = T[(k + 1) % 3]; if (edge.has(b + '_' + a)) edge.delete(b + '_' + a); else edge.set(a + '_' + b, [a, b, reg[t]]); } }
    const next = new Map([...edge.values()].map((e) => [e[0], e])), loops = []; while (next.size) { const s = next.keys().next().value, lp = []; let v = s; while (next.has(v)) { const e = next.get(v); next.delete(v); lp.push(e); v = e[1]; } loops.push(lp); }
    rings[L] = loops;
    for (const lp of loops) { // ferme la coupe par un éventail un peu en retrait
      if (Z && Z.org && lp.some((e) => Z.org[e[0]])) continue; // le fond de la bouche reste ouvert
      const c = [0, 0, 0]; for (const e of lp) at(e[0]).forEach((q, k) => { c[k] += q / lp.length; }); const list = W(...c), v = vert('f' + L + lp[0][0], ...c, [0, 1, 0], list);
      for (const [a, b, r] of lp) G.idx.push(push(G, 'c' + lp[0][0], v, r), push(G, b + '|' + r, sv(b), r), push(G, a + '|' + r, sv(a), r));
    }
  }
  if (!Z) smoothNormals(out.Head, 0.5);
  else for (const F of Z.face) for (let t = 0; t < F.tri.length; t++) { const i = F.tri[t], r = F.reg[(t / 3) | 0], host = F.host ? { h: sv(F.host[i]).h, turn: sv(F.host[i]).turn } : {}, a = [0, 1, 2].map((k) => F.pos[i * 3 + k]), v = vert(F.nom + i, ...a, [0, 1, 2].map((k) => F.nor[i * 3 + k]), F.list[i], F.full[i]); out.Head.idx.push(push(out.Head, F.nom + i, r === 10 ? { ...v, c: 1, uv: [0.5, 0] } : { ...v, ...host, uv: [0.5, 0] }, r)); }
  const meshes = {}; for (const L of PARTS) meshes['Mesh_' + L] = out[L];
  if (!o.bind) for (const L of LIMBS) { // moignon : la boucle du tronc prolongée de 5 cm le long du membre, arrondie ; prothèse : pilon ou crochet
    const arm = L[0] === 'A', back = (i) => sv(i).q, A = J0[(arm ? 'UpperArm_' : 'UpperLeg_') + L[3]], E = J0[(arm ? 'LowerArm_' : 'LowerLeg_') + L[3]], F = J0[(arm ? 'Hand_' : 'Foot_') + L[3]], ax = [0, 1, 2].map((k) => E[k] - A[k]), al = Math.hypot(...ax), bone = [[arm ? 'Chest' : 'Hips', 1]], lp = rings[L].slice().sort((a, b) => b.length - a.length)[0], G = make();
    const c = [0, 0, 0]; for (const e of lp) back(e[0]).forEach((q, k) => { c[k] += q / lp.length; }); // moignon et prothèse : bras baissés
    const ring = lp.map((e) => e[0]), lay = [[0, 1], [0.03, 0.9], [0.052, 0.6]], V = lay.map(([d, k], j) => ring.map((i) => { const p = back(i).map((q, a) => c[a] + (q - c[a]) * k + ax[a] / al * d), n = p.map((q, a) => q - c[a] + ax[a] * 0.02 * j), l = Math.hypot(...n); return push(G, j + '_' + i, vert('m' + L + j + '_' + i, ...p, n.map((q) => q / l), bone), j ? 0 : arm ? 1 : 2); }));
    const tip = push(G, 'tip', vert('m' + L + 'tip', ...c.map((q, a) => q + ax[a] / al * 0.062), ax.map((q) => q / al), bone), 0), nr = ring.length;
    for (let j = 0; j < 2; j++) for (let i = 0; i < nr; i++) { const b = (i + 1) % nr; G.idx.push(V[j][i], V[j][b], V[j + 1][i], V[j + 1][i], V[j][b], V[j + 1][b]); } for (let i = 0; i < nr; i++) G.idx.push(V[2][i], V[2][(i + 1) % nr], tip);
    meshes['Mesh_Stump_' + L] = G;
    const Q = make(), s0 = c.map((q, a) => q + ax[a] / al * 0.02), end = arm ? F : [F[0], 0.0, F[2]], dir = end.map((q, a) => q - s0[a]), dl = Math.hypot(...dir), u = [dir[2], 0, -dir[0]], ul = Math.hypot(...u) || 1, U = ul > 0.02 ? u.map((q) => q / ul) : [1, 0, 0], X = [dir[1] * U[2] - dir[2] * U[1], dir[2] * U[0] - dir[0] * U[2], dir[0] * U[1] - dir[1] * U[0]].map((q) => q / dl);
    const pr = arm ? [[0, 0.05, 3], [0.3, 0.043, 3], [0.62, 0.032, 3], [0.64, 0.02, 9], [0.8, 0.014, 9], [1, 0.012, 9]] : [[0, 0.075, 3], [0.22, 0.07, 3], [0.24, 0.046, 10], [0.7, 0.03, 10], [0.97, 0.026, 10], [1, 0.034, 9]], N = 8;
    const R = pr.map(([k, r, rg], j) => Array.from({ length: N }, (_, i) => { const a = i / N * Math.PI * 2, n = U.map((q, d) => q * Math.cos(a) + X[d] * Math.sin(a)), p = s0.map((q, d) => q + dir[d] * k + n[d] * r); return push(Q, j + '_' + i, vert('p' + L + j + '_' + i, ...p, n, bone), rg); }));
    for (let j = 0; j + 1 < R.length; j++) for (let i = 0; i < N; i++) { const b = (i + 1) % N; Q.idx.push(R[j][i], R[j][b], R[j + 1][i], R[j + 1][i], R[j][b], R[j + 1][b]); }
    const e0 = push(Q, 'e', vert('p' + L + 'e', ...end, dir.map((q) => q / dl), bone), 9); for (let i = 0; i < N; i++) Q.idx.push(R[R.length - 1][i], R[R.length - 1][(i + 1) % N], e0); meshes['Mesh_Prosthetic_' + L] = Q;
  }
  for (const k in meshes) orient(meshes[k], k);
  const bytes = graft(o.src, o.out, meshes); let tris = 0; for (const L of PARTS) tris += out[L].idx.length / 3;
  return { Z, rows, bytes, tris, verts: PARTS.reduce((n, L) => n + out[L].n, 0), out, unHead };
}
// sommet de la tête greffée : sa place dans la texture du visage, l'âge et la corpulence lus sur la base, l'ombre (peinte) hors du cou
function headVert(v, Z, h, I, unit) {
  const r = Z.ring[h], turn = (d) => [0, 1, 2].map((k) => (I[k] * d[0] + I[4 + k] * d[1] + I[8 + k] * d[2]) * unit); v.h = h; v.turn = turn; v.uv = Z.uv[h] || (Z.dark[h] ? [0.25, 0] : [0, 0]); v.c = Z.dark[h] ? 0.3 : 0.84 + (v.c - 0.84) * r;
  for (const [k, n] of [[0, 'Thin'], [3, 'Fat'], [7, 'Old']]) { const d = Z.age(h, n); if (d) { const q = turn(d); v.d[k] = v.d[k].map((x, c) => x + q[c] * (1 - r)); } } // la tête suit le corps (un vieux se tasse de 4 cm) ET prend sa corpulence
}
function smoothNormals(G, mix) { // lissage léger des normales de la tête par les normales de faces pondérées par l'aire
  const { pos: P, nor: N, idx: I, n } = G, A = new Float64Array(n * 3);
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const i of [a, b, c]) { A[i] += nx; A[i + 1] += ny; A[i + 2] += nz; }
  }
  for (let i = 0; i < n; i++) {
    const o = i * 3, al = Math.hypot(A[o], A[o + 1], A[o + 2]); if (al < 1e-12) continue;
    const x = N[o] * (1 - mix) + (A[o] / al) * mix, y = N[o + 1] * (1 - mix) + (A[o + 1] / al) * mix, z = N[o + 2] * (1 - mix) + (A[o + 2] / al) * mix, l = Math.hypot(x, y, z) || 1;
    N[o] = x / l; N[o + 1] = y / l; N[o + 2] = z / l;
  }
}
function orient(G, k) { // moignons et prothèses : faces tournées vers leurs normales
  if (!/Stump|Prosthetic/.test(k)) return; const { pos: P, nor: N, idx: I } = G;
  for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], u = [0, 1, 2].map((q) => P[b + q] - P[a + q]), v = [0, 1, 2].map((q) => P[c + q] - P[a + q]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (n[0] * (N[a] + N[b] + N[c]) + n[1] * (N[a + 1] + N[b + 1] + N[c + 1]) + n[2] * (N[a + 2] + N[b + 2] + N[c + 2]) < 0) { const s = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = s; } }
}
