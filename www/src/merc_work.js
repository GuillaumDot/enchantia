// www/src/merc_work.js — Un contrat, de la signature au dernier cuivre (pur, 0 DOM/Three/aléa). Un tiers à la signature, le reste chaque aube, pris
// sur la vraie bourse de qui paie ; deux aubes sans solde et la compagnie s'en va en le faisant savoir. Pour l'exécuter elle lève le camp et
// marche (zone_walk), plante ses feux près de l'employeur, du côté de la menace, et poste ses hommes ; la chasse part comme une troupe de
// volontaires (zone_raid : vrai combat, vrai butin), la prime au bout. Sans contrat, un homme garde une charrette contre un gage.
// Contrat C.k : { id (demande), t, by, at (bourg), n (hommes postés), p (prix), pd (versé), d (signé), u (dernier jour), x, y (menace), g (groupe visé),
//   st (0 en route, 1 en place, 2 en chasse), du (aubes sans solde) }
//   sign(s, gid, D, p)   finish(s, gid, why)   workHour(s, t)   workDay(s)   payFrom(s, by, c)   guardsAt / swordsOf / escortMan : lus par army, uprising, zone_raid
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { recOf, groupsOf, setState } from './causes.js';
import { townOf, townWage } from './economy.js';
import { realmOf, crownPay, freeAt } from './crown.js';
import { pretenderOf, ralliedTowns } from './uprising.js';
import { loopOf, loopAt, homeOf, living } from './zone_ledger.js';
import { trip, tripAt, walkOf } from './zone_walk.js';
import { demandsOf } from './merc_need.js';
import { mercAt, crewOf, captainOf, campSpot, pitch } from './merc.js';

const N = {};
export const WORK = Object.freeze({ first: 1 / 3, late: 2, near: 46, share: 0.35, good: 5, broke: -4, betray: -14, lost: -8, keep: 0.5, escort: 60, gage: 5, troops: 4 });
const tell = (s, k, gid, o = {}) => { const C = mercAt(s).g[gid]; s.events.push({ t: 'merc', k, g: +gid, nm: C ? C.nm : o.nm, x: C ? C.x : o.x, y: C ? C.y : o.y, tick: s.tick, ...o }); };
sign.tell = tell;
const renown = (C, v) => { C.rp = Math.max(0, Math.min(100, C.rp + v)); };
sign.renown = renown;

// L'employeur verse c cuivres, ce qu'il peut : caisse du bourg, trésor du roi, bourse du prétendant et des bourgs ralliés, bourse d'une bande.
export function payFrom(s, by, c) {
  c = Math.max(0, Math.round(c)); if (!c) return 0; const [k, id] = by;
  if (k === 't') return townWage(s, id, c); if (k === 'c') return s.w.rk ? crownPay(s, realmOf(s), c) : 0;
  if (k === 'g') { const r = recOf(s, id), v = r ? Math.min(c, Math.floor(r.c || 0)) : 0; if (v) r.c -= v; return v; }
  if (k === 'p') { const i = pretenderOf(s); if (i < 0) return 0; const n = getNpc(s, i, N), v = Math.min(c, n.copper >> 1); let left = c - v; setNpc(s, i, { copper: n.copper - v }); for (const t in ralliedTowns(s, realmOf(s))) if (left > 0) left -= townWage(s, +t, left); return c - left; }
  return 0; // le héros paie d'avance (merc_talk.js)
}

export function sign(s, gid, D, p) {
  const C = mercAt(s).g[gid], r = recOf(s, gid), L = crewOf(s, gid); if (!C || !r || !L.length) return false;
  const hero = D.by[0] === 'h', due = D.t === 'hunt' ? 0 : hero ? p : Math.ceil(p * WORK.first), got = hero ? p : payFrom(s, D.by, due);
  if (got < due / 2) { r.c += got; if (D.by[0] === 't') mercAt(s).b[D.by[1]] = s.day; return false; } // la bourse sonne creux : ils gardent les arrhes et la rancune, et le contrat qu'ils avaient
  if (C.k) finish(s, gid, 'betray', D); r.c += got;
  C.k = { id: D.id, t: D.t, by: D.by, at: D.at, n: Math.max(1, Math.min(L.length, D.n || L.length)), p, pd: got, d: s.day, u: s.day + D.j, x: Math.round(D.x), y: Math.round(D.y), g: D.g ?? -1, st: 0, du: 0 }; C.id = 0;
  setState(s, gid, D.t, D.by[0] === 'g' ? null : ['t', D.at]); demandsOf.reset(s); tell(s, 'sign', gid, { by: D.by, at: D.at, on: D.t, p }); go(s, gid); return true;
}

const hourOf = (s) => s.day * 24 + Math.floor(s.minute / 60);
function go(s, gid) { // vers l'ouvrage
  const C = mercAt(s).g[gid], k = C.k, T = SETTLEMENTS[k.at]; if (k.t === 'hunt') return hunt(s, gid); if (k.t === 'truce') { k.st = 1; return true; } // payés pour ne rien faire
  if (Math.hypot(T.x - C.x, T.y - C.y) <= T.r + WORK.near) { k.st = 1; post(s, gid); return true; }
  const P = campSpot(s, T, k.t === 'guard' ? k.x : T.x, k.t === 'guard' ? k.y : T.y, +gid); if (!P) { k.st = 1; post(s, gid); return false; }
  k.u += Math.round(Math.hypot(P[0] - C.x, P[1] - C.y) / 1150); march(s, gid, P); return true;
}
export function march(s, gid, P, from = null) { const C = mercAt(s).g[gid]; C.w = trip(from || [C.x, C.y], P, hourOf(s)); campSpot.moved(s); if (s.rt) for (const i of crewOf(s, gid)) s.rt[i] = null; tell(s, 'move', gid, { to: P }); }

// Les hommes du contrat, à leur poste : au bord du bourg, face à la menace, deux par deux ; les autres tiennent le camp.
export function post(s, gid) {
  const C = mercAt(s).g[gid], k = C.k; if (!k || (k.t !== 'guard' && k.t !== 'crown' && k.t !== 'rebel')) return 0;
  const T = SETTLEMENTS[k.at], dx = (k.x || T.x) - T.x || C.x - T.x, dy = (k.y || T.y) - T.y || C.y - T.y, a = Math.atan2(dy, dx); let m = 0;
  for (const i of crewOf(s, gid)) {
    if (m >= k.n) break; const e = s.ext[i], b = a + ((m + 1) >> 1) * (m & 1 ? 0.5 : -0.5), R = T.r + 3, x = Math.round(T.x + Math.cos(b) * R), y = Math.round(T.y + Math.sin(b) * R);
    e.work = freeAt(s, x, y); e.wf = [Math.round(T.x + Math.cos(b) * (R + 20)), Math.round(T.y + Math.sin(b) * (R + 20))]; if (s.rt) s.rt[i] = null; m++;
  }
  return m;
}

// La chasse : ils partent en troupe, comme ceux du bourg (zone_raid.stepRaids les mène, se bat, rapporte) ; un homme garde le camp s'ils sont assez.
function hunt(s, gid) {
  const C = mercAt(s).g[gid], k = C.k, Q = loopOf(s), g = groupsOf(s).G.get(k.g), b = Q.b.find((q) => q[0] === k.at && q[1] === k.g), i = homeOf(s, k.g);
  if (!g || (i < 0 && !b) || Q.m.length >= WORK.troops) { finish(s, gid, 'gone'); return false; } const L = crewOf(s, gid), cap = captainOf(s, gid), id = [cap, ...L.filter((j) => j !== cap)].slice(0, L.length > 4 ? L.length - 1 : L.length), h = hourOf(s);
  if (b) b[5] = 1; k.st = 2; k.n = id.length; Q.m.push({ g: k.g, i: i < 0 ? b[2] : i, t: k.at, rw: k.by[0] === 'h' ? 0 : k.p, ph: 1, h, w: trip([C.x, C.y], [g.x, g.y], h), id, o: null, mc: +gid }); if (s.rt) for (const j of id) s.rt[j] = null;
  tell(s, 'hunt', gid, { at: k.at, on: k.g, n: id.length }); return true;
}
// Au retour, la troupe partage (zone_raid.home) : un tiers aux hommes, le reste à la bourse commune. Rend ce qui va aux hommes.
export function purseOf(s, m, sum, pay = 0) { const C = mercAt(s) && mercAt(s).g[m.mc], r = C && recOf(s, m.mc); if (!r) return sum; if (C.k) { C.k.won = m.won ? 1 : 0; C.k.pd += pay; } const men = Math.floor(sum * WORK.share); r.c += sum - men; return men - (purseOf.hero ? purseOf.hero(s, m.mc, men, m.id.length) : 0); }

// Le contrat prend fin : 'done' (tenu), 'unpaid' (on ne les a pas payés), 'betray' (un autre offrait plus), 'lost', 'gone' (plus rien à faire).
export function finish(s, gid, why, D = null) {
  const M = mercAt(s), C = M.g[gid], k = C.k; if (!k) return null; const v = { done: WORK.good, betray: WORK.betray, lost: WORK.lost, unpaid: WORK.broke }[why] || 0; renown(C, v);
  if (why === 'unpaid' && k.by[0] === 't') M.b[k.at] = s.day; if (why === 'betray' && k.by[0] === 't') (C.no || (C.no = {}))[k.at] = s.day; // trahi, le bourg ne les reprendra pas de sitôt
  C.k = null; C.id = 0; setState(s, gid, 'camp', null); demandsOf.reset(s); tell(s, 'end', gid, { why, at: k.at, by: k.by, on: k.t, p: k.pd, to: D ? D.by : null, at2: D ? D.at : -1 }); if (!C.w) pitch(s, gid, C.x, C.y); return k;
}

export function workHour(s, h) {
  const M = mercAt(s), Q = loopAt(s); let n = 0;
  for (const gid in M.g) {
    const C = M.g[gid], k = C.k, L = crewOf(s, gid); if (!L.length) continue;
    if (k && k.st === 2 && !(Q && Q.m.some((m) => m.mc === +gid))) { const T = SETTLEMENTS[k.at], won = k.won; finish(s, gid, !won ? 'lost' : k.pd < k.p / 2 ? 'unpaid' : 'done'); if (won !== undefined) march(s, gid, [C.x, C.y], [T.x, T.y]); n++; continue; } // la troupe est rentrée au bourg : elle regagne le camp
    if (!C.w || !tripAt(s, L, C.w, h)) continue; const b = C.w.b; pitch(s, gid, b[0], b[1]); if (C.k) { C.k.st = 1; post(s, gid); } tell(s, 'camp', gid); n++;
  }
  return n;
}

export function workDay(s) { demandsOf.reset(s); // l'aube : la solde promise, le pain de l'employeur, la fin des contrats
  const M = mercAt(s); let n = 0;
  for (const gid in M.g) {
    const C = M.g[gid], k = C.k, r = recOf(s, gid), L = crewOf(s, gid); if (!k || !r || k.st === 2 || !L.length) continue; n++;
    if ((k.t === 'crown' || k.t === 'rebel') && pretenderOf(s) < 0 && k.by[0] !== 'h' && k.id !== `g${k.at}`) { finish(s, gid, 'done'); continue; } // l'affaire du trône est réglée
    if (k.t === 'truce' && !groupsOf(s).G.has(k.g)) { finish(s, gid, 'gone'); continue; }
    if (k.by[0] !== 'h' && k.pd < k.p) { const due = Math.ceil((k.p - k.pd) / Math.max(1, k.u - s.day)), got = payFrom(s, k.by, due); r.c += got; k.pd += got; k.du = got < due / 2 ? (k.du | 0) + 1 : 0; if (k.du >= WORK.late) { finish(s, gid, 'unpaid'); continue; } }
    const t = k.t !== 'truce' && townOf(s, k.at); if (t && r.f < L.length * 2) { const q = Math.min(L.length, Math.max(0, Math.floor(t.g[1] - (t.pop || 0) * WORK.keep))); if (q > 0) { t.g[1] -= q; r.f = Math.round((r.f + q) * 10) / 10; } }
    if (s.day >= k.u) finish(s, gid, 'done'); else if (k.st === 1) post(s, gid); // ceux qui sont tombés sont remplacés
  }
  return n;
}

// Combien d'hommes en contrat gardent ce coin (army.armyAt.more) : une bande hésite devant eux comme devant une garnison.
export function guardsAt(s, x, y, r) {
  const M = mercAt(s); let n = 0; if (!M) return 0;
  for (const gid in M.g) { const k = M.g[gid].k; if (!k || k.st !== 1 || (k.t !== 'guard' && k.t !== 'crown')) continue; const T = SETTLEMENTS[k.at], d = Math.hypot(T.x - x, T.y - y); if (d <= Math.max(r, T.r + 14)) n += Math.min(k.n, crewOf(s, gid).length); }
  return n;
}
// Les épées vendues dans l'affaire du trône : au roi (+), au prétendant (-). Lu par uprising.stepUprisingDay.
export function swordsOf(s) { const M = mercAt(s); let n = 0; if (M) for (const gid in M.g) { const k = M.g[gid].k; if (k && k.st === 1 && (k.t === 'rebel' || (k.t === 'crown' && k.id === 'c'))) n += crewOf(s, gid).length * (k.t === 'rebel' ? -1 : 1); } return n; }
// Un homme d'une compagnie sans contrat, près du bourg T, prêt à garder une charrette (zone_raid.escort) ; undefined : personne.
export function escortMan(s, T) {
  const M = mercAt(s), Q = loopAt(s); if (!M || !Q) return undefined;
  for (const gid in M.g) { const C = M.g[gid]; if (C.k || C.w || Math.hypot(C.x - T.x, C.y - T.y) > T.r + WORK.escort) continue; const L = crewOf(s, gid).filter((i) => i !== C.cap && !walkOf(s, i)); if (L.length) return L[(hash2D(s.day, +gid, s.seed) >>> 0) % L.length]; }
  return undefined;
}
// En route : le trajet de l'homme i (zone_walk.walkOf.more).
export const mercWalk = (s, i) => { const M = mercAt(s), e = s.ext[i], C = M && e && e.job === 'merc' && !e.follow ? M.g[e.grp] : null; return C && C.w && living(s, i) ? C.w : null; };
