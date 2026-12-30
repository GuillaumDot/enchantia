// www/src/ost_march.js — Un ost en chemin (pur) : l'appel sur la place à l'aube, la colonne derrière son chef par les routes et les ponts, le bivouac,
// la soupe tirée des vivres emportés. Une case par minute, partout sur l'île : loin du héros chacun est posé à sa place dans la colonne, sous ses yeux il
// y marche pas à pas. Transitoire (climate.transientOf(s).ost) : p chemins, run hommes qui marchent en vue { x, y, d meilleure distance, t attente }.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { transientOf } from './climate.js';
import { inView, bring } from './cause_acts.js'; import { roomAt } from './interiors.js'; import { realX } from './fold.js'; import { surfX } from './under.js';
import { walkPath } from './wr_roads.js';
import { findPath } from './npc_path.js';
import { solidAt, occupantAt } from './collide.js';
import { downOf } from './balance.js';
import { strike } from './eco_hunt.js';
import { campSpot } from './merc.js';
import { zoneGraph } from './zone_graph.js';
import { r1, living } from './zone_ledger.js';
import { PH, OST, ostsOf, chiefIn, grip, menOf } from './ost.js';

const FL = MATH_CAPS.FLAGS, N = {}, cheb = (a, b, x, y) => Math.max(Math.abs(a - x), Math.abs(b - y));
// lag : cases de retard du chef avant que la colonne l'attende ; bed, up : heures de sommeil ; miss : moral perdu à chaque soupe manquée ; rout : allure d'une déroute
export const MARCH = Object.freeze({ lag: 2, bed: 21, up: 5, miss: 7, rout: 2, stuck: 12, jump: 8 });
export const wtO = (s) => { const T = transientOf(s); return T.ost || (T.ost = { p: new Map(), run: new Map(), hit: new Map(), up: new Map() }); };
export const nightAt = (h) => h >= MARCH.bed || h < MARCH.up;

// Le chemin de l'ost, refait au chargement ; cut : on s'arrête à tant de cases du but.
export function routeOf(s, o) {
  const M = wtO(s).p, key = [o.sx, o.sy, o.gx, o.gy, o.cut | 0].join(); let r = M.get(o.id); if (r && r.key === key) return r.p;
  let p = walkPath(o.sx, o.sy, o.gx, o.gy); if (o.cut) { let k = p.length - 2; while (k > 2 && Math.hypot(p[k] - o.gx, p[k + 1] - o.gy) < o.cut) k -= 2; p = p.slice(0, k + 2); }
  M.set(o.id, { key, p }); return p;
}
export function aim(s, o, x0, y0, x1, y1, cut = 0) { o.sx = Math.round(x0); o.sy = Math.round(y0); o.gx = Math.round(x1); o.gy = Math.round(y1); o.k = 0; if (cut) o.cut = cut; else delete o.cut; return routeOf(s, o); }
export const wetOn = (s, p, k = 0, n = 1e9) => { for (let j = k * 2; j < p.length && j < (k + n) * 2; j += 2) if ((s.cellAt(p[j], p[j + 1]) & 15) === 4 && solidAt(s, p[j], p[j + 1])) return true; return false; }; // pont tombé, bac coulé
export const headOf = (s, o) => { const p = routeOf(s, o), k = Math.max(0, Math.min(o.k, p.length / 2) * 2 - 2); return p.length ? [p[k], p[k + 1]] : [o.sx, o.sy]; };

// Une minute de marche de l'homme i vers (x, y) -> 1 s'il y est (ou presque).
export function stride(s, i, x, y) {
  if ((roomAt(x, y) || (s.cellAt(x, y) & 15) === 4) && s.blocked(x, y)) { let q = bring.free(s, x, y); for (let k = 0; q && k < 4 && occupantAt(s, q[0], q[1], i) >= 0; k++) q = bring.free(s, q[0] + (k & 1 ? -2 : 2), q[1] + (k & 2 ? -2 : 2)) || q; if (q) [x, y] = q; } // l'eau, un mur, un meuble, la cage d'un escalier : la case libre à côté, pas celle d'un autre
  const R = wtO(s).run, n = getNpc(s, i, N), d = cheb(n.gridX, n.gridY, x, y); if (!d) { R.delete(i); return 1; }
  if (!inView(s, x, y) && !inView(s, n.gridX, n.gridY)) { R.delete(i); setNpc(s, i, { gridX: x, gridY: y }); if (d > 30) zoneGraph.stamp(s, i); return 1; }
  const r = R.get(i); if (r) { if (cheb(r.x, r.y, x, y) > 2) { r.d = d; r.t = 0; } r.x = x; r.y = y; } else R.set(i, { x, y, d, t: 0 });
  return d <= 1 ? 1 : 0;
}
// Chaque pas : ceux que le héros peut voir avancent case par case (plus vite s'ils traînent) ; un obstacle se contourne, puis se passe comme un voyageur le ferait.
export function stepRuns(s) {
  const R = s.wt && s.wt.ost && s.wt.ost.run; if (!R || !R.size || s.combat) return 0; let k = 0;
  for (const [i, r] of R) {
    if (!living(s, i) || !s.ext[i] || s.ext[i].go !== 1 || s.ext[i].bd) { R.delete(i); continue; } const n = getNpc(s, i, N), d = cheb(n.gridX, n.gridY, r.x, r.y); if (!d) { R.delete(i); continue; }
    if ((s.tick + i) % (d > 4 || r.fast ? 5 : 8) || n.bitFlags & (FL.COMBAT | FL.ASLEEP) || downOf(s, i) || (s.react && s.react[i])) continue; k++;
    if (d < r.d) { r.d = d; r.t = 0; } else r.t++; if (d === 1 && occupantAt(s, r.x, r.y, i) >= 0) { R.delete(i); continue; }
    if (r.t < 3) { strike.toward(s, i, n, r.x, r.y); continue; }
    const f = Math.min(1, 16 / d), gx = Math.round(n.gridX + (r.x - n.gridX) * f), gy = Math.round(n.gridY + (r.y - n.gridY) * f), p = findPath(s, i, n.gridX, n.gridY, gx, gy);
    if (p.length && !s.blocked(p[0], p[1], i)) setNpc(s, i, { gridX: p[0], gridY: p[1] });
    else if (r.t > MARCH.stuck) { const g = Math.min(1, MARCH.jump / d), q = bring.free(s, Math.round(n.gridX + (r.x - n.gridX) * g), Math.round(n.gridY + (r.y - n.gridY) * g)); r.t = 0; r.d = d; if (q) setNpc(s, i, { gridX: q[0], gridY: q[1] }); }
  }
  return k;
}

// La place de l'homme m quand la tête est à la case k du chemin : deux de front, serrés ; le premier rang mène.
export function slotOf(s, p, k, m) {
  const q = k - 2 * (m >> 1), j = Math.max(0, Math.min(p.length / 2 - 1, q)) * 2, x = p[j], y = p[j + 1]; if (!(m & 1)) return [x, y];
  const a = Math.min(p.length - 2, j + 2), b = Math.max(0, j - 2), dx = Math.sign(p[a] - p[b]), dy = Math.sign(p[a + 1] - p[b + 1]), sx = x - dy, sy = y + dx;
  return solidAt(s, sx, sy) ? [p[Math.max(0, j - 2)], p[Math.max(0, j - 2) + 1]] : [sx, sy];
}
export const fileOf = (s, o) => { const c = chiefIn(s, o); return o.m.filter((i) => living(s, i)).sort((a, b) => (b === c) - (a === c)); };
export function rest(s, i, on) { const n = getNpc(s, i, N), z = !!(n.bitFlags & FL.ASLEEP); if (on !== z && !(s.ext[i].ko > s.tick)) setNpc(s, i, { bitFlags: on ? n.bitFlags | FL.ASLEEP : n.bitFlags & ~FL.ASLEEP }); }

// L'appel : chacun gagne la place du bourg à l'aube. -> true quand l'ost peut partir.
export function gather(s, o) {
  const h = s.minute / 60; if (s.day === o.d && h < MARCH.up) return false; let here = 0; const L = fileOf(s, o); if (!L.length) return false;
  L.forEach((i, m) => { grip(s, i); rest(s, i, false); const x = o.sx + (m % 4) - 1, y = o.sy + (m >> 2); here += stride(s, i, x, y) || cheb(getNpc(s, i, N).gridX, N.gridY, x, y) <= 5 ? 1 : 0; });
  return h >= OST.dawn + 1 && h < OST.dusk && (here >= L.length * 0.75 || h >= OST.dawn + 3);
}
// Une minute de colonne. -> 'there' arrivé, 'wet' l'eau barre la route, '' en chemin (ou au bivouac).
export function column(s, o) {
  const p = routeOf(s, o), h = (s.minute / 60) | 0, L = fileOf(s, o), len = p.length / 2; if (!L.length) return 'there';
  if ((h >= OST.dusk || h < OST.dawn) && !o.rt) { bivouac(s, o, L); return ''; }
  const c = getNpc(s, L[0], N), [x, y] = headOf(s, o), late = cheb(c.gridX, c.gridY, x, y) > MARCH.lag && inView(s, c.gridX, c.gridY, 2), W = wtO(s);
  if (!late || (W.hit.set('w' + o.id, (W.hit.get('w' + o.id) | 0) + 1), W.hit.get('w' + o.id) > MARCH.stuck)) { W.hit.delete('w' + o.id); const n = o.rt ? MARCH.rout : 1; if (o.k < len && wetOn(s, p, o.k, 3)) return 'wet'; o.k = Math.min(len, o.k + n); }
  L.forEach((i, m) => { grip(s, i); rest(s, i, s.ext[i].ko > s.tick); if (s.ext[i].ko > s.tick && !carried(s, i)) return; const q = slotOf(s, p, o.k - 1, m); stride(s, i, q[0], q[1]); });
  return o.k >= len ? 'there' : '';
}
export function trail(s, o, P) { const p = routeOf(s, o), n = fileOf(s, o).length + 1; P.forEach((i, j) => { grip(s, i); rest(s, i, false); const q = slotOf(s, p, o.k - 1, n + j); stride(s, i, q[0], q[1]); }); } // les prisonniers, en queue
const carried = (s, i) => { const n = getNpc(s, i, N); return !inView(s, n.gridX, n.gridY); }; // hors de vue, les blessés suivent, portés par les autres

// Le feu du soir : au bord du chemin, un homme sur quatre veille.
export function fireOf(s, o) { const [x, y] = o.z || headOf(s, o), W = wtO(s), key = 'f' + o.id, v = W.p.get(key); if (v && v.x === x && v.y === y) return v.at; const at = o.z ? [x, y] : bring.free(s, x + 4, y + 3) || [x, y]; W.p.set(key, { x, y, at }); return at; }
function bivouac(s, o, L) { const [x, y] = fireOf(s, o); lie(s, o, L, x, y); }
export function lie(s, o, L, x, y) {
  const h = (s.minute / 60) | 0, C = { x, y };
  L.forEach((i, m) => { grip(s, i); const b = campSpot.bed(C, m), on = stride(s, i, b[0], b[1]), out = s.ext[i].ko > s.tick; rest(s, i, out || (!!on && nightAt(h) && m % 4 !== (h & 3))); });
}
export const campAt = (s, o) => (o.ph === PH.camp || (o.ph === PH.march || o.ph === PH.home) && !o.rt && (o.pause || s.minute >= OST.dusk * 60 || s.minute < OST.dawn * 60) ? fireOf(s, o) : null); // pour le rendu

// La soupe : aux heures des repas, un tiers de ration par homme ; le sac vide, le moral descend.
export function mess(s, o) {
  let k = 0; const L = o.m.filter((i) => living(s, i)); for (const i of L) { const n = getNpc(s, i, N); if (o.f < 1 / 3) { k++; continue; } o.f = Math.max(0, r1(o.f - 1 / 3)); setNpc(s, i, { hunger: Math.max(0, n.hunger - 70), thirst: Math.max(0, n.thirst - 60) }); }
  if (k && L.length) o.mo = Math.max(0, r1(o.mo - MARCH.miss * k / L.length)); else if (L.length && o.ph !== PH.wall) o.mo = Math.min(90, r1(o.mo + 1)); return k;
}
export const daysLeft = (o) => (o.m.length ? o.f / o.m.length : 0);
export const away = (s, i) => { const e = s.ext[i]; if (!e || e.ost === undefined || i === s.playerIdx) return false; const o = ostsOf(s).find((q) => q.id === e.ost); return !!o && o.q !== 2 && o.ph !== PH.muster; }; // il mange au camp, pas au bourg
export const centre = (s, o) => { let x = 0, y = 0, k = 0; for (const i of menOf(s, o)) { const n = getNpc(s, i, N); x += realX(surfX(n.gridX)); y += n.gridY; k++; } return k ? [Math.round(x / k), Math.round(y / k)] : [o.sx, o.sy]; };
