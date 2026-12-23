// www/src/wr_roads.js — Le réseau des chemins, pour qui voyage à pied (pur, 0 DOM/Three/aléa) : routes (ROADS) et
// sentiers des lieux-dits (SITES[].path) forment un seul graphe de cases ; un plus court chemin s'y cherche en largeur. Hors du réseau
// (repaire sans sentier, ruines perdues), on finit à travers champs, en ligne droite. Dans un bourg, on suit les rues, la place et les
// sentiers des maisons, jamais droit à travers murs et jardins. Construit une fois, au premier voyage.
import { SETTLEMENTS, ROADS, townCell } from './settlement.js';
import { TC } from './settle_grid.js';
import { townSolid } from './town_solid.js';
import { SITES } from './settle_sites.js';
import { placeById } from './repute.js';

let NET = null, MORE = null; // MORE : chemins construits à raccorder (walkPath.join)
const K = (x, y) => (x + 4096) * 8192 + (y + 4096);
function line(out, x0, y0, x1, y1) { let x = x0, y = y0; while (x !== x1 || y !== y1) { x += Math.sign(x1 - x); y += Math.sign(y1 - y); out.push(x, y); } }
function net() {
  if (NET) return MORE ? knit(NET) : NET;
  const cells = new Map(), holes = [], add = (x, y) => { const k = K(x, y); if (!cells.has(k)) cells.set(k, [x, y]); };
  const run = (c) => { for (let j = 0, px = 0, py = 0; j < c.length; j += 2) { const x = Math.round(c[j]), y = Math.round(c[j + 1]); add(x, y); if (j && Math.max(Math.abs(x - px), Math.abs(y - py)) > 1) holes.push([px, py, x, y]); px = x; py = y; } };
  for (const r of ROADS) if (!r.way) run(r.cells); // un axe bâti (way_net.js) se raccorde par walkPath.join : il change avec la partie
  for (const t of SITES) if (t.path && t.path.length > 1) run(t.path);
  for (const t of SETTLEMENTS) for (let r = (t.r || 0) + 14, y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const wx = Math.round(t.x) + x, wy = Math.round(t.y) + y; if (townCell(wx, wy) >= TC.ROAD && !townSolid(wx, wy)) add(wx, wy); }
  let P = parts(cells); // un trou dans une route : là où elle en suit une autre ; il ne se comble tout droit que si rien d'autre n'y mène
  for (const [ax, ay, bx, by] of holes) if (P.of.get(K(ax, ay)) !== P.of.get(K(bx, by))) { const p = []; line(p, ax, ay, bx, by); for (let j = 0; j < p.length; j += 2) add(p[j], p[j + 1]); P = parts(cells); }
  for (const [k, n] of P.of) if (n !== P.main) cells.delete(k); // un seul tenant : le passage d'une haie, une ruelle murée ne mènent nulle part
  NET = { cells, list: [...cells.values()], base: 0, own: new Set() }; NET.base = NET.list.length;
  return MORE ? knit(NET) : NET;
}
// Les chemins construits (ways.js) tiennent au réseau s'ils le touchent à quatre cases près, ou s'ils touchent un chemin déjà raccordé.
function knit(N) {
  let L = MORE; MORE = null; for (const k of N.own) N.cells.delete(k); N.own.clear(); N.list.length = N.base;
  const add = (x, y) => { const k = K(x, y); if (N.cells.has(k)) return; const c = [x, y]; N.cells.set(k, c); N.own.add(k); N.list.push(c); };
  for (let more = true; more && L.length;) {
    more = false; const wait = [];
    for (const P of L) {
      const n = P.length, a = nearIn(N.list, P[0], P[1]), b = nearIn(N.list, P[n - 2], P[n - 1]); if (Math.min(a[2], b[2]) > 4) { wait.push(P); continue; } more = true;
      for (const [e, x, y] of [[a, P[0], P[1]], [b, P[n - 2], P[n - 1]]]) if (e[2] <= 4) { const t = []; line(t, e[0], e[1], x, y); for (let j = 0; j < t.length; j += 2) add(t[j], t[j + 1]); }
      for (let j = 0; j < n; j += 2) add(P[j], P[j + 1]);
    }
    L = wait;
  }
  return N;
}
function nearIn(list, x, y, n = list.length) { let b = list[0], bd = 1e9; for (let j = 0; j < n; j++) { const c = list[j], d = Math.max(Math.abs(c[0] - x), Math.abs(c[1] - y)); if (d < bd) { bd = d; b = c; if (!d) break; } } return [b[0], b[1], bd]; }
// Les morceaux du réseau : à quel morceau tient chaque case (of), et le plus grand (main).
function parts(cells) {
  const of = new Map(); let main = 0, big = 0, n = 0;
  for (const k0 of cells.keys()) {
    if (of.has(k0)) continue;
    const q = [k0]; of.set(k0, ++n);
    for (let h = 0; h < q.length; h++) for (let j = 0; j < 9; j++) { const k = q[h] + (j % 3 - 1) * 8192 + ((j / 3) | 0) - 1; if (cells.has(k) && !of.has(k)) { of.set(k, n); q.push(k); } }
    if (q.length > big) { big = q.length; main = n; }
  }
  return { of, main };
}
// Case du réseau la plus proche de (x, y), et sa distance (cases).
export function nearestNet(x, y, bare = false) { const N = net(); return nearIn(N.list, x, y, bare ? N.base : N.list.length); } // bare : sans les chemins construits
// Où l'on vise pour un lieu : le centre d'un bourg, le cœur d'un lieu-dit (sauf un repaire : on regarde de loin, reach cases avant).
export const aimOf = (id) => { const p = placeById(id); return p ? [Math.round(p.x), Math.round(p.y)] : null; };

// Chemin de (x0, y0) à (x1, y1) : jusqu'au réseau, le long du réseau, puis à travers champs. Cases à plat [x, y, …], départ exclu.
export function walkPath(x0, y0, x1, y1, reach = 0, bare = false) {
  const N = net(), out = [], [ax, ay] = nearestNet(x0, y0, bare), [bx, by, bd] = nearestNet(x1, y1, bare);
  line(out, x0, y0, ax, ay);
  if (ax !== bx || ay !== by) {
    const prev = new Map([[K(ax, ay), -1]]), q = [K(ax, ay)], goal = K(bx, by);
    for (let h = 0; h < q.length && !prev.has(goal); h++) {
      const [x, y] = N.cells.get(q[h]);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const k = K(x + dx, y + dy); if ((dx || dy) && N.cells.has(k) && !prev.has(k) && !(bare && N.own.has(k))) { prev.set(k, q[h]); q.push(k); } }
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
walkPath.join = (paths) => { if (paths.length || (NET && NET.own.size)) MORE = paths; else MORE = null; }; // chemins finis d'une partie [[x, y, …], …], raccordés au prochain voyage (way_net.js)
export const homeOf = (key) => SETTLEMENTS.find((t) => t.key === key) || SITES.find((t) => t.key === key) || null;
