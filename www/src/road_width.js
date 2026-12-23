// www/src/road_width.js — La largeur des chemins (pur : settle_grid, settle_land, fence_line, settle_garden). Un attelage se croise et
// se double sans quitter la chaussée : sentier 2 cases, route 3, grande route vers une ville 5 (1 case = 2 m). Le fil du chemin
// (r.cells, t.path, t.lanes) ne change pas d'une case : tout ce qui en dépend (trajets, sauvegardes, ponts) reste valable. La chaussée
// s'étale autour, au plus près du vrai tracé, sur un bord irrégulier (usé par les roues, plus large par endroits : on s'y range),
// et seulement là où rien n'est posé : accotement ou herbe, jamais sur une clôture, un jardin, un arbre planté, un objet ni un
// champ, ni à deux cases d'une eau (le pont garde sa largeur, la route s'y resserre d'elle-même). Appelé une fois, à la fin du tracé.
import { TC, hf, at, put, cellKey as K, planted } from './settle_grid.js';
import { wetAt } from './settle_land.js';
import { fenceAt } from './fence_line.js';
import { gardenAt } from './settle_garden.js';

export const ROADW = Object.freeze({ trail: 2, road: 3, main: 5, rough: 0.3 }); // cases de large ; ondulation du bord (cases)
export const roadWidth = (r) => (r.wide ? ROADW.main : ROADW.road); // largeur visée de la route r (settlement.ROADS)

const wave = (id, u) => { const i = Math.floor(u), f = u - i, s = f * f * (3 - 2 * f); return (hf(id, i, 0x71d) * (1 - s) + hf(id, i + 1, 0x71d) * s) * 2 - 1; }; // bruit lissé -1..1 le long du chemin
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], near = (x, y, r, f) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (f(x + i, y + j)) return true; return false; };
const lot = (x, y) => at(x, y) === TC.LOT; // une maison : ses pièces (room_fit.js) peuvent encore prendre trois cases autour d'elle

export function widenRoads(roads, towns, sites, wet = () => 0) { // rend le nombre de cases gagnées
  const HOLD = new Set(), FREE = new Map(); let n = 0;
  for (const t of [...towns, ...sites]) for (const p of t.props || []) { const x = Math.round(p.x), y = Math.round(p.y), r = (p.sx || 1) > 1.3 ? 1 : 0; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) HOLD.add(K(x + i, y + j)); }
  const open = (x, y, k) => { let v = FREE.get(k); if (v === undefined) FREE.set(k, (v = !near(x, y, 2, (i, j) => wetAt(i, j) || wet(i, j) === 1) && !near(x, y, 3, lot))); return v; };
  const lay = (x, y, code, max) => {
    const c = at(x, y), k = K(x, y); if (c > max || HOLD.has(k) || planted(x, y) || N4.some(([i, j]) => planted(x + i, y + j)) || fenceAt(x, y) || gardenAt(x, y) || !open(x, y, k)) return;
    put(x, y, code); n++;
  };
  // Étale le chemin P ([[x, y], …], points du vrai tracé) à `w` cases de large.
  const spread = (P, w, id, code, max) => {
    let run = 0;
    for (let i = 1; i < P.length; i++) {
      const [ax, ay] = P[i - 1], [bx, by] = P[i], l = Math.hypot(bx - ax, by - ay) || 1e-6;
      for (let u = 0; u < l; u += 0.5) {
        const x = ax + (bx - ax) * u / l, y = ay + (by - ay) * u / l, h = w / 2 + wave(id, (run + u) / 7) * ROADW.rough, H = Math.ceil(h);
        for (let j = -H; j <= H; j++) for (let e = -H; e <= H; e++) { const X = Math.round(x) + e, Y = Math.round(y) + j; if ((X - x) ** 2 + (Y - y) ** 2 <= h * h) lay(X, Y, code, max); }
      }
      run += l;
    }
  };
  const pts = (c) => { const P = []; for (let i = 0; i < c.length; i += 2) P.push([c[i], c[i + 1]]); return P; };
  roads.forEach((r, i) => spread(pts(r.cells).map((p, j, A) => (j && j < A.length - 1 ? [(A[j - 1][0] + p[0] * 2 + A[j + 1][0]) / 4, (A[j - 1][1] + p[1] * 2 + A[j + 1][1]) / 4] : p)), roadWidth(r), 900 + i, TC.ROAD, TC.CLEAR));
  sites.forEach((t) => { if (t.path) spread(pts(t.path).map(([x, y]) => [x + 0.25, y + 0.25]), ROADW.trail, t.id, TC.ROAD, TC.CLEAR); }); // un quart de case de côté : deux cases de large, pas une croix de cinq
  towns.forEach((t) => (t.lanes || []).forEach((l, i) => spread(pts(l.cells).map(([x, y]) => [x + 0.25, y + 0.25]), ROADW.trail, t.id * 64 + i, TC.STREET, TC.TOWN))); // les sentiers d'un bourg : vergers, pâtures, fermes
  return n;
}
