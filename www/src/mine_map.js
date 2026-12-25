// www/src/mine_map.js — Le sous-sol sur la grille (pur, 0 DOM/Three). Toutes les mines du monde, en un registre par partie (s.ug, refait au
// chargement) : celles où l'on travaille (settle_coron.MINES), les vieilles mines des vallées et des monts (mine_sites.js), celles qu'on a ouvertes
// en jeu (s.w.mf). Une case du fond est creusée ou de la roche ; la grille demande ici ce qu'il en est (grid.getCell pour x < -1024, under.js), donc
// collisions, chemins, combat, sons et lumières marchent sous terre comme au jour. Ce qui se garde (s.w.ug) tient en peu : par mine touchée,
// [cases du plan creusées, percées du héros à l'étage 1, à l'étage 2 (deux signes par case), boisage, ce qu'on y a déjà vu ou pris].
import { hash2D } from './state.js';
import { vnoise } from './land.js';
import { MINES } from './settle_coron.js';
import { wildMines, mineGround } from './mine_sites.js';
import { minePlan, planCell, planAt, PLAN, CK } from './mine_plan.js';
import { depthOf, surfX, underX, UNDER } from './under.js';
import { worldOf } from './climate.js'; import { sideOre } from './zone_res.js'; import { zoneAt } from './biome.js'; import { hf } from './settle_grid.js';

export const UGS = Object.freeze({ n: 0, d1: 1, d2: 2, shore: 3, seen: 4 }); // s.w.ug[clé]
const D4 = [[1, 0], [0, 1], [-1, 0], [0, -1]], ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', K = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0;
const FLOOR = (1 | (1 << 7) | (1 << 12) | (8 << 20)) >>> 0, WALL = ((3 << 10) | (3 << 12) | (1 << 20)) >>> 0; // sol de terre battue sous un toit ; roche pleine
const OREFR = ['iron', 'copper', 'coal', 'silver', 'gold', 'starsteel', 'coke', 'sulfur', 'flint', 'crystal', 'orichalc']; // l'indice est sauvegardé : on n'ajoute qu'à la fin
export const WORKED = 150, FRESH = 8; // cases déjà creusées d'une mine en activité, d'une mine qu'on vient d'ouvrir

// Une mine ouverte en jeu, telle qu'on la garde : [x, y, sens 0-3, minerai (OREFR), bourg (-1 : le héros), jour] -> la même forme que les autres.
export function mineFrom(r) {
  const [x, y, d, o, t, day] = r, dir = D4[d & 3]; return { key: `f${x}_${y}`, name: mineFrom.nom ? mineFrom.nom(t) : 'Mine neuve', x, y, cave: [x, y], in: [...dir], ore: OREFR[o] || 'iron', side: 'mont', zone: zoneAt(hf.seed >>> 0, x, y) || 1, made: 1, by: t, day, town: -1, site: -1 };
}
const inward = (m) => { if (m.in) return m.in; const dx = m.cave[0] - m.x, dy = m.cave[1] - m.y; return Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx) || 1, 0] : [0, Math.sign(dy)]; };

function unit(s, m) { // une mine du registre ; at : case -> genre (mine_plan.CK)
  const mm = m.in ? m : { ...m, in: inward(m) }, st = (s.w && s.w.ug && s.w.ug[m.key]) || null, h = hash2D(mm.cave[0], mm.cave[1], s.seed ^ 0x33) >>> 0;
  const U = { key: m.key, m: mm, src: m, name: m.name, ore: m.ore, wild: !!m.wild, made: !!m.made, plan: null, n0: m.wild ? 120 + h % 190 : m.made ? FRESH : WORKED, st, n: 0, at: new Map(), rev: 0 };
  U.box = [[0, -PLAN.B], [PLAN.A, PLAN.B]].map(([a, b]) => planCell(mm, a, b)); U.x0 = Math.min(U.box[0][0], U.box[1][0]); U.x1 = Math.max(U.box[0][0], U.box[1][0]); U.y0 = Math.min(U.box[0][1], U.box[1][1]); U.y1 = Math.max(U.box[0][1], U.box[1][1]);
  return U;
}
function dig(U) { // creuse le plan jusqu'à n, puis les percées du héros (à la première visite : une mine qu'on ne voit pas ne coûte rien)
  if (U.plan) return U; U.plan = minePlan(U.m, 0); const P = U.plan.cells, want = Math.min(P.length, U.st ? U.st[UGS.n] : U.n0);
  for (let i = 0; i < want; i++) mark(U, P[i]); U.n = want;
  if (U.st) for (const k of [1, 2]) { const d = U.st[k] || ''; for (let i = 0; i + 1 < d.length; i += 2) { const [x, y] = planCell(U.m, ABC.indexOf(d[i]), ABC.indexOf(d[i + 1]) - PLAN.B), q = K(underX(x, k), y); if (!U.at.has(q)) U.at.set(q, CK.cut); } }
  return U;
}
const mark = (U, c) => { const [x, y] = planCell(U.m, c[0], c[1]); U.at.set(K(underX(x, c[2]), y), c[3]); };

// Le registre de la partie. Refait quand le monde change (partie chargée, mine ouverte) : ugOf.reset(s).
export function ugOf(s) {
  const W = s.w, g = s.grid; if (s.ug && s.ug.w === W && s.ug.g === g) return s.ug;
  const list = MINES.filter((m) => m.cave).concat(g && g.seed === (wildMines.seed ? wildMines.seed() : g.seed) ? wildMines() : [], ((W && W.mf) || []).map(mineFrom)).map((m) => unit(s, m));
  const R = s.ug = { w: W, g, list, by: new Map(list.map((U) => [U.key, U])), cell: (x, y) => (x < LOW && ugOf.deep ? ugOf.deep(s, x, y) : cellAt(R, x, y)), floor: (x, y) => (x < LOW && ugOf.deepFloor ? ugOf.deepFloor(s, x, y) : ugFloor(x, y)), rev: 0, last: null };
  if (g) { g.ug = R; const made = list.filter((U) => U.made); g.mg = null; if (made.length) { g.mg = new Map(mineGround.wild()); for (const U of made) mineGround(U.m, g.mg); g.map.clear(); g.lk = -1; } }
  return R;
}
ugOf.deep = ugOf.deepFloor = null; // l'étage du dessous, posé par drain_map.js
ugOf.reset = (s) => { s.ug = null; return ugOf(s); };
const inBox = (U, X, y) => X >= U.x0 && X <= U.x1 && y >= U.y0 && y <= U.y1;
const unitAt = (R, x, y) => { const X = surfX(x), l = R.last; if (l && inBox(l, X, y)) return l; for (const U of R.list) if (inBox(U, X, y)) return (R.last = dig(U)); return null; };
const LOW = UNDER.EDGE - UNDER.W * UNDER.DEEP; // plus à l'ouest encore : les égouts (drain_map.js)
export const mineAt = (s, x, y) => (x < UNDER.EDGE && x >= LOW ? unitAt(ugOf(s), x, y) : null); // la mine où se trouve une case du fond

// Le filon : veines larges de deux ou trois cases, qui courent d'une galerie à l'autre ; plus denses à l'étage du dessous.
const vein = (x, y) => vnoise(x, y * 1.7, 5, 0x0fe5) > (depthOf(x) > 1 ? 0.6 : 0.66) && (hash2D(x, y, 0x5ea1) >>> 0) % 5 > 0;
function cellAt(R, x, y) {
  const U = depthOf(x) <= UNDER.DEEP ? unitAt(R, x, y) : null; const c = U && U.at.get(K(x, y)); if (c) return (c === CK.shaft && x >= UNDER.EDGE - UNDER.W) || (ugOf.shut && ugOf.shut(U, K(x, y))) ? (FLOOR | (1 << 20)) >>> 0 : FLOOR; // trou de la descenderie ; caisse, berline, éboulis au coin d'une salle (mine_props.js)
  return (WALL | (U && vein(x, y) ? 6 : 3)) >>> 0;
}
// Genre d'une case creusée (mine_plan.CK), 0 si c'est de la roche.
export const cutAt = (s, x, y) => { const U = mineAt(s, x, y); return U ? U.at.get(K(x, y)) || 0 : 0; };
// Le minerai d'une case de filon : surtout celui de la mine, parfois un autre ; à l'étage du dessous, un meilleur de temps en temps.
export function oreAt(U, x, y) { return sideOre(U.ore, U.m.zone, (hash2D(x, y, 0x0e) >>> 0) % 100, depthOf(x) > 1); }

// L'état gardé de la mine U (créé quand quelque chose y change vraiment).
export function ugState(s, U) { if (U.st) return U.st; const W = worldOf(s), R = W.ug || (W.ug = {}); if (s.ug) s.ug.w = W; dig(U); return (U.st = R[U.key] = R[U.key] || [U.n, '', '', U.wild ? 40 : 80, 0]); }
const touch = (s, U, x, y, by, t = 'mine_cut') => { U.rev++; s.ug.rev++; const g = s.grid; if (g && g.edits.size) { g.edits.delete(K(x, y)); g.active.delete(K(x, y)); } s.events.push({ t, key: U.key, x, y, by, tick: s.tick }); };

// Dans quel permis a-t-on le droit de percer ? Jamais derrière la bouche, ni hors du plan de la mine.
export function canCut(s, x, y) { const U = mineAt(s, x, y); if (!U || U.at.has(K(x, y))) return false; const [a, b] = planAt(U.m, surfX(x), y); return a >= 1 && a < PLAN.A && Math.abs(b) < PLAN.B && depthOf(x) <= UNDER.DEEP; }
// Perce une case hors plan (ou en avance sur lui) : le héros, un compagnon. Rend vrai si la roche a cédé.
export function carve(s, x, y, by = -1) {
  if (!canCut(s, x, y)) return false; const U = mineAt(s, x, y), S = ugState(s, U), k = depthOf(x), [a, b] = planAt(U.m, surfX(x), y);
  U.at.set(K(x, y), CK.cut); S[k] += ABC[a] + ABC[b + PLAN.B]; touch(s, U, x, y, by); return true;
}
// Un éboulement rebouche une case percée par le héros. Les cases du plan sont boisées : elles tiennent.
carve.fill = (s, x, y) => {
  const U = mineAt(s, x, y); if (!U || !U.st || U.at.get(K(x, y)) !== CK.cut) return false; const k = depthOf(x), [a, b] = planAt(U.m, surfX(x), y), w = ABC[a] + ABC[b + PLAN.B], d = U.st[k];
  for (let i = 0; i + 1 < d.length; i += 2) if (d[i] + d[i + 1] === w) { U.st[k] = d.slice(0, i) + d.slice(i + 2); U.at.delete(K(x, y)); touch(s, U, x, y, -1, 'mine_fall'); return true; }
  return false;
};
carve.at = (U, k, i) => { const d = (U.st && U.st[k]) || ''; if (i < 0 || i + 1 >= d.length) return null; const [x, y] = planCell(U.m, ABC.indexOf(d[i]), ABC.indexOf(d[i + 1]) - PLAN.B); return [underX(x, k), y]; }; // la percée de rang i / 2
// L'équipe avance de c cases sur le plan. Rend les cases ouvertes [[x, y]…] (coordonnées du fond).
export function growMine(s, U, c, by = -1) {
  dig(U); const S = ugState(s, U), out = [], P = U.plan.cells;
  while (c > 0 && U.n < P.length) { const q = P[U.n++], [X, y] = planCell(U.m, q[0], q[1]), x = underX(X, q[2]), was = U.at.get(K(x, y)); U.at.set(K(x, y), q[3]); if (was) continue; c--; out.push([x, y]); touch(s, U, x, y, by); }
  S[UGS.n] = U.n; return out;
}
// Le front de taille : les prochaines cases à abattre, et d'où on les attaque : [{ x, y, fx, fy }] (n au plus).
export function frontsOf(s, U, n = 4) {
  dig(U); const out = [], P = U.plan.cells, used = new Set();
  for (let i = U.n; i < P.length && i < U.n + 24 && out.length < n; i++) {
    const [X, y] = planCell(U.m, P[i][0], P[i][1]), x = underX(X, P[i][2]); if (U.at.has(K(x, y))) continue;
    for (const [dx, dy] of D4) { const q = K(x + dx, y + dy); if (!U.at.has(q) || used.has(q)) continue; used.add(q); out.push({ x: x + dx, y: y + dy, fx: x, fy: y }); break; }
  }
  return out;
}
// La mine dont l'entrée taillée ferme la case (x, y) du jour (thing_at.js) : une vieille mine ou une mine ouverte en jeu, sinon null.
ugOf.mouth = (s, x, y) => { const g = s.grid, G = g && (g.mg || (g.seed === wildMines.seed() ? mineGround.wild() : null)); if (!G || G.get(K(x, y)) !== 1) return null; let b = null, bd = 9; for (const U of ugOf(s).list) { const d = Math.max(Math.abs(U.m.cave[0] - x), Math.abs(U.m.cave[1] - y)); if ((U.wild || U.made) && d < bd) { bd = d; b = U; } } return b; };
ugOf.dig = dig; ugOf.K = K; ugOf.dirs = D4;
ugOf.ore = (k) => OREFR.indexOf(k); ugOf.vein = vein;
// Une salle de la mine, de rang i (chambres et tailles déjà ouvertes), au centre : [x, y] du fond, ou null.
ugOf.hall = (U, i = 0, k = 0) => { dig(U); const H = U.plan.parts.filter((p) => p.kind === CK.hall && p.at + p.n <= U.n && (!k || p.k === k)); if (!H.length) return null; const p = H[i % H.length], c = U.plan.cells[p.at + (p.n >> 1)], [X, y] = planCell(U.m, c[0], c[1]); return [underX(X, c[2]), y]; };

// Hauteur du sol sous terre (relief.js) : à peu près de niveau, avec les creux qu'usent les berlines. Ne dépend pas de ce qui est creusé.
export const ugFloor = (x, y) => 4 + (vnoise(surfX(x), y, 9, 0x77 + depthOf(x)) - 0.5) * 0.55;
