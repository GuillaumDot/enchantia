// www/src/moot_spot.js — Où l'on se réunit (pur, 0 DOM/Three/aléa) : l'estrade de la place de chaque bourg, le cercle autour du feu d'un repaire.
// L'estrade tient 3 cases sur 2, au bord de la place, tournée vers le puits ; un hameau trop serré n'a qu'une pierre où l'on monte. Elle ne
// gêne personne : ni rue de charrettes, ni étal, ni panneau, ni porte, ni arbre de place. Calculé une fois par graine, comme board_spot.js. Repère local : v vers
// la foule, u sur le côté (celui de l'axe x du modèle). Lu par moot.js (qui parle d'où, qui écoute où) et moot_fx.js (les modèles).
import { SETTLEMENTS, TC, townCell } from './settlement.js';
import { SITES } from './settle_sites.js';
import { townSolid } from './town_solid.js';
import { boardAt } from './board_spot.js';
import { PATHS } from './cart_road.js';
import { ROOMS } from './interiors.js';
import { townWet } from './settle_feat.js';

export const MOOT_SPOT = Object.freeze({ far: 10, rows: 5, half: 3, seats: 12, wide: 12 }); // distance au puits, rangs et demi-largeur de la foule, places qu'il faut pour une vraie estrade, rayon où se serre un bourg entier
const OK = new Set([TC.CLEAR, TC.TOWN, TC.YARD, TC.STREET, TC.PLAZA]);
let LIST = null, KEEP = null;
const K = (x, y) => x * 65536 + y;

function keep() { // cases à laisser libres : voies des charrettes, seuils
  if (KEEP) return KEEP; KEEP = new Set();
  for (const P of PATHS) for (let k = 0; k < P.length; k += 2) KEEP.add(K(Math.round(P[k]), Math.round(P[k + 1])));
  for (const r of ROOMS) if (r.out) KEEP.add(K(r.out[0], r.out[1]));
  return KEEP;
}
// Repère d'une place : at(u, v) -> [x, y]. rot : vers la foule, un quart de tour près.
export function frame(x, y, rot) {
  const s = Math.round(Math.sin(rot)), c = Math.round(Math.cos(rot));
  return (u, v) => [x + u * c + v * s, y - u * s + v * c];
}
function town(t) {
  const RD = keep(), B = boardAt(t.id), X = Math.round(t.x), Y = Math.round(t.y), near = t.props.filter((p) => Math.hypot(p.x - X, p.y - Y) < 18), st = t.stalls || [];
  const free = (x, y) => !townSolid(x, y) && !townWet(x, y) && OK.has(townCell(x, y)) && !(B && B.x === x && B.y === y) && !near.some((p) => Math.abs(p.x - x) < 0.8 && Math.abs(p.y - y) < 0.8) && !st.some((q) => Math.abs(q[0] - x) <= 1 && Math.abs(q[1] - y) <= 1);
  const base = (x, y) => free(x, y) && !RD.has(K(x, y));
  let best = null, bs = -1e9;
  for (const big of [1, 0]) {
    for (let dy = -MOOT_SPOT.far; dy <= MOOT_SPOT.far; dy++) for (let dx = -MOOT_SPOT.far; dx <= MOOT_SPOT.far; dx++) {
      const x = X + dx, y = Y + dy, d = Math.hypot(dx, dy); if (d < 2 || d > MOOT_SPOT.far || !base(x, y)) continue;
      for (let q = 0; q < 4; q++) {
        const rot = q * Math.PI / 2, at = frame(x, y, rot), C = big ? [[-1, 0], [0, 0], [1, 0], [-1, -1], [0, -1], [1, -1]] : [[0, 0]];
        if (!C.every(([u, v]) => base(...at(u, v)))) continue;
        const S = seats(at, free, RD); if (S.length < (big ? MOOT_SPOT.seats : 5)) continue;
        const n = S.reduce((a, c) => a + (c[2] ? 0.4 : 1), 0), face = -(dx * Math.round(Math.sin(rot)) + dy * Math.round(Math.cos(rot))) / d, pl = C.filter(([u, v]) => townCell(...at(u, v)) === TC.PLAZA).length / C.length, v = n + face * 6 + pl * 4 - d * 0.9 - (B && Math.hypot(B.x - x, B.y - y) < 3 ? 3 : 0);
        if (v > bs) { bs = v; best = { place: t.id, x, y, rot, big, at, free, seats: S.map((c) => [c[0], c[1]]) }; }
      }
    }
    if (best) break;
  }
  if (!best) return null;
  if (best.big) for (const [u, v] of [[3, 0], [-3, 0], [3, -1], [-3, -1], [3, 1], [-3, 1]]) { const c = best.at(u, v); if (base(c[0], c[1])) { best.post = [c[0], c[1]]; break; } } // le pilori, sur le côté
  if (best.post) best.seats = best.seats.filter((c) => Math.hypot(c[0] - best.post[0], c[1] - best.post[1]) > 1);
  return best;
}
function seats(at, free, RD) { // les places de la foule : au centre et devant d'abord ; une case sur deux (on se tient à deux pas), celles de la rue en dernier
  const L = [], n = MOOT_SPOT;
  for (let v = 2; v < 2 + n.rows; v++) for (let u = -n.half; u <= n.half; u++) { const [x, y] = at(u, v); if (free(x, y)) L.push([x, y, RD.has(K(x, y)) ? 1 : 0, (RD.has(K(x, y)) ? 40 : 0) + ((u + v) & 1 ? 8 : 0) + Math.abs(u) + v * 1.2]); }
  return L.sort((a, b) => a[3] - b[3]);
}
// Les places quand tout le bourg vient (le roi parle) : tout le tour de l'estrade, de proche en proche depuis le devant, sans marcher sur un seuil ;
// d'abord là où l'on voit l'orateur de face, puis les côtés, la rue ensuite, dans son dos en dernier. Calculé au premier besoin.
function wide(m) {
  if (m.wide || !m.free) return m.wide || m.seats; const RD = keep(), W = MOOT_SPOT.wide, D = new Set(ROOMS.filter((r) => r.out).map((r) => K(r.out[0], r.out[1]))), seen = new Set(), L = [], Q = [[0, 2]]; seen.add('0,2');
  for (let h = 0; h < Q.length; h++) {
    const [u, v] = Q[h], [x, y] = m.at(u, v); if (h && !m.free(x, y)) continue; const stage = m.big ? Math.abs(u) <= 1 && v <= 1 && v >= -1 : !u && v >= 0 && v <= 1, post = m.post && Math.hypot(x - m.post[0], y - m.post[1]) <= 1;
    if (!stage && !post && m.free(x, y) && !D.has(K(x, y)) && !(m.big && Math.abs(u) === 2 && v >= 0 && v <= 1)) L.push([x, y, (v < 1 ? 14 : 0) + (RD.has(K(x, y)) ? 5 : 0) + ((u + v) & 1 ? 2.5 : 0) + Math.hypot(u, v * 0.9)]);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const c = u + a, d = v + b, k = c + ',' + d; if (!seen.has(k) && Math.hypot(c, d) <= W) { seen.add(k); Q.push([c, d]); } }
  }
  return m.wide = L.sort((a, b) => a[2] - b[2]).map((c) => [c[0], c[1]]);
}
// Toutes les places des bourgs : { place, x, y, rot, big, at(u, v), seats [[x, y]…], post } ; big 0 : la pierre d'un hameau.
export function moots() {
  if (!LIST) { LIST = []; for (const t of SETTLEMENTS) if (t.r > 0 && t.kind !== 'cross') { const m = town(t); if (m) LIST.push(m); } }
  return LIST;
}
// La place du lieu id, ou null : bourg (estrade), lieu sauvage à feu de camp (le chef parle debout, dos au feu).
const CAMPS = new Map();
export function mootAt(id, p) {
  if (id < 100) return moots().find((m) => m.place === id) || null;
  const T = SITES.find((q) => q.id === id), c = p || (T && [Math.round(T.x), Math.round(T.y)]); if (!c) return null;
  const k = id + ':' + c[0] + ',' + c[1]; if (CAMPS.has(k)) return CAMPS.get(k);
  const m = ring(id, c[0], c[1]); CAMPS.set(k, m); return m;
}
mootAt.wide = wide;
// Cases où nul ne bâtit (build_world.canBuildAt : puits, réserve, mannequin) : l'estrade et son tour, le pilori, les places de la foule.
let KEPT = null;
mootAt.kept = (x, y) => {
  if (!KEPT) { KEPT = new Set(); for (const m of moots()) { for (let u = -2; u <= 2; u++) for (let v = -2; v <= 1; v++) KEPT.add(K(...m.at(u, v))); for (const c of m.post ? [...m.seats, m.post] : m.seats) KEPT.add(K(c[0], c[1])); } }
  return KEPT.has(K(x, y));
};
function ring(id, x, y) { // un cercle : le chef sur la première case libre près du feu, les siens en demi-cercle devant lui
  const free = (a, b) => !townSolid(a, b); let at0 = [x, y + 1];
  for (const [a, b] of [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, -1], [1, -1], [-1, 1], [0, 2], [2, 0], [0, -2], [-2, 0]]) if (free(x + a, y + b)) { at0 = [x + a, y + b]; break; }
  const dx = at0[0] - x, dy = at0[1] - y, rot = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) * Math.PI / 2 : (dy >= 0 ? 0 : 2) * Math.PI / 2, at = frame(at0[0], at0[1], rot), S = [];
  for (let v = 2; v <= 4; v++) for (let u = -3; u <= 3; u++) { const c = at(u, v); if (free(c[0], c[1])) S.push([c[0], c[1], Math.abs(u) + v * 1.2 + ((u + v) & 1 ? 5 : 0)]); }
  S.sort((a, b) => a[2] - b[2]); return { place: id, x: at0[0], y: at0[1], rot, big: 0, at, seats: S.map((c) => [c[0], c[1]]), camp: [x, y] };
}
