// www/src/drain_folk.js — Qui vit dans les égouts, et pourquoi (pur, 0 DOM/Three ; aléa = graine). Comme au fond des mines (mine_folk.js) :
//   les rats géants vivent de ce que le bourg jette : une bande à la citerne, faite aux gens là où le bourg tient ses lanternes ; une autre, sauvage,
//   au fond du second boyau, où personne ne passe ; au village, sans cureur ni ronde, ils sont chez eux et le font savoir ;
//   dans la vieille galerie, une goule a fait son charnier de chaque salle où traînent des os, et des rats tiennent une salle d'éboulis ;
//   5 ratier : quand les rats sont trop nombreux, le bourg paie un homme sans le sou pour descendre l'après-midi ; il en rapporte un par jour ;
//   6 abrité : sous la pluie, qui n'a pas de toit attend à la citerne que ça passe.
// La crue (drain_water.js) chasse tout le monde : dormeurs, cureur, ronde, ratier, abrités remontent, et personne ne descend tant que le quai est
// sous l'eau. Un réseau vidé est repris au bout de quelques jours, jamais sous les yeux du héros. Tout se pose quand le héros approche d'une bouche.
// État : s.w.dfk { bourg ou 'g' (vieille galerie) : jour où l'on a peuplé } ; les bêtes ont leur gîte en bas (ext.den) ; les gens, ext.dn (drain_crew.js).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { causesOn } from './causes.js';
import { slay, inView } from './cause_acts.js';
import { settle } from './fauna_seed.js';
import { townWage } from './economy.js';
import { npcRole } from './npc_look.js'; import { tradeOf } from './livelihood.js'; import { shopsOf } from './shop_hours.js';
import { underX, surfX, UNDER } from './under.js';
import { DK, drainPlan } from './drain_plan.js';
import { LOW, LAYER, drainUnit } from './drain_map.js';
import { crewOf, stepDrains, DCREW } from './drain_crew.js';
import { levelOf, cureDrain } from './drain_water.js';

// pack : têtes [à la citerne, au fond] ; many : rats à partir desquels le bourg paie un ratier ; rat : ses heures, pay ce qu'il touche ; wait : jours avant qu'un réseau
// vidé puisse être repris, back : une chance sur back, chaque jour ensuite ; shelter : abrités par bourg, heures, minutes
// qu'ils restent après la pluie ; road : goules, rats de la vieille galerie ; near : à combien de cases d'une bouche le héros fait poser les bêtes du fond.
export const DFOLK = Object.freeze({ pack: Object.freeze({ village: [2, 0], town: [2, 2], city: [3, 3] }), many: 3, rat: Object.freeze([14, 17]), pay: 3, back: 4, wait: 3, shelter: 2, day: Object.freeze([6, 21]), dry: 30, road: Object.freeze([2, 3]), near: 12 });
const F = DFOLK, FL = MATH_CAPS.FLAGS, N = {}, P = {}, K = drainPlan.K, now = (s) => s.day * 1440 + s.minute, cheb = (x, y, a, b) => Math.max(Math.abs(x - a), Math.abs(y - b)), xy = (k) => [(k | 0) >> 16, (k << 16) >> 16];
const SHOP = /^(smith|weaver|tailor|dyer|mapper|miller|groom|herbalist|merchant|innkeeper)$/;
const keeps = (s) => { const L = new Set(); for (const q of shopsOf(s).values()) for (const i of q.who) L.add(i); return L; }; // qui tient un étal, une forge, une salle : il a une heure à tenir, il reste en haut

// Les bêtes en vie dont le gîte est sous le bourg id (-1 : la vieille galerie).
export function packOf(s, id) {
  const L = [], U = id >= 0 ? drainUnit(s, id) : null; for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i], d = e && e.den; if (!d || d[0] >= LOW || e.kind === undefined || !(s.dv.getUint32(i * 64 + 32, true) & FL.ALIVE)) continue; const k = K(surfX(d[0]), d[1]);
    if (U ? U.plan.at.has(k) : !drainUnit.at(s, d[0], d[1])) L.push(i);
  }
  return L;
}
// La case du réseau U, parmi les genres kinds, la plus loin des échelles et des lanternes (far) ou la plus près de la citerne ; à deux pas de taken.
function spot(s, U, kinds, far, taken) {
  const M = U.mouths, H = U.plan.hall, L = far ? [...U.plan.lamps, ...U.plan.nooks] : []; let b = null, bs = -1e9; // far : loin aussi des réduits où l'on dort
  for (const [k, v] of U.plan.at) {
    if (!kinds.includes(v)) continue; const [x, y] = xy(k), X = underX(x, LAYER); if (s.blocked(X, y) || taken.some((c) => cheb(c.x, c.y, X, y) < 3)) continue;
    const d = Math.min(...M.map((m) => cheb(m.x, m.y, x, y)), ...L.map((l) => cheb(l[0], l[1], x, y) + 4)), sc = (far ? d : -cheb(H[0], H[1], x, y) + Math.min(d, 6)) * 8 + (hash2D(x, y, s.seed ^ 0xd0f) >>> 0) % 5;
    if (sc > bs) { bs = sc; b = { x: X, y }; }
  }
  return b;
}
function pack(s, sp, c, n, tame) { if (!c || n <= 0) return 0; const g = settle(s, sp, c, n); if (!g) return 0; if (tame) for (const i of g.ids) s.ext[i].calm = 1e12; s.czi = null; return g.ids.length; }
const mark = (s) => s.w.dfk || (s.w.dfk = {});

// Peuple le réseau U, une fois. Retourne le nombre de bêtes posées, ou -1 si c'est déjà fait.
export function dwellDrain(s, U) {
  if (!U || !causesOn(s) || mark(s)[U.id] !== undefined) return -1; const Z = F.pack[U.T.kind], kept = U.plan.lamps.length > 0, at = [], a = spot(s, U, [DK.hall, DK.walk], false, at); let n = 0;
  if (a) at.push(a); n += pack(s, 'rat', a, Z[0], kept); if (Z[1]) n += pack(s, 'rat', spot(s, U, [DK.walk], true, at), Z[1], false);
  if (n) mark(s)[U.id] = s.day; return n;
}
// La vieille galerie : une goule par salle où traînent des os (deux au plus), des rats dans une salle d'éboulis, loin d'elles.
export function dwellRoad(s) {
  if (!causesOn(s) || mark(s).g !== undefined) return -1; const R = drainUnit.reg(s).road, B = R.stuff.filter((o) => o.kind === 'bones'), at = []; let n = 0;
  const free = (o) => { for (let r = 0; r <= 2; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const X = underX(Math.round(o.x) + i, LAYER), y = Math.round(o.y) + j; if (!s.blocked(X, y)) return { x: X, y }; } return null; };
  for (const o of B.slice(0, F.road[0])) { const c = free(o); if (c) { at.push(c); n += pack(s, 'ghoul', c, 1, false); } }
  const r = R.stuff.filter((o) => o.kind === 'rubble_pile').map(free).filter((c) => c && at.every((q) => cheb(q.x, q.y, c.x, c.y) > 30))[0]; n += pack(s, 'rat', r, F.road[1], false);
  if (n) mark(s).g = s.day; return n;
}

const homeless = (s, i, n, e, T) => e.town !== undefined && !e.house && !e.dn && e.grp === undefined && stepDrains.free(s, i, n, e) && !e.guet && e.unit === undefined && !/^(guard|child)$/.test(npcRole(n, e)) && cheb(T.x, T.y, n.gridX, n.gridY) <= T.r + DCREW.reach;
function ratter(s, id, T, U) { // le plus pauvre du bourg, qui ne tient ni commerce ni poste
  let b = -1, bc = 1e9; const busy = keeps(s); for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.town !== id || i === s.playerIdx || busy.has(i) || e.guet || e.atel || e.unit !== undefined || e.mj !== undefined || SHOP.test(tradeOf(s, i))) continue; const n = getNpc(s, i, N), c = n.copper + (e.house ? 40 : 0);
    if (c >= bc || !stepDrains.free(s, i, n, e) || n.bitFlags & FL.ASLEEP || !/^(beggar|farmer|hunter)$/.test(npcRole(n, e)) || cheb(T.x, T.y, n.gridX, n.gridY) > T.r + 6 || stepDrains.near(s, U, n) > DCREW.reach) continue; b = i; bc = c;
  }
  if (b < 0) return false; const w = townWage(s, id, F.pay), L = stepDrains.rounds(U); if (w <= 0 || !L.length) return false; const n = getNpc(s, b, N);
  stepDrains.send(s, b, n, 5, id, s.day * 1440 + F.rat[1] * 60, L[0]); setNpc(s, b, { copper: n.copper + w }); return true;
}
function shelter(s, id, T, U) { // sous la pluie, à la citerne
  const C = [...crewOf(s)].filter((j) => { const G = s.ext[j] && s.ext[j].dn; return G && G[0] === 6 && G[1] === id; }), end = now(s) + F.dry; for (const j of C) s.ext[j].dn[2] = Math.max(s.ext[j].dn[2], end);
  const busy = C.length < F.shelter ? keeps(s) : null; for (let i = 0, k = C.length; i < s.npcCount && k < F.shelter; i++) {
    const e = s.ext[i]; if (!e || e.town !== id || i === s.playerIdx || busy.has(i)) continue; const n = getNpc(s, i, N); if (!homeless(s, i, n, e, T) || n.bitFlags & FL.ASLEEP || stepDrains.near(s, U, n) > DCREW.reach) continue;
    const c = spot(s, U, [DK.hall], false, [...crewOf(s)].map((j) => s.ext[j].dn).filter((G) => G && G.length > 4).map((G) => ({ x: G[3], y: G[4] }))); if (!c) return; stepDrains.send(s, i, n, 6, id, end, [c.x, c.y]); k++;
  }
}

// À chaque minute (chores.stepChores), avant stepDrains.
export function stepDrainFolk(s) {
  if (!causesOn(s)) return 0; const D = drainUnit.reg(s), h = s.minute / 60, t = now(s), p = s.playerIdx >= 0 ? getNpc(s, s.playerIdx, P) : null, low = !!p && p.gridX < LOW, x = p ? (low ? surfX(p.gridX) : p.gridX) : 0; let n = 0;
  if (p && (low || p.gridX >= UNDER.EDGE)) { // le héros arrive près d'une bouche du réseau ou de la vieille galerie, ou s'y trouve déjà
    for (const q of D.L) if (x >= q.x0 && x <= q.x1 && p.gridY >= q.y0 && p.gridY <= q.y1 && mark(s)[q.id] === undefined) { const U = drainUnit(s, q.id); if (U && (low || U.mouths.some((m) => cheb(m.x, m.y, x, p.gridY) <= F.near))) n += Math.max(0, dwellDrain(s, U)); }
    if (D.road.L.some((m) => cheb(m.x, m.y, x, p.gridY) <= F.near)) n += Math.max(0, dwellRoad(s));
  }
  if (s.minute % 10 === 3) { // la crue chasse ceux d'en bas ; la pluie y pousse ceux qui n'ont pas de toit
    const wet = s.weather === 2 || s.weather === 3; for (const i of crewOf(s)) { const G = s.ext[i] && s.ext[i].dn; if (G && G.length > 3 && G[0] !== 3 && G[1] >= 0 && levelOf.flood(s, G[1]) > 1) G[2] = Math.min(G[2], t); }
    if (wet && h >= F.day[0] && h <= F.day[1]) SETTLEMENTS.forEach((T, id) => { const U = (T.kind === 'city' || T.kind === 'town') && drainUnit(s, id); if (U && !levelOf.flood(s, id)) shelter(s, id, T, U); });
  }
  if (s.minute === F.rat[0] * 60) for (const k of Object.keys(mark(s))) { const id = +k, T = SETTLEMENTS[id]; if (!T || T.kind === 'village' || levelOf.flood(s, id) || packOf(s, id).length < F.many) continue; const U = drainUnit(s, id); if (U) ratter(s, id, T, U); }
  if (s.minute === F.rat[1] * 60) for (const i of crewOf(s)) { // sa journée faite, le ratier remonte avec un rat (hors de vue : sinon il n'a rien pris)
    const G = s.ext[i] && s.ext[i].dn; if (!G || G[0] !== 5) continue; const r = packOf(s, G[1]).filter((j) => { const b = getNpc(s, j, N); return !(b.bitFlags & FL.COMBAT) && !inView(s, b.gridX, b.gridY); }).sort((a, b) => (s.ext[a].calm ? 1 : 0) - (s.ext[b].calm ? 1 : 0) || a - b)[0];
    if (r !== undefined) slay(s, r, 'hunt', -1, true);
  }
  if (s.minute === 0) for (const k of Object.keys(mark(s))) { // un réseau vidé est repris, des jours plus tard
    const id = k === 'g' ? -1 : +k, L = packOf(s, id), U = id >= 0 ? drainUnit(s, id) : null;
    if (L.length || s.day - mark(s)[k] < F.wait || (hash2D(s.day, id + 7, s.seed ^ 0xdf0) >>> 0) % F.back) continue; delete mark(s)[k]; n += Math.max(0, id < 0 ? dwellRoad(s) : dwellDrain(s, U));
  }
  return n;
}

// À poser une fois (chores.installChores), après installDrains : qui gîte en bas y reste, la crue ferme les réduits, le cureur désencrasse.
export function installDrainFolk(s) {
  const keep = stepDrains.keep; if (!keep || !keep.dfk) { const f = (st, i, e) => !!(e.den && e.den[0] < LOW && e.kind !== undefined) || !!(keep && keep(st, i, e)); f.dfk = 1; stepDrains.keep = f; }
  stepDrains.wet = (st, id) => levelOf.flood(st, id) > 0; stepDrains.cured = cureDrain; return s;
}
