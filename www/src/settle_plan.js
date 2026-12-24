// www/src/settle_plan.js — Villes et cités tracées (pur, ZÉRO import hors settle_grid) : là où hameaux et villages poussent en
// étoile autour d'un puits (settlement.js), la ville close et la cité sont dessinées : enceinte à pans coupés, portes flanquées
// de tours, avenues dallées de la porte à la grand-place, rues en damier, chemin de ronde, îlots de maisons alignées dos à dos
// et quartiers par fonction (marché, parvis du temple, place d'armes, artisans, auberges, beaux quartiers, bas-quartiers).
// Sortie : même contrat que les bourgs organiques (t.lots, t.walls, t.gates, t.market) + t.sq (places) et lot.q (quartier).
import { TC, hf, put, at, freeRect, fillRect, pave, plant } from './settle_grid.js';
import { fitWall } from './settle_wall.js';

export const PLAN = { // gabarits (t.plan = le tracé réel du bourg, varié par la graine) : W demi-largeur de l'enceinte, c pan coupé, lines = rues (écart au centre), rd = chemin de ronde
  city: { W: 20, c: 7, lines: [-14, -5, 5, 14], av: 5, rd: 18 },
  town: { W: 13, c: 4, lines: [-4, 4], av: 4, rd: 12 }
};
// Quartier d'un îlot selon sa place (u vers la grande porte, v à sa droite) : cité 5 x 5 îlots, ville 3 x 3.
function vary(t, B) { // chaque ville close a son tracé : pans coupés plus ou moins larges, îlots inégaux, quartiers en miroir (graine)
  const h = (n) => hf(t.id, 0x70 + n, 37), city = t.kind === 'city', W = B.W + (h(1) < 0.5 ? 0 : 1), o = city && W > B.W ? 1 : 0; // jamais plus serré que le gabarit : les îlots gardent leurs cours
  const lines = city ? [-(14 + (o && h(3) < 0.5 ? 1 : 0)), -B.av, B.av, 14 + (o && h(4) < 0.5 ? 1 : 0)] : B.lines; // enceinte plus large seulement : la couronne des bas-quartiers garde un rang de masures
  return { W, c: B.c + Math.round((h(2) - 0.5) * (city ? 5 : 2.4)), lines, av: B.av, rd: W - (B.W - B.rd), flip: h(5) < 0.5 ? -1 : 1 };
}
const QUART = {
  city: (u, v) => (Math.abs(u) === 2 || Math.abs(v) === 2 ? 'low' : u === 1 ? ['inn', 'market', 'arms'][v + 1] : u === -1 ? ['noble', 'temple', 'craft'][v + 1] : 'bourg'),
  town: (u, v) => (u && v ? (u > 0 ? 'low' : v > 0 ? 'arms' : 'bourg') : u === 1 ? 'inn' : u === -1 ? 'temple' : v === 1 ? 'craft' : 'bourg')
};
const WANT = { temple: 'temple', cemetery: 'temple', bathhouse: 'bourg', herbalist: 'bourg', tavern: 'inn', tavern_port: 'inn', stable: 'inn',
  smithy: 'craft', mill: 'craft', barracks: 'arms', prison: 'arms', black_market: 'low' };
const TIER = { noble: 2, temple: 2, bourg: 1, inn: 1, craft: 1, arms: 1, low: 0 };
const SIDE = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // est, sud, ouest, nord (y vers le sud)

export function octo(W, c, step, f) { // parcourt l'octogone : f(x, y, angle de la normale sortante, longueur du tronçon, sommet de départ ou null)
  const V = [[W, c - W], [W, W - c], [W - c, W], [c - W, W], [-W, W - c], [-W, c - W], [c - W, -W], [W - c, -W]];
  V.forEach((p, e) => {
    const q = V[(e + 1) % 8], L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(L / step));
    for (let i = 0; i < n; i++) f(p[0] + (q[0] - p[0]) * (i + 0.5) / n, p[1] + (q[1] - p[1]) * (i + 0.5) / n, e * Math.PI / 4, L / n, i ? null : p);
  });
}

function gatesOf(t, P, links, all) { // une porte par côté : la route vise la rue du damier la plus proche de son cap
  const G = [];
  for (const l of links) {
    const dx = Math.cos(l.a), dy = Math.sin(l.a), s = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 0 : 2) : dy > 0 ? 1 : 3;
    const old = G.find((g) => g.s === s); if (old) { old.to.push(l.to); old.royal |= l.royal | 0; continue; }
    const tan = s & 1 ? dx : dy; G.push({ s, o: (tan >= 0 ? 1 : -1) * P.av, to: [l.to], road: 1, royal: l.royal | 0 });
  }
  if (all) for (let s = 0; s < 4; s++) if (!G.some((g) => g.s === s)) G.push({ s, o: (hf(t.id, s, 41) < 0.5 ? 1 : -1) * P.av, to: [], road: 0 }); // poterne vers les champs
  const R = G.filter((g) => g.royal).sort((p, q) => p.to[0] - q.to[0]); // Route Royale : portes en vis-à-vis dans le même axe (celle du pont, to -1, commande), avenues en équerre prolongées jusqu'à se croiser
  if (R.length > 1) { if (R[0].s === (R[1].s ^ 2)) R[1].o = R[0].o; else R[0].deep = R[1].deep = 2; }
  for (const g of G) { // centre de la porte : avenue large de 2 cases (la rue o et sa voisine côté dehors)
    const [nx, ny] = SIDE[g.s], m = g.o + Math.sign(g.o) * 0.5;
    g.lx = nx * P.W + (nx ? 0 : m); g.ly = ny * P.W + (ny ? 0 : m); g.a = g.s * Math.PI / 2; g.x = t.x + g.lx; g.y = t.y + g.ly;
  }
  return G;
}

function walls(t, P, G, pal) { // courtine (pierre ou palissade), tours d'angle, porte entre deux tours ; cases WALL sauf dans l'ouverture
  const open = (x, y) => G.some((g) => Math.hypot(x - g.lx, y - g.ly) < 1.25);
  octo(P.W, P.c, 0.34, (x, y) => put(t.x + x, t.y + y, open(x, y) ? TC.GATE : TC.WALL)); // ouverture = cases GATE : herse du portail (interiors.js, doors.js)
  octo(P.W, P.c, pal ? 1 : 2, (x, y, an, len, v) => {
    if (v) t.walls.push({ x: t.x + v[0], y: t.y + v[1], rot: -an - Math.PI / 2, k: 'tower', a: an });
    if (!G.some((g) => Math.hypot(x - g.lx, y - g.ly) < (pal ? 1.4 : 1.9))) t.walls.push({ x: t.x + x, y: t.y + y, rot: -an - Math.PI / 2, k: pal ? 'pal' : 'wall', a: an, sx: len * 1.03 }); // pieu 2 m = 1 case, courtine 4 m = 2 cases
  });
  for (const g of G) {
    const [nx, ny] = SIDE[g.s];
    t.walls.push({ x: g.x, y: g.y, rot: -g.a - Math.PI / 2, k: 'gate', a: g.a, post: g.road ? 0 : 1 }); // post : poterne sans garde
    for (const sd of [-1, 1]) t.walls.push({ x: g.x - ny * sd * 2.6 + nx * 0.5, y: g.y + nx * sd * 2.6 + ny * 0.5, rot: -g.a - Math.PI / 2, k: 'tower', a: g.a });
  }
}

function streets(t, P, G) { // damier borné par le chemin de ronde, avenues dallées porte -> grand-place, place centrale
  const rd = P.rd, lim = 2 * rd - P.c * rd / P.W + 0.5, S = (x, y) => { if (Math.abs(x) + Math.abs(y) <= lim) put(t.x + x, t.y + y, TC.STREET); };
  for (const o of P.lines) for (let u = -rd; u <= rd; u++) { S(o, u); S(u, o); }
  octo(rd, P.c * rd / P.W, 0.34, (x, y) => put(t.x + x, t.y + y, TC.STREET));
  for (const g of G) {
    const [nx, ny] = SIDE[g.s];
    const sd = Math.sign(g.o), city = t.kind === 'city', third = g.royal ? [city ? g.o - sd : g.o + 2 * sd] : []; // Route Royale : une troisième voie, prise à l'îlot qui garde ses maisons
    g.ax = g.o + (g.royal ? (city ? 0 : sd) : sd * 0.5); g.hw = g.royal ? 1.5 : 1; // axe et demi-largeur de l'avenue
    for (let d = -P.av - (g.deep | 0); d <= P.W + 2; d++) for (const o of [g.o, g.o + sd, ...third]) {
      const x = t.x + nx * d + (nx ? 0 : o), y = t.y + ny * d + (ny ? 0 : o); put(x, y, TC.STREET); pave(x, y);
    }
  }
  const p = P.av - 1, tree = t.kind === 'city' ? p - 1 : 0; // grand-place dallée ; quatre arbres en carré dans la cité
  if (tree) for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) plant(t.x + sx * tree, t.y + sy * tree);
  for (let y = -p; y <= p; y++) for (let x = -p; x <= p; x++) { put(t.x + x, t.y + y, TC.PLAZA); pave(t.x + x, t.y + y); }
  t.sq = { plaza: { x0: t.x - p, y0: t.y - p, x1: t.x + p, y1: t.y + p } };
}

function trim(b) { // retire les bords déjà pris par une avenue élargie ou le chemin de ronde
  const row = (y) => { let n = 0; for (let x = b.x0; x <= b.x1; x++) n += at(x, y) >= TC.ROAD; return n * 2 > b.x1 - b.x0; };
  const col = (x) => { let n = 0; for (let y = b.y0; y <= b.y1; y++) n += at(x, y) >= TC.ROAD; return n * 2 > b.y1 - b.y0; };
  while (b.y0 <= b.y1 && row(b.y0)) b.y0++; while (b.y0 <= b.y1 && row(b.y1)) b.y1--;
  while (b.x0 <= b.x1 && col(b.x0)) b.x0++; while (b.x0 <= b.x1 && col(b.x1)) b.x1--;
  return b.x1 - b.x0 >= 2 && b.y1 - b.y0 >= 2;
}

function rows(t, b, q, solo) { // maisons alignées : une rangée si l'îlot est mince, deux rangées dos à dos sinon (cours au milieu)
  const w = b.x1 - b.x0 + 1, h = b.y1 - b.y0 + 1, sx = Math.sign(b.cx), sy = Math.sign(b.cy), out = [];
  const alongX = h <= 4 && w > 4 ? true : w <= 4 && h > 4 ? false : sx && !sy ? false : sy && !sx ? true : hf(b.x0, b.y0, 43) < 0.5;
  const n = alongX ? w : h, deep = alongX ? h : w, m = solo ? 1 : Math.max(1, Math.floor((n + 1) / 4)), a0 = alongX ? b.x0 : b.y0, c0 = alongX ? b.y0 : b.x0, c1 = alongX ? b.y1 : b.x1;
  const ctr = alongX ? sy : sx, one = deep <= 4, faces = one ? [ctr || 1] : [-1, 1]; // rangée unique : façade vers le centre de la ville
  for (const f of faces) for (let i = 0; i < m; i++) {
    const al = m === 1 ? a0 + Math.round((n - 1) / 2) : a0 + 1 + Math.round(i * (n - 3) / (m - 1)), ac = one ? (ctr >= 0 ? c0 + 1 : c1 - 1) : f < 0 ? c0 + 1 : c1 - 1;
    const fd = one ? -(ctr || 1) : f, x = alongX ? al : ac, y = alongX ? ac : al; // fd : sens de la façade sur l'axe mince
    out.push({ x, y, rot: alongX ? (fd > 0 ? 0 : Math.PI) : fd > 0 ? Math.PI / 2 : -Math.PI / 2, near: one || fd * ctr < 0 ? 1 : 0, q });
  }
  return out;
}

function blocks(t, P, F) { // îlots entre les rues : rôle du quartier, places de marché et d'armes, parvis et jardin du temple
  const cuts = [-P.rd, ...P.lines, P.rd], n = cuts.length - 1, mid = (n - 1) / 2, quart = QUART[t.kind], lim = 2 * P.rd - P.c * P.rd / P.W - 1.5;
  const [fx, fy] = SIDE[F];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const ci = i - mid, cj = j - mid; if (!ci && !cj) continue;
    const b = { x0: t.x + cuts[i] + 1, x1: t.x + cuts[i + 1] - 1, y0: t.y + cuts[j] + 1, y1: t.y + cuts[j + 1] - 1, cx: ci, cy: cj };
    if (!trim(b)) continue;
    const q = quart(ci * fx + cj * fy, (cj * fx - ci * fy) * P.flip); let cand = rows(t, b, q, q === 'temple');
    if (q === 'market') { for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) put(x, y, TC.PLAZA); t.sq.market = b; t.market = [(b.x0 + b.x1) >> 1, (b.y0 + b.y1) >> 1]; continue; }
    if (q === 'temple') { cand = cand.filter((l) => l.near); t.sq.temple = b; } // le temple seul face à la place, jardin clos derrière
    if (q === 'arms' && cand.some((l) => !l.near)) { cand = cand.filter((l) => l.near); t.sq.arms = b; }
    for (const l of cand) {
      const dx = l.x - t.x, dy = l.y - t.y; if (Math.abs(dx) + Math.abs(dy) > lim || !freeRect(l.x, l.y, 1)) continue;
      fillRect(l.x, l.y, 1, TC.LOT);
      const fx2 = Math.sin(l.rot), fy2 = Math.cos(l.rot), av = at(l.x + fx2 * 3, l.y + fy2 * 3) >= TC.ROAD && at(l.x + fx2 * 2, l.y + fy2 * 2) >= TC.ROAD;
      t.lots.push({ x: l.x, y: l.y, rot: l.rot, door: [Math.round(l.x + fx2 * 2), Math.round(l.y + fy2 * 2)], d: Math.hypot(dx, dy) / t.r, rank: av ? 1 : 3, row: 0, si: 0, loc: null, kind: 'house', q, tier: TIER[q], near: l.near });
    }
  }
}

function assign(t) { // chaque bâtiment de fonction dans son quartier, au plus près de la grand-place ; marché de ville sur la place
  const pick = (key, f) => {
    const want = WANT[key] || 'bourg'; let best = null, bs = 1e9;
    for (const l of t.lots) { if (l.loc || l.shop) continue; const sc = l.d + (l.q === want ? 0 : 2) + (l.near ? 0 : 0.3) + (key === 'prison' ? 0.2 : 0); if (sc < bs) { bs = sc; best = l; } }
    if (best) { best[f] = key; best.tier = Math.max(best.tier, 1); }
  };
  for (const key of t.locs) { if (key === 'market') { if (!t.market) t.market = [t.x, t.y - 2]; } else pick(key, 'loc'); }
  for (const key of t.shops || []) pick(key, 'shop');
}

export function posterns(t) { // un sentier (port, mare, mine…) a percé l'enceinte : vraie poterne à la place du pan de mur
  const P = t.plan, seen = [];
  octo(P.W, P.c, 0.34, (x, y, an) => {
    if (at(t.x + x, t.y + y) !== TC.GATE || t.gates.some((g) => Math.hypot(x - g.lx, y - g.ly) < 2.5) || seen.some((q) => Math.hypot(x - q[0], y - q[1]) < 3) || !fitWall.leads({ rot: -an - Math.PI / 2 }, Math.round(t.x + x), Math.round(t.y + y))) return;
    seen.push([x, y]); t.walls = t.walls.filter((w) => w.k === 'tower' || w.k === 'gate' || Math.hypot(w.x - t.x - x, w.y - t.y - y) > (t.pal ? 1.2 : 1.7));
    t.walls.push({ x: t.x + x, y: t.y + y, rot: -an - Math.PI / 2, k: 'gate', a: an, post: 1 });
  });
  return seen.length;
}

export function planTown(t, links) { // links : [{ a: cap de la route, to: id du voisin }], le premier = grande porte
  const P = vary(t, PLAN[t.kind]), pal = t.style === 'wood' || t.style === 'stilt', G = gatesOf(t, P, links, t.kind === 'city');
  t.plan = P; t.pal = pal ? 1 : 0;
  walls(t, P, G, pal); streets(t, P, G); blocks(t, P, G[0].s); assign(t);
  t.gates = G;
  return G.map((g, i) => ({ a: g.a, road: 1, post: g.road ? 0 : 1, rank: i ? 2 : 1, end: [g.x, g.y], g })); // « rues » lues par settle_dress (faubourg, fermes)
}
