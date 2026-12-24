// www/src/foyer_loot.js — Le trésor d'un foyer (pur, 0 DOM/Three/aléa) : ce que son groupe a vraiment pris, et rien d'autre. Un repaire de brigands
// garde son trésor sur la fiche du groupe (s.w.cz : r.c pièces, r.f vivres, r.l marchandises) ; une tanière, un charnier ou un lieu vidé le garde
// sur la ligne du foyer (Z.f : bourse, vivres, et s.w.zl.f[i].l par bien). Les objets (armes des morts, coffres des maisons) : s.w.zl.f[i].it.
// D'où il vient : rapines (outlaws.js), sacs des voleurs (burglary.js), corps laissés sans sépulture près du foyer, cache de la ruine que l'on
// habite. Il ne se matérialise que lorsque le héros approche, avant qu'il voie le lieu : un vrai tas (ground.js), titré, d'où l'on sort ce
// qu'on prend ; quand il s'éloigne, ce qui reste retourne à la fiche. Rien n'est jamais copié : un bien est au trésor, ou au sol, ou parti.
//   hoardOf(s, i) -> { c, f, l, it, units, laid }   tendHoard(s, i, h) à chaque minute : pose ou reprend le tas ; true : on vient de le piller
//   putHoard(s, i, { c, f, l, it })   drawHoard(s, i) vide et rend tout   gather(s, i, g) chaque jour : corps, ruine, sacs des voleurs
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { recOf, placeTo } from './causes.js';
import { bring, inView } from './cause_acts.js';
import { dropAt, pileAt, removePile, stripCorpse } from './ground.js';
import { ruinsNear } from './ruin_past.js';
import { cacheTaken, lootRuin, ghostsOf, seedOf, G as GI, ST as GST } from './ghosts.js';
import { LAIR } from './zone_poles.js';
import { FI } from './zone_state.js';
import { loopOf, homeOf, r1 } from './zone_ledger.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const HOARD = Object.freeze({ lay: 44, lift: 64, eat: 2, body: 30, ruin: 3, keep: 0.15, more: 0.55, age: 40, looted: 0.5 }); // cases où le tas se pose, se reprend ; jours de vivres gardés au camp ; portée des corps ; jours avant de trouver la cache ; part gardée à la revente (au départ, avec l'âge, jours)
// Un bien du bourg (rang dans economy.GOODS) sous forme d'objet, un pour une unité ; et l'inverse.
export const GOOD_ITEM = Object.freeze(['wheat', 'bread', 'meat', 'fish', 'ale', 'log', 'plank', 'ore_iron', 'ingot_iron', 'hatchet', 'hide', 'herb', 'ore_coal']);
const BACK = new Map(GOOD_ITEM.map((k, i) => [k, i])), FOOD = (k) => k < 4, WORN = { fists: 1, lockpick: 1 };
export const raider = (r) => !!r && (r.k === 'band' || r.k === 'hold');
const extra = (s, i) => { const Q = loopOf(s); return Q.f[i] || (Q.f[i] = { n: 0, from: -1, l: {}, it: {} }); };
const sum = (o) => { let n = 0; for (const k in o) n += o[k]; return n; };

// La ruine où se tient le foyer (le même objet toute la partie), ou null.
const RUIN = new Map();
export function ruinOf(s, F) { const k = seedOf(s) + ':' + F[FI.X] + ':' + F[FI.Y]; if (!RUIN.has(k)) RUIN.set(k, F[FI.KIND] === LAIR.HAUNT || F[FI.KIND] === LAIR.GRAVE || F[FI.KIND] === LAIR.CAMP ? ruinsNear(seedOf(s), F[FI.X], F[FI.Y], 12)[0] || null : null); return RUIN.get(k); }
// Les morts sans repos de cette ruine : [encore là, chassés pour quelques nuits].
export function deadOf(s, F) {
  const p = ruinOf(s, F); if (!p || !p.ghosts.length) return [0, 0]; const gh = ghostsOf(s); let n = 0, off = 0;
  p.ghosts.forEach((_, k) => { const key = p.id + ':' + k; if (gh.a.includes(key)) return; if (gh.g.some((r) => r[GI.KEY] === key && r[GI.ST] === GST.BANISHED)) off++; else n++; });
  return [n, off];
}

export function putHoard(s, i, o) {
  const F = s.w.zn.f[i], X = extra(s, i), r = recOf(s, F[FI.GRP]), on = raider(r);
  if (on) { r.c = (r.c | 0) + Math.floor(o.c || 0); r.f = r1((r.f || 0) + (o.f || 0)); } else { F[FI.PURSE] += Math.floor(o.c || 0); F[FI.FOOD] = r1(F[FI.FOOD] + (o.f || 0)); }
  const L = on ? r.l || (r.l = {}) : X.l; for (const k in o.l || {}) if (o.l[k] > 0) L[k] = (L[k] || 0) + o.l[k];
  if (on && !Object.keys(L).length) delete r.l;
  for (const k in o.it || {}) if (o.it[k] > 0) X.it[k] = (X.it[k] | 0) + o.it[k];
  tally(s, i);
}
export function drawHoard(s, i, eat = 0) { // vide le trésor (en laissant eat rations au garde-manger) et rend ce qu'il tenait
  const F = s.w.zn.f[i], X = extra(s, i), r = recOf(s, F[FI.GRP]), on = raider(r), o = { c: on ? r.c | 0 : F[FI.PURSE], f: 0, l: (on ? r.l : X.l) || {}, it: X.it };
  o.f = Math.max(0, r1((on ? r.f || 0 : F[FI.FOOD]) - eat));
  if (on) { r.c = 0; r.f = r1((r.f || 0) - o.f); delete r.l; } else { F[FI.PURSE] = 0; F[FI.FOOD] = r1(F[FI.FOOD] - o.f); X.l = {}; }
  X.it = {}; return o;
}
// Une bande partie de son repaire n'a plus que ce qu'elle porte : sa fiche (zone_raid.js).
drawHoard.band = (r) => { if (!raider(r)) return null; const o = { c: r.c | 0, f: r.f || 0, l: r.l || {}, it: {} }; r.c = 0; r.f = 0; delete r.l; return o; };
const sort = (inv) => { const o = { c: 0, f: 0, l: {}, it: {} }; for (const k in inv) { const n = inv[k] | 0; if (!(n > 0)) continue; const g = BACK.get(k); if (k === 'copper') o.c += n; else if (g === undefined) o.it[k] = n; else if (FOOD(g)) o.f += n; else o.l[g] = n; } return o; };
export function hoardOf(s, i) { // ce que tient le trésor maintenant, tas posé compris
  const F = s.w.zn.f[i], X = extra(s, i), r = recOf(s, F[FI.GRP]), on = raider(r), o = { c: on ? r.c | 0 : F[FI.PURSE], f: on ? r.f || 0 : F[FI.FOOD], l: { ...((on ? r.l : X.l) || {}) }, it: { ...X.it }, laid: 0 };
  const p = X.p && pileAt(s, X.p[0], X.p[1]); if (p) { const q = sort(p.inv); o.laid = 1; o.c += q.c; o.f += q.f; for (const k in q.l) o.l[k] = (o.l[k] || 0) + q.l[k]; for (const k in q.it) o.it[k] = (o.it[k] | 0) + q.it[k]; }
  o.units = sum(o.l) + sum(o.it); return o;
}
// La ligne du foyer dit ce que vaut le trésor (les lecteurs lisent foyersOf) ; pour une bande, c'est un reflet de sa fiche.
function tally(s, i) { const F = s.w.zn.f[i], r = recOf(s, F[FI.GRP]), X = extra(s, i); if (raider(r)) { const o = hoardOf(s, i); F[FI.PURSE] = o.c; F[FI.FOOD] = Math.round(o.f); F[FI.GOODS] = Math.round(o.units); } else F[FI.GOODS] = Math.round(sum(X.l) + sum(X.it)); }
export const tallyHoard = tally;
// Le groupe n'est plus (mort) : son trésor reste au lieu. Il part (vivant) : il emporte sa fiche, le reste ne bouge pas.
export function orphan(s, i, dead) {
  const F = s.w.zn.f[i], r = recOf(s, F[FI.GRP]), o = raider(r) && dead ? drawHoard(s, i) : null;
  F[FI.GRP] = -1; if (raider(r)) F[FI.PURSE] = F[FI.FOOD] = 0;
  if (o) putHoard(s, i, o); else tally(s, i);
}

// Un groupe s'installe au lieu : ce que les précédents y ont laissé est à lui, bien pour bien ; une bande le porte sur sa fiche.
export function takeOver(s, i, gid) { const o = raider(recOf(s, gid)) ? drawHoard(s, i) : null; s.w.zn.f[i][FI.GRP] = gid; if (o) putHoard(s, i, o); else tally(s, i); }

function title(s, i) { const F = s.w.zn.f[i], X = extra(s, i), r = recOf(s, F[FI.GRP]), T = SETTLEMENTS[X.from]; return T ? `Butin pillé ${placeTo(T.name)}` : raider(r) || F[FI.KIND] === LAIR.CAMP ? 'Butin de brigands' : F[FI.KIND] === LAIR.CAVE ? 'Restes de proies' : 'Dépouilles'; }
function lay(s, i) { // le trésor sort de la fiche et devient un vrai tas
  const F = s.w.zn.f[i], X = extra(s, i), g = recOf(s, F[FI.GRP]), o = drawHoard(s, i, raider(g) ? Math.max(1, X.n | 0) * HOARD.eat : 0), items = { ...o.it }; let n = 0;
  if (o.c) items.copper = o.c; const f = Math.floor(o.f), rest = {}; if (f) items.bread = (items.bread | 0) + f;
  for (const k in o.l) { const q = Math.floor(o.l[k]); if (q > 0) items[GOOD_ITEM[k]] = (items[GOOD_ITEM[k]] | 0) + q; if (o.l[k] > q) rest[k] = o.l[k] - q; }
  for (const k in items) n += items[k];
  const at = n && bring.free(s, F[FI.X], F[FI.Y]); if (!at) { putHoard(s, i, o); return; }
  putHoard(s, i, { f: o.f - f, l: rest });
  dropAt(s, at[0], at[1], items, { title: title(s, i), keep: 1 }); X.p = [at[0], at[1], n]; tally(s, i);
}
function lift(s, i) { // on ramasse ce qui reste du tas
  const X = extra(s, i), p = pileAt(s, X.p[0], X.p[1]); delete X.p; if (!p) { tally(s, i); return; }
  if (p.f) { tally(s, i); return; } // une pièce signée y est posée : on n'y touche pas
  const o = sort(p.inv); removePile(s, p); putHoard(s, i, o);
}
// Chaque minute : le tas se pose quand le héros approche (jamais sous ses yeux), se reprend quand il est loin. true : le trésor vient d'être pillé.
export function tendHoard(s, i, h) {
  const F = s.w.zn.f[i], X = extra(s, i); if (s.playerIdx < 0) return false;
  const n = getNpc(s, s.playerIdx, P), d = Math.max(Math.abs(n.gridX - F[FI.X]), Math.abs(n.gridY - F[FI.Y]));
  if (!X.p) { if (d <= HOARD.lay && X.h !== h && !inView(s, F[FI.X], F[FI.Y])) { X.h = h; lay(s, i); } return false; }
  const p = pileAt(s, X.p[0], X.p[1]); let left = 0; if (p) for (const k in p.inv) left += p.inv[k];
  const took = X.p[2] >= 4 && left < X.p[2] * (1 - HOARD.looted) && !X.lo; if (took) X.lo = 1;
  if (d > HOARD.lift) { lift(s, i); delete X.lo; }
  return took;
}
tendHoard.back = (s, i, h) => { const X = extra(s, i), F = s.w.zn.f[i]; if (X.p && !inView(s, F[FI.X], F[FI.Y])) { lift(s, i); X.h = h; } }; // à minuit, la bande compte, vend et dépense : le tas rentre pour une heure

// Part du trésor qu'une bande ne revend pas ce jour (outlaws.fence) : elle grossit avec l'âge du repaire.
export function keepShare(s, g) { const i = homeOf(s, g.id); return i < 0 ? 0 : HOARD.keep + HOARD.more * Math.min(1, Math.max(0, s.day - s.w.zn.f[i][FI.BORN]) / HOARD.age); }

// Chaque jour, le groupe g du foyer i ramasse ce qui traîne : les corps laissés sans sépulture, la cache de sa ruine.
export function gather(s, i, g, r, d, L = gather.bodies(s)) {
  const F = s.w.zn.f[i]; let k = 0; if (!g || g.near || !(raider(r) || r.k === 'ghoul' || r.k === 'pack' || r.k === 'bear')) return 0;
  const spots = [[F[FI.X], F[FI.Y]], [g.x, g.y]]; if (r.w) spots.push(r.w);
  for (const j of L) {
    if (s.ext[j].bare) continue;
    const n = getNpc(s, j, N), x = n.gridX, y = n.gridY; if ((!x && !y) || inView(s, x, y) || !spots.some((q) => Math.hypot(q[0] - x, q[1] - y) <= HOARD.body)) continue;
    const p = stripCorpse(s, j); if (!p) { s.ext[j].bare = 1; continue; } if (p.f || p.own || p.keep) continue; // une arme signée, un tas du héros, un autre trésor : on les laisse
    removePile(s, p); putHoard(s, i, sort(p.inv)); k++;
  }
  const past = raider(r) && d - F[FI.BORN] >= HOARD.ruin ? ruinOf(s, F) : null;
  if (past && !cacheTaken(s, past.id)) { const it = lootRuin(s, past); if (it) { putHoard(s, i, sort(it)); k++; } }
  return k;
}
gather.bodies = (s) => { const L = []; for (let j = 0; j < s.npcCount; j++) { const f = s.dv.getUint32(j * 64 + 32, true); if (f & FL.DEAD && !(f & (FL.ALIVE | FL.BEAST | FL.PLAYER | FL.GHOST)) && s.ext[j] && !s.ext[j].bare) L.push(j); } return L; }; // les corps à fouiller, comptés une fois pour tous les foyers
// Les voleurs rentrés hors de la vue du héros vident leur sac au trésor (leurs outils et deux jours de pain leur restent).
export function unload(s) {
  const Q = loopOf(s); if (!Q.g.length) return 0; let k = 0;
  Q.g = Q.g.filter((j) => {
    const e = s.ext[j], n = getNpc(s, j, N); if (!e || !(n.bitFlags & FL.ALIVE)) return false; const i = homeOf(s, e.grp); if (i < 0) return false;
    if (inView(s, n.gridX, n.gridY)) return true;
    const it = {}; for (const key in e.inv) { const q = e.inv[key] - (FOOD(BACK.get(key) ?? 9) ? 2 : 0); if (q > 0 && !WORN[key] && !(e.gear && Object.values(e.gear).includes(key))) { it[key] = q; if (!((e.inv[key] -= q) > 0)) delete e.inv[key]; } }
    putHoard(s, i, sort(it)); k++; return false;
  });
  return k;
}
// Une bande éteinte dont la fiche se ferme (wild_fate.js) : au foyer qu'elle tenait, son trésor reste au lieu, une seule fois (la ligne n'en
// était que le reflet) ; sans repaire, un tas à son camp, que le monde reprend en cinq jours.
export function leaveCamp(s, r, id = -1) {
  if (!raider(r)) return null; const i = homeOf(s, id);
  if (i >= 0) { const F = s.w.zn.f[i], X = extra(s, i), o = drawHoard(s, i); F[FI.PURSE] = o.c; F[FI.FOOD] = o.f; X.l = o.l; X.it = o.it; return null; }
  if (!r.p || inView(s, r.p[0], r.p[1])) return null; const items = {}, at = bring.free(s, r.p[0], r.p[1]) || r.p;
  if (r.c > 0) items.copper = r.c | 0; if (r.f >= 1) items.bread = Math.floor(r.f); for (const k in r.l || {}) { const key = GOOD_ITEM[k]; if (r.l[k] >= 1) items[key] = (items[key] | 0) + Math.floor(r.l[k]); }
  r.c = 0; r.f = 0; delete r.l; return dropAt(s, at[0], at[1], items, { title: 'Butin de brigands' });
}
