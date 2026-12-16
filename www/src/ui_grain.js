// www/src/ui_grain.js — Matières de l'interface, tissées au lancement sans aucun fichier : parchemin des pages, cuir des panneaux
// et des pétales, toile du Sac, soie des signets, cire du Sceau. Tuiles de 128 px sans couture (bruit périodique sur hash2D,
// réseaux précalculés : quelques ms une seule fois), posées en variables CSS --tx-parch, --tx-cuir, --tx-toile, --tx-soie,
// --tx-cire que ui_book.css superpose aux dégradés : sans elles (avant la génération, ou sans DOM), rien ne change.
import { hash2D } from './state.js';

export const GRAINS = Object.freeze(['parch', 'cuir', 'toile', 'soie', 'cire']);
const N = 128, L = {};
const smooth = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;

function lattice(p, q, seed) { // p × q valeurs dans [0, 1), mises en cache
  const k = p + 'x' + q + ':' + seed; if (L[k]) return L[k];
  const a = new Float32Array(p * q);
  for (let j = 0; j < q; j++) for (let i = 0; i < p; i++) a[j * p + i] = hash2D(i, j, seed) / 4294967296;
  return (L[k] = a);
}

// Bruit de valeur périodique sur la tuile : (x, y) en pixels, p cellules en largeur, q en hauteur -> [0, 1).
function vnoise(x, y, p, seed, q = p) {
  const a = lattice(p, q, seed), fx = x * p / N, fy = y * q / N, i = Math.floor(fx), j = Math.floor(fy), u = smooth(fx - i), v = smooth(fy - j);
  const i0 = i % p, j0 = j % q, i1 = (i + 1) % p, j1 = (j + 1) % q;
  return mix(mix(a[j0 * p + i0], a[j0 * p + i1], u), mix(a[j1 * p + i0], a[j1 * p + i1], u), v);
}
const fbm = (x, y, seed, oct = [4, 8, 16, 32]) => { let s = 0, w = 0, amp = 1; for (const p of oct) { s += vnoise(x, y, p, seed + p) * amp; w += amp; amp *= 0.55; } return s / w; };

// Pixel [r, g, b, a] (a dans 0..255) de la matière `kind` en (x, y). Pur : testé sous Node.
export function grainPixel(kind, x, y) {
  switch (kind) {
    case 'parch': { // taches d'âge lentes + fibres couchées
      const blot = fbm(x, y, 11), fib = vnoise(x, y, 4, 12, 64), dark = Math.max(0, blot - 0.45) * 1.6 + Math.max(0, fib - 0.62) * 1.4;
      return [44, 30, 16, Math.min(255, dark * 120)];
    }
    case 'cuir': { // grain perlé + plis (bruit en crête)
      const n = vnoise(x, y, 32, 21), r = 1 - Math.min(1, Math.abs(fbm(x, y, 22, [8, 16]) - 0.5) * 9), pore = n > 0.82 ? (n - 0.82) * 5 : 0;
      return r > 0.5 ? [0, 0, 0, (r - 0.5) * 150 + pore * 60] : [255, 232, 200, Math.max(0, n - 0.55) * 34];
    }
    case 'toile': { // trame et chaîne, fils irréguliers
      const warp = (x % 8) < 4, weft = (y % 8) < 4, irr = vnoise(x, y, 16, 31);
      return warp !== weft ? [0, 0, 0, 40 + irr * 50] : [255, 236, 200, 10 + irr * 16];
    }
    case 'soie': { // diagonales fines et lustre lent
      const line = (x + y) % 4 === 0, sheen = fbm(x, y, 41, [4, 8]);
      return line ? [0, 0, 0, 46] : [255, 245, 230, Math.max(0, sheen - 0.5) * 70];
    }
    case 'cire': { // marbrure de cire figée
      const m = fbm(x, y, 51, [8, 16, 32]);
      return m > 0.5 ? [255, 190, 160, (m - 0.5) * 60] : [30, 0, 0, (0.5 - m) * 110];
    }
    default: return [0, 0, 0, 0];
  }
}

// Tisse les cinq matières dans des canevas et les pose sur :root. Une seule fois ; plus tard si le fil principal est occupé.
export function weaveGrain(now = false) {
  if (typeof document === 'undefined' || weaveGrain.done) return weaveGrain.done || null;
  const run = () => {
    if (weaveGrain.done) return;
    const cv = document.createElement('canvas'); cv.width = cv.height = N;
    const g = cv.getContext('2d'); if (!g) return;
    const st = document.documentElement.style, out = {};
    for (const k of GRAINS) {
      const img = g.createImageData(N, N), d = img.data;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const p = grainPixel(k, x, y), o = (y * N + x) * 4; d[o] = p[0]; d[o + 1] = p[1]; d[o + 2] = p[2]; d[o + 3] = p[3]; }
      g.putImageData(img, 0, 0); out[k] = cv.toDataURL('image/png'); st.setProperty('--tx-' + k, `url(${out[k]})`);
    }
    weaveGrain.done = out;
  };
  if (now) run(); else if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 1500 }); else setTimeout(run, 200);
  return null;
}
