// www/src/settlement.js — Villes, villages et hameaux organiques (pur, imports purs seulement : data_world en dépend) : place centrale,
// rues radiales courbes alignées sur les routes, boulevard circulaire, quartiers par fonction, remparts + portes + tours,
// fermes en périphérie, routes sinueuses entre les lieux (ponts posés par gfx_town là où la rivière les coupe).
// Déterministe et indépendant de la graine du monde : les lieux (LOCATIONS) gardent des coordonnées fixes.
// Le monde entier est habité : Z1 vallées (Brumeval), Z2 forêts (Sylve-Haute, Les Ruchers), Z3 marais et marches (Tourbe-Noire,
// Havre-Gris, Bois-Joli, Fort Gardebrume), Z4 montagne (Rochefer). style = architecture, shops = échoppes, feat = settle_feat.js.
import { TC as T0, hf, put, at, cellAt, cellKey as K, disk, freeRect, plant } from './settle_grid.js';
import { dressTown } from './settle_dress.js';
import { layoutSites } from './settle_sites.js';
import { layoutFeats } from './settle_feat.js';
import { planTown, posterns } from './settle_plan.js';
import { urbanDress } from './settle_urban.js';
export const TC = T0;
const DEFS = [ // x, y, r en cases (1 case = 2 m) ; o = écarts au gabarit KIND du type de bourg
  { key: 'brumeval', name: 'Brumeval', kind: 'city', x: 58, y: 50, r: 24, locs: ['market', 'temple', 'tavern', 'smithy', 'barracks', 'prison', 'bathhouse'], feat: ['orchard', 'pasture', 'pond'] },
  { key: 'moulin', name: 'Gué-du-Moulin', kind: 'village', x: 24, y: 100, r: 11, locs: ['mill', 'herbalist', 'stable'], feat: ['pond', 'orchard'] },
  { key: 'saules', name: 'Port-aux-Saules', kind: 'town', x: 126, y: 78, r: 16, style: 'wood', locs: ['tavern_port', 'black_market'], feat: ['harbor', 'pasture'] },
  { key: 'cendres', name: 'Les Cendres', kind: 'hamlet', x: 108, y: 18, r: 6, locs: ['cemetery'], feat: ['pasture'] },
  { key: 'carrefour', name: 'Carrefour des Pendus', kind: 'cross', x: 16, y: 22, r: 0, locs: [] },
  { key: 'sylve', name: 'Sylve-Haute', kind: 'village', x: -62, y: -58, r: 11, zone: 2, style: 'wood', shops: ['tavern', 'stable'], feat: ['lumber', 'watch', 'pond'], o: { farms: 1 } },
  { key: 'tourbe', name: 'Tourbe-Noire', kind: 'hamlet', x: -150, y: 104, r: 7, zone: 3, style: 'stilt', shops: ['herbalist'], feat: ['stilts', 'dock'], o: { farms: 1, streets: 4 } },
  { key: 'rochefer', name: 'Rochefer', kind: 'town', x: -208, y: -200, r: 16, zone: 4, style: 'stone', shops: ['smithy', 'barracks', 'tavern', 'temple'], feat: ['mine', 'watch'], o: { farms: 1 } },
  { key: 'gardebrume', name: 'Fort Gardebrume', kind: 'hamlet', x: 70, y: -170, r: 7, zone: 3, style: 'stone', shops: ['barracks', 'smithy'], feat: ['watch', 'pasture'], o: { farms: 1, wall: 1, streets: 4 } },
  { key: 'havre', name: 'Havre-Gris', kind: 'town', x: 30, y: 196, r: 16, zone: 3, style: 'wood', shops: ['tavern', 'temple', 'smithy'], feat: ['harbor', 'dock', 'orchard'], o: { farms: 2 } },
  { key: 'ruchers', name: 'Les Ruchers', kind: 'hamlet', x: -118, y: -8, r: 6, zone: 2, shops: ['herbalist'], feat: ['orchard', 'pasture', 'pond'], o: { farms: 2 } },
  { key: 'croix', name: 'Croix-des-Vents', kind: 'cross', x: -44, y: 30, r: 0, zone: 2, locs: [] },
  { key: 'boisjoli', name: 'Bois-Joli', kind: 'hamlet', x: 178, y: 160, r: 6, zone: 3, style: 'wood', shops: ['stable'], feat: ['lumber', 'pond'], o: { farms: 1 } }
];
const LINKS = [[4, 0], [4, 1], [0, 2], [0, 3], [2, 3], [1, 0], [4, 11], [11, 5], [11, 10], [10, 6], [5, 7], [3, 8], [1, 9], [2, 12], [6, 9]];
const KINDS = { // pr place, nb de rues, rangées de maisons, pas entre maisons, fermes, remparts ; plan : tracé en damier (settle_plan.js)
  city: { pr: 4, farms: 6, wall: 1, plan: 1 }, town: { pr: 3, farms: 3, wall: 1, plan: 1 },
  village: { pr: 3.2, streets: 4, rows: 1, step: 4, farms: 4, wall: 0, ring: 0, fence: 1 },
  hamlet: { pr: 2.4, streets: 3, rows: 1, step: 4.6, farms: 2, wall: 0, ring: 0 },
  cross: { pr: 1.5, streets: 0, rows: 0, step: 9, farms: 0, wall: 0, ring: 0 }
};
const KIND = {}; for (const d of DEFS) KIND[d.key] = d.o ? { ...KINDS[d.kind], ...d.o } : KINDS[d.kind];
// Quartiers : [rue (1 route principale, 2 autre route, 3 ruelle, 0 indifférent), distance relative visée au centre]
const ROLE = { temple: [3, 0.2], bathhouse: [0, 0.3], tavern: [1, 0.45], smithy: [1, 0.9], barracks: [2, 0.9], prison: [2, 0.8],
  mill: [3, 0.95], herbalist: [0, 0.7], stable: [1, 0.9], tavern_port: [2, 0.4], black_market: [3, 0.9], cemetery: [3, 0.5] };

export function townCell(x, y) { return cellAt(x, y); }

export const SETTLEMENTS = DEFS.map((d, i) => ({ ...d, locs: d.locs || [], id: i, zone: d.zone || 1, lots: [], walls: [], props: [], farms: [], gates: [] }));
export const ROADS = [];
const ang = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);

function streetsOf(t) { // directions des routes (alignées sur les voisins) + ruelles dans les plus grands vides angulaires
  const k = KIND[t.key], out = [];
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

const crowded = (t, x, y) => t.lots.some((l) => Math.hypot(l.x - x, l.y - y) < 3.8); // maisons tournées en biais : jamais deux toits qui se chevauchent

function lotsAlong(t, pt, si, rank, from, to, len) { // maisons des deux côtés, face à la rue, 1 ou 2 rangées
  const k = KIND[t.key], lim = k.wall ? t.r - 1.2 : t.r + 0.6;
  for (let d = from; d <= to; d += k.step) {
    const u = d / len, p = pt(u), q = pt(Math.min(1, u + 0.02)), tx = q[0] - p[0], ty = q[1] - p[1], tl = Math.hypot(tx, ty) || 1;
    for (let side = -1; side <= 1; side += 2) for (let row = 0; row < k.rows; row++) {
      if (hf(t.id * 31 + si, Math.round(d * 10), side + row * 3) < (row ? 0.35 : 0.08)) continue; // dents creuses : jardins, venelles
      const nx = -ty / tl * side, ny = tx / tl * side, off = 2.5 + row * 3.3;
      const lx = Math.round(p[0] + nx * off), ly = Math.round(p[1] + ny * off);
      if (Math.hypot(lx - t.x, ly - t.y) > lim || !freeRect(lx, ly, 1) || crowded(t, lx, ly)) continue;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) put(lx + dx, ly + dy, TC.LOT);
      t.lots.push({ x: lx, y: ly, rot: Math.atan2(-nx, -ny), door: [Math.round(lx - nx * 2), Math.round(ly - ny * 2)], d: Math.hypot(lx - t.x, ly - t.y) / Math.max(1, t.r), rank, row, si, loc: null, kind: 'house' });
    }
  }
}

function doors(t) { // porte = case de rue la plus proche devant la façade (ancre PNJ, position des LOCATIONS)
  for (const l of t.lots) {
    const px = l.x + Math.sin(l.rot) * 2, py = l.y + Math.cos(l.rot) * 2; let bd = 1e9;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const x = Math.round(px) + dx, y = Math.round(py) + dy, d = (x - px) ** 2 + (y - py) ** 2; if (at(x, y) >= TC.ROAD && d < bd) { bd = d; l.door = [x, y]; } }
  }
}

function layout(t) {
  const k = KIND[t.key];
  disk(t.x, t.y, t.r + 1.5, TC.TOWN);
  if (k.plan) { // ville close ou cité : tracé en damier, quartiers, mobilier urbain
    const sp = planTown(t, LINKS.filter(([a, b]) => a === t.id || b === t.id).map(([a, b]) => ({ a: ang(t, SETTLEMENTS[a === t.id ? b : a]), to: a === t.id ? b : a })));
    doors(t); dressTown(t, sp.sort((p, q) => p.a - q.a), k); urbanDress(t); return;
  }
  const st = streetsOf(t), gr = t.kind === 'cross' ? 0 : t.kind === 'village' ? 2 : 1; // arbres du commun, plantés avant le pavé
  if (t.kind === 'cross') disk(t.x, t.y, 2.5, TC.CLEAR);
  t.green = []; for (let i = 0; i < gr; i++) { const a = hf(t.id, 5) * 6.28 + i * 2.6; if (plant(t.x + Math.cos(a) * (k.pr - 1.1), t.y + Math.sin(a) * (k.pr - 1.1))) t.green.push(a); }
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
  doors(t); assign(t);
  dressTown(t, st, k); // statut social, arrière-cours, fermes + chemins, mobilier, éclairage (settle_dress.js)
}

function infill(t, k) { // remplissage des îlots : toute parcelle libre qui touche une rue reçoit une maison tournée vers elle
  const lim = k.wall ? t.r - 1.2 : t.r * 0.8;
  for (let y = Math.ceil(t.y - lim); y <= t.y + lim; y++) for (let x = Math.ceil(t.x - lim); x <= t.x + lim; x++) {
    if (Math.hypot(x - t.x, y - t.y) > lim || !freeRect(x, y, 1) || (!k.wall && hf(x, y, 17) < 0.45) || crowded(t, x, y)) continue;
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
  for (const key of t.shops || []) { // échoppes des bourgs lointains : même logique de quartier, sans LOCATIONS (lot.shop)
    const [rank, dd] = ROLE[key] || [0, 0.5]; let best = null, bs = 1e9;
    for (const l of t.lots) { if (l.loc || l.shop) continue; const sc = Math.abs(l.d - dd) + (rank && l.rank !== rank ? 0.6 : 0) + l.row * 0.3; if (sc < bs) { bs = sc; best = l; } }
    if (best) best.shop = key;
  }
}

function road(a, b, wide) { // sinueuse : déplacement du point milieu (4 niveaux), départ/arrivée aux portes
  const pa = a.kind === 'cross' ? [a.x, a.y] : a.gates.find((g) => (g.to ? g.to.includes(b.id) : Math.abs(g.a - ang(a, b)) < 1e-6)) || { x: a.x, y: a.y }, pb = b.kind === 'cross' ? [b.x, b.y] : b.gates.find((g) => (g.to ? g.to.includes(a.id) : Math.abs(g.a - ang(b, a)) < 1e-6)) || { x: b.x, y: b.y };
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
      const fx = p[0] + (q[0] - p[0]) * u / l, fy = p[1] + (q[1] - p[1]) * u / l, nx = -(q[1] - p[1]) / l, ny = (q[0] - p[0]) / l;
      for (const o of wide ? [-1, 0, 1] : [-0.5, 0.5]) { // chaussée large et lisible : 3 cases vers une ville, 2 sinon
        const rx = Math.round(fx + nx * o), ry = Math.round(fy + ny * o);
        if (at(rx, ry) < TC.TOWN || at(rx, ry) === TC.FARM) put(rx, ry, TC.ROAD);
      }
    }
  }
  const rd = (x, y) => at(x, y) >= TC.ROAD, free = (x, y) => at(x, y) < TC.TOWN || at(x, y) === TC.FARM;
  for (let i = 0; i < out.length; i += 2) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { // chaussée sans trou ni pincement en diagonale : un pont se traverse d'une rive à l'autre
    const x = out[i] + dx, y = out[i + 1] + dy;
    if (!rd(x, y)) { if (free(x, y) && ((rd(x - 1, y) && rd(x + 1, y)) || (rd(x, y - 1) && rd(x, y + 1)))) put(x, y, TC.ROAD); continue; }
    for (const sy of [-1, 1]) if (rd(x + 1, y + sy) && !rd(x + 1, y) && !rd(x, y + sy) && free(x + 1, y)) put(x + 1, y, TC.ROAD);
  }
  const m = wide ? 2 : 1; // accotements sans arbres (une case au-delà de la chaussée)
  for (let i = 0; i < out.length; i += 2) for (let dy = -m - 1; dy <= m + 1; dy++) for (let dx = -m - 1; dx <= m + 1; dx++) if (dx * dx + dy * dy <= (m + 1) ** 2) put(out[i] + dx, out[i + 1] + dy, TC.CLEAR);
  ROADS.push({ a: a.key, b: b.key, pts, cells: out, wide: wide ? 1 : 0 });
}

for (const t of SETTLEMENTS) layout(t);
for (const [a, b] of LINKS) road(SETTLEMENTS[a], SETTLEMENTS[b], KIND[SETTLEMENTS[a].key].plan || KIND[SETTLEMENTS[b].key].plan);
layoutSites(SETTLEMENTS, ROADS); // auberge-relais, camps, autel, repaire (settle_sites.js)
layoutFeats(SETTLEMENTS, KIND); // mares, port, vergers, pâtures, chantier de coupe, mine, tour de guet (settle_feat.js)
for (const t of SETTLEMENTS) if (t.plan) posterns(t); // sentier qui traverse l'enceinte : poterne (settle_plan.js)

export const LOC_POS = {}; // clé de lieu -> case devant la porte (accessible), lue par data_world LOCATIONS
for (const t of SETTLEMENTS) {
  if (t.market) LOC_POS.market = [Math.round(t.market[0]) + 1, Math.round(t.market[1])];
  for (const l of t.lots) if (l.loc) LOC_POS[l.loc] = l.door;
}
