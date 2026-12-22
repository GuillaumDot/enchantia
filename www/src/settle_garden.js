// www/src/settle_garden.js — Jardins clos des maisons (pur). Là où la place existe, derrière ou sur le flanc d'une maison, un enclos
// fermé s'appuie sur son mur, calé sur le quart de tour de sa façade : bordure choisie par le rang, le genre et le style du bourg
// (bois, muret, haie), portillon à battant, sentier de terre battue jusqu'à la rue. Tracé AVANT fitFences (les tracés passent par
// fence_line.fenceRun, les postes tombés sur la maison s'effacent d'eux-mêmes) ; objets posés APRÈS (garden_fill.js). Aucun lot ne
// bouge ; un objet de cour garde son rang et son modèle, il rentre seulement dans l'enclos.
// Repère d'un jardin : b = cases vers le dehors depuis le centre de la maison (mur à 1,5), u = cases en travers. Intérieur : b de 2 à
// D + 1, u de -L + 1 à R - 1 ; bordure sur b = D + 2, u = -L, u = R, et de chaque côté du mur. La rangée b = 2 reste un passage nu : une
// grande pièce peut s'y étendre (room_fit.js), rien n'y est jamais posé.
import { TC, hf, put, cellAt, planted, plant } from './settle_grid.js';
import { probe } from './settle_land.js';
import { townWet } from './settle_feat.js';
import { fenceRun } from './fence_line.js';
import { footOf } from './foot.js';

const K = (x, y) => (x + 4096) * 8192 + (y + 4096), AT = new Map(), KEEP = new Set(); // case -> jardin ; cases à laisser libres (seuils, sentiers, portillons)
export const GARDEN = Object.freeze({ rate: { village: 1, city: 1 }, walk: 220, tries: 8 }); // part des maisons qui essaient ; cases explorées jusqu'à la rue ; formes essayées
const SPOT = { pond: 5, harbor: 7, stilts: 7.5, orchard: 5.6, pasture: 5.6, lumber: 4, mine: 5, grave: 5.6 };
export const facing = (rot) => { const x = Math.sin(rot), y = Math.cos(rot); return Math.abs(x) > Math.abs(y) ? [Math.sign(x), 0] : [0, Math.sign(y) || 1]; }; // façade au quart de tour (room_fit.facadeOf)

// Cases prises : objets (valeur : leur rang), clôture de fond d'une maison (1e6 + rang du lot), le reste (-1).
gardens.taken = (t) => {
  const B = new Map(), mark = (x, y, r, v) => { for (let j = Math.ceil(y - r); j <= y + r; j++) for (let i = Math.ceil(x - r); i <= x + r; i++) if (Math.hypot(i - x, j - y) <= r) { const k = K(i, j); B.set(k, B.has(k) && B.get(k) !== v ? -1 : v); } };
  t.props.forEach((p, i) => { const f = footOf(p.k), r = f ? Math.max(f.x1, -f.x0, f.z1, -f.z0) * Math.max(1, p.sx || 1) / 2 : 0.5; mark(p.x, p.y, Math.max(0.71, r + 0.25), i); });
  for (const w of [...t.lots, ...(t.works || []), ...t.farms.filter((f) => f.house).map((f) => f.house)]) for (let b = 2; b <= 3; b++) mark(w.x + Math.sin(w.rot) * b, w.y + Math.cos(w.rot) * b, 0.9, -1);
  for (const k in t.spots || {}) { const s = t.spots[k]; if (s && typeof s.x === 'number') mark(s.x, s.y, (s.R || 0) + (s.R ? 2.6 : SPOT[k] || 3), -1); }
  for (const f of t.farms) mark(f.hay[0], f.hay[1], 1.3, -1);
  if (t.camp) mark(t.camp[0], t.camp[1], 4, -1);
  for (const r of t.fences || []) { const o = t.lots.findIndex((l) => l.bk === r), n = r.p.length >> 1; for (let i = 0; i < (r.loop ? n : n - 1); i++) { const j = (i + 1) % n, ax = r.p[i * 2], ay = r.p[i * 2 + 1], bx = r.p[j * 2], by = r.p[j * 2 + 1], m = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.3); for (let u = 0; u <= m; u++) mark(Math.round(ax + (bx - ax) * u / m), Math.round(ay + (by - ay) * u / m), 0.1, o >= 0 ? 1e6 + o : -1); } }
  B.solid = new Set(t.props.map((p) => K(Math.round(p.x), Math.round(p.y)))); // cases vraiment occupées par un objet
  return B;
};

function yardsOf(t) { // à quelle maison est chaque case de cour ou de potager (même tracé que settle_dress.yards)
  const O = new Map();
  t.lots.forEach((l, i) => { if (!l.yard) return; const fx = Math.sin(l.rot), fy = Math.cos(l.rot); for (let b = 2; b <= 3; b++) for (let s = -1; s <= 1; s++) { const k = K(Math.round(l.x - fx * b + fy * s), Math.round(l.y - fy * b - fx * s)); if (!O.has(k)) O.set(k, i); } });
  return O;
}

// Cases où la pièce d'une maison peut s'agrandir (room_fit.WANT : 5 de large, 4 de profond) : jamais une clôture dessus. Case -> rang du lot, -1 si partagée.
const WIDE = /castle|townhall|chapel|forge|manor|tavern|inn|smithy|barracks|stable|barn/, DEEP = /castle|townhall|chapel|forge|house|farm|manor|tavern|inn|temple|herbalist|workshop|granary|store/;
gardens.rooms = (t) => {
  const M = new Map(), grow = (l, i, fn) => {
    const [ox, oy] = facing(l.rot), x = Math.round(l.x), y = Math.round(l.y), cells = [];
    if (DEEP.test(fn)) for (const u of [-1, 0, 1]) cells.push([x - ox * 2 - oy * u, y - oy * 2 + ox * u]);
    if (WIDE.test(fn)) for (const u of [-2, 2]) for (const b of [-1, 0, 1]) cells.push([x + ox * b - oy * u, y + oy * b + ox * u]);
    for (const c of cells) { const k = K(c[0], c[1]), v = cellAt(c[0], c[1]); if (v <= TC.TOWN || v === TC.YARD) M.set(k, M.has(k) && M.get(k) !== i ? -1 : i); }
  };
  t.lots.forEach((l, i) => grow(l, i, l.loc || l.shop || l.use || (l.kind === 'shack' ? 'shack' : l.tier === 2 ? 'manor' : l.tier === 0 ? 'cottage' : 'house')));
  for (const f of t.farms) if (f.house) grow(f.house, -1, 'farm');
  return M;
};

function shapes(t, l, i, city) { // formes possibles d'un jardin, de la plus souhaitée à la moins : derrière plutôt que de côté, grandes d'abord, tirées par la graine
  const f = facing(l.rot), out = [], x = Math.round(l.x), y = Math.round(l.y);
  for (const [n, o] of [[0, [-f[0], -f[1]]], [1, [f[1], -f[0]]], [2, [-f[1], f[0]]]]) for (let D = 2; D <= (city ? 3 : 4); D++) for (let L = 1; L <= (city ? 3 : 4); L++) for (let R = 1; R <= (city ? 3 : 4); R++) {
    if (L + R < 3) continue;
    out.push({ o, side: n, D, L, R, w: Math.min(16, D * (L + R - 1)) * 0.5 + (n ? 0 : 4) + hf(x * 3 + n, y, D * 25 + L * 5 + R) * 4 });
  }
  return out.sort((a, b) => b.w - a.w);
}

function caged(l, S, inside) { // la cour de l n'a-t-elle plus d'issue ? (40 cases de pays, ou un chemin, sans passer un objet ni l'enclos)
  const q = [], seen = new Set(), add = (x, y) => { const k = K(x, y), c = cellAt(x, y); if (seen.has(k) || inside(x, y) || c === TC.LOT || c === TC.WALL || (c < TC.ROAD && S.has(k))) return; seen.add(k); q.push([x, y]); };
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) add(Math.round(l.yard.x) + i, Math.round(l.yard.y) + j);
  for (let n = 0; n < q.length && n < 40; n++) { if (cellAt(q[n][0], q[n][1]) >= TC.ROAD) return false; add(q[n][0] + 1, q[n][1]); add(q[n][0] - 1, q[n][1]); add(q[n][0], q[n][1] + 1); add(q[n][0], q[n][1] - 1); }
  return q.length < 40 && seen;
}

// Le jardin (o, D, L, R) de la maison i tient-il ? ses cases libres, son portillon atteint depuis la rue ; rend { gate, path, … } ou null.
function fits(t, l, i, s, B, O, wet, rooms) {
  const cx = Math.round(l.x), cy = Math.round(l.y), [ox, oy] = s.o, px = -oy, py = ox, X = (b, u) => cx + ox * b + px * u, Y = (b, u) => cy + oy * b + py * u;
  let mate = -1; const own = new Set(); // mate : maison dos à dos, qui partage la cour
  for (let b = 2; b <= s.D + 2; b++) for (let u = -s.L; u <= s.R; u++) {
    const x = X(b, u), y = Y(b, u), k = K(x, y), c = cellAt(x, y), edge = b === s.D + 2;
    if (edge && c === TC.LOT && Math.abs(u) < Math.max(s.L, s.R)) { const j = t.lots.findIndex((q) => Math.abs(q.x - x) < 1.6 && Math.abs(q.y - y) < 1.6); if (j < 0 || t.lots[j].garden || (mate >= 0 && mate !== j)) return null; mate = j; continue; } // adossée : le mur d'en face ferme la cour
    if ((u === -s.L || u === s.R) && cellAt(x + px * Math.sign(u), y + py * Math.sign(u)) === TC.LOT) return null; // au ras du mur d'un voisin, les poteaux s'effaceraient : enclos ouvert
    const r = rooms.get(k); if (r !== undefined && (r !== i || edge || u === -s.L || u === s.R)) return null;
    if (c > TC.YARD || AT.has(k) || KEEP.has(k) || planted(x, y) || wet(x, y)) return null;
    if (c >= TC.FARM) { const q = O.get(k); if (q === undefined) return null; if (q !== i) own.add(q); }
    const v = B.get(k); if (v !== undefined && v !== l.yp && v !== 1e6 + i && !(v >= 1e6 && own.has(v - 1e6)) && !(v >= 0 && v < 1e6 && t.lots.some((q, j) => own.has(j) && q.yp === v))) return null;
    own.add(k);
  }
  for (const q of own) if (q < 1e5 && q !== mate) return null; // la cour d'un voisin qui n'est pas dos à dos
  const inside = (x, y) => { const b = (x - cx) * ox + (y - cy) * oy, u = (x - cx) * px + (y - cy) * py; return b >= 2 && b <= s.D + 2 && u >= -s.L && u <= s.R; };
  const from = new Map([[K(l.door[0], l.door[1]), null]]), q = [l.door]; // à pied depuis la porte, par la rue et l'herbe
  for (let n = 0; n < q.length && n < GARDEN.walk; n++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const x = q[n][0] + dx, y = q[n][1] + dy, k = K(x, y), c = cellAt(x, y); if (from.has(k) || inside(x, y) || c === TC.LOT || c === TC.WALL || c === TC.FARM || (AT.has(k) && !KEEP.has(k)) || planted(x, y) || (c < TC.ROAD && (wet(x, y) || B.has(k)))) continue;
    from.set(k, q[n]); q.push([x, y]);
  }
  const G = []; for (let b = 3; b <= s.D + (mate < 0 ? 1 : 0); b++) for (const u of [-s.L, s.R]) G.push([b, u, b, u + Math.sign(u)]);
  if (mate < 0) for (let u = -s.L + 1; u < s.R; u++) G.push([s.D + 2, u, s.D + 3, u]);
  let best = null, bn = 1e9; for (const g of G) { const k = K(X(g[2], g[3]), Y(g[2], g[3])); if (!from.has(k)) continue; let n = hf(cx + g[0], cy + g[1], 0x71) * 3; for (let c = from.get(k); c; c = from.get(K(c[0], c[1]))) n++; if (n < bn) { bn = n; best = g; } }
  if (!best) return null;
  const E = G.slice(); for (let u = 2; u < Math.max(s.L, s.R); u++) { if (u < s.R) E.push([2, u, 1, u]); if (u < s.L) E.push([2, -u, 1, -u]); } // bordure ouvrable : flancs, fond, et de part et d'autre du mur
  let pass = null; for (const q of t.lots) { // l'enclos fermerait la cour d'à côté : elle devient cour commune, par un passage dans la bordure
    if (!q.yard || q.garden || Math.hypot(q.x - cx, q.y - cy) > 10 || (q === l && !s.side) || t.lots[mate] === q || caged(q, B.solid, () => false)) continue;
    const S = caged(q, B.solid, inside); if (!S) continue;
    if (!pass) for (const c of E) if ((c[0] !== best[0] || c[1] !== best[1]) && S.has(K(X(c[2], c[3]), Y(c[2], c[3])))) { pass = [X(c[0], c[1]), Y(c[0], c[1]), X(c[2], c[3]), Y(c[2], c[3])]; break; }
    if (!pass || !S.has(K(pass[2], pass[3]))) return null;
  }
  const path = []; for (let c = [X(best[2], best[3]), Y(best[2], best[3])]; c && cellAt(c[0], c[1]) < TC.ROAD; c = from.get(K(c[0], c[1]))) path.push(c[0], c[1]);
  return { X, Y, g: best, gate: [X(best[0], best[1]), Y(best[0], best[1])], path, mate, pass };
}

function family(t, l, kind) { // bois, muret ou haie : le bourg donne le ton, la maison varie
  const h = hf(l.x, l.y, 0x72), stone = t.style === 'stone', wild = t.style === 'wood' || t.style === 'stilt';
  if (t.plan) return h < (wild ? 0.2 : 0.6) ? 'stone' : h < 0.8 ? 'hedge' : 'wood';
  if (kind === 'yard') return h < (stone ? 0.55 : 0.12) ? 'stone' : 'wood';
  return h < (stone ? 0.4 : wild ? 0.05 : 0.18) ? 'stone' : h < (kind === 'flower' ? 0.8 : wild ? 0.3 : 0.62) ? 'hedge' : 'wood';
}

function build(t, l, i, s, m) { // trace l'enclos, son sentier et son sol
  const { X, Y, g } = m, city = !!t.plan, far = (u) => Math.sign(u) * 1.52, h = hf(l.x, l.y, 0x73), P = [], add = (b, u) => P.push([X(b, u), Y(b, u)]);
  const kind = city ? (l.tier === 2 && h < 0.6 ? 'flower' : 'yard') : l.yard && l.yard.veg && !s.side ? 'veg' : s.D * (s.L + s.R - 1) >= 12 && h < 0.3 ? 'orchard' : h < (l.tier ? 0.62 : 0.5) ? 'flower' : h < 0.75 ? 'veg' : 'yard';
  const wall = (a, z) => { add(1.6, a); if (Math.abs(a) > 1) add(1.6, far(a)); add(1, Math.sign(a)); add(1, Math.sign(z)); if (Math.abs(z) > 1) add(1.6, far(z)); add(1.6, z); }; // de flanc à flanc, sous le mur : ces poteaux s'effacent
  if (g[0] === s.D + 2) { add(s.D + 2, g[1] + 0.6); add(s.D + 2, s.R); wall(s.R, -s.L); add(s.D + 2, -s.L); add(s.D + 2, g[1] - 0.6); }
  else { const a = g[1], z = a > 0 ? -s.L : s.R; add(g[0] + 0.6, a); if (m.mate >= 0) add(s.D + 1.45, a); add(s.D + 2, a); if (m.mate < 0 && Math.abs(z) > 2 && hf(l.y, l.x, 0x74) < 0.4) { add(s.D + 2, z - Math.sign(z)); add(s.D + 1, z); } else add(s.D + 2, z); if (m.mate >= 0) add(s.D + 1.45, z); wall(z, a); add(g[0] - 0.6, a); }
  const run = fenceRun(t, P, family(t, l, kind), 1), x = [X(2, -s.L + 1), X(s.D + 1, s.R - 1)], y = [Y(2, -s.L + 1), Y(s.D + 1, s.R - 1)]; run.garden = 1;
  const G = { x0: Math.min(...x), y0: Math.min(...y), x1: Math.max(...x), y1: Math.max(...y), side: s.side, kind, gate: m.gate, path: m.path, pass: m.pass, o: s.o, D: s.D, L: s.L, R: s.R, lot: i, run };
  for (let b = 2; b <= s.D + 2; b++) for (let u = -s.L; u <= s.R; u++) {
    const cx = X(b, u), cy = Y(b, u); if (cellAt(cx, cy) === TC.LOT) continue;
    AT.set(K(cx, cy), G); const inn = b <= s.D + 1 && u > -s.L && u < s.R;
    put(cx, cy, !inn ? TC.TOWN : b === 2 || kind === 'yard' ? TC.YARD : kind === 'veg' ? TC.FARM : TC.TOWN);
  }
  for (let n = 0; n < m.path.length; n += 2) { put(m.path[n], m.path[n + 1], TC.YARD); KEEP.add(K(m.path[n], m.path[n + 1])); }
  put(m.gate[0], m.gate[1], TC.YARD); if (m.pass) { put(m.pass[0], m.pass[1], TC.STREET); KEEP.add(K(m.pass[0], m.pass[1])); KEEP.add(K(m.pass[2], m.pass[3])); }
  if (kind === 'orchard') for (let b = 3, n = 0; b <= s.D + 1 && n < 4; b += 2) for (let u = -s.L + 1; u < s.R; u += 2) if (Math.abs(X(b, u) - m.gate[0]) + Math.abs(Y(b, u) - m.gate[1]) > 1 && plant(X(b, u), Y(b, u), 0)) n++;
  for (const j of [i, m.mate]) if (j >= 0) { // la cour et son objet rentrent dans l'enclos ; plus de bout de clôture au fond
    const q = t.lots[j]; q.garden = G; if (q.bk) { t.fences.splice(t.fences.indexOf(q.bk), 1); q.bk = null; }
    if (s.side || !q.yard) continue; const v = j === i ? 1 : -1; q.yard = { ...q.yard, x: X(m.mate < 0 ? 3 : 2.5, (s.R - s.L) >> 1), y: Y(m.mate < 0 ? 3 : 2.5, (s.R - s.L) >> 1) };
    if (q.yp >= 0) { const p = t.props[q.yp]; q.was = [p.x, p.y]; const u = (g[1] > 0 ? -1 : 1) * Math.max(0, (g[1] > 0 ? s.L : s.R) - 1), b = m.mate < 0 ? s.D + 1 : 3; p.x = X(b, u * v); p.y = Y(b, u * v); p.rot = Math.atan2(-s.o[0], -s.o[1]) + (hf(q.x, q.y, 0x75) - 0.5) * 0.3; gardens.moved++; }
  }
}

export function gardens(places) {
  AT.clear(); KEEP.clear(); gardens.moved = 0;
  for (const t of places) {
    if (!t.lots.length || t.kind === 'cross') continue;
    const B = gardens.taken(t), O = yardsOf(t), rooms = gardens.rooms(t), W = new Map(), city = !!t.plan, wet = (x, y) => { const k = K(x, y); let v = W.get(k); if (v === undefined) W.set(k, v = townWet(x, y) === 1 || probe(x, y).wet > 0); return v; };
    for (const l of t.lots) { KEEP.add(K(l.door[0], l.door[1])); const f = facing(l.rot); for (let b = 2; b <= 3; b++) KEEP.add(K(Math.round(l.x) + f[0] * b, Math.round(l.y) + f[1] * b)); }
    t.lots.forEach((l, i) => {
      if (l.garden || l.loc === 'cemetery' || hf(l.x, l.y, 0x70) > (city ? GARDEN.rate.city : GARDEN.rate.village) * (l.kind === 'shack' ? 0.5 : 1)) return;
      let n = 0; for (const s of shapes(t, l, i, city)) { const m = fits(t, l, i, s, B, O, wet, rooms); if (m) { build(t, l, i, s, m); break; } if (++n > 81) break; }
    });
  }
}
export function gardenAt(x, y) { return AT.get(K(x, y)) || null; } // jardin (l.garden) qui couvre la case, bordure comprise, ou null : lu par la flore (rangs de potager, fleurs)
