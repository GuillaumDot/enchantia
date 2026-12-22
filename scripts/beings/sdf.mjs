// scripts/beings/sdf.mjs — Chair d'un être décrite par des volumes fondus (champ de distance signée) : cônes ronds entre deux points
// (un muscle, un os habillé), ellipsoïdes (un crâne, une panse), creux (orbite, gueule). Les volumes se fondent l'un dans l'autre sur
// k mètres (épaule dans le tronc, cou dans le poitrail) : un seul corps lisse, sans pièces qui se croisent. Chaque volume dit à quel
// os il tient (poids de peau) et de quelle partie il est (couleur, dépliage). Repère : 1 u = 1 m, Y en haut, pieds à Y = 0, museau +Z,
// gauche = +X. Tout est déterministe.
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const rotM = (r) => { // matrice 3×3 (lignes) d'une rotation d'Euler XYZ, ou null
  if (!r || (!r[0] && !r[1] && !r[2])) return null;
  const [cx, cy, cz] = r.map(Math.cos), [sx, sy, sz] = r.map(Math.sin);
  return [cy * cz, -cy * sz, sy, cx * sz + sx * sy * cz, cx * cz - sx * sy * sz, -sx * cy, sx * sz - cx * sy * cz, sx * cz + cx * sy * sz, cx * cy];
};
const toLocal = (M, c, x, y, z, o) => { // point du monde -> repère du volume (R transposée)
  const X = x - c[0], Y = y - c[1], Z = z - c[2];
  if (!M) { o[0] = X; o[1] = Y; o[2] = Z; } else { o[0] = M[0] * X + M[3] * Y + M[6] * Z; o[1] = M[1] * X + M[4] * Y + M[7] * Z; o[2] = M[2] * X + M[5] * Y + M[8] * Z; }
};
const _l = [0, 0, 0];

function roundCone(p, a, ba, l2, r1, r2) { // iq : cône rond entre a et a + ba
  const rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2, px = p[0] - a[0], py = p[1] - a[1], pz = p[2] - a[2];
  const y = px * ba[0] + py * ba[1] + pz * ba[2], z = y - l2;
  const qx = px * l2 - ba[0] * y, qy = py * l2 - ba[1] * y, qz = pz * l2 - ba[2] * y, x2 = qx * qx + qy * qy + qz * qz, y2 = y * y * l2, z2 = z * z * l2;
  const k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
  if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
  return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}

// Distance d'un point à un volume (m, approchée quand le volume est aplati : exacte sur la surface).
export function primDist(q, x, y, z) {
  let d = bare(q, x, y, z); if (q.clip) for (const c of q.clip) { const e = c[0] * x + c[1] * y + c[2] * z - c[3]; if (e > d) d = e; } // bouts coupés net (tube)
  return d;
}
function bare(q, x, y, z) {
  toLocal(q.M, q.c, x, y, z, _l);
  if (q.type === 'ball') {
    const ax = _l[0] / q.r[0], ay = _l[1] / q.r[1], az = _l[2] / q.r[2], k0 = Math.hypot(ax, ay, az);
    if (k0 < 1e-6) return -q.rmin;
    const k1 = Math.hypot(ax / q.r[0], ay / q.r[1], az / q.r[2]);
    return k0 * (k0 - 1) / k1;
  }
  _l[0] /= q.s[0]; _l[1] /= q.s[1]; _l[2] /= q.s[2];
  if (q.deg) { const e = q.ra >= q.rb ? q.la : [q.la[0] + q.lba[0], q.la[1] + q.lba[1], q.la[2] + q.lba[2]]; return (Math.hypot(_l[0] - e[0], _l[1] - e[1], _l[2] - e[2]) - Math.max(q.ra, q.rb)) * q.smin; } // un bout avale l'autre : une boule
  return roundCone(_l, q.la, q.lba, q.l2, q.ra, q.rb) * q.smin;
}

export const smin = (a, b, k) => { if (k <= 0) return a < b ? a : b; const h = Math.max(k - Math.abs(a - b), 0) / k; return (a < b ? a : b) - h * h * k * 0.25; };

// Corps en construction. o : { bone, part, k (fondu, m), s [sx, sy, sz] (aplatissement dans le repère du volume), rot [rx, ry, rz], tag }.
export function makeBody(def = {}) {
  const P = [], D = { k: 0.03, bone: 'Spine', part: 'body', ...def };
  const add = (q, o) => { const z = { ...D, ...o }; Object.assign(q, { k: z.k, bone: z.bone, part: z.part, tag: z.tag || z.part, cut: !!z.cut, M: rotM(z.rot) }); P.push(q); return q; };
  const B = { P, def: D,
    set(o) { Object.assign(D, o); return B; },
    // cône rond de a (rayon ra) à b (rayon rb)
    cone(a, b, ra, rb, o = {}) {
      const s = o.s || [1, 1, 1], c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], q = add({ type: 'cone', c, s, ra, rb, a, b }, o);
      const la = [0, 0, 0], lb = [0, 0, 0]; toLocal(q.M, c, ...a, la); toLocal(q.M, c, ...b, lb);
      for (let i = 0; i < 3; i++) { la[i] /= s[i]; lb[i] /= s[i]; }
      q.la = la; q.lba = sub(lb, la); q.l2 = Math.max(1e-9, q.lba[0] ** 2 + q.lba[1] ** 2 + q.lba[2] ** 2); q.smin = Math.min(...s); q.deg = q.l2 <= (ra - rb) ** 2 * 1.02;
      const R = Math.max(ra, rb) * Math.max(...s); q.min = [0, 1, 2].map((i) => Math.min(a[i], b[i]) - R); q.max = [0, 1, 2].map((i) => Math.max(a[i], b[i]) + R);
      return q;
    },
    // tube : cône coupé net à ses deux bouts (ourlet, ceinture, revers) ; o.open 'a' | 'b' | 'ab' : bout laissé rond (noyé dans la chair)
    tube(a, b, ra, rb, o = {}) {
      const n = sub(b, a), l = Math.hypot(...n); for (let i = 0; i < 3; i++) n[i] /= l; const da = n[0] * a[0] + n[1] * a[1] + n[2] * a[2], q = B.cone(a, b, ra, rb, o), O = o.open || '';
      q.clip = []; if (!O.includes('a')) q.clip.push([-n[0], -n[1], -n[2], -da]); if (!O.includes('b')) q.clip.push([n[0], n[1], n[2], da + l]); return q;
    },
    // chaîne de cônes : pts [[x, y, z], …], rayons [r0, r1, …]
    chain(pts, rs, o = {}) { for (let i = 0; i + 1 < pts.length; i++) B.cone(pts[i], pts[i + 1], rs[i], rs[i + 1], o); return B; },
    // ellipsoïde de centre c, demi-axes r [rx, ry, rz] (ou un rayon)
    ball(c, r, o = {}) {
      r = typeof r === 'number' ? [r, r, r] : r; const q = add({ type: 'ball', c, r, rmin: Math.min(...r) }, o), R = Math.max(...r);
      q.min = c.map((v) => v - R); q.max = c.map((v) => v + R); return q;
    },
    // paire gauche / droite : f(côté) avec côté = 1 (gauche, +X) puis −1
    both(f) { f(1); f(-1); return B; },
    dist(x, y, z) {
      let d = 1e3;
      for (const q of P) if (!q.cut) d = smin(d, primDist(q, x, y, z), q.k);
      for (const q of P) if (q.cut) { const c = -primDist(q, x, y, z), k = q.k, h = Math.max(k - Math.abs(d - c), 0) / (k || 1); d = (d > c ? d : c) + (k > 0 ? h * h * k * 0.25 : 0); }
      return d;
    },
    grad(x, y, z, e = 1e-3, o = [0, 0, 0]) {
      o[0] = B.dist(x + e, y, z) - B.dist(x - e, y, z); o[1] = B.dist(x, y + e, z) - B.dist(x, y - e, z); o[2] = B.dist(x, y, z + e) - B.dist(x, y, z - e);
      const n = Math.hypot(o[0], o[1], o[2]) || 1; o[0] /= n; o[1] /= n; o[2] /= n; return o;
    },
    bounds(pad = 0) {
      const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      for (const q of P) if (!q.cut) for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], q.min[i] - pad); mx[i] = Math.max(mx[i], q.max[i] + pad); }
      return { min: mn, max: mx };
    } };
  return B;
}

// Champ échantillonné sur une grille de pas h (Float32Array, nœud (i, j, k) -> i + nx (j + ny k)).
export function sample(B, h) {
  const bb = B.bounds(h * 3), n = [0, 1, 2].map((i) => Math.ceil((bb.max[i] - bb.min[i]) / h) + 1), [nx, ny, nz] = n, G = new Float32Array(nx * ny * nz).fill(1e3);
  const range = (q, pad) => [0, 1, 2].map((i) => [Math.max(0, Math.floor((q.min[i] - pad - bb.min[i]) / h)), Math.min(n[i] - 1, Math.ceil((q.max[i] + pad - bb.min[i]) / h))]);
  for (const pass of [0, 1]) for (const q of B.P) {
    if (!!q.cut !== !!pass) continue;
    const [X, Y, Z] = range(q, q.k + h * 2), k = q.k;
    for (let c = Z[0]; c <= Z[1]; c++) for (let b = Y[0]; b <= Y[1]; b++) for (let a = X[0]; a <= X[1]; a++) {
      const i = a + nx * (b + ny * c), d = primDist(q, bb.min[0] + a * h, bb.min[1] + b * h, bb.min[2] + c * h);
      if (!pass) G[i] = smin(G[i], d, k);
      else { const g = G[i], m = -d, hh = Math.max(k - Math.abs(g - m), 0) / (k || 1); G[i] = (g > m ? g : m) + (k > 0 ? hh * hh * k * 0.25 : 0); }
    }
  }
  return { G, n, h, o: bb.min };
}
