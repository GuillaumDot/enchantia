// www/src/road_log.js — L'arbre couché en travers de la route (pur, headless, 0 aléa). Un jour d'orage, un grand arbre du bord s'abat sur la
// chaussée : elle est barrée pour les attelages, les gens à pied l'enjambent ou font le tour. Rien ne le retire tout seul : un bûcheron,
// un roulier bloqué, un passant avec une hache le débite (bar_act.js), le héros aussi ; loin des yeux, le bourg le plus proche envoie du
// monde quand la nouvelle lui parvient. Sauvegarde : s.w.lg = [[x, y, cap (0..63), cases, jour, travail fait, heure où le bourg l'a su]].
// La grille ferme ses cases (OCC) ; elles se rouvrent quand il est débité. Événement road_log { how: fall | open, x, y, by }.
import { getNpc, hash2D } from './state.js';
import { getCell, setCell } from './grid.js';
import { worldOf, transientOf } from './climate.js';
import { occupantAt } from './collide.js';
import { PATHS, treeNear } from './cart_road.js';
import { toolOwned } from './tool_hand.js';
import { ROADS, SETTLEMENTS } from './settlement.js';

const N = {}, OCC = 1 << 20, INT = 1 << 21, COV = 3 << 10, K = (x, y) => x * 4096 + y;
// max : arbres couchés à la fois ; near, far : distance au héros (cases) ; storm, calm : chances par jour ; cells : longueur ; work : coups de hache (secondes) ; news : heures avant qu'un bourg le sache ; scale : du modèle (log_fallen_01, 3 m)
export const LOGS = Object.freeze({ max: 3, near: 16, far: 90, storm: 0.7, calm: 0.09, cells: 5, work: 16, news: 5, days: 3, len: 3.04 });
const list = (s) => { const w = worldOf(s); return w.lg || (w.lg = []); };
const u01 = (a, b, c) => (hash2D(a, b, c) >>> 0) / 4294967296;

// Les cases que couvre un arbre couché (x, y, cap) long de n cases.
export function logCells(r) {
  const a = (r[2] / 64) * Math.PI * 2, c = Math.cos(a), q = -Math.sin(a), out = [], h = (r[3] - 1) / 2;
  for (let t = -h; t <= h + 1e-6; t += 0.5) { const x = Math.round(r[0] + c * t), y = Math.round(r[1] + q * t), l = out[out.length - 1]; if (!l || l[0] !== x || l[1] !== y) out.push([x, y]); }
  return out;
}
function index(s) { // case -> fiche ; refait quand la liste change (chargement, chute, débit)
  const L = s.w && s.w.lg; if (!L || !L.length) return null;
  const T = transientOf(s), I = T.lgi; if (I && I.L === L && I.n === L.length && I.z === L[L.length - 1]) return I.at;
  const at = new Map(); for (const r of L) for (const [x, y] of logCells(r)) if (getCell(s.grid, x, y) & OCC) at.set(K(x, y), r);
  T.lgi = { L, n: L.length, z: L[L.length - 1], at }; return at;
}
export function logAt(s, x, y) { const I = index(s); return (I && I.get(K(x, y))) || null; }
// Pour thing_at.js : ce que l'œil, la main et le saut rencontrent (modèle, place, cap, échelle).
logAt.thing = (r) => ({ k: 'log_fallen_01', x: r[0], y: r[1], rot: (r[2] / 64) * Math.PI * 2, sx: (r[3] * 2 - 0.6) / LOGS.len, sy: 1.5, sz: 1.35 });

// Coucher un arbre : null si une case ne s'y prête pas (quelqu'un, un mur, l'eau, un attelage) ou si rien ne serait barré.
export function layLog(s, x, y, rot, n = LOGS.cells, why = 'storm') {
  const r = [x, y, ((rot % 64) + 64) & 63, n, s.day, 0, 0], g = s.grid, C = s.wt && s.wt.cartAt, cells = logCells(r).filter(([a, b]) => { const v = getCell(g, a, b); return !(v & (OCC | INT | COV)) && (v & 15) !== 4 && !(v >>> 24); });
  if (cells.length < 3 || cells.some(([a, b]) => occupantAt(s, a, b) >= 0 || (C && C.get(K(a, b))))) return null;
  for (const [a, b] of cells) setCell(g, a, b, (getCell(g, a, b) | OCC) >>> 0);
  list(s).push(r); s.events.push({ t: 'road_log', how: 'fall', x, y, why, tick: s.tick }, { t: 'placed', kind: 'nature', x, y, tick: s.tick }); return r;
}
// Débité ou poussé au fossé : la route se rouvre. by : qui (-1 : personne, au loin).
export function clearLog(s, r, by = -1) {
  const L = list(s), k = L.indexOf(r); if (k < 0) return false; const g = s.grid;
  for (const [a, b] of logCells(r)) { const v = getCell(g, a, b); if (v & OCC && !(v & (INT | COV)) && !(v >>> 24)) { setCell(g, a, b, (v & ~OCC) >>> 0); if (setCell.tidy) setCell.tidy(g, a, b); } }
  L.splice(k, 1); if (!L.length) delete s.w.lg;
  s.events.push({ t: 'road_log', how: 'open', x: r[0], y: r[1], by, tick: s.tick }, { t: 'placed', kind: 'nature', x: r[0], y: r[1], tick: s.tick }); return true;
}
// w secondes de hache de plus ; true quand le passage est ouvert.
clearLog.work = (s, r, w, by) => { r[5] = Math.round((r[5] + w) * 10) / 10; return r[5] >= LOGS.work && clearLog(s, r, by); };

// L'attelage c bute dessus (cart_turn.giveWay) : son roulier descend et dégage, plus vite s'il a une hache ; true : il est retenu ici.
logAt.cart = (s, c, x, y) => {
  const r = logAt(s, x, y); if (!r) return false;
  if (c.lgT !== r[4] * 64 + r[2]) { c.lgT = r[4] * 64 + r[2]; s.events.push({ t: 'bar', how: 'cart', idx: c.drv, to: -1, k: 'log', x, y, id: c.id, tick: s.tick }); }
  if (c.drv >= 0) clearLog.work(s, r, toolOwned(s, c.drv, 'chop') !== null ? 1 : 0.3, c.drv); return true;
};

// Une fois par jour : l'orage couche-t-il un arbre sur une route des environs du héros ? Il faut un vrai arbre au bord. Rend la fiche ou null.
export function stepLogsDay(s) {
  if (s.playerIdx < 0 || (s.w && s.w.lg && s.w.lg.length >= LOGS.max) || u01(s.day, 0x106, s.seed) > (s.weather === 3 ? LOGS.storm : LOGS.calm)) return null;
  const p = getNpc(s, s.playerIdx, N), px = p.gridX, py = p.gridY, near = [];
  PATHS.forEach((P, r) => { if (ROADS[r] && ROADS[r].wide) return; for (let k = 4; k < P.length / 2 - 4; k += 3) { const d = Math.max(Math.abs(P[k * 2] - px), Math.abs(P[k * 2 + 1] - py)); if (d >= LOGS.near && d <= LOGS.far) near.push([r, k]); } });
  for (let t = 0; t < 24 && near.length; t++) {
    const [r, k] = near[(hash2D(s.day, t, s.seed ^ 0x1069) >>> 0) % near.length], P = PATHS[r], x = P[k * 2], y = P[k * 2 + 1]; if (SETTLEMENTS.some((q) => Math.hypot(q.x - x, q.y - y) < q.r + 6) || !treeNear(s, x, y, 5)) continue;
    const dx = P[k * 2 + 4] - P[k * 2 - 4], dy = P[k * 2 + 5] - P[k * 2 - 3], a = Math.atan2(-dx, -dy) + (u01(t, s.day, s.seed) - 0.5) * 0.4; // en travers : perpendiculaire à la route, à un peu près
    const L = layLog(s, x, y, Math.round((a / (Math.PI * 2)) * 64)); if (L) return L;
  }
  return null;
}
// Une fois par heure de jeu : loin du héros, le bourg le plus proche finit par l'apprendre et envoie quelqu'un ; au bout de LOGS.days jours, c'est fait.
export function stepLogs(s, clk) {
  const L = s.w && s.w.lg; if (!clk || !L || !L.length || s.minute % 60) return 0;
  const p = getNpc(s, s.playerIdx, N), now = s.day * 24 + s.minute / 60; let n = 0;
  for (const r of [...L]) {
    if (Math.max(Math.abs(r[0] - p.gridX), Math.abs(r[1] - p.gridY)) < 30) continue; // sous ses yeux : quelqu'un devra venir pour de bon (bar_act.js)
    const T = SETTLEMENTS.reduce((b, t) => (t.lots && t.lots.length && (!b || Math.hypot(t.x - r[0], t.y - r[1]) < Math.hypot(b.x - r[0], b.y - r[1])) ? t : b), null), d = T ? Math.hypot(T.x - r[0], T.y - r[1]) : 200;
    if (!r[6] && (now >= r[4] * 24 + LOGS.news + d / 20 || s.day - r[4] >= LOGS.days)) r[6] = Math.round(now); // un voyageur l'a dit en arrivant
    if (r[6] && now >= r[6] + 2 + d / 40 && s.minute >= 420 && s.minute < 1140) { clearLog(s, r); n++; }
  }
  return n;
}
