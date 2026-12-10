// www/src/settlement.js — Villes, villages et hameaux organiques (pur, ZÉRO import : data_world en dépend) : place centrale,
// rues radiales courbes alignées sur les routes, boulevard circulaire, quartiers par fonction, remparts + portes + tours,
// fermes en périphérie, routes sinueuses entre les lieux (ponts posés par gfx_town là où la rivière les coupe).
// Déterministe et indépendant de la graine du monde : les lieux (LOCATIONS) gardent des coordonnées fixes.
export const TC = Object.freeze({ NONE: 0, CLEAR: 1, TOWN: 2, FARM: 3, YARD: 4, LOT: 5, WALL: 6, ROAD: 7, STREET: 8, PLAZA: 9, GATE: 10 });

const hf = (a, b, c = 0) => { // hachage 0..1 local (pas d'import : évite le cycle data_world -> state -> data_world)
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b9);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const DEFS = [ // x, y, r en cases (1 case = 2 m)
  { key: 'brumeval', name: 'Brumeval', kind: 'city', x: 58, y: 50, r: 15, locs: ['market', 'temple', 'tavern', 'smithy', 'barracks', 'prison', 'bathhouse'] },
  { key: 'moulin', name: 'Gué-du-Moulin', kind: 'village', x: 24, y: 100, r: 9, locs: ['mill', 'herbalist', 'stable'] },
  { key: 'saules', name: 'Port-aux-Saules', kind: 'village', x: 126, y: 78, r: 9, locs: ['tavern_port', 'black_market'] },
  { key: 'cendres', name: 'Les Cendres', kind: 'hamlet', x: 108, y: 18, r: 6, locs: ['cemetery'] },
  { key: 'carrefour', name: 'Carrefour des Pendus', kind: 'cross', x: 16, y: 22, r: 0, locs: [] }
];
const LINKS = [[4, 0], [4, 1], [0, 2], [0, 3], [2, 3], [1, 0]];
const KIND = { // pr place, nb de rues, rangées de maisons, pas entre maisons, fermes, remparts, habitants
  city: { pr: 4, streets: 6, rows: 2, step: 3.3, farms: 6, wall: 1, ring: 0.58 },
  village: { pr: 2.6, streets: 4, rows: 1, step: 4.2, farms: 4, wall: 0, ring: 0 },
  hamlet: { pr: 2, streets: 3, rows: 1, step: 4.6, farms: 2, wall: 0, ring: 0 },
  cross: { pr: 1.5, streets: 0, rows: 0, step: 9, farms: 0, wall: 0, ring: 0 }
};
// Quartiers : [rue (1 route principale, 2 autre route, 3 ruelle, 0 indifférent), distance relative visée au centre]
const ROLE = { temple: [3, 0.2], bathhouse: [0, 0.3], tavern: [1, 0.45], smithy: [1, 0.9], barracks: [2, 0.9], prison: [2, 0.8],
  mill: [3, 0.95], herbalist: [0, 0.7], stable: [1, 0.9], tavern_port: [2, 0.4], black_market: [3, 0.9], cemetery: [3, 0.5] };

const cells = new Map(); let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
const K = (x, y) => (x + 4096) * 8192 + (y + 4096);
function put(x, y, c) {
  x = Math.round(x); y = Math.round(y);
  const k = K(x, y), o = cells.get(k) | 0;
  if (o === TC.WALL && (c === TC.STREET || c === TC.ROAD)) c = TC.GATE; // une rue traverse l'enceinte : porte
  else if (c <= o) return;
  cells.set(k, c);
  if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
}
export function townCell(x, y) { return x < minX || x > maxX || y < minY || y > maxY ? 0 : cells.get(K(x, y)) | 0; }
const at = (x, y) => cells.get(K(Math.round(x), Math.round(y))) | 0;
function disk(cx, cy, r, c) { for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) put(x, y, c); }
function freeRect(x, y, hw) { for (let dy = -hw; dy <= hw; dy++) for (let dx = -hw; dx <= hw; dx++) if (at(x + dx, y + dy) > TC.TOWN) return false; return true; }

export const SETTLEMENTS = DEFS.map((d, i) => ({ ...d, id: i, zone: 1, lots: [], walls: [], props: [], farms: [], gates: [] }));
export const ROADS = [];
const ang = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);

function streetsOf(t) { // directions des routes (alignées sur les voisins) + ruelles dans les plus grands vides angulaires
  const k = KIND[t.kind], out = [];
  for (const [a, b] of LINKS) if (a === t.id || b === t.id) out.push({ a: ang(t, SETTLEMENTS[a === t.id ? b : a]), road: 1 });
  out.sort((p, q) => p.a - q.a);
  while (out.length < k.streets) {
    let gi = 0, gap = -1;
    for (let i = 0; i < out.length; i++) { const n = out[(i + 1) % out.length], g = ((n.a - out[i].a + Math.PI * 4) % (Math.PI * 2)) || Math.PI * 2; if (g > gap) { gap = g; gi = i; } }
    out.splice(gi + 1, 0, { a: out[gi].a + gap * (0.42 + hf(t.id, out.length, 3) * 0.16), road: 0 });
  }
  const main = out.findIndex((s) => s.road); // rue de la première route (vers le carrefour / le chemin le plus fréquenté)
  return out.map((s, i) => ({ ...s, rank: s.road ? (i === main ? 1 : 2) : 3 }));
}

function curve(t, s, L) { // point de rue à l'abscisse u ∈ [0,1] : arc doux (ventre), extrémités fixes
  const dx = Math.cos(s.a), dy = Math.sin(s.a);
  return (u) => { const b = Math.sin(Math.PI * u) * s.bend; return [t.x + dx * L * u - dy * b, t.y + dy * L * u + dx * b]; };
}

function lotsAlong(t, pt, si, rank, from, to, len) { // maisons des deux côtés, face à la rue, 1 ou 2 rangées
  const k = KIND[t.kind], lim = k.wall ? t.r - 1.2 : t.r + 0.6;
  for (let d = from; d <= to; d += k.step) {
    const u = d / len, p = pt(u), q = pt(Math.min(1, u + 0.02)), tx = q[0] - p[0], ty = q[1] - p[1], tl = Math.hypot(tx, ty) || 1;
    for (let side = -1; side <= 1; side += 2) for (let row = 0; row < k.rows; row++) {
      if (hf(t.id * 31 + si, Math.round(d * 10), side + row * 3) < (row ? 0.35 : 0.08)) continue; // dents creuses : jardins, venelles
      const nx = -ty / tl * side, ny = tx / tl * side, off = 2.5 + row * 3.3;
      const lx = Math.round(p[0] + nx * off), ly = Math.round(p[1] + ny * off);
      if (Math.hypot(lx - t.x, ly - t.y) > lim || !freeRect(lx, ly, 1)) continue;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) put(lx + dx, ly + dy, TC.LOT);
      t.lots.push({ x: lx, y: ly, rot: Math.atan2(-nx, -ny), door: [Math.round(lx - nx * 2), Math.round(ly - ny * 2)], d: Math.hypot(lx - t.x, ly - t.y) / Math.max(1, t.r), rank, row, si, loc: null, kind: 'house' });
    }
  }
}

function layout(t) {
  const k = KIND[t.kind], st = streetsOf(t);
  disk(t.x, t.y, t.r + 1.5, TC.TOWN); if (t.kind === 'cross') disk(t.x, t.y, 2.5, TC.CLEAR);
  disk(t.x, t.y, k.pr, TC.PLAZA);
  if (k.wall) { // enceinte légèrement ondulée ; portes = routes qui la traversent ; tours régulières
    const n = Math.round(Math.PI * 2 * t.r / 2), ph = hf(t.id, 7) * 6.28;
    for (let i = 0; i < n * 3; i++) { const a = (i / (n * 3)) * Math.PI * 2, rr = t.r + Math.sin(a * 2 + ph) * 0.7; put(t.x + Math.cos(a) * rr, t.y + Math.sin(a) * rr, TC.WALL); }
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, rr = t.r + Math.sin(a * 2 + ph) * 0.7, gate = st.some((s) => s.road && Math.abs(((a - s.a + Math.PI * 5) % (Math.PI * 2)) - Math.PI) < 1.6 / t.r);
      t.walls.push({ x: t.x + Math.cos(a) * rr, y: t.y + Math.sin(a) * rr, rot: -a - Math.PI / 2, k: gate ? 'gate' : i % Math.round(n / 6) === 3 ? 'tower' : 'wall', a });
    }
    t.walls = t.walls.filter((w, i, l) => w.k !== 'gate' || l[i - 1]?.k !== 'gate'); // une seule porte par route
  }
  st.forEach((s, si) => {
    s.bend = (hf(t.id, si, 11) - 0.5) * t.r * 0.35;
    const L = s.road ? t.r + 2 : t.r * (k.wall ? 0.86 : 1.05), pt = curve(t, s, L);
    for (let u = 0; u <= 1; u += 0.5 / L) { const p = pt(u); put(p[0], p[1], TC.STREET); if (s.road && k.wall) put(p[0] - Math.sin(s.a) * 0.8, p[1] + Math.cos(s.a) * 0.8, TC.STREET); }
    s.end = pt(1); if (s.road) t.gates.push({ x: s.end[0], y: s.end[1], a: s.a });
    s.pt = pt; s.L = L;
  });
  if (k.ring) { const rr = t.r * k.ring; for (let a = 0; a < Math.PI * 2; a += 0.4 / rr) put(t.x + Math.cos(a) * (rr + Math.sin(a * 3 + t.id) * 0.8), t.y + Math.sin(a) * (rr + Math.sin(a * 3 + t.id) * 0.8), TC.STREET); }
  st.forEach((s, si) => lotsAlong(t, s.pt, si, s.rank, k.pr + 2.2, s.L - 1, s.L));
  if (k.ring) { const rr = t.r * k.ring, ring = (u) => { const a = u * Math.PI * 2; return [t.x + Math.cos(a) * (rr + Math.sin(a * 3 + t.id) * 0.8), t.y + Math.sin(a) * (rr + Math.sin(a * 3 + t.id) * 0.8)]; }; lotsAlong(t, ring, 9, 3, 0, Math.PI * 2 * rr, Math.PI * 2 * rr); }
  if (t.kind !== 'cross') infill(t, k);
  for (const l of t.lots) { // porte = case de rue la plus proche devant la façade (ancre PNJ, position des LOCATIONS)
    const px = l.x + Math.sin(l.rot) * 2, py = l.y + Math.cos(l.rot) * 2; let bd = 1e9;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const x = Math.round(px) + dx, y = Math.round(py) + dy, d = (x - px) ** 2 + (y - py) ** 2; if (at(x, y) >= TC.ROAD && d < bd) { bd = d; l.door = [x, y]; } }
  }
  assign(t);
  farms(t, st);
  props(t, st);
}

function infill(t, k) { // remplissage des îlots : toute parcelle libre qui touche une rue reçoit une maison tournée vers elle
  const lim = k.wall ? t.r - 1.2 : t.r * 0.8;
  for (let y = Math.ceil(t.y - lim); y <= t.y + lim; y++) for (let x = Math.ceil(t.x - lim); x <= t.x + lim; x++) {
    if (Math.hypot(x - t.x, y - t.y) > lim || !freeRect(x, y, 1) || (!k.wall && hf(x, y, 17) < 0.45)) continue;
    let fx = 0, fy = 0, bd = 9;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const c = at(x + dx, y + dy), d = dx * dx + dy * dy; if ((c === TC.STREET || c === TC.PLAZA) && d < bd) { bd = d; fx = dx; fy = dy; } }
    if (bd > 8) continue;
    const l = Math.hypot(fx, fy);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) put(x + dx, y + dy, TC.LOT);
    t.lots.push({ x, y, rot: Math.atan2(fx, fy), door: [Math.round(x + fx / l * 2), Math.round(y + fy / l * 2)], d: Math.hypot(x - t.x, y - t.y) / t.r, rank: 3, row: 0, si: 8, loc: null, kind: 'house' });
  }
}

function assign(t) { // fonction des bâtiments par quartier : temple au coeur, taverne sur la grand-rue, caserne à la porte…
  for (const key of t.locs) {
    if (key === 'market') { t.market = [t.x, t.y]; continue; } // marché = étals sur la place
    const [rank, dd] = ROLE[key] || [0, 0.5]; let best = null, bs = 1e9;
    const near = key === 'prison' ? t.lots.find((l) => l.loc === 'barracks') : null;
    for (const l of t.lots) {
      if (l.loc) continue;
      const sc = near ? Math.hypot(l.x - near.x, l.y - near.y) : Math.abs(l.d - dd) + (rank && l.rank !== rank ? 0.6 : 0) + l.row * 0.3;
      if (sc < bs) { bs = sc; best = l; }
    }
    if (best) best.loc = key;
  }
}

function farms(t, st) { // champs labourés entre les routes, ferme + meule côté bourg, clôture côté campagne
  const k = KIND[t.kind];
  for (let f = 0; f < k.farms; f++) {
    const s0 = st[f % st.length], s1 = st[(f + 1) % st.length];
    const gap = ((s1.a - s0.a + Math.PI * 4) % (Math.PI * 2)) || Math.PI * 2, a = s0.a + gap * (f >= st.length ? 0.72 : 0.38);
    const w = 5 + Math.floor(hf(t.id, f, 21) * 4), dp = 4 + Math.floor(hf(t.id, f, 22) * 3), dist = t.r + 4 + dp / 2 + (f >= st.length ? dp + 2 : 0);
    const dx = Math.cos(a), dy = Math.sin(a), cx = t.x + dx * dist, cy = t.y + dy * dist;
    let n = 0;
    for (let v = -dp / 2; v <= dp / 2; v += 0.5) for (let u = -w / 2; u <= w / 2; u += 0.5) { const x = cx + dx * v - dy * u, y = cy + dy * v + dx * u; if (at(x, y) <= TC.CLEAR) { put(x, y, TC.FARM); n++; } }
    if (n < w * dp) continue;
    const fm = { x: cx, y: cy, a, w, dp, fence: [], house: null };
    const hx = Math.round(cx - dx * (dp / 2 + 2.2) + dy * (w / 2 - 1)), hy = Math.round(cy - dy * (dp / 2 + 2.2) - dx * (w / 2 - 1));
    if (freeRect(hx, hy, 1)) { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) put(hx + i, hy + j, TC.LOT); fm.house = { x: hx, y: hy, rot: Math.atan2(dx, dy) }; }
    for (let u = -w / 2 + 1; u < w / 2; u += 2) fm.fence.push([cx + dx * (dp / 2 + 0.6) - dy * u, cy + dy * (dp / 2 + 0.6) + dx * u]);
    fm.hay = [cx - dx * (dp / 2 + 1) - dy * (-w / 2 + 1), cy - dy * (dp / 2 + 1) + dx * (-w / 2 + 1)];
    t.farms.push(fm);
  }
}

function props(t, st) { // mobilier urbain : puits / étals / sanctuaire / braseros sur la place, poteaux indicateurs aux portes
  const P = (k, x, y, rot = 0) => t.props.push({ k, x, y, rot });
  if (t.kind === 'cross') { P('signpost', t.x + 1, t.y + 1, 0.7); P('shrine_z1', t.x - 1.6, t.y - 1.4, 2.4); return; }
  P(t.kind === 'hamlet' ? 'shrine_z1' : 'prop_well', t.x, t.y, hf(t.id, 1) * 6.28);
  if (t.kind !== 'hamlet') for (let i = 0; i < (t.kind === 'city' ? 2 : 1); i++) P('brazier_ruin', t.x + (i ? -1.8 : 1.8), t.y + (i ? 1.6 : -1.6)); // veillée sur la place (flammes gfx_fire)
  if (t.market) for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.5, r = KIND[t.kind].pr - 1.2; P('market_stall', t.x + Math.cos(a) * r, t.y + Math.sin(a) * r, Math.atan2(-Math.cos(a), -Math.sin(a))); }
  for (const s of st) {
    if (s.road) { const ex = s.end[0] + Math.cos(s.a) * 1.5 - Math.sin(s.a) * 1.6, ey = s.end[1] + Math.sin(s.a) * 1.5 + Math.cos(s.a) * 1.6; P('signpost', ex, ey, Math.atan2(Math.cos(s.a), Math.sin(s.a))); }
  }
  for (const l of t.lots) if (!l.loc && hf(l.x, l.y, 5) < 0.45) { // abords de maison : bois, tonneaux, linge
    const k = ['woodpile', 'prop_barrel', 'prop_crate', 'laundry_line'][(hf(l.x, l.y, 6) * 4) | 0];
    P(k, l.x + Math.cos(l.rot) * 1.9, l.y - Math.sin(l.rot) * 1.9, l.rot);
  }
}

function road(a, b, wide) { // sinueuse : déplacement du point milieu (4 niveaux), départ/arrivée aux portes
  const pa = a.kind === 'cross' ? [a.x, a.y] : a.gates.find((g) => Math.abs(g.a - ang(a, b)) < 1e-6) || { x: a.x, y: a.y }, pb = b.kind === 'cross' ? [b.x, b.y] : b.gates.find((g) => Math.abs(g.a - ang(b, a)) < 1e-6) || { x: b.x, y: b.y };
  let pts = [[pa.x ?? pa[0], pa.y ?? pa[1]], [pb.x ?? pb[0], pb.y ?? pb[1]]];
  for (let lv = 0; lv < 4; lv++) {
    const nx = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1], q = pts[i], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy), o = (hf(a.id * 7 + b.id, lv * 64 + i, 13) - 0.5) * l * (lv ? 0.32 : 0.22);
      nx.push([(p[0] + q[0]) / 2 - dy / l * o, (p[1] + q[1]) / 2 + dx / l * o], q);
    }
    pts = nx;
  }
  const out = [], seen = new Set();
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    for (let u = 0; u < l; u += 0.4) {
      const x = Math.round(p[0] + (q[0] - p[0]) * u / l), y = Math.round(p[1] + (q[1] - p[1]) * u / l), k = K(x, y);
      if (at(x, y) >= TC.TOWN && at(x, y) !== TC.FARM) continue; // déjà dans le bourg
      if (!seen.has(k)) { seen.add(k); out.push(x, y); }
      put(x, y, TC.ROAD); if (wide) put(x + (Math.abs(q[1] - p[1]) > Math.abs(q[0] - p[0]) ? 1 : 0), y + (Math.abs(q[1] - p[1]) > Math.abs(q[0] - p[0]) ? 0 : 1), TC.ROAD);
    }
  }
  for (let i = 0; i < out.length; i += 2) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) put(out[i] + dx, out[i + 1] + dy, TC.CLEAR); // accotements sans arbres
  ROADS.push({ a: a.key, b: b.key, pts, cells: out });
}

for (const t of SETTLEMENTS) layout(t);
for (const [a, b] of LINKS) road(SETTLEMENTS[a], SETTLEMENTS[b], SETTLEMENTS[a].kind === 'city' || SETTLEMENTS[b].kind === 'city');

export const LOC_POS = {}; // clé de lieu -> case devant la porte (accessible), lue par data_world LOCATIONS
for (const t of SETTLEMENTS) {
  if (t.market) LOC_POS.market = [Math.round(t.market[0]) + 1, Math.round(t.market[1])];
  for (const l of t.lots) if (l.loc) LOC_POS[l.loc] = l.door;
}
