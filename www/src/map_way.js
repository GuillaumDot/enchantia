// www/src/map_way.js — Aller loin pour une carte, et en revenir (pur : 0 DOM/Three/aléa, cœur headless). Loin du héros, un habitant marche
// tout droit (mind_go.farStep) et reste où son dernier but l'a laissé. Qui part relever un blanc ou porter une nouvelle à cent cases de chez lui
// se plantait donc au bord du premier lac, ou ne rentrait jamais. Ici : arrêté par l'eau ou la falaise, il rejoint les chemins (wr_roads : ponts,
// gués) et les suit ; l'affaire faite, ou manquée, il rentre chez lui, et le cartographe à sa table.
import { getNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { realX } from './fold.js';
import { solidAt } from './collide.js';
import { GO, sparse, walkMin } from './mind_go.js';
import { chooseGoal } from './mind_goals.js';
import { runStep } from './mind_verbs.js';
import { walkPath } from './wr_roads.js';

// stop : minutes sans avancer avant de prendre les chemins ; far : plus près, il y va tout droit ; by, near : borne toutes les N cases, touchée à N cases ;
// late : heure où l'on doit être arrivé ; back : cases de chez lui au-delà desquelles il rentre
export const MAPWAY = Object.freeze({ stop: 12, far: 16, by: 6, near: 2, late: 19.5, back: 14 });
const N = {}, H = {}, ROAD = new WeakMap(); // ROAD : plan en cours -> { P cases à plat, k borne } (jamais sauvé)
const awayOf = (n, x, y) => Math.max(Math.abs(realX(n.gridX) - x), Math.abs(n.gridY - y)); // à l'étage, il est à sa maison (fold.js)
export const seatOf = (e) => (e && ((e.mp && e.work) || e.home || e.work)) || null; // où il rentre : le cartographe à sa table, les autres chez eux
export const strayOf = (e, n) => Math.min(...[e.home, e.work].map((q) => (q ? awayOf(n, q[0], q[1]) : 1e9))); // cases jusqu'à chez lui ou à son ouvrage, au plus près

// Tout droit, la ligne de (x0, y0) à (x1, y1) bute-t-elle sur plus d'eau ou de roche qu'on n'en contourne à l'aveugle (mind_go : GO.hop) ?
function walled(s, x0, y0, x1, y1) {
  const L = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); let run = 0;
  return sparse(s, () => { for (let k = 1; k < L; k++) { if (!solidAt(s, Math.round(x0 + (x1 - x0) * k / L), Math.round(y0 + (y1 - y0) * k / L))) run = 0; else if (++run >= GO.hop) return true; } return false; });
}
const townIn = (x, y) => SETTLEMENTS.find((t) => Math.hypot(t.x - x, t.y - y) <= (t.r || 0) + 2);
// Il prend les chemins de là où il est jusqu'à (x, y) ; faux si le détour le mènerait à la nuit.
function takeRoad(s, m, n, x, y) {
  const P = walkPath(realX(n.gridX), n.gridY, Math.round(x), Math.round(y)), d = walkMin(P.length / 2); if (s.minute + d > MAPWAY.late * 60) return false;
  ROAD.set(m, { P, k: MAPWAY.by }); m.life += Math.round(d * 1.3); fresh(m); return true;
}
// Un pas vers (x, y), à r cases : comme mind_verbs.reach (1 arrivé, 0 en route, -1 il renonce) ; un lac sur la ligne, ou un obstacle qui l'arrête
// en route, lui fait prendre les chemins.
export function roadReach(s, i, m, x, y, r = 1) {
  const n = getNpc(s, i, N); let w = ROAD.get(m);
  if (!w) { // au départ : un lac sur la ligne, ou un bourg où entrer (ses portes sont au bout des routes) ? Il prend les chemins
    ROAD.set(m, w = { P: [], k: 0 }); const x0 = realX(n.gridX), y0 = n.gridY;
    if (awayOf(n, x, y) > MAPWAY.far) { const lake = walled(s, x0, y0, x, y), T = townIn(x, y); if ((lake || (T && T !== townIn(x0, y0))) && !takeRoad(s, m, n, x, y) && lake) return -1; }
    w = ROAD.get(m);
  }
  if (w.k * 2 < w.P.length) { // sur le chemin, borne par borne
    const g = runStep.reach(s, i, m, w.P[w.k * 2], w.P[w.k * 2 + 1], MAPWAY.near); if (g > 0) { w.k += MAPWAY.by; fresh(m); } return Math.min(g, 0);
  }
  const g = runStep.reach(s, i, m, x, y, r); if (w.k || g > 0 || (g === 0 && (m.bt | 0) < MAPWAY.stop)) return g;
  return takeRoad(s, m, getNpc(s, i, n), x, y) ? 0 : -1;
}
const fresh = (m) => { m.wait = 0; m.bd = undefined; m.bt = 0; m.stk = 0; };

// Le verbe « mapway » : aller à (st.x, st.y). ext.mh (sauvé) : il est parti loin de chez lui pour une carte ; il s'efface quand il est rentré (st.home).
export function mapWay(s, i, m, st, now, n, e) {
  if (!st.home) e.mh = 1; const g = roadReach(s, i, m, st.x, st.y, st.r); if (g > 0 && st.home) delete e.mh; return g;
}
// Le but « maphome » : l'affaire faite (la nouvelle à porter passe avant : survey.newsGoal), il rentre. Un essai par jour.
export function homeGoal(s, i) {
  const e = s.ext[i], at = e && e.mh && seatOf(e); if (!at) return null; const n = getNpc(s, i, H), d = awayOf(n, at[0], at[1]); if (strayOf(e, n) <= MAPWAY.back) { delete e.mh; return null; }
  if (chooseGoal.mem(s, i).mh === s.day || s.minute + walkMin(d) > MAPWAY.late * 60) return null;
  return { k: 'maphome', sc: 60, S: [{ k: 'mapway', x: at[0], y: at[1], r: 3, home: 1 }], o: { mem: 'mh', min: walkMin(d) * 2 } };
}
