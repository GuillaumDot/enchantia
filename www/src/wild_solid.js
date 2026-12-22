// www/src/wild_solid.js — Ce qui ferme le pas dans les curiosités du dehors (pur : ni rendu, ni page, ni aléa). Même règle que les
// bourgs (town_solid.js) : une case se ferme là où la forme des modèles posés n'y laisse plus tenir un corps (foot.js), jamais par une
// boîte invisible. Restent souples (on marche dessus, on s'y hisse : bumps.js) le rocher, le tronc couché, la souche, le tas de gravats,
// la barque (footOf.soft). Les murs d'une ruine ferment leur case entière : le plan (ruin_plan.js) fait foi, la brèche est une case vide.
//   wildShut(f, x, y)              la curiosité f (biome_feat.js) ferme-t-elle la case ? (hors murs du plan, chaos et tanières)
//   wildShut.left(f, x, y, gone)   … quand les objets de rang i tels que gone(i) sont partis (movables.js)
//   wildShut.cells(f, i)           les cases que ferme l'objet de rang i (dans featProps), à sa place
import { featProps, featCode, FC } from './biome_feat.js';
import { footOf, footDiscs, cellShut } from './foot.js';

const MEMO = new WeakMap(), WALLS = /^ruin_wall/; // les pans du plan : déjà fermés par leur case
const K = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0, NONE = Object.freeze([]);

function plan(f) { // { at : case -> [[rang, pleins], …], shut : cases fermées }
  let p = MEMO.get(f); if (p) return p;
  const at = new Map(), shut = new Set(); p = { at, shut, there: (x, y) => (featCode(f, x, y, Math.hypot(x - f.x, y - f.y) / f.r) === FC.WALL ? -1 : 0) }; // en face d'un pan de mur : rien à fermer de plus
  p.P = featProps(f, []); p.P.forEach((q, i) => {
    if (WALLS.test(q.k) || footOf.soft(q.k)) return;
    const D = footDiscs.any(q.k, q.x, q.y, q.rot, q.sx, q.sx), near = new Set();
    for (let j = 0; j < D.length; j += 3) { const m = D[j + 2] + 0.6; for (const a of [-m, m]) for (const b of [-m, m]) near.add(K(Math.round((D[j] + a) / 2), Math.round((D[j + 1] + b) / 2))); }
    for (const k of near) (at.get(k) || at.set(k, []).get(k)).push([i, D]);
  });
  MEMO.set(f, p);
  for (const k of at.keys()) if (judge(p, k)) shut.add(k);
  return p;
}
function judge(p, k, gone) {
  const L = p.at.get(k); if (!L) return false;
  let D = NONE; for (const [i, d] of L) if (!gone || !gone(i)) D = D.length ? D.concat(d) : d;
  return D.length > 0 && cellShut.close(D, (k >>> 16) << 16 >> 16, (k & 0xffff) << 16 >> 16, (x, y) => p.there(x, y) || cellShut.share(D, x, y));
}
export function wildShut(f, x, y) { return plan(f).shut.has(K(x, y)); }
wildShut.left = (f, x, y, gone) => judge(plan(f), K(x, y), gone);
wildShut.cells = (f, i) => { const p = plan(f), out = []; for (const k of p.shut) if (p.at.get(k).some((e) => e[0] === i)) out.push(k); return out; };
// La pièce qu'on y affronte (thing_at.js) : le pan de mur le plus proche si la case en est un (wall), sinon l'objet qui pèse le plus dessus.
wildShut.on = (f, x, y, wall) => {
  const p = plan(f); let b = null, n = 0;
  if (wall) { n = 9; for (const q of p.P) if (WALLS.test(q.k)) { const d = Math.hypot(q.x - x, q.y - y); if (d < Math.min(n, 1.6)) { n = d; b = q; } } return b; }
  for (const [i, D] of p.at.get(K(x, y)) || []) { const q = cellShut.share(D, x, y); if (q > n) { n = q; b = p.P[i]; } } return b;
};
