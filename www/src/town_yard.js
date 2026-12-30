// www/src/town_yard.js — La réserve du bourg (pur, 0 DOM/Three/aléa) : ce que l'économie compte se voit et se touche. Une cour de terre battue près du
// grenier, un tas par denrée, haut de ce qu'il y a vraiment en stock (economy.js) ; les équipes des chantiers viennent y charger, le héros y livre ou s'y sert.
// La pierre a sa réserve à elle : on la tire de la carrière du bourg, dont le front s'épuise ; il faut alors une semaine pour en ouvrir un autre. Le bois
// vient d'une coupe à la lisière : plus le bourg bâtit, plus elle s'éclaircit ; elle repousse à la belle saison, et se tarit si l'on coupe trop.
// Sauvegardé : s.w.yd = { t: { id: [pierres, front de carrière (< 0 : jours avant le prochain), bois sur pied, bûches de la journée] } }.
//   yardOf(s, id)      { x, y, r, w, p, cells, kinds } ou null (pas de place)      pilesOf(s, id)      [{ k, x, y, n (objets visibles), u (unités par objet), q }]
//   yardStone(s, id, n)     prend (n > 0) ou verse ; retourne ce qui a bougé       stepYards(s, clk)   cases occupées, coupe éclaircie près du héros
import { SETTLEMENTS } from './settlement.js';
import { GOODS, townOf, stepEconomyDay } from './economy.js';
import { getCell } from './grid.js';
import { cellsOf } from './room_fit.js';
import { DIR4, worksOf } from './works.js';
import { draw, spotsOf } from './work_crew.js';
import { plotFits } from './plots.js';
import { occupantAt } from './collide.js';
import { transientOf } from './climate.js';
import { getNpc, hash2D } from './state.js';
import { useEnv } from './interact_env.js';

// stone : pierres au premier jour, par habitant ; keep : au-delà, le carrier se repose ; dig : pierres tirées par jour (par dizaine d'habitants) ; face : pierres
// d'un front ; seek : jours pour en ouvrir un autre ; wood : bois sur pied d'une coupe ; grow : ce qui repousse par jour ; site : coupe en plus par chantier ;
// stand : cases autour de la coupe ; stumps : souches au plus ; walk : du chantier à la réserve, au plus (cases)
export const YARD = Object.freeze({ near: 60, stone: 0.8, keep: 60, dig: 4, face: 420, seek: 7, wood: 420, grow: 16, site: 5, stand: 15, stumps: 24, walk: 28 });
const G = Object.fromEntries(GOODS.map((k, i) => [k, i])), P = {}, OCC = 1 << 20, key = (x, y) => x * 65536 + y;
// denrée -> [objets au plus sur un tas, unités pour un foyer d'un tas plein]
export const PILE = Object.freeze({ wood: [24, 20], plank: [28, 5], stone: [30, 5], grain: [12, 24], coal: [9, 3], ale: [6, 6], fish: [6, 4], ore: [9, 3], cloth: [6, 3], tool: [6, 1] });
const ORDER = ['wood', 'plank', 'stone', 'grain', 'ale', 'coal', 'fish', 'cloth', 'ore', 'tool'], SIZES = [[5, 2], [3, 2], [5, 1], [3, 1]];

const store = (s) => { const w = s.w || (s.w = {}); return w.yd || (w.yd = { t: {} }); };
export function yardState(s, id) { // au premier besoin, une réserve honnête
  const S = store(s).t, t = townOf(s, id), T = SETTLEMENTS[id]; if (!t || !T) return null;
  return S[id] || (S[id] = [Math.round((t.pop || 0) * YARD.stone + 8), Math.round(YARD.face * (0.5 + ((hash2D(T.x, T.y, 77) >>> 0) % 50) / 100)), T.spots && T.spots.lumber ? YARD.wood : 0, 0]);
}
// Derrière le rempart, s'il y en a un : (x, y) -> vrai si la case est dedans, avec une case de marge. null : bourg ouvert.
function inside(T) {
  const W = T.walls || []; if (W.length < 12) return null; const D = new Float32Array(48).fill(0), bin = (x, y) => (Math.floor((Math.atan2(y - T.y, x - T.x) / 6.28319 + 1) * 48) | 0) % 48;
  for (const w of W) { const b = bin(w.x, w.y), d = Math.hypot(w.x - T.x, w.y - T.y); if (!D[b] || d < D[b]) D[b] = d; } return (x, y) => { const d = D[bin(x, y)]; return d > 0 && Math.hypot(x - T.x, y - T.y) < d - 2.5; };
}
// Où est la cour : la place libre la plus proche du grenier (ou du cœur du bourg). Cherchée une fois par monde, avant toute parcelle de maison.
export function yardOf(s, id) {
  const w = transientOf(s), M = w.yards || (w.yards = new Map()); if (M.has(id)) return M.get(id); M.set(id, null); const T = SETTLEMENTS[id]; if (!T || !(T.r > 0)) return null;
  const a = (T.lots || []).find((l) => l.use === 'granary') || (T.lots || []).find((l) => l.use === 'store'), cx = Math.round(a ? a.x : T.x), cy = Math.round(a ? a.y : T.y), R = T.r + 8, L = [];
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) if (Math.hypot(cx + x - T.x, cy + y - T.y) <= R) L.push([x * x + y * y, cx + x, cy + y]); L.sort((p, q) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2]);
  const inn = inside(T); for (const Q of inn ? [L.filter((c) => inn(c[1], c[2])), L] : [L]) for (const [wd, p] of SIZES) for (const [, x, y] of Q) for (let r = 0; r < 4; r++) if (plotFits(s, x, y, r, wd, p).ok) {
    const o = { id, x, y, r, w: wd, p, cells: cellsOf(x, y, DIR4[r], wd, p) }; M.set(id, o); return o;
  }
  return null;
}
yardOf.at = (s, x, y) => { const M = s.wt && s.wt.yards; if (M) for (const Y of M.values()) if (Y && Math.abs(Y.x - x) < 6 && Math.abs(Y.y - y) < 6 && Y.cells.some((c) => c[0] === x && c[1] === y)) return Y; return null; };
const have = (s, id, k) => { if (k === 'stone') return yardState(s, id)[0]; const t = townOf(s, id); return t.g[G[k]] || 0; };
export function pilesOf(s, id) {
  const Y = yardOf(s, id), t = townOf(s, id), o = []; if (!Y || !t) return o; const h = Math.max(3, t.h || 0), K = ORDER.filter((k) => have(s, id, k) >= 1);
  Y.cells.forEach((c, i) => { const k = K[i]; if (!k) return; const [m, per] = PILE[k], u = Math.max(1, per * h / m), q = have(s, id, k); o.push({ k, x: c[0], y: c[1], n: Math.min(m, Math.ceil(q / u)), u, q }); }); return o;
}
export function yardStone(s, id, n) { const S = yardState(s, id); if (!S) return 0; const v = Math.max(-S[0], -n); S[0] = Math.round((S[0] + v) * 10) / 10; return -v; }
draw.stone = (s, q, want) => (q.t === undefined || !yardState(s, q.t) ? want : Math.floor(yardStone(s, q.t, Math.min(want, Math.floor(yardState(s, q.t)[0])))));

// Chaque jour (economy.stepEconomyDay) : le carrier et le bûcheron. lumber : ce que la coupe donne vraiment des want bûches demandées.
stepEconomyDay.lumber = (s, id, want) => {
  const S = yardState(s, id); if (!S || !SETTLEMENTS[id].spots.lumber) return want; const n = worksOf(s).filter((q) => q.t === id && (q.b ? q.d === undefined : q.cw)).length, cut = Math.min(S[2], want + YARD.site * Math.min(3, n));
  S[2] = Math.round(Math.min(YARD.wood, S[2] - cut + (s.season === 1 ? 0 : YARD.grow * (0.4 + 0.6 * S[2] / YARD.wood)))); S[3] = Math.round(cut); return cut; // un bois clairsemé se ressème moins vite
};
stepEconomyDay.quarry = (s, id, t) => {
  const S = yardState(s, id); if (!S || !(t.pop > 0)) return; if (S[1] <= 0) { if (++S[1] >= 0) { S[1] = YARD.face; s.events.push({ t: 'yard', k: 'face', town: id, tick: s.tick }); } return; } // on cherche un nouveau front
  const cap = YARD.keep + t.pop, n = Math.min(S[1], Math.max(0, cap - S[0]), Math.ceil(t.pop / 10 * YARD.dig * (SETTLEMENTS[id].spots.mine ? 2 : 1) * (s.season === 1 ? 0.5 : 1))); S[0] += n; S[1] -= n;
  if (S[1] <= 0) { S[1] = -YARD.seek; s.events.push({ t: 'yard', k: 'dry', town: id, tick: s.tick }); }
};
// Les bûches de la journée attendent à la coupe, de plus en plus hautes ; le soir, la charrette les emmène. { x, y, n } ou null.
export function deckOf(s, id) {
  const T = SETTLEMENTS[id], sp = T && T.spots && T.spots.lumber, S = sp && s.w && s.w.yd && s.w.yd.t[id]; if (!S) return null; const h = s.minute / 60, n = Math.round(Math.min(18, S[3] || 9) * (h < 7 || h >= 19 ? 0 : Math.min(1, (h - 7) / 9))); if (!n) return null;
  const w = transientOf(s), M = w.decks || (w.decks = new Map()); if (!M.has(id)) { let b = null; for (let r = 0; r < 5 && !b; r++) for (let y = -r; y <= r && !b; y++) for (let x = -r; x <= r && !b; x++) { const X = Math.round(sp.x) + x, Z = Math.round(sp.y) + y; if (Math.max(Math.abs(x), Math.abs(y)) === r && !(getCell(s.grid, X, Z) & OCC) && (getCell(s.grid, X, Z) & 15) !== 4) b = [X, Z]; } M.set(id, b); }
  const c = M.get(id); return c && { k: 'wood', x: c[0], y: c[1], n, u: 1, q: n };
}
// La coupe, telle qu'on la trouve : des souches autour du chantier de bois, d'autant plus qu'il est entamé. Elles repoussent comme les autres (interact_env).
function thin(s, id) {
  const T = SETTLEMENTS[id], sp = T.spots && T.spots.lumber, S = sp && yardState(s, id); if (!S) return 0; const R = YARD.stand, cx = Math.round(sp.x), cy = Math.round(sp.y), L = []; let k = 0;
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const X = cx + x, Z = cy + y, c = s.cut && s.cut[X + ',' + Z]; if (c && c[0] === 'tree') { k++; continue; } const v = getCell(s.grid, X, Z); if (((v >> 10) & 3) === 2 && !(v >>> 24) && x * x + y * y <= R * R) L.push([x * x + y * y + (hash2D(X, Z, s.seed) >>> 0) % 40, X, Z]); }
  L.sort((a, b) => a[0] - b[0]); const want = Math.min(YARD.stumps, 5 + Math.round((1 - S[2] / YARD.wood) * YARD.stumps)); let n = 0; for (const [, x, y] of L) { if (k + n >= want) break; useEnv.fell(s, x, y, 'tree'); s.cut[x + ',' + y][2] = s.day + 1 + (hash2D(x, y, s.day) >>> 0) % 5; n++; } return n;
}

// Au changement de minute : près du héros, la cour existe pour de bon (terre battue, tas qui barrent le pas) et la coupe est éclaircie avant qu'il la voie.
export function stepYards(s, clk) {
  if (!clk || s.playerIdx < 0 || !s.grid) return 0; const p = getNpc(s, s.playerIdx, P), W = transientOf(s), on = W.yardOn || (W.yardOn = new Map()); let n = 0;
  for (const T of SETTLEMENTS) {
    if (!(T.r > 0)) continue; const d = Math.max(Math.abs(T.x - p.gridX), Math.abs(T.y - p.gridY)); if (d > YARD.near + T.r) { on.delete(T.id); continue; }
    const Y = yardOf(s, T.id); n++; if (!on.has(T.id)) { on.set(T.id, 0); if (Y) for (const [x, y] of Y.cells) getCell.raise(s.grid, x, y, 1); }
    const sp = T.spots && T.spots.lumber; if (sp && on.get(T.id) !== s.day && Math.max(Math.abs(sp.x - p.gridX), Math.abs(sp.y - p.gridY)) > 34) { on.set(T.id, s.day); thin(s, T.id); } // hors de vue : les bûcherons d'ici coupent sous nos yeux (job_world.js)
    if (!Y) continue; const full = new Set(pilesOf(s, T.id).filter((q) => q.n > 0).map((q) => key(q.x, q.y)));
    for (const [x, y] of Y.cells) { const v = full.has(key(x, y)) ? 3 : 1, c = getCell.site(s.grid, x, y); if (c !== v && !(v === 3 && occupantAt(s, x, y) >= 0)) getCell.raise(s.grid, x, y, v); }
  }
  return n;
}
spotsOf.yard = (s, q) => { if (q.t === undefined) return null; const Y = yardOf(s, q.t); if (!Y || Math.max(Math.abs(Y.x - q.x), Math.abs(Y.y - q.y)) > YARD.walk) return null; const d = DIR4[Y.r], c = [Y.x + d[0], Y.y + d[1]]; return s.blocked(c[0], c[1]) ? null : c; }; // devant les tas
plotFits.no = (s, x, y, id) => { if (id !== undefined) yardOf(s, id); return !!yardOf.at(s, x, y); }; // la cour choisie, on n'y bâtit plus
