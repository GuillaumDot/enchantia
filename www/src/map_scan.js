// www/src/map_scan.js — Le dessin de la carte entière, sans écran (pur, 0 DOM) : les deux îles à 1 point pour 4 × 4 cases, la finesse du brouillard.
// Trois calques d'octets RVBA que map_tiles.js pose tels quels sur ses toiles : la terre vue, la teinte du pays, la brume sur l'inconnu. Rien n'est
// calculé d'une case que le héros n'a pas vue. Le travail se fait par petites parts (mapScan.step, 8 ms), le plus proche du héros d'abord :
// ouvrir la carte ne coûte que la comparaison du brouillard (moins d'une milliseconde), le reste se dessine sous les yeux et se garde.
//   mapScan(s) -> M { x0, y0, w, h (points), land, tint, fog (RVBA), node (sous-zone + 1), todo, box, ver (chaque part), seenVer (chaque terre neuve),
//     span (le cadre de tout ce qu'il a vu, en points) }   une par graine, gardée entre deux ouvertures
//   mapScan.sync(s, M, hx, hy) -> neufs     mapScan.step(s, M, ms) -> reste ?     M.box : ce qui a changé depuis la dernière pose [x0, y0, x1, y1]
//   mapScan.near(M, z, pv, hx, hy) -> { n, x, y } où écrire le nom d'un pays : une case vue de ce pays, au milieu du carré de 64 cases où il en a vu le
//   plus, le plus près de lui à peu près à égalité (un pays est un anneau : son centre est chez le voisin)    mapScan.sub(M, nœud, hx, hy) : pareil pour une sous-zone
//   mapScan.coast(graine) -> [le rivage de l'île, celui de l'île d'en face], [x, y] tout autour : de loin, un trait estompé dit qu'il y a deux terres, rien de leurs pays
//   mapScan.at(M, x, y) -> nœud 0..29 ou -1   mapScan.tint[z] : la couleur du pays z
import { createChunkCache, getCell } from './grid.js';
import { cellColor } from './map_data.js';
import { farFog } from './fog_far.js';
import { zoneAt } from './biome.js';
import { pvpOf } from './isles.js';
import { zoneGraph, subZoneAt } from './zone_graph.js';

const Q = 4, CH = 8, PAPER = [205, 191, 158]; // cases par point ; points par dalle du terrain (32 cases) ; le vélin
const TINT = [null, [150, 176, 92], [196, 160, 74], [86, 150, 150], [140, 104, 158], [184, 84, 62]]; // les cinq pays : pré, blé, marais, crypte, braise
const low = (v) => Math.floor(v / 64) * 64, high = (v) => Math.ceil(v / 64) * 64;
const S = Array.from({ length: 256 }, (_, i) => Math.sin(i / 256 * Math.PI * 2)), wav = (v) => S[v & 255];
let M = null;

export function mapScan(s) {
  const seed = (s.grid ? s.grid.seed : s.seed) >>> 0; if (M && M.seed === seed && M.owner === s) return M;
  const P = pvpOf(seed), R = P.r + 60, x0 = Math.min(-576, low(P.cx - R)), x1 = Math.max(576, high(P.cx + R)), y0 = Math.min(-576, low(P.cy - R)), y1 = Math.max(576, high(P.cy + R)), w = (x1 - x0) / Q, h = (y1 - y0) / Q;
  const old = M && M.w * M.h === w * h ? M : null, buf = (k) => { if (old) return old[k].fill(0); return new Uint8ClampedArray(w * h * 4); };
  M = { seed, owner: s, x0, y0, w, h, land: buf('land'), tint: buf('tint'), fog: buf('fog'), node: old ? old.node.fill(0) : new Uint8Array(w * h), seen: old ? old.seen.fill(0) : new Uint8Array(w * h), blk: new Map(), memo: new Map(), memoVer: -1, span: null, todo: [], ver: 0, seenVer: 0, box: [0, 0, w, h],
    grid: createChunkCache(seed, 64), winter: s.grid ? s.grid.winter : false };
  mist(M.fog, w, h, 242); return M;
}
// La brume : de longues traînées, pas un aplat. Le motif se répète tous les 256 points (mapScan.mist : map_tiles en couvre aussi le large).
function mist(f, w, h, a) { for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) { const v = (wav(x * 5 + (wav(y * 3) * 40 | 0)) + wav(y * 7 + x * 2) + wav(x * 3 - y * 4)) * 5; f[o] = PAPER[0] + v; f[o + 1] = PAPER[1] + v; f[o + 2] = PAPER[2] + v; f[o + 3] = a; } return f; }
mapScan.mist = mist;
mapScan.Q = Q; mapScan.PAPER = PAPER; mapScan.tint = TINT;

const grow = (m, k, x0, y0, x1, y1) => { const b = m[k]; if (!b) m[k] = [x0, y0, x1, y1]; else { b[0] = Math.min(b[0], x0); b[1] = Math.min(b[1], y0); b[2] = Math.max(b[2], x1); b[3] = Math.max(b[3], y1); } };

// Ce que le héros a vu depuis la dernière fois rejoint la file, la dalle la plus proche de lui en premier.
mapScan.sync = (s, m, hx = 0, hy = 0) => {
  if (s.grid) { m.grid.edits = s.grid.edits; m.grid.ways = s.grid.ways; m.grid.cut = s.grid.cut; if (m.winter !== s.grid.winter) { m.winter = s.grid.winter; m.grid = Object.assign(createChunkCache(m.seed, 64), { edits: s.grid.edits, ways: s.grid.ways, cut: s.grid.cut }); m.seen.fill(0); m.blk.clear(); m.todo.length = 0; m.seenVer++; } m.grid.winter = s.grid.winter; }
  const due = new Set(m.todo.map((q) => q.k)); let n = 0;
  const add = (fx, fy) => { const i = fy * m.w + fx; if (fx < 0 || fy < 0 || fx >= m.w || fy >= m.h || m.seen[i]) return; m.seen[i] = 1; n++; m.fog[i * 4 + 3] = 0; grow(m, 'box', fx, fy, fx + 1, fy + 1); grow(m, 'span', fx, fy, fx + 1, fy + 1); const cx = fx >> 3, cy = fy >> 3, k = cy * 4096 + cx; if (!due.has(k)) { due.add(k); const dx = m.x0 + cx * 32 + 16 - hx, dy = m.y0 + cy * 32 + 16 - hy; m.todo.push({ k, d: dx * dx + dy * dy }); } };
  const ox = (-256 - m.x0) / Q, oy = (-256 - m.y0) / Q; for (let i = 0; i < s.fog.length; i++) { const v = s.fog[i]; if (v) for (let b = 0; b < 8; b++) if (v & (1 << b)) { const p = i * 8 + b; add(ox + (p & 127), oy + (p >> 7)); } }
  farFog.each(s, (tx, ty, d) => { const a = (tx * 64 - m.x0) / Q, c = (ty * 64 - m.y0) / Q; for (let i = 0; i < 32; i++) if (d[i]) for (let b = 0; b < 8; b++) if (d[i] & (1 << b)) { const p = i * 8 + b; add(a + (p & 15), c + (p >> 4)); } });
  if (n) { m.todo.sort((a, b) => b.d - a.d); m.ver++; m.seenVer++; } // la plus proche au bout : on dépile par la fin
  return n;
};

const RGB = [0, 0, 0];
function chunk(m, k) {
  const cx = k & 4095, cy = k >> 12, X = cx * CH, Y = cy * CH, seed = m.seed;
  for (let fy = Y; fy < Y + CH; fy++) for (let fx = X; fx < X + CH; fx++) {
    const i = fy * m.w + fx; if (m.seen[i] !== 1) continue; m.seen[i] = 2;
    const x = m.x0 + fx * Q, y = m.y0 + fy * Q, o = i * 4; let r = 0, g = 0, b = 0;
    for (let q = 0; q < 4; q++) { cellColor(getCell(m.grid, x + (q & 1) * 2, y + (q >> 1) * 2), RGB); r += RGB[0]; g += RGB[1]; b += RGB[2]; }
    m.land[o] = r >> 2; m.land[o + 1] = g >> 2; m.land[o + 2] = b >> 2; m.land[o + 3] = 255;
    if (zoneAt.sea(seed, x + 2, y + 2)) { m.node[i] = 255; continue; }
    const c = subZoneAt.both(seed, x + 2, y + 2, 0), z = c & 255, sub = c >> 8, id = zoneGraph.node(z, sub & 7, sub >> 7); m.node[i] = id + 1;
    const bk = id << 16 | (fy >> 4) << 8 | fx >> 4; m.blk.set(bk, (m.blk.get(bk) | 0) + 1);
  }
  for (let fy = Y - 1; fy <= Y + CH; fy++) for (let fx = X - 1; fx <= X + CH; fx++) edge(m, fx, fy); // les bords des dalles voisines aussi : la frontière ne s'y coupe pas
  grow(m, 'box', Math.max(0, X - 1), Math.max(0, Y - 1), Math.min(m.w, X + CH + 1), Math.min(m.h, Y + CH + 1));
}
const zoneOf = (v) => (v === 0 || v === 255 ? 0 : v <= 20 ? ((v - 1) >> 2) + 1 : 6 + ((v - 21) >> 1)); // 1..5 l'île, 6..10 les anneaux d'en face
function edge(m, fx, fy) {
  if (fx < 0 || fy < 0 || fx >= m.w || fy >= m.h) return; const i = fy * m.w + fx, a = m.node[i], z = zoneOf(a), o = i * 4; if (!z) { m.tint[o + 3] = 0; return; }
  let line = false; for (const j of [fx + 1 < m.w ? i + 1 : i, fy + 1 < m.h ? i + m.w : i]) { const q = zoneOf(m.node[j]); if (q && q !== z) line = true; }
  const c = TINT[z > 5 ? z - 5 : z], k = line ? 0.5 : 1; m.tint[o] = c[0] * k; m.tint[o + 1] = c[1] * k; m.tint[o + 2] = c[2] * k; m.tint[o + 3] = line ? 150 : 54;
}

// Une part de travail. now : l'horloge (performance.now, ou un faux temps dans un test). Rend vrai s'il en reste.
mapScan.step = (s, m, ms = 8, now = () => performance.now()) => {
  if (!m.todo.length) return false; const t0 = now();
  do { chunk(m, m.todo.pop().k); } while (m.todo.length && now() - t0 < ms);
  m.ver++; return m.todo.length > 0;
};
function spotIn(m, b, lo, hi) { // dans ce carré, la case vue de ce pays la plus proche du milieu de ce qu'il en a vu : un signe ne se pose ni sur le vélin vierge ni chez le voisin
  const X = (b & 255) << 4, Y = (b >> 8) << 4, L = []; let ax = 0, ay = 0, bd = 1e12, c = null; for (let y = Y; y < Y + 16 && y < m.h; y++) for (let x = X; x < X + 16 && x < m.w; x++) { const v = m.node[y * m.w + x]; if (v === 0 || v === 255 || v <= lo || v > hi) continue; L.push([x, y]); ax += x; ay += y; }
  ax /= L.length; ay /= L.length; for (const q of L) { const d = (q[0] - ax) ** 2 + (q[1] - ay) ** 2; if (d < bd) { bd = d; c = q; } } return c && { x: m.x0 + c[0] * Q + 2, y: m.y0 + c[1] * Q + 2 };
}
function best(m, lo, hi, hx, hy) { // gardé tant que rien de neuf n'est dessiné : la carte le redemande à chaque image quand on la fait glisser
  if (m.memoVer !== m.ver) { m.memoVer = m.ver; m.memo.clear(); } const key = `${lo} ${hi} ${hx} ${hy}`; let r = m.memo.get(key); if (r !== undefined) return r;
  const B = new Map(); let n = 0, top = 0, bd = 1e12; r = null;
  for (const [k, c] of m.blk) { const id = k >> 16; if (id < lo || id >= hi) continue; const b = k & 65535, v = (B.get(b) | 0) + c; B.set(b, v); n += c; if (v > top) top = v; }
  for (const [b, v] of B) { if (v < top * 0.6) continue; const x = m.x0 + (b & 255) * 64 + 32, y = m.y0 + (b >> 8) * 64 + 32, d = (x - hx) ** 2 + (y - hy) ** 2; if (d < bd) { bd = d; r = { n: 0, x, y, b }; } }
  if (r) Object.assign(r, spotIn(m, r.b, lo, hi), { n }); m.memo.set(key, r); return r;
}
const SHORE = new Map();
mapScan.coast = (seed) => { // du large vers la terre, un point tous les 5 degrés
  let L = SHORE.get(seed); if (L) return L; const P = pvpOf(seed), ring = (cx, cy, r1) => { const O = []; for (let k = 0; k < 72; k++) { const a = k / 36 * Math.PI, c = Math.cos(a), d = Math.sin(a); let r = r1; while (r > 40 && zoneAt.sea(seed, Math.round(cx + c * r), Math.round(cy + d * r))) r -= 6; O.push([cx + c * r, cy + d * r]); } return O; };
  if (SHORE.size > 8) SHORE.clear(); SHORE.set(seed, L = [ring(0, 0, 520), ring(P.cx, P.cy, P.r + 40)]); return L;
};
mapScan.near = (m, z, pv = 0, hx = 0, hy = 0) => { const i = pv ? 20 + (z - 1) * 2 : (z - 1) * 4; return best(m, i, pv ? i + 2 : i + 4, hx, hy); };
mapScan.sub = (m, id, hx = 0, hy = 0) => best(m, id, id + 1, hx, hy);
mapScan.at = (m, x, y) => { const fx = Math.floor((x - m.x0) / Q), fy = Math.floor((y - m.y0) / Q), v = fx < 0 || fy < 0 || fx >= m.w || fy >= m.h ? 0 : m.node[fy * m.w + fx]; return v === 0 || v === 255 ? -1 : v - 1; };
