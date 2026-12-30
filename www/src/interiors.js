// www/src/interiors.js — Intérieurs visitables (pur, sans Three ni état) : chaque bâtiment d'un bourg ou d'un lieu devient une
// pièce de 3x3 à 5x4 cases alignée sur la grille (la parcelle de town_solid.js, room_fit.js), avec une porte sur la façade la plus
// proche de celle du modèle, et des meubles selon sa fonction (maison, taverne, forge, temple, caserne…) posés par room_plan.js :
// la porte et la case devant elle restent libres, toutes les cases libres se rejoignent, chaque meuble utile se sert d'une case libre.
// Portes des enceintes : un portail (herse) par groupe de cases TC.GATE, posé par gate_frame.js (axe du mur, passage réel de la rue).
import { SETTLEMENTS, TC, townCell } from './settlement.js';
import { townSolid } from './town_solid.js';
import { LOTS, shapeOf, cellsOf, modelFor } from './room_fit.js';
import { planRoom } from './room_plan.js';
import { levelPlan } from './level_plan.js';
import { floorsOf } from './level_kind.js';
import { stairSpot } from './stair_spot.js';
import { levelOf, realX, foldX } from './fold.js';
import { profileOf } from './room_profile.js';
import { footOf, footDiscs, cellShut } from './foot.js';
import { GATE_GROUPS } from './gate_frame.js';

const K = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0;
const hv = (x, y, k) => { let h = Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(k, 83492791); h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
export const ROOM_FR = { house: 'Maison', cottage: 'Chaumière', shack: 'Masure', manor: 'Demeure', farm: 'Ferme', cabin: 'Cabane', tavern: 'Taverne', tavern_port: 'Taverne du port', inn: 'Auberge-relais',
  smithy: 'Forge', temple: 'Temple', barracks: 'Caserne', prison: 'Geôle', bathhouse: 'Étuves', mill: 'Moulin', herbalist: 'Herboristerie', stable: 'Écurie', black_market: 'Arrière-boutique',
  workshop: 'Atelier', granary: 'Grenier', store: 'Entrepôt', barn: 'Grange', shed: 'Remise', castle: 'Salle du trône', keep: 'Donjon', chapel: 'Chapelle' };

// Taille et façade de chaque pièce : room_fit.js (W x D cases, porte côté rue) ; meubles : room_plan.js (allée libre, chaque meuble utile
// atteignable). r : { id, x, y (centre des trois premières rangées), w, dp, d (vers la porte), col, in, out, cells, free, items, hy }.
export const ROOMS = [];
export const GATES = [];
const CELL = new Map(), FURN = new Map(), SOLID = new Set(), GATE = new Map(), OUT = new Map(), R_DISC = 1.5; // FURN et SOLID : le niveau montré de chaque pièce
const W = (r, lx, lz) => [r.x + lx * r.d[1] + lz * r.d[0], r.y - lx * r.d[0] + lz * r.d[1]]; // repère de la pièce -> monde
const edge = (x0, y0, x1, y1) => K(Math.min(x0, x1), Math.min(y0, y1)) * 2 + (x0 === x1 ? 1 : 0); // la cloison entre deux cases voisines
const walled = (C, x0, y0, x1, y1) => !!C && (x0 !== x1 || y0 !== y1) && (x0 !== x1 && y0 !== y1 ? C.has(edge(x0, y0, x1, y0)) || C.has(edge(x0, y0, x0, y1)) || C.has(edge(x1, y0, x1, y1)) || C.has(edge(x0, y1, x1, y1)) : C.has(edge(x0, y0, x1, y1)));

// Un niveau meublé : ses meubles en coordonnées monde (cases), l'emprise de chacun, le sol libre, ses cloisons (arêtes entre deux cases).
function lay(r, list, mir) {
  const [dx, dy] = r.d, th = Math.atan2(dx, dy), L = { items: [], furn: new Map(), solid: new Set(), free: [], cuts: null };
  for (const q of list) {
    const lx = q.px * mir, [x, y] = W(r, lx, q.pz), [cx, cy] = W(r, q.lx * mir, q.lz), it = { k: q.k, x, y, rot: th + q.rq * mir * Math.PI / 2, use: q.use, sc: q.sc || 1, cx, cy, room: r.id };
    if (q.tx !== undefined) { const [tx, ty] = W(r, q.tx * mir, q.tz); it.face = Math.atan2(tx - x, ty - y); } // assis : tourné vers sa table
    L.items.push(it);
    if (q.use) L.furn.set(K(cx, cy), it);
  }
  const discs = L.items.map((it) => (footOf(it.k) ? footDiscs(it.k, it.x, it.y, it.rot, it.sc, it.sc) : null)), D = [];
  const share = (nx, ny) => { if (CELL.get(K(nx, ny)) !== r) return -1; let n = 0; for (const Q of discs) if (Q) n += cellShut.share(Q, nx, ny); return n; };
  for (const [cx, cy] of r.cells) {
    const k = K(cx, cy), it = L.furn.get(k); D.length = 0;
    if (it && !footOf(it.k)) { L.solid.add(k); continue; }
    for (const Q of discs) if (Q) for (let i = 0; i < Q.length; i += 3) if (Math.abs(Q[i] - cx * 2) < R_DISC + Q[i + 2] && Math.abs(Q[i + 1] - cy * 2) < R_DISC + Q[i + 2]) D.push(Q[i], Q[i + 1], Q[i + 2]);
    if (D.length && cellShut.close(D, cx, cy, share)) L.solid.add(k);
  }
  L.free = r.cells.filter((c) => !L.furn.has(K(c[0], c[1])));
  return L;
}
const trap = (s) => ({ x: s.x - 0.24 * s.n[1] - 0.14 * s.n[0], y: s.y + 0.24 * s.n[0] - 0.14 * s.n[1] }); // la trappe : à gauche, au-dessus de l'échelle, sous la fin de la volée
function shaft(r, k, L) { // la cage d'escalier au niveau k : elle prend toute sa case (nul n'y marche), on la prend et on en sort par la case de devant (r.stair.f), la même à tous les niveaux ; la volée qui monte et, dessous, la trémie qui descend (une trappe sur une cave de terre)
  const s = r.stair, at = (q) => r.floors.some((f) => f.k === q) || q === 0, up = at(k + 1), dn = at(k - 1), [nx, ny] = s.n, look = (q) => r.floors.find((f) => f.k === q).look, m = k < 0 ? L.look : up && look(k + 1);
  L.free = L.free.filter((c) => c[0] !== s.x || c[1] !== s.y); L.solid.add(K(s.x, s.y)); L.face = [nx, ny];
  const put = (key, sy) => L.items.push({ k: key, ...(key === 'int_hatch' ? trap(s) : { x: s.x, y: s.y }), rot: Math.atan2(nx, ny), use: '', sc: 1, sy, cx: s.x, cy: s.y, room: r.id, stair: 1 });
  if (up) put(m === 'stone' ? 'int_stair_stone' : m === 'wood' ? 'int_stair_wood' : 'int_ladder', (k ? L.h : r.h || 2.7) / 2.7); if (dn) put(!k && look(-1) === 'rock' ? 'int_hatch' : 'int_stairwell', 1);
}
const swap = (r, L) => { for (const [x, y] of r.cells) { const k = K(x, y), it = L.furn.get(k); if (it) FURN.set(k, it); else FURN.delete(k); if (L.solid.has(k)) SOLID.add(k); else SOLID.delete(k); } r.items = L.items; r.free = L.free; r.cuts = L.cuts; };
function plan(r) { // le rez-de-chaussée ; miroir gauche-droite une maison sur deux. Les autres niveaux se meublent à la première visite (roomAt.level)
  const mir = !r.hall && hv(r.x, r.y, 9) < 0.5 ? -1 : 1, L = lay(r, planRoom(r, mir), mir), F = floorsOf(r); r.levels = new Map([[0, L]]); r.lv = 0;
  r.stair = F.length ? stairSpot(r, L, (c) => L.solid.has(K(c[0], c[1]))) : null; r.floors = r.stair ? F : []; if (r.stair) { const c = r.stair; c.f = [c.x + c.n[0], c.y + c.n[1]]; shaft(r, 0, L); }
  swap(r, L);
}
function level(r, k) { // le niveau k de la pièce (null : il n'existe pas)
  if (r.levels.has(k)) return r.levels.get(k); const f = r.floors.find((q) => q.k === k) || (k === -1 && r.stair && roomAt.den && roomAt.den(r)), s = r.stair; if (!f) return null; // roomAt.den : le repaire des voleurs, une cave que l'escalier ne montre pas (guild_den.js)
  const [dx, dy] = r.d, at = (x, y) => { const a = x - r.x, b = y - r.y; return [a * dy - b * dx, a * dx + b * dy]; }, P = levelPlan({ w: r.w, dp: r.dp, st: at(s.x, s.y), fr: at(...s.f), spec: f.spec, seed: Math.floor(hv(r.x, r.y, 40 + k) * 1e9) }), L = lay(r, P.items, 1);
  const seg = ([lx, lz, ax]) => { const [x0, y0] = W(r, lx, lz), [x1, y1] = W(r, lx + (ax ? 0 : 1), lz + ax); return [x0, y0, x1, y1]; };
  L.walls = P.walls.map(seg); L.doors = P.doors.map(seg); L.cuts = L.walls.length ? new Set(L.walls.map((e) => edge(...e))) : null; L.h = f.h; L.look = f.look; L.bars = f.bars; L.rooms = P.rooms.map((q) => ({ name: q.name, at: [W(r, q.x0, q.z0), W(r, q.x1, q.z1)] }));
  r.levels.set(k, L); shaft(r, k, L); return L;
}

function add(L, sh, neo = false) { // neo : maison bâtie en jeu (works.js), hors de town_solid
  const hall = L.hall, x = hall ? hall.x : L.x, y = hall ? hall.y : L.y; // grande salle : son centre à elle (settle_halls.js)
  if (!hall && !neo) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!townSolid(x + i, y + j) || (!L.part && CELL.has(K(x + i, y + j)))) return null; // parcelle entamée par une rue : reste un bloc plein
  const big = sh.w > 3 || sh.dp > 3, cells = L.part ? [] : cellsOf(x, y, sh.d, sh.w, sh.dp).map((c) => [c[0], c[1]]);
  if ((big || hall) && cells.some((c) => CELL.has(K(c[0], c[1])) || (hall && !townSolid(c[0], c[1])))) return null;
  const r = { id: ROOMS.length + 1, x, y, rot: L.rot, type: L.type, town: L.town, tier: L.tier | 0, name: ROOM_FR[L.type] || 'Maison', d: sh.d, w: sh.w, dp: sh.dp, in: null, out: null, items: [], cells, free: [], key: L.key };
  if (hall) { r.col = hall.col; r.hall = 1; } if (L.royal) r.royal = 1; if (L.part) r.part = L.part; // part : aile d'une grande salle, sans pièce à elle (le numéro reste)
  const pf = profileOf(r); r.grade = pf.grade; r.h = pf.h; r.light = pf.light; // rang du bourg : plafond, clarté, meubles en plus
  if (neo) { r.col = sh.col | 0; r.neo = 1; }
  ROOMS.push(r);
  for (const c of cells) CELL.set(K(c[0], c[1]), r);
  return r;
}

function door(r) { // façade et colonne de la porte : celle du modèle, au milieu de la façade (on n'entre pas par le mur d'à côté), sur une case libre ; grande pièce : côté rue seulement
  const fx = Math.sin(r.rot), fy = Math.cos(r.rot), px = r.x + fx * 2.4, py = r.y + fy * 2.4, hw = (r.w - 1) >> 1, big = r.w > 3 || r.dp > 3, d0 = r.d;
  let best = 1e9;
  if (r.part) return;
  if (r.hall) { r.in = [r.x + r.col * d0[1] + d0[0], r.y - r.col * d0[0] + d0[1]]; r.out = [r.in[0] + d0[0], r.in[1] + d0[1]]; return; } // la porte est là où le tracé l'a mise
  for (const [dx, dy] of big ? [d0] : [[0, 1], [1, 0], [0, -1], [-1, 0]]) for (let c = -hw; c <= hw; c++) {
    const ix = r.x + dx + dy * c, iy = r.y + dy - dx * c, ox = ix + dx, oy = iy + dy, tc = townCell.base(ox, oy);
    if (townSolid.walk(ox, oy) || CELL.has(K(ox, oy)) || tc === TC.WALL) continue;
    const sc = Math.hypot(ox - px, oy - py) + (c ? 5 : 0) + (townSolid(ox, oy) ? 1.5 : 0) + (tc >= TC.ROAD ? -0.3 : 0) + (OUT.has(K(ox, oy)) ? 3 : 0); // un seuil par porte
    if (sc < best) { best = sc; r.d = [dx, dy]; r.in = [ix, iy]; r.out = [ox, oy]; r.col = c; }
  }
  if (!r.in) r.d = d0;
}

LOTS.forEach((L, i) => add(L, shapeOf(i)));
for (const r of ROOMS) { door(r); if (r.in) OUT.set(K(r.out[0], r.out[1]), r); }
for (const r of ROOMS) if (r.in) plan(r);
for (const r of ROOMS) if (!r.part) { const m = modelFor(r); r.hy = m.sy; } // hauteur du modèle dessiné (toits : climb_site.js)

const BASE = ROOMS.length; // pièces du tracé ; au-delà, les maisons bâties en jeu, dans l'ordre où elles furent finies
const grow = (L, sh) => { // une maison neuve devient une pièce : { x, y, rot, type, town, tier }, { d, w, dp, col }
  const r = add(L, sh, true), d = sh.d; if (!r) return null;
  r.in = [r.x + r.col * d[1] + d[0], r.y - r.col * d[0] + d[1]]; r.out = [r.in[0] + d[0], r.in[1] + d[1]]; OUT.set(K(r.out[0], r.out[1]), r); plan(r); r.hy = modelFor(r).sy; return r;
};
const prune = () => { while (ROOMS.length > BASE) { const r = ROOMS.pop(); for (const c of r.cells) { const k = K(c[0], c[1]); CELL.delete(k); FURN.delete(k); SOLID.delete(k); } if (r.lv) shown--; OUT.delete(K(r.out[0], r.out[1])); } };

for (const q of GATE_GROUPS) { // portails : groupes de cases GATE de l'enceinte ; cadre posé dans l'axe du rempart, sur le passage (gate_frame.js)
  const f = q.f, g = { id: GATES.length + 1, town: q.town, x: f.x, y: f.y, a: f.a, cells: q.cells, w: f.sx / 0.85, f };
  GATES.push(g); for (const c of q.cells) GATE.set(K(c[0], c[1]), g);
}

// Niveaux (étages, caves) : une pièce montre un niveau à la fois (r.lv), celui du héros ; ceux des autres niveaux ont une case repliée (fold.js), et
// roomAt, furnAt, furnAt.solid et furnAt.cut la déplient d'eux-mêmes. Le niveau de quelqu'un se lit sur sa case : roomAt.lv.
const lvAt = (x, y) => { const k = levelOf(x); if (k === null) return null; const r = CELL.get(K(realX(x), y)); return (r && r.levels && level(r, k)) || null; };
export function roomAt(x, y) { return CELL.get(K(realX(x), y)) || null; } // pièce qui contient la case (murs compris), sinon null
export function furnAt(x, y) { if (levelOf(x) === null) return FURN.get(K(x, y)) || null; const L = lvAt(x, y); return (L && L.furn.get(K(realX(x), y))) || null; } // meuble qui occupe la case
furnAt.solid = (x, y) => { if (levelOf(x) === null) return SOLID.has(K(x, y)); const L = lvAt(x, y); return !!L && L.solid.has(K(realX(x), y)); }; // case vraiment fermée par l'emprise d'un meuble (foot.js)
furnAt.cut = (x0, y0, x, y) => { const L = lvAt(x0, y0), r = L ? null : CELL.get(K(x0, y0)), C = L ? L.cuts : r && r.cuts; return !!C && walled(C, realX(x0), y0, realX(x), y); }; // une cloison entre ces deux cases voisines
furnAt.cut.line = (x0, y0, x, y) => { const n = Math.max(Math.abs(x - x0), Math.abs(y - y0)); for (let i = 0; i < n; i++) { const at = (k, a, b) => Math.round(a + ((b - a) * k) / n); if (furnAt.cut(at(i, x0, x), at(i, y0, y), at(i + 1, x0, x), at(i + 1, y0, y))) return true; } return false; }; // une cloison quelque part entre les deux
roomAt.grow = grow; roomAt.prune = prune; // maisons neuves (works.js)
roomAt.level = level; // le niveau k d'une pièce : { items, furn, solid, free, cuts, walls, doors, rooms, h, look, face }
roomAt.hatch = (r, on) => { // la trappe d'un repaire (guild_find.js) : au pied de l'échelle du rez-de-chaussée, quand le héros la connaît ; vrai si elle vient de changer
  const L = r.levels && r.stair && r.levels.get(0), i = L ? L.items.findIndex((q) => q.den) : -1; if (!L || (i >= 0) === !!on) return false; const s = r.stair, [nx, ny] = L.face;
  if (on) L.items.push({ k: 'int_hatch', ...trap(s), rot: Math.atan2(nx, ny), use: '', sc: 1, sy: 1, cx: s.x, cy: s.y, room: r.id, stair: 1, den: 1 }); else L.items.splice(i, 1); return true;
};
roomAt.show = (r, k) => { const L = level(r, k); if (!L || !L.items) return false; shown += (k ? 1 : 0) - (r.lv ? 1 : 0); r.lv = k; swap(r, L); return true; }; // les registres seulement : gens et affaires suivent dans levels.js
roomAt.x = (r, x, k) => (!r.levels || k === r.lv ? x : foldX(x, k)); // la case x du niveau k telle qu'on l'écrit sur quelqu'un
roomAt.lv = (r, x) => { const k = levelOf(x); return k === null ? r.lv : k; };
roomAt.on = (r, x, y) => levelOf(x) === null && CELL.get(K(x, y)) === r; // sur le niveau montré : on le voit, il nous voit
let shown = 0; // pièces dont on montre l'étage ou la cave : aucune le plus souvent, et rien à comparer
// Un plancher sépare-t-il ces deux cases ? L'un à l'étage ou à la cave, l'autre dans la rue ou à un autre niveau : ni vue, ni coup, ni parole.
roomAt.apart = (ax, ay, bx, by) => {
  const la = levelOf(ax), lb = levelOf(bx); if (!shown && la === null && lb === null) return false;
  const a = roomAt(ax, ay), b = roomAt(bx, by); return a === b ? la !== lb : la !== null || lb !== null || !!(a && a.lv) || !!(b && b.lv);
};
export function gateAt(x, y) { return GATE.get(K(x, y)) || null; }
export function roomById(id) { return ROOMS[id - 1] || null; }
export function roomByOut(x, y) { return OUT.get(K(x, y)) || null; } // pièce dont (x, y) est le seuil extérieur

// Le pas (x0, y0) -> (x, y) franchit-il la porte d'une pièce ? Retourne la pièce (pas droit seuil <-> première case), sinon null.
export function doorLink(x0, y0, x, y) {
  const r = roomAt(x0, y0) || roomAt(x, y);
  if (!r || !r.in || r.lv) return null; // à l'étage ou à la cave, plus de porte sur la rue
  const a = x0 === r.in[0] && y0 === r.in[1] && x === r.out[0] && y === r.out[1], b = x === r.in[0] && y === r.in[1] && x0 === r.out[0] && y0 === r.out[1];
  return a || b ? r : null;
}

// Places des habitants : cases de lit (sommeil) ou de siège, dans l'ordre du plan ; repli = l'âtre (case jamais praticable).
// Toujours ceux du rez-de-chaussée, quel que soit le niveau montré ; roomSpots.all : tous les niveaux, [x, y] puis [x, y, k], le rez-de-chaussée d'abord.
const ground = (r) => (r.levels ? r.levels.get(0).items : r.items);
export function roomSpots(r, use) { const out = []; for (const it of ground(r)) if (it.use === use) out.push([it.cx, it.cy]); return out; }
roomSpots.all = (r, use) => { const out = roomSpots(r, use); for (const f of r.floors || []) for (const it of level(r, f.k).items) if (it.use === use) out.push([it.cx, it.cy, f.k]); return out; };
roomSpots.jail = (r, i, shown) => { const A = roomSpots.all(r, 'bed'), L = A.filter((c) => (shown ? (c[2] | 0) === (r.lv | 0) : (c[2] | 0) < 0)), B = L.length ? L : A.slice(0, 1), c = B[i % B.length]; return c ? [roomAt.x(r, c[0], c[2] | 0), c[1]] : [roomAt.x(r, r.in[0], 0), r.in[1]]; }; // la paille d'un condamné : au cachot s'il y en a un (case écrite) ; shown : au niveau montré (l'invité d'une île ouverte ne voit que lui)
export function roomNook(r) { const I = ground(r), it = I.find((q) => q.use === 'hearth') || I.find((q) => q.use && q.use !== 'bed' && q.use !== 'seat') || I.find((q) => q.use); return it ? [it.cx, it.cy] : [r.x, r.y]; }
// Repère de la pièce -> monde (cases), avec le même miroir que plan() : décor posé par decor.js. (nx, nz) = direction locale
// (normale d'un mur vers la pièce) rendue en angle du rendu (rotation.y : +Z du modèle tourné vers elle).
roomSpots.local = (r, lx0, lz, nx = 0, nz = 1) => {
  const [dx, dy] = r.d, mir = !r.hall && hv(r.x, r.y, 9) < 0.5 ? -1 : 1, lx = lx0 * mir, wx = nx * mir * dy + nz * dx, wy = -nx * mir * dx + nz * dy;
  return { x: r.x + lx * dy + lz * dx, y: r.y - lx * dx + lz * dy, rot: Math.atan2(wx, wy) };
};
