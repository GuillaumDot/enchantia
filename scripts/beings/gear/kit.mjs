// scripts/beings/gear/kit.mjs — L'établi de l'armurier et du bourrelier : des solides FERMÉS, tournés vers l'extérieur, aux arêtes
// nettes (pas de chair fondue : sdf.mjs est pour les bêtes), chacun avec son étiquette de peinture (tag), sa matière (mat) et son
// dépliage tout fait (nappes roulées autour d'un axe ou projetées à plat, en mètres). Trois gestes de base :
//   loft(anneaux)        peau tendue d'un anneau au suivant (pointe : anneau d'un seul point ; loop : dernier anneau relié au premier)
//   tube(chemin, rayons) loft le long d'un chemin (droit, courbé, tordu), section ronde, ovale, à pans, rectangulaire
//   lathe(profil)        solide de tour autour d'un axe ; plate(contour) : plaque découpée, épaisseur et biseau par point
// et par-dessus les pièces d'un forgeron (lame, fusée, garde, pommeau, manche, douille, attelles, fer de hache), d'un faiseur de boucliers
// (planches, cerclage, umbo, énarmes), d'un archer (branches et corde) et d'un bourrelier (sangle, boucle, sac, couverture roulée,
// hotte, gourde, flasque, fourreau taillé sur la lame). Repère de l'objet : voir scripts/make_gear.mjs. Mètres. Tout est déterministe.
// Un solide : { id, node, tag, mat, pos [[x, y, z]], tris [{ v [a, b, c], uv [[u, v, s, t] × 3], key (nappe), q (carreau) }], vol, cen,
// closed, crease (angle d'arête vive, degrés), den (finesse de texture : 1, ou [autour, le long]), rho (kg/dm³, pour le centre de masse) }.
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]), norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const perp = (a, hint) => { let u = hint ? sub(hint, mul(a, dot(hint, a))) : null; if (!u || len(u) < 1e-6) { const h = Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; u = sub(h, mul(a, dot(h, a))); } return norm(u); };
const hash = (i, j = 0) => { let h = Math.imul(i | 0, 0x9e3779b1) ^ Math.imul(j | 0, 0x85ebca6b); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h ^= h >>> 12; return (h >>> 0) / 4294967296; };
export const V = { add, sub, mul, dot, cross, len, norm, mix, mix3, sstep, perp, hash };
// Masse volumique (kg/dm³) par matière, pour le centre de masse estimé (cg). Un sac compte pour ce qu'il contient, pas pour sa toile.
export const RHO = { steel: 7.8, iron: 7.8, bronze: 8.7, brass: 8.5, silver: 10.4, wood: 0.7, leather: 0.9, canvas: 0.3, cloth: 0.25, wicker: 0.2, cord: 0.6, horn: 1.3, water: 1 };

function earclip(P) { // triangule un contour simple, sens direct ; rend des triplets d'indices, ou null si le contour se recoupe
  const n = P.length, idx = P.map((_, i) => i), out = [], ar = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let guard = n * n;
  while (idx.length > 3 && guard-- > 0) { let cut = false;
    for (let i = 0; i < idx.length; i++) { const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length];
      if (ar(P[a], P[b], P[c]) <= 1e-12) continue; let ok = true;
      for (const j of idx) { if (j === a || j === b || j === c) continue; if (ar(P[a], P[b], P[j]) >= 0 && ar(P[b], P[c], P[j]) >= 0 && ar(P[c], P[a], P[j]) >= 0) { ok = false; break; } }
      if (ok) { out.push([a, b, c]); idx.splice(i, 1); cut = true; break; } }
    if (!cut) return null; }
  if (idx.length === 3) out.push(idx.slice());
  return out;
}

// node : 'arm' (l'objet) ou 'sheath' (son fourreau) ; from : l'établi de l'objet, pour tailler le fourreau sur sa lame.
export function makeKit(node = 'arm', from = null) {
  const S = [], marks = {}, info = {}, K = { S, marks, info, node, from, V };
  // Point nommé de l'objet (grip2, tip, butt, mouth…) ; 'edge' (segment [a, b]) et 'strap' (point) s'ajoutent en liste.
  K.mark = (name, p) => { if (name === 'edge' || name === 'strap') (marks[name] || (marks[name] = [])).push(p); else marks[name] = p; return p; };

  function finish(pos, tris, o) { // soude, ôte les triangles plats, tourne vers l'extérieur, mesure
    const map = new Map(), P = [], re = pos.map((p) => { const k = Math.round(p[0] * 1e6) + ',' + Math.round(p[1] * 1e6) + ',' + Math.round(p[2] * 1e6); let i = map.get(k); if (i === undefined) { i = P.length; map.set(k, i); P.push(p); } return i; });
    const T = []; let vol = 0; const cen = [0, 0, 0];
    for (const t of tris) { const a = re[t.v[0]], b = re[t.v[1]], c = re[t.v[2]]; if (a === b || b === c || a === c || len(cross(sub(P[b], P[a]), sub(P[c], P[a]))) < 1e-13) continue; T.push({ v: [a, b, c], uv: t.uv, key: t.key, q: t.q });
      const v6 = dot(P[a], cross(P[b], P[c])); vol += v6; for (let j = 0; j < 3; j++) cen[j] += v6 * (P[a][j] + P[b][j] + P[c][j]) / 4; }
    if (vol < 0) for (const t of T) { t.v = [t.v[0], t.v[2], t.v[1]]; t.uv = [t.uv[0], t.uv[2], t.uv[1]]; }
    const E = new Map(), N = P.length; let closed = T.length > 3;
    for (const t of T) for (let j = 0; j < 3; j++) { const k = t.v[j] * N + t.v[(j + 1) % 3]; E.set(k, (E.get(k) || 0) + 1); }
    for (const [k, c] of E) if (c !== 1 || E.get((k % N) * N + Math.floor(k / N)) !== 1) { closed = false; break; }
    const s = { id: S.length, node: K.node, tag: o.tag || 'part', mat: o.mat || 'iron', pos: P, tris: T, vol: Math.abs(vol) / 6, cen: vol ? mul(cen, 1 / vol) : [0, 0, 0], closed, crease: o.crease ?? 38, den: o.den ?? 1 };
    s.rho = o.rho ?? RHO[s.mat] ?? 1; S.push(s); return s;
  }

  // Peau tendue d'anneau en anneau. rings : [[p, p, …], …] (même nombre de points, ou un seul point : pointe).
  // o : { tag, mat, loop, uv 'roll' (déroulé : u autour, v le long) | 'planar' (à plat le long de axis) | 'auto' (à plat là où la
  //       peau regarde le long de l'axe, déroulé ailleurs), axis, side, crease, den, rho }
  K.loft = (rings, o = {}) => {
    const n = rings.length, loop = !!o.loop, mode = o.uv || 'roll', pos = [], id = [], tris = [], nb = loop ? n : n - 1;
    for (const R of rings) id.push(R.map((p) => pos.push(p) - 1));
    const cen = rings.map((R) => mul(R.reduce(add, [0, 0, 0]), 1 / R.length));
    const per = rings.map((R) => { const s = [0]; if (R.length > 1) R.forEach((p, k) => s.push(s[k] + len(sub(R[(k + 1) % R.length], p)))); return s; });
    const v = [0]; for (let i = 0; i < nb; i++) { const A = rings[i], B = rings[(i + 1) % n], m = Math.max(A.length, B.length); let d = 0; for (let k = 0; k < m; k++) d += len(sub(A[k % A.length], B[k % B.length])); v.push(v[i] + d / m); }
    const vt = v[nb] || 1, ax = norm(o.axis || sub(cen[n - 1], cen[0])), U = perp(ax, o.side), W = cross(ax, U);
    const P3 = (c) => rings[c[0]][c[1] % rings[c[0]].length];
    const roll = (c) => { const pr = per[c[2]], P = pr[pr.length - 1] || 1, k = Math.floor(c[3]), f = c[3] - k, s = f ? (pr[k] + pr[k + 1]) / 2 : pr[k]; return [s - P / 2, v[c[4]], s / P, v[c[4]] / vt]; };
    const flat = (p, sg) => [dot(p, U) * sg, dot(p, W), 0, 0];
    const nrm = (c) => cross(sub(P3(c[1]), P3(c[0])), sub(P3(c[2]), P3(c[0])));
    let g = 0, prev = '', q = 0; const cls = [], grp = [];
    const bands = []; // un coin : [anneau, k (point), anneau du périmètre, k du périmètre (k + ½ : pointe), rang le long]
    for (let i = 0; i < nb; i++) { const j = (i + 1) % n, A = rings[i], B = rings[j], L = [];
      if (A.length > 1 && B.length > 1) for (let k = 0; k < A.length; k++) L.push([[i, k, i, k, i], [i, k + 1, i, k + 1, i], [j, k + 1, j, k + 1, i + 1], q], [[i, k, i, k, i], [j, k + 1, j, k + 1, i + 1], [j, k, j, k, i + 1], q++]);
      else if (A.length > 1) for (let k = 0; k < A.length; k++) L.push([[i, k, i, k, i], [i, k + 1, i, k + 1, i], [j, 0, i, k + 0.5, i + 1], q++]);
      else if (B.length > 1) for (let k = 0; k < B.length; k++) L.push([[i, 0, j, k + 0.5, i], [j, k + 1, j, k + 1, i + 1], [j, k, j, k, i + 1], q++]);
      let axial = 0, all = 0; for (const t of L) { const m = nrm(t); axial += Math.abs(dot(m, ax)); all += len(m); }
      const c = mode === 'planar' ? 'P' : mode === 'auto' && axial > 0.7 * all ? 'P' : 'R'; if (c !== prev && mode !== 'planar') g++; prev = c; cls.push(c); grp.push(g); bands.push(L); }
    bands.forEach((L, i) => { for (const t of L) { const c = [t[0], t[1], t[2]], sg = dot(nrm(c), ax) >= 0 ? 1 : -1;
      tris.push({ v: c.map((x) => id[x[0]][x[1] % id[x[0]].length]), uv: cls[i] === 'P' ? c.map((x) => flat(P3(x), sg)) : c.map(roll), key: cls[i] === 'P' ? 'P' + (sg > 0 ? 'a' : 'b') + grp[i] : 'R' + grp[i], q: t[3] }); } });
    const cap = (i, rev, bi) => { const R = rings[i]; if (R.length < 3 || o['cap' + (rev ? 0 : 1)] === false) return; const c = pos.push(cen[i]) - 1; let m = [0, 0, 0];
      for (let k = 0; k < R.length; k++) m = add(m, cross(sub(R[k], cen[i]), sub(R[(k + 1) % R.length], cen[i]))); if (rev) m = mul(m, -1);
      const sg = dot(m, ax) >= 0 ? 1 : -1, cu = perp(norm(m), o.side), cw = cross(norm(m), cu), own = (p) => [dot(sub(p, cen[i]), cu), dot(sub(p, cen[i]), cw), 0, 0];
      const key = mode === 'roll' ? 'C' + i : 'P' + (sg > 0 ? 'a' : 'b') + (cls[bi] === 'P' ? grp[bi] : 'c' + i), uvOf = mode === 'roll' ? own : (p) => flat(p, sg);
      for (let k = 0; k < R.length; k++) { const k1 = (k + 1) % R.length, a = rev ? k1 : k, b = rev ? k : k1; tris.push({ v: [c, id[i][a], id[i][b]], uv: [uvOf(cen[i]), uvOf(R[a]), uvOf(R[b])], key, q: q++ }); } };
    if (!loop) { cap(0, true, 0); cap(n - 1, false, nb - 1); }
    return finish(pos, tris, o);
  };

  // Tube le long d'un chemin [[x, y, z], …]. radii : un rayon pour tous, ou une liste d'un rayon (ou [a, b] : a le long de side, b en
  // travers) par point ; perPoint: false : radii est une seule section [a, b] pour tout le chemin. Rayon nul en bout : pointe. o : { seg, section 'round' | 'rect' | [[a, b], …] (unité), side, twist (rad, d'un bout à l'autre),
  // mitre (coins vifs d'un chemin brisé : la section garde sa largeur), loop, + options de loft }
  K.tube = (path, radii, o = {}) => {
    const n = path.length, loop = !!o.loop, seg = o.seg || 6, sec = Array.isArray(o.section) ? o.section : o.section === 'rect' ? [[1, 1], [-1, 1], [-1, -1], [1, -1]] : Array.from({ length: seg }, (_, k) => [Math.cos((k + (o.phase || 0)) / seg * Math.PI * 2), Math.sin((k + (o.phase || 0)) / seg * Math.PI * 2)]);
    const at = (i) => path[loop ? (i + n) % n : Math.max(0, Math.min(n - 1, i))], rings = []; let u = null;
    for (let i = 0; i < n; i++) {
      const t = norm(sub(at(i + 1), at(i - 1))); u = perp(t, u || o.side || [1, 0, 0]); const w = cross(u, t), tw = (o.twist || 0) * (n > 1 ? i / (n - 1) : 0), cu = add(mul(u, Math.cos(tw)), mul(w, Math.sin(tw))), cw = add(mul(w, Math.cos(tw)), mul(u, -Math.sin(tw)));
      const r0 = Array.isArray(radii) && o.perPoint !== false ? radii[i] : radii, r = typeof r0 === 'number' ? [r0, r0] : r0; if (!r) throw new Error('tube : un rayon par point du chemin (ou perPoint: false pour une seule section [a, b])');
      if (r[0] < 1e-9 && r[1] < 1e-9) { rings.push([path[i]]); continue; }
      let m = null, k = 1; if (o.mitre && (loop || (i > 0 && i < n - 1))) { const ti = norm(sub(at(i), at(i - 1))), to = norm(sub(at(i + 1), at(i))), c = dot(ti, to); if (c < 0.999) { m = norm(sub(ti, to)); k = Math.sqrt(2 / (1 + Math.max(-0.9, c))); } }
      rings.push(sec.map(([a, b]) => { let off = add(mul(cu, a * r[0]), mul(cw, b * r[1])); if (m) off = add(off, mul(m, dot(off, m) * (k - 1))); return add(path[i], off); }));
    }
    return K.loft(rings, o);
  };

  // Solide de tour : profil [[rayon, hauteur], …] autour de axis depuis o.o ; rayon 0 : pointe. squash [a, b] aplatit ; closed : le
  // profil se referme sur lui-même (anneau, cerclage). Dépliage 'auto' par défaut (faces à plat, flancs déroulés).
  K.lathe = (prof, o = {}) => {
    const O = o.o || [0, 0, 0], a = norm(o.axis || [0, 1, 0]), U = perp(a, o.side || [1, 0, 0]), W = cross(a, U), seg = o.seg || 8, sq = o.squash || [1, 1], ph = (o.phase || 0) / seg * Math.PI * 2;
    const rings = prof.map(([r, h]) => (r < 1e-9 ? [add(O, mul(a, h))] : Array.from({ length: seg }, (_, k) => { const th = k / seg * Math.PI * 2 + ph; return add(add(O, mul(a, h)), add(mul(U, Math.cos(th) * r * sq[0]), mul(W, Math.sin(th) * r * sq[1]))); })));
    return K.loft(rings, { uv: 'auto', axis: a, side: U, ...o, loop: !!o.closed });
  };

  // Plaque découpée : contour [[a, b, h?, r?, bev?], …] dans le plan (u, v) depuis o.o, épaisse le long de u × v. Par point : h
  // demi-épaisseur au plat, r demi-hauteur du chant (0 : fil tranchant), bev largeur du biseau entre le plat et le chant.
  K.plate = (pts, o = {}) => {
    const O = o.o || [0, 0, 0], u = norm(o.u || [0, 0, 1]), v = norm(o.v || [0, 1, 0]), nn = cross(u, v), N = pts.length; let ar = 0;
    for (let i = 0; i < N; i++) { const p = pts[i], q = pts[(i + 1) % N]; ar += p[0] * q[1] - q[0] * p[1]; }
    const C = ar >= 0 ? pts : pts.slice().reverse(), H = C.map((p) => p[2] ?? (o.th ?? 0.01) / 2), R = C.map((p, i) => Math.min(H[i], p[3] ?? o.rim ?? H[i])), B = C.map((p) => p[4] ?? o.bev ?? 0);
    const inset = (sc) => C.map((p, i) => { const a = C[(i + N - 1) % N], b = C[(i + 1) % N], e1 = [p[0] - a[0], p[1] - a[1]], e2 = [b[0] - p[0], b[1] - p[1]], l1 = Math.hypot(...e1) || 1, l2 = Math.hypot(...e2) || 1, n1 = [-e1[1] / l1, e1[0] / l1], n2 = [-e2[1] / l2, e2[0] / l2];
      let m = [n1[0] + n2[0], n1[1] + n2[1]]; const lm = Math.hypot(...m) || 1; m = [m[0] / lm, m[1] / lm]; const k = B[i] * sc / Math.max(0.5, m[0] * n1[0] + m[1] * n1[1]); return [p[0] + m[0] * k, p[1] + m[1] * k]; });
    let I = null, ears = null; for (const sc of [1, 0.75, 0.55, 0.4, 0.25, 0.12, 0]) { I = inset(sc); ears = earclip(I); if (ears) break; } // un biseau trop large pour le contour est réduit
    if (!ears) throw new Error('plate : contour qui se recoupe (' + (o.tag || 'part') + ')');
    const P = (p, h) => add(O, add(add(mul(u, p[0]), mul(v, p[1])), mul(nn, h))), pos = [], tris = []; let q = 0;
    for (let i = 0; i < N; i++) pos.push(P(I[i], H[i])); for (let i = 0; i < N; i++) pos.push(P(C[i], R[i])); for (let i = 0; i < N; i++) pos.push(P(C[i], -R[i])); for (let i = 0; i < N; i++) pos.push(P(I[i], -H[i]));
    const fr = (p) => [p[0], p[1], 0, 0], bk = (p) => [-p[0], p[1], 0, 0], per = [0]; for (let i = 0; i < N; i++) per.push(per[i] + Math.hypot(C[(i + 1) % N][0] - C[i][0], C[(i + 1) % N][1] - C[i][1]));
    for (const [a, b, c] of ears) { tris.push({ v: [a, b, c], uv: [fr(I[a]), fr(I[b]), fr(I[c])], key: 'F', q: q++ }); tris.push({ v: [3 * N + a, 3 * N + c, 3 * N + b], uv: [bk(I[a]), bk(I[c]), bk(I[b])], key: 'B', q: q++ }); }
    for (let i = 0; i < N; i++) { const j = (i + 1) % N, s0 = per[i], s1 = per[i + 1];
      tris.push({ v: [i, N + i, N + j], uv: [fr(I[i]), fr(C[i]), fr(C[j])], key: 'F', q }, { v: [i, N + j, j], uv: [fr(I[i]), fr(C[j]), fr(I[j])], key: 'F', q: q++ });
      tris.push({ v: [N + i, 2 * N + i, 2 * N + j], uv: [[s0, R[i], 0, 0], [s0, -R[i], 0, 0], [s1, -R[j], 0, 0]], key: 'S', q }, { v: [N + i, 2 * N + j, N + j], uv: [[s0, R[i], 0, 0], [s1, -R[j], 0, 0], [s1, R[j], 0, 0]], key: 'S', q: q++ });
      tris.push({ v: [2 * N + i, 3 * N + i, 3 * N + j], uv: [bk(C[i]), bk(I[i]), bk(I[j])], key: 'B', q }, { v: [2 * N + i, 3 * N + j, 2 * N + j], uv: [bk(C[i]), bk(I[j]), bk(C[j])], key: 'B', q: q++ }); }
    return finish(pos, tris, o);
  };

  // Boîte : c centre, size [x, y, z] ; along : axe du déroulé (défaut +Y).
  K.box = (c, size, o = {}) => { const a = norm(o.along || [0, 1, 0]), s = perp(a, o.side || [1, 0, 0]), w = cross(s, a), h = Math.abs(dot(a, size)) / 2 || size[1] / 2;
    return K.tube([sub(c, mul(a, h)), add(c, mul(a, h))], [Math.abs(dot(s, size)) / 2, Math.abs(dot(w, size)) / 2], { section: 'rect', side: s, perPoint: false, ...o }); };

  // ───────────── Forge ─────────────
  // Lame le long de +Y, de y0 (talon) à y1 (pointe) : largeur w sur Z (le tranchant du coup vers +Z), épaisseur t sur X.
  // section 'diamond' (losange), 'lens' (méplat), 'fuller' (gouttière : { w part de la largeur, d part de la demi-épaisseur, to part
  // de la longueur }), 'single' (un seul tranchant, dos épais côté -Z) ; taper : part de largeur perdue du talon à la naissance de
  // la pointe ; tipLen : longueur de la pointe ; hold 'back' | 'edge' : le dos (couteau) ou le fil (scramasaxe) reste droit ; curve(f) : déport du milieu de la lame sur Z (sabre) ; widen(f) : largeur × (fauchon).
  K.blade = (o) => {
    const { y0, y1, w, t = 0.006, section = 'diamond', taper = 0.22, stations = 5, curve = null, widen = null, tag = 'blade', mat = 'steel' } = o, L = y1 - y0, tipLen = o.tipLen ?? Math.min(0.12, L * 0.14), ft = 1 - tipLen / L, fu = { w: 0.34, d: 0.55, to: 0.72, ...(o.fuller || {}) };
    const fs = []; for (let i = 0; i < stations; i++) fs.push(ft * i / (stations - 1)); if (section === 'fuller') { fs.push(fu.to - 0.06, fu.to + 0.02); fs.sort((a, b) => a - b); } fs.push(ft + (1 - ft) * 0.5, ft + (1 - ft) * 0.82);
    const F = [...new Set(fs.filter((f) => f >= 0 && f < 1).map((f) => +f.toFixed(4)))].sort((a, b) => a - b);
    const wAt = (f) => w * (widen ? widen(f) : 1) * (f <= ft ? 1 - taper * f / ft : (1 - taper) * (1 - ((f - ft) / (1 - ft)) ** 1.8)), hs = o.hold === 'back' ? 0.5 : o.hold === 'edge' ? -0.5 : 0, tAt = (f) => t * (1 - 0.3 * f) * (f <= ft ? 1 : 1 - 0.55 * (f - ft) / (1 - ft)), zc = (f) => (curve ? curve(f) : 0) + hs * (wAt(f) - w);
    const ring = (f) => { const y = y0 + L * f, a = wAt(f) / 2, b = tAt(f) / 2, z = zc(f), P = (dz, dx) => [dx, y, z + dz];
      if (section === 'lens') return [P(a, 0), P(a * 0.4, b), P(-a * 0.4, b), P(-a, 0), P(-a * 0.4, -b), P(a * 0.4, -b)];
      if (section === 'single') return [P(a, 0), P(-a * 0.3, b), P(-a, b), P(-a, -b), P(-a * 0.3, -b)];
      if (section === 'fuller') { const g = sstep(fu.to - 0.1, fu.to, f), fw = a * fu.w, xs = mix(b * 0.9, b * (1 - fu.w), g), xc = mix(b * 0.9 - b * fu.d, b, g); return [P(a, 0), P(fw, xs), P(0, xc), P(-fw, xs), P(-a, 0), P(-fw, -xs), P(0, -xc), P(fw, -xs)]; }
      return [P(a, 0), P(0, b), P(-a, 0), P(0, -b)]; };
    const s = K.loft([...F.map(ring), [[0, y1, zc(1)]]], { tag, mat, crease: 24, axis: [0, 1, 0], side: [0, 0, 1], ...o });
    K.info.blade = { y0, y1, L, ft, F, wAt, tAt, zc, w, t, section };
    K.mark('tip', [0, y1, zc(1)]); K.mark('edge', [[0, y0 + 0.01, zc(0) + wAt(0) / 2], [0, y0 + L * ft, zc(ft) + wAt(ft) / 2]]);
    if (section !== 'single') K.mark('edge', [[0, y0 + 0.01, zc(0) - wAt(0) / 2], [0, y0 + L * ft, zc(ft) - wAt(ft) / 2]]);
    return s;
  };

  // Manche ou hampe le long de +Y, de y0 à y1. r : rayon, ou [rx, rz] (ovale : le grand axe dans le plan du coup) ; r1 : rayon en
  // tête (défaut r) ; section 'round' (seg pans lissés), 'oct' (8 pans vifs) ; maxBand : longueur maximale d'un tronçon (m), pour
  // que la texture d'une longue hampe se range en plusieurs bandes ; path : chemin à la place de la droite (manche cintré).
  K.haft = (o) => {
    const { y0, y1, r = 0.017, section = 'round', maxBand = 0.32, tag = 'haft', mat = 'wood' } = o, r0 = typeof r === 'number' ? [r, r] : r, r1 = o.r1 === undefined ? r0 : typeof o.r1 === 'number' ? [o.r1, o.r1] : o.r1, oct = section === 'oct';
    const nb = Math.max(1, Math.ceil((y1 - y0) / maxBand)), path = o.path || Array.from({ length: nb + 1 }, (_, i) => [0, mix(y0, y1, i / nb), 0]), n = path.length;
    const s = K.tube(path, path.map((_, i) => [mix(r0[0], r1[0], i / (n - 1)), mix(r0[1], r1[1], i / (n - 1))]), { seg: oct ? 8 : o.seg || 6, phase: oct ? 0.5 : 0, crease: oct ? 30 : 70, side: [1, 0, 0], den: [1, 0.5], tag, mat, ...o, section: undefined });
    if (!marks.butt || path[0][1] < marks.butt[1]) K.mark('butt', path[0].slice()); return s;
  };

  // Garde en croix le long de Z, centrée en (0, y, 0) : span envergure, h hauteur (Y) et t épaisseur (X) à l'écusson, end taille des
  // bouts (× l'écusson), droop : bouts déportés vers la pointe (+) ou vers le pommeau (-), knob : renflement des bouts.
  K.guard = (o = {}) => {
    const { y = 0.085, span = 0.17, h = 0.02, t = 0.022, end = 0.55, droop = 0, knob = 1.25, seg = 6, tag = 'guard', mat = 'brass' } = o, hs = span / 2;
    const st = [[-1, end * 0.6], [-0.93, end * knob], [-0.8, end], [-0.16, 0.82], [-0.09, 1], [0.09, 1], [0.16, 0.82], [0.8, end], [0.93, end * knob], [1, end * 0.6]];
    const rings = st.map(([q, k]) => Array.from({ length: seg }, (_, i) => { const a = (i + 0.5) / seg * Math.PI * 2; return [Math.cos(a) * t / 2 * k, y + droop * q * q + Math.sin(a) * h / 2 * k, q * hs]; }));
    return K.loft(rings, { tag, mat, crease: 50, axis: [0, 0, 1], side: [1, 0, 0], ...o });
  };

  // Pommeau sous y (bas de la fusée). type 'wheel' (disque dans le plan de la lame, r rayon, t épaisseur), 'ball', 'pear', 'cap'.
  K.pommel = (o = {}) => {
    const { y = -0.075, r = 0.026, type = 'wheel', seg = 8, tag = 'pommel', mat = 'brass' } = o, t = o.t ?? r * 0.85; let s;
    if (type === 'wheel') { const c = [0, y - r * 0.86, 0]; s = K.lathe([[0, -t / 2], [r * 0.55, -t / 2], [r * 0.96, -t * 0.3], [r, 0], [r * 0.96, t * 0.3], [r * 0.55, t / 2], [0, t / 2]], { o: c, axis: [1, 0, 0], side: [0, 1, 0], seg, crease: 34, tag, mat, ...o }); K.mark('butt', [0, c[1] - r, 0]); }
    else { const pf = type === 'ball' ? [[0, 0], [0.62, -0.25], [1, -1], [0.62, -1.75], [0, -2]] : type === 'pear' ? [[0, 0], [0.55, -0.1], [0.75, -0.8], [1, -1.7], [0.7, -2.35], [0, -2.6]] : [[0, 0], [0.9, 0], [1, -0.5], [0.8, -1], [0, -1.15]];
      s = K.lathe(pf.map(([a, b]) => [a * r, y + b * r]), { seg, crease: 45, squash: [t / r * (type === 'cap' ? 1 : 1.18), 1], tag, mat, ...o }); K.mark('butt', [0, y + pf[pf.length - 1][1] * r, 0]); }
    return s;
  };

  // Fusée de y0 à y1, ovale [rx, rz] (le grand axe dans le plan de la lame), renflée au milieu. Le filet du cuir enroulé se peint
  // (paint.mjs : wrap) d'après c.s (autour) et c.t (le long) ; risers : bourrelets en relief (0..3).
  K.grip = (o = {}) => {
    const { y0 = -0.075, y1 = 0.075, r = [0.0125, 0.016], swell = 0.1, seg = 8, risers = 0, tag = 'grip', mat = 'leather' } = o, st = [[0, 0.9]], n = 3 + risers * 2;
    for (let i = 1; i < n; i++) { const f = i / n; st.push([f, 1 + swell * Math.sin(f * Math.PI) + (risers && i % 2 === 0 ? 0.09 : 0)]); } st.push([1, 0.92]);
    return K.tube(st.map(([f]) => [0, mix(y0, y1, f), 0]), st.map(([, k]) => [r[0] * k, r[1] * k]), { seg, side: [1, 0, 0], crease: 60, tag, mat, ...o });
  };

  // Douille conique d'un fer (lance, fourche) de y0 (large, r0) à y1 (r1), avec son bourrelet.
  K.socket = (o) => { const { y0, y1, r0 = 0.02, r1 = 0.011, seg = 6, tag = 'socket', mat = 'steel' } = o;
    return K.lathe([[r0 * 1.14, y0], [r0 * 1.14, y0 + 0.008], [r0, y0 + 0.012], [r1, y1]], { seg, uv: 'roll', crease: 50, tag, mat, ...o }); };
  // Attelles : deux langues de fer clouées le long du manche, de y0 à y1, sur ±axis (défaut ±X), à r du cœur du manche.
  K.langets = (o) => { const { y0, y1, r = 0.017, w = 0.014, t = 0.003, axis = [1, 0, 0], tag = 'langet', mat = 'steel' } = o, a = norm(axis), b = cross(a, [0, 1, 0]), out = [];
    for (const sg of [1, -1]) out.push(K.loft([[y0, 1], [mix(y0, y1, 0.85), 0.8], [y1, 0.25]].map(([y, k]) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([p, q]) => add([0, y, 0], add(mul(a, sg * (r + t * (q > 0 ? 1 : -0.6))), mul(b, p * w / 2 * k))))), { tag, mat, crease: 40, axis: [0, 1, 0], side: b, ...o }));
    return out; };

  // Fer de hache : contour [[z, y, h?, r?, bev?], …] dans le plan du coup (z vers le tranchant, y le long du manche), épaisseur sur X.
  // Sans contour : fer classique — y milieu de l'œil, eye demi-hauteur de l'œil, poll recul du talon derrière le manche, reach
  // distance de l'axe au fil, top / bot hauteur du fil au-dessus et au-dessous de y, neck demi-hauteur du col, th épaisseur à l'œil.
  K.axeHead = (o = {}) => {
    const { y = 0.6, eye = 0.035, poll = 0.03, reach = 0.16, top = 0.07, bot = 0.09, neck = 0.026, th = 0.03, bulge = 0.02, n = 5, tag = 'head', mat = 'steel' } = o; let pts = o.outline;
    if (!pts) { pts = [[-poll, y - eye, th / 2, th * 0.3, 0.004], [reach * 0.42, y - neck, th * 0.3, th * 0.16, 0.004]];
      for (let i = 0; i <= n; i++) { const f = i / n, e = mix(-bot, top, f); pts.push([reach - bulge * (1 - Math.sin(f * Math.PI)) - (f === 0 ? 0.012 : 0), y + e, 0.0028, 0, i === 0 || i === n ? 0.012 : 0.03]); }
      pts.push([reach * 0.42, y + neck, th * 0.3, th * 0.16, 0.004], [-poll, y + eye, th / 2, th * 0.3, 0.004]);
      K.mark('edge', [[0, y - bot, reach - bulge - 0.012], [0, y + top, reach - bulge]]); }
    return K.plate(pts, { u: [0, 0, 1], v: [0, 1, 0], crease: 28, tag, mat, ...o });
  };

  // ───────────── Boucliers (face vers +Z) ─────────────
  // Rond de planches : r rayon, z0 plan du dos, th épaisseur au bord, dome bombé du milieu de la face.
  K.disc = (o = {}) => { const { r = 0.376, z0 = 0.03, th = 0.02, dome = 0.012, seg = 24, tag = 'planks', mat = 'wood' } = o;
    return K.lathe([[0, z0 + dome * 0.5], [r * 0.55, z0 + dome * 0.3], [r, z0], [r, z0 + th], [r * 0.55, z0 + th + dome * 0.7], [0, z0 + th + dome]], { axis: [0, 0, 1], side: [1, 0, 0], seg, crease: 50, tag, mat, ...o }); };
  // Cerclage qui coiffe le chant : r rayon des planches, w largeur prise sur chaque face, t surépaisseur, de z0 à z1 (dos et face au bord).
  K.rim = (o = {}) => { const { r = 0.376, w = 0.026, t = 0.004, z0 = 0.03, z1 = 0.05, seg = 24, tag = 'rim', mat = 'iron' } = o;
    return K.lathe([[r - w, z0 - t], [r + t, z0 - t], [r + t, z1 + t], [r - w, z1 + t]], { axis: [0, 0, 1], side: [1, 0, 0], seg, closed: true, uv: 'roll', crease: 50, tag, mat, ...o }); };
  // Écu, pavois : coque cintrée autour de Y. ys : hauteurs du pied au sommet ; half(y) demi-largeur ; bow flèche du cintre au bord (m) ;
  // th épaisseur ; z0 dos au milieu ; ridge(q, y) relief ajouté en face (q -1..1). Rend le solide ; K.info.shell sert au cerclage.
  K.shell = (o) => { const { ys, half, bow = 0.05, th = 0.018, z0 = 0.03, n = 6, ridge = null, tag = 'planks', mat = 'wood' } = o, zAt = (x, w) => z0 - bow * (x / (o.wmax || 0.32)) ** 2;
    const ring = (y) => { const w = half(y), F = [], B = []; for (let i = 0; i <= n; i++) { const q = i / n * 2 - 1; F.push([q * w, y, zAt(q * w) + th + (ridge ? ridge(q, y) : 0)]); B.push([-q * w, y, zAt(q * w)]); } return [...F, ...B]; };
    K.info.shell = { zAt, half, th, ys }; return K.loft(ys.map(ring), { tag, mat, crease: 40, uv: 'planar', axis: [0, 0, 1], side: [1, 0, 0], ...o }); };
  // Cerclage d'un écu : jonc r le long de son contour (à droite en montant, à gauche en descendant).
  K.shellRim = (o = {}) => { const { r = 0.008, tag = 'rim', mat = 'steel', seg = 4 } = o, { zAt, half, th, ys } = K.info.shell, P = (x, y) => [x, y, zAt(x) + th / 2], R = [];
    const top = ys[ys.length - 1], wt = half(top); for (const y of ys) if (half(y) > 0.01) R.push(P(half(y), y)); if (wt > 0.1) for (const q of [0.5, 0, -0.5]) R.push(P(q * wt, top)); for (const y of ys.slice().reverse()) if (half(y) > 0.01) R.push(P(-half(y), y)); if (half(ys[0]) <= 0.01) R.push(P(0, ys[0])); else if (half(ys[0]) > 0.1) for (const q of [-0.5, 0, 0.5]) R.push(P(q * half(ys[0]), ys[0]));
    return K.tube(R, [r, r * 1.4 + th * 0.35], { section: 'rect', side: [1, 0, 0], perPoint: false, loop: true, mitre: true, crease: 50, tag, mat, ...o, r: undefined }); };
  // Pique, clou : petit cône à seg pans planté en p vers d (vecteur), long de h, rayon r au pied.
  K.spike = (p, d, h, r, o = {}) => K.lathe([[r, -r * 0.5], [r * 0.9, 0], [0, h]], { o: p, axis: d, seg: 4, crease: 20, uv: 'roll', tag: 'spike', mat: 'steel', ...o });
  // Umbo : calotte de rayon r et de hauteur h posée en z, avec sa collerette rivetée (flange).
  K.boss = (o = {}) => { const { r = 0.07, h = 0.045, flange = 0.022, z = 0.06, seg = 10, tag = 'boss', mat = 'iron' } = o, c = o.c || [0, 0];
    return K.lathe([[r + flange, z - 0.004], [r + flange, z + 0.004], [r * 1.02, z + 0.006], [r * 0.93, z + h * 0.5], [r * 0.6, z + h * 0.88], [0, z + h]], { o: [c[0], c[1], 0], axis: [0, 0, 1], side: [1, 0, 0], seg, crease: 55, tag, mat, ...o }); };
  // Courroie en anse de a à b qui s'écarte de bow (vecteur) au milieu : énarme d'un bouclier, poignée d'un sac. w largeur, t épaisseur.
  K.loopStrap = (a, b, bow, o = {}) => { const { w = 0.03, t = 0.005, n = 6, tag = 'strap', mat = 'leather' } = o, pth = [], wd = norm(o.side || cross(sub(b, a), bow));
    for (let i = 0; i <= n; i++) { const f = i / n, k = 4 * f * (1 - f); pth.push(add(mix3(a, b, f), mul(bow, k))); }
    return K.tube(pth, [w / 2, t / 2], { section: 'rect', side: wd, perPoint: false, crease: 50, tag, mat, ...o }); };

  // ───────────── Tir ─────────────
  // Arc bandé : poignée à l'origine, branches sur ±Y qui reviennent vers -Z, corde à z = -brace. len d'une coche à l'autre.
  K.bow = (o = {}) => {
    const { len: L = 1.2, brace = 0.2, w = 0.032, t = 0.02, recurve = 0, n = 7, seg = 6, tag = 'limb', mat = 'wood' } = o, pth = [], rad = [], h = L / 2;
    for (let i = -n; i <= n; i++) { const q = i / n, a = Math.abs(q); pth.push([0, q * h, -brace * (a * a * (1 - recurve) + recurve * a ** 4) + (a > 0.9 ? recurve * 0.04 * (a - 0.9) * 10 : 0)]); rad.push(a < 0.1 ? [w * 0.42, t * 0.75] : [w / 2 * (1 - 0.55 * a), t / 2 * (1 - 0.5 * a)]); }
    const s = K.tube(pth, rad, { seg, side: [1, 0, 0], crease: 60, den: [1, 0.6], tag, mat, ...o });
    const cord = K.tube([[0, -h, -brace], [0, 0, -brace], [0, h, -brace]], [0.0025, 0.0025, 0.0025], { seg: 3, side: [1, 0, 0], tag: 'string', mat: 'cord', den: [1, 0.3] });
    K.mark('tip', [0, h, -brace]); K.mark('butt', [0, -h, -brace]); K.mark('string', [0, 0, -brace]); return [s, cord];
  };

  // ───────────── Cuir, toile, osier ─────────────
  // Sangle plate le long d'un chemin : w largeur (le long de side), t épaisseur.
  K.strap = (path, o = {}) => { const { w = 0.03, t = 0.004, tag = 'strap', mat = 'leather' } = o;
    return K.tube(path, [w / 2, t / 2], { section: 'rect', perPoint: false, crease: 50, tag, mat, ...o }); };
  // Boucle : cadre de w × h autour de c dans le plan (u, v), barreau d'épaisseur bar, ardillon en travers.
  K.buckle = (c, o = {}) => { const { u = [1, 0, 0], v = [0, 1, 0], w = 0.036, h = 0.03, bar = 0.005, tongue = true, tag = 'buckle', mat = 'brass' } = o, U = norm(u), W = norm(v), n = cross(U, W), P = (a, b) => add(c, add(mul(U, a * w / 2), mul(W, b * h / 2)));
    const out = [K.tube([P(1, 1), P(-1, 1), P(-1, -1), P(1, -1)], [bar / 2, bar / 2], { section: 'rect', side: n, perPoint: false, loop: true, mitre: true, crease: 40, tag, mat, ...o })];
    if (tongue) out.push(K.tube([add(P(0, 1), mul(n, bar * 0.5)), add(P(0, -1.05), mul(n, bar * 0.5))], [bar * 0.36, bar * 0.36], { seg: 4, side: U, perPoint: false, tag, mat, ...o }));
    return out; };
  // Corps de sac : boîte molle. c centre, size [large, haut, profond] ; n : carrure (2 rond … 5 carré) ; flat : le dos reste plan
  // (côté -Z) ; prof [[t, sx, sz], …] : gabarit du pied (t = 0) au haut (t = 1) ; sag : ventre vers le bas ; dent(p, θ, t) -> [dx, dy, dz].
  K.sack = (o = {}) => {
    const { c = [0, 0, 0.1], size = [0.34, 0.42, 0.2], n = 3.4, seg = 14, flat = true, sag = 0.05, tag = 'canvas', mat = 'canvas' } = o, [hx, hy, hz] = size.map((x) => x / 2);
    const prof = o.prof || [[0, 0.78, 0.74], [0.05, 0.94, 0.92], [0.2, 1, 1], [0.55, 1, 1], [0.86, 0.97, 0.95], [0.96, 0.9, 0.84], [1, 0.74, 0.66]];
    const rings = prof.map(([t, sx, sz], i) => Array.from({ length: seg }, (_, k) => { const th = (k + 0.5) / seg * Math.PI * 2, cs = Math.cos(th), sn = Math.sin(th), bl = 1 + sag * Math.sin(Math.min(1, t * 1.6) * Math.PI) * (1 - t);
      let x = hx * sx * bl * Math.sign(cs) * Math.abs(cs) ** (2 / n), z = hz * Math.sign(sn) * Math.abs(sn) ** (2 / n); z = flat ? -hz + (z + hz) * sz * bl : z * sz * bl;
      const p = [c[0] + x, c[1] - hy + t * 2 * hy, c[2] + z], d = o.dent ? o.dent(p, th, t) : null, j = (hash(i * 131 + k, 7) - 0.5) * 0.006 * (flat && z < -hz * 0.9 ? 0 : 1);
      return d ? add(p, d) : [p[0] + cs * j, p[1], p[2] + (flat && z < -hz * 0.9 ? 0 : sn * j)]; }));
    return K.loft(rings, { tag, mat, crease: 80, axis: [0, 1, 0], side: [1, 0, 0], ...o });
  };
  // Couverture roulée : c centre, axis, len, r ; les tours se peignent en bout (paint.mjs : spiral).
  K.blanket = (o = {}) => { const { c = [0, 0, 0], axis = [1, 0, 0], len: L = 0.5, r = 0.085, seg = 9, tag = 'blanket', mat = 'cloth' } = o, a = norm(axis), st = [[-0.5, 0.86], [-0.46, 1], [-0.15, 1.04], [0.2, 0.98], [0.46, 1.02], [0.5, 0.86]];
    return K.tube(st.map(([f]) => add(c, mul(a, f * L))), st.map(([, k], i) => [r * k, r * k * (0.9 + 0.06 * hash(i, 3))]), { seg, side: o.side || [0, 1, 0], crease: 60, tag, mat, ...o }); };
  // Cercle de sangle autour d'un rouleau, d'un fagot, d'un tonnelet : c centre, axis, r, w largeur, t épaisseur.
  K.hoop = (o = {}) => { const { c = [0, 0, 0], axis = [1, 0, 0], r = 0.09, w = 0.022, t = 0.004, seg = 9, tag = 'strap', mat = 'leather' } = o;
    return K.lathe([[r - t, -w / 2], [r + t, -w / 2], [r + t, w / 2], [r - t, w / 2]], { o: c, axis, seg, closed: true, uv: 'roll', crease: 45, tag, mat, ...o }); };
  // Hotte, panier : tronc de cône creux (r0 au pied, r1 en haut, h), bord roulé ; l'osier tressé se peint (paint.mjs : wicker).
  K.basket = (o = {}) => { const { c = [0, 0, 0], r0 = 0.14, r1 = 0.2, h = 0.55, wall = 0.018, depth = 0.1, seg = 12, tag = 'wicker', mat = 'wicker' } = o;
    return K.lathe([[r0 * 0.6, 0], [r0, 0.01], [mix(r0, r1, 0.5) * 1.03, h * 0.5], [r1, h - 0.02], [r1 + 0.012, h - 0.008], [r1 + 0.008, h + 0.006], [r1 - wall, h], [r1 - wall - 0.01, h - depth], [0, h - depth]], { o: [c[0], c[1] - h / 2, c[2]], seg, uv: 'auto', crease: 60, cap0: true, tag, mat, ...o }); };
  // Flasque (terre ou verre clissé) et gourde de peau : solides de tour pendus sous leur col, y = 0 au passant.
  K.flask = (o = {}) => { const { c = [0, 0, 0], r = 0.05, h = 0.15, flat = 0.8, seg = 8, tag = 'flask', mat = 'wood' } = o;
    return K.lathe([[0, 0.006], [r * 0.24, 0.006], [r * 0.24, -0.006], [r * 0.2, -h * 0.2], [r * 0.62, -h * 0.36], [r, -h * 0.62], [r * 0.86, -h * 0.9], [0, -h]], { o: c, seg, squash: [1, flat], uv: 'roll', crease: 50, tag, mat, ...o }); };
  K.waterskin = (o = {}) => { const { c = [0, 0, 0], r = 0.065, h = 0.2, flat = 0.55, seg = 8, tag = 'skin', mat = 'leather' } = o;
    return K.lathe([[0, 0.012], [r * 0.2, 0.012], [r * 0.22, -0.012], [r * 0.3, -h * 0.16], [r * 0.78, -h * 0.4], [r, -h * 0.66], [r * 0.8, -h * 0.92], [0, -h]], { o: c, seg, squash: [1, flat], uv: 'roll', crease: 70, tag, mat, ...o }); };

  // Fourreau taillé sur la lame de l'objet (from.info.blade) : corps de cuir (scab), chape à l'entrée (locket), bouterolle au bout
  // (chape), passants (band). clear : jeu autour de la lame, wall : épaisseur du cuir, thick : épaisseur minimale hors tout.
  K.scabbard = (o = {}) => {
    const B = (K.from || K).info.blade; if (!B) throw new Error('scabbard : aucune lame (K.blade) dans l\'objet');
    const { clear = 0.003, wall = 0.003, thick = 0.017, locket = 0.045, chape = 0.07, bands = [0.1, 0.25], mat = 'leather' } = o, yM = B.y0 + 0.003, yE = B.y1 + 0.012;
    const yT = B.y0 + B.L * B.ft, fOf = (y) => Math.max(0, Math.min(1, (y - B.y0) / B.L)), cutAt = (y) => (y <= yT ? 1 : y <= mix(yT, yE, 0.6) ? mix(1, 0.72, (y - yT) / ((yE - yT) * 0.6)) : mix(0.72, 0.42, Math.min(1, (y - mix(yT, yE, 0.6)) / ((yE - yT) * 0.4))));
    const ring = (y, k = 0) => { const f = fOf(y), cut = cutAt(y), a = (B.wAt(Math.min(f, B.ft)) / 2 + clear + wall) * cut + k, b = Math.max(thick / 2, B.tAt(f) / 2 + clear + wall) * (0.6 + 0.4 * cut) + k, z = B.zc(f); return [[0, a], [0.8, a * 0.5], [0.8, -a * 0.5], [0, -a], [-0.8, -a * 0.5], [-0.8, a * 0.5]].map(([x, dz]) => [x * b, y, z + dz]); };
    const ys = [yM, ...B.F.map((f) => B.y0 + f * B.L).filter((y) => y > yM + 0.02 && y < yT - 0.01), yT, mix(yT, yE, 0.6), yE], opt = { crease: 40, axis: [0, 1, 0], side: [0, 0, 1] };
    const out = [K.loft(ys.map((y) => ring(y)), { tag: 'scab', mat, ...opt, crease: 50, ...o })];
    out.push(K.loft([ring(yM - 0.004, 0.002), ring(yM - 0.004, 0.0035), ring(yM + locket, 0.0035), ring(yM + locket + 0.004, 0.0015)], { tag: 'locket', mat: 'brass', ...opt }));
    const yc = yE - chape; out.push(K.loft([ring(yc - 0.004, 0.0015), ring(yc, 0.003), ring(mix(yc, yE, 0.6), 0.003), ring(yE + 0.002, 0.003), [[0, yE + 0.016, B.zc(1)]]], { tag: 'chape', mat: 'brass', ...opt }));
    for (const d of bands) out.push(K.loft([ring(yM + d, 0.001), ring(yM + d, 0.004), ring(yM + d + 0.022, 0.004), ring(yM + d + 0.022, 0.001)], { tag: 'band', mat: 'leather', ...opt }));
    K.mark('mouth', [0, yM, B.zc(0)]); K.mark('tip', [0, yE + 0.016, B.zc(1)]); return out;
  };
  return K;
}
