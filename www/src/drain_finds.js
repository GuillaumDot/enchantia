// www/src/drain_finds.js — Ce que l'on trouve dans les égouts (pur : 0 DOM/Three ; aléa = graine). Quatre choses, chacune avec sa raison :
//   wash  : ce que la pluie arrache à la rue et que le courant laisse au bout du collecteur, contre la grille de sortie ; il en revient à chaque jour de
//           pluie, et le cureur que le bourg paie le ramasse pour lui quand il passe ;
//   cache : la cache d'un passeur, murée au fond du second boyau (bourgs et cités) : sel, vin, peaux, argent qui n'ont pas payé l'octroi ;
//   bones : le mort de la vieille galerie, qui portait la lettre du passeur : elle dit sous quel bourg est la cache ;
//   altar : l'autel de la vieille galerie, plus vieux que les bourgs, et ses offrandes.
// Les lieux se relisent sur la graine. Fouiller pose un tas au sol (ground.js) : le sac, le poids et l'origine suivent les règles de tous les objets.
// Gardé : s.w.dfd = { r: dernier jour de pluie, t: { bourg: jour où l'épave a été prise }, b: { bourg ou 'g': bits des trouvailles faites } }.
//   spotsOf(s, U | null) -> [{ k, id, x, y, dx, dy }] (cases du jour ; U null : la vieille galerie)      hasFind(s, q) : reste-t-il quelque chose ?
//   findSpot(s, p) -> l'action « Fouiller » à portée de main (drain_walk.findDrain.more)                 useFind(s, idx, it) -> { ok, text }
//   stepFinds(s) : à la minute (chores)                                                                  installFinds(s) : après guild_drain.linkSewer
import { getNpc, hash2D } from './state.js';
import { worldOf } from './climate.js';
import { SETTLEMENTS } from './settlement.js';
import { surfX } from './under.js';
import { DK, drainPlan } from './drain_plan.js';
import { drainUnit } from './drain_map.js';
import { flowOf } from './drain_water.js';
import { findDrain, useDrain, under } from './drain_walk.js';
import { stepDrains } from './drain_crew.js';
import { dropAt } from './ground.js';
import { writeDoc, keyOf } from './wr_store.js';
import { PRIO } from './act_rank.js';

export const FINDS = Object.freeze({ wash: ['rope', 'leather', 'thread', 'plank', 'branch', 'twig', 'wine', 'waterskin', 'firesteel', 'needle', 'stone', 'lockpick'], label: { wash: 'Fouiller', cache: 'Desceller', bones: 'Fouiller', altar: 'Examiner' },
  name: { wash: 'Épaves', cache: 'Mur refait', bones: 'Ossements', altar: 'Vieil autel' }, title: { wash: 'Charrié par l\'eau', cache: 'Cache d\'un passeur', bones: 'Sur le mort', altar: 'Offrandes' } });
const K = drainPlan.K, D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], u = (a, b, c) => hash2D(a, b, c) >>> 0, cheb = (a, b, x, y) => Math.max(Math.abs(a - x), Math.abs(b - y)), BIT = { cache: 1, bones: 1, altar: 2 };
const store = (s) => { const W = worldOf(s); return W.dfd || (W.dfd = { r: 0, t: {}, b: {} }); }, peek = (s) => (s.w && s.w.dfd) || { r: 0, t: {}, b: {} };

function town(s, U) { // l'épave au bout aval de la rigole, sur le quai ; la cache dans un mur sec, loin des échelles
  const at = U.plan.at, F = flowOf(s, U), L = [], cells = [...at].map(([q, k]) => [(q | 0) >> 16, (q << 16) >> 16, k]); let out = null, best = -1e9;
  for (const c of cells) if (c[2] === DK.run) { const v = (F.ax ? c[1] : c[0]) * F.dir; if (v > best) { best = v; out = c; } }
  if (out) { const side = (F.ax ? [[1, 0], [-1, 0]] : [[0, 1], [0, -1]]).find(([a, b]) => at.get(K(out[0] + a, out[1] + b)) === DK.walk); if (side) L.push({ k: 'wash', id: U.id, x: out[0] + side[0], y: out[1] + side[1], dx: -side[0], dy: -side[1] }); }
  if (U.T.kind !== 'village') { let pick = null, top = -1;
    for (const [x, y, k] of cells) { if (k !== DK.walk || U.mouths.some((m) => cheb(m.x, m.y, x, y) < 4)) continue; const W = D4.filter(([a, b]) => !at.has(K(x + a, y + b))); if (W.length !== 1) continue;
      let dry = true; for (let j = -2; j <= 2 && dry; j++) for (let i = -2; i <= 2; i++) { const o = at.get(K(x + i, y + j)); if (o === DK.run || o === DK.pool || o === DK.nook || o === DK.hall) { dry = false; break; } }
      const h = u(x, y, s.seed ^ 0xf1d); if (dry && h > top) { top = h; pick = { k: 'cache', id: U.id, x, y, dx: W[0][0], dy: W[0][1] }; } }
    if (pick) L.push(pick); }
  return L;
}
function road(s) { const D = drainUnit.reg(s), L = [], b = D.road.stuff.find((o) => o.kind === 'bones'), a = D.road.stuff.find((o) => o.kind === 'altar'); if (b) L.push({ k: 'bones', id: 'g', x: b.x, y: b.y, dx: 0, dy: 0 }); if (a) L.push({ k: 'altar', id: 'g', x: a.x, y: a.y, dx: 0, dy: 0 }); return L; }
export function spotsOf(s, U) { if (U) return U.finds || (U.finds = town(s, U)); const D = drainUnit.reg(s); return D.road.finds || (D.road.finds = road(s)); }
export function hasFind(s, q) { const F = peek(s); return q.k === 'wash' ? F.r > (F.t[q.id] ?? -1) : !((F.b[q.id] | 0) & BIT[q.k]); }

export function findSpot(s, p) {
  if (!under(p.gridX)) return null; const x = surfX(p.gridX), y = p.gridY, U = drainUnit.at(s, p.gridX, y);
  for (const q of spotsOf(s, U)) { const d = cheb(q.x, q.y, x, y); if (d <= 1 && hasFind(s, q)) return { kind: 'drain', sub: 'find', id: 'df' + q.k + q.id, fk: q.k, q: q.id, label: FINDS.label[q.k], name: FINDS.name[q.k], x: p.gridX - x + q.x, y: q.y, dist: d, tier: PRIO.loot }; }
  return null;
}

// Le bourg à cache le plus proche du mort : c'est là que la lettre envoie.
const cacheTown = (x, y) => { let b = -1, bd = 1e9; SETTLEMENTS.forEach((T, i) => { const d = Math.hypot(T.x - x, T.y - y); if (T.kind !== 'village' && d < bd) { bd = d; b = i; } }); return b; };
function loot(s, q) {
  const F = store(s), h = u(q.x * 7 + (q.k === 'wash' ? F.r : 0), q.y, s.seed ^ 0xf1e), T = typeof q.id === 'number' ? SETTLEMENTS[q.id] : null, big = T && T.kind === 'city' ? 2 : 1, it = {};
  if (q.k === 'wash') { it.copper = (2 + h % 9) * big; for (let i = 0; i < big + 1; i++) { const k = FINDS.wash[(h >>> (4 + i * 5)) % FINDS.wash.length]; it[k] = (it[k] | 0) + 1; } }
  else if (q.k === 'cache') Object.assign(it, { salt: 2 + h % 3 * big, wine: 2 * big, pelt: 1 + (h >>> 3) % 2, copper: (18 + h % 20) * big }, big > 1 ? { ingot_silver: 1 + (h >>> 5) % 2, oil: 2 } : {});
  else if (q.k === 'bones') { const to = cacheTown(q.x, q.y), r = to >= 0 ? writeDoc(s, 'let', -1, [to, 2, 0], { n: 'le passeur', d: 0 }) : null; if (r) it[keyOf(r)] = 1; Object.assign(it, { copper: 4 + h % 12, firesteel: 1, waterskin: 1 }); }
  else Object.assign(it, { crystal: 1 + h % 2, ingot_silver: 1, copper: 7 + h % 9 });
  return it;
}
const SAID = { wash: 'Contre la grille, ce que l\'eau a pris à la rue.', cache: 'Les briques cèdent une à une : on a muré quelque chose ici.', bones: 'Il est mort ici, son sac sous lui.', altar: 'Un autel plus vieux que les bourgs. On y a laissé des offrandes.' };
export function useFind(s, idx, it) {
  if (it.sub !== 'find') return null; const U = typeof it.q === 'number' ? drainUnit(s, it.q) : null, q = spotsOf(s, U).find((o) => o.k === it.fk); if (!q || !hasFind(s, q)) return { ok: false, text: 'Il n\'y a plus rien.' };
  const F = store(s), items = loot(s, q); if (q.k === 'wash') F.t[q.id] = F.r; else F.b[q.id] = (F.b[q.id] | 0) | BIT[q.k];
  const n = q.k === 'altar' ? getNpc(s, idx, {}) : null; dropAt(s, n ? n.gridX : it.x, n ? n.gridY : it.y, items, { title: FINDS.title[q.k] }); s.events.push({ t: 'drain_find', k: q.k, idx, x: it.x, y: it.y, tick: s.tick }); return { ok: true, text: SAID[q.k] }; // l'autel tient sa case : les offrandes tombent aux pieds
}

// Un jour de pluie ou d'orage, le courant apporte de nouveau.
export function stepFinds(s) { if ((s.weather === 2 || s.weather === 3) && peek(s).r !== s.day) store(s).r = s.day; }

export function installFinds(s) {
  const pf = findDrain.more, pu = useDrain.more, pc = stepDrains.cured;
  if (!pf || !pf.dfd) { const f = (st, p) => findSpot(st, p) || (pf ? pf(st, p) : null); f.dfd = 1; findDrain.more = f; }
  if (!pu || !pu.dfd) { const g = (st, i, it) => useFind(st, i, it) || (pu ? pu(st, i, it) : null); g.dfd = 1; useDrain.more = g; }
  if (!pc || !pc.dfd) { const c = (st, id) => { const F = peek(st); if (F.r > (F.t[id] ?? -1)) store(st).t[id] = F.r; return pc ? pc(st, id) : 0; }; c.dfd = 1; stepDrains.cured = c; } // le cureur ramasse l'épave en passant
  return s;
}
