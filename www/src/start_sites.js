// www/src/start_sites.js — Les cinq départs d'une vie, en zone 1 (pur, headless, aléa = graine). Toujours sans toit, toujours à 25 m au plus
// d'un repère que l'œil trouve seul (puits, taverne, borne, lanterne, charrette, murs d'un bourg) :
//   0 slum    les bas-fonds de la grande cité : ruelle, quai ou porche de l'auberge, parmi d'autres miséreux ;
//   1 comer   le nouvel arrivant, à pied, devant l'entrée d'un village ou d'un lieu de halte ;
//   2 wolf    une lisière boisée, un jeune loup blessé pour seul voisin ;
//   3 hermit  un abri délabré près des champs, un vieux feu mort ;
//   4 convoy  le bas-côté d'une route, une charrette immobilisée, un cheval mort.
// Le héros s'y réveille, couché en (x, y). yaw = cap de la caméra : elle regarde vers le repère, d'un côté (from) d'où rien ne le cache.
// Ce que le départ pose dans le monde (miséreux, loup, abri, convoi) : start_scene.js.
import { MATH_CAPS } from './data_world.js';
import { createPrng } from './state.js';
import { getCell, checkClearance } from './grid.js';
import { sampleBiome, BIOME } from './biome.js';
import { SETTLEMENTS, ROADS, townCell, TC } from './settlement.js';
import { ROAD_MARKS } from './road_marks.js';
import { landmark, startKind } from './hero_start.js';
import { FIND2 } from './start_sites2.js';

export const START_KINDS = Object.freeze(['slum', 'comer', 'wolf', 'hermit', 'convoy', 'ambush', 'inn', 'pit', 'jail', 'master', 'wreck', 'blaze', 'sewer', 'mine']); // après les cinq premiers : start_sites2.js, pour qui les rêve
const COMMON = 5; // sans rêve (successeur, outils) : la graine tire parmi ces premiers, qui tiennent dans un monde déjà vieux
export const ENTRY = Object.freeze({ far: 7, min: 5, turns: 16 }); // couloir dégagé entre lui et le bas de l'image (cases) ; caps essayés
const HOME = SETTLEMENTS.filter((t) => t.locs.length || t.zone === 1), WOOD = new Set([BIOME.PINEWOOD, BIOME.DEEPWOOD, BIOME.BIRCH]);
const landZ = (s, x, y) => startKind.zone(s, x, y); // zone du pays sous les pieds (hero_start.js : 9 sur l'île PvP) ; HOME : le pays de départ, la capitale et ses trois bourgs, dont la zone suit le terrain
const free = (s, x, y) => !(s.blocked && s.blocked(x, y)) && (getCell(s.grid, x, y) & 15) !== 4;
const indoors = (s, x, y) => (getCell(s.grid, x, y) >>> 23) & 1;
const street = (x, y) => { const c = townCell(x, y); return c === TC.STREET || c === TC.PLAZA; };
const mix = (list, rng) => { const L = list.slice(); for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } return L; };
const ring = (x, y, R, rng) => { const a0 = rng() * 6.2832, out = []; for (const r of R) for (let k = 0; k < 12; k++) out.push([Math.round(x + Math.cos(a0 + k * 0.5236) * r), Math.round(y + Math.sin(a0 + k * 0.5236) * r)]); return out; };

function wooded(s, x, y) { let n = 0; for (let a = 0; a < 8; a++) if (WOOD.has(sampleBiome(s.seed, Math.round(x + Math.cos(a * 0.7854) * 5), Math.round(y + Math.sin(a * 0.7854) * 5)).b)) n++; return n; }
function wild(s, x, y, z = 1) { return startKind(s, x, y, z) > 0; } // ni rue, ni maison, ni eau, ni repaire, zone 1 (hero_start.js)
function trees(s, x, y) { let n = 0; for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) { const v = getCell(s.grid, x + dx, y + dy); if (((v >> 10) & 3) === 2 && (v >> 20) & 1 && !(v >>> 24)) n++; } return n; } // de vrais troncs à 18 m, pas seulement un biome
let EYES = null; // par cité : ce que gardent les gardes (portes, caserne, prison), où se tiennent les marchands (étals, taverne, forge)
function eyes(T) {
  if (!EYES) EYES = new Map(); if (EYES.has(T.id)) return EYES.get(T.id);
  const at = (re) => T.lots.filter((l) => re.test(l.loc || '')).map((l) => l.door), E = { w: [...T.gates.map((g) => [g.x, g.y]), ...at(/^(barracks|prison)$/)], m: [...T.props.filter((p) => p.k === 'market_stall').map((p) => [p.x, p.y]), ...at(/^(tavern|smithy)$/)] };
  EYES.set(T.id, E); return E;
}
const seen = (T, x, y, r) => { const E = eyes(T), n = (L) => (L.some((q) => Math.hypot(q[0] - x, q[1] - y) <= r) ? 1 : 0); return n(E.w) + n(E.m); }; // 2 : garde et marchand à r cases ; 1 : l'un des deux
// Repères de l'intérieur et des portes des bourgs, que landmark() (jalons des routes, murs vus du dehors) ne connaît pas.
const FIX_FR = { prop_well: 'd\'un puits', prop_cart: 'd\'une charrette', prop_cart_02: 'd\'une charrette', prop_lantern: 'd\'une lanterne', signpost: 'd\'une borne', tavern: 'd\'une taverne' };
let FIX = null; const ZERO = () => 0;
function fixtures() { if (FIX) return FIX; FIX = []; for (const T of HOME) { for (const p of T.props) if (FIX_FR[p.k]) FIX.push([p.k, p.x, p.y]); for (const l of T.lots) if (l.loc === 'tavern') FIX.push(['tavern', l.door[0], l.door[1]]); } return FIX; }
export function markNear(x, y, r = 12) { // le repère le plus proche à r cases (24 m) : { k, x, y, d, fr } ou null
  let b = landmark(x, y, r); if (b && b.k === 'town' && b.d < 0) b = null; // dans les murs, un mur n'oriente personne
  let bd = b ? b.d : r + 0.01;
  for (const [k, fx, fy] of fixtures()) { const d = Math.hypot(fx - x, fy - y); if (d < bd) { bd = d; b = { k, x: fx, y: fy, d, fr: FIX_FR[k] }; } }
  return b;
}
const marks = () => { const L = []; for (const c of ROAD_MARKS) for (const k in c.batch) for (const m of c.batch[k]) L.push([m.x, m.y]); return L; };

function* roadside(s, rng) { // une charrette a versé sur le bas-côté, loin de tout bourg ; lui, à côté
  for (let t = 0; t < 400; t++) {
    const r = Math.floor(rng() * ROADS.length), c = ROADS[r].cells, n = c.length >> 1, k = Math.floor((0.12 + rng() * 0.76) * n), cx = c[k * 2], cy = c[k * 2 + 1];
    if (landZ(s, cx, cy) !== 1 || SETTLEMENTS.some((q) => q.r > 0 && Math.hypot(q.x - cx, q.y - cy) < q.r + 9)) continue;
    const a = c[Math.min(n - 1, k + 2) * 2] - c[Math.max(0, k - 2) * 2], b = c[Math.min(n - 1, k + 2) * 2 + 1] - c[Math.max(0, k - 2) * 2 + 1], L = Math.hypot(a, b) || 1, sd = rng() < 0.5 ? 1 : -1;
    const wx = Math.round(cx - b / L * 2 * sd), wy = Math.round(cy + a / L * 2 * sd); // la charrette a versé sur le bas-côté
    if (!free(s, wx, wy) || townCell(wx, wy) >= TC.LOT) continue;
    for (const [x, y] of ring(wx, wy, [4, 5], rng)) if (free(s, x, y) && startKind(s, x, y) === 2) yield { x, y, cart: [wx, wy], road: [r, k], rot: Math.atan2(a, b), look: [wx, wy] };
  }
}

// Chaque départ rend ses cases possibles, dans un ordre tiré par la graine : la première qui convient est la bonne.
const FIND = { // ceux de start_sites2.js se lisent à l'appel (FIND2) : les deux fichiers s'importent l'un l'autre
  * slum(s, rng) {
    for (const T of HOME.filter((t) => t.kind === 'city')) {
      const inn = T.lots.filter((l) => l.loc === 'tavern'), low = T.lots.filter((l) => l.q === 'low'), quay = [];
      for (let i = 0; i < 160; i++) { const a = rng() * 6.2832, r = rng() * (T.r + 4), x = Math.round(T.x + Math.cos(a) * r), y = Math.round(T.y + Math.sin(a) * r); if (street(x, y) && [[2, 0], [-2, 0], [0, 2], [0, -2]].some(([dx, dy]) => (getCell(s.grid, x + dx, y + dy) & 15) === 4)) quay.push([x, y]); }
      const near = { quay: quay.slice(0, 6), porch: inn.map((l) => l.door), alley: low.map((l) => l.door) }, L = {};
      for (const k in near) { L[k] = []; for (const d of mix(near[k], rng)) for (const [x, y] of ring(d[0], d[1], k === 'quay' ? [0, 1] : [2, 3, 1], rng)) if (street(x, y) && free(s, x, y) && !indoors(s, x, y)) L[k].push([x, y]); }
      const spots = mix(Object.keys(L).filter((k) => L[k].length), rng), done = new Set(); // quai, porche ou ruelle : le tirage choisit le décor ; dans ce décor, d'abord les places sous l'œil des gardes et des commerçants
      for (const lv of [[[2, 8], [2, 12], [1, 12]], [[0, 0]]]) for (const spot of spots) for (const [k, r] of lv) for (const [x, y] of L[spot]) { const c = x * 4096 + y; if (done.has(c) || seen(T, x, y, r) < k) continue; done.add(c); yield { x, y, town: T.id, spot }; }
    }
  },
  * comer(s, rng) {
    const L = mix(HOME.filter((t) => t.kind !== 'city' && t.gates.length), rng); for (const z of [1, 2]) for (const T of L) for (const g of mix(T.gates, rng)) for (const d of [5, 6, 4, 7]) for (const o of [0, 1, -1, 2, -2]) {
      const c = Math.cos(g.a), n = Math.sin(g.a), x = Math.round(g.x + c * d - n * o), y = Math.round(g.y + n * d + c * o);
      if (landZ(s, x, y) === z && free(s, x, y)) yield { x, y, town: T.id, look: [T.x, T.y] }; // un bourg du pays de départ, d'abord par une porte qui donne sur la zone 1 ; jamais par la zone 3
    }
  },
  * wolf(s, rng) { const L = mix(marks(), rng), bare = []; for (const min of [3, 1, 0]) for (const [mx, my] of L) for (const [x, y] of ring(mx, my, min > 1 ? [8, 10, 6] : [7, 9, 11], rng)) if ((!min || wooded(s, x, y) >= min) && wild(s, x, y)) { if (trees(s, x, y) >= 5) yield { x, y }; else if (min) bare.push({ x, y }); } yield* bare; }, // une vraie lisière, avec ses arbres ; au pays de collines, presque sans bois, de vrais arbres ; sinon un bouquet
  * hermit(s, rng, lax) {
    const F = []; for (const T of HOME) for (const f of T.farms) F.push([f, T]);
    const L = mix(F, rng); for (const z of [1, 2]) for (const [f, T] of L) for (const [x, y] of ring(f.x, f.y, lax ? [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19] : [9, 11, 13, 15, 17], rng)) if (wild(s, x, y, z) && (z < 2 || lax || ring(x, y, [4, 8], ZERO).some(([u, v]) => landZ(s, u, v) === 1)) && // z 2 : des champs du pays de départ débordent sur la lisière, à 8 cases au plus
      checkClearance(s.grid, x, y, MATH_CAPS.CLEARANCE)) yield { x, y, town: T.id, farm: [Math.round(f.x), Math.round(f.y)], barn: f.house ? [f.house.x, f.house.y] : f.hay };
  },
  convoy: roadside
};

const KIT = { free, indoors, street, ring, mix, HOME, landZ, wild, road: roadside, far: (c) => Math.min(...HOME.map((t) => Math.hypot(t.x - c[0], t.y - c[1]))) }; // ce que start_sites2.js emprunte

const straight = (s, x0, y0, x1, y1) => { // couloir libre entre deux cases (décor seul)
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); let px = x0, py = y0;
  for (let i = 0; i <= n; i++) { const x = Math.round(x0 + (x1 - x0) * i / Math.max(1, n)), y = Math.round(y0 + (y1 - y0) * i / Math.max(1, n)); if (!free(s, x, y) || (x !== px && y !== py && !free(s, x, py) && !free(s, px, y))) return false; px = x; py = y; }
  return true;
};

// D'où le regarder : la caméra vise `look` (repère, bourg, charrette) par-dessus lui, sans rien entre eux. { yaw, from } ou null.
export function entryOf(s, x, y, look) {
  const y0 = Math.atan2(x - look[0], y - look[1]); let best = null, bs = 1e9; // cap de la caméra (sin, cos) : du point visé vers elle
  for (let k = 0; k < ENTRY.turns; k++) {
    const off = ((k + 1) >> 1) * (k & 1 ? 1 : -1) * 6.2832 / ENTRY.turns, yaw = y0 + off;
    for (let d = ENTRY.far; d >= ENTRY.min; d--) {
      const fx = Math.round(x + Math.sin(yaw) * d), fy = Math.round(y + Math.cos(yaw) * d), sc = Math.abs(off) + (ENTRY.far - d) * 0.9;
      if (sc < bs && straight(s, fx, fy, x, y)) { bs = sc; best = { yaw, from: [fx, fy], d }; }
    }
  }
  return best;
}
const roof = (c) => { const d = Math.hypot(c.barn[0] - c.x, c.barn[1] - c.y); return d <= 12 ? { k: 'farm', x: c.barn[0], y: c.barn[1], d, fr: 'd\'une ferme' } : null; };
// Le départ de cette graine (salt : génération). { k, kind, x, y, from, yaw, mark, … } ; un départ introuvable laisse la place au suivant.
// only : le réveil rêvé (clé de START_KINDS, ou son rang), lui ou rien (null).
export function pickScene(s, salt = 0, only = -1) {
  if (typeof only === 'string') { only = START_KINDS.indexOf(only); if (only < 0) return null; }
  const rng = createPrng((s.seed ^ 0x57a27 ^ Math.imul(salt | 0, 0x9e3779b1) ^ (only >= COMMON ? Math.imul(only, 0x1f123bb5) : 0)) >>> 0), k0 = only >= 0 ? only : Math.floor(rng() * COMMON);
  for (let j = 0; j < (only >= 0 ? 1 : COMMON); j++) {
    const k = only >= 0 ? only : (k0 + j) % COMMON;
    for (const lax of START_KINDS[k] === 'hermit' ? [0, 1] : [0]) { let left = 90; for (const c of (FIND[START_KINDS[k]] || FIND2[START_KINDS[k]])(s, rng, lax, KIT)) { // lax : ni borne ni puits près des champs, l'ermite se repère au toit de la ferme
      if (--left < 0) break; if (k >= COMMON && landZ(s, c.x, c.y) > 2) continue; // jamais au milieu des monstres : deux premières zones, quel que soit le bourg
      const mark = c.cart ? { k: 'prop_cart', x: c.cart[0], y: c.cart[1], d: Math.hypot(c.cart[0] - c.x, c.cart[1] - c.y), fr: 'd\'une charrette' } : markNear(c.x, c.y) || (lax || c.hay ? roof(c) : null) || (c.any ? { k: 'place', x: c.look[0], y: c.look[1], d: 2, fr: 'de là' } : null); if (!mark) continue;
      const e = c.yaw !== undefined ? { yaw: c.yaw, from: null, d: ENTRY.far } : entryOf(s, c.x, c.y, c.look || [mark.x, mark.y]); if (!e || (e.d < ENTRY.far && left > 45)) continue; // d'abord les places où l'on entre vraiment de loin
      return { ...c, k, kind: START_KINDS[k], mark, yaw: e.yaw, from: e.from };
    } }
  }
  return null;
}
