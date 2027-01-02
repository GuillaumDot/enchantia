// scripts/beings/human/sculpt/tete.mjs — Greffe une tête anatomique (tetes.json) sur un corps sculpté : le corps est coupé au cou, la tête prend sa
// place, œil sur œil. Le crâne rejoint l'ancien (cheveux, casques et capuches sont taillés sur lui), le bas du cou rejoint celui du corps, et une
// bande de triangles ferme la couture. Poids des os du visage, cils, repères pour la peinture (peau.mjs) et le shader (gfx_face.js).
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { nearestOn } from './near.mjs';
import { readTable } from './pack.mjs';
import { top4 } from './cloud.mjs';
import { snugLids, openLids } from './lids.mjs';
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, g = (x, s) => Math.exp(-(x * x) / (s * s));
let T = null; export const heads = () => (T ||= readTable(fs.readFileSync(fileURLToPath(new URL('./tetes.json', import.meta.url)), 'utf8')));

// place dans la texture du visage (0..1) d'un point de la base : le milieu du visage y prend plus de place que les oreilles et le crâne
const A = 0.12, AK = (0.3345 + A) / 0.3345, B = 0.15, V0 = 0.86, lo = -0.2192 / (0.2192 + B), hi = 0.1336 / (0.1336 + B);
export const uvOf = (u, v) => { const d = Math.abs(u), e = v - V0; return [0.5 + 0.5 * Math.sign(u) * AK * d / (d + A), (e / (Math.abs(e) + B) - lo) / (hi - lo)]; };
export const uvBack = (a, b) => { const s = (a - 0.5) * 2, q = Math.abs(s) / AK, e = b * (hi - lo) + lo; return [Math.sign(s) * q * A / (1 - q), V0 + e * B / (1 - Math.abs(e))]; };

// repères d'une tête (mètres de la fiche, œil gauche en [ex, 0, 0]) : ligne et coin de la bouche, lèvre, nez, menton
export function marks(kind) {
  const H = heads().kind[kind], F = heads().full, P = H.full, mid = []; for (let i = 0; i < F.n; i++) if (Math.abs(P[i * 3]) < 4e-4 && P[i * 3 + 2] > 0) mid.push([P[i * 3 + 1], P[i * 3 + 2], F.jaw[i]]); mid.sort((a, b) => b[0] - a[0]);
  const top = mid.filter((p) => p[2] < 0.5 && p[0] < 0), low = mid.filter((p) => p[2] >= 0.5), far = (L) => L.reduce((a, b) => (b[1] > a[1] ? b : a)), y = (top[top.length - 1][0] + low[0][0]) / 2, nose = far(top);
  const up = far(top.filter((p) => p[0] < y + 0.014)), dn = far(low.filter((p) => p[0] > y - 0.014)), chin = far(low.filter((p) => p[0] < y - 0.022)); return { ex: H.eye, r: H.r, my: y, mx: H.corner[0], mz: H.corner[2], up, dn, lipZ: Math.max(up[1], dn[1]), ny: nose[0], nz: nose[1], cy: chin[0], by: 0.0215 };
}
// les os du visage suivent la nouvelle tête : paupières et yeux à l'œil, lèvres et coins à la bouche, sourcils sur l'arcade
export function moveBones(F, kind) {
  const m = marks(kind), c = F.eye.c, k = m.ex / 0.0324, at = { Eye: [m.ex, 0, 0], EyelidUp: [m.ex, 0, 0], EyelidLow: [m.ex, 0, 0], BrowIn: [0.0125 * k, m.by, 0.012], BrowOut: [0.031 * k, m.by + 0.002, 0.012], Cheek: [0.041 * k, m.ny * 0.64, -0.022], LipUp: [0, m.up[0], m.up[1] - 0.012], LipLow: [0, m.dn[0], m.dn[1] - 0.012], LipCorner: [m.mx, m.my, m.mz - 0.008] };
  for (const b of F.bones) { const n = b.n.replace(/_[LR]$/, ''), q = at[n]; if (!q) continue; const s = /_R$/.test(b.n) ? -1 : 1; b.w[12] = q[0] * s; b.w[13] = c[1] + q[1]; b.w[14] = c[2] + q[2]; }
  F.eyeOld = { c: c.slice(), r: F.eye.r }; F.eye = { c: [m.ex, c[1], c[2]], r: m.r }; F.mouth = { x: m.mx * 0.9, y: c[1] + m.my, z: c[2] + m.lipZ - 0.0105 }; F.kind = kind;
  F.face = { eye: [...F.eye.c, m.r], ex: m.ex, ey: c[1], my: c[1] + m.my, mw: m.mx, lipZ: c[2] + m.lipZ, ny: c[1] + m.ny, by: c[1] + m.by, fade: 0.03 * (kind[0] === 'c' ? 0.58 : 1), iris: { m: 0.38, f: 0.4 }[kind] || 0.44 }; return F;
}

// ce qui reste d'un maillage du côté f >= 0, coupé net ; sommets nés de la coupe = mélange de deux anciens
function cutAt(P, tri, f) {
  const n = P.length / 3, v = Array.from({ length: n }, (_, i) => f(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])), mix = Array.from({ length: n }, (_, i) => [[i, 1]]), new_ = new Map(), T_ = [], src = [];
  const mid = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; if (!new_.has(k)) { const t = v[a] / (v[a] - v[b]); new_.set(k, mix.length); mix.push([[a, 1 - t], [b, t]]); } return new_.get(k); };
  for (let t = 0; t < tri.length; t += 3) { const q = [tri[t], tri[t + 1], tri[t + 2]], o = []; for (let k = 0; k < 3; k++) { const a = q[k], b = q[(k + 1) % 3]; if (v[a] >= 0) o.push(a); if ((v[a] >= 0) !== (v[b] >= 0)) o.push(mid(a, b)); } for (let k = 1; k + 1 < o.length; k++) { T_.push(o[0], o[k], o[k + 1]); src.push(t / 3); } }
  return { mix, tri: T_, src };
}
const loopOf = (tri, on) => { const E = new Map(); for (let t = 0; t < tri.length; t += 3) for (let k = 0; k < 3; k++) { const a = tri[t + k], b = tri[t + (k + 1) % 3]; if (!on(a) || !on(b)) continue; if (E.has(b + '_' + a)) E.delete(b + '_' + a); else E.set(a + '_' + b, [a, b]); } return [...new Set([...E.values()].flat())]; };
const mixAt = (A3, m, d) => Array.from({ length: d }, (_, k) => m.reduce((s, [i, q]) => s + A3[i * d + k] * q, 0));

// Le crâne rejoint l'ancien, sculpté à gros traits : ses creux tachaient le front. Lissage sans retrait (Taubin), au-dessus des sourcils et derrière.
function evenSkull(P, tri, n, c) {
  const id = new Map(), rep = Array.from({ length: n }, (_, i) => { const k = [0, 1, 2].map((d) => Math.round(P[i * 3 + d] * 2e5)).join(); if (!id.has(k)) id.set(k, i); return id.get(k); }), nb = Array.from({ length: n }, () => new Set());
  for (let t = 0; t < tri.length; t += 3) for (let k = 0; k < 3; k++) { const a = rep[tri[t + k]], b = rep[tri[t + (k + 1) % 3]]; if (a !== b) { nb[a].add(b); nb[b].add(a); } }
  const w = Array.from({ length: n }, (_, i) => { const x = P[i * 3], y = P[i * 3 + 1] - c[1], z = P[i * 3 + 2]; return Math.max(ss(0.03, 0.05, y), ss(0.0, -0.04, z) * ss(-0.07, -0.04, y)) * (1 - ss(0.064, 0.072, Math.abs(x)) * ss(0.045, 0.03, Math.abs(y + 0.02))); });
  for (let e = 0; e < 60; e++) { const k = e & 1 ? -0.52 : 0.5, Q = P.slice(); for (let i = 0; i < n; i++) if (rep[i] === i && w[i] > 0.01 && nb[i].size > 2) for (let d = 0; d < 3; d++) { let s = 0; for (const j of nb[i]) s += Q[j * 3 + d]; P[i * 3 + d] += k * w[i] * (s / nb[i].size - Q[i * 3 + d]); } }
  for (let i = 0; i < n; i++) if (rep[i] !== i) for (let d = 0; d < 3; d++) P[i * 3 + d] = P[rep[i] * 3 + d];
}
// B : { pos, tri, full (poids), reg } corps entier, ramené à la pose de maillage ; F : bones.restBones passé par moveBones ; o : { m échelle (0,58 enfant), cut hauteur du cou }
export function graftHead(B, F, o) {
  const A_ = heads(), L = A_.low, H = A_.kind[F.kind], c = [0, F.eye.c[1], F.eye.c[2]], m = o.m, mk = marks(F.kind), plane = (x, y, z) => y - o.cut + 0.3 * z, n = L.n;
  // 1. le corps sous la coupe ; 2. sa vieille tête, pour le crâne et le cou
  const C = cutAt(B.pos, B.tri, (x, y, z) => -plane(x, y, z)), bp = C.mix.map((q) => mixAt(B.pos, q, 3)), bw = C.mix.map((q) => { const l = {}; for (const [i, k] of q) for (const b in B.full[i]) l[b] = (l[b] || 0) + B.full[i][b] * k; return top4(l); });
  const upTo = (t, y0, y1) => [0, 1, 2].every((k) => { const y = B.pos[B.tri[t * 3 + k] * 3 + 1]; return y > y0 && y < y1; }), P = Array.from(H.pos, (v, i) => v + c[i % 3]);
  const skull = nearestOn(B.pos, B.tri, (t) => upTo(t, c[1] - 0.05, 9)), neck = nearestOn(B.pos, B.tri, (t) => upTo(t, o.cut - 0.05 * m, o.cut + 0.035 * m) && B.reg[t] === 0), on = (h) => [0, 1, 2].map((k) => h.q.reduce((s, q, j) => s + q * B.pos[B.tri[h.t * 3 + j] * 3 + k], 0));
  const pull = []; for (let i = 0; i < n; i++) {
    const p = P.slice(i * 3, i * 3 + 3), y = p[1] - c[1], z = p[2], f = plane(...p), ear = ss(0.066, 0.074, Math.abs(p[0])) * ss(0.045, 0.03, Math.abs(y + 0.02)); let w = Math.max(ss(0.045, 0.085, y), ss(0.0, -0.05, z) * ss(-0.075, -0.03, y)) * (1 - ear); if (L.ile[0] === undefined) w = 0;
    const nk = ss(0.05 * m, 0.006 * m, f) * ss(0.055, 0.02, z - 0.02 * m) * (1 - ss(0.25, 0.6, L.jaw[i])); pull[i] = nk; const q = nk > 0.01 ? on(neck(p)) : w > 0.01 ? on(skull(p)) : null; if (q) for (let k = 0; k < 3; k++) P[i * 3 + k] += (q[k] - (nk > 0.01 ? 0 : (q[k] - [0, c[1] + 0.02, -0.01][k]) * 0.012) - p[k]) * Math.max(nk, w);
  }
  evenSkull(P, L.tri, n, c);
  // 3. la tête au-dessus de la coupe (un doigt plus haut), cousue au corps
  const gap = 0.006 * m, D = cutAt(P, L.tri, (x, y, z) => plane(x, y, z) - gap), pos = [...bp.flat()], nb = bp.length, hp = D.mix.map((q) => mixAt(P, q, 3)); pos.push(...hp.flat());
  const tri = [...C.tri], reg = C.src.map((t) => B.reg[t]), head = reg.map(() => 0), dark = []; for (let t = 0; t < D.tri.length; t += 3) { tri.push(D.tri[t] + nb, D.tri[t + 1] + nb, D.tri[t + 2] + nb); reg.push(0); head.push(1); if (L.ile[D.src[t / 3]] === 2) for (let k = 0; k < 3; k++) dark[D.tri[t + k] + nb] = 1; }
  const ang = (i) => Math.atan2(pos[i * 3], pos[i * 3 + 2] + 0.008 * m), ringA = loopOf(C.tri, (i) => i < nb && Math.abs(plane(...bp[i])) < 1e-6 && Math.abs(bp[i][0]) < 0.12).sort((a, b) => ang(a) - ang(b)), ringB = loopOf(D.tri, (i) => Math.abs(plane(...hp[i]) - gap) < 1e-6).map((i) => i + nb).sort((a, b) => ang(a) - ang(b)), one = (R) => R.filter((i, k) => !k || ang(i) - ang(R[k - 1]) > 1e-5), a = one(ringA), b = one(ringB), zip = (q) => { tri.push(...q); reg.push(0); head.push(1); };
  let i = 0, j = 0; const an = (R, k) => ang(R[k % R.length]) + (k >= R.length ? 2 * Math.PI : 0); while (i < a.length || j < b.length) { const u = a[i % a.length], v = b[j % b.length]; if (j >= b.length || (i < a.length && an(a, i + 1) <= an(b, j + 1))) { zip([u, a[(i + 1) % a.length], v]); i++; } else { zip([u, b[(j + 1) % b.length], v]); j++; } }
  // 4. poids des os du visage
  const full = [...bw], R = mk.ex / 0.0324, org = [...bp.map(() => null), ...D.mix], low = (k, d) => org[k].reduce((s, [x, q]) => s + L[d][x] * q, 0);
  for (let k = nb; k < pos.length / 3; k++) {
    const x = pos[k * 3], y = pos[k * 3 + 1] - c[1], z = pos[k * 3 + 2] - c[2], ax = Math.abs(x), S = x >= 0 ? '_L' : '_R', jw = Math.min(1, low(k, 'jaw') * 1.12), nk = Math.max(Math.min(1, low(k, 'neck')), ss(0.045 * m, 0.01 * m, plane(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]))), l = {}, inn = dark[k] ? 1 : 0;
    const front = ss(-0.03, -0.005, z), my = y - mk.my, take = (b, q) => { if (q > 0.004) l[b] = (l[b] || 0) + q; };
    const co = 0.95 * g(ax - mk.mx, 0.0125 * R) * g(my - 0.002, 0.014 * R) * front, mi = ss(mk.mx * 1.05, mk.mx * 0.55, ax) * front, lu = (1 - jw) * mi * g(my - 0.007, 0.0105 * R) * 0.9, ll = jw * mi * g(my + 0.008, 0.011 * R) * 0.85;
    const ck = 0.75 * g(ax - 0.04 * R, 0.02 * R) * g(y - mk.ny * 0.7, 0.019 * R) * ss(-0.05, -0.02, z) * (1 - jw), br = ss(0.009, 0.019, y) * ss(0.055, 0.03, y) * ss(-0.055, -0.02, z), bi = br * ss(0.028 * R, 0.014 * R, ax) * ss(0.0, 0.007, ax) + br * 0.5 * ss(0.007, 0.0, ax), bo = br * ss(0.014 * R, 0.028 * R, ax) * ss(0.06 * R, 0.045 * R, ax);
    take('LipCorner' + S, co); take('LipUp', lu); take('LipLow', ll); take('Cheek' + S, ck * (1 - co)); take('BrowIn' + S, bi * 0.9); take('BrowOut' + S, bo * 0.9); let s = 0; for (const b in l) s += l[b]; if (s > 0.96) { for (const b in l) l[b] *= 0.96 / s; s = 0.96; }
    const rest = 1 - s; take('Neck', rest * nk); take('Jaw', rest * (1 - nk) * jw); take('Head', rest * (1 - nk) * (1 - jw)); full.push(top4(l)); if (inn && jw < 0.5) full[k] = { Head: 1 };
  }
  const eye = { c: F.eye.c, r: F.eye.r, by: mk.by }, hs = { pos: pos.slice(nb * 3), w: full.slice(nb), tri: tri.slice(C.tri.length, C.tri.length + D.tri.length).map((k) => k - nb) }, lid = OPEN[F.kind] ? openLids(hs, eye, OPEN[F.kind], 0, snugLids) : snugLids(hs, eye); hs.pos.forEach((v, k) => { pos[nb * 3 + k] = v; }); if (process.env.LIDS) console.log(F.kind, 'globe visible, yeux fermés :', lid.left, lid.hi.map(Math.round).join(), lid.lo.map(Math.round).join()); hs.w.forEach((l, k) => { full[nb + k] = l; });
  const uv = [], ring = []; for (let k = 0; k < pos.length / 3; k++) { const q = org[k]; if (!q) { uv.push(null); ring.push(1); continue; } const u = q.reduce((s, [x, w]) => [s[0] + L.uv[x * 2] * w, s[1] + L.uv[x * 2 + 1] * w], [0, 0]); uv.push(u[1] > 2 ? null : uvOf(...u)); ring.push(ss(0.03 * m, 0.0, plane(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]))); }
  const fade = (k) => 1 - ss(0.05, 0.085, pos[k * 3 + 1] - c[1]) * 1, read = (tab, k) => tab && org[k] && org[k].reduce((s, [x, q]) => s.map((v, d) => v + tab[x * 3 + d] * q), [0, 0, 0]).map((v) => v * fade(k)); // le crâne, sous les cheveux, ne bouge pas
  // un trait ne doit ni ouvrir ni croiser les lèvres : celle du bas rattrape l'écart qu'il crée entre les deux bords, au milieu de la bouche
  const rimOf = (low_) => { let b = null, y0 = low_ ? -9 : 9; for (let i = 0; i < n; i++) { const y = H.pos[i * 3 + 1] - mk.my; if (Math.abs(H.pos[i * 3]) > 0.005 || L.ile[i] === 2 || (L.jaw[i] >= 0.5) !== low_ || H.pos[i * 3 + 2] < mk.lipZ - 0.009 || Math.abs(y) > 0.009) continue; if (low_ ? y > y0 : y < y0) { y0 = y; b = i; } } return b; }, iu = rimOf(false), il = rimOf(true);
  const seal = (name, k, v) => { const T = H.trait[name]; if (!v || !T || iu === null || il === null) return v; const q = (d) => org[k].reduce((s, [x, w]) => s + d(x) * w, 0), e = (T[iu * 3 + 1] - T[il * 3 + 1]) * q((x) => L.jaw[x]) * q((x) => g(H.pos[x * 3 + 1] - mk.my + 0.004, 0.011)) * q((x) => ss(mk.mx * 1.15, mk.mx * 0.5, Math.abs(H.pos[x * 3]))); return [v[0], v[1] + e, v[2]]; };
  return { age: (k, name) => read(H.age[name], k), trait: (k, name) => seal(name, k, read(H.trait[name], k)), pos, tri, full, reg, head, org, uv, dark, ring, nb, lash: lashes(H, A_, c, F, hs, nb) };
}
const OPEN = { m: 5 }; // degrés : paupière du haut relevée au repos (l'homme de MakeHuman a l'air endormi)
// cils : un rang de pointes courtes au bord de chaque paupière ; chacune suit le sommet de paupière le plus proche
function lashes(H, A_, c, F, hs, nb) {
  const pos = [], tri = [], w = [], woman = F.kind === 'f' || F.kind === 'cf', near = (p) => { let d = 9, r = 0; for (let i = 0; i < hs.w.length; i++) { const e = Math.hypot(hs.pos[i * 3] - p[0], hs.pos[i * 3 + 1] - p[1], hs.pos[i * 3 + 2] - p[2]); if (e < d && Object.keys(hs.w[i]).some((b) => /^Eyelid/.test(b))) { d = e; r = i; } } return r; }, host = [];
  [1, -1].forEach((s, e) => [0, 1].forEach((low) => {
    const Q = H.lash[e][low], P = []; for (let i = 0; i < Q.length; i += 3) { const a = low ? 0 : 0.7 * (OPEN[F.kind] || 0) * Math.PI / 180, y = Q[i + 1], z = Q[i + 2]; P.push([Q[i], y * Math.cos(a) + z * Math.sin(a) + c[1], z * Math.cos(a) - y * Math.sin(a) + c[2]]); } const C = [s * F.eye.c[0], ...F.eye.c.slice(1)], rad = (p) => Math.hypot(...p.map((v, k) => v - C[k])), N = low ? 9 : woman ? 17 : 13, xs = P.map((p) => (p[0] - C[0]) * s), a = Math.min(...xs) + 0.001, b = Math.max(...xs) - 0.0025;
    const pick = (x, far) => { let best = null, v = far ? -1 : 9; for (const p of P) { const dx = Math.abs((p[0] - C[0]) * s - x); if (dx > 0.0036) continue; const r = rad(p) + (far ? -dx : dx) * 0.7; if (far ? r > v : r < v) { v = r; best = p; } } return best; };
    for (let i = 0; i <= N; i++) { const t = i / N, x = a + (b - a) * t, r0 = pick(x, false), r1 = pick(x + (t - 0.35) * 0.003, true); if (!r0 || !r1) continue; const k = (low ? 0.4 : 1) * (woman ? 0.9 : 0.6) * (0.72 + 0.4 * ss(0, 0.8, t)) * (i % 2 ? 0.82 : 1), h = (low ? 0.0008 : 0.0016), d = r1.map((v, q) => v - r0[q]), at = near(r0), l0 = hs.w[at], n = pos.length / 3, tip = r0.map((v, q) => v + d[q] * k + (q === 0 ? s * (t - 0.4) * 0.0022 * k : 0)); pos.push(r0[0] - h, r0[1], r0[2], r0[0] + h, r0[1], r0[2], ...tip); tri.push(n, n + 1, n + 2, n + 1, n, n + 2); w.push(l0, l0, l0); host.push(at + nb, at + nb, at + nb); }
  }));
  return { pos, tri, w, host };
}
