// www/src/settle_road.js — Routes entre les bourgs (pur : settle_grid.js + settle_land.js). Sinueuses (déplacement du point
// milieu, 4 niveaux), elles partent des portes et lisent le pays : entre plusieurs tracés possibles, la route prend celui qui
// longe les lacs au lieu de les couper et franchit les rivières au plus étroit, tout droit (settle_ford.js ; gfx_bridge y pose un pont). Chaussée sans trou
// ni pincement en diagonale, accotements dégagés. Sortie : ROADS.push({ a, b, pts, cells, wide }).
import { TC, hf, put, at, cellKey as K } from './settle_grid.js';
import { fordCost, fordPts, fordRoute } from './settle_ford.js';
import { probe } from './settle_land.js';

const ang = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
function trace(a, b, p0, p1, v) { // ligne brisée du tracé n° v
  let pts = [p0, p1];
  for (let lv = 0; lv < 4; lv++) {
    const nx = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1], q = pts[i], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1, o = (hf(a.id * 7 + b.id, lv * 64 + i, 13 + v * 101) - 0.5) * l * (lv ? 0.32 : v < 5 ? 0.22 + (v ? 0.1 : 0) : 0.5 + (v - 5) * 0.07);
      nx.push([(p[0] + q[0]) / 2 - dy / l * o, (p[1] + q[1]) / 2 + dx / l * o], q);
    }
    pts = nx;
  }
  return pts;
}
function wetCost(pts) { // eau sous le tracé (une rivière coûte peu, un lac beaucoup : settle_ford.fordCost) + longueur
  let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const w = fordCost(pts); wetCost.w = w; return w + len * 0.15;
}
const rd = (x, y) => at(x, y) >= TC.ROAD, free = (x, y) => at(x, y) < TC.TOWN || at(x, y) === TC.FARM;
function mend(out, end) { // chaussée sans trou ni pincement en diagonale : un pont se traverse d'une rive à l'autre
  const fill = (x, y) => free(x, y) && (end || !put.bed(x, y)); // dans le lit du fleuve, au dernier passage seulement : avant, un sentier réservé puis tracé ailleurs y laissait une case de route perdue
  for (let i = 0; i < out.length; i += 2) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const x = out[i] + dx, y = out[i + 1] + dy;
    if (!rd(x, y)) { if (fill(x, y) && ((rd(x - 1, y) && rd(x + 1, y)) || (rd(x, y - 1) && rd(x, y + 1)))) put(x, y, TC.ROAD); continue; }
    for (const sy of [-1, 1]) if (rd(x + 1, y + sy) && !rd(x + 1, y) && !rd(x, y + sy) && fill(x + 1, y)) put(x + 1, y, TC.ROAD);
  }
}

// Tracé qui traverse les murs ou les maisons d'un AUTRE bourg que les deux qu'il relie : la chaussée s'y interrompt, et la charrette comble le trou à travers champs.
function through(a, b, pts) {
  const own = (t, x, y) => (x - t.x) ** 2 + (y - t.y) ** 2 < ((t.r | 0) + 3) ** 2; let n = 0;
  for (let i = 1; i < pts.length; i++) { const p = pts[i - 1], q = pts[i], l = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]))); for (let u = 0; u < l; u++) { const x = Math.round(p[0] + (q[0] - p[0]) * u / l), y = Math.round(p[1] + (q[1] - p[1]) * u / l), c = at(x, y); if ((c === TC.WALL || c === TC.LOT) && !own(a, x, y) && !own(b, x, y)) n++; } }
  return n > 8 ? n * 5 : 0; // le coin d'une maison frôlé (2 à 5 cases) se contourne d'un pas : seule une enceinte traversée compte
}
const walled = (t, x, y) => t.plan && Math.max(Math.abs(x - t.x), Math.abs(y - t.y)) < t.plan.W + 1; // dans l'enceinte : la route part de la porte et n'y rentre pas
export function layRoad(ROADS, a, b, wide) { // départ / arrivée aux portes des deux bourgs
  const gate = (t, o) => (t.kind === 'cross' ? null : t.gates.find((g) => (g.to ? g.to.includes(o.id) : Math.abs(g.a - ang(t, o)) < 1e-6))) || { x: t.x, y: t.y };
  const ga = gate(a, b), gb = gate(b, a), p0 = [ga.x, ga.y], p1 = [gb.x, gb.y];
  let pts = null, bc = 1e9;
  for (let v = 0, bw = 99; v < (bw > 7 ? 12 : 5); v++) { const q = trace(a, b, p0, p1, v), c = wetCost(q) + through(a, b, q); if (c < bc - 0.01) { bc = c; pts = q; bw = wetCost.w; } } // un lac en travers : des détours plus larges sont essayés
  if (fordCost.long(pts) > 6 || through(a, b, pts)) { // une grande eau, ou un autre bourg, en travers malgré tout : la route en fait le tour (plus court chemin sur le pays)
    const q = fordRoute(p0, p1, (x, y, px, py) => { const c = probe(x, y), t = at(x, y), own = (x - a.x) ** 2 + (y - a.y) ** 2 < ((a.r | 0) + 3) ** 2 || (x - b.x) ** 2 + (y - b.y) ** 2 < ((b.r | 0) + 3) ** 2;
      return (t >= TC.TOWN && t !== TC.FARM && t < TC.ROAD && !own || walled(a, x, y) || walled(b, x, y) ? 40 : 1) + (c.wet === 2 ? 60 : c.big ? 25 : c.wet === 1 ? 6 : c.wet === 3 ? 2 : 0) + Math.abs(c.e - probe(px, py).e) * 60 + (c.sea ? 1e9 : 0); });
    if (q && wetCost(q) + through(a, b, q) < bc) pts = q;
  }
  pts = fordPts(pts, (x, y) => at(x, y) < TC.TOWN || at(x, y) === TC.FARM || at(x, y) >= TC.ROAD); // ponts droits au plus étroit du lit
  pts = fordPts.bank(pts); // le long du fleuve : sur la berge
  const out = [], share = [Math.round(p0[0]), Math.round(p0[1])], seen = new Set();
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    for (let u = 0; u < l; u += 0.4) {
      const x = Math.round(p[0] + (q[0] - p[0]) * u / l), y = Math.round(p[1] + (q[1] - p[1]) * u / l), k = K(x, y);
      if (at(x, y) >= TC.TOWN && at(x, y) !== TC.FARM) { if (at(x, y) >= TC.ROAD && !seen.has(k)) { seen.add(k); share.push(x, y); } continue; } // déjà dans le bourg, ou sur la chaussée d'une autre route
      if (!seen.has(k)) { seen.add(k); out.push(x, y); }
      const fx = p[0] + (q[0] - p[0]) * u / l, fy = p[1] + (q[1] - p[1]) * u / l, nx = -(q[1] - p[1]) / l, ny = (q[0] - p[0]) / l;
      for (const o of wide ? [-1, 0, 1] : [-0.5, 0.5]) { // chaussée large et lisible : 3 cases vers une ville, 2 sinon
        const rx = Math.round(fx + nx * o), ry = Math.round(fy + ny * o);
        if (at(rx, ry) < TC.TOWN || at(rx, ry) === TC.FARM) put(rx, ry, TC.ROAD);
      }
    }
  }
  if (!out.length) out.push(...share); // toute la route suit la chaussée d'une autre (deux bourgs voisins) : elle garde son fil, sinon l'attelage n'a plus de chemin
  mend(out);
  const m = wide ? 2 : 1; // accotements sans arbres (une case au-delà de la chaussée)
  for (let i = 0; i < out.length; i += 2) for (let dy = -m - 1; dy <= m + 1; dy++) for (let dx = -m - 1; dx <= m + 1; dx++) if (dx * dx + dy * dy <= (m + 1) ** 2) put(out[i] + dx, out[i + 1] + dy, TC.CLEAR);
  ROADS.push({ a: a.key, b: b.key, pts, cells: out, wide: wide ? 1 : 0 });
}
layRoad.mend = (ROADS) => { for (let k = 0; k < 2; k++) for (const r of ROADS) mend(r.cells, true); }; // après les sentiers des lieux : les jonctions sur l'eau n'ont pas de trou non plus
// Tout à la fin : une maison, un pré ou le terrain d'un hameau posé sur l'axe avait laissé un trou dans la chaussée, et la charrette le
// comblait à travers champs (cart_link.js). Le trou se paie en chaussée neuve, au plus court autour de ce qui est bâti ou mouillé.
layRoad.close = (ROADS, wet) => {
  const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]], near = (x, y) => D8.some(([i, j]) => rd(x + i, y + j)); let n = 0;
  const step = (x, y) => { const c = at(x, y); return c === TC.LOT || c === TC.WALL || wet(x, y) ? 0 : c >= TC.ROAD ? 10 : c === TC.YARD ? 60 : 40; };
  for (const r of ROADS) for (let i = 2; i < r.cells.length; i += 2) {
    const x0 = r.cells[i - 2], y0 = r.cells[i - 1], gx = r.cells[i], gy = r.cells[i + 1], far = Math.max(Math.abs(gx - x0), Math.abs(gy - y0)); if (far < 2 || far > 44) continue;
    const D = new Map([[K(x0, y0), [0, null, x0, y0]]]), Q = [[[x0, y0]]], end = K(gx, gy); let hit = null; // une file par coût : le moins cher d'abord
    for (let d = 0; d < Q.length && !hit; d++) for (const [x, y] of Q[d] || []) {
      const me = D.get(K(x, y)); if (me[0] !== d) continue; if (K(x, y) === end) { hit = me; break; }
      for (const [dx, dy] of D8) { const u = x + dx, v = y + dy; if (Math.max(Math.abs(u - x0), Math.abs(v - y0)) > far + 12) continue; const c = K(u, v) === end ? 10 : step(u, v); if (!c || (dx && dy && (!step(u, y) || !step(x, v)))) continue; const e = d + Math.round(c * (dx && dy ? 1.4 : 1)), o = D.get(K(u, v)); if (!o || e < o[0]) { D.set(K(u, v), [e, me, u, v]); (Q[e] || (Q[e] = [])).push([u, v]); } }
    }
    const lay = []; for (let q = hit; q; q = q[1]) { const c = at(q[2], q[3]); if (c < TC.TOWN || c === TC.FARM || (c === TC.TOWN && !near(q[2], q[3]))) lay.push(q); }
    for (const q of lay) { put(q[2], q[3], TC.ROAD); n++; }
  }
  return n;
};
