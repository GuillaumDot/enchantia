// www/src/explorers.js — Les aventuriers qui découvrent le monde et en dressent la carte (pur, 0 DOM/Three ; aléa = graine). Quelques
// éclaireurs vivent dans les bourgs à auberge ; entre deux voyages ils dorment chez eux, puis repartent vers ce qu'ils n'ont jamais vu,
// à pied, le jour, par les routes et les sentiers (wr_roads.js), à travers champs pour les ruines perdues. En chemin ils notent ce qui
// gîte près d'eux (wr_maps.densNear : meutes, ours, camps de brigands qu'ils regardent de loin) ; au retour, leur carte porte tout ce
// qu'ils ont vu, de plus en plus juste à chaque voyage. Leur journal et leur carte se lisent, s'achètent en copie, se trouvent sur leur corps.
// Mémoire : s.w.av = [{ i, e, h, m (lieux vus), dg [x, y, sorte…], j [jour, code, lieu, x, y, n…], tg (buts), ti, k, st, nx, q, n (voyages) }].
import { MATH_CAPS } from './data_world.js';
import { dispatchIntent, getNpc, setNpc, hash2D } from './state.js';
import { generateUniqueNpcProfile } from './progression.js';
import { worldOf, transientOf } from './climate.js';
import { placeById } from './repute.js';
import { MAP_IDS } from './wr_tale.js';
import { densNear, bitOf, MAPQ } from './wr_maps.js';
import { walkPath, aimOf, homeOf } from './wr_roads.js';
import { writeDoc, giveDoc } from './wr_store.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const AV = Object.freeze({ homes: Object.freeze(['brumeval', 'saules', 'rochefer', 'havre', 'relais']), rest: 2, from: 6, to: 20, look: 14, notes: 8, stay: 45, far: 40, budget: 900 });
const RING = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]];
export const avOf = (s) => worldOf(s).av || (worldOf(s).av = []);
const entry = (s, i) => avOf(s).find((A) => A.i === i) || null;
const alive = (s, A) => A.i >= 0 && A.i < s.npcCount && getNpc(s, A.i, N).entityId === A.e && !!(getNpc(s, A.i, N).bitFlags & FL.ALIVE);

// Monde neuf : un éclaireur par bourg à auberge (et au relais), chez lui, qui connaît déjà son coin de pays.
export function populateExplorers(s) {
  const L = avOf(s); if (L.length) return L.length;
  AV.homes.forEach((key, j) => {
    const T = homeOf(key); if (!T) return;
    const c = T.camp || (T.lots && T.lots[0] && T.lots[0].door) || [Math.round(T.x), Math.round(T.y) + 2];
    for (const [dx, dy] of RING) {
      const x = Math.round(c[0]) + dx, y = Math.round(c[1]) + dy; if (s.blocked && s.blocked(x, y)) continue;
      const h = hash2D(j, 0xa7e, s.seed) >>> 0, i = dispatchIntent(s, { type: 'spawn', npc: { gridX: x, gridY: y, faction: 1, bitFlags: FL.CIVIL, zone: 1, copper: 20 + (h % 30) } });
      if (!(i >= 0)) return;
      generateUniqueNpcProfile(s, i); setNpc(s, i, { primaryDisc: 1, level: 6 + (h % 5) });
      const town = T.id < 100 ? T.id : 0, e = s.ext[i];
      Object.assign(e, { cls: 1, job: 'scout', town, home: [x, y], hearth: [x, y], work: [x, y], av: 1, sex: (h >>> 7) % 100 < 30 ? 1 : 0, inv: Object.assign(e.inv || {}, { paper: 3, charcoal: 2, bread: 2 }) });
      let m = bitOf(T.id); for (const id of MAP_IDS) { const p = placeById(id); if (p && Math.hypot(p.x - T.x, p.y - T.y) < 90) m |= bitOf(id); } // son coin de pays
      const dg = []; for (const g of densNear(s, T.x, T.y, 70, 2)) dg.push(g.x, g.y, g.k);
      L.push({ i, e: getNpc(s, i, N).entityId, h: T.id, m: m >>> 0, dg, j: [], tg: [], ti: 0, k: 0, st: 0, nx: s.day + 1 + (h % 3), q: 1, n: 0 });
      return;
    }
  });
  return L.length;
}

// Choix du voyage : ce qu'il n'a jamais vu, du plus proche au plus lointain, sans dépasser une longue journée de marche ; les repaires
// de brigands se regardent de loin. S'il a tout vu, il refait le tour d'un lieu pour relever les tanières.
function plan(s, A) {
  const me = getNpc(s, A.i, N), out = []; let x = me.gridX, y = me.gridY, spent = 0;
  const todo = MAP_IDS.filter((id) => !((A.m >>> MAP_IDS.indexOf(id)) & 1) && placeById(id));
  while (out.length < 3 && todo.length) {
    todo.sort((a, b) => Math.hypot(placeById(a).x - x, placeById(a).y - y) - Math.hypot(placeById(b).x - x, placeById(b).y - y));
    const id = todo.shift(), p = placeById(id), d = Math.hypot(p.x - x, p.y - y) * 1.3;
    if (spent + d > AV.budget && out.length) break;
    out.push(id); spent += d; x = p.x; y = p.y;
  }
  if (!out.length) out.push(MAP_IDS[(hash2D(A.i, s.day, s.seed) >>> 0) % MAP_IDS.length]);
  A.tg = [...out, A.h]; A.ti = 0; A.k = 0; A.st = 1; A.n++; A.sx = me.gridX; A.sy = me.gridY;
  note(s, A, 2, out[0], 0, 0, 0);
}
function leg(s, A) { // cases de l'étape en cours (mémoire de passage, recalculée au chargement)
  const T = transientOf(s), c = T.avp || (T.avp = new Map()), key = A.n * 64 + A.ti, hit = c.get(A.i);
  if (hit && hit.key === key) return hit.p;
  const id = A.tg[A.ti], p = placeById(id), aim = aimOf(id);
  const path = aim ? walkPath(A.sx | 0, A.sy | 0, aim[0], aim[1], p && p.kind === 'bandit' ? 14 : 2) : [];
  c.set(A.i, { key, p: path }); return path;
}
function note(s, A, code, p, x, y, n) { A.j.push(s.day, code, p, x, y, n); while (A.j.length > AV.notes * 6) A.j.splice(0, 6); }

// Une minute de voyage (clk : 0 rien, 1 minute, 2 jour). Un pas par minute, de jour ; il attend qui lui barre la route près du héros.
export function stepExplorers(s, clk) {
  if (!clk) return 0;
  const L = avOf(s), hour = (s.minute / 60) | 0; let moved = 0;
  for (let a = L.length - 1; a >= 0; a--) {
    const A = L[a]; if (!alive(s, A)) { lost(s, A); L.splice(a, 1); continue; }
    const e = s.ext[A.i]; if (e.follow) { e.go = 0; continue; } // engagé par le héros : il voyage avec lui
    if (A.st === 0) { e.go = 0; if (s.day >= A.nx && hour >= 7 && hour < 12) plan(s, A); continue; }
    e.go = 1;
    if (hour < AV.from || hour >= AV.to || s.combat) continue;
    if (A.w && s.day * 1440 + s.minute < A.w) continue;
    const path = leg(s, A), me = getNpc(s, A.i, N);
    if (A.k * 2 >= path.length) { arrive(s, A); continue; }
    const x = path[A.k * 2], y = path[A.k * 2 + 1], hero = getNpc(s, s.playerIdx, P), near = Math.max(Math.abs(hero.gridX - x), Math.abs(hero.gridY - y)) < AV.far;
    const C = s.wt && s.wt.cartAt; // une charrette sur le chemin se voit même loin du héros
    if ((near && s.blocked && s.blocked(x, y, A.i)) || (C && C.has(x * 4096 + y))) { // quelqu'un ou quelque chose sur la route : il attend, puis contourne (plus loin sur sa route)
      if ((A.b = (A.b | 0) + 1) < 6) continue;
      let j = A.k + 1; while (j < A.k + 8 && j * 2 < path.length && s.blocked(path[j * 2], path[j * 2 + 1], A.i)) j++;
      if (j * 2 >= path.length || j >= A.k + 8) continue;
      A.k = j; setNpc(s, A.i, { gridX: path[j * 2], gridY: path[j * 2 + 1] });
    } else setNpc(s, A.i, { gridX: x, gridY: y });
    A.b = 0; A.k++; moved++;
    if (s.minute % 30 === 0) look(s, A, me.gridX, me.gridY);
  }
  return moved;
}
function look(s, A, x, y) { // ce qui gîte à portée de vue : noté une fois
  for (const g of densNear(s, x, y, AV.look, 2)) {
    let seen = false; for (let j = 0; j + 2 < A.dg.length; j += 3) if (Math.abs(A.dg[j] - g.x) + Math.abs(A.dg[j + 1] - g.y) < 10) seen = true;
    if (seen) continue;
    A.dg.push(g.x, g.y, g.k); while (A.dg.length > MAPQ.dangers * 3) A.dg.splice(0, 3);
    note(s, A, g.k === 9 ? 2 : g.k === 10 ? 3 : 1, g.k <= 4 ? g.k : 0, g.x, g.y, g.n);
  }
}
function arrive(s, A) {
  const id = A.tg[A.ti], p = placeById(id), home = A.ti === A.tg.length - 1;
  A.m = (A.m | bitOf(id)) >>> 0;
  if (p && p.kind === 'bandit') { look(s, A, p.x, p.y); if (!A.dg.some((v, j) => j % 3 === 0 && Math.abs(v - p.x) < 6)) { A.dg.push(Math.round(p.x), Math.round(p.y), 9); note(s, A, 2, 0, Math.round(p.x), Math.round(p.y), 4); } }
  else note(s, A, home ? 5 : id >= 100 ? 4 : 0, id, 0, 0, 0);
  if (home) { A.st = 0; A.nx = s.day + AV.rest + ((hash2D(A.i, s.day, 9) >>> 0) % 3); if (A.n % 2 === 0 && A.q < 3) A.q++; s.ext[A.i].go = 0; return; }
  const me = getNpc(s, A.i, N); A.ti++; A.k = 0; A.sx = me.gridX; A.sy = me.gridY; A.w = s.day * 1440 + s.minute + AV.stay;
}
function lost(s, A) { // mort en route : journal et carte restent sur le corps si le héros est assez près pour le fouiller
  if (!(A.i >= 0 && A.i < s.npcCount) || getNpc(s, A.i, N).entityId !== A.e) return;
  const me = getNpc(s, A.i, N), hero = getNpc(s, s.playerIdx, P); if (Math.max(Math.abs(me.gridX - hero.gridX), Math.abs(me.gridY - hero.gridY)) > AV.far * 2) return;
  for (const d of explorerDocs(s, A.i, A)) { const r = writeDoc(s, d.k, A.i, d.f, { t: d.t, r: 'cartographe', q: d.q }); if (r) giveDoc(s, r, A.i); }
}

// Ce que l'éclaireur a écrit : son journal de route et sa carte.
export function explorerDocs(s, i, A = entry(s, i)) {
  if (!A) return [];
  let b = 0; for (let v = A.m; v; v >>>= 1) b += v & 1;
  return [{ k: 'jrn', f: [1, A.h, ...A.j], t: A.h, title: 'Journal de route', price: 8 }, { k: 'map', f: [A.m, ...A.dg], q: A.q, t: A.h, title: `Carte de ${b} lieux`, price: Math.max(2, Math.round(b * (1 + A.q) / 2)) }];
}
// Où en est-il ? { st 0 chez lui / 1 en route, to (lieu visé), last [jour, code, lieu, x, y, n], trips }
export function explorerState(s, i) { const A = entry(s, i); return A ? { st: A.st, to: A.st ? A.tg[A.ti] : -1, home: A.h, last: A.j.slice(-6), trips: A.n, q: A.q, nx: A.nx } : null; }
