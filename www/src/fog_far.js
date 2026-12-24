// www/src/fog_far.js — Le brouillard au loin (pur, zéro import). Le carré du départ (±256 cases) garde ses 2 048 octets d'un seul tenant (s.fog,
// explore.js) ; au-delà, jusqu'au bout des deux îles, une dalle de 64 × 64 cases naît la première fois que le héros y voit quelque chose :
// 32 octets, un bit pour 4 × 4 cases, la même finesse partout. Terre jamais vue : ni dalle, ni octet.
//   s.fogx                    Map clé de dalle -> Uint8Array(32), créée à la demande
//   farFog(s, x, y)           cette case a-t-elle été vue ?          farFog.set(s, x, y) -> 1 neuf, 0 déjà vu, -1 hors du monde
//   farFog.count(s)           bits levés (farFog.pop : ceux d'un octet)   farFog.key(tx, ty), farFog.each(s, f(tx, ty, dalle)) : parcours pour la carte
//   farFog.pack(s) -> octets pour la sauvegarde (clés d'abord, puis les dalles octet par octet : le vide et le plein s'y compressent)
//   farFog.load(s, octets), farFog.clear(s) (l'héritier ne connaît pas la carte du mort)
const T = 64, B = 32, W = 1024, H = 2000; // côté d'une dalle, ses octets ; bornes du monde (au-delà de x : étages repliés et fonds de mine)

const key = (tx, ty) => ((tx + 64) << 8) | (ty + 64);
const bit = (x, y) => ((y & 63) >> 2) << 4 | (x & 63) >> 2;
const pop = (v) => { v -= (v >>> 1) & 0x55; v = (v & 0x33) + ((v >>> 2) & 0x33); return (v + (v >>> 4)) & 15; };

export function farFog(s, x, y) { const d = s.fogx && s.fogx.get(key(x >> 6, y >> 6)); if (!d) return false; const b = bit(x, y); return !!(d[b >> 3] & (1 << (b & 7))); }
farFog.T = T; farFog.key = key; farFog.pop = pop;
farFog.set = (s, x, y) => {
  if (!(Math.abs(x) <= W && Math.abs(y) <= H)) return -1;
  const M = s.fogx || (s.fogx = new Map()), k = key(x >> 6, y >> 6), b = bit(x, y), m = 1 << (b & 7); let d = M.get(k); if (!d) M.set(k, d = new Uint8Array(B));
  if (d[b >> 3] & m) return 0; d[b >> 3] |= m; return 1;
};
farFog.count = (s) => { let n = 0; if (s.fogx) for (const d of s.fogx.values()) for (let i = 0; i < B; i++) n += pop(d[i]); return n; };
farFog.each = (s, f) => { if (s.fogx) for (const [k, d] of s.fogx) f((k >> 8) - 64, (k & 255) - 64, d); };
farFog.clear = (s) => { if (s.fogx) s.fogx.clear(); };
farFog.pack = (s) => {
  const L = s.fogx ? [...s.fogx].sort((a, b) => a[0] - b[0]) : [], n = L.length, o = new Uint8Array(n * (2 + B));
  L.forEach(([k, d], i) => { o[i] = k >> 8; o[n + i] = k & 255; for (let j = 0; j < B; j++) o[n * (2 + j) + i] = d[j]; });
  return o;
};
farFog.load = (s, o) => {
  const n = o ? Math.floor(o.length / (2 + B)) : 0; s.fogx = new Map();
  for (let i = 0; i < n; i++) { const d = new Uint8Array(B); for (let j = 0; j < B; j++) d[j] = o[n * (2 + j) + i]; s.fogx.set(o[i] << 8 | o[n + i], d); }
  return n;
};
