// www/src/cart_lane.js — Les voies de la route (pur, 0 DOM/Three ni aléa). La route n'est plus un rail d'une case : chaque sens a sa
// voie, à droite du fil (PATHS), tracée d'un bout à l'autre par un plus court chemin qui préfère sa droite, les lignes droites et les
// virages doux, et ne pose jamais une roue hors de la chaussée ni sur la baie d'un autre. Deux attelages qui viennent l'un vers
// l'autre se croisent donc sans s'arrêter ; pour doubler, on prend le milieu. Là où la chaussée se resserre (pont, porte, ruelle),
// les deux voies n'en font plus qu'une : on n'y entre pas tant qu'un autre en sort (narrowAhead). Même indice k que PATHS : une
// charrette sauvée en route se retrouve à sa place. Une voie est lue sur les cases (route tracée au monde, ou construite par le héros
// et les bourgs : drapeau Route de la grille) au premier usage, gardée dans s.wt, refaite si PATHS[r] change ou après laneAt.stale.
import { PATHS, roadLen as len, mudCell } from './cart_road.js';
import { laneFree, bayAt } from './cart_town.js';
import { solidAt } from './collide.js';
import { transientOf } from './climate.js';

export const LANES = Object.freeze({ cart: 1, walk: 2, reach: 2, look: 30, pass: 14, gap: 5, light: 0.34, puff: 45 }); // écart à droite du fil, en cases : attelage et cavalier, marcheur ; largeur fouillée ; passage étroit surveillé ; dépassement le plus long ; élargissement où l'on ne se croise pas encore ; effort et souffle au-delà desquels on ne trotte plus
const D8 = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]], TURN = [0, 0.35, 2.2, 9, 30], INF = 1e9;
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by)), LOOP = 14; // LOOP : indices sur lesquels une voie ne reprend pas une de ses cases

// Sens du fil à la case k, lissé sur trois cases de part et d'autre (vecteur unité), et sa droite quand on roule dans le sens d.
function dirAt(P, k, d) {
  const n = P.length / 2, a = Math.max(0, k - 3) * 2, b = Math.min(n - 1, k + 3) * 2, x = (P[b] - P[a]) * d, y = (P[b + 1] - P[a + 1]) * d, l = Math.hypot(x, y) || 1;
  return [x / l, y / l];
}

function trace(s, r, d, want, other = null) { // plus court chemin sur (case, sens d'arrivée) : à droite du fil, droit, jamais en arrière
  const P = PATHS[r], n = P.length / 2, R = LANES.reach, first = d > 0 ? 0 : n - 1, g = s.grid, keep = g && g.sparse, M = new Map(), O = new Set(), end = [len.lane[r] && len.lane[r][0] > 0, len.lane[r] && len.lane[r][1] > 0];
  if (other) for (let i = 0; i < other.length; i += 2) O.add(other[i] * 4096 + other[i + 1]);
  if (g) g.sparse = new Map(); // lecture clairsemée : on trace loin du héros sans générer le terrain (grid.js)
  const cell = (x, y) => { // 0 mur ou eau, 1 herbe où l'on peut mordre en biais, 2 accotement (marcheurs), 3 chaussée libre
    const key = x * 4096 + y; let v = M.get(key); if (v !== undefined) return v;
    const hard = s.grid ? solidAt(s, x, y) : false, c = s.grid ? mudCell.peek(s, x, y) : 0, bay = bayAt(x, y);
    v = hard || (c & 15) === 4 ? 0 : (laneFree(x, y) || (c >> 22) & 1) && !(bay && bay[2] !== r) ? 3 : 1; M.set(key, v); return v;
  };
  let U = null; // la passe d'avant repassait sur ses cases (route en épingle, fil qui boucle) : case -> indices de trajet où elle l'a prise
  const cand = (k) => {
    const j = (k - first) * d, own = (x, y) => { let v = O.has(x * 4096 + y) ? 2.5 : 0; const u = U && U.get(x * 4096 + y); if (u) for (const t of u) if (t < j - 1 && t >= j - LOOP) { v += 25; break; } return v; };
    const x0 = P[k * 2], y0 = P[k * 2 + 1], L = [[x0, y0, Math.abs(want) * 1.6 + 0.4 + own(x0, y0)]]; if ((k === 0 && end[0]) || (k === n - 1 && end[1])) return [[x0, y0, 0]]; // au relais : sa baie
    const [tx, ty] = dirAt(P, k, d);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      if ((!dx && !dy) || cell(x0 + dx, y0 + dy) < 3) continue;
      const lat = -ty * dx + tx * dy, lon = tx * dx + ty * dy; if (lat < -1.2 || Math.abs(lon) > 1.5) continue;
      if (cheb(dx, dy, 0, 0) === 2 && cell(x0 + Math.round(dx / 2), y0 + Math.round(dy / 2)) < 1) continue; // de l'autre côté d'un mur : une autre rue
      L.push([x0 + dx, y0 + dy, Math.abs(lat - want) * (lat < want ? 1.6 : 2.4) + lon * lon * 0.8 + own(x0 + dx, y0 + dy)]);
    }
    return L;
  };
  const pass = () => {
  const back = [], out = new Array(P.length); let C = cand(first), cost = C.map((c) => new Float64Array(8).fill(c[2]));
  back.push({ C, from: null });
  for (let j = 1; j < n; j++) {
    const k = first + j * d, N = cand(k), nc = N.map(() => new Float64Array(8).fill(INF)), from = N.map(() => new Int32Array(8).fill(-1)), [tx, ty] = dirAt(P, k, d);
    N.forEach((q, b) => C.forEach((p, a) => {
      const dx = q[0] - p[0], dy = q[1] - p[1]; if ((!dx && !dy) || cheb(dx, dy, 0, 0) > 1) return;
      const w = D8.findIndex((e) => e[0] === dx && e[1] === dy); const cut = dx && dy && (!cell(p[0] + dx, p[1]) || !cell(p[0], p[1] + dy)) ? 40 : 0; // un coin de mur, l'angle d'un pont : seulement si le fil lui-même y passe
      const rear = (dx * tx + dy * ty) / Math.hypot(dx, dy) < -0.1 ? 8 : cut;
      for (let v = 0; v < 8; v++) { const t = Math.abs(v - w), c = cost[a][v] + q[2] + rear + (j > 1 ? TURN[Math.min(t, 8 - t)] : 0); if (c < nc[b][w]) { nc[b][w] = c; from[b][w] = a * 8 + v; } }
    }));
    back.push({ C: N, from }); C = N; cost = nc;
  }
  let bi = -1, bv = 0, bc = INF; cost.forEach((a, i) => a.forEach((c, v) => { if (c < bc) { bc = c; bi = i; bv = v; } }));
  if (bi < 0) return null;
  for (let j = n - 1; j >= 0; j--) { const k = first + j * d, q = back[j]; out[k * 2] = q.C[bi][0]; out[k * 2 + 1] = q.C[bi][1]; if (j) { const f = q.from[bi][bv]; bi = f >> 3; bv = f & 7; } }
  return out;
  };
  let best = null, bn = INF;
  for (let m = 0; m < 3 && bn; m++) { // une voie ne repasse pas sur ses propres cases : deux attelages qui se suivent s'y trouveraient nez à nez
    const o = pass(), seen = new Map(); if (!o) break; let rep = 0;
    for (let j = 0; j < n; j++) { const k = first + j * d, key = o[k * 2] * 4096 + o[k * 2 + 1], u = seen.get(key); if (!u) seen.set(key, [j]); else { if (j - u[u.length - 1] <= LOOP) rep++; u.push(j); } }
    if (rep < bn) { bn = rep; best = o; } U = seen;
  }
  if (g) g.sparse = keep;
  return best || P; // rien ne tient d'un bout à l'autre : le fil lui-même
}

// Une case retouchée depuis (route posée ou arrachée, mur, arbre) touche-t-elle la chaussée de P ? (grid.setCell garde les 32 dernières)
// Une case de chaussée compte à 3 cases du fil ; une autre (feu de bivouac, arbre) seulement si elle touche la voie gardée. File
// débordée (plus de 32 retouches depuis la dernière lecture) : on regarde les dalles de 16 cases que longe la route.
const slab = (x, y) => ((x >> 4) + 2048) * 4096 + (y >> 4) + 2048;
function slabs(P) { const S = new Set(); for (let k = 0; k < P.length; k += 2) for (let j = 0; j < 4; j++) S.add(slab(P[k] + (j & 1 ? 3 : -3), P[k + 1] + (j & 2 ? 3 : -3))); return [...S]; }
function touched(s, E, a, P) {
  if (E.n - a.rev > 32) { for (const q of a.ch || (a.ch = slabs(P))) if ((E.at.get(q) || 0) > a.rev) return true; return false; }
  for (let i = a.rev; i < E.n; i++) {
    const x = E.q[(i & 31) * 2], y = E.q[(i & 31) * 2 + 1], road = laneFree(x, y) || (mudCell.peek(s, x, y) >> 22) & 1, L = a.L;
    for (let k = 0; k < P.length; k += 2) if ((road && cheb(x, y, P[k], P[k + 1]) <= 3) || cheb(x, y, L[k], L[k + 1]) <= 1) return true;
  }
  return false;
}

// Voie entière de la route r dans le sens d : cases à plat, même longueur et mêmes indices que PATHS[r]. walk : le bord, pour un marcheur.
export function lanePath(s, r, d, walk = 0) {
  const T = transientOf(s), A = T.lanes || (T.lanes = new Map()), key = r * 4 + (d > 0 ? 2 : 0) + walk, P = PATHS[r], a = A.get(key);
  const E = s.grid && s.grid.recent, rev = E ? E.n : 0; if (a && a.P === P && a.n === P.length && (a.rev === rev || !touched(s, E, a, P))) { a.rev = rev; return a.L; }
  const L = trace(s, r, d, walk ? LANES.walk : LANES.cart, !walk && d < 0 ? lanePath(s, r, 1) : null); // le retour évite les cases de l'aller
  A.set(key, { P, n: P.length, L, rev }); return L;
}
// Case [x, y] de la voie à l'indice k.
export function laneAt(s, r, d, k) { const L = lanePath(s, r, d); return [L[k * 2], L[k * 2 + 1]]; }
laneAt.stale = (s, r) => { const A = s.wt && s.wt.lanes; if (A) for (const k of [...A.keys()]) if (r === undefined || k >> 2 === r || k === -1 - r) A.delete(k); }; // tout refaire ; une case retouchée au bord (setCell) refait déjà la voie d'elle-même
// Les deux voies se gênent-elles à l'indice k (pont, porte, ruelle) ? Même case, ou deux pas en biais qui se coupent ; un
// élargissement trop court pour deux attelages (deux cases chacun) reste un passage étroit.
laneAt.narrow = (s, r, k) => {
  const T = transientOf(s), F = lanePath(s, r, 1), B = lanePath(s, r, -1), n = len(r); let q = T.lanes.get(-1 - r);
  if (!q || q.F !== F || q.B !== B) {
    const Z = new Uint8Array(n), hit = (A, O, i) => { // la case i de A sur l'autre voie, ou le pas en biais qui y mène croisé par un pas de l'autre
      const x = A[i * 2], y = A[i * 2 + 1], h = i ? i - 1 : i, u = A[h * 2], v = A[h * 2 + 1];
      for (let j = Math.max(0, i - 2); j <= Math.min(n - 1, i + 2); j++) {
        const a = O[j * 2], b = O[j * 2 + 1]; if (a === x && b === y) return true;
        if (x !== u && y !== v && j < n - 1) { const e = O[j * 2 + 2], f = O[j * 2 + 3]; if ((a === x && b === v && e === u && f === y) || (a === u && b === y && e === x && f === v)) return true; }
      }
      return false;
    };
    for (let i = 0; i < n; i++) if (hit(F, B, i) || hit(B, F, i)) { Z[i] = 1; if (i) Z[i - 1] = 1; }
    for (let i = 0, z = -9; i < n; i++) if (Z[i]) { if (i - z <= LANES.gap && z >= 0) Z.fill(1, z, i); z = i; }
    T.lanes.set(-1 - r, (q = { F, B, Z }));
  }
  return k >= 0 && k < n && q.Z[k] === 1;
};

// À l'entrée d'un passage étroit, un attelage qui mène en sort (il vient vers nous, quelle que soit sa route) : le rendre, on attend
// dehors qu'il ait dégagé. null : la voie est à nous (déjà engagé, ou personne en face).
export function narrowAhead(s, c) {
  const at = s.wt && s.wt.cartAt, L = lanePath(s, c.r, c.d), n = len(c.r); if (!at || c.by || laneAt.narrow(s, c.r, c.k) || !laneAt.narrow(s, c.r, c.k + c.d)) return null;
  for (let j = 1; j <= LANES.look; j++) {
    const k = c.k + j * c.d; if (k < 0 || k >= n || !laneAt.narrow(s, c.r, k)) return null;
    const w = at.get(L[k * 2] * 4096 + L[k * 2 + 1]); if (!w || w === c || w.st !== 0 || w.drv < 0 || w.bog > 0 || w.tip > 0 || w.fix > 0 || w.bk > 0) continue; // en panne : il ne sortira pas, on va l'aider
    const a = Math.max(0, Math.min(n - 1, k - c.d)); if ((w.x - w.cx) * (L[k * 2] - L[a * 2]) + (w.y - w.cy) * (L[k * 2 + 1] - L[a * 2 + 1]) < 0) return w;
  }
  return null;
}

// Doubler l'attelage w, plus lent, qui roule devant nous dans le même sens : on déboîte vers le milieu, on le remonte, on se rabat
// devant lui. gait(q) : minutes par case de q. Rend [cases du milieu, indice où l'on se rabat], ou null : personne ne doit
// venir en face, ni passage étroit, ni attelage arrêté sur ces cases.
export function overtake(s, c, w, gait) {
  if (c.by || w.by || w.r !== c.r || w.d !== c.d || len.inLane(c.r, c.k)) return null; const mine = gait(c), his = gait(w); if (!(his > mine)) return null;
  const n = Math.ceil(((w.k - c.k) * c.d + 1) / (1 - mine / his)), at = s.wt.cartAt, P = PATHS[c.r], L = lanePath(s, c.r, c.d), O = lanePath(s, c.r, -c.d), N = len(c.r), ke = c.k + (n + 1) * c.d;
  if (n > LANES.pass || ke < 1 || ke >= N - 1 || len.inLane(c.r, ke)) return null;
  const by = []; let x0 = c.x, y0 = c.y;
  for (let j = 1; j <= n; j++) {
    const k = c.k + j * c.d, x = P[k * 2], y = P[k * 2 + 1]; if (laneAt.narrow(s, c.r, k) || cheb(x, y, x0, y0) !== 1 || (x === L[k * 2] && y === L[k * 2 + 1]) || solidAt(s, x, y) || at.get(x * 4096 + y)) return null;
    by.push(x, y); x0 = x; y0 = y;
  }
  if (cheb(L[ke * 2], L[ke * 2 + 1], x0, y0) !== 1) return null;
  for (let j = 0; j <= n * 2; j++) { const k = c.k + j * c.d, q = k >= 0 && k < N ? at.get(O[k * 2] * 4096 + O[k * 2 + 1]) : null; if (q && q !== c && q !== w) return null; } // quelqu'un en face : on reste derrière
  return [by, ke];
}

// Au trot ? Une seconde case dans la même minute : bonne route sèche hors des bourgs, bête fraîche et peu chargée, tout droit, personne
// devant. Chaque case trottée coûte un peu de souffle : passé LANES.puff, il se remet au pas jusqu'à la prochaine halte. Un roulier
// sur trois ne presse jamais sa bête. Rend la case [x, y] où il arrive, ou null.
export function trot(s, c, pl, mud) {
  const n = len(c.r), k = c.k + c.d, go = s.wt.rush && s.wt.rush.get(c.id) > 0; if (c.by || c.hs || c.st !== 0 || mud > 0 || (!go && (pl.pace > 1 || pl.e > LANES.light || (c.tw | 0) >= LANES.puff || c.id % 3 === 0)) || k < 1 || k >= n - 1 || len.inLane(c.r, k)) return null;
  const L = lanePath(s, c.r, c.d), x = L[k * 2], y = L[k * 2 + 1], at = s.wt.cartAt, fx = c.x - c.cx, fy = c.y - c.cy; if (cheb(x, y, c.x, c.y) !== 1 || laneAt.narrow(s, c.r, k)) return null;
  for (let j = -4; j < 4; j++) { const a = (c.k + j * c.d) * 2, b = a + 2 * c.d; if (a < 0 || a >= n * 2 || b < 0 || b >= n * 2 || (L[b] - L[a]) * fx + (L[b + 1] - L[a + 1]) * fy <= 0 || (j > 0 && at.get(L[b] * 4096 + L[b + 1]))) return null; } // un virage (devant, ou à peine passé), un attelage devant : au pas
  if (at.get(x * 4096 + y) || s.blocked(x, y, c.h)) return null;
  c.tw = (c.tw | 0) + (go ? 3 : 1); return [x, y]; // go : il force le passage (cart_rush.js)
}
