// www/src/uprising.js — Révolte et prétendant (pur, 0 DOM/Three/aléa). Un roi qui ne paie plus sa troupe, dont le trésor sonne creux
// et dont les bourgs grondent ne tient plus : quelqu'un se lève (le capitaine d'une garnison impayée, sinon le meneur d'une guilde, sinon
// le plus riche marchand du bourg le plus en colère). Les bourgs en colère se rallient à lui et refusent la dîme ; quand sa cause
// l'emporte sur la Garde royale, il marche sur Brumeval et prend le trône. Le roi déchu part, le nouveau roi efface les arriérés,
// renvoie au guet de leur bourg les soldats qu'il ne peut solder et allège la dîme. Si le roi se reprend, le prétendant renonce ;
// si la Garde tient, la révolte est brisée et son meneur en geôle. Après quoi le royaume souffle (grâce) avant une autre levée.
// État : R.pr = [index, entityId, soutien 0..100, jour de la levée], R.pz = jour où la dernière révolte a pris fin.
import { getNpc, setNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { CROWN, alive, chronicle, manor, kingOf } from './crown.js';
import { ARMY } from './army.js';
import { tradeOf } from './livelihood.js';
import { outfitNpc } from './outfit.js';
import { townOf } from './economy.js';

// angry : colère qui rallie un bourg ; rise : bourgs en colère pour qu'on se lève ; march : soutien qui fait marcher sur la capitale ;
// pace : soutien gagné au plus par jour (une révolte se voit venir) ; give : jours sans cause avant de renoncer ; jail : jours de geôle
// du meneur vaincu ; grace : jours de répit après une révolte ; gift : part des caisses ralliées offerte au nouveau roi (joyeux avènement).
export const RISING = Object.freeze({ angry: 35, rise: 2, march: 100, pace: 8, give: 4, jail: 6, grace: 20, gift: 0.15 });
const N = {}, TOWNS = SETTLEMENTS.filter((t) => t.r > 0);
const angryTowns = (R) => TOWNS.filter((T) => T.id !== CROWN.seat && R.ur[T.id] && R.ur[T.id][0] >= RISING.angry).map((T) => T.id);
const unpaidUnits = (R) => R.u.filter((u) => !u.r && u.n >= ARMY.mutiny);
const sameBeing = (s, P) => P && alive(s, P[0]) && getNpc(s, P[0], N).entityId === P[1];

// Le prétendant debout, ou -1.
export function pretenderOf(s) { const R = s.w && s.w.rk; return R && sameBeing(s, R.pr) ? R.pr[0] : -1; }
// Bourgs ralliés au prétendant : ils ne versent plus la dîme au roi (realm.js les traite comme en grève). { id: 1 }
export function ralliedTowns(s, R) { const out = {}; if (!sameBeing(s, R.pr)) return out; for (const id of angryTowns(R)) out[id] = 1; return out; }

function pickPretender(s, R) {
  let best = -1, bn = 0;
  R.u.forEach((u) => { if (!u.r && u.n >= ARMY.mutiny && alive(s, u.c) && u.b > bn) { bn = u.b; best = u.c; } }); // le capitaine d'une troupe sans solde
  if (best >= 0) return best;
  let ba = -1;
  for (const id in R.ur) { const u = R.ur[id]; if (u[2] === 1 && alive(s, u[3]) && u[0] > ba) { ba = u[0]; best = u[3]; } } // le meneur de la guilde la plus en colère
  if (best >= 0) return best;
  const T = angryTowns(R).sort((a, b) => R.ur[b][0] - R.ur[a][0])[0]; let bc = -1; if (T === undefined) return -1;
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || e.town !== T || e.site !== undefined || !alive(s, i) || i === s.playerIdx) continue; const n = getNpc(s, i, N); if (n.copper > bc && ['merchant', 'innkeeper'].includes(tradeOf(s, i, n, e))) { bc = n.copper; best = i; } }
  return best;
}

// Le jour de la révolte (realm.js, après la colère des bourgs). ctx = { might, ro, cost }. Retourne le code du jour ('' sinon).
export function stepUprisingDay(s, R, ctx) {
  const k = kingOf(s), angry = angryTowns(R), mut = unpaidUnits(R);
  if (R.pr && !sameBeing(s, R.pr)) { chronicle(s, R, 'pretender_end', CROWN.seat); R.pr = null; return 'pretender_end'; } // le prétendant est mort
  if (k < 0) { R.pr = null; return ''; } // trône vide : la succession (crown.js) passe d'abord
  if (!R.pr) {
    if (R.pz && s.day - R.pz < RISING.grace) return ''; // le royaume souffle après une révolte
    const broke = R.c < ctx.cost, weak = (broke ? 1 : 0) + (mut.length ? 1 : 0) + (angry.length >= RISING.rise + 1 ? 1 : 0);
    if (weak < 2 || angry.length < RISING.rise) return '';
    const i = pickPretender(s, R); if (i < 0) return '';
    R.pr = [i, getNpc(s, i, N).entityId, 10, s.day]; s.ext[i].plot = 'pr';
    chronicle(s, R, 'pretender', s.ext[i].town ?? CROWN.seat); s.events.push({ t: 'crisis', crisis: 'rebellion', loc: (SETTLEMENTS[s.ext[i].town] || {}).key || '', day: s.day, tick: s.tick, real: 1 });
    return 'pretender';
  }
  const P = R.pr, royal = ctx.ro[0] ? ctx.ro[0].length : 0, guardPaid = !(R.u[0] && R.u[0].n);
  const sw = stepUprisingDay.swords ? stepUprisingDay.swords(s) : 0; // les compagnies soudoyées : au roi (+), au prétendant (-) (merc_work.swordsOf)
  const gain = !mut.length && angry.length < RISING.rise ? -15 : angry.length * 2 + mut.length * 3 + Math.max(0, 14 - ctx.might - sw) - (guardPaid && royal >= 2 ? 6 : 0);
  P[2] = Math.max(0, Math.min(RISING.march, P[2] + Math.min(RISING.pace, gain)));
  if (!P[2] && s.day - P[3] >= RISING.give) return giveUp(s, R, P);
  if (P[2] < RISING.march) return '';
  let rebels = angry.length * 2; for (const u of mut) rebels += ctx.ro[R.u.indexOf(u)].length; // la troupe impayée passe au prétendant
  const loyal = (guardPaid ? royal * 2 : royal) + Math.max(0, sw); rebels += Math.max(0, -sw);
  return rebels > loyal ? usurp(s, R, P, ctx, mut) : crushed(s, R, P);
}

function giveUp(s, R, P) { const e = s.ext[P[0]]; if (e && e.plot === 'pr') delete e.plot; chronicle(s, R, 'pretender_end', e && e.town !== undefined ? e.town : CROWN.seat); R.pr = null; R.pz = s.day; return 'pretender_end'; }
function crushed(s, R, P) {
  const e = s.ext[P[0]], at = e.town ?? CROWN.seat; delete e.plot; if (!(stepUprisingDay.trial && stepUprisingDay.trial(s, P[0], at))) e.jl = s.day + RISING.jail;
  const n = getNpc(s, P[0], N); setNpc(s, P[0], { moral: Math.max(0, n.moral - 60) }); if (R.ur[at]) { R.ur[at][0] = Math.min(100, R.ur[at][0] + 10); R.ur[at][5] = 12; }
  chronicle(s, R, 'rising_crushed', at); R.pr = null; R.pz = s.day; return 'rising_crushed';
}
// Le prétendant entre au manoir : le roi déchu s'en va vivre en simple sujet, les dettes du règne passé sont effacées, la troupe
// qu'on ne peut payer rentre au guet de son bourg (ext.guet, payée par la caisse), la dîme s'allège, la colère retombe.
function usurp(s, R, P, ctx, mut) {
  const old = R.k, i = P[0], e = s.ext[i], l = manor(), T = SETTLEMENTS[CROWN.seat], plaza = [Math.round(T.x), Math.round(T.y) + 1];
  const oe = s.ext[old]; if (oe) { delete oe.job; delete oe.house; oe.deposed = s.day; oe.home = plaza; oe.work = plaza; if (s.rt) s.rt[old] = null; outfitNpc(s, old); } // le roi déchu : ext.deposed (ext.was = la vie d'avant d'un brigand, cause_acts.js)
  R.u.forEach((u) => { if (u.c === i) u.c = -1; });
  delete e.unit; delete e.rank; delete e.plot; delete e.guet; e.job = 'king'; e.cls = 1; if (e.town !== T.id) e.nat ??= e.town ?? -1; e.town = T.id; e.wf = plaza; e.hearth = plaza; manor.sit(e);
  if (s.rt) s.rt[i] = null; outfitNpc(s, i);
  const ral = ralliedTowns(s, R), pn = getNpc(s, i, N), half = pn.copper >> 1; setNpc(s, i, { copper: pn.copper - half }); R.c += half; // sa bourse et le don des bourgs ralliés
  for (const id in ral) { const t = townOf(s, +id); if (t) { const g = Math.max(0, Math.floor((t.c - CROWN.floor * t.pop) * RISING.gift)); t.c -= g; R.c += g; } }
  R.k = i; R.ke = P[1]; R.pr = null; R.pz = s.day; chronicle(s, R, 'usurped', CROWN.seat);
  for (const u of mut) { const uid = R.u.indexOf(u); for (const j of ctx.ro[uid] || []) if (j !== u.c && j !== i && s.ext[j]) { delete s.ext[j].unit; delete s.ext[j].rank; s.ext[j].guet = 1; } }
  for (const u of R.u) { u.o = 0; u.n = 0; }
  R.tax = Math.min(R.tax, 1); R.cn = s.day;
  for (const id in R.ur) { const u = R.ur[id]; u[0] = Math.max(0, u[0] - 30); if (u[2]) { u[1] = 0; u[2] = 0; u[4] = s.day; } }
  return 'usurped';
}
