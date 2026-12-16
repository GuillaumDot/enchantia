// www/src/pack.js — Compression LZW des blocs texte de la sauvegarde (pur, synchrone, 0 dépendance). Le JSON du monde se répète
// beaucoup (mêmes clés, mêmes valeurs d'un être à l'autre) : 3 à 5 fois plus petit, sans API asynchrone (pagehide : la sauvegarde
// part d'un trait). Codes de 9 à 16 bits, dictionnaire remis à zéro quand il est plein ; octets en entrée et en sortie.
const CLEAR = 256, FIRST = 257, MAXB = 16;

// Uint8Array -> Uint8Array (4 octets de longueur d'origine, puis les codes bit à bit, poids faibles d'abord).
export function lzwPack(src) {
  const n = src.length, out = [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
  let acc = 0, nb = 0, bits = 9, next = FIRST, dict = new Map();
  const put = (c) => { acc |= c << nb; nb += bits; while (nb >= 8) { out.push(acc & 255); acc >>>= 8; nb -= 8; } };
  if (!n) return Uint8Array.from(out);
  let w = src[0];
  for (let i = 1; i < n; i++) {
    const b = src[i], key = w * 256 + b, hit = dict.get(key);
    if (hit !== undefined) { w = hit; continue; }
    put(w);
    if (next === 1 << MAXB) { put(CLEAR); dict = new Map(); next = FIRST; bits = 9; } // dictionnaire plein : on repart
    else { dict.set(key, next++); if (next > 1 << bits && bits < MAXB) bits++; }
    w = b;
  }
  put(w); if (nb > 0) out.push(acc & 255);
  return Uint8Array.from(out);
}

// L'inverse ; null si les octets ne sont pas un flux valide.
export function lzwUnpack(buf) {
  if (!buf || buf.length < 4) return null;
  const n = (buf[0] | (buf[1] << 8) | (buf[2] << 16) | (buf[3] << 24)) >>> 0, out = new Uint8Array(n);
  if (!n) return out;
  let acc = 0, nb = 0, p = 4, bits = 9, next = FIRST, o = 0;
  const pre = new Int32Array(1 << MAXB), last = new Uint8Array(1 << MAXB), len = new Int32Array(1 << MAXB);
  for (let c = 0; c < 256; c++) { pre[c] = -1; last[c] = c; len[c] = 1; }
  const get = () => { while (nb < bits) { if (p >= buf.length) return -1; acc |= buf[p++] << nb; nb += 8; } const c = acc & ((1 << bits) - 1); acc >>>= bits; nb -= bits; return c; };
  const emit = (c) => { const l = len[c]; if (o + l > n) return -1; for (let k = o + l - 1, x = c; k >= o; k--, x = pre[x]) out[k] = last[x]; o += l; return l; };
  let prev = get(); if (prev < 0 || prev > 255) return null; out[o++] = prev;
  while (o < n) {
    let c = get(); if (c < 0) return null;
    if (c === CLEAR) { next = FIRST; bits = 9; c = get(); if (c < 0 || c > 255) return null; out[o++] = c; prev = c; continue; }
    const start = o;
    if (c < next && c !== CLEAR) { if (emit(c) < 0) return null; }
    else if (c === next) { if (emit(prev) < 0 || o >= n) return null; out[o++] = out[start]; } // cas KwKwK : le code qu'on est en train de créer
    else return null;
    if (next < 1 << MAXB) { pre[next] = prev; last[next] = out[start]; len[next] = len[prev] + 1; next++; if (next >= 1 << bits && bits < MAXB) bits++; }
    prev = c;
  }
  return out;
}
