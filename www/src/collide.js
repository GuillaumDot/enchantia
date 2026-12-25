// www/src/collide.js — Collisions de la simulation (pur, sans Three) : chaque être vivant occupe sa case de 2 m.
// Décor solide = drapeau Occ (remparts, maisons, mobilier : town_solid.js ; arbres : leur tronc seulement, tree_pose.js), eau libre. Pas d'angle coupé en diagonale
// le long d'un obstacle (on ne frôle plus un coin de mur). Les recrues / bêtes apprivoisées s'effacent devant le héros
// (échange de place), un villageois bousculé fait un pas de côté ; chemin A* pour le déplacement au tap.
import { MATH_CAPS } from './data_world.js';
import { roomBlock } from './doors.js';
import { roomAt } from './interiors.js'; import { gateShut } from './gate_frame.js';
import { iceAt } from './climate.js';
import { waterDepthAt, wadeLimit } from './elem_water.js';
import { getCell } from './grid.js';
import { treeShut } from './tree_pose.js';
import { isBodySolid, entityBodyR } from './body_col.js';

const FL = MATH_CAPS.FLAGS, ST = 64;
const SOFT_ST = { drop: 1, trap: 1, marker: 1, roof: 1, road: 1, signpost: 1 }, DOOR_ST = { door_wood: 1, door: 1, castle_gate: 1 }; // structures traversables (objets au sol, pièges, toits, routes, panneaux)

// Case d'un arbre (couvert 2, sans structure) où un corps tient à côté du tronc : on y passe (tree_pose.js).
const trunk = (g, x, y, v) => ((v >> 10) & 3) === 2 && !(v >>> 24) && !treeShut(g.seed, x, y);
// Décor seul (sans les êtres) : arbre, mur, maison, eau, meuble / coffre / feu posé. who : l'être qui passerait là à pied dans l'eau (fords), sinon l'eau barre.
export function solidAt(s, x, y, who = -1) {
  const g = s.grid; if (!g) return false; if (solidAt.fire && solidAt.fire(s, x, y)) return true; // solidAt.fire : les feux des camps de mercenaires (merc_tick.js)
  const v = s.cellAt ? s.cellAt(x, y) : 0;
  if (((v >> 20) & 1 && !trunk(g, x, y, v)) || ((v & 15) === 4 && !iceAt(s, x, y, v) && !fords(s, who, x, y))) return true;
  const sidx = getCell.sidx(v), st = sidx && (v >> 20) & 3 && s.structures ? s.structures[sidx - 1] : null;
  return !!(st && !st.broken && !SOFT_ST[st.kind] && !(DOOR_ST[st.kind] && st.open)); // une porte ouverte a rendu sa case (building.js)
}

// Qui entre dans l'eau, et jusqu'où : le héros, ses compagnons, qui fuit, se bat ou s'y trouve déjà, tant qu'il a pied (elem_water.js).
// Un passant ou une bête au calme garde les pieds au sec : il prend le pont.
function fords(s, i, x, y) {
  if (!(i >= 0) || i >= s.npcCount) return false;
  const b = i * ST, e = s.ext && s.ext[i];
  const goes = i === s.playerIdx || s.dv.getUint32(b + 32, true) & (FL.COMBAT | FL.FLEE) || (e && (e.follow || e.tamed)) || (s.cellAt(s.dv.getInt16(b + 4, true), s.dv.getInt16(b + 6, true)) & 15) === 4;
  return !!goes && waterDepthAt(s, x, y) <= wadeLimit(s, i);
}

// Décor vu depuis la case (x0, y0) : dans une maison les murs ne se passent qu'à la porte, les meubles bloquent (doors.js).
function hit(s, x0, y0, x, y, self, plan, who = self) { const r = roomBlock(s, x0, y0, x, y, self, plan); return r === 1 || (r === 0 && solidAt(s, x, y, who)); }

function mateOf(s, j) { const e = s.ext && s.ext[j]; return !!(e && (e.follow || e.tamed)); }

// Être vivant (hors self, hors morts) sur (x, y) : index, sinon -1.
export function occupantAt(s, x, y, self = -1) {
  const dv = s.dv;
  for (let j = 0, b = 0; j < s.npcCount; j++, b += ST) {
    if (j === self || dv.getInt16(b + 4, true) !== x || dv.getInt16(b + 6, true) !== y) continue;
    if (isBodySolid(s, j)) return j;
  }
  return -1;
}

// s.blocked(x, y, self) : avec self, ajoute les êtres et l'interdiction de couper un coin depuis la case de self.
export function blockedAt(s, x, y, self) {
  if (!(self >= 0) || self >= s.npcCount) return solidAt(s, x, y);
  const b = self * ST, x0 = s.dv.getInt16(b + 4, true), y0 = s.dv.getInt16(b + 6, true);
  if (hit(s, x0, y0, x, y, self)) return true;
  if (Math.abs(x - x0) === 1 && Math.abs(y - y0) === 1 && (hit(s, x0, y0, x0, y, self) || hit(s, x0, y0, x, y0, self)) && !gateShut.slant(x0, y0, x, y)) return true;
  const C = s.wt && s.wt.cartAt, c = C && C.size ? C.get(x * 4096 + y) : null; if (c && self !== c.h && self !== c.drv) return true; // une charrette (ou une épave) : seuls son cheval et son roulier y sont chez eux (caravan.js)
  const o = occupantAt(s, x, y, self); if (o < 0) return false;
  return !(self === s.playerIdx && mateOf(s, o)); // le héros passe : la recrue prend sa place (swapAfterStep)
}

blockedAt.bodyR = entityBodyR;
export function installCollide(s, getCell) {
  s.cellAt = (x, y) => getCell(s.grid, x, y);
  s.blocked = (x, y, self) => blockedAt(s, x, y, self);
  s.ford = (x, y, i) => (s.cellAt(x, y) & 15) === 4 && !solidAt(s, x, y, i); // seule l'eau barre (x, y), et i y a pied (npc_path.js) ; sur l'état : s.blocked est remplacé par d'autres règles (society, ward_wall, flight)
  return s;
}

// Après un pas du héros : une recrue restée sous ses pieds passe sur la case qu'il vient de quitter.
export function swapAfterStep(s, idx, ox, oy) {
  const b = idx * ST, x = s.dv.getInt16(b + 4, true), y = s.dv.getInt16(b + 6, true), o = occupantAt(s, x, y, idx);
  if (o < 0 || !mateOf(s, o)) return false;
  if ((roomAt(ox, oy) && !roomAt(x, y)) || ((s.cellAt(ox, oy) & 15) === 4 && solidAt(s, ox, oy, o))) { // le héros sort d'une maison, ou d'une eau où elle n'a pas pied : la recrue s'écarte, elle n'y va pas
    for (const [dx, dy] of D8) if (!blockedAt(s, x + dx, y + dy, o)) { ox = x + dx; oy = y + dy; break; }
    if (roomAt(ox, oy)) return false;
  }
  s.dv.setInt16(o * ST + 4, ox, true); s.dv.setInt16(o * ST + 6, oy, true); return true;
}

// Le héros bute sur un villageois calme : celui-ci fait un pas de côté (jamais sur le héros ni dans un mur).
export function nudge(s, x, y, by) {
  const o = occupantAt(s, x, y, by); if (o < 0) return false;
  const f = s.dv.getUint32(o * ST + 32, true); if (f & (FL.COMBAT | FL.HOSTILE | FL.PLAYER | FL.ASLEEP)) return false;
  const e = s.ext && s.ext[o]; if (e && (e.cart > 0 || e.rider >= 0 || e.ride)) return false; // on ne bouscule pas un attelage ni un cavalier
  const b = by * ST, dx = x - s.dv.getInt16(b + 4, true), dy = y - s.dv.getInt16(b + 6, true);
  const tries = [[-dy, dx], [dy, -dx], [dx - dy, dy + dx], [dx + dy, dy - dx], [dx, dy]];
  for (const [ax, ay] of tries) {
    const nx = x + Math.sign(ax), ny = y + Math.sign(ay); if (!ax && !ay) continue;
    if (blockedAt(s, nx, ny, o) || (nx === x - dx && ny === y - dy)) continue;
    s.dv.setInt16(o * ST + 4, nx, true); s.dv.setInt16(o * ST + 6, ny, true);
    if (s.events) s.events.push({ t: 'nudge', idx: o, by, tick: s.tick });
    return true;
  }
  return false;
}

const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
// Chemin case par case de (x0, y0) vers (gx, gy) : A* 8 directions sur le décor (coût √2 en diagonale, pas de coin coupé),
// rayon R, 2500 nœuds max. Si le but est solide ou hors d'atteinte : chemin vers la case atteignable la plus proche.
// busy(x, y) : cases à éviter en plus du décor ; toll(x0, y0, x, y) : ce que coûte le pas, 1 au moins, à la place de la longueur (pathTo.clear).
export function pathTo(s, x0, y0, gx, gy, R = 40, who = s.playerIdx, busy = null, toll = null) { // who : celui qui marche (son gué n'est pas celui d'un autre)
  if (x0 === gx && y0 === gy) return [];
  const me = s.playerIdx; // trajet du héros : les portes de maison sont franchissables (elles s'ouvrent en les poussant)
  const W = 2 * R + 1, key = (x, y) => (x - x0 + R) * W + (y - y0 + R), from = new Map(), g = new Map();
  const heap = [], push = (n) => { heap.push(n); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= n[0]) break; heap[i] = heap[p]; i = p; } heap[i] = n; };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= last[0]) break; heap[i] = heap[c]; i = c; } heap[i] = last; } return top; };
  const hh = (x, y) => { const ax = Math.abs(gx - x), ay = Math.abs(gy - y); return Math.max(ax, ay) + (toll ? 0 : 0.414 * Math.min(ax, ay)); };
  const k0 = key(x0, y0); g.set(k0, 0); from.set(k0, -1); push([hh(x0, y0), x0, y0]);
  let best = k0, bh = hh(x0, y0);
  for (let it = 0; heap.length && it < 2500; it++) {
    const [, x, y] = pop(), k = key(x, y), gc = g.get(k), h = hh(x, y);
    if (h < bh) { bh = h; best = k; } if (!h) break;
    for (const [dx, dy] of D8) {
      const nx = x + dx, ny = y + dy; if (Math.abs(nx - x0) > R || Math.abs(ny - y0) > R || (busy && busy(nx, ny))) continue;
      if (hit(s, x, y, nx, ny, me, 1, who) || (dx && dy && (hit(s, x, y, x + dx, y, me, 1, who) || hit(s, x, y, x, y + dy, me, 1, who)) && !gateShut.slant(x, y, nx, ny))) continue;
      const nk = key(nx, ny), c = gc + (toll ? toll(x, y, nx, ny) + (dx && dy ? 0.01 : 0) : dx && dy ? 1.414 : 1); if (g.has(nk) && g.get(nk) <= c) continue;
      g.set(nk, c); from.set(nk, k); push([c + hh(nx, ny), nx, ny]);
    }
  }
  const out = []; for (let k = best; k !== k0 && k !== -1 && k !== undefined; k = from.get(k)) out.push([Math.floor(k / W) - R + x0, (k % W) - R + y0]);
  return out.reverse();
}
// Le même chemin, en contournant aussi les êtres (relevés une fois, pas à chaque case) et les charrettes : celui qu'on peut marcher tout de suite,
// au moindre coût si toll est donné.
// Le but peut être pris (la cible) ; le héros passe par la place d'un compagnon.
pathTo.clear = (s, x0, y0, gx, gy, R, who, toll = null) => {
  const dv = s.dv, T = new Set(), C = s.wt && s.wt.cartAt, K = (x, y) => x * 4096 + y;
  for (let j = 0, b = 0; j < s.npcCount; j++, b += ST) {
    const x = dv.getInt16(b + 4, true), y = dv.getInt16(b + 6, true);
    if (j !== who && Math.abs(x - x0) <= R && Math.abs(y - y0) <= R && (x !== gx || y !== gy) && isBodySolid(s, j) && !(who === s.playerIdx && mateOf(s, j))) T.add(K(x, y));
  }
  return pathTo(s, x0, y0, gx, gy, R, who, (x, y) => T.has(K(x, y)) || !!(C && C.size && C.get(K(x, y))), toll);
};
