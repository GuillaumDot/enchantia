// www/src/settle_path.js — Un seul réseau de chemins (pur : settle_grid, settle_land, foot). Tout part de la place : le sentier d'un
// verger, d'une pâture, d'une ferme, d'un cimetière ou d'un atelier rejoint la rue, la porte ou la route la plus proche au lieu de
// mourir dans l'herbe. Deux temps, pour que rien d'autre ne bouge dans le bourg :
//   pathFrom.ask   pendant la pose : l'élément demande son sentier ; l'ancien tracé (hold) réserve sa place (settle_grid.put.hold), si
//                  bien que champs, motifs, lieux et corons se posent exactement où ils se posaient ;
//   pathFrom.all   une fois tout posé : les réservations tombent, puis chaque sentier est cherché (plus court chemin borné) sur le pays
//                  réel. Il longe clôtures et bords de champ, contourne eau, maisons, remparts, cours et objets, ondule un peu, et ne
//                  passe l'eau que s'il le faut : une fois, droit, sur une case de large (le plan des ouvrages en fait une passerelle).
// Bourg clos : on sort par la porte ; une poterne (deux cases, au bout d'une rue) ne s'ouvre que si le tour par la porte la plus
// proche fait plus du double du chemin. Sortie : t.lanes = [{ k, cells: [x, y, …] de l'élément à la rue, d }], t.post (poternes).
import { TC, hf, put, at, cellAt, cellKey as KEY, planted } from './settle_grid.js';
import { probe } from './settle_land.js';
import { footOf } from './foot.js';

const INF = 1e9, WET = 5e8, D8 = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]], SIDE = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const COST = { farm: 7, yard: 3, prop: 14, fence: 9, wall: 3.5, back: 4, edge: 0.7, wave: 0.9, slope: 45, ford: 16, span: 5, far: 9, fill: 2 }; // ce que coûte une case (herbe = 1) ; far : plus longue passerelle
let F = null; // le bourg en cours : grille de travail

function field(t, wet) { // grille de travail d'un bourg : coûts (lus à la demande), objets, clôtures, réseau de la place
  const R = Math.ceil(t.r) + 36, W = 2 * R + 1, N = W * W;
  F = { t, wet, W, x0: t.x - R, y0: t.y - R, c: new Float32Array(N).fill(-1), net: new Uint8Array(N), obj: new Uint8Array(N), g: new Float32Array(N), from: new Int32Array(N), done: new Uint8Array(N) };
  const mark = (x, y, r, v) => { for (let j = Math.ceil(y - r); j <= y + r; j++) for (let i = Math.ceil(x - r); i <= x + r; i++) if (Math.hypot(i - x, j - y) <= r) { const k = idx(i, j); if (k >= 0) F.obj[k] |= v; } };
  for (const p of t.props) { const f = footOf(p.k), r = f ? Math.max(f.x1, -f.x0, f.z1, -f.z0) * Math.max(1, p.sx || 1) / 2 : 0.5; mark(p.x, p.y, Math.max(0.71, r + 0.3), 1); }
  for (const f of t.farms) mark(f.hay[0], f.hay[1], 1.1, 1);
  for (const w of [...t.lots, ...t.farms.filter((f) => f.house).map((f) => f.house)]) for (let s = -1; s <= 1; s++) mark(w.x - Math.sin(w.rot) * 2 + Math.cos(w.rot) * s, w.y - Math.cos(w.rot) * 2 - Math.sin(w.rot) * s, 0.71, 4); // derrière la maison : la place où sa pièce s'agrandit (room_fit.js)
  for (const r of t.fences || []) for (let i = 0, n = r.p.length >> 1; i < (r.loop ? n : n - 1); i++) {
    const j = (i + 1) % n, ax = r.p[i * 2], ay = r.p[i * 2 + 1], bx = r.p[j * 2], by = r.p[j * 2 + 1], m = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.3);
    for (let u = 0; u <= m; u++) { const k = idx(Math.round(ax + (bx - ax) * u / m), Math.round(ay + (by - ay) * u / m)); if (k >= 0) F.obj[k] |= 2; }
  }
  flood();
}
const idx = (x, y) => { const i = x - F.x0, j = y - F.y0; return i < 0 || j < 0 || i >= F.W || j >= F.W ? -1 : j * F.W + i; };
const X = (i) => F.x0 + (i % F.W), Y = (i) => F.y0 + ((i / F.W) | 0);

function flood(q = [idx(F.t.x, F.t.y)]) { // le réseau de la place : rues, places, portes, routes et sentiers d'un seul tenant
  for (const i of q) F.net[i] = 1;
  while (q.length) { const i = q.pop(), x = X(i), y = Y(i); for (const [dx, dy] of D8) { const k = idx(x + dx, y + dy); if (k < 0 || F.net[k] || cellAt(x + dx, y + dy) < TC.ROAD) continue; F.net[k] = 1; q.push(k); } }
}

const wave = (x, y) => { // bruit lent (maille de 4 cases) : le sentier ondule au lieu de filer droit
  const u = x / 4, v = y / 4, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, h = (p, q) => hf(p, q, 0x5a7), s = a * a * (3 - 2 * a), r = b * b * (3 - 2 * b);
  return (h(i, j) * (1 - s) + h(i + 1, j) * s) * (1 - r) + (h(i, j + 1) * (1 - s) + h(i + 1, j + 1) * s) * r;
};
function cost(i) { // ce que coûte la case i ; INF : on n'y passe pas ; WET : eau (passerelle droite seulement)
  let v = F.c[i]; if (v >= 0) return v;
  const x = X(i), y = Y(i), c = cellAt(x, y), o = F.obj[i], near = (f) => f(1, 0) || f(-1, 0) || f(0, 1) || f(0, -1);
  if (c === TC.LOT || c === TC.WALL || planted(x, y)) v = INF;
  else if (F.wet(x, y) === 1) v = WET;
  else {
    const p = probe(x, y), fill = p.wet && c >= TC.TOWN && c < TC.ROAD; // terrain de bourg remblayé sur l'eau (quai d'un port, îlot) : on y marche
    if (!fill && (p.wet === 1 || p.wet === 2 || (p.wet && Math.hypot(x - F.t.x, y - F.t.y) > F.t.r + 5))) v = WET;
    else if (c >= TC.ROAD) v = 0.6;
    else {
      v = 1 + wave(x, y) * COST.wave + (fill ? COST.fill : 0);
      if (c === TC.FARM) v += COST.farm; else if (c === TC.YARD) v += COST.yard;
      if (o & 1) v += COST.prop; if (o & 4) v += COST.back; if (o & 2) v += COST.fence;
      else if (c <= TC.TOWN && near((dx, dy) => { const k = idx(x + dx, y + dy); return (k >= 0 && F.obj[k] & 2) || cellAt(x + dx, y + dy) === TC.FARM; })) v *= COST.edge; // le long d'une clôture, au bord d'un champ
      if (near((dx, dy) => cellAt(x + dx, y + dy) === TC.LOT)) v += COST.wall;
    }
  }
  F.c[i] = v; return v;
}

const heap = []; // tas binaire [coût, case]
const push = (f, i) => { let k = heap.push([f, i]) - 1; while (k) { const q = (k - 1) >> 1; if (heap[q][0] <= heap[k][0]) break; const a = heap[q]; heap[q] = heap[k]; heap[k] = a; k = q; } };
const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; for (let k = 0; ;) { const a = 2 * k + 1, b = a + 1; let m = k; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === k) break; const q = heap[m]; heap[m] = heap[k]; heap[k] = q; k = m; } } return top; };

function search(s, far = COST.far) { // plus court chemin de la case s au réseau : suite de cases d'un seul tenant (4 voisins), ou null
  const { g, from, done, net } = F; g.fill(INF); done.fill(0); heap.length = 0; g[s] = 0; from[s] = -1; push(0, s); let end = -1;
  const step = (i, k, v) => { if (v < g[k]) { g[k] = v; from[k] = i; push(v, k); } };
  while (heap.length) {
    const [v, i] = pop(); if (done[i]) continue; done[i] = 1; if (net[i]) { end = i; break; }
    const x = X(i), y = Y(i), e = probe(x, y).e;
    for (let d = 0; d < 8; d++) {
      const [dx, dy] = D8[d], k = idx(x + dx, y + dy); if (k < 0 || done[k]) continue;
      let c = cost(k); if (c === INF) continue;
      if (c === WET) { // l'eau : une passerelle droite jusqu'à l'autre rive
        if (d > 3) continue; let n = 1, q = k; while (n <= far && q >= 0 && cost(q) === WET) { n++; q = idx(x + dx * n, y + dy * n); }
        if (q >= 0 && n <= far + 1 && cost(q) < WET && !done[q]) step(i, q, v + COST.ford + COST.span * n); continue;
      }
      if (d > 3) { const c1 = cost(idx(x + dx, y)), c2 = cost(idx(x, y + dy)), m = Math.min(c1, c2); if (m >= WET) continue; c = c * 0.9 + m * 0.6; } // en biais : la case du coin est posée aussi
      step(i, k, v + c + Math.abs(probe(x + dx, y + dy).e - e) * COST.slope);
    }
  }
  if (end < 0) return null;
  const P = []; for (let i = end; i >= 0; i = from[i]) P.push(i); P.reverse();
  const out = [X(P[0]), Y(P[0])];
  for (let n = 1; n < P.length; n++) {
    const x = X(P[n - 1]), y = Y(P[n - 1]), x1 = X(P[n]), y1 = Y(P[n]), dx = Math.sign(x1 - x), dy = Math.sign(y1 - y);
    if (dx && dy) { const a = cost(idx(x1, y)) <= cost(idx(x, y1)); out.push(a ? x1 : x, a ? y : y1); }
    else for (let u = 1; x + dx * u !== x1 || y + dy * u !== y1; u++) out.push(x + dx * u, y + dy * u);
    out.push(x1, y1);
  }
  return out;
}

// Pose le sentier de (x, y) au réseau de la place du bourg t ; rend ses cases [x, y, …] de l'élément à la rue, ou null.
export function pathFrom(t, x, y, opts = {}) {
  if (!F || F.t !== t) field(t, opts.wet || (() => 0));
  let s = -1, sd = 1e9; x = Math.round(x); y = Math.round(y);
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const k = idx(x + dx, y + dy), d = dx * dx + dy * dy; if (k >= 0 && d < sd && cost(k) < WET) { sd = d; s = k; } } // la case demandée, ou la plus proche où l'on tient debout
  if (s < 0) return null;
  const P = search(s) || search(s, 26); if (!P) return null; // une île : la passerelle la plus courte, même longue
  for (let i = 0; i < P.length; i += 2) {
    put(P[i], P[i + 1], TC.STREET); const k = idx(P[i], P[i + 1]); F.net[k] = 1;
    for (const [dx, dy] of [[0, 0], ...D8]) { const q = idx(P[i] + dx, P[i + 1] + dy); if (q >= 0) F.c[q] = -1; }
  }
  flood([idx(P[0], P[1])]);
  (t.lanes || (t.lanes = [])).push({ k: opts.k || '', cells: P, d: Math.max(1, Math.abs(P[0] - P[P.length - 2]) + Math.abs(P[1] - P[P.length - 1])) });
  return P;
}

// Demande de sentier pendant la pose : hold trace l'ancien chemin, qui garde sa place ; open() rend le départ au moment de tracer
// (une cour s'ouvre devant le seuil), done(cases) reçoit le résultat.
pathFrom.ask = (t, x, y, opts, hold) => { if (hold) { put.hold = true; hold(); put.hold = false; } (t.ask || (t.ask = [])).push({ x, y, ...opts }); };

function around(t) { // distance à pied (cases) depuis la place, sans passer les murs : dit si une porte est trop loin
  const D = new Int32Array(F.c.length).fill(-1), q = [idx(t.x, t.y)]; D[q[0]] = 0;
  for (let n = 0; n < q.length; n++) { const i = q[n], x = X(i), y = Y(i); for (let d = 0; d < 4; d++) { const k = idx(x + D8[d][0], y + D8[d][1]); if (k < 0 || D[k] >= 0) continue; const c = cellAt(X(k), Y(k)); if (c === TC.LOT || c === TC.WALL) continue; D[k] = D[i] + 1; q.push(k); } }
  return D;
}
function postern(t) { // poterne là où le tour par les portes fait plus du double du chemin : au bout d'une rue, deux cases, une par côté
  const P = t.plan, open = []; t.post = [];
  for (let s = 0; s < 4; s++) for (const o of P.lines) { // bouts de rue sur une courtine droite, loin des portes
    const [nx, ny] = SIDE[s], g = Math.sign(o), w = P.W - P.c - 2; if (Math.abs(o) + 1 > w || t.gates.some((q) => q.s === s && Math.abs(q.o - o) < 6)) continue;
    const c = (d, u) => [t.x + nx * d + (nx ? 0 : o + g * u), t.y + ny * d + (ny ? 0 : o + g * u)]; if (at(...c(P.W, 0)) !== TC.WALL || at(...c(P.W, 1)) !== TC.WALL || at(...c(P.rd, 0)) < TC.ROAD) continue;
    let dry = true; for (let d = P.rd + 1; d <= P.W + 3; d++) for (const u of [0, 1]) { const [x, y] = c(d, u), a = at(x, y), k = idx(x, y); if ((d !== P.W && a === TC.LOT) || F.wet(x, y) === 1 || probe(x, y).wet || F.obj[k] & 1) dry = false; }
    if (dry) open.push({ s, c, a: s * Math.PI / 2 });
  }
  for (let n = 0; n < 2 && open.length; n++) {
    const D = around(t); let best = null, bs = 0;
    for (const q of t.ask) { const k = idx(Math.round(q.x), Math.round(q.y)), d1 = k < 0 ? 0 : D[k] < 0 ? 200 : D[k]; for (const p of open) { const a = p.c(P.rd, 0), b = p.c(P.W + 1, 0), d2 = D[idx(...a)] + P.W + 1 - P.rd + Math.abs(b[0] - q.x) + Math.abs(b[1] - q.y); if (d1 > d2 * 2 && d1 - d2 > bs) { bs = d1 - d2; best = p; } } }
    if (!best) break;
    for (let d = P.rd + 1; d <= P.W + 1; d++) for (const u of [0, 1]) { const [x, y] = best.c(d, u); put(x, y, TC.STREET); F.c[idx(x, y)] = -1; }
    t.post.push({ x: best.c(P.W, 0.5)[0], y: best.c(P.W, 0.5)[1], a: best.a }); flood([idx(...best.c(P.rd, 0))]);
    for (let i = open.length - 1; i >= 0; i--) if (open[i].s === best.s) open.splice(i, 1);
  }
}

// Une fois tout posé : rend leurs vraies cases aux réservations (la chaussée qui les évitait se referme), puis trace chaque sentier.
pathFrom.all = (towns, roads, wet) => {
  const held = new Set(put.free());
  for (const r of roads) for (let i = 1; i < r.pts.length; i++) {
    const p = r.pts[i - 1], q = r.pts[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    for (let u = 0; u < l; u += 0.4) for (const o of r.wide ? [-1, 0, 1] : [-0.5, 0.5]) { const x = Math.round(p[0] + (q[0] - p[0]) * u / l - (q[1] - p[1]) / l * o), y = Math.round(p[1] + (q[1] - p[1]) * u / l + (q[0] - p[0]) / l * o); if (held.has(KEY(x, y)) && (cellAt(x, y) < TC.TOWN || cellAt(x, y) === TC.FARM)) put(x, y, TC.ROAD); }
  }
  for (const t of towns) {
    const ends = []; for (const r of roads) for (const [key, i] of [[r.a, 0], [r.b, r.cells.length - 2]]) if (key === t.key) ends.push([r.cells[i], r.cells[i + 1]]);
    if (!t.ask) { if (!ends.length || !(t.r > 0)) continue; t.ask = []; }
    for (const q of t.ask) if (q.open) { const p = q.open(); if (p) { q.x = p[0]; q.y = p[1]; } }
    field(t, wet); for (const [x, y] of ends) { const k = idx(x, y); if (k >= 0 && !F.net[k]) pathFrom(t, x, y, { k: 'road' }); } // chaque route arrive jusqu'à la place
    if (t.plan) postern(t);
    t.ask.sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y)); // du plus près au plus loin : les suivants s'y greffent
    for (const q of t.ask) { const P = pathFrom(t, q.x, q.y, q); if (q.done) q.done(P); }
    delete t.ask;
  }
  F = null;
};
