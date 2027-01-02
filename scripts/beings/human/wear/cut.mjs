// scripts/beings/human/wear/cut.mjs — Tailleur : fait d'une fiche d'habit (volumes posés sur la chair du corps, coupes, garnitures) une
// pièce habillable. Le volume est maillé fermé, allégé, puis COUPÉ aux ouvertures (encolure, manches, ourlet) : une seule paroi, bords
// nets, avec un retour d'ourlet qui donne l'épaisseur. Poids d'os et corpulences sont ceux du corps au même endroit (skin.mjs) : la
// pièce suit le corps qu'elle couvre. Les garnitures (ceinture, boucle, lames, timbre) sont des maillages nets ajoutés (trim.mjs).
import { sample, primDist, smin } from '../../sdf.mjs';
import { surfaceNets, mainPiece } from '../../nets.mjs';
import { decimate } from '../../qem.mjs';
import { splitAt, border, nearest, centre, shade } from '../form.mjs';
import { pack, shareOf } from '../skin.mjs';
import { blend, at4, normalBack, reachesShoulder } from '../apose.mjs';

// Champ d'une fiche : volumes G, relief (piqûres, écailles, plis : + = vers le dehors, m).
export const fieldOf = (G, relief) => (relief ? (x, y, z) => G.dist(x, y, z) - relief(x, y, z) : G.dist);
// Champ du seul tronc (sans les manches) : c'est lui que suivent ceintures et sangles.
export function coreOf(G, relief) { const P = G.P.filter((q) => !q.cut && !/^Arm/.test(q.part)); return (x, y, z) => { let d = 1e3; for (const q of P) d = smin(d, primDist(q, x, y, z), q.k); return relief ? d - relief(x, y, z) : d; }; }
const gradOf = (f, x, y, z, e) => { const g = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)], l = Math.hypot(...g) || 1; return g.map((v) => v / l); };

function keepSide(m, f) { // coupe le long de f = 0 et jette le côté f > 0
  const r = splitAt(m, (x, y, z) => { const v = f(x, y, z); return Math.abs(v) < 1e-9 ? -1e-9 : v; }, 0.16), T = []; for (let t = 0; t < r.tri.length; t += 3) if (f(...centre(r.pos, r.tri, t)) <= 0) T.push(r.tri[t], r.tri[t + 1], r.tri[t + 2]);
  return tidy({ pos: r.pos, tri: Uint32Array.from(T) });
}
function crumbs(m, min) { // jette les miettes laissées par une coupe
  const n = m.pos.length / 3, par = new Int32Array(n).map((_, i) => i), f = (x) => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; }, c = new Map(), T = [];
  for (let t = 0; t < m.tri.length; t += 3) { const a = f(m.tri[t]); par[f(m.tri[t + 1])] = a; par[f(m.tri[t + 2])] = a; } for (let t = 0; t < m.tri.length; t += 3) { const r = f(m.tri[t]); c.set(r, (c.get(r) || 0) + 1); }
  for (let t = 0; t < m.tri.length; t += 3) if (c.get(f(m.tri[t])) >= min) T.push(m.tri[t], m.tri[t + 1], m.tri[t + 2]); return tidy({ pos: m.pos, tri: Uint32Array.from(T) });
}
function tidy({ pos, tri }) { const map = new Map(), P = [], T = []; for (const v of tri) { let i = map.get(v); if (i === undefined) { i = P.length / 3; map.set(v, i); P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); } T.push(i); } return { pos: Float64Array.from(P), tri: Uint32Array.from(T) }; }

// d : { G, h, tris, open: [f > 0 retiré], marks: [[f, région là où f > 0]], line(x,y,z) doublure, relief, rim (m), weight, split: false, all: garde
// les morceaux séparés }
// Une pièce à manches ou à mantelet (volumes du bras ET du buste) se maille bras écartés (pose : apose.mjs), ses fonctions lues bras
// baissés, puis revient au repos. Rend { pos, nor, idx, reg, ao, lists poids si la pose a servi } : la partie souple.
const lower = (d, rest) => { const f = (q) => q && ((x, y, z) => q(...rest(x, y, z))); return { ...d, relief: f(d.relief), line: f(d.line), weight: f(d.weight), open: d.open && d.open.map(f), marks: d.marks && d.marks.map(([q, r]) => [f(q), r]) }; };
// champ libre (chevelure : distance à la vraie tête) : lu en chaque point de la grille, sans passer par les volumes
function dense(G, h) { const bb = G.bounds(h * 3), n = [0, 1, 2].map((i) => Math.ceil((bb.max[i] - bb.min[i]) / h) + 1), D = new Float32Array(n[0] * n[1] * n[2]); let e = 0; for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) D[e++] = G.dist(bb.min[0] + i * h, bb.min[1] + j * h, bb.min[2] + k * h); return { G: D, n, h, o: bb.min }; }
export function soft(d0, pose = null) {
  const up = pose && reachesShoulder(d0.G) ? pose : null, d = up ? { ...lower(d0, up.rest), G: up.flesh(d0.G) } : d0, { G } = d, h = d.h || 0.005, f = fieldOf(G, d.relief), S = G.dense ? dense(G, h) : sample(G, h), open = d.open || [];
  if (d.relief) { const [nx, ny, nz] = S.n; for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const e = i + nx * (j + ny * k); if (Math.abs(S.G[e]) < 0.04) S.G[e] -= d.relief(S.o[0] + i * h, S.o[1] + j * h, S.o[2] + k * h); } }
  let m = surfaceNets(S); if (!d.all) m = mainPiece(m); for (const q of open) m = keepSide(m, q); // coupé d'abord, allégé ensuite : les bords gardent leur tracé
  let r = decimate(crumbs(m, d.crumb ?? 60), d.tris, { weight: d.weight, rim: open.length ? 4 : 0 });
  const tags = [...new Set(G.P.filter((q) => !q.cut).map((q) => q.tag))]; if (d.split !== false && tags.length > 1) for (const t of tags.slice(1)) r = splitAt(r, border(G, 'tag', t));
  for (const [q] of d.marks || []) r = splitAt(r, (x, y, z) => { const v = q(x, y, z); return Math.abs(v) < 1e-9 ? 1e-9 : v; }, 0.04);
  const nt = r.tri.length / 3, O = { pos: [], nor: [], idx: [], reg: [], ao: [] }, map = new Map(), at = (i) => [r.pos[i * 3], r.pos[i * 3 + 1], r.pos[i * 3 + 2]], N = new Map(), nrm = (i) => { let n = N.get(i); if (!n) { n = gradOf(f, ...at(i), d.e || 0.0025); N.set(i, n); } return n; };
  const put = (key, p, n, g, a) => { let i = map.get(key); if (i === undefined) { i = O.reg.length; map.set(key, i); O.pos.push(...p); O.nor.push(...n); O.reg.push(g); O.ao.push(a); } return i; };
  const ao = (i) => 0.5 + 0.34 * shade(f, ...at(i), nrm(i), d.ao || 0.03), edge = new Map(), regs = [];
  for (let t = 0; t < nt; t++) {
    const c = centre(r.pos, r.tri, t * 3), mk = (d.marks || []).find((q) => q[0](...c) > 0), g = mk ? mk[1] : d.split === false ? G.P[0].tag : nearest(G, ...c).tag, v = [0, 1, 2].map((k) => r.tri[t * 3 + k]); regs.push(g);
    for (const i of v) O.idx.push(put(i + '|' + g, at(i), nrm(i), g, ao(i)));
    for (let k = 0; k < 3; k++) { const a = v[k], b = v[(k + 1) % 3]; if (edge.has(b + '_' + a)) edge.delete(b + '_' + a); else edge.set(a + '_' + b, [a, b, g]); }
  }
  const th = d.rim ?? 0.005; if (d.line) for (let t = 0; t < nt; t++) if (d.line(...centre(r.pos, r.tri, t * 3))) { // doublure : l'envers, là où on le voit (pans ouverts, capuche)
    const v = [0, 1, 2].map((k) => r.tri[t * 3 + k]), g = regs[t], L = v.map((i) => { const n = nrm(i); return put('l' + i + '|' + g, at(i).map((q, k) => q - n[k] * th), n.map((q) => -q), g, 0.46); }); O.idx.push(L[0], L[2], L[1]);
  }
  if (th > 0) for (const [a, b, g] of edge.values()) { // retour d'ourlet : le bord replié vers le corps
    const q = (i) => { const p = at(i), n = nrm(i); return p.map((v, k) => v - n[k] * th); }, na = nrm(a), nb = nrm(b), pa = at(a), pb = at(b), e = pb.map((v, k) => v - pa[k]);
    const w = [e[1] * na[2] - e[2] * na[1], e[2] * na[0] - e[0] * na[2], e[0] * na[1] - e[1] * na[0]], l = Math.hypot(...w) || 1, wn = (n) => { const s = n.map((v, k) => v * 0.35 + w[k] / l), m2 = Math.hypot(...s); return s.map((v) => v / m2); };
    const A = put('r' + a + '|' + g, pa, wn(na), g, ao(a) * 0.9), B = put('r' + b + '|' + g, pb, wn(nb), g, ao(b) * 0.9), C = put('i' + a + '|' + g, q(a), wn(na), g, 0.42), D = put('i' + b + '|' + g, q(b), wn(nb), g, 0.42); O.idx.push(B, A, D, D, A, C);
  }
  if (d.uvOf) O.uv = O.reg.flatMap((_, i) => d.uvOf(...O.pos.slice(i * 3, i * 3 + 3))); // calotte de cheveux : distance au bord
  // sous la taille, ce qui n'est pas une manche ne suit jamais le bras (la main pend contre la jupe)
  O.hung = O.reg.map((_, i) => { const p = O.pos.slice(i * 3, i * 3 + 3); return p[1] < 1.04 && !/^Arm/.test(nearest(G, ...p).part); });
  if (up) { O.lists = O.reg.map((_, i) => up.list(O.pos.slice(i * 3, i * 3 + 3), O.hung[i])); O.lists.forEach((l, i) => { const [A, I] = blend(up.R, l); [at4(I, O.pos.slice(i * 3, i * 3 + 3)), normalBack(A, O.nor.slice(i * 3, i * 3 + 3))].forEach((v, k) => v.forEach((q, c) => { (k ? O.nor : O.pos)[i * 3 + c] = q; })); }); }
  return O;
}

// Réunit la partie souple et les garnitures en une géométrie de nœud .glb. K : { names os de la peau, W poids (makeWeights), Mo corpulences,
// headY, arms, legs, rigid os unique, carry(p) -> { list, morph } facultatif (cape : poids et corpulences repris ailleurs) }
export function dressed(parts, K) {
  const O = { pos: [], nor: [], uv: [], col: [], jnt: [], wgt: [], reg: [], idx: [], morph: Array.from({ length: 8 }, () => []) }, memo = new Map();
  for (const m of parts) {
    if (!m || !m.reg.length) continue; const b0 = O.reg.length;
    for (let i = 0; i < m.reg.length; i++) {
      const p = [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]], q = m.at ? m.at[i] : p, free = m.hung ? m.hung[i] : p[1] < 1.04 && !K.hands, key = q.map((v) => v.toFixed(5)).join() + (m.bone || '') + (m.lists ? m.lists[i].join() : free ? '-' : '');
      let s = memo.get(key); if (!s) { const list = m.bone ? [[m.bone, 1]] : K.rigid ? [[K.rigid, 1]] : K.carry ? K.carry(...p).list : m.lists ? m.lists[i] : K.W(...q, { arms: K.arms && !free, legs: K.legs }), j = [], w = []; pack(list, K.names, j, w); s = { j, w, d: K.carry ? K.carry(...p).morph : K.Mo(...(K.anchor || q), shareOf(list, q[1], K.headY)) }; memo.set(key, s); }
      O.pos.push(...p); O.nor.push(m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]); if (m.uv) O.uv.push(m.uv[i * 2], m.uv[i * 2 + 1]); else if (K.hair) O.uv.push(0, 0); else O.uv.push(0.5 + Math.atan2(p[0], p[2]) / (2 * Math.PI), Math.max(0, Math.min(1, p[1] / 1.8))); const a = m.ao ? m.ao[i] : 0.8; O.col.push(...(m.rgb ? m.rgb.map((v) => Math.min(1, v * a / 0.8)) : [a, a, a])); O.reg.push(m.reg[i]); O.jnt.push(...s.j); O.wgt.push(...s.w); s.d.forEach((v, k) => O.morph[k].push(...v));
    }
    for (const i of m.idx) O.idx.push(b0 + i);
  }
  return O;
}
