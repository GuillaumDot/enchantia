// www/src/work_fit.js — Où l'on se tient pour travailler, et devant quoi (pur : ni rendu, ni page, ni aléa). Celui qui a la chose de son
// métier sous la main la prend pour ouvrage (gest_trade.NEED choisit ses gestes d'après elle) ; celui qui a un mur devant lui, sans être
// maçon ni prêtre, lui tourne le dos ; celui dont le poste n'a rien va deux ou trois cases plus loin, près d'une chose de son métier.
//   standAt(s, trade, x0, y0, fx, fy, px, pz, how)   sa place depuis la case (x0, y0), le corps en (px, pz) (m), (fx, fy) : ce que la routine lui
//        fait regarder ; how : 'work', 'job' (un vrai ouvrage : ce qu'il a devant, toujours) ou 'drink'. Rend { th : { k, soil, wall, water }, x, z, hx, hz
//        (le corps, le point de la chose ; x absent : rien à approcher), face (cap à tenir sans chose, ou undefined) }
//   postFor(s, i, trade, x0, y0, fx, fy)   { x, y, fx, fy } : la case où il travaillera, ou null : la sienne. Une fois par poste et par jour (s._wkP, jamais sauvegardé)
import { getCell } from './grid.js';
import { roomAt } from './interiors.js';
import { thingAt } from './thing_at.js';
import { abordAt } from './abord.js';
import { openFacing } from './life_anim.js';
import { pathTo } from './collide.js';
import { tradeOf } from './livelihood.js';

const BUILT = /^(roof|wall|tower|pal)$/, WALLS = /^(mason|priest|timberman)$/, TILLS = /^(peasant|farmer|child)$/, R8 = [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]], CM = 2;
const surf = (s, x, y) => (s.cellAt ? s.cellAt(x, y) : getCell(s.grid, x, y)) & 15, cheb = (a, b, c, d) => Math.max(Math.abs(a - c), Math.abs(b - d));
const open = (s, x, y) => !(s.blocked && s.blocked(x, y)) && !roomAt(x, y);
const mine = (trade, t) => !!t && !BUILT.test(t.sort) && !!abordAt.TOOL[trade] && abordAt.TOOL[trade].test(t.k);

export function standAt(s, trade, x0, y0, fx, fy, px, pz, how = 'work') {
  if (Math.hypot(px - x0 * CM, pz - y0 * CM) > 1.2) { px = x0 * CM; pz = y0 * CM; } // le corps est encore en chemin : vue de sa case
  const W = { th: null, face: undefined }, F = fx != null && cheb(fx = Math.round(fx), fy = Math.round(fy), x0, y0) < 2 && (fx !== x0 || fy !== y0), t = F ? thingAt(s, fx, fy, x0, y0) : null, solid = !!t && BUILT.test(t.sort);
  const own = surf(s, x0, y0), soil = own === 5 || (F && !t && surf(s, fx, fy) === 5) ? 5 : own, field = soil === 5 && TILLS.test(trade);
  const front = () => (t && !solid ? abordAt(s, fx, fy, x0, y0, px, pz) : null), P = (how !== 'work' || mine(trade, t) ? front() : null) || (how === 'work' ? abordAt.tool(s, trade, x0, y0, px, pz) : null) || (how === 'work' && !field ? front() : null);
  if (P) { W.x = P.x; W.z = P.z; W.hx = P.hx; W.hz = P.hz; W.th = { k: P.k, soil: -1, wall: 0, water: 0 }; return W; }
  const yaw = fx != null && (fx !== x0 || fy !== y0) ? Math.atan2(fx - x0, fy - y0) : 0, ux = Math.round(Math.sin(yaw)), uy = Math.round(Math.cos(yaw));
  let wall = 0; for (let d = 1; d <= 2 && !wall; d++) { const q = thingAt(s, x0 + ux * d, y0 + uy * d, x0, y0); if (q && BUILT.test(q.sort)) wall = d; }
  let water = 0; if (/^(fisher|home)$/.test(trade)) for (const [a, b] of R8) if (surf(s, x0 + a, y0 + b) === 4) { water = 1; W.face = Math.atan2(a, b); break; } // le pêcheur, la lavandière : vers l'eau
  if (!water && field && t) for (const [a, b] of R8) if (surf(s, x0 + a, y0 + b) === 5 && !thingAt(s, x0 + a, y0 + b, x0, y0)) { W.face = Math.atan2(a, b); break; } // la clôture devant lui : il bêche à côté
  if (!water && wall && !WALLS.test(trade)) { W.face = openFacing(s, x0, y0, yaw, x0 - ux * 4, y0 - uy * 4); if (W.face === undefined) W.face = Math.atan2(-ux, -uy); wall = 0; } // dos au mur
  W.th = { k: '', soil, wall: wall ? 1 : 0, water }; return W;
}

// Le pas vers sa place w (standAt), dans u.spot (loco.js). S'il s'est tenu ailleurs entre-temps (un mur où il s'adossait, un geste, une poussée), il y
// revient une seconde après avoir fini ; un vrai ouvrage tient sa propre place.
const TIED = /^(lean_|sit_|warm_|pet_|push_|pull_|strain)/;
standAt.step = (u, w, dt) => {
  if (w.x === undefined || u.seat || u.tote || u.lnP) return; const F = u.rig && u.rig.flow, tied = !!F && ((F.act && !F.act.out) || (F.stance && TIED.test(F.stance.D.name)));
  w.off = u.spot && u.spot !== w.sp && !w.job && !tied ? (w.off || 0) + dt : 0; if (!u.spot || w.off > 1) { w.off = 0; u.spot = w.sp = { x: w.x, z: w.z }; }
};

// Son poste a-t-il déjà de quoi travailler ? Une chose du métier à une case, la terre du champ, le mur du maçon, l'eau du pêcheur.
function served(s, trade, x0, y0, fx, fy) {
  if (TILLS.test(trade) && surf(s, x0, y0) === 5) return true;
  if (WALLS.test(trade) && fx != null) { const t = thingAt(s, Math.round(fx), Math.round(fy), x0, y0); if (t && BUILT.test(t.sort)) return true; }
  if (trade === 'fisher') for (const [a, b] of R8) if (surf(s, x0 + a, y0 + b) === 4) return true;
  for (const [a, b] of R8) if (mine(trade, thingAt(s, x0 + a, y0 + b, x0, y0))) return true;
  return false;
}
function seek(s, i, trade, x0, y0, took) { // la chose la plus proche, à deux ou trois cases ; une case libre à côté, que personne n'a prise, et où l'on va à pied
  for (let d = 2; d <= 3; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue; const x = x0 + dx, y = y0 + dy, till = TILLS.test(trade) && surf(s, x, y) === 5, wet = trade === 'fisher' && surf(s, x, y) === 4;
    if (!till && !wet && !mine(trade, thingAt(s, x, y, x0, y0))) continue; if (till && !open(s, x, y)) continue;
    const C = R8.map(([a, b]) => [x + a, y + b]).filter(([a, b]) => cheb(a, b, x0, y0) <= 3 && !took.has(a * 4096 + b) && open(s, a, b) && surf(s, a, b) !== 4).sort((p, q) => Math.hypot(p[0] - x0, p[1] - y0) - Math.hypot(q[0] - x0, q[1] - y0));
    for (const [a, b] of C) { if (!till && !wet && !abordAt(s, x, y, a, b, a * CM, b * CM)) continue; const w = pathTo(s, x0, y0, a, b, 6, i), e = w[w.length - 1]; if ((!e && (a !== x0 || b !== y0)) || (e && (e[0] !== a || e[1] !== b)) || w.length > 7) continue; return { x: a, y: b, fx: x, fy: y }; }
  }
  return null;
}
export function postFor(s, i, trade, x0, y0, fx, fy) {
  if (!abordAt.TOOL[trade] || /^(hewer|timberman)$/.test(trade)) return null; // à la mine, chacun a son poste (mine_jobs.js)
  const S = s._wkP && s._wkP.day === s.day ? s._wkP : (s._wkP = { day: s.day, by: new Map(), took: new Set() }), k = trade + x0 + ',' + y0 + ',' + fx + ',' + fy, o = S.by.get(i); if (o && o.k === k) return o.q;
  if (o && o.q) S.took.delete(o.q.x * 4096 + o.q.y);
  const q = served(s, trade, x0, y0, fx, fy) ? null : seek(s, i, trade, x0, y0, S.took); if (q) S.took.add(q.x * 4096 + q.y); S.by.set(i, { k, q }); return q;
}
postFor.plan = (s, i, n, r) => { // npc_routine.plan, au travail : son poste (r.tx, r.ty, tourné vers r.fx, r.fy) devient la case d'à côté de sa chose (posé par sim_core)
  const q = postFor(s, i, tradeOf(s, i, n, s.ext[i] || undefined), r.tx, r.ty, r.fx, r.fy); if (q) { r.tx = q.x; r.ty = q.y; r.fx = q.fx; r.fy = q.fy; } return !!q;
};
