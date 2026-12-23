// www/src/settle_village.js — Villages, hameaux et forts : plusieurs façons de pousser, tirées par la graine et par le pays (pur).
//   star   en étoile autour du puits (rues vers les routes + ruelles dans les vides)
//   street village-rue : une grand-rue traverse le bourg, les maisons s'y alignent des deux côtés
//   green  village-rond : maisons en couronne autour d'un pré commun (arbres, puits), les chemins le traversent
//   shore  village de berge : la rue suit la rive de l'eau toute proche (lac, rivière)
// Le fort (o.wall) garde son enceinte, ovale et tournée selon la graine. Sortie : t.form, t.lots, t.walls, t.gates, t.green, rues.
import { TC, hf, put, at, disk, freeRect, plant, planted } from './settle_grid.js';
import { toward } from './settle_land.js';

const TAU = Math.PI * 2, off = (a, b) => Math.abs(((a - b) % TAU + TAU * 1.5) % TAU - Math.PI); // écart entre deux caps, 0..π
const crowded = (t, x, y) => t.lots.some((l) => Math.hypot(l.x - x, l.y - y) < 3.8); // maisons en biais : jamais deux toits qui se chevauchent

export function formOf(t, k) { // façon de pousser : l'eau proche attire la rue de berge ; sinon la graine choisit
  if (t.kind === 'cross') return 'star';
  if (k.wall) return 'fort';
  const w = toward(t.x, t.y, t.r + 1, t.r + 11, 'wet'), h = hf(t.id, 0x6f, 71);
  if (w !== null && h < 0.62) { t.shore = w; return 'shore'; }
  return h < 0.34 ? 'star' : h < 0.7 ? 'street' : 'green';
}

function streetsOf(t, k, roads) { // rues des routes (cap exact vers le voisin) + ruelles selon la forme du bourg
  const out = roads.map((r) => ({ a: r.a, road: 1 })), f = t.form, lane = (a, axis) => out.push({ a, road: 0, axis });
  if (f === 'street' || f === 'shore') { // axe : la grand-rue (cap de la première route) ou la rive (perpendiculaire à l'eau)
    const ax = f === 'shore' ? t.shore + Math.PI / 2 : out[0].a; t.axis = ax;
    for (const a of [ax, ax + Math.PI]) { const s = out.find((q) => off(q.a, a) < 0.55); if (s) s.axis = 1; else lane(a + (hf(t.id, 3, a * 10) - 0.5) * 0.2, 1); }
  } else if (f === 'green') { if (out.length < 2) lane(out[0].a + Math.PI + (hf(t.id, 4) - 0.5) * 0.8, 0); }
  out.sort((p, q) => p.a - q.a);
  const want = f === 'star' || f === 'fort' ? k.streets : 0;
  while (out.length < want) { // ruelles dans les plus grands vides angulaires
    let gi = 0, gap = -1;
    for (let i = 0; i < out.length; i++) { const n = out[(i + 1) % out.length], g = ((n.a - out[i].a + TAU * 2) % TAU) || TAU; if (g > gap) { gap = g; gi = i; } }
    out.splice(gi + 1, 0, { a: out[gi].a + gap * (0.42 + hf(t.id, out.length, 3) * 0.16), road: 0 });
  }
  const main = out.findIndex((s) => s.road);
  return out.map((s, i) => ({ ...s, rank: s.axis ? 1 : s.road ? (i === main ? 1 : 2) : 3 }));
}

function curve(t, s, L) { // point de rue à l'abscisse u ∈ [0,1] : arc doux (ventre), extrémités fixes
  const dx = Math.cos(s.a), dy = Math.sin(s.a);
  return (u) => { const b = Math.sin(Math.PI * u) * s.bend; return [t.x + dx * L * u - dy * b, t.y + dy * L * u + dx * b]; };
}

function lotsAlong(t, k, pt, si, rank, from, to, len, step) { // maisons des deux côtés, face à la rue, 1 ou 2 rangées
  const lim = k.wall ? t.r - 1.2 : t.r + 0.6;
  for (let d = from; d <= to; d += step) {
    const u = d / len, p = pt(u), q = pt(Math.min(1, u + 0.02)), tx = q[0] - p[0], ty = q[1] - p[1], tl = Math.hypot(tx, ty) || 1;
    for (let side = -1; side <= 1; side += 2) for (let row = 0; row < k.rows; row++) {
      if (hf(t.id * 31 + si, Math.round(d * 10), side + row * 3) < (row ? 0.35 : 0.08)) continue; // dents creuses : jardins, venelles
      const nx = -ty / tl * side, ny = tx / tl * side, o = 2.5 + row * 3.3;
      const lx = Math.round(p[0] + nx * o), ly = Math.round(p[1] + ny * o);
      if (Math.hypot(lx - t.x, ly - t.y) > lim || !freeRect(lx, ly, 1) || crowded(t, lx, ly)) continue;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) put(lx + dx, ly + dy, TC.LOT);
      t.lots.push({ x: lx, y: ly, rot: Math.atan2(-nx, -ny), door: [Math.round(lx - nx * 2), Math.round(ly - ny * 2)], d: Math.hypot(lx - t.x, ly - t.y) / Math.max(1, t.r), rank, row, si, loc: null, kind: 'house' });
    }
  }
}

function infill(t, k, loose) { // toute parcelle libre qui touche une rue reçoit une maison tournée vers elle (près de l'axe pour un village-rue) ; loose : partout
  const lim = k.wall ? t.r - 1.2 : t.r * (loose ? 0.96 : 0.8), ax = t.axis, band = ax !== undefined && !loose ? 5.2 : 1e9, cx = Math.cos(ax || 0), cy = Math.sin(ax || 0);
  for (let y = Math.ceil(t.y - lim); y <= t.y + lim; y++) for (let x = Math.ceil(t.x - lim); x <= t.x + lim; x++) {
    if (Math.hypot(x - t.x, y - t.y) > lim || Math.abs((x - t.x) * cy - (y - t.y) * cx) > band || !freeRect(x, y, 1) || (!k.wall && !loose && hf(x, y, 17) < 0.45) || crowded(t, x, y)) continue;
    let fx = 0, fy = 0, bd = 9;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const c = at(x + dx, y + dy), d = dx * dx + dy * dy; if ((c === TC.STREET || c === TC.PLAZA) && d < bd) { bd = d; fx = dx; fy = dy; } }
    if (bd > 8) continue;
    const l = Math.hypot(fx, fy);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) put(x + dx, y + dy, TC.LOT);
    t.lots.push({ x, y, rot: Math.atan2(fx, fy), door: [Math.round(x + fx / l * 2), Math.round(y + fy / l * 2)], d: Math.hypot(x - t.x, y - t.y) / t.r, rank: 3, row: 0, si: 8, loc: null, kind: 'house' });
  }
}

function rampart(t, st) { // enceinte du fort : ovale, grand axe tourné par la graine ; portes = routes qui la traversent ; tours régulières
  const n = Math.round(TAU * t.r / 2), ph = hf(t.id, 7) * 6.28, ecc = 0.04 + hf(t.id, 8) * 0.12, R = (a) => t.r * (1 + ecc * Math.cos(2 * (a - ph))) + Math.sin(a * 3 + ph) * 0.4;
  for (let i = 0; i < n * 3; i++) { const a = (i / (n * 3)) * TAU; put(t.x + Math.cos(a) * R(a), t.y + Math.sin(a) * R(a), TC.WALL); }
  const tw = Math.max(2, Math.round(n / (5 + Math.floor(hf(t.id, 9) * 3)))), P = (i) => { const a = (i / n) * TAU; return [t.x + Math.cos(a) * R(a), t.y + Math.sin(a) * R(a)]; };
  const side = (p, q) => { const dx = q[0] - p[0], dy = q[1] - p[1]; return { x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2, rot: -Math.atan2(-dx, dy) - Math.PI / 2, len: Math.hypot(dx, dy) }; }; // corde de l'ovale : son milieu, son cap (le long du mur, pas du rayon)
  const S = [], HW = 1.6, jamb = (s, d) => { const p = P(s.i); return [p[0] - Math.sin(s.a) * HW * d, p[1] + Math.cos(s.a) * HW * d]; }; // une porte regarde sa route (cap du rayon) : le mur vient à ses piles
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, gate = st.some((s) => s.road && off(a, s.a) < 1.6 / t.r); if (gate && S.length && S[S.length - 1].gate && S[S.length - 1].i === i - 1) continue; if (gate || i % tw === (tw >> 1)) S.push({ i, gate, a }); } // une seule porte par route
  S.forEach((s, j) => { // tours et portes, dans l'ordre ; entre elles, des pans égaux qui se touchent bout à bout, de cœur de tour à cœur de tour
    const p = P(s.i), e = S[(j + 1) % S.length], i0 = s.i + (s.gate ? HW / 2 : 0), i1 = e.i + (j + 1 < S.length ? 0 : n) - (e.gate ? HW / 2 : 0), m = Math.max(1, Math.round(i1 - i0)), V = (q) => (q === 0 && s.gate ? jamb(s, 1) : q === m && e.gate ? jamb(e, -1) : P(i0 + (i1 - i0) * q / m));
    t.walls.push({ x: p[0], y: p[1], rot: s.gate ? -s.a - Math.PI / 2 : side(P(s.i - 0.5), P(s.i + 0.5)).rot, k: s.gate ? 'gate' : 'tower', a: s.a });
    if (i1 - i0 > 0.2) for (let q = 0; q < m; q++) { const c = side(V(q), V(q + 1)); t.walls.push({ x: c.x, y: c.y, rot: c.rot, k: 'wall', a: ((i0 + (i1 - i0) * (q + 0.5) / m) / n) * TAU, sx: c.len * 1.03 }); }
  });
}

function common(t, k) { // pré commun du village-rond : couronne de maisons tournées vers lui, chemin de ronde devant les portes
  const g = Math.max(3.4, t.r * 0.36), R = g + 3, n = Math.floor(TAU * R / 4.3), a0 = hf(t.id, 12) * TAU;
  for (let a = 0; a < TAU; a += 0.3 / g) put(t.x + Math.cos(a) * (g + 0.6), t.y + Math.sin(a) * (g + 0.6), TC.STREET);
  for (let i = 0; i < n; i++) {
    const a = a0 + i * TAU / n, lx = Math.round(t.x + Math.cos(a) * R), ly = Math.round(t.y + Math.sin(a) * R);
    if (!freeRect(lx, ly, 1) || crowded(t, lx, ly)) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) put(lx + dx, ly + dy, TC.LOT);
    t.lots.push({ x: lx, y: ly, rot: Math.atan2(-Math.cos(a), -Math.sin(a)), door: [Math.round(lx - Math.cos(a) * 2), Math.round(ly - Math.sin(a) * 2)], d: R / Math.max(1, t.r), rank: 2, row: 0, si: 9, loc: null, kind: 'house' });
  }
  return g;
}

// Trace le bourg t (gabarit k, routes [{ a, to }]) et rend ses rues [{ a, road, rank, bend, pt, L, end }] pour l'habillage.
export function villagePlan(t, k, roads) {
  t.form = formOf(t, k);
  const st = streetsOf(t, k, roads), f = t.form, gr = t.kind === 'cross' ? 0 : f === 'green' ? 3 : t.kind === 'village' ? 2 : 1;
  const pr = f === 'green' ? 1.7 : f === 'street' || f === 'shore' ? k.pr * 0.8 : k.pr; t.pr = pr;
  if (t.kind === 'cross') disk(t.x, t.y, 2.5, TC.CLEAR);
  t.green = []; // arbres du commun, plantés avant le pavé
  for (let i = 0; i < gr; i++) { const a = hf(t.id, 5) * 6.28 + i * (f === 'green' ? 2.1 : 2.6), d = f === 'green' ? 2.6 + hf(t.id, 6, i) : pr - 1.1; if (plant(t.x + Math.cos(a) * d, t.y + Math.sin(a) * d)) t.green.push(a); }
  disk(t.x, t.y, pr, TC.PLAZA);
  if (k.wall) rampart(t, st);
  st.forEach((s, si) => {
    s.bend = (hf(t.id, si, 11) - 0.5) * t.r * (s.axis ? 0.22 : 0.35);
    const L = s.road ? t.r + 2 : t.r * (k.wall ? 0.86 : s.axis ? 1.12 : 1.05), pt = curve(t, s, L);
    for (let u = 0; u <= 1; u += 0.5 / L) { const p = pt(u); put(p[0], p[1], TC.STREET); if (s.road && k.wall) put(p[0] - Math.sin(s.a) * 0.8, p[1] + Math.cos(s.a) * 0.8, TC.STREET); }
    s.end = pt(1); if (s.road) t.gates.push({ x: s.end[0], y: s.end[1], a: s.a });
    s.pt = pt; s.L = L; if (s.rank === 1) (t.high || (t.high = [])).push({ pt, L }); // la grand-rue : élargie par endroits (villagePlan.wear)
  });
  const g = f === 'green' ? common(t, k) : 0, axial = f === 'street' || f === 'shore';
  st.forEach((s, si) => { // village-rue : maisons serrées sur l'axe, rares sur les chemins de traverse ; village-rond : au-delà de la couronne
    const from = g ? g + 6.4 : pr + 2.2, to = axial && !s.axis ? Math.min(s.L - 1, pr + 6) : s.L - 1;
    lotsAlong(t, k, s.pt, si, s.rank, from, to, s.L, axial && s.axis ? Math.min(k.step, 3.7) : k.step);
  });
  if (t.kind !== 'cross' && !g) infill(t, k);
  if (t.kind !== 'cross' && t.lots.length < (t.kind === 'village' ? 7 : 5)) infill(t, k, 1); // bourg trop maigre : on bâtit partout où passe une rue
  return st;
}

// Une fois tout posé (settlement.js) : la place perd son rond parfait, la grand-rue s'élargit par tronçons, le coin des
// croisements s'use. Seulement sur l'herbe du bourg (put ne fait que monter un code) : rien de bâti ne bouge.
villagePlan.wear = (t) => {
  const soft = (x, y) => { // herbe libre, à une case au moins des maisons (une grande pièce s'étend : room_fit.js)
    const c = at(x, y); if (c > TC.TOWN || c === TC.NONE || planted(Math.round(x), Math.round(y))) return false;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (at(x + i, y + j) === TC.LOT) return false; return true;
  }, rim = (a) => { // rayon de la place selon le cap : bruit lent fermé sur lui-même
    const u = ((a / TAU) % 1 + 1) % 1 * 7, i = Math.floor(u), f = u - i, s = f * f * (3 - 2 * f); return hf(t.id, i % 7, 0x51) * (1 - s) + hf(t.id, (i + 1) % 7, 0x51) * s; };
  const R = t.pr * 1.75 + 1, out = [];
  for (let y = Math.ceil(t.y - R); y <= t.y + R; y++) for (let x = Math.ceil(t.x - R); x <= t.x + R; x++) if (Math.hypot(x - t.x, y - t.y) <= t.pr * (0.95 + rim(Math.atan2(y - t.y, x - t.x)) * 0.8) && soft(x, y)) out.push(x, y, TC.PLAZA);
  for (const h of t.high || []) for (let u = (t.pr + 1) / h.L; u < 0.97; u += 0.4 / h.L) { // tronçons à deux cases
    const n = Math.floor(u * h.L / 4), p = h.pt(u), q = h.pt(Math.min(1, u + 0.03)), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, sd = hf(t.id, n >> 1, 0x52) < 0.5 ? 1 : -1; if (hf(t.id, n, 0x53) < 0.45) continue;
    const x = Math.round(p[0] - (q[1] - p[1]) / l * sd), y = Math.round(p[1] + (q[0] - p[0]) / l * sd); if (soft(x, y)) out.push(x, y, TC.STREET);
  }
  for (let y = Math.ceil(t.y - t.r); y <= t.y + t.r; y++) for (let x = Math.ceil(t.x - t.r); x <= t.x + t.r; x++) { // angle rentrant de deux chemins : l'herbe y est usée
    if (!soft(x, y)) continue; const g = (i, j) => (at(x + i, y + j) >= TC.ROAD && at(x + i, y + j) !== TC.GATE ? 1 : 0);
    if ((g(1, 0) + g(-1, 0) === 1 && g(0, 1) + g(0, -1) === 1 && g(1, 1) + g(1, -1) + g(-1, 1) + g(-1, -1) >= 2 && hf(x, y, 0x54) < 0.6) || g(1, 0) + g(-1, 0) + g(0, 1) + g(0, -1) >= 3) out.push(x, y, TC.STREET);
  }
  for (let i = 0; i < out.length; i += 3) put(out[i], out[i + 1], out[i + 2]);
};
