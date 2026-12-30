// www/src/plots.js — Où un bourg peut bâtir (pur, 0 DOM/Three/aléa) : une parcelle nue le long d'une rue ou d'un chemin, d'aplomb, la porte tournée vers le
// passage, avec un pas de libre tout autour. Rien n'est effacé pour faire de la place : ni arbre, ni champ, ni jardin, ni meuble. La plus proche du cœur
// du bourg l'emporte : la ville pousse le long de ses rues, comme une vraie. Retourne un plan pour works.openWork.
import { getCell } from './grid.js';
import { heightAt } from './relief.js';
import { townCell, TC, SETTLEMENTS } from './settlement.js';
import { townSolid } from './town_solid.js';
import { roomAt, roomByOut } from './interiors.js';
import { cellsOf, modelFor } from './room_fit.js';
import { thingAt } from './thing_at.js';
import { frameOf } from './frame.js';
import { workAt, DIR4 } from './works.js';

export const PLOT = Object.freeze({ out: 18, rise: 0.8, step: 3, yard: 2, wide: 14 }); // yard : rangées libres derrière, si l'on peut ; wide : cases de plus qu'on accepte de s'éloigner pour cela ; cases au-delà du bourg ; dénivelé toléré sous la maison (m) ; de la rue au milieu de la première rangée
const OCC = 1 << 20, WAYB = 1 << 22;
const bare = (s, x, y) => { // une case où l'on peut bâtir (les fourrés se débroussaillent, pas les arbres)
  const v = getCell(s.grid, x, y), f = v & 15; if (v & (OCC | WAYB) || ((v >> 10) & 3) > 1 || !(f === 0 || f === 1 || f === 7) || getCell.sidx(v) || (v >> 4) & 7) return false;
  return townCell(x, y) <= TC.TOWN && !townSolid(x, y) && !roomAt(x, y) && !workAt(s, x, y) && !(plotFits.no && plotFits.no(s, x, y));
};
const open = (s, x, y) => { const v = getCell(s.grid, x, y); return !(v & OCC) && (v & 15) !== 4 && !roomAt(x, y) && !roomByOut(x, y) && !workAt(s, x, y); }; // le pas laissé libre autour, jamais devant la porte d'un voisin
// La parcelle w x p dont le milieu de la première rangée est (x, y), tournée vers d : tient-elle là ? why : ce qui l'en empêche.
export function plotFits(s, x, y, r, w = 3, p = 3) {
  const d = DIR4[r], C = cellsOf(x, y, d, w, p); let lo = 1e9, hi = -1e9;
  for (const [a, b] of C) { if (!bare(s, a, b)) return { ok: false, why: 'taken', x: a, y: b }; const h = heightAt(s.grid, a, b); lo = Math.min(lo, h); hi = Math.max(hi, h); if (hi - lo > PLOT.rise) return { ok: false, why: 'steep', x: a, y: b }; }
  const S = new Set(C.map((c) => c[0] + ',' + c[1])); for (const [a, b] of C) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!S.has((a + i) + ',' + (b + j)) && !open(s, a + i, b + j)) return { ok: false, why: 'tight', x: a + i, y: b + j };
  return { ok: true };
}
plotFits.bare = bare; plotFits.no = null; // la cour des réserves (town_yard.js)
// Le plan de la maison qu'on y ferait : le modèle du pays, à la taille de la parcelle.
export function housePlan(s, x, y, r, w, p, tid, ty = 'house') {
  const T = SETTLEMENTS[tid], d = DIR4[r], k = modelFor.block('', x, y, Math.atan2(d[0], d[1]), ty, (T && thingAt.WOODY[T.style]) || '').k; return frameOf(k, w, p, 0) ? { x, y, r, w, p, c: 0, k, ty, t: tid } : null;
}
// plotFor.lane : ce que fait un bourg à qui il n'en reste pas (lanes.js).
// La meilleure parcelle du bourg tid pour une maison de w x p (à défaut 3 x 3), ou null. ok(x, y) : filtre de l'appelant.
export function plotFor(s, tid, w = 3, p = 3, ok = null) {
  const T = SETTLEMENTS[tid]; if (!T || !(T.r > 0)) return null; if (plotFits.no) plotFits.no(s, 0, 0, tid); const R = T.r + PLOT.out, L = [], cx = Math.round(T.x), cy = Math.round(T.y);
  for (let y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++) { const q = (x - T.x) ** 2 + (y - T.y) ** 2; if (q < R * R && getCell(s.grid, x, y) & WAYB && ((getCell(s.grid, x, y) >> 10) & 3) !== 3) L.push([q, x, y]); }
  L.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  let alt = null, end = 1e9; const back = (x, y, d, w, p) => { for (let k = 0; k < PLOT.yard; k++) for (let i = -((w - 1) >> 1); i <= (w - 1) >> 1; i++) if (!bare(s, x + i * d[1] + (1 - p - k) * d[0], y - i * d[0] + (1 - p - k) * d[1])) return false; return true; }; // de quoi faire une arrière-cour (backyard.js)
  for (const [q, x, y] of L) { if (q > end) break; for (let r = 0; r < 4; r++) { // la rue en (x, y), la maison en face, à un pas
    const d = DIR4[r], hx = x - d[0] * PLOT.step, hy = y - d[1] * PLOT.step; if (!bare(s, hx, hy) || !bare(s, hx - d[0], hy - d[1]) || (ok && !ok(hx, hy))) continue;
    for (const [a, b] of p > 3 ? [[w, p], [3, 3]] : [[w, p]]) if (plotFits(s, hx, hy, r, a, b).ok) { if (back(hx, hy, d, a, b)) return housePlan(s, hx, hy, r, a, b, tid); if (!alt) { alt = [hx, hy, r, a, b]; end = (Math.sqrt(q) + PLOT.wide) ** 2; } }
  } }
  return alt && housePlan(s, ...alt, tid);
}
