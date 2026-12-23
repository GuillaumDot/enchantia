// www/src/voice_tract.js — Le conduit vocal (pur, headless) : une réplique enregistrée redite par un autre gosier. Hauteur, taille du
// conduit (formants), débit, étendue de l'intonation, éraillement, souffle et tremblement se règlent à part (TD-PSOLA : on découpe la
// voix période par période, on relit chaque période plus ou moins vite et on les repose à une autre cadence). playbackRate, lui, lie tout :
// la même personne accélérée. tractOf(x, sr) analyse une fois par fichier ; revoice(T, o) coûte quelques ms par seconde de voix.
// Le chuchotement garde les formants (prédiction linéaire) et remplace les cordes vocales par du souffle.

const FMIN = 65, FMAX = 560, HOP = 0.0125, WIN = 0.03;

// Demi-bande : 44,1 ou 48 kHz -> 22 ou 24 kHz (une voix tient sous 11 kHz ; la chaîne 3D coupe déjà à 9,6 kHz).
export function slim(x, sr) {
  if (sr <= 32000) return { x, sr };
  const n = x.length >> 1, y = new Float32Array(n), m = n - 4;
  for (let i = 4; i < m; i++) { const c = i * 2; y[i] = 0.5 * x[c] + 0.3035 * (x[c - 1] + x[c + 1]) - 0.0715 * (x[c - 3] + x[c + 3]) + 0.0215 * (x[c - 5] + x[c + 5]) - 0.0035 * (x[c - 7] + x[c + 7]); }
  return { x: y, sr: sr / 2 };
}

function low(x, q) { // moyenne glissante deux fois, puis un point sur q
  const n = Math.floor(x.length / q), y = new Float32Array(n);
  for (let i = 1; i < n - 1; i++) { const c = i * q; let s = q * x[c]; for (let k = 1; k < q; k++) s += (x[c + k] + x[c - k]) * (q - k); y[i] = s / (q * q); }
  return y;
}

// Hauteur trame par trame (corrélation croisée normalisée) : f0 en Hz, 0 = sans voix.
function track(x, sr) {
  const q = Math.max(1, Math.round(sr / 4400)), y = low(x, q), fs = sr / q, W = Math.round(WIN * fs), hop = HOP * fs, a = Math.floor(fs / FMAX), b = Math.ceil(fs / FMIN);
  const n = Math.max(0, Math.floor((y.length - W - b) / hop)), f = new Float32Array(n), v = new Float32Array(n), r = new Float32Array(b + 2); let top = 0;
  const E = new Float64Array(y.length + 1); for (let i = 0; i < y.length; i++) E[i + 1] = E[i] + y[i] * y[i];
  for (let i = 0; i < n; i++) top = Math.max(top, E[Math.round(i * hop) + W] - E[Math.round(i * hop)]);
  const look = (lo, hi) => {
    for (let i = 0; i < n; i++) {
      const o = Math.round(i * hop), e0 = E[o + W] - E[o]; f[i] = 0; v[i] = 0; if (e0 < top * 0.0012) continue;
      let m = 0; for (let l = lo; l <= hi; l++) { let s = 0; for (let j = o; j < o + W; j++) s += y[j] * y[j + l]; r[l] = s / Math.sqrt(e0 * (E[o + l + W] - E[o + l]) + 1e-12); if (r[l] > m) m = r[l]; }
      if (m < 0.5) continue;
      for (let l = lo + 1; l < hi; l++) if (r[l] > m * 0.88 && r[l] >= r[l - 1] && r[l] >= r[l + 1]) { const d = (r[l - 1] - r[l + 1]) / (2 * (r[l - 1] - 2 * r[l] + r[l + 1]) || 1); f[i] = fs / (l + Math.max(-0.5, Math.min(0.5, d))); v[i] = r[l]; break; } // premier sommet : pas l'octave du dessous
    }
  };
  look(a, b); const med = median(f); if (med) look(Math.max(a, Math.floor(fs / (med * 2.1))), Math.min(b, Math.ceil(fs / (med * 0.52)))); // seconde passe autour de sa voix : plus d'octave sautée
  for (let i = 1; i < n - 1; i++) { if (f[i] && !f[i - 1] && !f[i + 1]) f[i] = 0; else if (!f[i] && f[i - 1] && f[i + 1]) f[i] = (f[i - 1] + f[i + 1]) / 2; }
  for (let i = 2; i < n - 2; i++) if (f[i] && f[i - 1] && f[i + 1]) { const p = f[i - 1], z = f[i + 1], hi = Math.max(p, z), li = Math.min(p, z); if (f[i] > hi * 1.12 || f[i] < li * 0.88) f[i] = (p + z) / 2; }
  return { f, med: median(f) };
}
function median(f) { const a = []; for (const v of f) if (v > 0) a.push(v); a.sort((p, q) => p - q); return a.length ? a[a.length >> 1] : 0; }

// Analyse d'une réplique : marques (une par période de voix, toutes les 5 ms ailleurs), période de chacune (0 : sans voix), hauteur médiane.
export function tractOf(x0, sr0) {
  const { x, sr } = slim(x0, sr0), { f, med } = track(x, sr), M = [], P = [], n = x.length, H = HOP * sr, un = Math.round(0.005 * sr), off = WIN * sr / 2;
  const at = (i) => f[Math.max(0, Math.min(f.length - 1, Math.round((i - off) / H)))] || 0;
  let up = 0, dn = 0; for (let i = 0; i < n; i++) { const v = x[i], c = v * v * v; if (c > 0) up += c; else dn -= c; } const sg = up >= dn ? 1 : -1; // polarité du micro
  let i = 0, prev = -1;
  while (i < n) {
    const h = at(i); if (!h) { M.push(i); P.push(0); i += un; prev = -1; continue; }
    const T = sr / h, c = prev < 0 ? i + T / 2 : prev + T, w = prev < 0 ? T / 2 : T * 0.22; let b = -1e9, bi = Math.round(c);
    for (let j = Math.max(0, Math.round(c - w)); j <= Math.min(n - 1, Math.round(c + w)); j++) { const d = (j - c) / T, v = sg * (x[j] + 0.5 * ((x[j - 1] || 0) + (x[j + 1] || 0))) * (1 - d * d * 2); if (v > b) { b = v; bi = j; } }
    if (prev >= 0 && bi <= prev) bi = Math.round(prev + T);
    M.push(bi); P.push(T); prev = bi; i = Math.round(bi + T * 0.5);
  }
  return { x, sr, m: Float32Array.from(M), p: Float32Array.from(P), f0: med || 0, dur: n / sr };
}

// Redit la réplique T : pitch (× hauteur) ou f0 (Hz visés), formant (× conduit : < 1 grand corps, > 1 enfant), rate (× débit), range (étendue de
// l'intonation, 1 = la sienne), bend (demi-tons gagnés en fin de phrase), jit, trem (tremblement), rasp, breath, tilt (> 0 voilée, < 0 claire), seed.
export function revoice(T, o = {}) {
  const { x, sr, m, p } = T, rate = o.rate || 1, fm = o.formant || 1, pk = o.f0 && T.f0 ? o.f0 / T.f0 : o.pitch || 1, rg = o.range ?? 1, base = T.f0 || 150;
  const n = Math.ceil(x.length / rate), y = new Float32Array(n + 8), w = new Float32Array(n + 8), un = Math.round(0.005 * sr), rasp = o.rasp || 0, jit = o.jit || 0, trem = o.trem || 0, bend = o.bend || 0;
  let h = (o.seed | 0) || 1, k = 0, alt = 0, t = 0; const rnd = () => { h = (Math.imul(h, 1664525) + 1013904223) | 0; return (h >>> 0) / 4294967296 - 0.5; };
  while (t < n) {
    const ti = t * rate; while (k < m.length - 1 && Math.abs(m[k + 1] - ti) <= Math.abs(m[k] - ti)) k++;
    const per = p[k], src = per || un, c = m[k] + (per ? 0 : rnd() * un * 0.8); let step = un, g = 1;
    if (per) {
      const fin = Math.max(0, ti / x.length - 0.6) / 0.4, sec = t / sr;
      let f = base * pk * Math.pow(sr / per / base, rg) * (1 + rnd() * jit * 2) * (1 + trem * Math.sin(sec * 34)); if (bend) f *= Math.pow(2, bend * fin / 12);
      if (rasp) { alt ^= 1; if (alt) { g = 1 - rasp * 0.6; f *= 1 - rasp * 0.05; } else f *= 1 + rasp * 0.05; }
      step = sr / Math.max(50, Math.min(900, f));
    }
    const W = Math.max(src / fm, step * 0.62), a = Math.max(0, Math.ceil(t - W)), b = Math.min(n - 1, Math.floor(t + W)), cw = Math.PI / W;
    let cs = Math.cos((a - t) * cw), sn = Math.sin((a - t) * cw); const dc = Math.cos(cw), ds = Math.sin(cw); // fenêtre de Hann par rotation : pas un cosinus par point
    for (let j = a, q = c + (a - t) * fm; j <= b; j++, q += fm) {
      const v = 0.5 + 0.5 * cs, z = cs * dc - sn * ds; sn = sn * dc + cs * ds; cs = z;
      const i = Math.floor(q); if (i >= 0 && i + 1 < x.length) { const e = q - i; y[j] += v * g * (x[i] + (x[i + 1] - x[i]) * e); }
      w[j] += v;
    }
    t += step;
  }
  for (let i = 0; i < n; i++) y[i] /= Math.max(0.35, w[i]);
  return color(y.subarray(0, n), sr, o, rnd);
}

function color(y, sr, o, rnd) { // souffle qui suit la voix, timbre voilé ou clair
  const br = (o.breath || 0) * 0.55, tl = Math.max(-0.6, Math.min(0.85, o.tilt || 0)), ke = 1 - Math.exp(-1 / (0.012 * sr)), kl = 1 - Math.exp(-2 * Math.PI * 1500 / sr);
  if (!br && !tl) return y;
  let e = 0, l = 0, pn = 0;
  for (let i = 0; i < y.length; i++) {
    let v = y[i]; e += (Math.abs(v) - e) * ke;
    if (br) { const z = rnd() * 2, hp = z - pn; pn = z; v += hp * e * br; }
    if (tl) { l += (v - l) * kl; v = l + (v - l) * (1 - tl); }
    y[i] = v;
  }
  return y;
}

// Chuchotement : enveloppe spectrale (prédiction linéaire d'ordre 18, trames de 24 ms) soufflée au lieu d'être chantée par les cordes vocales.
export function whisper(x, sr, seed = 1) {
  const P = 18, W = Math.round(0.024 * sr), H = W >> 1, n = x.length, y = new Float32Array(n), fr = new Float64Array(W), R = new Float64Array(P + 1), a = new Float64Array(P + 1), t = new Float64Array(P + 1), z = new Float64Array(P);
  let h = seed | 0 || 1; const rnd = () => { h = (Math.imul(h, 1664525) + 1013904223) | 0; return (h >>> 0) / 2147483648 - 1; };
  const hw = new Float32Array(W); for (let i = 0; i < W; i++) hw[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * (i + 0.5) / W);
  for (let o = 0; o + W <= n; o += H) {
    for (let i = 0; i < W; i++) fr[i] = (x[o + i] - 0.86 * (x[o + i - 1] || 0)) * hw[i]; // préaccentuation gardée : un souffle n'a pas de graves
    for (let k = 0; k <= P; k++) { let s = 0; for (let i = k; i < W; i++) s += fr[i] * fr[i - k]; R[k] = s; }
    if (R[0] < 1e-7) continue;
    let E = R[0] * 1.0005; a.fill(0); a[0] = 1;
    for (let i = 1; i <= P; i++) { let s = R[i]; for (let j = 1; j < i; j++) s += a[j] * R[i - j]; const k = -s / E; t.set(a); for (let j = 1; j < i; j++) a[j] = t[j] + k * t[i - j]; a[i] = k; E *= 1 - k * k; if (E <= 0) { E = 1e-9; break; } }
    const g = Math.sqrt(E / W * 2.67) * 1.7; z.fill(0); let zi = 0;
    for (let i = 0; i < W; i++) { let v = g * rnd(); for (let k = 1; k <= P; k++) v -= a[k] * z[(zi - k + P * 2) % P]; z[zi] = v; zi = (zi + 1) % P; y[o + i] += v * hw[i]; }
  }
  return y;
}
