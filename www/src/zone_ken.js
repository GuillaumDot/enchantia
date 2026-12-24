// www/src/zone_ken.js — Ce que le héros SAIT des pays, et rien de plus (pur, 0 DOM/Three/aléa). Trois façons d'apprendre : voir (il y est passé),
// entendre (une nouvelle sorte 'zfact' qu'on lui a racontée, ou 'zone' [0, z, état], celle des habitants : tidings.js), lire (un panneau, boards.js). La carte et la fiche ne lisent que ceci,
// jamais l'état vrai du monde : un foyer rasé hier au bout de l'île reste « actif » sur sa carte tant que personne ne le lui a dit.
//   s.w.zs = { u,          un bit par sous-zone où il a mis le pied (rang : zoneGraph.node)
//     z: [5 × 0 | [état, jour où il l'a su, moyen (rang de HOW), jour où ça a commencé, d'après ce qu'il sait]]
//     f: { case: [zone, état FOYER, jour, moyen, genre LAIR] }      b: { ouvrage: [état 0 rompu … 100, jour, moyen] } (rompus ou abîmés seulement)
//     k: { bourg: [jour, réserves : pain, grain, viande, bois, fer] } (les prix du même jour sont dans s.w.mk, world_tick.note)
//     m: [10 × 0 | [bêtes, faune]] vues par pays (5 zones, 5 anneaux), bits des listes du bestiaire ; bit 12 des bêtes : des hommes en armes
//     w: [5 × 0 | [souillure de l'eau, cendres, jour]]              p: { bourg: [jour, [[titre, prime, qui paie] × 3]] } (4 panneaux au plus) }
//   installKen(s)  écoutes et crochets        stepKen(s, clk)  une fois par minute de jeu : ses yeux, ses oreilles, l'annonce d'entrée
//   kenOf(s)       ce qu'il sait (vide et sans effet tant qu'il ne sait rien)   kenOf.key / kenOf.cell : case <-> clé
// Annonce : événement { t: 'zone', k: 'enter', z, sub, pv, big, first, st } ; jamais à l'ouverture, jamais en combat, deux minutes dans le nouveau
// pays avant de parler, et pas deux fois le même en moins de KEN.AGAIN minutes sauf si son état a changé : longer une frontière ne redit rien (celle des
// pays a déjà son hystérésis, zoneGraph.stamp ; entre deux sous-zones, ces deux règles suffisent).
// Changements dont il est témoin : événement { t: 'zone', k: 'turn', w (ZW), z, st, kind, x, y }. Les autres naissent en nouvelles là où des gens
// l'ont vu (KEN.TELL : ce que ce module raconte ; 0 : se taire ; un état déjà raconté sous la sorte 'zone' ne l'est pas deux fois).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { worldOf } from './climate.js';
import { surfX } from './under.js';
import { revealFog, updateFieldGuide } from './explore.js';
import { fleuveAt } from './fleuve.js';
import { SUB } from './zone_canon.js';
import { zoneGraph, poleOf, subZoneAt } from './zone_graph.js';
import { zoneState, zoneInfo, foyersOf, reachOf, znOf, FOYER } from './zone_state.js';
import { HOW, heroNews, birth, placeNear, tidOf } from './tidings.js';
import { bornAt } from './tid_born.js';
import { marketReport } from './economy.js';
import { heroReads } from './boards.js';
import { ZW } from './zone_words.js';

export const KEN = { DAY: 24, NIGHT: 12, BEAST: 14, STAY: 2, AGAIN: 240, BOARDS: 4, TELL: { state: 1, foyer: 1, bridge: 1 } }; // vue (cases) d'un foyer ou d'un pont de jour, de nuit ; d'une bête ; minutes
const FL = MATH_CAPS.FLAGS, N = {}, RV = {}, MEN = 1 << 12, H = Object.fromEntries(HOW.map((k, i) => [k, i]));
const NIL = Object.freeze({ u: 0, z: [0, 0, 0, 0, 0], f: {}, b: {}, k: {}, m: new Array(10).fill(0), w: [0, 0, 0, 0, 0], p: {} });
const key = (x, y) => Math.round(x) * 4096 + Math.round(y), cell = (k) => { const x = Math.round(k / 4096); return [x, k - x * 4096]; };

export function kenOf(s) { return (s.w && s.w.zs) || NIL; }
kenOf.key = key; kenOf.cell = cell; kenOf.MEN = MEN;
const own = (s) => { const W = worldOf(s); return W.zs || (W.zs = JSON.parse(JSON.stringify(NIL))); };

const LIVE = new WeakMap(); // hors sauvegarde : où il était, ce qu'on vient de lui annoncer, la dernière photo des pays
const liveOf = (s) => { let o = LIVE.get(s); if (!o) LIVE.set(s, o = { at: 0, cand: 0, n: 0, said: new Map(), top: -1, zs: null, h: -1, snap: null }); return o; };

export function installKen(s) {
  own(s); heroReads.more = read;
  return s.w.zs;
}

export function stepKen(s, clk = 1) {
  if (!clk || s.playerIdx < 0 || !s.w || !s.w.zn) return 0;
  const K = own(s), o = liveOf(s), p = surfX.of(getNpc(s, s.playerIdx, N)), c = s.dv.getUint16(s.playerIdx * 64 + 8, true), z = c & 255, sub = c >> 8, pv = sub & SUB.PVP ? 1 : 0, k = sub & 7;
  if (!(z >= 1 && z <= 5) || !(k >= 1 && k <= 4) || (pv && k < SUB.LOOT)) return 0;
  const x = p.gridX, y = p.gridY, hr = s.minute / 60, dark = hr < 5 || hr >= 21, hour = s.day * 24 + Math.floor(hr);
  if (o.zs !== K) { o.zs = K; o.top = -1; }
  if (hour !== o.h) { o.h = hour; tell(s, o, z, pv, x, y); } // avant de regarder : ce qui a changé sous ses yeux, il le voit de lui-même
  const first = !((K.u >>> zoneGraph.node(z, k, pv)) & 1), fresh = !KS(K, z, pv);
  enter(s, o, c, z, sub, k, pv, first, fresh); K.u |= 1 << zoneGraph.node(z, k, pv);
  if (!pv) { const i = zoneInfo(s, z); K.z[z - 1] = [i.st, s.day, H.seen, s.day - i.days]; water(s, K, z, x, y); }
  sights(s, K, x, y, dark ? KEN.NIGHT : KEN.DAY); beasts(s, K, pv ? z + 4 : z - 1, x, y, dark ? KEN.BEAST >> 1 : KEN.BEAST);
  const mk = s.w.mk; if (mk && !pv) { const t = placeNear(x, y, 1), M = t >= 0 && mk[t] && mk[t][0] === s.day ? marketReport(s, t) : null; if (M) K.k[t] = [s.day, ...M.rows.map((r) => r.stock)]; }
  const T = tidOf(s).h; if (T.length && T[0][0] !== o.top) { o.top = T[0][0]; hear(s, K); }
  return 1;
}
const KS = (K, z, pv) => { for (let k = pv ? SUB.LOOT : SUB.FARM; k <= SUB.MOBS; k++) if ((K.u >>> zoneGraph.node(z, k, pv)) & 1) return true; return false; }; // déjà venu dans ce pays, quelle que soit la sous-zone

// --- L'annonce
function enter(s, o, c, z, sub, k, pv, first, fresh) {
  if (!o.at) { o.at = c; return; } // la partie s'ouvre : il sait où il est
  if (c === o.at) { o.cand = 0; return; }
  if (c !== o.cand) { o.cand = c; o.n = 0; o.first = first; o.fresh = fresh; } if (++o.n < KEN.STAY || s.combat) return;
  const was = o.at, big = (was & 255) !== z || (was >> 15) !== pv, st = pv ? -1 : zoneState(s, z), now = s.day * 1440 + s.minute, id = big ? 'z' + z + pv : 'n' + zoneGraph.node(z, k, pv), L = o.said.get(id);
  o.at = c; o.cand = 0; if (big) o.said.set('n' + zoneGraph.node(z, k, pv), [now, st]); // « Marais Brumeux » dit assez où il est : la sous-zone d'arrivée se tait
  if (L && now - L[0] < KEN.AGAIN && (L[1] === st || !big)) { L[0] = now; return; }
  o.said.set(id, [now, st]); znOf.tell(s, 'enter', z, { sub, pv, big, first: big ? o.fresh : o.first, st });
}

// --- Ses yeux
function sights(s, K, x, y, R) {
  const near = (a, b) => { const dx = a - x, dy = b - y; return dx * dx + dy * dy <= R * R; };
  for (const f of foyersOf(s)) { if (!near(f.x, f.y) || !revealFog.isRevealed(s, f.x, f.y)) continue; const k = key(f.x, f.y); if (f.st !== FOYER.GONE || K.f[k]) K.f[k] = [f.z, f.st, s.day, H.seen, f.kind]; }
  const br = s.w.zn.a.br;
  for (const k in br) { const [a, b] = cell(+k); if (near(a, b)) { if (br[k][0] < 100) K.b[k] = [br[k][0], s.day, H.seen]; else delete K.b[k]; } }
  for (const k in K.b) if (!br[k]) { const [a, b] = cell(+k); if (near(a, b)) delete K.b[k]; } // refait : il n'y a plus rien à en dire
}
function beasts(s, K, i, x, y, R) {
  const dv = s.dv; let a = 0, b = 0;
  for (let j = 0; j < s.npcCount; j++) {
    const o = j * 64; if (Math.abs(dv.getInt16(o + 4, true) - x) > R || Math.abs(dv.getInt16(o + 6, true) - y) > R || j === s.playerIdx) continue;
    const n = getNpc(s, j, N), e = s.ext[j]; if (!(n.bitFlags & FL.ALIVE) || (e && (e.follow || e.tame))) continue;
    if (n.bitFlags & FL.BEAST) { const g = updateFieldGuide.of(s, j); if (g) { const q = 1 << updateFieldGuide.lists[g[0]].indexOf(g[1]); if (g[0] === 'beast') a |= q; else b |= q; } } else if (n.bitFlags & FL.HOSTILE) a |= MEN;
  }
  if (a | b) { const m = K.m[i] || (K.m[i] = [0, 0]); m[0] |= a; m[1] |= b; }
}
function water(s, K, z, x, y) { // l'eau se juge au bord du Fleuve, la cendre partout où l'on respire
  const f = fleuveAt((s.grid ? s.grid.seed : s.seed) >>> 0, x, y, RV), ash = s.w.zn.a.ws[z - 1] | 0, old = K.w[z - 1], foul = f.d < f.w + 6 ? reachOf(s, f.k).foul : old ? old[0] : -1;
  if (foul >= 0 || ash > 0 || old) K.w[z - 1] = [foul, ash, s.day];
}

// --- Ses oreilles : ce qu'on lui a raconté, s'il n'en sait pas de plus frais
const said = (t) => t.k === 'zone' && t.a[0] === 0; // LINK zone_say.zoneBorn : l'état d'un pays que les habitants racontent
function hear(s, K) {
  for (const { t, how } of heroNews(s)) {
    if (t.k !== 'zfact' && !said(t)) continue; const [z, w, v, k, kind] = said(t) ? [t.a[1], ZW.STATE, t.a[2]] : t.a, by = H[how] ?? 1, newer = (o) => !o || t.d > o[w === ZW.FOYER ? 2 : 1];
    if (w === ZW.STATE && newer(K.z[z - 1])) K.z[z - 1] = [v, t.d, by, t.d];
    else if (w === ZW.FOYER && newer(K.f[k])) K.f[k] = [z, v, t.d, by, kind | 0];
    else if (w === ZW.BRIDGE && newer(K.b[k])) { if (v < 100) K.b[k] = [v, t.d, by]; else delete K.b[k]; }
  }
}
function read(s, place, B) { // les primes du panneau qu'il vient de lire
  const P = own(s).p; if (!B.bounties.length) { delete P[place]; return; } // plus rien d'affiché : ce qu'il en savait est périmé
  P[place] = [s.day, B.bounties.slice(0, 3).map((b) => [b.ti, b.rw, b.pay])];
  const L = Object.keys(P); if (L.length > KEN.BOARDS) delete P[L.sort((a, b) => P[a][0] - P[b][0])[0]];
}

// --- Ce qui change dans les pays se raconte : une fois l'heure, la différence avec la photo d'avant naît là où des gens l'ont vue
function tell(s, o, hz, pv, hx, hy) {
  const Z = s.w.zn, S = { z: Z.z.map((r) => r[0]), f: new Map(foyersOf(s).map((f) => [key(f.x, f.y), f])), b: new Map(Object.keys(Z.a.br).map((k) => [+k, Z.a.br[k][0] > 0 ? 100 : 0])) }, A = o.snap; o.snap = S; if (!A) return;
  const near = (x, y) => Math.hypot(x - hx, y - hy) <= KEN.DAY, turn = (w, z, st, q) => znOf.tell(s, 'turn', z, { w, st, ...q });
  S.z.forEach((st, i) => { const z = i + 1; if (st === A.z[i]) return; const p = poleOf(z, SUB.TROC); // les gens du marché le vivent
    if (KEN.TELL.state && !tidOf(s).L.some((t) => said(t) && t.a[1] === z && t.a[2] === st && s.day - t.d < 2)) birth(s, 'zfact', { at: placeNear(p.x, p.y), x: p.x, y: p.y, lv: 1, a: [z, ZW.STATE, st], u: `z:${z}:${s.day}:${st}` }); if (z === hz && !pv) turn(ZW.STATE, z, st); });
  for (const [k, f] of S.f) { const a = A.f.get(k), was = a ? a.st : FOYER.GONE; if (was === f.st || (f.st === FOYER.WEAK && was === FOYER.REBUILD)) continue; const q = { kind: f.kind, x: f.x, y: f.y };
    if (KEN.TELL.foyer) bornAt(s, 'zfact', f.x, f.y, { lv: f.st === FOYER.GONE || f.st === FOYER.LIVE ? 1 : 0, a: [f.z, ZW.FOYER, f.st, k, f.kind], u: `f:${k}:${s.day}:${f.st}` }); if (near(f.x, f.y)) turn(ZW.FOYER, f.z, f.st, q); }
  for (const k of new Set([...S.b.keys(), ...A.b.keys()])) { const v = S.b.get(k) ?? 100; if (v === (A.b.get(k) ?? 100)) continue; const [x, y] = cell(k), z = subZoneAt.both((s.grid ? s.grid.seed : s.seed) >>> 0, x, y, 0) & 255;
    if (KEN.TELL.bridge) bornAt(s, 'zfact', x, y, { lv: 1, a: [z, ZW.BRIDGE, v, k], u: `b:${k}:${s.day}:${v}` }); if (near(x, y)) turn(ZW.BRIDGE, z, v, { x, y }); }
}
