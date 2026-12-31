// www/src/pack_rc.js — Compression des gros blocs de la sauvegarde, un cinquième plus serrée que le deflate de pack_flate.js : pure, synchrone,
// 0 dépendance. Trois idées. 1) Un renvoi ne dit plus « à telle distance » (13 bits et plus) mais « la n-ième des dernières fois qu'on a vu ces
// deux mêmes octets juste avant » (ROLZ : 4 bits au plus, souvent moins d'un). 2) Une lettre se devine de deux façons mêlées : d'après l'octet
// d'avant, et d'après celle qui suivait la dernière fois. 3) Codage arithmétique bit à bit : chaque bit a sa chance, apprise en route (vite
// d'abord, puis posément). Une sauvegarde d'avant se relit par pack_flate.js ou pack.js.
// rcPack : 4 octets de longueur d'origine, puis le flux. rcUnpack : null si le flux est abîmé. Les deux font les mêmes gestes, dans le même ordre.
const CB = 12, KB = 4, K = 1 << KB, MINL = 6, MAXL = 4096, LIM = 24, WQ = 9; // 4096 contextes, K rangs gardés par contexte ; MINL : renvoi le plus court ; LIM : coups avant le pas lent ; WQ : poids du mélange (seizièmes)
const LIT = 0, ISM = 65536, LN = ISM + 2048, IDX = LN + 128, LITP = IDX + (4 << KB), SIZE = LITP + 65536; // tables de chances : lettres, « renvoi ? », longueurs, rangs, lettres devinées
// Tables en nombres entiers seulement : une partie écrite sur un iPhone doit se relire sur un autre moteur, au bit près (logarithme et exponentielle n'y sont pas tenus).
const RT = new Uint16Array(64).map((_, c) => Math.floor(655360 / (c * 10 + 16))); // pas d'apprentissage au c-ième coup
const SQT = [1, 2, 3, 6, 10, 16, 27, 45, 73, 120, 194, 310, 488, 747, 1101, 1546, 2047, 2549, 2994, 3348, 3607, 3785, 3901, 3975, 4024, 4050, 4068, 4079, 4085, 4089, 4092, 4093, 4094];
const squash = (d) => { if (d > 2047) return 4095; if (d < -2047) return 1; const w = d & 127, k = (d >> 7) + 16; return (SQT[k] * (128 - w) + SQT[k + 1] * w + 64) >> 7; }; // cote -> chance (courbe en S, par segments)
const SQ = new Uint16Array(4096).map((_, x) => Math.min(4080, Math.max(16, squash(x - 2048)))), ST = new Int16Array(4096); // ST : chance -> cote, l'inverse
for (let x = -2047, pi = 0; x <= 2047; x++) { const v = squash(x); for (let i = pi; i <= v; i++) ST[i] = x; pi = v + 1; }
const mix = (p1, p2) => { const x = (((ST[p1] + ST[p2]) * WQ) >> 4) + 2048; return SQ[x < 0 ? 0 : x > 4095 ? 4095 : x]; };
const learn = (P, Q, i, p, b) => { const c = Q[i]; if (c < LIM) Q[i] = c + 1; const v = p + ((((b << 12) - p) * RT[c]) >> 16); P[i] = v < 24 ? 24 : v > 4072 ? 4072 : v; };
const ctx = (u, i) => (u[i - 2] * 2533 + u[i - 1] * 123) & ((1 << CB) - 1);

export function rcPack(src) {
  const n = src.length, P = new Uint16Array(SIZE).fill(2048), Q = new Uint8Array(SIZE); let out = new Uint8Array((n >> 2) + 64), o = 4, x1 = 0, x2 = 0xffffffff;
  for (let k = 0; k < 4; k++) out[k] = (n >>> (8 * k)) & 255;
  const shift = () => { while (((x1 ^ x2) & 0xff000000) === 0) { if (o >= out.length) { const w = new Uint8Array(out.length * 2); w.set(out); out = w; } out[o++] = x2 >>> 24; x1 = (x1 << 8) >>> 0; x2 = ((x2 << 8) | 255) >>> 0; } };
  const code = (p, b) => { const xm = x1 + ((x2 - x1) >>> 12) * p; if (b) x2 = xm; else x1 = xm + 1; if (((x1 ^ x2) & 0xff000000) === 0) shift(); };
  const bit = (i, b) => { const p = P[i]; code(p, b); learn(P, Q, i, p, b); };
  const tree = (base, nb, v) => { let m = 1; for (let k = nb - 1; k >= 0; k--) { const b = (v >>> k) & 1; bit(base + m, b); m = (m << 1) | b; } };
  const tree2 = (a, c, v) => { let m = 1; for (let k = 7; k >= 0; k--) { const b = (v >>> k) & 1, p1 = P[a + m], p2 = P[c + m]; code(mix(p1, p2), b); learn(P, Q, a + m, p1, b); learn(P, Q, c + m, p2, b); m = (m << 1) | b; } };
  const num = (base, v) => { const u = v + 1, nb = 32 - Math.clz32(u); tree(base, 5, nb - 1); if (nb < 2) return; // nombre de bits, les deux bits de tête appris, le reste tel quel
    const b1 = (u >>> (nb - 2)) & 1; bit(base + 32 + nb, b1); if (nb < 3) return; bit(base + 64 + nb * 2 + b1, (u >>> (nb - 3)) & 1); for (let k = nb - 4; k >= 0; k--) code(2048, (u >>> k) & 1); };
  const tab = new Int32Array(K << CB).fill(-1), hd = new Uint8Array(1 << CB);
  const ins = (i) => { if (i < 2) return; const c = ctx(src, i); tab[(c << KB) | hd[c]] = i; hd[c] = (hd[c] + 1) & (K - 1); };
  let ml = 0, mr = 0; const find = (i) => { // le plus long renvoi parmi les K dernières positions de même contexte, la plus récente d'abord
    ml = 0; mr = 0; if (i < 2) return; const c = ctx(src, i), h = hd[c], top = Math.min(MAXL, n - i), b = c << KB;
    for (let r = 0; r < K; r++) { const j = tab[b | ((h - 1 - r) & (K - 1))]; if (j < 0) break; if (src[j + ml] !== src[i + ml]) continue; let l = 0; while (l < top && src[j + l] === src[i + l]) l++; if (l > ml) { ml = l; mr = r; if (l === top) break; } }
  };
  let i = 0, st = 0, have = false;
  const lit = () => { const pv = i ? src[i - 1] : 0; bit(ISM + (st << 8) + pv, 0); let j = -1; if (i > 1) { const c = ctx(src, i); j = tab[(c << KB) | ((hd[c] - 1) & (K - 1))]; }
    if (j >= 0) tree2(LIT + (pv << 8), LITP + (src[j] << 8), src[i]); else tree(LIT + (pv << 8), 8, src[i]); st = (st << 1) & 7; ins(i); i++; };
  while (i < n) {
    if (!have) find(i); have = false; const l = ml, r = mr;
    if (l < MINL) { lit(); continue; }
    if (l < 64 && i + 1 < n) { const c = ctx(src, i), h = hd[c], old = tab[(c << KB) | h]; ins(i); find(i + 1); tab[(c << KB) | h] = old; hd[c] = h; if (ml > l + 1) { lit(); have = true; continue; } } // un octet plus loin, c'est mieux
    bit(ISM + (st << 8) + src[i - 1], 1); num(LN, l - MINL); tree(IDX + (Math.min(l - MINL, 3) << KB), KB, r); st = ((st << 1) | 1) & 7;
    for (let k = 0; k < l; k++) ins(i + k); i += l;
  }
  for (let k = 0; k < 4; k++) { if (o >= out.length) { const w = new Uint8Array(out.length + 4); w.set(out); out = w; } out[o++] = x1 >>> 24; x1 = (x1 << 8) >>> 0; }
  return out.slice(0, o);
}

export function rcUnpack(buf) {
  if (!buf || buf.length < 8) return null; const n = (buf[0] | (buf[1] << 8) | (buf[2] << 16) | (buf[3] << 24)) >>> 0; if (n > 1 << 26) return null;
  const out = new Uint8Array(n), P = new Uint16Array(SIZE).fill(2048), Q = new Uint8Array(SIZE); let o = 0, p = 4, x1 = 0, x2 = 0xffffffff, x = 0, over = 0;
  const next = () => (p < buf.length ? buf[p++] : (over++, 0)); for (let k = 0; k < 4; k++) x = ((x << 8) | next()) >>> 0;
  const code = (pr) => { const xm = x1 + ((x2 - x1) >>> 12) * pr; let b = 0; if (x <= xm) { b = 1; x2 = xm; } else x1 = xm + 1;
    while (((x1 ^ x2) & 0xff000000) === 0) { x1 = (x1 << 8) >>> 0; x2 = ((x2 << 8) | 255) >>> 0; x = ((x << 8) | next()) >>> 0; } return b; };
  const bit = (i) => { const pr = P[i], b = code(pr); learn(P, Q, i, pr, b); return b; };
  const tree = (base, nb) => { let m = 1; for (let k = 0; k < nb; k++) m = (m << 1) | bit(base + m); return m - (1 << nb); };
  const tree2 = (a, c) => { let m = 1; for (let k = 0; k < 8; k++) { const p1 = P[a + m], p2 = P[c + m], b = code(mix(p1, p2)); learn(P, Q, a + m, p1, b); learn(P, Q, c + m, p2, b); m = (m << 1) | b; } return m - 256; };
  const num = (base) => { const nb = tree(base, 5) + 1; if (nb < 2) return 0; const b1 = bit(base + 32 + nb); let u = 2 | b1; if (nb < 3) return u - 1; u = (u << 1) | bit(base + 64 + nb * 2 + b1); for (let k = nb - 4; k >= 0; k--) u = (u << 1) | code(2048); return (u >>> 0) - 1; };
  const tab = new Int32Array(K << CB).fill(-1), hd = new Uint8Array(1 << CB);
  const ins = (i) => { if (i < 2) return; const c = ctx(out, i); tab[(c << KB) | hd[c]] = i; hd[c] = (hd[c] + 1) & (K - 1); };
  let st = 0;
  while (o < n) {
    if (over > 8) return null; const pv = o ? out[o - 1] : 0, c = o > 1 ? ctx(out, o) : 0;
    if (!bit(ISM + (st << 8) + pv)) { const j = o > 1 ? tab[(c << KB) | ((hd[c] - 1) & (K - 1))] : -1; out[o] = j >= 0 ? tree2(LIT + (pv << 8), LITP + (out[j] << 8)) : tree(LIT + (pv << 8), 8); ins(o); o++; st = (st << 1) & 7; continue; }
    if (o < 2) return null; const l = num(LN) + MINL, j = tab[(c << KB) | ((hd[c] - 1 - tree(IDX + (Math.min(l - MINL, 3) << KB), KB)) & (K - 1))];
    if (j < 0 || l > n - o) return null; for (let k = 0; k < l; k++) out[o + k] = out[j + k];
    for (let k = 0; k < l; k++) ins(o + k); o += l; st = ((st << 1) | 1) & 7;
  }
  return over > 8 ? null : out;
}
