// scripts/beings/uv.mjs — Dépliage d'un maillage pour sa texture peinte. Chaque triangle est rangé avec ceux de sa partie (tronc, tête,
// patte…) qui regardent du même côté (±X, ±Y, ±Z) ; chaque nappe d'un seul tenant est projetée à plat le long de cet axe (étirement
// borné, aucun recouvrement) puis rangée dans un carré, toutes à la même finesse (texels par mètre). Les coutures ne se voient pas :
// la couleur est peinte d'après la position 3D (bake.mjs), elle est donc la même des deux côtés d'une couture.
const AX = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

export function unwrap({ pos, tri, nor }, triPart, { size = 512, pad = 3, small = 8 } = {}) {
  const nt = tri.length / 3, nv = pos.length / 3, N = new Float64Array(nt * 3), dir = new Int8Array(nt), adj = new Int32Array(nt * 3).fill(-1), edge = new Map();
  for (let t = 0; t < nt; t++) {
    const a = tri[t * 3] * 3, b = tri[t * 3 + 1] * 3, c = tri[t * 3 + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; N[t * 3] = x; N[t * 3 + 1] = y; N[t * 3 + 2] = z;
    const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z); dir[t] = ax >= ay && ax >= az ? (x > 0 ? 0 : 1) : ay >= az ? (y > 0 ? 2 : 3) : (z > 0 ? 4 : 5);
    for (let j = 0; j < 3; j++) { const p = tri[t * 3 + j], q = tri[t * 3 + (j + 1) % 3], k = p < q ? p * nv + q : q * nv + p, o = edge.get(k); if (o === undefined) edge.set(k, t * 3 + j); else { adj[t * 3 + j] = (o / 3) | 0; adj[o] = t; } }
  }
  const dot = (t, d) => N[t * 3] * AX[d][0] + N[t * 3 + 1] * AX[d][1] + N[t * 3 + 2] * AX[d][2];
  for (let it = 0; it < 3; it++) { // lisse les côtés : un triangle isolé rejoint ses voisins s'il regarde encore assez de leur côté
    const nd = Int8Array.from(dir);
    for (let t = 0; t < nt; t++) { const cnt = [0, 0, 0, 0, 0, 0]; for (let j = 0; j < 3; j++) { const o = adj[t * 3 + j]; if (o >= 0 && triPart[o] === triPart[t]) cnt[dir[o]]++; }
      for (let d = 0; d < 6; d++) if (d !== dir[t] && cnt[d] >= 2 && cnt[dir[t]] === 0 && dot(t, d) > 0.3) nd[t] = d; }
    dir.set(nd);
  }
  let comp = new Int32Array(nt), nc = 0;
  const label = () => { comp.fill(-1); nc = 0; const st = [];
    for (let s = 0; s < nt; s++) { if (comp[s] >= 0) continue; comp[s] = nc; st.push(s);
      while (st.length) { const t = st.pop(); for (let j = 0; j < 3; j++) { const o = adj[t * 3 + j]; if (o >= 0 && comp[o] < 0 && triPart[o] === triPart[t] && dir[o] === dir[t]) { comp[o] = nc; st.push(o); } } } nc++; } };
  label();
  for (let it = 0; it < 4; it++) { // les miettes rejoignent la nappe voisine la mieux tournée
    const cnt = new Int32Array(nc); for (let t = 0; t < nt; t++) cnt[comp[t]]++;
    let moved = 0; const nd = Int8Array.from(dir);
    for (let t = 0; t < nt; t++) { if (cnt[comp[t]] >= small) continue; let best = -1, bd = 0.12;
      for (let j = 0; j < 3; j++) { const o = adj[t * 3 + j]; if (o < 0 || comp[o] === comp[t] || triPart[o] !== triPart[t] || cnt[comp[o]] < cnt[comp[t]]) continue; const d = dot(t, dir[o]); if (d > bd) { bd = d; best = dir[o]; } }
      if (best >= 0) { nd[t] = best; moved++; } }
    if (!moved) break; dir.set(nd); label();
  }
  const charts = Array.from({ length: nc }, () => ({ t: [], mn: [1e9, 1e9], mx: [-1e9, -1e9], d: 0 }));
  const proj = (d, i, o) => { const a = d >> 1, u = pos[i * 3 + (a + 1) % 3], v = pos[i * 3 + (a + 2) % 3]; o[0] = d & 1 ? -u : u; o[1] = v; return o; }, w = [0, 0];
  for (let t = 0; t < nt; t++) { const c = charts[comp[t]]; c.t.push(t); c.d = dir[t]; for (let j = 0; j < 3; j++) { proj(dir[t], tri[t * 3 + j], w); for (let k = 0; k < 2; k++) { if (w[k] < c.mn[k]) c.mn[k] = w[k]; if (w[k] > c.mx[k]) c.mx[k] = w[k]; } } }
  // Rangement au plus serré : chaque nappe garde sa vraie forme (masque sur une trame de G texels, bord compris), posée debout ou
  // couchée à la première place libre, les plus grandes d'abord ; la finesse (texels par mètre) est cherchée par dichotomie.
  const G = 2, GN = Math.floor(size / G), q = [0, 0, 0, 0, 0, 0]; let area = 0;
  for (const c of charts) { c.a = 0; for (const t of c.t) { for (let j = 0; j < 3; j++) { proj(c.d, tri[t * 3 + j], w); q[j * 2] = w[0]; q[j * 2 + 1] = w[1]; } c.a += Math.abs((q[2] - q[0]) * (q[5] - q[1]) - (q[3] - q[1]) * (q[4] - q[0])) / 2; } area += c.a; }
  const order = charts.map((_, i) => i).sort((a, b) => charts[b].a - charts[a].a);
  const maskOf = (c, s) => { const mw = Math.ceil(((c.mx[0] - c.mn[0]) * s + 2 * pad) / G), mh = Math.ceil(((c.mx[1] - c.mn[1]) * s + 2 * pad) / G), m = new Uint8Array(mw * mh), grow = pad + G * 0.75;
    for (const t of c.t) { for (let j = 0; j < 3; j++) { proj(c.d, tri[t * 3 + j], w); q[j * 2] = (w[0] - c.mn[0]) * s + pad; q[j * 2 + 1] = (w[1] - c.mn[1]) * s + pad; }
      const ar = (q[2] - q[0]) * (q[5] - q[1]) - (q[3] - q[1]) * (q[4] - q[0]), sg = ar < 0 ? -1 : 1, E = [];
      for (let j = 0; j < 3; j++) { const x0 = q[j * 2], y0 = q[j * 2 + 1], x1 = q[(j + 1) % 3 * 2], y1 = q[(j + 1) % 3 * 2 + 1], l = Math.hypot(x1 - x0, y1 - y0) || 1; E.push([-(y1 - y0) / l * sg, (x1 - x0) / l * sg, x0, y0]); }
      const X0 = Math.max(0, Math.floor((Math.min(q[0], q[2], q[4]) - grow) / G)), X1 = Math.min(mw - 1, Math.floor((Math.max(q[0], q[2], q[4]) + grow) / G)), Y0 = Math.max(0, Math.floor((Math.min(q[1], q[3], q[5]) - grow) / G)), Y1 = Math.min(mh - 1, Math.floor((Math.max(q[1], q[3], q[5]) + grow) / G));
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) { if (m[y * mw + x]) continue; const px = (x + 0.5) * G, py = (y + 0.5) * G; let ok = true; for (const e of E) if (e[0] * (px - e[2]) + e[1] * (py - e[3]) < -grow) { ok = false; break; } if (ok) m[y * mw + x] = 1; } }
    return { mw, mh, m }; };
  const pack = (s) => { const occ = new Uint8Array(GN * GN);
    for (const i of order) { const c = charts[i], { mw, mh, m } = maskOf(c, s); let done = false;
      for (const rot of mw >= mh ? [0, 1] : [1, 0]) { const W2 = rot ? mh : mw, H2 = rot ? mw : mh; if (W2 > GN || H2 > GN) continue; const cells = [];
        for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) if (m[y * mw + x]) cells.push(rot ? x * GN + y : y * GN + x);
        for (let y = 0; y + H2 <= GN && !done; y++) for (let x = 0; x + W2 <= GN; x++) { const o = y * GN + x; let free = true; for (let k = 0; k < cells.length; k++) if (occ[o + cells[k]]) { free = false; break; }
          if (free) { for (let k = 0; k < cells.length; k++) occ[o + cells[k]] = 1; c.x = x * G; c.y = y * G; c.rot = rot; done = true; break; } }
        if (done) break; }
      if (!done) return false; }
    return true; };
  let hi = Math.sqrt(size * size / (area || 1)), lo = hi * 0.25; if (!pack(lo)) { hi = lo; lo = hi * 0.25; }
  for (let it = 0; it < 11; it++) { const m = (lo + hi) / 2; if (pack(m)) lo = m; else hi = m; } if (!pack(lo)) throw new Error('dépliage : la texture ne tient pas');
  const P = [], NO = [], UV = [], T = new Uint32Array(nt * 3), src = [], key = new Map(), TP = new Int32Array(nt);
  for (let t = 0; t < nt; t++) { const ci = comp[t], c = charts[ci];
    for (let j = 0; j < 3; j++) { const v = tri[t * 3 + j], k = v * nc + ci; let i = key.get(k);
      if (i === undefined) { i = src.length; key.set(k, i); src.push(v); P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); NO.push(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]); proj(c.d, v, w); const pu = pad + (w[0] - c.mn[0]) * lo, pv = pad + (w[1] - c.mn[1]) * lo; UV.push((c.x + (c.rot ? pv : pu)) / size, (c.y + (c.rot ? pu : pv)) / size); }
      T[t * 3 + j] = i; } TP[t] = triPart[t]; }
  return { pos: Float64Array.from(P), nor: Float64Array.from(NO), uv: Float64Array.from(UV), tri: T, src: Int32Array.from(src), triPart: TP, charts: nc, texelsPerM: lo, size };
}
