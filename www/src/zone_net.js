// www/src/zone_net.js — Les arêtes du graphe des zones (pur) : par où l'on va d'un pôle à l'autre, et à quelle distance. La chaussée compte pour ce
// qu'elle est (ROADS : le plus court chemin de carrefour en carrefour, plus le sentier qui mène du pôle à la route) ; à travers champs quand
// c'est nettement plus court. Le Fleuve commun relie les sous-zones que ses biefs traversent, d'amont en aval (fleuve.js).
//   netOf(seed, g, towns, node, at) -> [{ a, b, art, len, roads?, reach? }] ; node(z, k, pv) : numéro d'un nœud ; at(x, y) : nœud d'une case
import { ROADS, townCell } from './settlement.js';
import { fleuveOf, fleuveAt } from './fleuve.js';
import { straitOf } from './strait.js';
import { SUB } from './zone_canon.js';

const TRAIL = 1.15, { FARM, TROC, LOOT, MOBS } = SUB; // un sentier serpente : 15 % de plus que le vol d'oiseau

export function netOf(seed, g, towns, node, at) {
  const here = seed === townCell.seed >>> 0, n = towns.length, id = (k) => towns.findIndex((t) => t.key === k), R = here ? ROADS.filter((r) => !r.way).map((r) => { const a = id(r.a), b = id(r.b), q = r.pts, m = q.length - 1; let l = Math.hypot(q[0][0] - towns[a].x, q[0][1] - towns[a].y); const u = q.map((p, i) => (l += i ? Math.hypot(p[0] - q[i - 1][0], p[1] - q[i - 1][1]) : 0)); return { a, b, u, len: l + Math.hypot(q[m][0] - towns[b].x, q[m][1] - towns[b].y), pts: q }; }) : []; // de place en place : la route commence à la porte, la rue compte aussi ; sans les chemins construits en jeu (way_net.js, à la suite des autres) : le graphe est celui de la graine
  const D = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 0 : 1e9))), V = D.map((r) => r.map(() => -1)); // Floyd : distance de bourg à bourg, route prise en partant
  R.forEach((r, i) => { if (r.len < D[r.a][r.b]) { D[r.a][r.b] = D[r.b][r.a] = r.len; V[r.a][r.b] = V[r.b][r.a] = i; } });
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (D[i][k] + D[k][j] < D[i][j]) { D[i][j] = D[i][k] + D[k][j]; V[i][j] = V[i][k]; }
  const tie = (p) => { // d'où l'on prend la route : [bourg, cases jusqu'à lui, route entamée] des deux bouts du tronçon le plus proche ; un bourg est déjà dessus
    if (p.place.what === 'town') return [[p.place.id, 0, -1]];
    let b = null, bd = 1e9; R.forEach((r, i) => r.pts.forEach((q, j) => { const d = Math.hypot(q[0] - p.x, q[1] - p.y); if (d < bd) { bd = d; b = [i, r.u[j]]; } })); if (!b) return [];
    const r = R[b[0]], d = bd * TRAIL; return [[r.a, d + b[1], b[0], b[1], d], [r.b, d + r.len - b[1], b[0], b[1], d]];
  };
  const T = new Map(), tied = (p) => T.get(p) || T.set(p, tie(p)).get(p), go = (p, q) => { // la meilleure route, ou le sentier
    let best = { len: Math.hypot(p.x - q.x, p.y - q.y) * TRAIL, roads: null }; const A = tied(p), B = tied(q);
    for (const a of A) for (const b of B) {
      const l = a[1] + D[a[0]][b[0]] + b[1]; if (l < best.len * (best.roads ? 1 : 1.3)) { const S = new Set([a[2], b[2]]); for (let i = a[0]; i !== b[0];) { const r = V[i][b[0]]; S.add(r); i = R[r].a === i ? R[r].b : R[r].a; } S.delete(-1); best = { len: l, roads: [...S] }; }
      if (a[2] >= 0 && a[2] === b[2]) { const m = a[4] + b[4] + Math.abs(a[3] - b[3]); if (m < best.len) best = { len: m, roads: [a[2]] }; }
    }
    return best;
  };
  const out = [], add = (a, b, art, len, o) => out.push({ a, b, art, len: Math.max(1, Math.round(len)), ...o }), P = (z, k) => g.zones[z - 1].poles[k - 1];
  const link = (z, k, y, j) => { const w = go(P(z, k), P(y, j)), len = (L) => L.reduce((l, r) => l + R[r].len, 0), art = !here && k === TROC && j === TROC ? 'royal' : !w.roads ? 'trail' : len(w.roads.filter((r) => ROADS[r].royal)) * 2 > len(w.roads) ? 'royal' : 'road'; add(node(z, k), node(y, j), art, w.len, w.roads ? { roads: w.roads } : {}); };
  for (let z = 1; z <= 5; z++) for (const [a, b] of [[FARM, TROC], [TROC, LOOT], [TROC, MOBS], [MOBS, FARM], [MOBS, LOOT]]) link(z, a, z, b); // la boucle : la récolte au marché, la prime au repaire, la menace aux champs, le pillage au trésor
  for (let z = 1; z < 5; z++) { link(z, TROC, z + 1, TROC); link(z, MOBS, z + 1, MOBS); } // d'une zone à l'autre : la marchandise par la grand-route, les bêtes par les bois
  const f = fleuveOf(seed), mid = Array.from({ length: fleuveAt.reaches }, (_, k) => { const L = []; for (let i = 0; i < f.pts.length; i++) if (f.K[i] === k) L.push(i); return L[L.length >> 1]; });
  for (let k = 0; k + 1 < mid.length; k++) { const i = mid[k], j = mid[k + 1]; if (i === undefined || j === undefined) continue; let l = 0; for (let m = i + 1; m <= j; m++) l += Math.hypot(f.pts[m][0] - f.pts[m - 1][0], f.pts[m][1] - f.pts[m - 1][1]); add(at(...f.pts[i]), at(...f.pts[j]), 'river', l, { reach: k }); }
  const u = P(1, MOBS), w = P(4, LOOT), v = straitOf(seed), near = (z, x, y) => g.rings[z - 1].poles.reduce((b, p) => (Math.hypot(p.x - x, p.y - y) < Math.hypot(b.x - x, b.y - y) ? p : b));
  add(node(1, MOBS), node(4, LOOT), 'under', Math.hypot(u.x - w.x, u.y - w.y)); // droit, sous tout le pays
  const q = near(1, v.plaza.x, v.plaza.y); add(node(5, TROC), node(1, q.k, 1), 'bridge', Math.abs(v.y1 - v.a) + Math.hypot(q.x - v.plaza.x, q.y - v.plaza.y) * TRAIL);
  for (let z = 1; z <= 5; z++) { const [a, b] = g.rings[z - 1].poles, l = (p, o) => Math.hypot(p.x - o.x, p.y - o.y) * TRAIL; add(node(z, LOOT, 1), node(z, MOBS, 1), 'trail', l(a, b)); if (z < 5) for (const o of [a, b]) { const t = near(z + 1, o.x, o.y); add(node(z, o.k, 1), node(z + 1, t.k, 1), 'trail', l(o, t)); } }
  return out;
}
