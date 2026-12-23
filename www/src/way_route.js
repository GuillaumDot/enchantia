// www/src/way_route.js — Par où passe un chemin (pur, 0 DOM/Three/aléa). Trois façons de tracer : le héros marche et sa trace devient le
// tracé (traceStep : revenir sur ses pas raccourcit, une boucle se coupe, un zigzag se redresse) ; un habitant, un maire, un roi cherchent le
// meilleur passage d'un lieu à l'autre (planRoute : A* qui préfère les chemins déjà là, évite les arbres, l'eau et les fortes pentes) ; un parvis
// est le rectangle entre deux coins (courtOf), ou la meilleure place devant une porte (courtAt).
import { getCell } from './grid.js';
import { slopeAt } from './relief.js';
import { WAY, WAYS, DIR8, layable, quoteWay } from './ways.js';

// far : cases d'un A* au plus ; node : cases ouvertes au plus ; road : coût d'une case de chemin déjà là (une case neuve = 1) ; tree, slope :
// coût en plus par arbre, par mètre de dénivelé ; pad : marge autour des deux bouts
export const ROUTE = Object.freeze({ far: 170, node: 14000, road: 0.45, tree: 1.6, slope: 1.4, pad: 24 });
const near8 = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));

// Le héros est sur (x, y) : la trace P (liste de cases) s'allonge, se raccourcit s'il revient, et ne garde ni boucle ni coude inutile.
export function traceStep(P, x, y) {
  const n = P.length, L = P[n - 1]; if (L && L[0] === x && L[1] === y) return false;
  const j = P.findIndex((p) => p[0] === x && p[1] === y); if (j >= 0) { P.length = j + 1; return true; } // il est déjà passé là
  if (L && near8(L, [x, y]) > 1) { let a = L[0], b = L[1], g = 0; while ((a !== x || b !== y) && g++ < 12) { a += Math.sign(x - a); b += Math.sign(y - b); traceStep(P, a, b); } return true; } // deux cases d'un coup (on l'a poussé, il a sauté)
  const cut = P.findIndex((p) => near8(p, [x, y]) <= 1); if (cut >= 0 && cut < n - 2) P.length = cut + 1; // la boucle se referme
  else if (n > 1 && near8(P[n - 2], [x, y]) <= 1) P.length = n - 1; // le coude se redresse
  P.push([x, y]); return true;
}

export function courtOf(a, b) { // deux coins, bornés à la taille permise : le parvis part toujours du premier
  const M = WAYS.side[1], w = Math.min(M, Math.abs(b[0] - a[0]) + 1), h = Math.min(M, Math.abs(b[1] - a[1]) + 1);
  return { k: 'court', x: b[0] < a[0] ? a[0] - w + 1 : a[0], y: b[1] < a[1] ? a[1] - h + 1 : a[1], w, h };
}
// Un parvis de w x h cases devant la porte (x, y) : le côté où il y a le plus à daller et rien en travers. Rend le devis et le tracé, ou null.
export function courtAt(s, x, y, w = 5, h = 4) {
  let best = null, bv = 0;
  for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    const W = dx ? h : w, H = dx ? w : h, t = { k: 'court', x: dx ? (dx > 0 ? x : x - W + 1) : x - (W >> 1), y: dy ? (dy > 0 ? y : y - H + 1) : y - (H >> 1), w: W, h: H }, q = quoteWay(s, t);
    let shut = 0; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (layable(s, 'court', t.x + i, t.y + j) < 0) shut++;
    const v = q.ok ? q.todo - shut * 2 - q.trees : 0; if (v > bv && q.todo >= W * H * 0.4) { bv = v; best = { t, quote: q }; }
  }
  return best;
}

// Tas binaire de cases (coût estimé), réutilisé d'un appel à l'autre.
const HK = [], HF = [];
function push(k, f) { let i = HK.length; HK.push(k); HF.push(f); while (i > 0) { const p = (i - 1) >> 1; if (HF[p] <= f) break; HK[i] = HK[p]; HF[i] = HF[p]; i = p; } HK[i] = k; HF[i] = f; }
function pop() {
  const top = HK[0], k = HK.pop(), f = HF.pop(), n = HK.length; if (!n) return top; let i = 0;
  for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && HF[c + 1] < HF[c]) c++; if (HF[c] >= f) break; HK[i] = HK[c]; HF[i] = HF[c]; i = c; }
  HK[i] = k; HF[i] = f; return top;
}

// Coût d'entrer sur (x, y) pour un chemin de nature k : Infinity si on n'y passe pas. Une route veut de la place de part et d'autre.
function cost(s, k, x, y) {
  const c = layable(s, k, x, y); if (c < 0) return Infinity; const v = getCell(s.grid, x, y);
  if (!c || (v >> 22) & 1) return ROUTE.road;
  let t = (v >> 20) & 1 ? ROUTE.tree : 0;
  for (const [dx, dy] of k === 'road' ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : [[1, 0], [0, 1]]) { const a = layable(s, k, x + dx, y + dy); if (a < 0) t += 1.2; else if (a && (getCell(s.grid, x + dx, y + dy) >> 20) & 1) t += ROUTE.tree / 2; }
  return 1 + t;
}

const snap = (s, k, p) => { for (let r = 0; r <= 5; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && layable(s, k, p[0] + dx, p[1] + dy) >= 0) return [p[0] + dx, p[1] + dy]; return null; }; // le bout tombe sur un puits, un mur : la case ouverte la plus proche

// Le tracé de a vers b : { k, pts, cost } ou null. goal(x, y) (facultatif) : on s'arrête dès qu'une case convient (« n'importe quelle route »).
export function planRoute(s, k, a, b, goal = null) {
  const R = WAY[k].rise; if (near8(a, b) > ROUTE.far || !(a = snap(s, k, a)) || !(b = snap(s, k, b))) return null;
  const x0 = Math.min(a[0], b[0]) - ROUTE.pad, y0 = Math.min(a[1], b[1]) - ROUTE.pad, W = Math.abs(a[0] - b[0]) + 2 * ROUTE.pad + 1, H = Math.abs(a[1] - b[1]) + 2 * ROUTE.pad + 1;
  const G = new Map(), F = new Map(), id = (x, y) => (y - y0) * W + x - x0, est = (x, y) => { const dx = Math.abs(x - b[0]), dy = Math.abs(y - b[1]); return (Math.max(dx, dy) + 0.41 * Math.min(dx, dy)) * ROUTE.road; };
  const shut = new Set(), C = new Map(), enter = (x, y, i) => { let c = C.get(i); if (c === undefined) C.set(i, c = cost(s, k, x, y)); return c; };
  HK.length = HF.length = 0; const st = id(a[0], a[1]); G.set(st, 0); push(st, est(a[0], a[1])); let n = 0, end = -1;
  while (HK.length && n < ROUTE.node) {
    const i = pop(); if (shut.has(i)) continue; shut.add(i); n++;
    const x = i % W + x0, y = Math.floor(i / W) + y0; if ((x === b[0] && y === b[1]) || (goal && i !== st && goal(x, y))) { end = i; break; }
    for (const [dx, dy] of DIR8) {
      const nx = x + dx, ny = y + dy; if (nx < x0 || ny < y0 || nx >= x0 + W || ny >= y0 + H) continue;
      const j = id(nx, ny); if (shut.has(j)) continue; const c = enter(nx, ny, j); if (c === Infinity) continue;
      const dg = dx && dy ? 1.41 : 1, up = c === ROUTE.road ? 0 : Math.abs(slopeAt.rise(s.grid, x, y, nx, ny)); if (up > R * dg) continue;
      const g = G.get(i) + c * dg + up * ROUTE.slope; if (g >= (G.get(j) ?? Infinity)) continue;
      G.set(j, g); F.set(j, i); push(j, g + est(nx, ny));
    }
  }
  if (end < 0) return null;
  const pts = []; for (let i = end; i !== undefined; i = F.get(i)) pts.push([i % W + x0, Math.floor(i / W) + y0]);
  return { k, pts: pts.reverse(), cost: G.get(end) };
}
// Un tracé qui ne garde que ce qu'il faut bâtir : les bouts déjà en chemin s'enlèvent (il en reste une case, où il se raccorde).
planRoute.trim = (s, t) => { const P = t.pts, done = (p) => layable(s, t.k, p[0], p[1]) === 0; let i = 0, j = P.length - 1; while (i < j && done(P[i + 1]) && done(P[i])) i++; while (j > i && done(P[j - 1]) && done(P[j])) j--; return { ...t, pts: P.slice(i, j + 1) }; };
