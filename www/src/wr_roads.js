// www/src/wr_roads.js — Le réseau des chemins, pour qui voyage à pied (pur, 0 DOM/Three/aléa) : routes (ROADS, trous comblés) et
// sentiers des lieux-dits (SITES[].path) forment un seul graphe de cases ; un plus court chemin s'y cherche en largeur. Hors du réseau
// (repaire sans sentier, ruines perdues), on finit à travers champs, en ligne droite. Dans un bourg, on suit les rues, la place et les
// sentiers des maisons, jamais droit à travers murs et jardins. Construit une fois, au premier voyage.
import { SETTLEMENTS, ROADS, townCell } from './settlement.js';
import { TC } from './settle_grid.js';
import { townSolid } from './town_solid.js';
import { SITES } from './settle_sites.js';
import { placeById } from './repute.js';

let NET = null;
const K = (x, y) => (x + 4096) * 8192 + (y + 4096);
function line(out, x0, y0, x1, y1) { let x = x0, y = y0; while (x !== x1 || y !== y1) { x += Math.sign(x1 - x); y += Math.sign(y1 - y); out.push(x, y); } }
function net() {
  if (NET) return NET;
  const cells = new Map(), add = (x, y) => { const k = K(x, y); if (!cells.has(k)) cells.set(k, [x, y]); };
  for (const r of ROADS) { const c = r.cells, p = [c[0], c[1]]; for (let j = 2; j < c.length; j += 2) line(p, p[p.length - 2], p[p.length - 1], c[j], c[j + 1]); for (let j = 0; j < p.length; j += 2) add(p[j], p[j + 1]); }
  for (const t of SITES) { const c = t.path; if (!c || c.length < 2) continue; const p = [c[0], c[1]]; for (let j = 2; j < c.length; j += 2) line(p, p[p.length - 2], p[p.length - 1], Math.round(c[j]), Math.round(c[j + 1])); for (let j = 0; j < p.length; j += 2) add(Math.round(p[j]), Math.round(p[j + 1])); }
  for (const t of SETTLEMENTS) for (let r = (t.r || 0) + 14, y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const wx = Math.round(t.x) + x, wy = Math.round(t.y) + y; if (townCell(wx, wy) >= TC.ROAD && !townSolid(wx, wy)) add(wx, wy); }
  NET = { cells, list: [...cells.values()] };
  return NET;
}
// Case du réseau la plus proche de (x, y), et sa distance (cases).
export function nearestNet(x, y) {
  const N = net(); let b = N.list[0], bd = 1e9;
  for (const c of N.list) { const d = Math.max(Math.abs(c[0] - x), Math.abs(c[1] - y)); if (d < bd) { bd = d; b = c; if (!d) break; } }
  return [b[0], b[1], bd];
}
// Où l'on vise pour un lieu : le centre d'un bourg, le cœur d'un lieu-dit (sauf un repaire : on regarde de loin, reach cases avant).
export const aimOf = (id) => { const p = placeById(id); return p ? [Math.round(p.x), Math.round(p.y)] : null; };

// Chemin de (x0, y0) à (x1, y1) : jusqu'au réseau, le long du réseau, puis à travers champs. Cases à plat [x, y, …], départ exclu.
export function walkPath(x0, y0, x1, y1, reach = 0) {
  const N = net(), out = [], [ax, ay] = nearestNet(x0, y0), [bx, by, bd] = nearestNet(x1, y1);
  line(out, x0, y0, ax, ay);
  if (ax !== bx || ay !== by) {
    const prev = new Map([[K(ax, ay), -1]]), q = [K(ax, ay)], goal = K(bx, by);
    for (let h = 0; h < q.length && !prev.has(goal); h++) {
      const [x, y] = N.cells.get(q[h]);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const k = K(x + dx, y + dy); if ((dx || dy) && N.cells.has(k) && !prev.has(k)) { prev.set(k, q[h]); q.push(k); } }
    }
    if (prev.has(goal)) { const back = []; for (let k = goal; k !== K(ax, ay); k = prev.get(k)) back.push(N.cells.get(k)); for (let j = back.length - 1; j >= 0; j--) out.push(back[j][0], back[j][1]); }
    else line(out, ax, ay, bx, by); // réseau coupé (ne devrait pas arriver) : tout droit
  }
  const ex = out.length ? out[out.length - 2] : x0, ey = out.length ? out[out.length - 1] : y0;
  if (bd > 0 || ex !== x1 || ey !== y1) { // à travers champs, jusqu'à reach cases du but
    const tail = []; line(tail, ex, ey, x1, y1);
    out.push(...tail.slice(0, Math.max(0, tail.length - reach * 2)));
  }
  return out;
}
export const homeOf = (key) => SETTLEMENTS.find((t) => t.key === key) || SITES.find((t) => t.key === key) || null;
