// www/src/merc_need.js — Qui a besoin d'épées, et combien il peut mettre (pur, 0 DOM/Three/aléa). Rien n'est tiré au sort : chaque demande
// vient de l'état du monde. Un bourg qu'on saigne (pertes, bandes, lieux occupés, brouille avec un voisin) et que sa garde ne couvre pas
// cherche des gardes ; une prime que personne ne décroche appelle des chasseurs ; le roi soudoie des épées quand un prétendant se lève, ou
// pour un bourg trop pauvre ; le prétendant fait de même ; un chef de bande achète la paix de ceux qu'on paie contre lui.
// Demande : { id, t ('guard' | 'hunt' | 'crown' | 'rebel' | 'truce'), by (qui paie : ['t', bourg] | ['c'] | ['p'] | ['g', groupe]), at (bourg),
//   n (hommes voulus), j (jours), x, y (d'où vient la menace), g (groupe visé, -1), mx (au plus, en cuivres), sc (urgence), why, ld (île), to (compagnie visée) }
//   townNeed(s, id) -> { sc, why, x, y, g }      demandsOf(s) les demandes du jour (une fois par jour)      demandsOf.src : celles des autres domaines
import { getNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { transientOf } from './climate.js';
import { townPlight, groupsOf, recOf } from './causes.js';
import { townOf } from './economy.js';
import { armyAt } from './army.js';
import { CROWN, realmOf } from './crown.js';
import { pretenderOf, ralliedTowns } from './uprising.js';
import { lossOf, loopAt, homeOf } from './zone_ledger.js';
import { bountiesOf } from './zone_bounty.js';
import { farmPlaces } from './farm_haul.js';
import { tiesWith } from './amity.js';
import { FI } from './zone_state.js';
import { mercAt, landOf } from './merc.js';

const N = {}, TOWNS = SETTLEMENTS.filter((t) => t.r > 0);
// floor : urgence qui fait chercher ; keep : cuivres par habitant que la caisse garde ; part : part du reste qu'on y met ; fair : ce qu'un homme
// vaut par jour ; loss, held, feud, soldier : poids des pertes, d'un lieu occupé, d'une brouille, d'un soldat déjà là ; reach : qui y va, en cases
export const NEED_M = Object.freeze({ floor: 14, keep: 3, part: 0.4, fair: 3.2, loss: 7, held: 18, feud: 9, soldier: 4, wild: 4, days: [4, 8], men: [2, 6], bounty: 2, hero: 3, king: 320, bribe: 40 });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), HUMAN = { band: 1, hold: 1, gang: 1 };

// Ce qui pèse sur le bourg id, chiffré : pertes de la semaine, bandes et bêtes, lieux occupés, brouilles, moins ceux qui le gardent déjà.
export function townNeed(s, id) {
  const T = SETTLEMENTS[id], L = townPlight(s, id), Q = loopAt(s), I = groupsOf(s), loss = lossOf(s, id), o = { sc: loss / NEED_M.loss, why: loss > 20 ? 'loss' : '', x: T.x, y: T.y, g: -1 };
  let top = 0; for (const c of L) { const v = c.harm * (HUMAN[c.kind] ? 8 : NEED_M.wild); o.sc += v; if (v > top) { top = v; o.why = c.kind; o.x = c.x; o.y = c.y; o.g = c.id; } }
  if (Q) {
    for (const p of farmPlaces()) if (p.town === id && Q.o[p.key]) { o.sc += NEED_M.held; o.why = 'held'; o.x = p.x; o.y = p.y; o.g = Q.o[p.key][0]; }
    if (o.g < 0 && Q.t[id] && Q.t[id][1] >= 0) { const g = I.G.get(Q.t[id][1]), i = homeOf(s, Q.t[id][1]); if (g) { o.g = g.id; o.x = g.x; o.y = g.y; } else if (i >= 0) { o.x = s.w.zn.f[i][FI.X]; o.y = s.w.zn.f[i][FI.Y]; } }
  }
  if (s.w && s.w.dpl) { const f = tiesWith(s, id).filter((x) => x.rank <= -2); o.sc += f.length * NEED_M.feud; if (f.length && !o.why) { o.why = 'feud'; o.x = SETTLEMENTS[f[0].id].x; o.y = SETTLEMENTS[f[0].id].y; } }
  for (const f of townNeed.more) f(s, id, o); if (o.sc > 0) o.sc -= armyAt(s, T.x, T.y, T.r + 8) * NEED_M.soldier; o.sc = Math.max(0, Math.round(o.sc)); return o;
}
townNeed.more = []; // la guerre (war_day.js) : f(s, id, o) ajoute à o.sc et dit pourquoi (o.why, o.x, o.y)
// Ce que la caisse du bourg peut y mettre : jamais ce dont ses gens ont besoin.
export const canPay = (s, id) => { const t = townOf(s, id); return t ? Math.max(0, Math.floor((t.c - (t.pop || 0) * NEED_M.keep) * NEED_M.part)) : 0; };

export function demandsOf(s) {
  const W = transientOf(s), M = mercAt(s); if (W.mcd && W.mcd.d === s.day) return W.mcd.L;
  const L = [], R = s.w && s.w.rk ? realmOf(s) : null, I = groupsOf(s), on = M ? Object.entries(M.g).filter(([, C]) => C.k) : [], pr = pretenderOf(s), hired = (id, t) => on.some(([, C]) => C.k.at === id && C.k.t === t);
  const add = (d) => { d.ld ??= landOf(SETTLEMENTS[d.at].x, SETTLEMENTS[d.at].y); L.push(d); };
  let poor = null;
  for (const T of TOWNS) { // des gardes : le bourg paie, ou personne
    if (hired(T.id, 'guard')) continue; const q = townNeed(s, T.id); if (q.sc < NEED_M.floor) continue;
    const mx = canPay(s, T.id), d = { id: `g${T.id}`, t: 'guard', by: ['t', T.id], at: T.id, n: clamp(1 + Math.round(q.sc / 10), ...NEED_M.men), j: clamp(3 + Math.round(q.sc / 12), ...NEED_M.days), x: q.x, y: q.y, g: q.g, mx, sc: q.sc, why: q.why };
    add(d); if (mx < 30 && (!poor || q.sc > poor.sc)) poor = d;
  }
  if (R && poor && pr < 0 && R.c > NEED_M.king) { poor.by = ['c']; poor.mx = Math.floor((R.c - NEED_M.king / 2) * 0.2); } // le plus mal loti des bourgs sans le sou : la couronne avance les cuivres
  for (const b of bountiesOf(s)) { // une prime que nul n'a décrochée
    const g = I.G.get(b.grp); if (!g || b.out || s.day - b.day < NEED_M.bounty + ((s.quests || []).some((q) => !q.done && q.w === `prime:${b.town}:${b.grp}`) ? NEED_M.hero : 0)) continue;
    add({ id: `h${b.town}:${b.grp}`, t: 'hunt', by: ['t', b.town], at: b.town, n: g.n, j: 3, x: g.x, y: g.y, g: b.grp, mx: b.rw, sc: 30, why: (recOf(s, b.grp) || {}).k || 'band' });
  }
  if (R && pr >= 0) { // le trône : deux bourses, une seule compagnie sera la plus chère
    const T = SETTLEMENTS[CROWN.seat], home = s.ext[pr] && SETTLEMENTS[s.ext[pr].town] && SETTLEMENTS[s.ext[pr].town].r > 0 ? s.ext[pr].town : CROWN.seat, sc = 20 + Math.round(R.pr[2] / 2); let c = Math.floor(getNpc(s, pr, N).copper / 2); for (const id in ralliedTowns(s, R)) c += Math.floor(canPay(s, +id) / 2);
    if (!hired(CROWN.seat, 'crown')) add({ id: 'c', t: 'crown', by: ['c'], at: CROWN.seat, n: 6, j: 6, x: T.x, y: T.y, g: -1, mx: Math.floor(Math.max(0, R.c) * 0.3), sc, why: 'crown' });
    if (!on.some(([, C]) => C.k.t === 'rebel')) add({ id: 'p', t: 'rebel', by: ['p'], at: home, n: 6, j: 6, x: T.x, y: T.y, g: -1, mx: c, sc, why: 'rebel' });
  }
  for (const [gid, C] of on) { // celui qu'on vient chercher préfère payer
    const r = C.k.g >= 0 && recOf(s, C.k.g); if (!r || C.k.t === 'truce' || !HUMAN[r.k] || (r.c | 0) < NEED_M.bribe || !I.G.has(C.k.g)) continue; const g = I.G.get(C.k.g);
    add({ id: `b${C.k.g}`, t: 'truce', by: ['g', C.k.g], at: C.k.at, n: 0, j: 5, x: g.x, y: g.y, g: C.k.g, mx: Math.floor(r.c * 0.6), sc: 25, why: r.k, to: +gid });
  }
  for (const f of demandsOf.src) for (const d of f(s) || []) add(d); // les autres domaines (merc_need.demandsOf.src.push) : même forme, by = ['g', groupe] si une bande paie
  W.mcd = { d: s.day, L }; return L;
}
demandsOf.src = [];
demandsOf.reset = (s) => { delete transientOf(s).mcd; }; // le besoin vient de changer (contrat signé, payeur ruiné)
// Ce que l'employeur offre aujourd'hui à une compagnie de `n` hommes : le prix du jour, monté par l'urgence et par l'attente, sous ce qu'il a.
demandsOf.bid = (D, n, waited = 0) => (D.t === 'hunt' ? D.mx : D.t === 'truce' ? Math.floor(D.mx * Math.min(1, 0.7 + waited * 0.1)) : Math.min(D.mx, Math.round(NEED_M.fair * (1 + D.sc / 60) * (1 + 0.12 * Math.min(6, waited)) * Math.min(n, D.n + 1) * D.j)));
