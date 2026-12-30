// www/src/ward_posts.js — Postes du guet (pur, 0 DOM/Three/aléa) : où se tient chaque garde de nuit. Portes des villes closes (dedans,
// face au dehors), rondes sur le chemin de ronde d'une tour à la suivante (on monte par l'escalier de la tour, côté ville), tours de guet
// des villages, du péage et des repaires, entrées des villages, feu du hameau. Calculés une fois par monde (s.wd.P), jamais sauvegardés.
// Le chemin de ronde et ses accès (escaliers, gradins) viennent de rampart.js, qui les lit sur les modèles posés. Un garde seul dans son quart
// se partage entre deux postes (postOf : la porte, puis un tour sur le mur).
import { TC, townCell } from './settlement.js';
import { getNpc } from './state.js';
import { MATH_CAPS } from './data_world.js';
import { shapeOf } from './shape.js';
import { rampartOf, outward } from './rampart.js';
import { heightAt } from './relief.js';
import { wd, placeById, placeKind } from './ward.js';

export const LIFT = Object.freeze({ wall: shapeOf('castle_wall_z5').perch, pal: shapeOf('wall_wood').perch, tower: shapeOf('watchtower_z2').perch }); // m, lus sur les modèles : chemin de ronde de pierre, pas de tir derrière les pieux, plate-forme de la tour
export const cellKey = (x, y) => (x + 4096) * 8192 + (y + 4096);
const r2 = (x, y) => [Math.round(x), Math.round(y)];
const ALIVE = MATH_CAPS.FLAGS.ALIVE, N = {};
const wallish = (c) => c === TC.WALL || c === TC.GATE;
const BEAT_POST = Object.freeze({ k: 'beat' });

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
baseOf.free = (s, x, y) => { // la case libre la plus proche du pied d'un escalier (jamais dans un mur ni une maison)
  for (let r = 0; r <= 2; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; const c = townCell(x + dx, y + dy); if (!wallish(c) && c !== TC.LOT && !(s.blocked && s.blocked(x + dx, y + dy))) return [x + dx, y + dy]; }
  return null;
};
function freeNear(s, x, y) {
  for (let r = 0; r <= 2; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (!(s.blocked && s.blocked(x + dx, y + dy))) return [x + dx, y + dy];
  return [x, y];
}
const out = (t, x, y, k = 4) => { const l = Math.hypot(x - t.x, y - t.y) || 1; return r2(x + (x - t.x) / l * k, y + (y - t.y) / l * k); };
function spread(n) { const o = []; for (let b = 1; o.length < n; b *= 2) for (let i = 0; i < b && o.length < n; i++) { const k = Math.floor(((2 * i + 1) * n) / (2 * b)); if (!o.includes(k)) o.push(k); } for (let i = 0; i < n; i++) if (!o.includes(i)) o.push(i); return o; }

// Postes d'un lieu : { id, kind, M (rampart.js), ring (cases), set (case -> rang), lift (m), posts: [{ k, x, y, fx, fy, top, a, acc }], day, rondes,
// alt (l'autre poste d'un garde seul) } dans l'ordre où on les tient. k : gate (porte), ronde (pied d'un escalier du rempart ; a : rang d'arrivée),
// tower (tour de guet seule), entry (entrée), fire (feu), work (poste d'origine), beat (ronde à pied d'un point à l'autre du lieu, patrol.js).
export function postsOf(s, id) {
  const W = wd(s); if (W.P[id]) return W.P[id];
  const t = placeById(id), kind = placeKind(id), P = { id, kind, M: null, ring: null, set: null, lift: 0, posts: [], rondes: [], ups: [], alt: null };
  W.P[id] = P; if (!t) return P;
  const M = P.M = rampartOf(t);
  if (M) { P.ring = M.pos.map((o) => [o.cx, o.cy]); P.set = new Map(P.ring.map((c, k) => [cellKey(c[0], c[1]), k])); P.lift = t.pal ? LIFT.pal : LIFT.wall; }
  const gates = [], rondes = P.rondes, keep = [], towers = [], entries = [];
  for (const w of t.walls || []) if (w.k === 'gate' && !w.post) { const g = r2(t.x + (w.x - t.x) * 0.86, t.y + (w.y - t.y) * 0.86), f = out(t, w.x, w.y, 3); gates.push({ k: 'gate', x: g[0], y: g[1], fx: f[0], fy: f[1] }); }
  const front = (t.gates || []).find((g) => g.to && g.to[0] === -1); // fort du Grand Pont (settlement.js) : sa porte du pont est la seule sortie de ceux qui reviennent de l'île PvP, on la tient jour et nuit ; puis celle du pays
  if (front) { P.hold = 1; const far = (q) => Math.hypot(q.fx - front.x, q.fy - front.y); gates.sort((p, q) => far(p) - far(q)); }
  if (M) for (const j of spread(M.acc.length)) { // chaque accès du rempart est un départ de ronde ; ceux du château à part (keep)
    const A = M.acc[j], o = M.pos[A.k], b = baseOf.free(s, A.x, A.y), n = outward(o); if (!b || (s.grid && Math.abs(heightAt(s.grid, b[0], b[1]) - heightAt(s.grid, Math.round(A.p.x), Math.round(A.p.y))) > 1.2)) continue; // pied perdu, ou au sommet d'un talus qui enterre le pan : pas un escalier
    (A.p.q ? keep : rondes).push({ k: 'ronde', x: b[0], y: b[1], top: P.ring[A.k], a: A.k, acc: A, fx: Math.round(o.x + n[0] * 4), fy: Math.round(o.y + n[1] * 4) });
  }
  for (const p of t.props || []) if (p.k === 'watchtower_z2' && !(M && M.L.some((q) => q.q && q.x === p.x && q.y === p.y))) { const top = r2(p.x, p.y), base = baseOf(s, t, top[0], top[1]), f = out(t, top[0], top[1], 5); if (base) towers.push({ k: 'tower', x: base[0], y: base[1], top, fx: f[0], fy: f[1] }); }
  if (!t.walls || !t.walls.length) for (const g of t.gates || []) if (g.a !== undefined && t.r > 0) { const e = freeNear(s, Math.round(g.x), Math.round(g.y)); entries.push({ k: 'entry', x: e[0], y: e[1], fx: Math.round(g.x + Math.cos(g.a) * 4), fy: Math.round(g.y + Math.sin(g.a) * 4) }); }
  P.ups = [...rondes, ...keep, ...towers]; // tout ce par quoi l'on monte (le héros aussi : interact_ward.js)
  const fire = t.camp || [Math.round(t.x), Math.round(t.y)];
  const F = { k: 'fire', x: fire[0], y: fire[1], fx: fire[0], fy: fire[1] + 1 };
  if (kind === 'city' || kind === 'town' || kind === 'fort') { // nuit : une porte, le rempart, une ronde à pied, le rempart (ou le château)… ; jour : les portes d'abord. Au fort, le rempart d'abord
    const W1 = rondes.slice(); if (keep.length) W1.splice(1, 0, { ...keep[0], alt: rondes[1] || null }); // le mur du château en première veille et le jour ; en seconde veille, celui du bourg
    const A = kind === 'fort' && W1.length ? W1.splice(0, 1) : []; P.posts.push(...A); P.alt = A.length ? gates[0] : rondes[0];
    if (P.hold) P.posts.push(...gates, BEAT_POST, ...W1);
    else for (let i = 0; i < Math.max(gates.length, W1.length); i++) { if (gates[i] && i < 1) P.posts.push(gates[i]); if (W1[i]) P.posts.push(W1[i]); if (i === 0) P.posts.push(BEAT_POST); if (gates[i] && i) P.posts.push(gates[i]); }
    P.posts.push(...towers); if (gates.length) P.day = [...gates, BEAT_POST, ...rondes, ...towers];
  }
  else if (kind === 'village') { P.posts.push(...towers, ...entries, BEAT_POST, F); P.alt = towers.length ? entries[0] : null; } // la tour voit plus loin que l'entrée
  else if (kind === 'hamlet') P.posts.push(F, ...entries);
  else if (kind === 'cross') P.posts.push(F);
  else { P.posts.push(...towers, ...(kind === 'camp' ? [BEAT_POST] : []), { k: 'work' }); P.alt = towers[0] || null; } // repaire : la tour, puis le tour de la palissade
  if (!P.posts.length) P.posts.push(F);
  return P;
}

// Combien d'hommes dans chaque quart du lieu id (compté une fois par jour).
function crew(s, id) {
  const W = wd(s); if (!W.cr || W.cr.d !== s.day) { W.cr = { d: s.day, m: {} }; for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || e.qt === undefined || e.town === undefined || !(getNpc(s, i, N).bitFlags & ALIVE)) continue; const m = W.cr.m[e.town] || (W.cr.m[e.town] = [0, 0, 0]); m[e.qt]++; } }
  return W.cr.m[id] || [0, 0, 0];
}
// Poste du garde i (ext.wp, rang dans son quart) : objet de postsOf, ou null s'il n'est pas du guet. Seul dans son quart, il prend l'autre poste
// du lieu (P.alt) une heure sur trois ; le jour, le second garde tient le mur le matin (l'après-midi, la première veille y fait sa ronde) ; au
// repaire, les deux sentinelles se relaient dans la tour.
export function postOf(s, i) {
  const e = s.ext && s.ext[i]; if (!e || e.town === undefined) return null; if (e.bp) return e.bp; // détaché au passage d'une zone (zone_border.js)
  const P = postsOf(s, e.town), L = e.qt === 2 && P.day ? P.day : P.posts; if (!L.length) return null;
  const wp = e.wp | 0, q = L[wp % L.length], h = Math.floor(s.minute / 60);
  if (e.qt === 1 && q.alt) return q.alt;
  if (!P.alt) return q;
  if (P.hold && q.k === 'gate') return wp % L.length === 1 && (h % 3 === 1 || (h > 11 && h < 18)) && P.rondes.length ? P.rondes[0] : q; // la porte du pont ne se quitte pas ; l'homme de la porte du pays fait le rempart une heure sur trois, et l'après-midi
  if (P.kind === 'camp') return q.k === 'beat' && h & 1 ? P.alt : q;
  if (e.qt === 2) return P.rondes.length && q.k === 'gate' && (wp ? h < 12 : h >= 9 && h < 11 && crew(s, e.town)[2] < 2) ? P.rondes[wp % P.rondes.length] : q;
  return wp === 0 && h % 3 === 2 && crew(s, e.town)[e.qt] < 2 ? P.alt : q;
}

// Lieu dont (x, y) est une case du chemin de ronde (ou le haut d'une tour de guet) : { P, k (rang sur le tour, -1 pour une tour seule), post }.
export function wallSpot(s, x, y) {
  const W = wd(s), key = cellKey(x, y);
  for (const id in W.P) { const P = W.P[id]; if (P.set && P.set.has(key)) return { P, k: P.set.get(key), post: null }; for (const q of P.posts) if (q.k === 'tower' && q.top[0] === x && q.top[1] === y) return { P, k: -1, post: q }; }
  return null;
}
