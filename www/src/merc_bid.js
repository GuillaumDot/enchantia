// www/src/merc_bid.js — Le marché des épées (pur, 0 DOM/Three/aléa). À l'aube, chaque compagnie pèse les demandes du jour (merc_need.js) : ce
// qu'on lui offre, moins ce que l'affaire lui coûte (solde de tous, vivres, route, hommes qu'on y laissera). Elle signe avec le plus offrant,
// au prix du second plus un cuivre, jamais sous ce qu'elle demande. Le caractère du capitaine compte : l'honnête homme ne se vend pas à une
// bande et fait un prix à qui saigne ; l'avide lâche son employeur quand on lui offre moitié plus que ce qui lui reste à toucher.
//   askOf(s, gid, D) -> { ask, cost, no } (no : pourquoi il refuse)    offersOf(s, gid) les offres du jour, la meilleure d'abord
//   auction(s) -> [{ gid, D, p, over }] les marchés conclus (merc_work.sign les exécute)
import { willOf } from './mind_will.js';
import { SETTLEMENTS } from './settlement.js';
import { groupsOf, recOf } from './causes.js';
import { forceOf } from './zone_ledger.js';
import { demandsOf } from './merc_need.js';
import { MERC, mercAt, crewOf, captainOf, landOf } from './merc.js';

// food : cuivres de vivres par homme et par jour quand personne ne les nourrit ; road : cases par jour de marche ; reach : au-delà, on n'y va pas ;
// dead : ce que coûte un homme perdu ; over, gain : ce qu'il faut offrir de plus à qui a déjà signé ; grudge : jours de rancune envers un mauvais payeur ;
// loot : part du magot d'une bande sur laquelle on compte ; trust : ce qu'on offre
// encore à une compagnie sans parole (tout son prix dès le renom ordinaire) ; idle : ce qu'on rabat par jour sans ouvrage (cinq au plus, jamais sous le coût)
export const BID = Object.freeze({ food: 2, road: 500, reach: 420, dead: 24, margin: 1.05, greed: 0.45, kind: 0.2, over: 1.5, gain: 16, trust: 0.55, grudge: 20, sly: 0.6, war: 0.35, just: 0.55, odds: 0.45, loot: 0.4, idle: 0.05 });

export function askOf(s, gid, D) {
  const M = mercAt(s), C = M.g[gid], L = crewOf(s, gid), n = L.length, cap = captainOf(s, gid), T = SETTLEMENTS[D.at], o = { ask: 0, cost: 0, no: '' }; if (cap < 0 || n < MERC.low) return { ...o, no: 'few' };
  const W = willOf(s, cap), d = Math.hypot(T.x - C.x, T.y - C.y);
  if (D.to !== undefined && D.to !== +gid) return { ...o, no: 'other' };
  if (D.ld !== landOf(C.x, C.y) || d > BID.reach) return { ...o, no: 'far' };
  if (D.by[0] === 't' && M.b[D.by[1]] !== undefined && s.day - M.b[D.by[1]] < BID.grudge) return { ...o, no: 'owed' };
  if (C.no && C.no[D.at] !== undefined && s.day - C.no[D.at] < BID.grudge) return { ...o, no: 'shame' };
  if ((D.t === 'truce' || D.by[0] === 'g') && W.kind >= BID.just) return { ...o, no: 'just' };
  const days = D.j + d / BID.road, fed = D.t === 'guard' || D.t === 'crown' || D.t === 'rebel'; let risk = D.sc * 0.3, loot = 0;
  if (D.t === 'hunt') { const g = groupsOf(s).G.get(D.g), A = forceOf(s, L), B = g ? forceOf(s, g.ids) : 0, p = (A * A) / Math.max(1, A * A + B * B); if (!g || p < BID.odds) return { ...o, no: 'odds' }; risk = (1 - p) * n * 0.5 * BID.dead; loot = p * BID.loot * ((recOf(s, D.g) || {}).c | 0); }
  o.cost = Math.round(n * (D.t === 'truce' ? MERC.idle : MERC.wage) * days + (fed ? 0 : n * BID.food * days * 0.5) + (D.t === 'truce' ? 0 : risk) - loot);
  o.cost = Math.max(2, o.cost); o.ask = Math.max(4, o.cost, Math.round(o.cost * (1 - BID.idle * Math.min(5, C.k ? 0 : C.id | 0)) * (BID.margin + BID.greed * W.greed - (D.t === 'guard' ? BID.kind * W.kind : 0)) * (0.86 + C.rp / 320))); return o;
}

const waited = (M, D, day) => (M.wa && M.wa[D.id] !== undefined ? day - M.wa[D.id] : 0);
// Qui trahit perd son crédit : un employeur honnête offre moins à qui ne tient pas parole.
const trustOf = (C, D) => (D.by[0] === 'g' ? 1 : Math.min(1, BID.trust + C.rp / 100));
// Les offres faites à la compagnie gid aujourd'hui : [{ D, bid, ask, cost, net, ok }], la plus rentable d'abord.
export function offersOf(s, gid) {
  const M = mercAt(s), n = crewOf(s, gid).length, out = [];
  for (const D of demandsOf(s)) { const a = askOf(s, gid, D); if (a.no) continue; const bid = Math.floor(demandsOf.bid(D, n, waited(M, D, s.day)) * trustOf(M.g[gid], D)); if (bid > 0) out.push({ D, bid, ask: a.ask, cost: a.cost, net: bid - a.cost, ok: bid >= a.ask }); }
  return out.sort((a, b) => b.net - a.net || (a.D.id < b.D.id ? -1 : 1));
}
// Ce que le contrat en cours vaut encore à la compagnie.
export const restOf = (s, C, n) => (C.k ? C.k.p - C.k.pd - n * MERC.wage * Math.max(0, C.k.u - s.day) : 0);

export function auction(s) {
  const M = mercAt(s), all = [], out = [], taken = {}, busy = {}; if (!M) return out;
  for (const gid in M.g) {
    const C = M.g[gid], n = crewOf(s, gid).length, cap = captainOf(s, gid); if (cap < 0 || C.w || (C.k && C.k.t === 'hunt')) continue; const W = willOf(s, cap), held = C.k ? Math.max(10, restOf(s, C, n)) * BID.over + BID.gain : 0; // ce qu'il faut leur laisser pour qu'ils lâchent leur parole
    if (C.k && C.k.by[0] === 'h') continue; // le héros a payé d'avance : parole tenue
    const L = offersOf(s, gid).filter((q) => q.ok && (!C.k || (W.greed >= (q.D.why === 'war' ? BID.war : BID.sly) && q.D.by.join() !== C.k.by.join() && q.net >= held))); // on ne trahit pas un employeur pour son propre argent
    for (const q of L) all.push({ gid: +gid, q, L, held, over: !!C.k });
  }
  all.sort((a, b) => b.q.net - a.q.net || a.gid - b.gid);
  for (const m of all) { // le prix se fixe ici : une offre déjà prise par d'autres ne fait plus monter l'enchère
    const q = m.q; if (busy[m.gid] || taken[q.D.id]) continue; const alt = m.L.find((x) => x !== q && !taken[x.D.id]); busy[m.gid] = 1; taken[q.D.id] = 1;
    out.push({ gid: m.gid, D: q.D, p: Math.max(q.ask, Math.min(q.bid, q.cost + Math.max(m.held, alt ? alt.net : 0) + 1)), over: m.over, second: alt ? alt.D : null });
  }
  // qui n'a trouvé personne attendra demain et montera son offre ; un pays qui appelle en vain finit par faire lever une compagnie (merc_life.js)
  const wa = {}, z = {}; for (const D of demandsOf(s)) if (!taken[D.id]) { wa[D.id] = M.wa && M.wa[D.id] !== undefined ? M.wa[D.id] : s.day; const k = SETTLEMENTS[D.at].zone; if (D.mx >= 30 && D.t !== 'truce') z[k] = 1; }
  M.wa = wa; for (let k = 1; k <= 5; k++) { if (z[k]) M.u[k] = (M.u[k] | 0) + 1; else delete M.u[k]; }
  return out;
}
