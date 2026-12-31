// www/src/drain_props.js — Ce qui se trouve dans les égouts (pur ; aléa = graine) : la caisse ou le tonneau qu'on a descendu dans un réduit, les gravats, les
// os et le vieil autel des salles de la vieille galerie ; et ce qui y éclaire : les lanternes que le bourg entretient à la citerne, le jour qui tombe par chaque bouche.
//   stuffOf(plan, id, seed) -> [{ kind, x, y, rot, solid }]        stuffRoad(L, seed, on) -> les mêmes, L : les tronçons de roadPlan ; on(x, y) : une case de salle
//   stuffOf.lamps(s, x, y, sky, L, near) : range dans L ce qui éclaire autour de (x, y) (light.stepLight.mine) ; near : drain_map
import { hash2D } from './state.js';
import { surfX, underX } from './under.js';

const LAYER = 3, FAR = 24, LAMP = [5, 0.85], SKY = 4, cheb = (a, b, x, y) => Math.max(Math.abs(a - x), Math.abs(b - y));

export function stuffOf(plan, id, seed) { // entre les deux couchages d'un réduit, contre le mur du fond : une caisse, un tonneau, ou rien
  const L = [], B = plan.nooks; for (let j = 0; j + 1 < B.length; j += 2) { const h = hash2D(id * 31 + j, 5, seed ^ 0x7c3) >>> 0; if (h % 4 === 3) continue; L.push({ kind: h % 4 ? 'prop_crate' : 'prop_barrel', x: (B[j][0] + B[j + 1][0]) / 2, y: (B[j][1] + B[j + 1][1]) / 2, rot: (h >>> 4) % 7 * 0.13 - 0.4, solid: 1 }); }
  return L;
}
export function stuffRoad(P, seed, on) { // dans une salle, à l'écart du passage
  const L = []; let alt = null, top = -1; for (const p of P) for (const [u, v, rx, ry] of p.rooms) {
    const h = hash2D(u, v, seed ^ 0x7c4) >>> 0, off = (x, y) => on(x, y) && P.every((q) => q.line.every(([a, b]) => cheb(a, b, x, y) > 2)), C = []; for (let y = v - ry; y <= v + ry; y++) for (let x = u - rx; x <= u + rx; x++) if (off(x, y)) C.push([x, y]);
    if (!C.length) continue; const c = C[h % C.length], o = C[(h >>> 7) % C.length]; L.push({ kind: 'rubble_pile', x: c[0], y: c[1], rot: h % 6, solid: 1 }); if (o !== c && h & 64) L.push({ kind: 'bones', x: o[0], y: o[1], rot: (h >>> 9) % 6, solid: 0 });
    const a = C.find((q) => q !== c && q !== o && Math.abs(q[0] - u) + Math.abs(q[1] - v) >= 4); if (a && (h >>> 3) > top) { top = h >>> 3; alt = { kind: 'altar', x: a[0], y: a[1], rot: (h >>> 11) % 4 * Math.PI / 2, solid: 1 }; } // un seul autel, dans une seule salle (drain_finds.js)
  }
  if (alt) L.push(alt); return L;
}
stuffOf.lamps = (s, x, y, sky, L, D, near) => {
  const X = surfX(x); for (const q of D.L) if (q.u && X >= q.x0 - FAR && X <= q.x1 + FAR && y >= q.y0 - FAR && y <= q.y1 + FAR) for (const l of q.u.plan.lamps) if (cheb(l[0], l[1], X, y) <= FAR) L.push([underX(l[0], LAYER), l[1], LAMP[0], LAMP[1], -1]);
  if (sky > 0) for (const m of near(s, X, y, FAR)) L.push([underX(m.x, LAYER), m.y, SKY, sky * 0.9, -1]);
};
