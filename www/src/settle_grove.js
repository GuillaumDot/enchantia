// www/src/settle_grove.js — Arbres des bourgs (pur : settle_grid, settle_land, fence_line, foot). Un bourg garde les arbres de son pays :
// bosquets dans les vides, lisière irrégulière de plus en plus serrée vers le dehors, arbre au coin d'un champ, quelques arbres le
// long de l'entrée. Posés une fois chemins, jardins et clôtures en place (settle_grid.plant). Une seule règle garde tout ouvert :
// un arbre n'est planté que si ses huit voisines sont libres (ni bâti, ni objet, ni clôture, ni autre arbre) : il se contourne
// toujours, aucune porte, cour ni passage ne peut se fermer. Jamais sur un chemin ni contre lui,
// dans un champ, une cour, un jardin.
import { TC, hf, cellAt, planted, plant } from './settle_grid.js';
import { probe } from './settle_land.js';
import { fenceAt } from './fence_line.js';
import { footOf } from './foot.js';
import { LAND } from './land.js';

const TAU = Math.PI * 2, SPOT = { pond: 5.5, harbor: 7.5, stilts: 8, orchard: 6, pasture: 6, lumber: 5.5, mine: 6.5, grave: 6 }; // place gardée autour d'un lieu
const RATE = { village: 1.25, city: 0.3, dry: 0.4 }; // part de cases plantées au bord du bourg ; pays sans arbres (tourbière, lande, grève) : moins ; pays boisé : plus

function occupied(t) { // cases prises par autre chose que le sol : objets, seuils, abords des ateliers, lieux, jardins
  const S = new Set(), mark = (x, y, r) => { for (let j = Math.ceil(y - r); j <= y + r; j++) for (let i = Math.ceil(x - r); i <= x + r; i++) if (Math.hypot(i - x, j - y) <= r) S.add(i * 8192 + j); };
  for (const p of t.props) { const f = footOf(p.k), r = f ? Math.max(f.x1, -f.x0, f.z1, -f.z0) * Math.max(1, p.sx || 1) / 2 : 0.5; mark(p.x, p.y, Math.max(0.71, r + 0.4)); }
  for (const w of [...t.lots, ...(t.works || []), ...t.farms.filter((f) => f.house).map((f) => f.house)]) { mark(w.x, w.y, 3.6); for (let b = 2; b <= 4; b++) mark(w.x + Math.sin(w.rot) * b, w.y + Math.cos(w.rot) * b, 1.2); } // la maison (une grande pièce s'étend de deux cases : room_fit.js) et le devant de sa porte
  for (const k in t.spots || {}) { const s = t.spots[k]; if (s && typeof s.x === 'number') mark(s.x, s.y, (s.R || 0) + (s.R ? 3 : SPOT[k] || 4)); }
  for (const l of t.lots) if (l.garden) for (let y = l.garden.y0 - 1; y <= l.garden.y1 + 1; y++) for (let x = l.garden.x0 - 1; x <= l.garden.x1 + 1; x++) S.add(Math.round(x) * 8192 + Math.round(y));
  for (const f of t.farms) mark(f.hay[0], f.hay[1], 2);
  if (t.camp) mark(t.camp[0], t.camp[1], 5);
  return S;
}

const slow = (x, y, s) => { // bruit lent (maille de 5 cases), 0..1 : la lisière se fait et se défait par paquets
  const u = x / 5, v = y / 5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b), h = (m, n) => hf(m, n, s);
  return (h(i, j) * (1 - p) + h(i + 1, j) * p) * (1 - q) + (h(i, j + 1) * (1 - p) + h(i + 1, j + 1) * p) * q;
};

export function groves(places) {
  for (const t of places) {
    const S = occupied(t), T = t.trees = [], city = !!t.plan, b = probe(t.x, t.y).b, bare = b === LAND.BOG || b === LAND.HEATH || b === LAND.SHORE || b === LAND.ALPINE;
    const solid = (x, y) => { const c = cellAt(x, y); return c === TC.LOT || c === TC.WALL || c === TC.GATE || S.has(x * 8192 + y) || planted(x, y) || !!fenceAt(x, y); };
    const free = (x, y) => { // une case où un arbre ne gêne personne
      if (cellAt(x, y) > TC.TOWN || solid(x, y) || probe(x, y).wet) return false;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if ((i || j) && ((!i || !j ? cellAt(x + i, y + j) >= TC.ROAD : 0) || solid(x + i, y + j))) return false;
      return true;
    };
    const put = (x, y, kind) => { x = Math.round(x); y = Math.round(y); if (!free(x, y) || !plant(x, y, kind)) return 0; T.push([x, y]); return 1; };
    for (const f of t.farms) for (const [v, u] of [[1, -1], [1, 1], [-0.6, 1]]) { // un arbre au coin de certains champs, hors de la clôture
      if (hf(Math.round(f.x) + v * 7, Math.round(f.y), 0x61 + u) > 0.5) continue;
      const c = Math.cos(f.a), s = Math.sin(f.a), V = v * (f.dp / 2 + 2.2), U = u * (f.w / 2 + 2.2); put(f.x + c * V - s * U, f.y + s * V + c * U, 2) || put(f.x + c * (V + v) - s * (U + u), f.y + s * (V + v) + c * (U + u), 2);
    }
    for (const g of t.gates) for (let i = 0, d0 = Math.hypot(g.x - t.x, g.y - t.y); i < 5; i++) for (const sd of [-1, 1]) { // arbres de l'entrée, un par-ci par-là
      if (hf(t.id * 5 + i, Math.round(g.a * 50), 0x63 + sd) < 0.5) continue;
      const d = d0 + 1 + i * 3 + hf(i, t.id, sd) * 1.4; for (let o = 2.4; o < 4.6; o += 0.7) if (put(t.x + Math.cos(g.a) * d - Math.sin(g.a) * sd * o, t.y + Math.sin(g.a) * d + Math.cos(g.a) * sd * o, 0)) break;
    }
    const R = t.r + 9, C = []; // bosquets : les plus grands vides du bourg d'abord
    for (let y = Math.ceil(t.y - t.r - 3); y <= t.y + t.r + 3; y++) for (let x = Math.ceil(t.x - t.r - 3); x <= t.x + t.r + 3; x++) if (Math.hypot(x - t.x, y - t.y) < t.r + 3 && free(x, y)) { let n = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) n += free(x + i, y + j) ? 1 : 0; C.push([n + hf(x, y, 0x65) * 4, x, y]); }
    C.sort((p, q) => q[0] - p[0]);
    for (let n = 0, w = 3 + Math.floor(hf(t.id, 1, 0x66) * 4), G = []; n < C.length && G.length < w; n++) {
      const [, x, y] = C[n]; if (G.some((q) => Math.hypot(q[0] - x, q[1] - y) < 6)) continue; G.push([x, y]);
      let k = 2 + Math.floor(hf(x, y, 0x67) * 4); if (put(x, y, 1)) k--;
      for (let i = 0; i < 10 && k > 0; i++) { const a = hf(x, y, i) * TAU, d = 1.8 + hf(y, x, i) * 1.7; k -= put(x + Math.cos(a) * d, y + Math.sin(a) * d, 1); }
    }
    for (let y = Math.ceil(t.y - R); y <= t.y + R; y++) for (let x = Math.ceil(t.x - R); x <= t.x + R; x++) { // lisière : rare dedans, serrée dehors, par paquets
      const d = Math.hypot(x - t.x, y - t.y); if (d > R || d < t.r * 0.72) continue;
      const k = Math.min(1, (d - t.r * 0.72) / (t.r * 0.28 + 4)), p = (city ? RATE.city : RATE.village) * (bare ? RATE.dry : 0.6 + probe(x, y).f * 0.8) * k * Math.max(0, slow(x, y, 0x68) * 2.4 - 0.5);
      if (hf(x, y, 0x69) < p) put(x, y, hf(x, y, 0x6a) < 0.25 ? 2 : 1);
    }
  }
}
