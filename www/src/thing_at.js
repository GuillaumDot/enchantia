// www/src/thing_at.js — Quel modèle est dessiné sur cette case, et comment il y est posé (pur : ni rendu, ni page, ni aléa). La grimpe
// (climb_site.js) et l'abord lisent la forme (shape.js) de la chose qu'on voit : il faut donc la même clé, la même place, le même cap et
// la même taille que le rendu. Les bâtiments, les remparts et la table BUILT sont décidés ici et dessinés par gfx_town / gfx_build.
//   thingAt(s, x, y, x0, y0)   { k modèle, x, y (cases), rot, sx, sy, sz, sort, town, room, id } ou null. (x0, y0) : d'où l'on vient, ou rien
//                              (dans une pièce, on affronte le meuble, jamais le mur). sort : tree dead pal wall tower roof rock stone ruin prop built
//   thingAt.block(x, y, type, rot, style, k)   le bâtiment d'une parcelle (gfx_town)   wallKey (rampart.js) : modèle et étirement d'une pièce de rempart
import { getCell } from './grid.js';
import { SETTLEMENTS, townCell, TC } from './settlement.js';
import { SITES } from './settle_sites.js';
import { featAt, featCode, FEAT, FC } from './biome_feat.js';
import { fenceAt } from './fence_line.js';
import { footOf, footDiscs, cellShut } from './foot.js';
import { gateShut, wallsOf } from './gate_frame.js';
import { heart } from './settle_halls.js';
import { wallKey } from './rampart.js';
import { roomAt, furnAt, GATES } from './interiors.js';
import { lotCells, modelFor } from './room_fit.js';
import { objAt, objById } from './movables.js';
import { townSolid } from './town_solid.js';
import { wildShut } from './wild_solid.js';
import { ugOf } from './mine_map.js';
import { logAt } from './road_log.js'; import { treePose, treeHash as hc } from './tree_pose.js';

export const BUILT = Object.freeze({ wall_wood: 'wall_wood', wall_stone: 'wall_stone', castle_wall: 'castle_wall_z5', castle_gate: 'castle_gate_z5', well: 'prop_well', wood_pile: 'woodpile', signpost: 'signpost', dummy: 'prop_dummy', target: 'prop_target', door: 'prop_door_wood', forge_master: 'forge_master', mill: 'mill', bed: 'int_bed', table: 'int_table_wood',
  chair: 'int_chair_wood', rug: 'int_rug', candelabra: 'int_candelabra', bookshelf: 'int_bookshelf', cupboard: 'int_cupboard', alchemy_table: 'int_alchemy_table' }); // structure -> modèle (plus de cube)
const WOODY = { stilt: 'wood', wood: 'wood', stone: 'stone' }; // architecture par région : bois des marais et des forêts, pierre des marches (room_fit.js)
const RAMP = { castle_wall_z5: 'wall', castle_wall_walk: 'wall', watchtower_wood: 'tower', castle_gate_z5: 'wall', watchtower_z2: 'tower', wall_wood: 'pal', palisade_burnt: 'pal', ruin_wall_01: 'ruin' };
const K = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0, kx = (k) => (k >>> 16) << 16 >> 16, ky = (k) => (k & 0xffff) << 16 >> 16;
const thing = (k, x, y, rot, sx, sy, sz, sort, town = -1, room = 0, id = -1) => ({ k, x, y, rot, sx, sy, sz, sort, town, room, id });

// Un mur de maison ou une cloison passe-t-il entre ces deux cases (deux ou trois pas au plus) ? On ne retombe pas de l'autre côté en sautant ou en grimpant sur un
// meuble : du premier étage, le héros se retrouvait dans la rue, l'étage toujours affiché.
thingAt.apart = (x0, y0, x, y, s = null) => {
  const gut = thingAt.apart.gut; if (s && gut && (gut(s, x0, y0) || gut(s, x, y))) return false; // une maison effondrée : on enjambe ses gravats (works.js)
  const r = roomAt(x0, y0); if (r !== roomAt(x, y)) return true; if (!r) return false;
  for (let a = x0, b = y0; a !== x || b !== y;) { const p = a + Math.sign(x - a), q = b + Math.sign(y - b); if (furnAt.cut(a, b, p, q)) return true; a = p; b = q; } return false;
};
export function thingAt(s, x, y, x0, y0) {
  const v = s.cellAt ? s.cellAt(x, y) : getCell(s.grid, x, y); if ((v & 15) === 4) return null;
  const sidx = getCell.sidx(v), st = sidx && (v >> 20) & 3 && s.structures ? s.structures[sidx - 1] : null; if (st) return built(s, st);
  const r = roomAt(x, y), r0 = x0 === undefined ? null : roomAt(x0, y0);
  if (r && r0 === r && furnAt.cut(x0, y0, x, y)) return null; // de l'autre côté d'une cloison
  if (r && r0 === r) { const it = furnAt.solid(x, y) && furnAt(x, y); return it ? thing(it.k, it.x, it.y, it.rot, it.sc, it.sc, it.sc, 'prop', r.town, 0) : null; } // dedans : le meuble
  if (r0) return null; // du dedans vers le mur du dehors
  const seed = s.grid ? s.grid.seed : s.seed, tc = townCell(x, y), I = index();
  if (tc === TC.WALL || gateShut(x, y)) { const w = I.wall.get(K(x, y)); if (w) return w; }
  const b = I.block.get(K(x, y)); if (b) return b;
  const lg = logAt(s, x, y); if (lg) { const o = logAt.thing(lg); return thing(o.k, o.x, o.y, o.rot, o.sx, o.sy, o.sz, 'prop'); } // un arbre couché en travers de la route (road_log.js)
  const mv = objAt(s, x, y); if (mv && mv.away && mv.cat) { const c = mv.cat; return thing(c.k, x + c.fx - c.hx, y + c.fy - c.hy, c.rot, c.sx, c.sz ? c.sx : 1, footOf.sz(c.k, c.sx), 'prop', -1, 0, c.id); } // déplacé : là où il est
  if (x < -1024) return null; // au fond d'une mine : rien des curiosités du dehors, ni à saisir ni à sauter (under.js)
  const gone = (id) => { const o = id >= 0 ? objById(s, id) : null; return !!o && o.away; };
  const p = townSolid.on(x, y, gone); if (p) return RAMP[p.k] ? I.wall.get(K(x, y)) || thing(p.k, p.x, p.y, p.rot, p.sx, 1, 1, RAMP[p.k]) : thing(p.k, p.x, p.y, p.rot, p.sx, 1, p.sz, 'prop', -1, 0, p.id);
  const f = fenceAt(x, y); if (f) return fence(f, x, y);
  const mu = tc || !((v >> 20) & 1) ? null : ugOf.mouth(s, x, y); if (mu) return thing('cave_entrance', mu.m.cave[0], mu.m.cave[1], Math.atan2(-mu.m.in[0], -mu.m.in[1]), 1, 1, 1, 'prop'); // entrée d'une mine (gfx_mine_mouth.js)
  if (((v >> 10) & 3) === 2) { const T = treePose.at(seed, x, y); return thing(T.k, x + T.ox / 2, y + T.oz / 2, T.rot, T.sx, T.sy, T.sz, T.sp === 2 ? 'dead' : 'tree'); }
  const ft = tc ? null : featAt(seed, x, y); if (!ft) return null;
  const fc = featCode(ft, x, y, featAt.d);
  if (fc === FC.BLOCK && ft.k !== FEAT.STONES && ft.k !== FEAT.RUIN) { const h1 = hc(x, y, 11), h2 = hc(x, y, 12), h3 = hc(x, y, 13); return thing('rock_large', x + (h2 - 0.5) * 0.165, y + (h3 - 0.5) * 0.165, hc(x, y, 4) * 6.283, 1 + h2 * 0.5, 0.9 + h3 * 0.9, 1 + h1 * 0.5, 'rock'); } // chaos rocheux, tanière : même bloc que gfx_flora
  const q = wildShut.on(ft, x, y, fc === FC.WALL); return q ? thing(q.k, q.x, q.y, q.rot || 0, q.sx, q.sx, q.sx, /^ruin_wall/.test(q.k) ? 'ruin' : /pillar|archway|statue/.test(q.k) ? 'stone' : 'prop') : null;
}

function built(s, st) { // bâti du joueur et des habitants : même modèle, même cap que gfx_build
  const k = BUILT[st.kind]; if (!k || st.broken || st.taken || /^(door|campfire|drop|trap|marker|roof|field)/.test(st.kind)) return null;
  return thing(k, st.x, st.y, thingAt.rot(s, st, k), 1, 1, 1, /^(wall|palisade|tower|castle)/.test(st.kind) ? 'built' : 'prop');
}
function fence(f, x, y) { // la travée la plus proche du centre de la case ; pierre : le pan de muret de gfx_fence, bois : la lisse ; haie vive : même hauteur et mêmes prises qu'une lisse (ses buissons sont tout en feuillage)
  const q = f.q || []; let bd = 1e9, rot = 0, cx = x, cy = y;
  for (let i = 0; i < q.length; i += 3) { if (!(q[i + 2] & 1)) continue; const j = i + 3 < q.length ? i + 3 : 0, ax = q[i], ay = q[i + 1], dx = q[j] - ax, dy = q[j + 1] - ay, l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)), d = Math.hypot(ax + dx * t - x, ay + dy * t - y); if (d < bd) { bd = d; rot = Math.atan2(-dy, dx); cx = ax + dx * t; cy = ay + dy * t; } }
  return f.k === 'stone' ? thing('ruin_wall_01', cx, cy, rot, 1, 1, 1, 'prop') : thing('fence_wood', cx, cy, rot, 1, 1, 1, 'prop');
}

function block(x, y, type, rot, style, k = '') { // le bâtiment d'une parcelle : à la taille de sa pièce, sinon de ses 3x3 cases (room_fit.js)
  const r = roomAt(Math.round(x), Math.round(y)); return r && r.in && r.x === Math.round(x) && r.y === Math.round(y) ? modelFor(r, style) : modelFor.block(k, x, y, rot, type, style);
}
let IX = null;
function index() { // case -> bâtiment, case -> pièce de rempart ; fait au premier usage (les bourgs ne bougent pas)
  if (IX) return IX; IX = { block: new Map(), wall: new Map() };
  const lot = (t, x, y, type, rot, style, k) => {
    const m = block(x, y, type, rot, style, k), r = roomAt(Math.round(x), Math.round(y)), o = thing(m.k, m.x, m.y, m.rot, m.sx, m.sy, m.sz, 'roof', t.id, r ? r.id : 0); o.type = type;
    for (const c of lotCells(x, y)) IX.block.set(K(c[0], c[1]), o);
  };
  for (const t of SETTLEMENTS) {
    const st = WOODY[t.style] || '';
    for (const l of t.lots) { if (l.neo) continue; const type = modelFor.type(l); if (type !== 'cemetery' && !l.part) lot(t, ...heart(l), type, l.rot, st); }
    for (const f of t.farms) if (f.house) lot(t, f.house.x, f.house.y, 'farm', f.house.rot, st);
    for (const w of t.works || []) lot(t, w.x, w.y, '', w.rot, st, w.k);
    const W = wallsOf(t).map((w) => { const [k, sx] = wallKey(t, w); return thing(k, w.x, w.y, w.rot, w.sx || sx, 1, 1, RAMP[k], t.id); }); // pan dallé ou à escalier, tour de pierre ou de bois (rampart.js)
    for (const g of GATES) if (g.town === t.id) W.push(thing('castle_gate_z5', g.x, g.y, g.f.rot, g.f.sx, 1 + (g.f.sx - 1) * 0.45, 1.25, 'wall', t.id));
    const C = wallsOf.castle(t); for (const p of t.props) if (RAMP[p.k]) W.push(thing(p.k, p.x, p.y, p.rot, C && p.k === 'castle_gate_z5' ? C.sx : p.sx || 1, 1, 1, RAMP[p.k], t.id));
    walls(W);
  }
  for (const t of SITES) walls(t.props.filter((p) => RAMP[p.k]).map((p) => thing(p.k, p.x, p.y, p.rot, p.sx || 1, 1, 1, RAMP[p.k], t.id))); // enceinte d'un repaire
  for (const t of SITES) for (const l of t.lots) if (l.key !== 'stilt_hut' || lotCells.room(l.x, l.y)) lot(t, ...heart(l), 'cabin', l.rot, 'wood'); else IX.block.set(K(Math.round(l.x), Math.round(l.y)), thing(l.key, l.x, l.y, l.rot, l.sx, 1, l.sx, 'roof', t.id));
  return IX;
}
function walls(W) { // chaque case touchée garde la pièce dont le pied est le plus près de son centre ; à égalité, la plus haute
  const best = new Map();
  for (const w of W) {
    const f = footOf.any(w.k); if (!f) continue;
    const R = Math.ceil((Math.hypot(Math.max(-f.x0, f.x1) * w.sx, 1.2) + 2.4) / 2), c = Math.cos(w.rot), s = Math.sin(w.rot);
    for (let y = Math.round(w.y) - R; y <= Math.round(w.y) + R; y++) for (let x = Math.round(w.x) - R; x <= Math.round(w.x) + R; x++) {
      const dx = (x - w.x) * 2, dz = (y - w.y) * 2, lx = dx * c - dz * s, lz = dx * s + dz * c, d = Math.hypot(Math.max(f.x0 * w.sx - lx, 0, lx - f.x1 * w.sx), Math.max(f.z0 - lz, 0, lz - f.z1)) - f.top * 0.01, k = K(x, y), q = best.get(k);
      if (d < 2.6 && !(q <= d)) { best.set(k, d); IX.wall.set(k, w); }
    }
  }
}
thingAt.block = block; thingAt.WOODY = WOODY;
const isWall = (s, x, y) => { const c = getCell.sidx(getCell(s.grid, x, y)), st = c ? s.structures[c - 1] : null; return !!st && !st.broken && /^wall|^door/.test(st.kind); };
thingAt.rot = (s, st, k) => (st.face !== undefined ? st.face * Math.PI / 2 : k.startsWith('wall') ? (isWall(s, st.x, st.y - 1) || isWall(s, st.x, st.y + 1) ? Math.PI / 2 : 0) : k === 'roof' ? 0 : ((st.uid * 1.7) % 4 | 0) * Math.PI / 2); // cap d'une construction : un mur suit ses voisins
