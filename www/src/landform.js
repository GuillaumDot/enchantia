// www/src/landform.js — Les reliefs qu'un nom ou une frontière promet (pur ; tout vient de la graine) : ajoutés au sol du pays par relief.js,
// jamais à l'élévation de land.js (le terrain, l'eau et les biomes ne bougent pas).
//   butte    Bourg de Colline (Z1) : Brumeval au sommet, trois gradins jusqu'au pays d'alentour
//   crête    le long d'une frontière de zone, de part et d'autre de la route qui la passe : le col est la chaussée (OUTER.passes, settle_master.js)
//   cratère  Caldeira Volcanique (Z5) : une couronne autour du monument ; tertre : la butte où s'ouvre la crypte (Catacombes Royales)
//   lift(seed, x, y)   mètres ajoutés à la case (0 presque partout) ; rien dans l'eau ni sur une berge, rien sur une chaussée ni contre une maison
//   lift.forms()       [{ k, x, y, r }] : ce qui est posé dans ce monde
import { zoneRaw, vnoise, elev } from './land.js';
import { fleuveAt } from './fleuve.js';
import { SETTLEMENTS, ROADS } from './settlement.js';
import { OUTER } from './settle_strait.js';
import { cellAt, hf, TC } from './settle_grid.js';
import { variantOf } from './zone_canon.js';

export const FORM = Object.freeze({ butte: 9.5, crest: 8, side: 6, long: 26, bowl: 9, mound: 5, pit: 4.2, zone: 105 }); // m : hauteur de la butte, d'une crête sur la Route Royale, ailleurs ; cases de crête de chaque côté ; m : couronne, tertre, carrière ; cases par anneau (land.js RING)
const sm = (a, b, t) => { const k = t <= a ? 0 : t >= b ? 1 : (t - a) / (b - a); return k * k * (3 - 2 * k); };
const T = 32, H = 32, IDX = new Array(H * 2 * H * 2), F = {};
let L = null;

const BUILD = {
  butte(f, x, y, d, n) { const q = d + (n - 0.5) * 9, r = f.top; return f.up * (1 - 0.34 * sm(r, r + 7, q) - 0.33 * sm(r + 13, r + 20, q) - 0.33 * sm(r + 26, r + 35, q)); }, // sommet plat, deux terrasses, pied
  crest(f, x, y, d, n, S) { // deux épaules en travers de la route, puis la crête suit la ligne de frontière et s'éteint au bout
    const u = Math.abs((x - f.x) * f.dx + (y - f.y) * f.dy), v = Math.abs((y - f.y) * f.dx - (x - f.x) * f.dy), z = Math.abs((zoneRaw(hf.seed, x, y) - f.a - 0.5) * FORM.zone);
    return (f.royal ? FORM.crest : FORM.side) * (0.8 + n * 0.45) * Math.max((1 - sm(3, 12, u)) * (1 - sm(10, 22, v)), (1 - sm(2, 13, z)) * (1 - sm(FORM.long - 12, FORM.long + 4, d))) * sm(1.4, 5.5, S.road);
  },
  bowl(f, x, y, d, n, S) { const q = d + (n - 0.5) * 5; return FORM.bowl * (0.8 + n * 0.4) * sm(14, 21, q) * (1 - sm(23, 37, q)) * sm(2.4, 7, S.road); },
  pit(f, x, y, d, n, S) { const b = Math.abs(Math.atan2(Math.sin(Math.atan2(y - f.y, x - f.x) - f.face), Math.cos(Math.atan2(y - f.y, x - f.x) - f.face))); return FORM.pit * (0.85 + n * 0.3) * sm(3.2, 6.6, d) * (1 - sm(9, 17, d)) * sm(0.6, 1.2, b) * sm(1.2, 4, S.road); },
  mound(f, x, y, d) { return FORM.mound * (1 - sm(4, 10.5, d)); }
};
const RIM = [1, 0.7, 0, -0.7, -1, -0.7, 0, 0.7]; // une route qui longe l'eau reste à son niveau, comme celle qui la passe
function rise(t) { // hauteur de la butte : celle voulue, sauf si l'eau passe trop près des portes pour qu'une route y monte (road_bed.js : 1,1 m par case)
  const high = (g) => { const m = Math.max(0, g.lo - 0.2), p = Math.max(0, g.lo - 0.6); return 15 * m + 34 * p * p; }, h0 = high(elev.at(hf.seed, t.x, t.y, 1)); let up = FORM.butte; // grandes formes du pays (relief.js)
  for (const r of ROADS) if (r.a === t.key || r.b === t.key) { const c = r.cells, n = c.length >> 1; let from = 0; for (let i = 0; i < n; i++) { const k = (r.a === t.key ? i : n - 1 - i) * 2, x = c[k], y = c[k + 1]; if (Math.hypot(x - t.x, y - t.y) < t.r + 6) { from = i; continue; } if (i - from > 40) break; let e = elev.at(hf.seed, x, y, 1), q = fleuveAt(hf.seed, x, y, F), w = e.rv || e.e < 0.2 || q.d < q.w + 5; for (let j = 0; j < 8 && !w; j++) { e = elev.at(hf.seed, x + RIM[j] * 6, y + RIM[(j + 2) & 7] * 6, 1); w = e.rv || e.e < 0.2; } if (w) { up = Math.min(up, high(e) + (i - from) * 0.95 - h0); break; } } }
  return Math.max(3, up);
}
function forms() {
  if (L) return L; L = []; const add = (k, x, y, r, o) => { const f = { k, x: Math.round(x), y: Math.round(y), r, h: null, ...o }, i = L.push(f) - 1; for (let j = (f.y - r) >> 5; j <= (f.y + r) >> 5; j++) for (let q = (f.x - r) >> 5; q <= (f.x + r) >> 5; q++) if (j >= -H && j < H && q >= -H && q < H) { const c = (j + H) * H * 2 + q + H; (IDX[c] || (IDX[c] = [])).push(i); } };
  const b = SETTLEMENTS[0]; if (variantOf(hf.seed, 1) === 1) { const top = b.r + (b.flat ?? 7) + 2; add('butte', b.x, b.y, top + 42, { top, up: rise(b) }); }
  for (const p of OUTER.passes || []) add('crest', p.x, p.y, FORM.long + 5, { a: p.a, royal: p.royal, dx: p.dx, dy: p.dy });
  for (const t of OUTER.places) { if (t.bowl) add('bowl', t.x, t.y, 41, {}); if (t.pit) add('pit', t.x, t.y, 18, { face: t.face }); if (t.mound) add('mound', t.mound[0], t.mound[1], 12, {}); }
  return L;
}

// Distance (en cases, chanfrein 1 / 1,4) de chaque case du carré à la plus proche case qui vaut 1 dans M.
function away(M, n) {
  const D = new Float32Array(n * n); for (let i = 0; i < D.length; i++) D[i] = M[i] ? 0 : 99; const q = (i, j, v) => { if (j >= 0 && j < D.length && D[j] + v < D[i]) D[i] = D[j] + v; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; if (x) { q(i, i - 1, 1); q(i, i - n - 1, 1.41); } q(i, i - n, 1); if (x < n - 1) q(i, i - n + 1, 1.41); }
  for (let y = n - 1; y >= 0; y--) for (let x = n - 1; x >= 0; x--) { const i = y * n + x; if (x < n - 1) { q(i, i + 1, 1); q(i, i + n + 1, 1.41); } q(i, i + n, 1); if (x) q(i, i + n - 1, 1.41); }
  return D;
}
function build(f) { // les hauteurs d'une forme, calculées une fois, à sa première lecture
  const n = f.r * 2 + 1, x0 = f.x - f.r, y0 = f.y - f.r, W = new Uint8Array(n * n), R = new Uint8Array(n * n), B = new Uint8Array(n * n), h = new Float32Array(n * n), S = { road: 99 };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = x0 + i, y = y0 + j, g = elev.at(hf.seed, x, y), c = cellAt(x, y), k = j * n + i; if (g.e < 0.21 || g.rv) W[k] = 1; else { const q = fleuveAt(hf.seed, x, y, F); if (q.d < q.w + 1) W[k] = 1; } if (c >= TC.ROAD) R[k] = 1; else if (c >= TC.TOWN) B[k] = 1; }
  const dw = away(W, n), dr = away(R, n), db = away(B, n), soft = f.k === 'butte' ? 16 : 7; f.top0 = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, x = x0 + i, y = y0 + j, d = Math.hypot(x - f.x, y - f.y); if (d > f.r || dw[k] < 1.5) continue; S.road = dr[k];
    let v = BUILD[f.k](f, x, y, d, vnoise(x, y, 9, hf.seed ^ 0x1f0a), S) * sm(1.5, soft, dw[k]); if (f.k === 'crest') v *= sm(1, 4.5, db[k]); if (v > 0.02) { h[k] = v; if (v > f.top0) f.top0 = v; }
  }
  f.h = h; return h;
}
export function lift(seed, x, y) {
  if (seed !== hf.seed || !(L || forms())) return 0; const j = (y >> 5) + H, i = (x >> 5) + H; if (i < 0 || j < 0 || i >= H * 2 || j >= H * 2) return 0; const l = IDX[j * H * 2 + i]; if (!l) return 0; let v = 0;
  for (const k of l) { const f = L[k], a = x - f.x + f.r, b = y - f.y + f.r, n = f.r * 2 + 1; if (a < 0 || b < 0 || a >= n || b >= n) continue; const q = (f.h || build(f))[b * n + a]; if (q > v) v = q; }
  return v;
}
lift.forms = forms;
lift.rocky = (x, y) => { const l = IDX[((y >> 5) + H) * H * 2 + (x >> 5) + H]; return !!l && l.some((k) => L[k].k !== 'butte' && L[k].k !== 'mound'); }; // forme de roche nue, à lire après lift()
