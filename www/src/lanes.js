// www/src/lanes.js — La rue neuve (pur, 0 DOM/Three/aléa). Quand plus une parcelle ne donne sur une rue, un bourg qui a besoin d'un toit en ouvre une : il cherche,
// au plus près, un bout de terrain où plusieurs maisons tiendraient, et tire un sentier depuis la dernière rue. Ses bras le font comme les autres (way_life.js) ;
// le sentier fini, plotFor y trouve ses parcelles : le bourg grandit le long de ses chemins, jamais au milieu d'un pré.
//   laneFor(s, tid)         { t (tracé), quote, n (maisons possibles) } ou null        openLane(s, tid)   le chantier ouvert, ou null
import { SETTLEMENTS } from './settlement.js';
import { getCell } from './grid.js';
import { townOf } from './economy.js';
import { transientOf } from './climate.js';
import { waysOf, openWay, quoteWay } from './ways.js';
import { planRoute } from './way_route.js';
import { WLIFE } from './way_life.js';
import { plotFits, plotFor, PLOT } from './plots.js';
import { DIR4 } from './works.js';
import { cellsOf } from './room_fit.js';

// out : cases au-delà du bourg ; far : pas de sentier au plus ; most : rues neuves par bourg ; try : terrains essayés ; keep : cuivres laissés par habitant ; again : jours avant de rechercher
export const LANE = Object.freeze({ out: 16, far: 26, most: 3, try: 10, keep: 2, again: 6 });
const OCC = 1 << 20, WAYB = 1 << 22;
export function laneFor(s, tid) {
  const T = SETTLEMENTS[tid]; if (!T || !(T.r > 0)) return null; if (plotFits.no) plotFits.no(s, 0, 0, tid); const R = T.r + LANE.out, cx = Math.round(T.x), cy = Math.round(T.y), Q = [], S = [];
  for (let y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++) { const v = getCell(s.grid, x, y), h = Math.hypot(x - T.x, y - T.y); if (v & WAYB && !(v & OCC) && h < R) S.push([x, y]); if (!((x + y) & 1) && h < R && h > 3) Q.push([h, x, y]); }
  if (!S.length) return null; Q.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]); const C = [];
  for (const [h, x, y] of Q) { if (C.length >= 40) break; for (let r = 0; r < 4; r++) if (plotFits(s, x, y, r).ok) { const d = DIR4[r]; let n = 1; for (const k of [-4, 4, -8, 8]) if (plotFits(s, x + d[1] * k, y + d[0] * k, r).ok) n++; C.push([h - n * 3, x + d[0] * PLOT.step, y + d[1] * PLOT.step, n, cellsOf(x, y, d, 3, 3)]); break; } } // des voisins possibles le long de la même rue
  C.sort((a, b) => a[0] - b[0]);
  for (const [, x, y, n, H] of C.slice(0, LANE.try)) { let b = null, bd = LANE.far; for (const c of S) { const d = Math.max(Math.abs(c[0] - x), Math.abs(c[1] - y)); if (d < bd) { bd = d; b = c; } } if (!b) continue; const r = planRoute(s, 'trail', b, [x, y]), t = r && planRoute.trim(s, r), q = t && t.pts.length > 1 ? quoteWay(s, t) : null; if (q && q.ok && !t.pts.some((p) => H.some((c) => c[0] - p[0] >= 0 && c[0] - p[0] < 2 && c[1] - p[1] >= 0 && c[1] - p[1] < 2)) && Math.max(Math.abs(t.pts[t.pts.length - 1][0] - x), Math.abs(t.pts[t.pts.length - 1][1] - y)) < 2) return { t, quote: q, n }; } // il y mène, sans couper la parcelle
  return null;
}
export function openLane(s, tid) {
  const W = transientOf(s), M = W.lanes || (W.lanes = new Map()), t = townOf(s, tid), L = waysOf(s).filter((q) => q.t === tid && !q.me); if (!t || M.get(tid) > s.day || L.some((q) => q.d === undefined) || L.filter((q) => q.f === 'homes').length >= LANE.most) return null;
  M.set(tid, s.day + LANE.again); const o = laneFor(s, tid); if (!o || o.quote.pay > t.c - LANE.keep * t.pop) return null; const g = openWay(s, -1, o.t, { t: tid, p: 1 }); if (!g.ok) return null; t.c -= o.quote.pay; g.q.cw = WLIFE.hands; g.q.f = 'homes'; return g.q;
}
plotFor.lane = openLane; // work_town.townHouse : plus une parcelle, une rue de plus
