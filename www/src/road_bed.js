// www/src/road_bed.js — L'assiette des chemins (pur : appelé par relief.js) : une vraie route est terrassée. Sur toute la largeur de la
// chaussée, le sol prend la hauteur du fil du chemin, lissée sur quelques cases (plus de dévers où l'attelage penche, plus de ressauts où
// il peine) ; de part et d'autre, un talus rejoint le pays, en déblai du côté de la montagne, en remblai du côté de la vallée. Rien ne
// bouge dans les bourgs (déjà de niveau) ni dans l'eau (le pont garde ses culées). Rien n'est sauvé : tout vient de la graine.
import { ROADS } from './settlement.js';
import { PATHS } from './cart_road.js';
import { SITES } from './settle_sites.js';
import { OUTER } from './settle_strait.js';
import { ROADW, roadWidth } from './road_width.js';

export const BED = Object.freeze({ flat: 0.6, bank: 3.2, trail: 2, win: 5, tall: 2.4, ramp: 1.1, reach: 26 }); // cases : plat gardé au-delà du bord, largeur du talus (route, sentier), demi-fenêtre du profil en long ; tall : hauteur (m) au-delà de laquelle le talus s'élargit, jusqu'au double ; ramp : montée au plus par case (m, soit 55 %) ; reach : longueur d'une rampe taillée dans le versant
const X = [], Y = [], HALF = [], BANK = [], FIRST = [], LAST = [], IDX = new Map(), B = 16, key = (a, b) => (a + 2048) * 4096 + b + 2048;
const sm = (a, b, t) => { const k = t <= a ? 0 : t >= b ? 1 : (t - a) / (b - a); return k * k * (3 - 2 * k); };
function lay(cells, w, bank) {
  const i0 = X.length, n = cells.length >> 1, m = Math.ceil(w / 2 + BED.flat + bank * 2);
  for (let k = 0; k < n; k++) {
    const x = cells[k * 2], y = cells[k * 2 + 1], i = X.length; X.push(x); Y.push(y); HALF.push(w / 2 + BED.flat); BANK.push(bank); FIRST.push(i0); LAST.push(i0 + n - 1);
    for (let b = (y - m) >> 4; b <= (y + m) >> 4; b++) for (let a = (x - m) >> 4; a <= (x + m) >> 4; a++) { const q = key(a, b); (IDX.get(q) || IDX.set(q, []).get(q)).push(i); }
  }
}
ROADS.forEach((r, i) => lay(PATHS[i], roadWidth(r), BED.bank)); [...SITES, ...OUTER.places].forEach((t) => { if (t.path) lay(t.path, ROADW.trail, BED.trail); }); OUTER.paths.forEach((r) => lay(r.cells, ROADW.trail, BED.trail)); // et les sentiers de l'île PvP

// Hauteur de la chaussée au point i du fil : moyenne des sols nus de ses voisins, plus lourde au centre. mem : cache d'un monde ;
// bare(x, y) : { h, wet, flat }, le sol sans chemin (relief.js). La fenêtre se resserre à l'entrée d'un replat : pas de marche à la porte.
// Près d'une rive, toute la largeur descend avec elle (bare.cap : hauteur permise au fil) : la route longe l'eau de plain-pied, ni penchée ni en surplomb.
const capOf = (mem, i, bare) => { let v = mem.cap[i]; if (v !== v) v = mem.cap[i] = bare.cap ? bare.cap(X[i], Y[i], HALF[i]) : 1e9; return v; };
function level(mem, i, bare) { // une rampe : d'un pont ou d'un creux, la chaussée monte au plus de ramp par case, en tranchée dans le versant (paroi de gorge, butte au bord de l'eau)
  let v = mem[i]; if (v === v) return v; v = base(mem.raw, mem, i, bare); if (v > 1e8 || bare(X[i], Y[i]).flat) return (mem[i] = v);
  let lo = -1e9; for (const s of [-1, 1]) for (let j = 1; j <= BED.reach; j++) { const k = i + s * j; if (k < FIRST[i] || k > LAST[i]) break; const u = base(mem.raw, mem, k, bare); if (u > 1e8) { lo = Math.max(lo, bare(X[k], Y[k]).l + 0.3 - BED.ramp * j); break; } if (u + BED.ramp * j < v) v = u + BED.ramp * j; } // jusqu'au prochain pont, qu'elle aborde à son niveau
  return (mem[i] = Math.max(v, lo));
}
function base(raw, mem, i, bare) {
  let v = raw[i]; if (v === v) return v; let g = bare(X[i], Y[i]), h = 0, w = 0; if (g.wet) return (raw[i] = 1e9); if (g.flat) return (raw[i] = g.h);
  const a = FIRST[i], b = LAST[i], h0 = g.h, top = capOf(mem, i, bare); let R = BED.win, n = 0; const H = level.H;
  for (let j = 1; j <= R; j++) for (const k of [i - j, i + j]) { if (k < a || k > b) { H[n++] = NaN; continue; } g = bare(X[k], Y[k]); if (g.wet) { H[n++] = NaN; continue; } if (g.flat && j < R) R = j; const u = g.h, fl = g.flat; H[n++] = fl ? u : Math.min(u, capOf(mem, k, bare)); }
  h = Math.min(h0, top) * (R + 1); w = R + 1; for (let j = 1; j <= R; j++) for (const u of [H[j * 2 - 2], H[j * 2 - 1]]) if (u === u) { h += u * (R + 1 - j); w += R + 1 - j; } // une case en eau ne compte pas
  return (raw[i] = Math.min(h / w, top + 0.25));
}
level.H = new Float64Array(BED.win * 2);
const O = { t: 0, h: 0 };
// Case (x, y) : O.t = part du terrassement (1 sur la chaussée, 0 hors du talus), O.h = hauteur de la chaussée la plus proche ; null au loin.
export function bedAt(mem, x, y, bare, h0) { // h0 : sol nu de la case (un remblai haut prend un talus plus large : pente douce, pas un mur)
  const L = IDX.get(key(x >> 4, y >> 4)); if (!L) return null; let t = 0, h = 0, w = 0;
  for (const i of L) {
    const d = Math.hypot(x - X[i], y - Y[i]); if (d >= HALF[i] + BANK[i] * (h0 === undefined ? 1 : 2)) continue;
    const v = level(mem, i, bare); if (v > 1e8) continue; const lim = HALF[i] + BANK[i] * (h0 === undefined ? 1 : Math.max(1, Math.min(2, Math.abs(v - h0) / BED.tall))); if (d >= lim) continue; const f = 1 - sm(HALF[i], lim, d), q = f / (0.2 + d * d * d * d); if (f > t) t = f; h += v * q; w += q;
  }
  if (!(w > 0)) return null; O.t = t; O.h = h / w; return O;
}
bedAt.memo = () => { const m = new Float32Array(X.length).fill(NaN); m.cap = new Float32Array(X.length).fill(NaN); m.raw = new Float32Array(X.length).fill(NaN); return m; }; // à neuf pour chaque monde (relief.js)
