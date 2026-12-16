// www/src/ward_posts.js — Postes du guet (pur, 0 DOM/Three/aléa) : où se tient chaque garde de nuit. Portes des villes closes (dedans,
// face au dehors), rondes sur le chemin de ronde d'une tour à la suivante (on monte par l'escalier de la tour, côté ville), tours de guet
// des villages, du péage et des repaires, entrées des villages, feu du hameau. Calculés une fois par monde (s.wd.P), jamais sauvegardés.
// Le chemin de ronde = les cases de l'enceinte (mur et porte : on passe au-dessus du portail), dans l'ordre du tour.
import { TC, townCell } from './settlement.js';
import { wd, placeById, placeKind } from './ward.js';

export const LIFT = Object.freeze({ wall: 2.95, pal: 1.75, tower: 3 }); // m : chemin de ronde de pierre, passerelle derrière les pieux, plate-forme de la tour
export const cellKey = (x, y) => (x + 4096) * 8192 + (y + 4096);
const r2 = (x, y) => [Math.round(x), Math.round(y)];
const wallish = (c) => c === TC.WALL || c === TC.GATE;
const BEAT_POST = Object.freeze({ k: 'beat' });

// Cases de l'enceinte triées par angle autour du centre (le tour du chemin de ronde).
export function ringOf(t) {
  if (!t || !t.walls || !t.walls.some((w) => w.k === 'wall' || w.k === 'pal')) return null;
  const R = (t.plan ? t.plan.W * 1.45 : t.r + 1) + 2, out = [];
  for (let y = Math.floor(t.y - R); y <= t.y + R; y++) for (let x = Math.floor(t.x - R); x <= t.x + R; x++) if (wallish(townCell(x, y))) out.push([x, y, Math.atan2(y - t.y, x - t.x)]);
  out.sort((a, b) => a[2] - b[2] || Math.hypot(a[0] - t.x, a[1] - t.y) - Math.hypot(b[0] - t.x, b[1] - t.y));
  return out.map((c) => [c[0], c[1]]);
}

// Case libre au pied d'un ouvrage, côté intérieur du lieu : l'escalier de la tour.
function baseOf(s, t, x, y) {
  const c = Math.hypot(t.x - x, t.y - y) < 1.5 && t.camp ? t.camp : [t.x, t.y], dx = c[0] - x, dy = c[1] - y, l = Math.hypot(dx, dy) || 1;
  for (let u = 1.2; u <= 5.5; u += 0.5) for (const sd of [0, 1, -1, 2, -2]) {
    const bx = Math.round(x + (dx * u - dy * sd * 0.8) / l), by = Math.round(y + (dy * u + dx * sd * 0.8) / l);
    if (wallish(townCell(bx, by)) || (s.blocked && s.blocked(bx, by))) continue;
    return [bx, by];
  }
  return null;
}
function freeNear(s, x, y) {
  for (let r = 0; r <= 2; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (!(s.blocked && s.blocked(x + dx, y + dy))) return [x + dx, y + dy];
  return [x, y];
}
const out = (t, x, y, k = 4) => { const l = Math.hypot(x - t.x, y - t.y) || 1; return r2(x + (x - t.x) / l * k, y + (y - t.y) / l * k); };
function spread(n) { const o = []; for (let b = 1; o.length < n; b *= 2) for (let i = 0; i < b && o.length < n; i++) { const k = Math.floor(((2 * i + 1) * n) / (2 * b)); if (!o.includes(k)) o.push(k); } for (let i = 0; i < n; i++) if (!o.includes(i)) o.push(i); return o; }

// Postes d'un lieu : { id, kind, ring (cases), set (case -> rang), lift (m), posts: [{ k, x, y, fx, fy, top, a, b }], day } dans l'ordre où on les tient.
// k : gate (porte), ronde (tour + tronçon de chemin de ronde a -> b), tower (tour de guet seule), entry (entrée), fire (feu), work (poste d'origine),
// beat (ronde à pied d'un point à l'autre du lieu, patrol.js).
export function postsOf(s, id) {
  const W = wd(s); if (W.P[id]) return W.P[id];
  const t = placeById(id), kind = placeKind(id), P = { id, kind, ring: null, set: null, lift: 0, posts: [] };
  W.P[id] = P; if (!t) return P;
  const ring = ringOf(t);
  if (ring && ring.length > 8) { P.ring = ring; P.set = new Map(ring.map((c, k) => [cellKey(c[0], c[1]), k])); P.lift = t.pal ? LIFT.pal : LIFT.wall; }
  const gates = [], rondes = [], towers = [], entries = [];
  for (const w of t.walls || []) if (w.k === 'gate' && !w.post) { const g = r2(t.x + (w.x - t.x) * 0.86, t.y + (w.y - t.y) * 0.86), f = out(t, w.x, w.y, 3); gates.push({ k: 'gate', x: g[0], y: g[1], fx: f[0], fy: f[1] }); }
  if (P.ring) {
    const n = P.ring.length, idx = [];
    for (const w of t.walls) if (w.k === 'tower') { let b = 0, bd = 1e9; P.ring.forEach((c, k) => { const d = (c[0] - w.x) ** 2 + (c[1] - w.y) ** 2; if (d < bd) { bd = d; b = k; } }); if (bd < 9 && !idx.some((k) => Math.min(Math.abs(k - b), n - Math.abs(k - b)) < 3)) idx.push(b); }
    idx.sort((a, b) => a - b);
    for (const j of spread(idx.length)) {
      const a = idx[j], b = idx[(j + 1) % idx.length], c = P.ring[a], base = baseOf(s, t, c[0], c[1]), f = out(t, c[0], c[1]);
      if (base) rondes.push({ k: 'ronde', x: base[0], y: base[1], top: c, a, b: b === a ? (a + Math.floor(n / 4)) % n : b, fx: f[0], fy: f[1] });
    }
  }
  for (const p of t.props || []) if (p.k === 'watchtower_z2') { const top = r2(p.x, p.y), base = baseOf(s, t, top[0], top[1]), f = out(t, top[0], top[1], 5); if (base) towers.push({ k: 'tower', x: base[0], y: base[1], top, fx: f[0], fy: f[1] }); }
  if (!t.walls || !t.walls.length) for (const g of t.gates || []) if (g.a !== undefined && t.r > 0) { const e = freeNear(s, Math.round(g.x), Math.round(g.y)); entries.push({ k: 'entry', x: e[0], y: e[1], fx: Math.round(g.x + Math.cos(g.a) * 4), fy: Math.round(g.y + Math.sin(g.a) * 4) }); }
  const fire = t.camp || [Math.round(t.x), Math.round(t.y)];
  const F = { k: 'fire', x: fire[0], y: fire[1], fx: fire[0], fy: fire[1] + 1 };
  if (kind === 'city' || kind === 'town' || kind === 'fort') { // nuit : une porte, un tronçon de ronde, une porte… ; jour : les portes d'abord
    for (let i = 0; i < Math.max(gates.length, rondes.length); i++) { if (gates[i]) P.posts.push(gates[i]); if (rondes[i]) P.posts.push(rondes[i]); if (i === 0) P.posts.push(BEAT_POST); } // la porte, le rempart, une ronde à pied…
    P.posts.push(...towers); if (gates.length) P.day = [...gates, BEAT_POST, ...rondes, ...towers];
  }
  else if (kind === 'village') P.posts.push(...entries, BEAT_POST, ...towers, F);
  else if (kind === 'hamlet') P.posts.push(F, ...entries);
  else if (kind === 'cross') P.posts.push(F);
  else P.posts.push(...towers, ...(kind === 'camp' ? [BEAT_POST] : []), { k: 'work' }); // repaire : la tour, puis le tour de la palissade
  if (!P.posts.length) P.posts.push(F);
  return P;
}

// Poste du garde i (ext.wp, rang dans son quart) : objet de postsOf, ou null s'il n'est pas du guet.
export function postOf(s, i) {
  const e = s.ext && s.ext[i]; if (!e || e.town === undefined) return null;
  const P = postsOf(s, e.town), L = e.qt === 2 && P.day ? P.day : P.posts; if (!L.length) return null;
  return L[(e.wp | 0) % L.length];
}

// Lieu dont (x, y) est une case du chemin de ronde (ou le haut d'une tour de guet) : { P, k (rang sur le tour, -1 pour une tour seule), post }.
export function wallSpot(s, x, y) {
  const W = wd(s), key = cellKey(x, y);
  for (const id in W.P) { const P = W.P[id]; if (P.set && P.set.has(key)) return { P, k: P.set.get(key), post: null }; for (const q of P.posts) if (q.k === 'tower' && q.top[0] === x && q.top[1] === y) return { P, k: -1, post: q }; }
  return null;
}
