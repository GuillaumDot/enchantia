// www/src/court_geo.js — L'arrière-cour en volume (pur, 0 DOM/Three/aléa) : plessis tressé, planches de légumes qui lèvent, claies, bûcher, poulailler. Repère : x le long
// de la maison, z vers la rue, en mètres, origine au milieu de la première rangée ; y(x, z) suit le terrain. Mêmes attributs que les bâtiments (frame_geo.js).
//   courtGeo(G, C, y, seed)   C : backyard.courtOfWork
import { bar } from './frame_geo.js';
import { pileGeo } from './yard_geo.js';

const WOOD = [0.1, 0.066, 0.038], WITHY = [0.125, 0.09, 0.055], EARTH = [0.05, 0.034, 0.022], PLANK = [0.15, 0.115, 0.075], HIDE = [0.17, 0.11, 0.07], FISH = [0.19, 0.2, 0.2], STRAW = [0.24, 0.18, 0.09];
const LEAF = [[0.05, 0.115, 0.035], [0.075, 0.14, 0.05], [0.045, 0.09, 0.05]], W = 2, P = 1; // atlas : bois, planche
const h01 = (i, k) => { let h = Math.imul(i + 11, 73856093) ^ Math.imul(k + 7, 19349663); h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };

function wattle(G, x0, z0, x1, z1, y, s) { // piquets tous les 60 cm, trois brins tressés
  const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / 0.6)), at = (i) => { const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; return [x, y(x, z), z]; }, nx = -(z1 - z0) / l * 0.035, nz = (x1 - x0) / l * 0.035;
  for (let i = 0; i <= n; i++) { const p = at(i), h = 0.4 + 0.07 * h01(i + s, 1); bar(G, [p[0], p[1] - 0.05, p[2]], [p[0] + 0.03 * (h01(i + s, 2) - 0.5), p[1] + h, p[2]], 0.05, 0.05, WOOD, W, h01(i + s, 3)); }
  for (let r = 0; r < 3; r++) for (let i = 0; i < n; i++) { const a = at(i), b = at(i + 1), e = (i + r) & 1 ? 1 : -1, h = 0.09 + r * 0.115; bar(G, [a[0] + nx * e, a[1] + h, a[2] + nz * e], [b[0] - nx * e, b[1] + h + 0.02 * (h01(i + r * 9 + s, 4) - 0.5), b[2] - nz * e], 0.035, 0.095, WITHY, W, h01(i + r * 7 + s, 5)); }
}
function plant(G, x, y, z, g, kind, i) { // trois feuilles croisées, plus hautes et plus larges avec le temps
  const c = LEAF[kind], r = (kind === 1 ? 0.07 : 0.15) * (0.4 + 0.6 * g), h = (kind === 1 ? 0.42 : 0.2) * (0.25 + 0.75 * g); for (let k = 0; k < 3; k++) { const a = (k / 3 + h01(i, 6)) * 6.283, dx = Math.cos(a) * r, dz = Math.sin(a) * r; bar(G, [x, y, z], [x + dx, y + h, z + dz], r * 1.3 + 0.03, 0.02, c, 0, h01(i + k, 7)); }
}
function bed(G, x, z, y, g, s, w = 1.6) { // une planche de terre levée ; deux rangs de cinq
  const h = y(x, z); bar(G, [x - w / 2, h + 0.03, z], [x + w / 2, h + 0.03, z], 1.35, 0.2, EARTH, 0, 0.4 + 0.3 * h01(s, 1)); bar(G, [x - w / 2 + 0.1, h + 0.1, z], [x + w / 2 - 0.1, h + 0.1, z], 1.05, 0.16, EARTH, 0, 0.5); if (g <= 0) return;
  const kind = (s >>> 0) % 3; for (let r = 0; r < 2; r++) for (let i = 0; i < 5; i++) plant(G, x - w / 2 + 0.24 + i * (w - 0.48) / 4, h + 0.17, z - 0.27 + r * 0.54 + 0.05 * (h01(i + s, 2) - 0.5), g * (0.8 + 0.2 * h01(i + r * 5 + s, 3)), kind, i + r * 5 + s);
}
function coop(G, x, z, y, s) { // le poulailler sur ses quatre pieds, son échelle, sa pente de planches
  const h = y(x, z), a = 0.62, b = 0.5; for (const i of [-1, 1]) for (const j of [-1, 1]) bar(G, [x + i * a, h - 0.05, z + j * b], [x + i * a, h + (j > 0 ? 1.15 : 0.95), z + j * b], 0.09, 0.09, WOOD, W, 0.5);
  bar(G, [x - a - 0.05, h + 0.42, z], [x + a + 0.05, h + 0.42, z], b * 2, 0.06, PLANK, P, 0.4); for (let r = 0; r < 3; r++) { const t = h + 0.52 + r * 0.17; bar(G, [x - a, t, z - b], [x + a, t, z - b], 0.035, 0.16, PLANK, P, h01(r + s, 1)); for (const i of [-1, 1]) bar(G, [x + i * a, t, z - b], [x + i * a, t, z + b], 0.035, 0.16, PLANK, P, h01(r + s, 2)); if (r !== 1) bar(G, [x - a, t, z + b], [x + a, t, z + b], 0.035, 0.16, PLANK, P, h01(r + s, 3)); else bar(G, [x - a, t, z + b], [x + a * 0.2, t, z + b], 0.035, 0.16, PLANK, P, h01(r + s, 3)); }
  for (let i = 0; i < 6; i++) bar(G, [x - a - 0.16 + i * 0.3, h + 1.2, z + b + 0.16], [x - a - 0.16 + i * 0.3, h + 0.96, z - b - 0.16], 0.29, 0.035, PLANK, P, h01(i + s, 4)); bar(G, [x + a * 0.55, h, z + b + 0.7], [x + a * 0.55, h + 0.45, z + b], 0.2, 0.03, PLANK, P, 0.6); bar(G, [x - 0.3, h + 0.47, z], [x + 0.3, h + 0.47, z], 0.5, 0.06, STRAW, 0, 0.5);
}
function lean(G, x, z, y, s, n) { // l'appentis : quatre poteaux, un toit qui penche, les bûches dessous
  const h = y(x, z), a = 0.92, b = 0.62; for (const i of [-1, 1]) for (const j of [-1, 1]) bar(G, [x + i * a, h - 0.05, z + j * b], [x + i * a, h + (j > 0 ? 1.75 : 1.4), z + j * b], 0.1, 0.1, WOOD, W, 0.5); for (let i = 0; i < 7; i++) bar(G, [x - a - 0.1 + i * 0.34, h + 1.82, z + b + 0.2], [x - a - 0.1 + i * 0.34, h + 1.4, z - b - 0.2], 0.33, 0.04, PLANK, P, h01(i + s, 4)); pileGeo(G, 'wood', n, x, z, h, s);
}
function rack(G, x, z, y, g, s, col) { // deux chevalets, une perche, ce qui sèche
  const h = y(x, z); for (const e of [-0.8, 0.8]) for (const q of [-1, 1]) bar(G, [x + e, h - 0.04, z + q * 0.4], [x + e, h + 1.32, z - q * 0.06], 0.06, 0.06, WOOD, W, 0.4); bar(G, [x - 0.98, h + 1.27, z], [x + 0.98, h + 1.27, z], 0.055, 0.055, WITHY, W, 0.6);
  const n = Math.round(6 * g); for (let i = 0; i < n; i++) { const q = x - 0.68 + i * 0.27, l = 0.42 + 0.2 * h01(i + s, 2); bar(G, [q, h + 1.27, z], [q, h + 1.27 - l, z + 0.02], 0.17, 0.025, col, 0, h01(i + s, 3)); }
}
export function courtGeo(G, C, y, seed = 0) {
  const w = C.w, z0 = 1, z1 = -(C.rows * 2 - 1), s = seed & 1023, m = 0.12; wattle(G, -w + m, z0, -w + m, z1 + m, y, s); wattle(G, -w + m, z1 + m, w - m, z1 + m, y, s + 40); wattle(G, w - m, z1 + m, w - m, z0, y, s + 80); if (C.stage < 2) return G;
  for (const [, , lx, k] of C.cells) {
    const x = lx * 2, z = -k * 2, i = lx * 31 + k * 17 + s, end = lx === (w - 1) / 2 && k === C.rows - 1; if (end) { if (C.stage >= 3) { if (C.kind === 'garden') coop(G, x, z, y, i); else lean(G, x, z, y, i, C.kind === 'wood' ? 8 + Math.round(14 * C.grow) : 6); } continue; }
    if (lx === 0) continue; // l'allée, de la maison au fond
    if (C.kind === 'garden' || k === 0) bed(G, x, z, y, C.grow, i); else if (C.kind === 'rack') { if (C.stage >= 3) rack(G, x, z, y, C.grow, i, (seed & 1) ? HIDE : FISH); } else if (C.stage >= 3) pileGeo(G, 'wood', 6 + Math.round(16 * C.grow), x, z, y(x, z), i & 255);
  } return G;
}
