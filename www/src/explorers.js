// www/src/explorers.js — Les aventuriers qui découvrent le monde et en dressent la carte (pur, 0 DOM/Three ; aléa = graine). Quelques
// éclaireurs vivent dans les bourgs à auberge ; entre deux voyages ils dorment chez eux, puis repartent vers ce qu'ils n'ont jamais vu,
// à pied, le jour, par les routes et les sentiers (wr_roads.js), à travers champs pour les ruines perdues et les blancs de la carte (étangs,
// clairières, cercles de pierres : atlas.js), qu'ils nomment et vendent au cartographe du bourg (mapper.js) avant de rentrer. En chemin ils notent ce qui
// gîte près d'eux (wr_maps.densNear : meutes, ours, camps de brigands qu'ils regardent de loin) ; au retour, leur carte porte tout ce
// qu'ils ont vu, de plus en plus juste à chaque voyage. Leur journal et leur carte se lisent, s'achètent en copie, se trouvent sur leur corps.
// Mémoire : s.w.av = [{ i, e, h, m (lieux vus), dg [x, y, sorte…], j [jour, code, lieu, x, y, n…], tg (buts), ti, k, st, nx, q, n (voyages),
// g [découvertes portées sur sa carte] }]. Un but : lieu-dit (moins de 900), atelier de cartographe (900 + rang), lieu sauvage (au-delà).
import { MATH_CAPS } from './data_world.js';
import { dispatchIntent, getNpc, setNpc, hash2D } from './state.js';
import { generateUniqueNpcProfile } from './progression.js';
import { worldOf, transientOf } from './climate.js';
import { placeById, placeName } from './repute.js';
import { npcRole, deriveNpcLook } from './npc_look.js';
import { MAP_IDS, whereFr } from './wr_tale.js';
import { densNear, bitOf, MAPQ } from './wr_maps.js';
import { walkPath, aimOf, homeOf } from './wr_roads.js';
import { writeDoc, giveDoc } from './wr_store.js';
import { atlasOf, atelierNear, blanksOf, discover } from './atlas.js';
import { spotById } from './wild_spots.js';
import { report } from './mapper.js';
import { sellAlong } from './map_trade.js';
import { traitsOf } from './hero_traits.js';
import { outfitNpc } from './outfit.js';
import { farStep } from './mind_go.js'; import { realX } from './fold.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const AV = Object.freeze({ homes: Object.freeze(['brumeval', 'saules', 'rochefer', 'havre', 'relais']), rest: 2, from: 6, to: 20, look: 14, notes: 8, stay: 45, far: 40, budget: 900, wild: 2, desk: 900, near: 8, heir: 4 }); // wild : blancs par voyage ; near : il touche au but même si la dernière case est prise ; heir : jours avant qu'un autre prenne la route
const DEEP = -1024, cheb = (x, y, u, v) => Math.max(Math.abs(x - u), Math.abs(y - v));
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

const deskOf = (s, id) => (id >= AV.desk && id < 1000 ? atlasOf(s).c[id - AV.desk] : null);
// Où est le but id : [x, y, à combien de cases on s'arrête], ou null.
function goalAt(s, id) {
  if (id >= 1000) { const p = spotById(s, id); return p && [p.x, p.y, p.r + 1]; }
  const c = deskOf(s, id), w = c && c.i >= 0 && s.ext[c.i] && s.ext[c.i].work; if (c) return w ? [Math.round(w[0]), Math.round(w[1]), 1] : null;
  const p = placeById(id), a = aimOf(id); return a && [a[0], a[1], p && p.kind === 'bandit' ? 14 : 2];
}
// Choix du voyage : ce qu'il n'a jamais vu et les blancs du livre de son cartographe (deux au plus, qu'aucun autre ne vise), du plus proche au
// plus lointain, sans dépasser une longue journée de marche ; les repaires de brigands se regardent de loin. S'il a tout vu, il refait le tour
// d'un lieu pour relever les tanières. Il passe à l'atelier avant de rentrer.
function plan(s, A) {
  if (!start(s, A, getNpc(s, s.playerIdx, P))) return; const out = [], H = placeById(A.h), c = H && atelierNear(s, H.x, H.y); let x = A.sx, y = A.sy, spent = 0, wild = 0;
  const taken = new Set(avOf(s).flatMap((B) => (B !== A && B.st ? B.tg : []))), mine = new Set((A.g || []).map((k) => (atlasOf(s).d[k] || [])[0]));
  const todo = MAP_IDS.filter((id) => !((A.m >>> MAP_IDS.indexOf(id)) & 1) && placeById(id)).concat(c ? blanksOf(s, c, x, y, AV.budget / 4).filter((p) => !taken.has(p.id) && !mine.has(p.id)).slice(0, 12).map((p) => p.id) : []);
  const far = (id) => { const p = goalAt(s, id); return p ? Math.hypot(p[0] - x, p[1] - y) : 1e9; };
  while (out.length < 3 && todo.length) {
    todo.sort((a, b) => far(a) - far(b));
    const id = todo.shift(), d = far(id) * 1.3; if (id >= 1000 && wild >= AV.wild) continue;
    if (spent + d > AV.budget && out.length) break;
    if (id >= 1000) wild++; const p = goalAt(s, id); out.push(id); spent += d; x = p[0]; y = p[1];
  }
  if (!out.length) out.push(MAP_IDS[(hash2D(A.i, s.day, s.seed) >>> 0) % MAP_IDS.length]);
  A.tg = c ? [...out, AV.desk + atlasOf(s).c.indexOf(c), A.h] : [...out, A.h]; A.ti = 0; A.st = 1; A.n++;
  const p = goalAt(s, out[0]); note(s, A, 7, out[0] < AV.desk ? out[0] : -1, p ? p[0] : 0, p ? p[1] : 0, 0);
}
function leg(s, A) { // cases de l'étape en cours (mémoire de passage, recalculée au chargement)
  const T = transientOf(s), c = T.avp || (T.avp = new Map()), key = A.n * 64 + A.ti, hit = c.get(A.i);
  if (hit && hit.key === key) return hit.p;
  const g = goalAt(s, A.tg[A.ti]), path = g ? walkPath(A.sx | 0, A.sy | 0, g[0], g[1], g[2]) : [];
  c.set(A.i, { key, p: path }); return path;
}
// Il part, ou repart, d'où il est : une vraie case du jour (d'un étage, celle d'en dessous ; du fond d'un égout ou d'une mine, il remonte d'abord,
// et attend si le héros le verrait disparaître). Sans cela sa route filait sous terre, tout droit dans la roche.
function start(s, A, hero) {
  let me = getNpc(s, A.i, N); if (me.gridX < DEEP) { if (!farStep.rise || cheb(me.gridX, me.gridY, hero.gridX, hero.gridY) < AV.far) return false; farStep.rise(s, A.i, me); me = getNpc(s, A.i, N); }
  A.sx = realX(me.gridX); A.sy = me.gridY; A.k = 0; A.b = 0; const T = transientOf(s); if (T.avp) T.avp.delete(A.i); return true;
}
function astray(s, A, path, me) { // plus sur sa route : congédié par le héros, revenu des égouts, ou parti d'en bas dans une partie d'avant
  if (me.gridX < DEEP || A.sx < DEEP || realX(A.sx) !== A.sx) return true; const j = Math.min(A.k, path.length / 2) * 2 - 2, on = j >= 0;
  return cheb(realX(me.gridX), me.gridY, on ? path[j] : A.sx, on ? path[j + 1] : A.sy) > AV.near;
}
function note(s, A, code, p, x, y, n) { A.j.push(s.day, code, p, x, y, n); while (A.j.length > AV.notes * 6) A.j.splice(0, 6); }

// Une minute de voyage (clk : 0 rien, 1 minute, 2 jour). Un pas par minute, de jour ; il attend qui lui barre la route près du héros. La relève : stepExplorers.day.
export function stepExplorers(s, clk) {
  if (!clk) return 0;
  const L = avOf(s), hour = (s.minute / 60) | 0; let moved = 0;
  for (let a = L.length - 1; a >= 0; a--) {
    const A = L[a]; if (!alive(s, A)) { lost(s, A); L.splice(a, 1); continue; }
    const e = s.ext[A.i]; if (e.jl !== undefined) continue; if (e.follow) { e.go = 0; continue; } // engagé par le héros : il voyage avec lui
    if (e.dn || e.ugq) { e.go = 0; continue; } // en bas, caché ou chargé de contrebande (drain_crew.js) : il reprendra sa route au jour
    if (A.st === 0) { e.go = 0; if (s.day >= A.nx && hour >= 7 && hour < 12) plan(s, A); continue; }
    e.go = 1; if (e.lg) continue; // il dort à l'auberge (inn_stay.js)
    if (hour < AV.from || hour >= AV.to || s.combat) continue;
    if (A.w && s.day * 1440 + s.minute < A.w) continue;
    const hero = getNpc(s, s.playerIdx, P); let path = leg(s, A), me = getNpc(s, A.i, N);
    if (astray(s, A, path, me)) { if (!start(s, A, hero)) continue; path = leg(s, A); me = getNpc(s, A.i, N); }
    if (A.k * 2 >= path.length) { arrive(s, A); continue; }
    const x = path[A.k * 2], y = path[A.k * 2 + 1], near = Math.max(Math.abs(hero.gridX - x), Math.abs(hero.gridY - y)) < AV.far;
    const C = s.wt && s.wt.cartAt; // une charrette sur le chemin se voit même loin du héros
    if ((near && s.blocked && s.blocked(x, y, A.i)) || (C && C.has(x * 4096 + y))) { // quelqu'un ou quelque chose sur la route : il attend, puis contourne (plus loin sur sa route)
      if ((A.b = (A.b | 0) + 1) < 6) continue;
      let j = A.k + 1; while (j < A.k + 8 && j * 2 < path.length && s.blocked(path[j * 2], path[j * 2 + 1], A.i)) j++;
      if (path.length - A.k * 2 <= AV.near * 2) { A.b = 0; arrive(s, A); continue; } // le but est là, sa case est prise (rocher, tente, arbre) : il y est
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
  const id = A.tg[A.ti], p = id < AV.desk ? placeById(id) : null, home = A.ti === A.tg.length - 1, c = deskOf(s, id);
  if (id >= 1000) { // un lieu sauvage : il le relève, et le nomme s'il est le premier
    const f = discover(s, A.i, id); if (f) { const G = A.g || (A.g = []); if (!G.includes(f.x)) G.push(f.x); if (G.length > AV.notes * 2) G.shift(); note(s, A, 6, f.x, 0, 0, f.fresh ? 1 : 0); }
  } else if (c && c.i < 0) A.b = 0; // le cartographe est mort : l'éclaireur repassera, ses trouvailles en tête
  else if (c) { c.m = (c.m | A.m) >>> 0; for (let j = 0; j + 2 < A.dg.length; j += 3) if (!c.dg.some((v, q) => q % 3 === 0 && Math.abs(v - A.dg[j]) + Math.abs(c.dg[q + 1] - A.dg[j + 1]) < 10)) c.dg.push(A.dg[j], A.dg[j + 1], A.dg[j + 2]); c.dg.splice(0, Math.max(0, c.dg.length - MAPQ.dangers * 6)); sellAlong.report(s, A.i, c, report(s, A.i, c)); } // à l'atelier : ses lieux, ses dangers, payés
  else {
    A.m = (A.m | bitOf(id)) >>> 0;
    if (p && p.kind === 'bandit') { look(s, A, p.x, p.y); if (!A.dg.some((v, j) => j % 3 === 0 && Math.abs(v - p.x) < 6)) { A.dg.push(Math.round(p.x), Math.round(p.y), 9); note(s, A, 2, 0, Math.round(p.x), Math.round(p.y), 4); } }
    else note(s, A, home ? 5 : id >= 100 ? 4 : 0, id, 0, 0, 0);
    if (id < 100) sellAlong(s, A.i, id); // de passage dans un bourg : il y vend les cartes qu'on lui a confiées
  }
  if (home) { A.st = 0; A.nx = s.day + AV.rest + ((hash2D(A.i, s.day, 9) >>> 0) % 3); if (A.n % 2 === 0 && A.q < 3) A.q++; s.ext[A.i].go = 0; return; }
  const me = getNpc(s, A.i, N); A.ti++; A.k = 0; A.b = 0; A.sx = me.gridX; A.sy = me.gridY; A.w = s.day * 1440 + s.minute + AV.stay;
}
function lost(s, A) { // mort en route : journal et carte restent sur le corps si le héros est assez près pour le fouiller
  if (!(A.i >= 0 && A.i < s.npcCount) || getNpc(s, A.i, N).entityId !== A.e) return;
  const me = getNpc(s, A.i, N), hero = getNpc(s, s.playerIdx, P); if (Math.max(Math.abs(me.gridX - hero.gridX), Math.abs(me.gridY - hero.gridY)) > AV.far * 2) return;
  for (const d of explorerDocs(s, A.i, A)) { const r = writeDoc(s, d.k, A.i, d.f, { t: d.t, r: deriveNpcLook.sexOf(me, s.ext[A.i]) === 1 ? 'éclaireuse' : 'éclaireur', q: d.q, g: d.g }); if (r) giveDoc(s, r, A.i); }
}
// Un éclaireur mort n'est pas remplacé le lendemain : un jour, un jeune du pays, curieux et sans attache, prend la route à son tour.
function heir(s) {
  const L = avOf(s), towns = AV.homes.map(homeOf).filter((t) => t && t.id < 100); if (L.length >= AV.homes.length || !towns.length || (hash2D(s.day, 0x5c0, s.seed) >>> 0) % AV.heir || L.some((A) => !A.n && A.nx === s.day + 1)) return -1; // un seul par matin : la geôle fait passer plusieurs jours d'un coup
  const t = towns.sort((a, b) => L.filter((A) => A.h === a.id).length - L.filter((A) => A.h === b.id).length || a.id - b.id)[0]; let best = -1, bw = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.town !== t.id || e.site !== undefined || e.follow || e.unit !== undefined || e.jt || e.mj || e.mp || e.av || e.atel || i === s.playerIdx || (e.children && e.children.length) || (e.age | 0) > 40) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.BEAST | FL.HOSTILE | FL.EMPLOYEE | FL.PRISON) || (n.ageLife & 7) < 3 || !/^(farmer|hunter)$/.test(npcRole(n, e))) continue;
    const k = traitsOf(s, i).temper.k, w = 10 + ((hash2D(i, 0x5c1, s.seed) >>> 0) % 10) + (k === 'curious' ? 20 : 0) + (k === 'dreamy' ? 8 : 0) - (e.spouse !== undefined ? 8 : 0); if (w > bw) { bw = w; best = i; }
  }
  if (best < 0) return -1;
  const e = s.ext[best], n = getNpc(s, best, N); Object.assign(e, { job: 'scout', av: 1, inv: Object.assign(e.inv || {}, { paper: 3, charcoal: 2 }) }); if (s.rt) s.rt[best] = null; outfitNpc(s, best);
  L.push({ i: best, e: n.entityId, h: t.id, m: bitOf(t.id), dg: [], j: [], tg: [], ti: 0, k: 0, st: 0, nx: s.day + 1, q: 0, n: 0 });
  s.events.push({ t: 'scout_new', idx: best, town: t.id, tick: s.tick }); return best;
}

// Ce que l'éclaireur a écrit : son journal de route et sa carte.
export function explorerDocs(s, i, A = entry(s, i)) {
  if (!A) return [];
  let b = 0; for (let v = A.m; v; v >>>= 1) b += v & 1;
  return [{ k: 'jrn', f: [1, A.h, ...A.j], t: A.h, title: 'Journal de route', price: 8 }, { k: 'map', f: [A.m, ...A.dg], g: (A.g || []).slice(), q: A.q, t: A.h, title: `Carte de ${b + (A.g || []).length} lieux`, price: Math.max(2, Math.round((b + (A.g || []).length) * (1 + A.q) / 2)) }];
}
// Où en est-il ? { st 0 chez lui / 1 en route, to (lieu visé), say (ce but en mots), last [jour, code, lieu, x, y, n], trips }
function aimSay(s, id) { const c = deskOf(s, id), p = id >= 1000 && spotById(s, id); return c ? `le cartographe ${placeName.of(c.t)}` : p ? `ce qu'il y a ${whereFr(p.x, p.y)} : sur la carte, c'est un blanc` : placeName(id); }
export function explorerState(s, i) { const A = entry(s, i); return A ? { say: A.st ? aimSay(s, A.tg[A.ti]) : '', st: A.st, to: A.st ? A.tg[A.ti] : -1, home: A.h, last: A.j.slice(-6), trips: A.n, q: A.q, nx: A.nx } : null; }
stepExplorers.day = heir; // chaque jour nouveau (writings.stepWritings.day, appelé par sim_core.simDay)
