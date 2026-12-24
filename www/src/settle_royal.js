// www/src/settle_royal.js — La Route Royale (pur : settle_grid.js, settle_land.js) : la seule route qui mène de la capitale au Grand Pont.
// settle_road.js trace chacun de ses tronçons, de porte à porte ; ici, elle prend trois cases partout (virages, ponts, bord de l'eau, là
// où une ferme barrait le tracé) et traverse aussi les bourgs : dans chaque lieu de la chaîne, une rue de trois cases relie la porte d'entrée
// à la porte de sortie, au large des maisons, des murs, des tours et des arbres ; le petit mobilier s'écarte. Seules les portes de ville la
// resserrent (la voûte d'un portail : gate_frame.js).
//   layRoyal(chain, roads, to)  chain : bourgs dans l'ordre ; roads : les tronçons entre eux ; to : dernière case (la chaussée du pont). Rend le
//     nombre de rues qui n'ont pas trouvé leur passage (0 attendu) ; t.royal : la rue du bourg t ([x, y, …], du bout vers le début)
//   layRoyal.width(x, y, ok)  largeur libre de la chaussée en (x, y), la plus petite des quatre directions (cases ; diagonale : 1,41 par pas)
import { TC, put, at, plant, planted, cellKey as K } from './settle_grid.js';
import { wetAt } from './settle_land.js';

const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]], GATE = 3.2;
const SMALL = /bench|brazier|lantern|crate|barrel|woodpile|cart|banner|signpost|shrine/; // petit mobilier : on le retire du passage
const each = (x, y, f) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) f(x + i, y + j, i, j); };
const lay = (x, y, c) => { if (at(x, y) === TC.LOT || at(x, y) === TC.WALL) return false; if (planted(x, y)) plant.cut(x, y); put(x, y, c); return true; };
function stamp(x, y, c) { each(x, y, (X, Y, i, j) => { if (lay(X, Y, c)) return; if (j) lay(X, y - 2 * j, c); if (i) lay(x - 2 * i, Y, c); }); } // une maison au bord : la chaussée gagne de l'autre côté

const D4 = [[1, 0, 1], [0, 1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2]];
function fat(c, code) { // aucun pincement, même en biais au coin d'une maison : sous trois cases, la chaussée gagne du côté libre
  const rd = (x, y) => at(x, y) >= TC.ROAD, wide = (x, y) => { for (const [dx, dy, l] of D4) { const e = [1, 1]; let n = 1; for (const k of [0, 1]) while (e[k] < 5 && rd(x + dx * e[k] * (k ? -1 : 1), y + dy * e[k] * (k ? -1 : 1))) { e[k]++; n++; } for (const k of [0, 1, 0, 1]) if (n * l < 2.8 && lay(x + dx * e[k] * (k ? -1 : 1), y + dy * e[k] * (k ? -1 : 1), code)) { e[k]++; n++; } } };
  for (let i = 0; i < c.length; i += 2) { wide(c[i], c[i + 1]); if (i && c[i] !== c[i - 2] && c[i + 1] !== c[i - 1]) for (const [x, y] of [[c[i], c[i - 1]], [c[i - 2], c[i + 1]]]) if (rd(x, y)) wide(x, y); }
}

function cross(t, cx, cy, R, p0, p1, stops) { // rue de trois cases de p0 à p1 dans un carré de 2 R ; t : le bourg traversé (ou null) ; stops : portes par où l'on passe
  const W = R * 2 + 1, x0 = cx - R, y0 = cy - R, busy = new Map(), cell = (p) => K(Math.round(p.x), Math.round(p.y));
  if (t) { for (const p of t.props) if (!busy.get(cell(p))) busy.set(cell(p), SMALL.test(p.k) ? 0 : 1);
    for (const w of t.walls) if (w.k === 'tower') each(Math.round(w.x), Math.round(w.y), (x, y) => { if (Math.hypot(x - w.x, y - w.y) < 1.5) busy.set(K(x, y), 2); }); } // le pied d'une tour déborde du mur
  const V = R * 2 + 5, SH = new Uint8Array(V * V), WD = new Uint8Array(V * V), memo = (M, f) => (x, y) => { const k = (y - y0 + 2) * V + x - x0 + 2; return (M[k] || (M[k] = f(x, y) ? 2 : 1)) === 2; }; // chaque case jugée une fois : la recherche la regarde des dizaines de fois
  const shut = memo(SH, (x, y) => { const c = at(x, y), b = busy.get(K(x, y)); return c === TC.LOT || c === TC.WALL || planted(x, y) || b === 2 || (b && c !== TC.GATE && c !== TC.STREET && c !== TC.ROAD); });
  const door = (x, y) => stops.some((g) => Math.hypot(x - g.x, y - g.y) < GATE), wide = memo(WD, (x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (shut(x + i, y + j)) return false; return true; });
  const near3 = (x, y) => { let q = 0; each(x, y, (X, Y) => { if (busy.has(K(X, Y))) q += 2; }); return q; }, rampart = (x, y) => { for (const [i, j] of N8) if (at(x + i * 2, y + j * 2) === TC.WALL) return 3; return 0; };
  if ([p0, p1].some((p) => Math.max(Math.abs(p[0] - cx), Math.abs(p[1] - cy)) > R)) return null; // hors du carré : l'indice se replierait sur une autre case
  const n = W * W, g = new Float32Array(n).fill(1e9), from = new Int32Array(n).fill(-1), done = new Uint8Array(n), id = (x, y) => (y - y0) * W + x - x0, bins = [], s = id(...p0), e = id(...p1);
  const push = (i, v) => { const b = Math.round(v * 2); (bins[b] || (bins[b] = [])).push(i); };
  g[s] = 0; push(s, 0);
  for (let b = 0; b < bins.length && !done[e]; b++) for (let h = 0; bins[b] && h < bins[b].length; h++) {
    const i = bins[b][h]; if (done[i]) continue; done[i] = 1; const x = x0 + i % W, y = y0 + ((i / W) | 0);
    for (const [dx, dy] of N8) {
      const X = x + dx, Y = y + dy; if (X < x0 || Y < y0 || X > x0 + 2 * R || Y > y0 + 2 * R) continue; const j = id(X, Y); if (done[j]) continue;
      const c = at(X, Y); if (j !== e && (door(X, Y) ? c < TC.ROAD || c === TC.WALL || (dx && dy) : !wide(X, Y))) continue;
      const v = g[i] + (dx && dy ? 1.45 : 1) * ((c >= TC.ROAD ? 1 : c === TC.YARD ? 5 : 2) + (c === TC.PLAZA || c < TC.ROAD ? near3(X, Y) : 0) + (c < TC.ROAD && wetAt(X, Y) ? 9 : 0) + (t ? rampart(X, Y) : 0)); if (v < g[j]) { g[j] = v; from[j] = i; push(j, v); }
    }
  }
  if (from[e] < 0) return null;
  const out = [], way = new Set(); for (let i = e; i >= 0; i = from[i]) out.push(x0 + i % W, y0 + ((i / W) | 0));
  for (let k = 0; k < out.length; k += 2) each(out[k], out[k + 1], (x, y) => { const c = at(x, y); if (c !== TC.STREET && c !== TC.ROAD && c !== TC.GATE) way.add(K(x, y)); });
  if (t) t.props = t.props.filter((p) => !way.has(cell(p)) || !SMALL.test(p.k)); // bancs, braseros et caisses : la charrette passe
  for (let k = 0; k < out.length; k += 2) if (!door(out[k], out[k + 1])) each(out[k], out[k + 1], (x, y) => { if (!shut(x, y)) put(x, y, t ? TC.STREET : TC.ROAD); });
  fat(out.filter((v, k) => !door(out[k & ~1], out[k | 1])), t ? TC.STREET : TC.ROAD); return out;
}

function whole(r) { // un tronçon d'un seul tenant : là où une ferme ou une maison barrait la route, elle en fait le tour
  const c = r.cells; for (let i = 0; i < c.length; i += 2) stamp(c[i], c[i + 1], TC.ROAD);
  for (let i = 2; i < c.length; i += 2) {
    const dx = c[i] - c[i - 2], dy = c[i + 1] - c[i - 1], d = Math.hypot(dx, dy); if (d < 2.3) continue;
    const q = cross(null, Math.round(c[i] - dx / 2), Math.round(c[i + 1] - dy / 2), Math.ceil(d / 2) + 14, [c[i - 2], c[i - 1]], [c[i], c[i + 1]], []); if (!q) continue;
    const mid = []; for (let k = q.length - 4; k > 1; k -= 2) mid.push(q[k], q[k + 1]); c.splice(i, 0, ...mid); i += mid.length;
  }
  fat(c, TC.ROAD);
}

// Un tronçon qui commence sur la chaussée d'une autre route (brumeval – cendres passe par le Carrefour des Pendus) n'a pas de case à lui sur ce bout :
// il les reprend, de la porte du bourg t à sa première case, sinon la Route Royale s'arrêtait là, deux cases de large, un étal en travers.
function lead(r, t, o) {
  const c = r.cells, tail = r.b === t.key, p = tail ? c.slice(-2) : c.slice(0, 2), d0 = Math.hypot(p[0] - t.x, p[1] - t.y) - t.r; if (d0 < 15) return;
  const g = t.gates.find((q) => q.to && q.to.includes(o.id)) || [...t.gates].sort((a, b) => Math.hypot(a.x - p[0], a.y - p[1]) - Math.hypot(b.x - p[0], b.y - p[1]))[0]; if (!g) return;
  const u = [Math.round(g.x + Math.cos(g.a) * 3), Math.round(g.y + Math.sin(g.a) * 3)], q = cross(null, Math.round((u[0] + p[0]) / 2), Math.round((u[1] + p[1]) / 2), Math.ceil(Math.hypot(u[0] - p[0], u[1] - p[1]) / 2) + 14, u, p, []); if (!q) return; // du bout p vers la porte
  const add = []; if (tail) for (let i = 2; i < q.length; i += 2) add.push(q[i], q[i + 1]); else for (let i = q.length - 2; i >= 2; i -= 2) add.push(q[i], q[i + 1]);
  if (tail) c.push(...add); else c.unshift(...add);
}

export function layRoyal(chain, roads, to) {
  const near = (r, t) => { // où le tronçon quitte les abords du bourg
    const c = r.cells, n = c.length >> 1; for (let q = 0; q < n; q++) { const k = r.b === t.key ? n - 1 - q : q, d = Math.hypot(c[k * 2] - t.x, c[k * 2 + 1] - t.y) - t.r; if (d > 9 && d < 15) return [c[k * 2], c[k * 2 + 1]]; }
    return r.b === t.key ? c.slice(-2) : c.slice(0, 2);
  };
  const avenue = (t) => { const g = t.gates.find((o) => o.royal), v = Math.abs(Math.cos(g.a)) > 0.5, e = Math.round(v ? Math.cos(g.a) : Math.sin(g.a)) * (t.plan.av + 1); return v ? [t.x + e, t.y + g.ax] : [t.x + g.ax, t.y + e]; }; // la capitale : la route part de l'avenue, au bord de la grand-place
  roads.forEach(whole); roads.forEach((r, i) => { lead(r, chain[i], chain[i + 1]); lead(r, chain[i + 1], chain[i]); }); let miss = 0;
  chain.forEach((t, i) => {
    const G = t.walls.filter((w) => w.k === 'gate'); // les vraies portes : le faubourg a repoussé t.gates hors les murs
    t.royal = cross(t, t.x, t.y, t.r + 16, i ? near(roads[i - 1], t) : avenue(t), i < roads.length ? near(roads[i], t) : to, G); if (!t.royal) miss++;
  });
  return miss;
}
layRoyal.width = (x, y, ok) => { let w = 99; for (const [dx, dy, l] of D4) { let n = 1; for (const e of [-1, 1]) for (let k = 1; k < 6 && ok(x + dx * k * e, y + dy * k * e); k++) n++; w = Math.min(w, n * l); } return w; };
// Tout posé : un étal ou une charrette de la halte d'un carrefour tenait l'axe de la Route Royale, un tas de bois ou un poteau de coron le lit
// du Fleuve commun. Chaque objet mal mis passe sur la case libre la plus proche ; sans place à 5 cases, il disparaît. Rend le nombre d'objets touchés.
layRoyal.clear = (places, roads) => {
  const way = new Set(); for (const r of roads) if (r.royal) for (let i = 0; i < r.cells.length; i += 2) each(r.cells[i], r.cells[i + 1], (x, y) => way.add(K(x, y)));
  let n = 0; const bad = (x, y, big, camp) => { if (put.bed && put.bed(x, y)) return true; if (camp) for (let j = -big; j <= big; j++) for (let i = -big; i <= big; i++) if (way.has(K(x + i, y + j))) return true; return false; };
  for (const t of places) {
    const L = t.props || [], camp = t.kind === 'cross' ? 1 : 0, taken = new Set(L.map((p) => K(Math.round(p.x), Math.round(p.y)))); if (!L.length) continue;
    const move = (p) => {
      const x = Math.round(p.x), y = Math.round(p.y), big = /stall|cart|campfire/.test(p.k) ? 1 : 0; if (!bad(x, y, big, camp)) return true; n++;
      for (let r = 1; r <= 5; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const X = x + i, Y = y + j, c = at(X, Y); if (taken.has(K(X, Y)) || planted(X, Y) || c === TC.LOT || c === TC.WALL || c === TC.ROAD || c === TC.STREET || c === TC.GATE || c === TC.FARM || wetAt(X, Y) || bad(X, Y, big + 1, camp)) continue; taken.add(K(X, Y)); p.x = X; p.y = Y; return true; }
      return false;
    };
    const out = new Set(L.filter((p) => !move(p))); if (out.size) t.props = L.filter((p) => !out.has(p));
  }
  return n;
};
