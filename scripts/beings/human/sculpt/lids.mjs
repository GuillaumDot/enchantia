// scripts/beings/human/sculpt/lids.mjs — Poids des paupières d'un corps sculpté, refaits d'après la forme de l'œil ouvert : au bord, chaque
// colonne descend juste de quoi fermer SA fente ; au-dessus, le mouvement s'étale jusqu'au sourcil sans que la peau se replie.
// Œil : { c centre, r rayon du globe } côté gauche ; fermé = paupière du haut à +UP degrés autour de son axe, celle du bas à LOW.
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
  const e = eye, S = slit(o, e), lerp = (x, k) => { if (x <= S[0][0]) return S[0][k]; for (let i = 1; i < S.length; i++) if (x <= S[i][0]) { const t = (x - S[i - 1][0]) / (S[i][0] - S[i - 1][0]); return S[i - 1][k] + (S[i][k] - S[i - 1][k]) * t; } return S[S.length - 1][k]; };
  let n = 0;
  for (let i = 0; i < o.w.length; i++) {
    const s = o.pos[i * 3] >= 0 ? 1 : -1, d = [o.pos[i * 3] * s - e.c[0], o.pos[i * 3 + 1] - e.c[1], o.pos[i * 3 + 2] - e.c[2]], r = Math.hypot(...d) / e.r, S_ = s > 0 ? '_L' : '_R', l = { ...o.w[i] }, had = (l['EyelidUp' + S_] || 0) + (l['EyelidLow' + S_] || 0);
    if (r > 2.4 && !had) continue; delete l['EyelidUp' + S_]; delete l['EyelidLow' + S_]; l.Head = (l.Head || 0) + had;
    const x = d[0] / e.r, a = Math.atan2(d[1], d[2]) * deg, side = 1 - ss(1.05, 1.4, Math.abs(x)), deep = ss(0.9, 1, r), far = 1 - ss(1.6, 2.3, r);
    if (side * deep * far > 0 && d[2] > -0.2 * e.r) {
      const u = lerp(x, 1), w = lerp(x, 2), low = 1 - ss(0.96, 1.14, Math.abs(x)), gap = Math.max(0, u - w + 2 + 5 * ss(0.7, 1, Math.abs(x)) - LOW * low), up = a > (u + w) / 2;
      const k = (up ? Math.min(1, gap / UP) * (1 - ss(0, 66, a - u)) : low * (1 - ss(0, 42, w - a))) * side * deep * far, h = l.Head || 0, g = Math.min(h, k * Object.values(l).reduce((p, q) => p + q, 0));
      if (g > 2e-3) { l.Head = h - g; l[(up ? 'EyelidUp' : 'EyelidLow') + S_] = g; n++; }
    }
    o.w[i] = top4(l);
  }
  return { n, S };
}
