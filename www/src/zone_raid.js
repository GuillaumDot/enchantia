// www/src/zone_raid.js — Ceux qui prennent la prime quand le héros ne la prend pas (pur, 0 DOM/Three ; aléa : hachage), et ceux qui gardent les
// charrettes. Quatre jours après l'affiche, les plus solides et les moins riches du bourg se groupent, partent au matin, marchent vraiment
// jusqu'au foyer (zone_walk.js), s'y battent selon leurs forces réelles (il en meurt des deux côtés), rapportent ce que le groupe avait volé
// au bourg et touchent la prime de la caisse. Près du héros, ils se battent pour de bon : on attend l'issue. À forces trop inégales, personne
// ne part. Un attelage qui quitte un bourg que l'on dépouille paie un garde sur sa bourse : c.esc le dit aux bandes (outlaws.js).
//   Troupe : s.w.zl.m = { g groupe, i foyer, t bourg, rw, ph 0 rassemblée, 1 en route, 2 au retour, h heure du départ, w trajet, id [membres], o butin }
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS, ROADS } from './settlement.js';
import { townOf, townWage } from './economy.js';
import { groupsOf, recOf } from './causes.js';
import { slay, inView } from './cause_acts.js';
import { dropAt } from './ground.js';
import { cartsOf } from './caravan.js';
import { expWith } from './expedition.js';
import { willOf } from './mind_will.js';
import { npcRole } from './npc_look.js';
import { FI, znOf } from './zone_state.js';
import { loopOf, loopAt, lossOf, forceOf, mightOf, living, homeOf, heroKin, r1 } from './zone_ledger.js';
import { raider, drawHoard, GOOD_ITEM } from './foyer_loot.js';
import { weaken, FOY } from './foyer.js';
import { routOf } from './zone_threat.js';
import { closeBounty, BOUNTY } from './zone_bounty.js';
import { trip, tripAt } from './zone_walk.js';

const FL = MATH_CAPS.FLAGS, N = {}, NO = FL.HOSTILE | FL.BEAST | FL.PLAYER | FL.PRISON | FL.EMPLOYEE;
export const RAID = Object.freeze({ max: 5, min: 3, brave: 0.4, odds: 0.9, dawn: 7, fight: 10, die: 0.4, town: 0.5, guard: 5, load: 12 }); // membres ; courage ; forces au moins ; départ ; heures d'un vrai combat ; morts du vaincu ; part des pièces rendue à la caisse ; gage d'un garde ; charge d'une charrette qui en prend un
const roll = (s, a, b, k) => ((hash2D(a, b, s.seed ^ k) >>> 0) % 1000) / 1000;
const taken = (s, i) => { const Q = loopAt(s); return Q.c.some((c) => c.i === i) || Q.m.some((m) => m.id.includes(i)) || Object.values(Q.e).some((e) => e[0] === i) || !!expWith(s, i); };

// Les volontaires du bourg id, du plus solide au moins solide : adultes libres, d'un peu de courage, qui ont besoin de cet argent.
export function volunteers(s, id, max = RAID.max) {
  const L = [];
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.town !== id || e.site !== undefined || e.unit !== undefined || e.ost !== undefined || e.grp !== undefined || e.hos || e.spy || heroKin(s, i) || e.job === 'mayor' || e.job === 'king') continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & NO || (n.ageLife & 7) < 3 || (n.ageLife & 7) > 5 || n.hp < n.maxHp * 0.6 || inView(s, n.gridX, n.gridY) || npcRole(n, e) === 'guard' || taken(s, i)) continue;
    const m = mightOf(s, i), c = n.copper; if (willOf(s, i).brave >= RAID.brave) L.push([m - Math.min(20, c / 10), i]);
  }
  return L.sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, max).map((q) => q[1]);
}

const heroOn = (s, b) => (s.quests || []).some((q) => !q.done && q.w === `prime:${b[0]}:${b[1]}`);
stepRaids.day = (s, Z, t, I) => { // qui part demain matin ?
  const Q = loopOf(s); let k = 0;
  for (const b of Q.b) {
    if (b[5] || t.d - b[4] < (heroOn(s, b) ? BOUNTY.wait + 3 : BOUNTY.wait)) continue; const g = I.G.get(b[1]); if (!g || g.near) continue;
    const id = volunteers(s, b[0]), T = SETTLEMENTS[b[0]]; if (id.length < RAID.min || forceOf(s, id) < forceOf(s, g.ids) * RAID.odds) continue; // à si peu, contre ça, personne ne part
    b[5] = 1; Q.m.push({ g: b[1], i: b[2], t: b[0], rw: b[3], ph: 0, h: t.h - (t.h % 24) + RAID.dawn, w: null, id, o: null }); k++;
    s.events.push({ t: 'zone', k: 'raiders', z: Z.f[b[2]][FI.Z], on: 'call', town: T.id, grp: b[1], idx: id[0], n: id.length, tick: s.tick });
  }
  return k;
};

export function stepRaids(s, Z, t) {
  const Q = loopOf(s); escort(s, Q, t); if (!Q.m.length) return 0;
  Q.m = Q.m.filter((m) => { const on = march(s, Z, m, t); if (!on) { const b = Q.b.find((q) => q[0] === m.t && q[1] === m.g); if (b) b[5] = 0; } return on; });
  return Q.m.length;
}
function march(s, Z, m, t) { // false : la troupe se défait
  m.id = m.id.filter((i) => living(s, i) && (m.mc === undefined || (s.ext[i].grp === m.mc && !s.ext[i].follow))); if (!m.id.length) { drop(s, m); return false; } // m.mc : qui a quitté la compagnie quitte la troupe
  const T = SETTLEMENTS[m.t], g = groupsOf(s, true).G.get(m.g);
  if (m.ph === 0) { if (t.h >= m.h) { if (!g) return false; m.id = m.id.filter((i) => !expWith(s, i)); if (m.id.length < RAID.min) return false; m.ph = 1; // l'un d'eux est peut-être parti ailleurs dans la nuit (expedition.js)
      m.w = trip([T.x, T.y], [g.x, g.y], t.h); } return true; }
  if (m.ph === 1) {
    if (!tripAt(s, m.id, m.w, t.h)) return true;
    if (!g) { back(s, m, t, !!m.hot); return true; } // tombés sous leurs coups, devant le héros ; ou morts avant : ils rapportent ce qui traîne, sans la prime
    if ((g.near || inView(s, g.x, g.y)) && t.h < m.w.h1 + RAID.fight) { m.hot = 1; return true; } // le héros est là : ils se battent pour de bon
    if (Math.hypot(g.x - m.w.b[0], g.y - m.w.b[1]) > 12) { m.w = trip(m.w.b, [g.x, g.y], t.h); const h = homeOf(s, m.g); if (h >= 0) m.i = h; return true; } // le groupe a bougé : on le suit
    back(s, m, t, fight(s, m, g, t)); return true;
  }
  if (!tripAt(s, m.id, m.w, t.h)) return true;
  home(s, Z, m); return false;
}
// Hors de la vue : la part de chacun dans la mêlée. Le vaincu perd le plus d'hommes ; ses survivants fuient (le foyer s'affaiblit).
function fight(s, m, g, t) {
  const A = forceOf(s, m.id), B = forceOf(s, g.ids), p = (A * A) / Math.max(1, A * A + B * B), won = roll(s, m.g, t.h, 0x6a1) < p;
  const fall = (ids, part, who, gid) => { const k = Math.min(ids.length, Math.round(ids.length * part)), L = ids.slice().sort((a, b) => mightOf(s, a) - mightOf(s, b)); for (let j = 0; j < k; j++) slay(s, L[j], who, gid, false); return k; };
  const lostB = fall(g.ids, won ? RAID.die + 0.3 * p : 0.3 * p, 'raiders', -1), lostA = fall(m.id, won ? 0.4 * (1 - p) : 0.5 * (1 - p), raider(recOf(s, m.g)) ? 'band' : 'wild', m.g);
  m.id = m.id.filter((i) => living(s, i)); const h = homeOf(s, m.g), F = s.w.zn.f[h < 0 ? m.i : h]; // où ils gîtent aujourd'hui, pas où ils gîtaient le jour de l'affiche
  znOf.tell(s, 'raiders', F[FI.Z], { on: won ? 'won' : 'lost', town: m.t, grp: m.g, idx: m.id[0] ?? -1, i: h < 0 ? m.i : h, dead: lostA, slain: lostB, x: Math.round(g.x), y: Math.round(g.y) });
  if (won) { routOf(s, m.g, t); if (h >= 0) weaken(s, h, 'raid', t); else { const r = recOf(s, m.g); if (r) r.lay = t.d + 3; } }
  return won;
}
function back(s, m, t, won) { // sur le retour ; vainqueurs, ils emportent le trésor du foyer
  const h = homeOf(s, m.g); if (h >= 0) m.i = h; const F = s.w.zn.f[m.i]; m.ph = 2; m.won = won ? 1 : 0; const at = m.w ? m.w.b : [F[FI.X], F[FI.Y]];
  if ((h >= 0 ? won : F[FI.GRP] < 0 && Math.hypot(at[0] - F[FI.X], at[1] - F[FI.Y]) <= FOY.gone) && !inView(s, F[FI.X], F[FI.Y])) m.o = drawHoard(s, m.i);
  if (won && h < 0) { const q = drawHoard.band(recOf(s, m.g)); if (q) { if (!m.o) m.o = q; else { m.o.c += q.c; m.o.f += q.f; for (const k in q.l) m.o.l[k] = (m.o.l[k] || 0) + q.l[k]; } } } // partis de leur repaire : on leur reprend ce qu'ils portent
  m.w = trip(at, [SETTLEMENTS[m.t].x, SETTLEMENTS[m.t].y], t.h);
}
function drop(s, m) { // tous morts en chemin : ce qu'ils portaient reste où ils sont tombés
  if (!m.o) return; const it = { ...m.o.it }; if (m.o.c) it.copper = m.o.c; if (m.o.f >= 1) it.bread = Math.floor(m.o.f); for (const k in m.o.l) it[GOOD_ITEM[k]] = (it[GOOD_ITEM[k]] | 0) + Math.floor(m.o.l[k]);
  dropAt(s, m.w.a[0], m.w.a[1], it, { title: 'Butin abandonné' });
}
// Au bourg : ce qui avait été volé retourne aux réserves et à la caisse, la moitié des pièces et les armes à la troupe, puis la prime.
function home(s, Z, m) {
  const T = townOf(s, m.t), o = m.o || { c: 0, f: 0, l: {}, it: {} }, n = m.id.length, purse = Math.floor(o.c * (1 - RAID.town)); let pay = 0, sum = 0;
  T.c += o.c - purse; T.g[1] = r1(T.g[1] + o.f); for (const k in o.l) T.g[k] = r1(T.g[k] + o.l[k]);
  if (m.won) { const rw = closeBounty(s, m.t, m.g); pay = townWage(s, m.t, m.mc !== undefined ? Math.min(rw, m.rw) : rw); }
  sum = purse + pay; if (m.mc !== undefined && stepRaids.purse) sum = stepRaids.purse(s, m, sum, pay); // une compagnie : le gros va à sa bourse (merc_work.purseOf)
  m.id.forEach((i, j) => { setNpc(s, i, { copper: getNpc(s, i, N).copper + Math.floor(sum / n) + (j < sum % n ? 1 : 0) }); });
  const e = s.ext[m.id[0]]; for (const k in o.it) (e.inv || (e.inv = {}))[k] = (e.inv[k] | 0) + o.it[k];
  znOf.tell(s, 'raiders', Z.f[m.i][FI.Z], { on: 'home', town: m.t, grp: m.g, idx: m.id[0], n, pay, loot: Math.round(o.c + o.f * 2), won: m.won ? 1 : 0 });
}

// --- L'escorte : un attelage chargé qui part d'un bourg que l'on dépouille prend un garde, payé sur sa bourse ; il le quitte à l'arrivée.
const KEY = Object.fromEntries(SETTLEMENTS.map((T) => [T.key, T.id]));
function escort(s, Q, t) {
  const L = s.w.carts ? cartsOf(s) : [];
  for (const id in Q.e) { const c = L.find((q) => q.id === +id), [i, till, from] = Q.e[id]; if (!c || !living(s, i) || c.st === 2 || t.h >= till || (c.st === 1 && SETTLEMENTS.some((T) => T.r > 0 && T.id !== from && Math.hypot(T.x - c.x, T.y - c.y) <= T.r + 2))) { if (c) delete c.esc; delete Q.e[id]; continue; } if (!inView(s, c.x, c.y)) tripAt(s, [i], { a: [c.cx ?? c.x, c.cy ?? c.y], b: [c.cx ?? c.x, c.cy ?? c.y], h0: t.h - 1, h1: t.h }, t.h); }
  if (t.hour < 6 || t.hour > 15) return 0; let k = 0;
  for (const c of L) {
    const R = ROADS[c.r]; if (c.esc || c.st !== 0 || !R || c.c < RAID.guard * 3 || inView(s, c.x, c.y)) continue; const from = KEY[c.d > 0 ? R.a : R.b], T = SETTLEMENTS[from];
    if (!T || lossOf(s, from) < BOUNTY.loss / 2 || Math.hypot(T.x - c.x, T.y - c.y) > T.r + 14) continue; let load = 0; for (const g in c.g) load += c.g[g]; if (load < RAID.load) continue;
    const i = (stepRaids.swords ? stepRaids.swords(s, T) : undefined) ?? volunteers(s, from, 1)[0]; if (i === undefined) continue; // un mercenaire sans contrat, sinon quelqu'un du bourg
    c.c -= RAID.guard; setNpc(s, i, { copper: getNpc(s, i, N).copper + RAID.guard }); c.esc = 1; Q.e[c.id] = [i, t.h + 30, from]; k++;
    s.events.push({ t: 'escort', id: c.id, idx: i, town: from, tick: s.tick });
  }
  return k;
}
