// www/src/vault_path.js — La route du corps par-dessus l'obstacle (pur, headless). Tout se compte dans le sens de la marche : s, mètres depuis
// le bord de devant ; y, hauteur de la hanche. Un geste tient en quelques poses clés (temps 0 à 1, place, hauteur au-dessus du sol ou du
// dessus de l'obstacle) reliées par une courbe sans à-coup : on quitte le sol à la vitesse de sa course, on retombe à celle d'après. Les mains
// (HANDS) et le pied qui prend appui (FEET) ont leur moment et leur place. vault_fx.js y promène le corps, vault_ik.js y pose les membres.
const sm = (x) => x * x * (3 - 2 * x), lim = (v, a, b) => (v < a ? a : v > b ? b : v);
export const HIP = 0.95; // m, hanche d'un corps d'1,80 m debout (anim_lib.js)

// Poses clés : [temps, s, hauteur, sur quoi : 0 le sol de devant, 1 le dessus de l'obstacle, 2 le sol de derrière]. d épaisseur, H hauteur (m).
const KEYS = {
  step: (d, H, run) => [[0, run ? -0.75 : -0.4, 0.93, 0], [0.5, d / 2, d > 0.45 ? 0.9 : Math.max(0.55, 1.1 - H), 1], [1, d + (run ? 0.7 : 0.4), 0.92, 2]],
  hurdle: (d) => [[0, -1.15, 0.94, 0], [0.48, d / 2 - 0.05, 0.32, 1], [1, d + 0.95, 0.9, 2]],
  speed: (d, H) => [[0, -1.1, 0.93, 0], [0.3, -0.36, 0.09, 1], [0.52, d / 2 + 0.05, 0.2, 1], [1, d + 0.95, 0.9, 2]],
  kong: (d) => [[0, -1.05, 0.92, 0], [0.52, d * 0.6, 0.4, 1], [1, d + 0.85, 0.9, 2]],
  slide: (d) => [[0, -0.85, 0.93, 0], [0.34, 0, 0.13, 1], [0.7, Math.max(0.2, d - 0.02), 0.11, 1], [1, d + 0.6, 0.88, 2]],
  safety: (d) => [[0, -0.5, 0.94, 0], [0.32, Math.min(-0.16, d / 2 - 0.3), 0.18, 1], [0.6, d / 2 + 0.1, 0.27, 1], [1, d + 0.56, 0.92, 2]],
  over: (d, H) => [[0, -0.75, 0.94, 0], [0.14, -0.42, Math.max(1.12 - H, -0.98), 1], [0.34, -0.36, Math.max(1.22 - H, -0.72), 1], [0.52, -0.2, 0.14, 1], [0.66, d / 2 - 0.04, 0.5, 1], [0.8, d + 0.24, 0.36, 1], [1, d + 0.62, 0.82, 2]], // se hisser, un pied dessus, accroupi, puis en bas
  strad: (d) => [[0, -0.42, 0.93, 0], [0.2, -0.3, -0.04, 1], [0.4, d / 2, 0.09, 1], [0.62, d / 2 + 0.02, 0.09, 1], [0.82, d + 0.28, -0.12, 1], [1, d + 0.42, 0.9, 2]]
};
// Durée du vol (s) : [en courant, au pas, de plus par mètre d'épaisseur, le tronçon (entre deux poses) où ce temps se passe].
const TIME = { step: [0.42, 0.8, 0.12, 0], hurdle: [0.56, 0.7, 0.12, 0], speed: [0.56, 0.7, 0.16, 1], kong: [0.6, 0.8, 0.2, 0], slide: [0.74, 1, 0.28, 1], safety: [0.8, 1.15, 0.5, 1], over: [1.5, 1.8, 0.75, 3], strad: [2.1, 2.4, 0.5, 2] };
// Mains : [côté (0 gauche, 1 droite), s, écart de côté (m), prise, relâche (temps)] ; le geste en miroir échange les côtés.
const HANDS = {
  step: () => [], hurdle: () => [], speed: (d) => [[0, Math.min(d * 0.5, 0.2), 0.26, 0.2, 0.52]], kong: (d) => [0, 1].map((k) => [k, Math.min(0.5, Math.max(Math.min(d - 0.1, d * 0.6), d / 2)), 0.21, 0.24, 0.54]),
  slide: (d) => [[1, Math.min(d * 0.4, 0.35), 0.36, 0.24, 0.62]], safety: (d) => [[0, d / 2, 0.27, 0.08, 0.6]], over: (d) => [0, 1].map((k) => [k, Math.min(d / 2, 0.1), 0.26, 0.15 + k * 0.04, k ? 0.6 : 0.68]),
  strad: (d) => [0, 1].map((k) => [k, d / 2, 0.24, 0.04, k ? 0.72 : 0.9])
};
// Pied d'appui : [côté, s, écart de côté, prise, relâche, hauteur (part de H ; 1 : posé dessus ; moins : contre la face de devant)].
const FEET = {
  step: (d) => (d > 0.45 ? [[1, d / 2, 0.08, 0.26, 0.7, 1]] : []), safety: (d) => [[1, d / 2, 0.16, 0.26, 0.7, 1]], over: (d) => [[1, -0.02, 0.1, 0.05, 0.36, 0.42], [0, d / 2, 0.1, 0.6, 0.78, 1]]
};

// Le vol d'un geste : { mv, d, H, hip, T secondes, k : [[t, s, y]…], v0, v1 (m/s, départ et arrivée), hands, feet }. y en mètres au-dessus du pied
// de l'obstacle. o : { hip hanche debout de ce corps, s0 d'où il part (jamais en reculant), s1 au plus loin, g(s) hauteur du sol à s }.
export function vaultPath(mv, d, H, run, v0, v1, o = {}) {
  const hip = o.hip || HIP, z = hip / HIP, g = o.g || (() => 0), T0 = TIME[mv], k = KEYS[mv](d, H, run).map(([t, s, y, on]) => [t, s, on === 1 ? H + y * (y > 0 ? z : 1) : on ? NaN : y * z]), n = k.length - 1;
  k[0][1] = Math.max(k[0][1], o.s0 ?? -9); k[n][1] = Math.min(k[n][1], Math.max(d + 0.35, o.s1 ?? 99)); for (let i = 1; i <= n; i++) k[i][1] = Math.max(k[i][1], k[i - 1][1]);
  for (let i = 0; i <= n; i++) if (!(k[i][2] === k[i][2]) || (i < n && KEYS[mv](d, H, run)[i][3] === 0)) k[i][2] = (i === 0 || i === n ? hip : k[i][2]) + g(k[i][1]); // debout au départ et à l'arrivée : ce sont les genoux qui plient, pas la racine qui s'enfonce
  if (mv === 'step') k[1][2] = Math.max(k[1][2], Math.min(k[0][2], k[n][2])); // jamais plus bas que son pas
  const c = k.map((q) => q[0]), D = [], tb = T0[run ? 0 : 1]; let T = 0; for (let i = 0; i < n; i++) D[i] = (c[i + 1] - c[i]) * tb + (i === T0[3] ? T0[2] * Math.max(0, d - 0.2) : 0);
  D[n - 1] = Math.max(D[n - 1], Math.sqrt(Math.max(0, k[n - 1][2] - k[n][2]) / 4.9)); for (const q of D) T += q; // le sol est plus bas derrière : on tombe le temps qu'il faut
  const z1 = Math.max(1, (k[n][1] - k[0][1]) / Math.max(0.5, Math.max(v0, v1) * 1.05) / T); T *= z1; let t = 0; for (let i = 0; i < n; i++) { t += D[i] * z1; k[i + 1][0] = i === n - 1 ? 1 : t / T; } // jamais plus vite que sa course
  return { mv, d, H, hip, T, k, c, v0, v1, hands: HANDS[mv](d), feet: FEET[mv] ? FEET[mv](d) : [] };
}

// Où il en est au temps x (0 à 1) : out = { s, y (hanche), v (m/s), q (temps du geste : les mains, les pieds, le clip) }. Courbe d'Hermite, tangentes bornées : jamais de recul ni de bosse en trop.
export function vaultAt(P, x, out = {}) {
  const k = P.k, n = k.length; x = lim(x, 0, 1); let i = 0; while (i < n - 2 && x > k[i + 1][0]) i++;
  const a = k[i], b = k[i + 1], h = b[0] - a[0], t = (x - a[0]) / h, t2 = t * t, t3 = t2 * t, h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = 3 * t2 - 2 * t3, h11 = t3 - t2;
  out.q = P.c[i] + t * (P.c[i + 1] - P.c[i]);
  const m = (j, c) => { // pente en j : celle de l'élan aux bouts, monotone entre les poses
    if (c === 1 && j === 0) return P.v0 * P.T; if (c === 1 && j === n - 1) return P.v1 * P.T;
    if (j === 0) return ((k[1][c] - k[0][c]) / (k[1][0] - k[0][0])) * 1.5; if (j === n - 1) return ((k[j][c] - k[j - 1][c]) / (k[j][0] - k[j - 1][0])) * 1.6; // il pousse au départ, il tombe à l'arrivée
    const p = (k[j][c] - k[j - 1][c]) / (k[j][0] - k[j - 1][0]), q = (k[j + 1][c] - k[j][c]) / (k[j + 1][0] - k[j][0]); return p * q <= 0 ? 0 : (2 * p * q) / (p + q);
  }, lo = (v, s) => (Math.abs(s) < 1e-6 ? 0 : lim(v / s, 0, 3) * s);
  for (const c of [1, 2]) { const sl = (b[c] - a[c]) / h, ma = lo(m(i, c), sl), mb = lo(m(i + 1, c), sl), v = h00 * a[c] + h10 * h * ma + h01 * b[c] + h11 * h * mb; if (c === 1) { out.s = v; out.v = ((6 * t2 - 6 * t) * (a[1] - b[1]) / h + (3 * t2 - 4 * t + 1) * ma + (3 * t2 - 2 * t) * mb) / P.T; } else out.y = v; }
  return out;
}

// Poids d'un membre posé de a à b (temps du geste), pris et lâché en f (part du geste).
export function holdW(x, a, b, f = 0.09) { const i = Math.max(0, a - f); return x <= i || x >= b + f ? 0 : sm(lim((x - i) / f, 0, 1)) * sm(lim((b + f - x) / f, 0, 1)); } // une prise dès le départ se prend quand même en f

// La course d'élan : du point (0) au départ du vol (dist m plus loin), de la vitesse v0 à v1 ; durée (s).
export function runUp(dist, v0, v1) { return dist <= 0.02 ? 0 : dist / Math.max(0.6, (Math.max(0, v0) + v1) / 2); }
