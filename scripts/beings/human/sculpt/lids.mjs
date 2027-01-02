// scripts/beings/human/sculpt/lids.mjs — Poids des paupières d'un corps sculpté, refaits d'après la forme de l'œil ouvert : au bord, chaque
// colonne descend juste de quoi fermer SA fente ; au-dessus, le mouvement s'étale jusqu'au sourcil sans que la peau se replie.
// Œil : { c centre, r rayon du globe, brow distance du sourcil en rayons (la peau qui le porte ne descend pas) } côté gauche ; fermé = paupière du haut à +UP degrés autour de son axe, celle du bas à LOW.
import { top4 } from './cloud.mjs';
export const UP = 38, LOW = 8;
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, deg = 180 / Math.PI;

const mid = (x) => 8.3 * x; // ligne qui joint les deux coins de l'œil (degrés)
// bord libre de chaque paupière, lu sur la peau : angle (degrés) par abscisse, de dedans à dehors
export function slit(o, eye) {
  const near = []; for (let i = 0; i < o.w.length; i++) { const d = [0, 1, 2].map((k) => o.pos[i * 3 + k] - eye.c[k]), r = Math.hypot(...d); if (r < eye.r * 1.24 && r > eye.r * 0.9 && d[2] > 0) near.push([d[0] / eye.r, Math.atan2(d[1], d[2]) * deg]); }
  const at = (x, up) => { let best = up ? 99 : -99; for (const [u, a] of near) { if (Math.abs(u - x) > 0.09) continue; if (up ? a > mid(u) : a < mid(u)) best = up ? Math.min(best, a) : Math.max(best, a); } return best; };
  const X = []; for (let x = -1.05; x <= 1.051; x += 0.075) { const u = at(x, true), l = at(x, false); if (u < 90 && l > -90) X.push([x, u, l]); } return X;
}
export function closeLids(o, eye) {
  const e = eye, B = e.brow || 9, S = slit(o, e), lerp = (x, k) => { if (x <= S[0][0]) return S[0][k]; for (let i = 1; i < S.length; i++) if (x <= S[i][0]) { const t = (x - S[i - 1][0]) / (S[i][0] - S[i - 1][0]); return S[i - 1][k] + (S[i][k] - S[i - 1][k]) * t; } return S[S.length - 1][k]; };
  let n = 0;
  for (let i = 0; i < o.w.length; i++) {
    const s = o.pos[i * 3] >= 0 ? 1 : -1, d = [o.pos[i * 3] * s - e.c[0], o.pos[i * 3 + 1] - e.c[1], o.pos[i * 3 + 2] - e.c[2]], r = Math.hypot(...d) / e.r, S_ = s > 0 ? '_L' : '_R', l = { ...o.w[i] }, had = (l['EyelidUp' + S_] || 0) + (l['EyelidLow' + S_] || 0);
    if (r > 2.4 && !had) continue; delete l['EyelidUp' + S_]; delete l['EyelidLow' + S_]; l.Head = (l.Head || 0) + had;
    const x = d[0] / e.r, a = Math.atan2(d[1], d[2]) * deg, side = 1 - ss(1.05, 1.4, Math.abs(x)), deep = ss(0.9, 1, r), far = 1 - ss(Math.min(1.6, B * 0.72), Math.min(2.3, B * 0.98), r);
    if (side * deep * far > 0 && d[2] > -0.2 * e.r) {
      const u = lerp(x, 1), w = lerp(x, 2), low = 1 - ss(0.96, 1.14, Math.abs(x)), gap = Math.max(0, u - w + 2 + 5 * ss(0.7, 1, Math.abs(x)) - LOW * low), up = a > (u + w) / 2;
      const k = (up ? Math.min(1, gap / UP) * (1 - ss(0, 66, a - u)) : low * (1 - ss(0, 42, w - a))) * side * deep * far, h = l.Head || 0, g = Math.min(h, k * Object.values(l).reduce((p, q) => p + q, 0));
      if (g > 2e-3) { l.Head = h - g; l[(up ? 'EyelidUp' : 'EyelidLow') + S_] = g; n++; }
    }
    o.w[i] = top4(l);
  }
  return { n, S };
}

// Regard plus ouvert que celui du fichier : paupières pesées, tournées de `up` et `low` degrés, puis pesées de nouveau sur la fente élargie.
export function openLids(o, eye, up, low, fit = closeLids) { // fit : closeLids, ou snugLids (tête anatomique)
  const w = o.w; fit(o, eye);
  for (let i = 0; i < o.w.length; i++) for (const S of ['_L', '_R']) {
    const a = ((o.w[i]['EyelidUp' + S] || 0) * up - (o.w[i]['EyelidLow' + S] || 0) * low) / deg; if (!a) continue;
    const y = o.pos[i * 3 + 1] - eye.c[1], z = o.pos[i * 3 + 2] - eye.c[2], c = Math.cos(a), s = Math.sin(a); o.pos[i * 3 + 1] = eye.c[1] + y * c + z * s; o.pos[i * 3 + 2] = eye.c[2] + z * c - y * s;
  }
  if (fit === snugLids) o.w = w; return fit(o, eye);
}
// Tête anatomique (paupières au ras du globe, o.tri = ses triangles) : la fente se lit comme l'œil la voit, de face, et les poids montent
// colonne par colonne jusqu'à ce que, paupières fermées, plus un point du globe ne se voie. eye.by : hauteur du sourcil au-dessus de l'œil, qui ne suit pas. Rend les degrés de globe encore visibles.
export function snugLids(o, eye) {
  const e = eye, G = e.r * 0.972, NX = 49, X = (k) => -1.2 + 2.4 * k / (NX - 1), cell = e.r / 60, D = 150, rest = o.w.map((l) => ({ ...l }));
  const turn = (i, l) => { const s = o.pos[i * 3] >= 0 ? '_L' : '_R', a = ((l['EyelidUp' + s] || 0) * UP - (l['EyelidLow' + s] || 0) * LOW) / deg, y = o.pos[i * 3 + 1] - e.c[1], z = o.pos[i * 3 + 2] - e.c[2]; return [o.pos[i * 3] - e.c[0], y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)]; };
  const seen = (w) => { // par colonne : angles du globe vus de face [bas, haut], ou rien
    const Z = new Float32Array(D * D).fill(-9), P = w.map((l, i) => turn(i, l)), at = (v) => v / cell + D / 2;
    for (let t = 0; t < o.tri.length; t += 3) {
      const [a, b, c] = [P[o.tri[t]], P[o.tri[t + 1]], P[o.tri[t + 2]]], x = [a, b, c].map((p) => at(p[0])), y = [a, b, c].map((p) => at(p[1])), d = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]); if (d <= 0 || a[2] < 0) continue;
      for (let j = Math.max(0, Math.ceil(Math.min(...y))); j <= Math.min(D - 1, Math.max(...y)); j++) for (let i = Math.max(0, Math.ceil(Math.min(...x))); i <= Math.min(D - 1, Math.max(...x)); i++) {
        const q = ((i - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (j - y[0])) / d, r = ((x[1] - x[0]) * (j - y[0]) - (i - x[0]) * (y[1] - y[0])) / d; if (q < -0.01 || r < -0.01 || q + r > 1.01) continue; Z[j * D + i] = Math.max(Z[j * D + i], a[2] * (1 - q - r) + b[2] * q + c[2] * r);
      }
    }
    return Array.from({ length: NX }, (_, k) => { const x = X(k) * e.r, R = Math.sqrt(Math.max(0, G * G - x * x)), v = []; for (let a = -60; a <= 70; a++) { const z = R * Math.cos(a / deg), y = R * Math.sin(a / deg); if (R > 0 && Z[Math.round(at(y)) * D + Math.round(at(x))] < z) v.push(a); } return v.length ? [v[0], v[v.length - 1]] : null; });
  };
  const S = seen(rest), I = S.map((s, k) => s && k).filter((k) => k !== null), k0 = I[0], k1 = I[I.length - 1], of = S.map((_, k) => S[Math.min(k1, Math.max(k0, k))] || [mid(X(k)), mid(X(k))]), add = S.map((s) => s ? 3 : 0); let left = 0;
  const lerp = (T, x) => { const q = Math.min(NX - 1.001, Math.max(0, (x + 1.2) / 2.4 * (NX - 1))), k = Math.floor(q); return T[k] + (T[k + 1] - T[k]) * (q - k); }, hi = of.map((s) => s[1]), lo = of.map((s) => s[0]);
  for (let pass = 0; pass < 9; pass++) {
    o.w = rest.map((l, i) => {
      const s = o.pos[i * 3] >= 0 ? 1 : -1, d = [o.pos[i * 3] * s - e.c[0], o.pos[i * 3 + 1] - e.c[1], o.pos[i * 3 + 2] - e.c[2]], r = Math.hypot(...d) / e.r; if (r > 2.3 || r < 0.8 || d[2] < -0.2 * e.r) return l;
      const x = d[0] / e.r, a = Math.atan2(d[1], d[2]) * deg, u = lerp(hi, x), w = lerp(lo, x), a0 = X(k0), a1 = X(k1), side = ss(a0 - 0.3, a0 - 0.04, x) * (1 - ss(a1 + 0.04, a1 + 0.3, x)), far = (1 - ss(1.45, 2.2, r)) * (1 - ss(0.5, 0.92, d[1] / e.by)), up = a > (u + w) / 2, low = Math.min(1, (u - w) / 10);
      const k = ss(0.8, 0.9, r) * side * far * (up ? Math.min(1, Math.max(0, u - w - LOW * low + lerp(add, x)) / UP) * (1 - ss(4, 66, a - u)) : low * (1 - ss(3, 42, w - a))); if (k < 2e-3) return l;
      const m = {}; for (const b in l) m[b] = l[b] * (1 - k); m[(up ? 'EyelidUp' : 'EyelidLow') + (s > 0 ? '_L' : '_R')] = k; return top4(m);
    });
    const v = seen(o.w); left = v.reduce((q, t) => q + (t ? t[1] - t[0] + 1 : 0), 0); if (!left) break;
    v.forEach((t, k) => { if (t) for (let j = -1; j <= 1; j++) if (add[k + j] !== undefined) add[k + j] += (t[1] - t[0] + 2) * (j ? 0.25 : 0.6); });
  }
  return { left, hi, lo };
}
// Sourcil épaissi k fois autour de sa ligne, sans bouger la ligne
export function thicken(pos, k) {
  const N = 12, lim = {}; let a = 9, b = 0; for (let i = 0; i < pos.length; i += 3) { a = Math.min(a, Math.abs(pos[i])); b = Math.max(b, Math.abs(pos[i])); }
  const at = (x) => (Math.abs(x) - a) / (b - a) * N; for (let i = 0; i < pos.length; i += 3) { const u = at(pos[i]); for (let j = Math.max(0, Math.ceil(u - 1)); j <= Math.min(N, u + 1); j++) { const L = (lim[j] ||= [9, -9]); L[0] = Math.min(L[0], pos[i + 1]); L[1] = Math.max(L[1], pos[i + 1]); } }
  for (let i = 0; i < pos.length; i += 3) { const u = at(pos[i]), j = Math.min(N - 1, Math.floor(u)), m = (q) => (lim[q][0] + lim[q][1]) / 2, c = m(j) + (m(j + 1) - m(j)) * (u - j); pos[i + 1] = c + (pos[i + 1] - c) * k; }
}
