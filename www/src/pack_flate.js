// www/src/pack_flate.js — Compression « deflate » (RFC 1951, sans en-tête) des blocs de la sauvegarde : pure, synchrone, 0 dépendance.
// Renvois à ce qui est déjà passé (LZ77, fenêtre de 32 Ko, choix différé d'un octet) puis codes de Huffman propres au bloc : deux fois
// plus petit que le LZW de pack.js sur le JSON du monde, pour le même temps. Une sauvegarde d'avant se relit toujours par pack.js.
// flatePack : 4 octets de longueur d'origine, puis le flux. flateUnpack : null si le flux est abîmé.
const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DX = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
const WIN = 32768, HASH = 15, CHAIN = 48, GOOD = 64, BLOCK = 30000; // chaîne : essais par position ; GOOD : assez long, on ne cherche plus ; BLOCK : jetons par bloc
const slot = (T, v) => { let a = 0, b = T.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (T[m] <= v) a = m; else b = m - 1; } return a; };
const LS = new Uint8Array(259), DS = new Uint8Array(512); // rang d'une longueur, d'une distance (au-delà de 256 : par pas de 128)
for (let l = 3; l < 259; l++) LS[l] = slot(LB, l); for (let d = 1; d <= 256; d++) DS[d - 1] = slot(DB, d); for (let k = 2; k < 256; k++) DS[256 + k] = slot(DB, (k << 7) + 1);
const dslot = (d) => (d <= 256 ? DS[d - 1] : DS[256 + ((d - 1) >> 7)]);

// Longueurs de code (limitées à max bits) d'après les effectifs.
function lengths(freq, max) {
  const n = freq.length, len = new Uint8Array(n); let F = Array.from(freq);
  for (;;) {
    const Q = []; for (let i = 0; i < n; i++) if (F[i]) Q.push([F[i], i, null, null]);
    if (!Q.length) return len; if (Q.length === 1) { len[Q[0][1]] = 1; return len; }
    Q.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const M = []; let q = 0, m = 0; const least = () => (m >= M.length || (q < Q.length && Q[q][0] <= M[m][0]) ? Q[q++] : M[m++]);
    for (let k = Q.length - 1; k > 0; k--) { const a = least(), b = least(); M.push([a[0] + b[0], -1, a, b]); }
    let deep = 0; const st = [[M[M.length - 1], 0]]; while (st.length) { const [t, d] = st.pop(); if (t[1] >= 0) { len[t[1]] = d; deep = Math.max(deep, d); } else st.push([t[2], d + 1], [t[3], d + 1]); }
    if (deep <= max) return len; F = F.map((f) => (f ? (f >> 1) | 1 : 0)); // trop profond : on aplatit les effectifs
  }
}
// Codes canoniques, bits renversés (le flux se lit poids faibles d'abord).
function codes(len) {
  const cnt = new Uint16Array(17), next = new Uint16Array(17), out = new Uint16Array(len.length); for (const l of len) if (l) cnt[l]++;
  for (let b = 1, c = 0; b < 17; b++) { c = (c + (b > 1 ? cnt[b - 1] : 0)) << 1; next[b] = c; }
  for (let i = 0; i < len.length; i++) { const l = len[i]; if (!l) continue; let c = next[l]++, r = 0; for (let k = 0; k < l; k++) { r = (r << 1) | (c & 1); c >>= 1; } out[i] = r; }
  return out;
}

export function flatePack(src) {
  const n = src.length; let out = new Uint8Array((n >> 1) + 400), o = 4, acc = 0, nb = 0;
  const put = (v, b) => { acc |= v << nb; nb += b; while (nb >= 8) { if (o >= out.length) { const w = new Uint8Array(out.length * 2); w.set(out); out = w; } out[o++] = acc & 255; acc >>>= 8; nb -= 8; } };
  for (let k = 0; k < 4; k++) out[k] = (n >>> (8 * k)) & 255;
  const head = new Int32Array(1 << HASH).fill(-1), prev = new Int32Array(WIN), at = (i) => ((src[i] << 10) ^ (src[i + 1] << 5) ^ src[i + 2]) & ((1 << HASH) - 1);
  const add = (i) => { if (i + 2 < n) { const h = at(i); prev[i & (WIN - 1)] = head[h]; head[h] = i; } };
  let ml = 0, md = 0; const find = (i, than) => { // le plus long renvoi pour la position i
    ml = than; md = 0; if (i + 2 >= n) return; const top = Math.min(258, n - i);
    for (let j = head[at(i)], c = CHAIN; j >= 0 && i - j <= WIN && c--; j = prev[j & (WIN - 1)]) {
      if (ml < top && src[j + ml] === src[i + ml] && src[j] === src[i] && src[j + 1] === src[i + 1]) { let l = 2; while (l < top && src[j + l] === src[i + l]) l++; if (l > ml && (l > 3 || i - j < 4096)) { ml = l; md = i - j; if (l >= GOOD) break; } }
      const p = prev[j & (WIN - 1)]; if (p >= j) break;
    }
  };
  let T = [], i = 0;
  const flush = (last) => {
    const fl = new Uint32Array(286), fd = new Uint32Array(30); fl[256] = 1; for (const t of T) if (t < 256) fl[t]++; else { fl[257 + LS[(t >>> 16) + 3]]++; fd[dslot((t & 0xffff) - 255)]++; }
    const ll = lengths(fl, 15), dl = lengths(fd, 15); let hl = 286, hd = 30; while (hl > 257 && !ll[hl - 1]) hl--; while (hd > 1 && !dl[hd - 1]) hd--;
    const all = [...ll.subarray(0, hl), ...dl.subarray(0, hd)], R = []; // longueurs de code, répétitions abrégées
    for (let k = 0; k < all.length;) { const v = all[k]; let r = 1; while (k + r < all.length && all[k + r] === v) r++; k += r;
      if (!v) { while (r >= 11) { const c = Math.min(138, r); R.push([18, c - 11, 7]); r -= c; } if (r >= 3) { R.push([17, r - 3, 3]); r = 0; } } else { R.push([v, 0, 0]); r--; while (r >= 3) { const c = Math.min(6, r); R.push([16, c - 3, 2]); r -= c; } }
      while (r-- > 0) R.push([v, 0, 0]); }
    const fc = new Uint32Array(19); for (const r of R) fc[r[0]]++; const cl = lengths(fc, 7), cc = codes(cl); let hc = 19; while (hc > 4 && !cl[ORDER[hc - 1]]) hc--;
    put(last ? 1 : 0, 1); put(2, 2); put(hl - 257, 5); put(hd - 1, 5); put(hc - 4, 4); for (let k = 0; k < hc; k++) put(cl[ORDER[k]], 3); for (const [c, x, b] of R) { put(cc[c], cl[c]); if (b) put(x, b); }
    const lc = codes(ll), dc = codes(dl);
    for (const t of T) { if (t < 256) { put(lc[t], ll[t]); continue; } const l = (t >>> 16) + 3, d = (t & 0xffff) - 255, a = LS[l], b = dslot(d); put(lc[257 + a], ll[257 + a]); if (LX[a]) put(l - LB[a], LX[a]); put(dc[b], dl[b]); if (DX[b]) put(d - DB[b], DX[b]); }
    put(lc[256], ll[256]); T = [];
  };
  while (i < n) { // un jeton : un octet (< 256), ou un renvoi (longueur - 3) << 16 | (distance + 255)
    find(i, 2); let l = ml, d = md; add(i);
    if (d && l < GOOD && i + 1 < n) { find(i + 1, l); if (md) { T.push(src[i]); i++; l = ml; d = md; add(i); } } // un octet plus loin, c'est mieux
    if (d) { T.push(((l - 3) << 16) | (d + 255)); for (let k = 1; k < l; k++) add(i + k); i += l; } else T.push(src[i++]);
    if (T.length >= BLOCK) flush(i >= n);
  }
  if (T.length || !n || n) if (T.length || o === 4) flush(true); else { put(1, 1); put(1, 2); put(0, 7); } // dernier bloc déjà parti sans se dire dernier : un bloc vide ferme
  if (nb > 0) put(0, 8 - nb); return out.slice(0, o);
}

export function flateUnpack(buf) {
  if (!buf || buf.length < 4) return null; const n = (buf[0] | (buf[1] << 8) | (buf[2] << 16) | (buf[3] << 24)) >>> 0, out = new Uint8Array(n); let o = 0, p = 4, acc = 0, nb = 0, bad = false;
  const get = (b) => { while (nb < b) { if (p >= buf.length) { bad = true; return 0; } acc |= buf[p++] << nb; nb += 8; } const v = acc & ((1 << b) - 1); acc >>>= b; nb -= b; return v; };
  const tree = (len) => { const cnt = new Uint16Array(16), off = new Uint16Array(16), sym = new Uint16Array(len.length); for (const l of len) cnt[l]++; cnt[0] = 0; for (let b = 1; b < 16; b++) off[b] = off[b - 1] + cnt[b - 1]; for (let k = 0; k < len.length; k++) if (len[k]) sym[off[len[k]]++] = k; return { cnt, sym }; };
  const read = (t) => { let code = 0, first = 0, ix = 0; for (let b = 1; b < 16; b++) { code |= get(1); if (bad) return -1; const c = t.cnt[b]; if (code - c < first) return t.sym[ix + code - first]; ix += c; first = (first + c) << 1; code <<= 1; } return -1; };
  for (let last = 0; !last;) {
    last = get(1); const kind = get(2); if (bad || kind === 0 || kind === 3) return null; let L, D;
    if (kind === 1) { const f = new Uint8Array(288); f.fill(8, 0, 144); f.fill(9, 144, 256); f.fill(7, 256, 280); f.fill(8, 280); L = tree(f); D = tree(new Uint8Array(30).fill(5)); } else {
      const hl = get(5) + 257, hd = get(5) + 1, hc = get(4) + 4, cl = new Uint8Array(19); for (let k = 0; k < hc; k++) cl[ORDER[k]] = get(3); const C = tree(cl), all = new Uint8Array(hl + hd);
      for (let k = 0; k < hl + hd;) { const c = read(C); if (c < 0) return null; if (c < 16) { all[k++] = c; continue; } const v = c === 16 ? all[k - 1] : 0, r = c === 16 ? 3 + get(2) : c === 17 ? 3 + get(3) : 11 + get(7); if ((c === 16 && !k) || k + r > hl + hd) return null; all.fill(v, k, k + r); k += r; }
      L = tree(all.subarray(0, hl)); D = tree(all.subarray(hl));
    }
    for (;;) {
      const c = read(L); if (c < 0) return null; if (c === 256) break; if (c < 256) { if (o >= n) return null; out[o++] = c; continue; }
      const a = c - 257; if (a > 28) return null; const l = LB[a] + get(LX[a]), b = read(D); if (b < 0 || b > 29) return null; const d = DB[b] + get(DX[b]); if (bad || d > o || o + l > n) return null; for (let k = 0; k < l; k++, o++) out[o] = out[o - d];
    }
  }
  return o === n ? out : null;
}
