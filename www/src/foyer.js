// www/src/foyer.js — Les foyers d'une zone (pur, 0 DOM/Three ; aléa : hachage) : repaire, tanière, ruine hantée, cimetière, marécage du tracé
// (zone_graph : lairs), chacun tenu par un vrai groupe du registre des causes (s.w.cz : bande, meute, ours, goules…) ou par les morts de sa ruine.
// Cycle : Actif → Affaibli (la moitié des têtes est tombée, ou le trésor vient d'être pillé : les survivants se regroupent et se tiennent cois)
// → Actif s'ils tiennent, sinon Détruit (plus personne : son trésor reste sur place) → En reconstruction, quand un vrai groupe s'y installe
// (une bande sans gîte des environs, ou l'essaim d'un foyer trop plein : personne n'apparaît de rien) → Actif. Plus long en zone haute.
// Chaque espèce dans sa zone (zone_lairs.MINZ) ; un pays pacifié (zone_law : leave) n'attire plus personne. Le nomade campe et le golem garde : ni l'un ni l'autre ne tient un foyer.
//   peopleFoyers(s, G, Z)      monde neuf : chaque foyer reçoit le groupe qui vit là ; une tanière sauvage sans bête en reçoit une
//   stepFoyers(s, Z, t, I)     chaque heure (vécue ou rattrapée)      weaken(s, i, why, t)  un raid, un pillage l'affaiblit
//   holderOf(s, i) -> { g, r, n } le groupe qui le tient (n : têtes, ou morts sans repos)   foyerName(s, i)
import { MATH_CAPS } from './data_world.js';
import { registry, recOf, groupsOf, note } from './causes.js';
import { roadNear, gameNear, settled, forage } from './habitat.js';
import { bring, relocate, inView } from './cause_acts.js';
import { settle } from './fauna_seed.js';
import { LAIR } from './zone_poles.js';
import { zoneGraph } from './zone_graph.js';
import { FI, FOYER, znOf } from './zone_state.js';
import { loopOf, homeOf, heroTook } from './zone_ledger.js';
import { MINZ, wildOk, denOk } from './zone_lairs.js';
import { lawOf } from './zone_law.js';
import { raider, orphan, takeOver, deadOf, tallyHoard, tendHoard, unload } from './foyer_loot.js';

const FL = MATH_CAPS.FLAGS, CALM = { herd: 1, camp: 1, hermit: 1, fox: 1, gang: 1, nomad: 1, golem: 1 };
const EASY = [[], ['band'], ['lynx'], ['band'], [], []]; // au pays de départ (zone 1) : ni goule au cimetière, ni meute ; tout au plus trois brigands sur la route
const GUEST = [[], ['band', 'hold'], ['pack', 'bear', 'apex', 'lynx'], ['ghoul', 'band', 'pack', 'vampire', 'circle'], ['ghoul', 'vampire'], ['ghoul', 'apex', 'lynx']]; // qui vit volontiers dans chaque genre de lieu (LAIR)
// link : cases où un groupe tient ce lieu pour son repaire ; near : il y gîte ; gone : il l'a quitté ; weak, rest, build : jours affaibli, déserté, réinstallé,
// par zone ; free, reach : d'où vient une bande sans gîte, un essaim ; crowd : têtes d'un groupe trop plein ; seek : heure où l'on s'installe.
export const FOY = Object.freeze({ link: 45, near: 12, gone: 70, weak: [2, 3, 4, 5, 6], rest: [6, 4, 5, 7, 9], build: [1, 1, 2, 2, 3], free: 90, reach: 220, crowd: Object.freeze({ band: 5, hold: 9, pack: 5, ghoul: 3, bear: 3 }), seek: 5 });
const guests = (F) => (F[FI.Z] === 1 ? EASY : GUEST)[F[FI.KIND]];
const dist = (F, g) => Math.hypot(F[FI.X] - g.x, F[FI.Y] - g.y), busy = (s, gid) => Object.values(loopOf(s).o).some((o) => o[0] === gid);

let NAMES = null;
export function foyerName(s, i) { const G = zoneGraph.of(s); if (!NAMES || NAMES.G !== G) NAMES = { G, l: G.zones.flatMap((q) => q.lairs.map((l) => l.name)) }; return NAMES.l[i] || 'le repaire'; }

export function holderOf(s, i, I = groupsOf(s)) {
  const F = s.w.zn.f[i], g = F[FI.GRP] >= 0 ? I.G.get(F[FI.GRP]) || null : null;
  return g ? { g, r: recOf(s, g.id), n: g.n } : { g: null, r: null, n: F[FI.GRP] < 0 ? deadOf(s, F)[0] : 0 };
}

// Les groupes sans foyer prennent celui près duquel ils gîtent (le plus proche d'abord) ; only : rangs des foyers à pourvoir.
function claim(s, Z, I, only, reach) {
  const R = registry(s).g, L = [];
  for (const g of I.G.values()) { const r = R[g.id]; if (!r || !g.n || CALM[r.k] || homeOf(s, g.id) >= 0) continue; for (const i of only) { const F = Z.f[i], d = dist(F, g); if (d <= FOY.near || (d <= reach && guests(F).includes(r.k))) L.push([d, i, g.id, g.n]); } }
  const out = []; L.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (const [, i, id, n] of L) if (Z.f[i][FI.GRP] < 0 && homeOf(s, id) < 0) { takeOver(s, i, id); loopOf(s).f[i].n = n; out.push(i); }
  return out;
}

// Une tanière sauvage loin de tout n'est pas vide au premier jour : des loups là où il y a du gibier (deux bêtes par gueule, celles des voisins
// comptées), sinon un ours ; des goules dans un marais.
const mouths = (I, x, y) => { let k = 0; for (const g of I.G.values()) if ((g.sp === 'wolf' || g.sp === 'bear') && Math.hypot(g.x - x, g.y - y) < 90) k += g.n; return k; };
function people(s, i, F, I) {
  const z = F[FI.Z], x = F[FI.X], y = F[FI.Y]; if (z < 2 || deadOf(s, F)[0] || settled(x, y) || inView(s, x, y)) return;
  if (F[FI.KIND] === LAIR.BOG || F[FI.KIND] === LAIR.GRAVE) { if (z >= 3) settle(s, 'ghoul', { x, y }, 2); return; }
  if (F[FI.KIND] !== LAIR.CAVE) return;
  const room = Math.floor(gameNear(I, x, y, 60, -1).n / 2) - mouths(I, x, y), wolf = z < MINZ.bear || room >= 2; if (room < 1 && (wolf || forage(s.seed, x, y) < 0.5)) return; // ni gibier ni baies : la grotte reste vide, une bête que la faim déplace la trouvera
  const C = registry(s), id = C.n++, ids = [];
  for (let m = 0; m < (wolf ? Math.max(3, Math.min(4, room)) : z > 3 && room > 1 ? 2 : 1); m++) { const j = bring(s, x, y, { faction: 3, bitFlags: FL.BEAST, beastVar: wolf ? 0 : 2, stage: 1, hunger: 70 }, { den: [x, y], home: [x, y], grp: id, lead: ids.length ? ids[0] : -1 }); if (j >= 0) ids.push(j); }
  if (ids.length) C.g[id] = { k: wolf ? 'pack' : 'bear', st: wolf ? 'hunt' : 'forage', d: s.day, p: [x, y] }; else C.n--;
}
export function peopleFoyers(s, G, Z) {
  const Q = loopOf(s), fresh = !Z.f.length;
  if (fresh) for (const q of G.zones) for (const l of q.lairs) Z.f.push([q.z, l.kind, FOYER.GONE, 0, s.day, -1, 0, 0, 0, l.x, l.y]);
  Z.f.forEach((F, i) => { if (!Q.f[i]) Q.f[i] = { n: 0, from: -1, l: {}, it: {} }; });
  if (!fresh) return;
  const all = Z.f.map((_, i) => i); claim(s, Z, groupsOf(s, true), all, FOY.link);
  Z.f.forEach((F, i) => { if (F[FI.GRP] < 0) people(s, i, F, groupsOf(s)); });
  s.czi = null; const I = groupsOf(s, true); claim(s, Z, I, all, FOY.near);
  Z.f.forEach((F, i) => { const H = holderOf(s, i, I); F[FI.ST] = H.n ? FOYER.LIVE : FOYER.GONE; Q.f[i].n = H.n; tallyHoard(s, i); });
}

function turn(s, i, st, due, why) {
  const F = s.w.zn.f[i], was = F[FI.ST]; F[FI.ST] = st; F[FI.DUE] = due;
  const by = st === FOYER.GONE && heroTook(s, i, s.w.zn.h) ? { by: s.playerIdx } : {}; // vidé par le héros : son empreinte sur le pays (zone_mood.js)
  znOf.tell(s, 'foyer', F[FI.Z], { i, st, was, why, grp: F[FI.GRP], x: F[FI.X], y: F[FI.Y], ...by });
}
export function weaken(s, i, why, t) { // les survivants se regroupent au gîte et ne sortent plus de quelques jours
  const F = s.w.zn.f[i], H = holderOf(s, i), due = t.d + FOY.weak[F[FI.Z] - 1]; if (F[FI.ST] === FOYER.GONE) return;
  if (H.r) H.r.lay = due; loopOf(s).f[i].n = H.n;
  if (H.g && !H.g.near && !inView(s, H.g.x, H.g.y)) relocate(s, H.g.ids, H.g.x, H.g.y, raider(H.r));
  if (F[FI.ST] !== FOYER.WEAK) turn(s, i, FOYER.WEAK, due, why); else F[FI.DUE] = due;
}
function fall(s, i, t, why) { const F = s.w.zn.f[i]; orphan(s, i, why !== 'left'); turn(s, i, FOYER.GONE, t.d + FOY.rest[F[FI.Z] - 1], why); loopOf(s).f[i].n = 0; }

// La moitié des adultes d'un groupe trop plein part (jamais le chef ni son lieutenant) : une vraie fiche, un tiers des vivres et de la bourse.
function swarm(s, g, r, F) {
  const go = g.ids.filter((j) => j !== g.lead && j !== r.lt && !(s.ext[j] && s.ext[j].cub !== undefined && s.day - s.ext[j].cub < 5)).slice(0, Math.max(1, g.n >> 1)); if (!go.length) return -1;
  const at = [F[FI.X], F[FI.Y]]; if (!relocate(s, go, at[0], at[1], raider(r))) return -1;
  const C = registry(s), id = C.n++, R = C.g, w = raider(r) ? roadNear(at[0], at[1]) : null;
  if (r.k === 'ghoul') R[id] = settle.rec(s, 'ghoul', { x: at[0], y: at[1] }); else R[id] = { k: r.k === 'hold' ? 'band' : r.k, st: w ? 'ambush' : r.k === 'bear' ? 'forage' : 'hunt', d: s.day, p: at };
  if (w) { const f = Math.floor((r.f || 0) / 3), c = Math.floor((r.c | 0) / 3); r.f -= f; r.c = (r.c | 0) - c; Object.assign(R[id], { f, c, o: ['split', g.id], t: ['r', w.r], w: [w.x, w.y] }); }
  for (const j of go) Object.assign(s.ext[j], { grp: id, lead: j === go[0] ? -1 : go[0], ...(w ? { work: [w.x, w.y] } : {}) });
  note(s, 'split', g.id, { to: id, n: go.length, x: at[0], y: at[1] }); s.czi = null;
  return id;
}
stepFoyers.swarm = swarm; // la troupe qu'une forteresse détache sur un lieu de travail (zone_threat.js)
// Un lieu déserté attire un vrai groupe : l'essaim d'un foyer trop plein, sinon une bande des environs qui n'a pas de gîte.
function seek(s, Z, I, i, day) {
  const F = Z.f[i], R = registry(s).g; if (lawOf.at(s, F[FI.Z]).leave || inView(s, F[FI.X], F[FI.Y], 8) || deadOf(s, F)[0]) return false;
  let best = null, bd = 1e9;
  for (const g of I.G.values()) {
    const r = R[g.id]; if (!r || !g.n || g.near || !guests(F).includes(r.k) || r.k === 'apex' || r.k === 'lynx' || r.k === 'circle' || (!g.hum && !denOk.as(s, g.ids, () => wildOk(s.seed, g.sp, F[FI.X], F[FI.Y]))) || r.lay > day || inView(s, g.x, g.y) || busy(s, g.id)) continue;
    const full = g.n >= FOY.crowd[r.k], home = homeOf(s, g.id) >= 0, d = dist(F, g) + (full ? 0 : 60); if (home ? !full || d > FOY.reach : !full && d - 60 > FOY.free) continue;
    if (d < bd) { bd = d; best = { g, r, full }; }
  }
  if (!best) return false; let id = best.g.id;
  if (best.full) { id = swarm(s, best.g, best.r, F); if (id < 0) return false; }
  else if (!relocate(s, best.g.ids, F[FI.X], F[FI.Y], raider(best.r))) return false;
  else if (raider(best.r)) { const w = roadNear(F[FI.X], F[FI.Y]); best.r.t = ['r', w.r]; best.r.w = [w.x, w.y]; for (const j of best.g.ids) s.ext[j].work = best.r.w; note(s, 'move', id, { x: F[FI.X], y: F[FI.Y] }); }
  takeOver(s, i, id); return true;
}

export function stepFoyers(s, Z, t, I) {
  const Q = loopOf(s); let k = 0; unload(s);
  const open = Z.f.map((F, i) => (F[FI.GRP] < 0 && F[FI.ST] === FOYER.GONE ? i : -1)).filter((i) => i >= 0);
  for (const i of claim(s, Z, I, open, FOY.near)) { turn(s, i, FOYER.REBUILD, t.d + FOY.build[Z.f[i][FI.Z] - 1], 'came'); k++; } // un groupe y a fait son gîte de lui-même
  for (let i = 0; i < Z.f.length; i++) {
    const F = Z.f[i], X = Q.f[i], H = holderOf(s, i, I), st = F[FI.ST];
    if (st !== FOYER.GONE) {
      if (F[FI.GRP] >= 0 && !H.g) { fall(s, i, t, 'dead'); k++; continue; }
      if (!H.n) { if (F[FI.GRP] < 0 && deadOf(s, F)[1]) { if (st !== FOYER.WEAK) { turn(s, i, FOYER.WEAK, t.d + 7, 'laid'); k++; } } else { fall(s, i, t, 'laid'); k++; } continue; } // les morts chassés reviennent dans sept nuits ; apaisés, jamais
      if (H.g && dist(F, H.g) > FOY.gone && !busy(s, H.g.id)) { fall(s, i, t, 'left'); k++; continue; }
    }
    if (st === FOYER.LIVE) { if (X.n >= 2 && H.n * 2 <= X.n) { weaken(s, i, 'losses', t); k++; } else X.n = Math.max(X.n, H.n); }
    else if (st === FOYER.WEAK && t.d >= F[FI.DUE]) { X.n = H.n; turn(s, i, FOYER.LIVE, 0, 'held'); k++; }
    else if (st === FOYER.REBUILD) { X.n = Math.max(X.n, H.n); if (t.d >= F[FI.DUE]) { F[FI.BORN] = t.d; turn(s, i, FOYER.LIVE, 0, 'built'); k++; } }
    else if (st === FOYER.GONE) { if (deadOf(s, F)[0]) { turn(s, i, FOYER.LIVE, 0, 'rose'); k++; } else if (t.d >= F[FI.DUE] && t.hour === FOY.seek && seek(s, Z, I, i, t.d)) { X.n = 0; turn(s, i, FOYER.REBUILD, t.d + FOY.build[F[FI.Z] - 1], 'came'); I = groupsOf(s, true); X.n = holderOf(s, i, I).n; k++; } }
    if (F[FI.GRP] >= 0) tallyHoard(s, i);
  }
  return k;
}
// Chaque minute vécue : le trésor près du héros ; s'il vient d'être pillé, le foyer s'affaiblit.
stepFoyers.minute = (s, Z, t) => { for (let i = 0; i < Z.f.length; i++) if (tendHoard(s, i, t.h)) weaken(s, i, 'looted', t); else if (Z.f[i][FI.GRP] >= 0 && Z.f[i][FI.ST] !== FOYER.GONE && inView(s, Z.f[i][FI.X], Z.f[i][FI.Y], 16)) fought(s, Z.f[i], i, t); };
function fought(s, F, i, t) { // devant le héros, un combat décide sur-le-champ : l'heure suivante trouvera la chose faite (mêmes règles que stepFoyers)
  const H = holderOf(s, i, groupsOf(s, true)), X = loopOf(s).f[i]; if (!H.g) fall(s, i, t, 'dead'); else if (F[FI.ST] === FOYER.LIVE && X.n >= 2 && H.n * 2 <= X.n) weaken(s, i, 'losses', t);
}
