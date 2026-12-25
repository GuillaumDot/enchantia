// www/src/cart_town.js — Voies charretières dans les bourgs et relais de charrettes (pur, sans Three ni aléa ; tables calculées une
// fois, à l'import de cart_road.js). Une route s'arrêtait à la porte : l'attelage attendait dehors puis sautait à la porte d'en face.
// Désormais chaque route entre dans le bourg par sa porte, suit les rues et les places jusqu'au relais (la place du marché, sinon la
// place du bourg), où chaque route a sa case de stationnement (« baie ») : on y décharge et on y charge vite, puis on repart par les
// rues vers la porte de la route suivante. Les baies sont écartées d'au moins 3 cases et aucune voie ne passe sur la baie d'une
// autre route quand on peut l'éviter. Les carrefours (r = 0) n'ont ni voie ni relais.
import { SETTLEMENTS, ROADS, TC, townCell } from './settlement.js';
import { townSolid } from './town_solid.js';
import { linkPath } from './cart_link.js';

const BY = Object.fromEntries(SETTLEMENTS.map((t) => [t.key, t]));
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const K = (x, y) => (x + 2048) * 4096 + (y + 2048);
export const laneFree = (x, y) => townCell(x, y) >= TC.ROAD && !townSolid(x, y); // rue, place, porte ou route, sans maison ni étal
const open = (x, y) => { const c = townCell(x, y); return c !== TC.WALL && c !== TC.LOT && c !== TC.FARM && !townSolid(x, y); }; // ni maison ni rempart : on peut y couper un coin
export const RELAY = {}; // clé de bourg -> { x, y, bays: [[x, y, route, bout]] } ; bout 0 = départ de la route (a), 1 = arrivée (b)

function hub(t) { const m = t.sq && t.sq.market; return m ? [(m.x0 + m.x1) >> 1, (m.y0 + m.y1) >> 1] : t.market ? [Math.round(t.market[0]), Math.round(t.market[1])] : [t.x, t.y]; }

// Plus court chemin 8 directions (pas de coin coupé) de (sx, sy) vers (gx, gy) dans la boîte du bourg ; cases d'arrivée sans le départ.
function bfs(t, sx, sy, gx, gy, avoid) {
  const R = Math.max(t.r + 6, Math.abs(sx - t.x) + 3, Math.abs(sy - t.y) + 3), from = new Map([[K(sx, sy), -1]]), q = [sx, sy];
  for (let h = 0; h < q.length; h += 2) {
    const x = q[h], y = q[h + 1];
    if (x === gx && y === gy) { const out = []; for (let k = K(x, y), px = x, py = y; from.get(k) !== -1; ) { out.unshift(px, py); const f = from.get(k); px = Math.floor(f / 4096) - 2048; py = (f % 4096) - 2048; k = f; } return out; }
    for (const [dx, dy] of D8) {
      const nx = x + dx, ny = y + dy, k = K(nx, ny);
      if (from.has(k) || Math.abs(nx - t.x) > R || Math.abs(ny - t.y) > R || !laneFree(nx, ny) || (avoid && avoid.has(k))) continue;
      if (dx && dy && (!open(x + dx, y) || !open(x, y + dy))) continue; // pas de coin de maison ni de mur coupé
      from.set(k, K(x, y)); q.push(nx, ny);
    }
  }
  return null;
}

// Baies du relais : cases libres les plus proches du centre de la place, écartées d'au moins 3 cases, une par route qui arrive.
function bays(t, n) {
  const [cx, cy] = hub(t), L = [], held = t.props.filter((p) => p.k === 'market_stall').map((p) => [p.x - 0.85 * Math.sin(p.rot || 0), p.y - 0.85 * Math.cos(p.rot || 0)]); // la place du marchand, derrière chaque étal : on ne s'y gare qu'à défaut
  for (let y = cy - 7; y <= cy + 7; y++) for (let x = cx - 7; x <= cx + 7; x++) if (laneFree(x, y) && townCell(x, y) !== TC.ROAD) L.push([x, y, Math.hypot(x - cx, y - cy) + (held.some((q) => Math.hypot(q[0] - x, q[1] - y) < 1.3) ? 100 : 0)]);
  L.sort((a, b) => a[2] - b[2]); const out = [];
  for (const c of L) { if (out.length >= n) break; if (out.every((b) => Math.max(Math.abs(b[0] - c[0]), Math.abs(b[1] - c[1])) >= 3)) out.push(c); }
  return out;
}

// Voies de chaque route : pre = cases de la baie jusqu'avant la 1re case de route (sens a -> b), post = après la dernière jusqu'à la baie.
export function townLanes(raw) {
  const pre = ROADS.map(() => []), post = ROADS.map(() => []), ends = {};
  ROADS.forEach((r, i) => { for (const [key, end] of [[r.a, 0], [r.b, 1]]) { const t = BY[key]; if (t && t.r > 0) (ends[key] || (ends[key] = [])).push([i, end]); } });
  for (const key in ends) {
    const t = BY[key], E = ends[key], B = bays(t, E.length), [hx, hy] = hub(t); if (B.length < E.length) continue; // place trop encombrée : on reste à la porte
    RELAY[key] = { x: hx, y: hy, bays: [] };
    const st = E.map(([i, end]) => { const p = raw[i], j = end ? p.length - 2 : 0; return [i, end, p[j], p[j + 1]]; });
    const free = B.slice();
    for (const [i, end, sx, sy] of st.sort((a, b) => Math.hypot(a[2] - hx, a[3] - hy) - Math.hypot(b[2] - hx, b[3] - hy))) { // la porte la plus proche choisit d'abord
      let bi = 0, bd = 1e9; free.forEach((b, j) => { const d = Math.hypot(b[0] - sx, b[1] - sy); if (d < bd) { bd = d; bi = j; } });
      const [bx, by] = free.splice(bi, 1)[0], avoid = new Set(B.filter((b) => b[0] !== bx || b[1] !== by).map((b) => K(b[0], b[1])));
      const path = bfs(t, sx, sy, bx, by, avoid) || bfs(t, sx, sy, bx, by, null) || linkPath(sx, sy, bx, by, 34, avoid); // par les rues, sinon par la chaussée du dehors ou l'herbe
      RELAY[key].bays.push([bx, by, i, end]);
      if (end) post[i] = path; else { const rev = []; for (let k = path.length - 2; k >= 0; k -= 2) rev.push(path[k], path[k + 1]); pre[i] = rev; } // a : de la baie vers la porte
    }
  }
  return { pre, post };
}
// Relais du bourg (clé), ou null : la place, ses baies.
export const relayOf = (key) => RELAY[key] || null;
// Baie occupée par une route à la case (x, y) ? [x, y, route, bout] ou null.
export function bayAt(x, y) { for (const k in RELAY) for (const b of RELAY[k].bays) if (b[0] === x && b[1] === y) return b; return null; }
