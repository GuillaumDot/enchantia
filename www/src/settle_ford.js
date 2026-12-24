// www/src/settle_ford.js — Où une route franchit l'eau (pur : settle_land.js). Le tracé sinueux de settle_road coupe une rivière
// au hasard de ses courbes : en biais, en escalier, parfois en longeant le lit. Ici, chaque passage sur l'eau est remplacé par un
// pont droit au plus étroit du lit, tout près de là (un pont se bâtit où la rivière est la plus mince, d'une berge à l'autre,
// dans l'axe de la grille de préférence : un tablier droit, pas une chaussée en escalier), avec une rampe d'accès dans son axe.
// Le coût d'un tracé (fordCost) compte chaque nappe d'eau d'un seul tenant : une rivière coûte peu, un lac beaucoup (on le contourne).
import { wetAt, bank } from './settle_land.js';

const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]], STEP = 0.5, MAX = 14;
function dense(pts) { // le tracé échantillonné tous les STEP
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(l / STEP));
    for (let k = 1; k <= n; k++) out.push([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]);
  }
  return out;
}
const wet = (p) => wetAt(Math.round(p[0]), Math.round(p[1]));
function runs(S) { const R = []; let a = -1; for (let i = 0; i <= S.length; i++) { const w = i < S.length && wet(S[i]); if (w && a < 0) a = i; else if (!w && a >= 0) { R.push([a, i - 1]); a = -1; } } return R; }

// Coût d'eau d'un tracé : nappes d'un seul tenant ; un passage court (rivière) se paie peu, un long (lac) au carré.
export function fordCost(pts) { let c = 0; for (const [a, b] of runs(dense(pts))) { const n = (b - a + 1) * STEP; c += n * 2 + Math.max(0, n - 4) ** 2 * 1.5; } return c; }

function span(x, y, dx, dy) { // berges de part et d'autre de (x, y) dans la direction (dx, dy) : [-a, +b] cases d'eau, ou null
  let a = 0, b = 0;
  while (a < MAX && wetAt(x - dx * (a + 1), y - dy * (a + 1))) a++;
  while (b < MAX && wetAt(x + dx * (b + 1), y + dy * (b + 1))) b++;
  return a >= MAX || b >= MAX ? null : [a, b];
}

// Le tracé avec des ponts droits : pour chaque passage sur l'eau, le plus étroit à 5 cases à la ronde, dans l'axe de la route.
export function fordPts(pts, keep) {
  let S = dense(pts);
  for (const [i0, i1] of runs(S).reverse()) {
    const m = S[(i0 + i1) >> 1], j0 = Math.max(0, i0 - 8), j1 = Math.min(S.length - 1, i1 + 8), rx = S[j1][0] - S[j0][0], ry = S[j1][1] - S[j0][1], rl = Math.hypot(rx, ry) || 1;
    let best = null, bs = 1e9;
    for (let oy = -5; oy <= 5; oy++) for (let ox = -5; ox <= 5; ox++) {
      const x = Math.round(m[0]) + ox, y = Math.round(m[1]) + oy; if (!wetAt(x, y)) continue;
      for (const [dx, dy] of DIRS) {
        const sp = span(x, y, dx, dy); if (!sp) continue;
        const d = dx && dy ? Math.SQRT2 : 1, al = Math.abs((dx * rx + dy * ry) / (d * rl)), len = (sp[0] + sp[1] + 1) * d;
        const sc = len + (d > 1 ? 3 : 0) + Math.hypot(ox, oy) * 0.35 + (1 - al) * 3;
        if (sc < bs && al > 0.5) { bs = sc; const s = Math.sign(dx * rx + dy * ry) || 1, ea = (s > 0 ? sp[0] : sp[1]) + 1, eb = (s > 0 ? sp[1] : sp[0]) + 1; best = { A: [x - s * dx * ea, y - s * dy * ea], B: [x + s * dx * eb, y + s * dy * eb], dx: s * dx, dy: s * dy }; }
      }
    }
    if (!best) continue;
    const { A, B, dx, dy } = best, ok = (p) => !wet(p) && (!keep || keep(p[0], p[1]));
    if (!ok(A) || !ok(B)) continue;
    for (const r of [2, 1, 0]) { // rampe dans l'axe du pont, sur la terre ferme, hors des bourgs (plus courte au pied d'un bourg)
      const A0 = [A[0] - dx * r, A[1] - dy * r], B0 = [B[0] + dx * r, B[1] + dy * r], mid = dense([S[j0], A0, A, B, B0, S[j1]]);
      if (!ok(A0) || !ok(B0) || !mid.every((p) => !wet(p) || onDeck(p, A, B))) continue; // l'accès passerait dans l'eau
      S = [...S.slice(0, j0), ...mid, ...S.slice(j1 + 1)]; break;
    }
  }
  return S;
}
// Le long du Fleuve commun (dernier temps du tracé) : une route ne marche pas dans son lit. Celle qui le rogne et ressort du même côté suit
// la berge, à deux cases de l'eau ; celle qui le remonte avant de passer le franchit d'un trait, en face, puis suit l'autre berge.
fordPts.bank = (pts) => {
  const S = dense(pts), B = S.map((p) => bank(p[0], p[1])), M = 2;
  for (let i = 0; i < S.length; i++) {
    if (B[i] >= M) continue; let j = i, bed = 0, lo = M; while (j < S.length && B[j] < M) { if (B[j] < 1) bed++; lo = Math.min(lo, B[j++]); }
    if (lo < 1.75) { // chaussée large : une case de part et d'autre, et l'arrondi à la case ; une porte au bord de l'eau garde sa place (p, q), la route s'en écarte tout de suite
      const a = bank.side(S[i][0], S[i][1]), b = bank.side(S[j - 1][0], S[j - 1][1]), m = (i + j) >> 1, p = Math.max(1, i), q = Math.min(S.length - 1, j);
      if (a === b) for (let k = p; k < q; k++) S[k] = bank.off(S[k][0], S[k][1], a, M);
      else if (bed * STEP > 3 - 3.2 * lo) for (let k = p; k < q; k++) S[k] = bank.off(S[k][0], S[k][1], k < m ? a : b, M); // plus long que le lit n'est large : un biais
      else { let c0 = i, c1 = j - 1; while (c0 < j && B[c0] > -1) c0++; while (c1 > i && B[c1] > -1) c1--; for (let k = p; k < q; k++) if (k < c0 - 8 || k > c1 + 8) S[k] = bank.off(S[k][0], S[k][1], k < c0 ? a : b, M); } // elle le passe d'un trait, mais le longeait de trop près avant ou après
    }
    i = j;
  }
  return dense(S);
};
function onDeck(p, A, B) { // p sur le segment A-B (le pont lui-même)
  const vx = B[0] - A[0], vy = B[1] - A[1], l2 = vx * vx + vy * vy || 1, u = ((p[0] - A[0]) * vx + (p[1] - A[1]) * vy) / l2;
  return u >= -0.01 && u <= 1.01 && Math.abs((p[0] - A[0]) * vy - (p[1] - A[1]) * vx) / Math.sqrt(l2) < 0.3;
}

// Route qui contourne un lac : plus court chemin (A*) sur une maille de 2 cases, la pente et l'eau comptées (lac presque interdit,
// rivière franchie en peu de cases), lissé ensuite. Utilisé quand aucun tracé sinueux n'évite une grande eau (fordCost.long).
export function fordRoute(p0, p1, cost, G = 2) { // G : maille (cases)
  const x0 = Math.min(p0[0], p1[0]) - 70, y0 = Math.min(p0[1], p1[1]) - 70, W = Math.ceil((Math.abs(p1[0] - p0[0]) + 140) / G) + 1, H = Math.ceil((Math.abs(p1[1] - p0[1]) + 140) / G) + 1;
  const N = W * H, g = new Float64Array(N).fill(1e18), from = new Int32Array(N).fill(-1), done = new Uint8Array(N), node = (p) => Math.round((p[1] - y0) / G) * W + Math.round((p[0] - x0) / G);
  const cx = (i) => x0 + (i % W) * G, cy = (i) => y0 + ((i / W) | 0) * G, s = node(p0), e = node(p1), HF = [0], HI = [s]; g[s] = 0; // tas : priorité et maille, deux tableaux de nombres (une paire allouée par poussée coûtait plus que la recherche)
  const push = (f, i) => { let k = HF.length; HF.push(f); HI.push(i); while (k) { const q = (k - 1) >> 1; if (HF[q] <= f) break; HF[k] = HF[q]; HI[k] = HI[q]; k = q; } HF[k] = f; HI[k] = i; };
  const pop = () => { const top = HI[0], f = HF.pop(), i = HI.pop(), n = HF.length; if (n) { let k = 0; for (;;) { const a = 2 * k + 1, b = a + 1; let m = k, v = f; if (a < n && HF[a] < v) { m = a; v = HF[a]; } if (b < n && HF[b] < v) m = b; if (m === k) break; HF[k] = HF[m]; HI[k] = HI[m]; k = m; } HF[k] = f; HI[k] = i; } return top; };
  while (HF.length) {
    const i = pop(); if (done[i]) continue; done[i] = 1; if (i === e) break;
    const x = i % W, y = (i / W) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx; if (done[j]) continue;
      const c = cost(cx(j), cy(j), cx(i), cy(i)); if (!(c < 1e9)) continue;
      const v = g[i] + (dx && dy ? 1.414 : 1) * G * c; if (v < g[j]) { g[j] = v; from[j] = i; push(v + Math.sqrt((cx(j) - p1[0]) ** 2 + (cy(j) - p1[1]) ** 2), j); }
    }
  }
  if (from[e] < 0) return null;
  const P = []; for (let i = e; i >= 0; i = from[i]) P.push([cx(i), cy(i)]); P.reverse(); P[0] = p0; P[P.length - 1] = p1;
  let Q = P.filter((p, k) => k % 3 === 0 || k === P.length - 1); // lissage (Chaikin, deux passes) : une route qui tourne en courbes
  for (let it = 0; it < 2; it++) { const R = [Q[0]]; for (let k = 1; k < Q.length; k++) { const a = Q[k - 1], b = Q[k]; R.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } R.push(Q[Q.length - 1]); Q = R; }
  return Q;
}
fordCost.long = (pts) => Math.max(0, ...runs(dense(pts)).map(([a, b]) => (b - a + 1) * STEP)); // plus longue nappe d'eau sous le tracé (cases)
