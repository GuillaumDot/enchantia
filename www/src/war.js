// www/src/war.js — De la rancune à la guerre (pur, 0 DOM/Three/aléa). Une guerre a une cause, un coût et une fin. Chaque bourg tient le compte de
// ce qu'on lui a fait (wrong : embargo, barrage, camp débauché, messager tué, espion, parjure…), et ce compte s'efface d'un point par jour. Quand il
// déborde, son maire n'attaque pas : il exige. Un vrai messager porte l'exigence ; l'autre maire paie, ou refuse ; suivent un ultimatum de cinq
// jours, où l'on cherche des alliés, puis la guerre, ou la reculade. Un messager tué en route, et c'est la guerre pour rien : on croit l'autre coupable.
// État : s.w.pw.gr = { 'a>b': [points, cause, jour] } ; .wr = [[a, b, étape, jour, cause, avance de a (-100 à 100), usure de a, usure de b,
// exigence, montant, alliés de a, alliés de b]]. Étapes : 1 exigence portée, 2 ultimatum, 3 guerre, 4 pourparlers.
// LINK (fil batailles et sièges) : warsOf, sideOf, warsDay.fight(s, w) -> avance de a ce jour ; rien d'autre à lire pour jouer les armes.
import { SETTLEMENTS } from './settlement.js';
import { townOf } from './economy.js';
import { tie, warm, WHY, townIds, pactOf, banned } from './amity.js';
import { shut } from './amity_pact.js';
import { send, missionFrom } from './amity_envoy.js';
import { pwOf, pwCheck, waysTo, campsOf } from './power.js';
import { holdOf } from './power_flow.js';
import { chiefMind, hears, AIM } from './chief.js';
import { CROWN } from './crown.js';
import { moodsOf, nudge } from './clans.js';
import { embargoOf, blockadeOf, embargo } from './econ_war.js';
import { alliesOf, bound, perjure, lordOf, trustOf, dropTreaty, treatyOf, TR } from './treaty.js';
import { patronOf } from './power_camp.js';
import { herald, PN } from './power_lines.js';
import { forceOf, standDown } from './war_day.js';

export const W = Object.freeze({ a: 0, b: 1, st: 2, d: 3, why: 4, sc: 5, wa: 6, wb: 7, ask: 8, n: 9, A: 10, B: 11 });
export const CAS = Object.freeze({ feud: 1, embargo: 2, block: 3, hunger: 4, camp: 5, oath: 6, envoy: 7, spy: 8, forged: 9, glory: 10, hostage: 11, shut: 12, crime: 13, vassal: 14, unpaid: 15, brig: 16, corner: 17 });
export const ASK = Object.freeze({ coins: 1, open: 2, camp: 3, kneel: 4 });
export const WAR = Object.freeze({ claim: 30, pace: 3, wait: 6, ultimatum: 5, max: 2, rest: 24, start: 10, dare: 0.75, claimKind: 5, allyKind: 6, envy: 3, want: 1.5, dream: 2, brood: 45, keep: 24, sworn: 45, sure: 1.4, home: 0.2 });
const list = (s) => (s.w && s.w.pw && s.w.pw.wr) || [], key = (a, b) => a + '>' + b;

export const warsOf = (s, st = 3) => list(s).filter((w) => w[2] >= st);
export const quarrelOf = (s, id) => list(s).find((w) => w[0] === id || w[1] === id) || null; // un bourg ne mène qu'une querelle à la fois
export const sideOf = (w, id) => (w[0] === id || w[10].includes(id) ? 1 : w[1] === id || w[11].includes(id) ? -1 : 0);
export const atWar = (s, a, b) => warsOf(s).some((w) => sideOf(w, a) * sideOf(w, b) < 0);
export const foesOf = (s, id) => { const out = []; for (const w of warsOf(s)) { const k = sideOf(w, id); if (k) out.push(...(k > 0 ? [w[1], ...w[11]] : [w[0], ...w[10]])); } return out; };

// -- Le compte des torts -------------------------------------------------------------------------------------------------------------------------
export function wrong(s, victim, by, pts, why, x) { if (victim === by || !(victim >= 0 && victim < 100) || !(by >= 0 && by < 100)) return 0; const P = pwOf(s), G = P.gr || (P.gr = {}), k = key(victim, by), o = G[k]; const n = [Math.min(90, (o ? o[0] : 0) + pts), o && o[0] > pts ? o[1] : why, s.day], c = x ?? (o ? o[3] : undefined); if (c !== undefined) n[3] = c; G[k] = n; return n[0]; } // x : le camp débauché
const board = (s, id) => { const t = townOf(s, id); return t && t.pop ? (t.g[0] + t.g[1] + t.g[2] + t.g[3]) / t.pop : 0; }; // vivres par tête
// Ce qui ronge un maire sans qu'on lui ait rien fait : le ventre creux regarde le grenier du voisin ; le glorieux, le voisin le plus faible.
function brood(s) {
  for (const a of townIds()) {
    const m = chiefMind(s, a), t = townOf(s, a); if (m.i < 0 || !t || (t.want < 2 && m.aim !== AIM.glory)) continue; const G = pwOf(s).gr || {}, old = (b) => (G[key(a, b)] || [0])[0], N = townIds().filter((b) => b !== a && townOf(s, b).pop && !bound(s, a, b) && !pactOf(s, a, b) && waysTo(a, b).length && waysTo(a, b).length < 4);
    const pickBy = (f) => { let q = -1, v = 0; for (const b of N) { const x = f(b); if (x > v) { v = x; q = b; } } return q; }, full = board(s, a);
    if (t.want >= 2) { const b = pickBy((q) => { const n = board(s, q); return n >= full + WAR.want && townOf(s, q).want < t.want ? n + (old(q) ? 2 : 0) : 0; }); if (b >= 0 && old(b) < WAR.brood) wrong(s, a, b, WAR.envy, CAS.hunger); }
    if (m.aim === AIM.glory) { const b = pickBy((q) => { const o = oddsOf(s, a, q); return o >= 1.2 && lordOf(s, q) !== a && tie(s, a, q) < 10 ? 10 + (old(q) ? 5 : 0) - Math.min(9, forceOf(s, q)) : 0; }); if (b >= 0 && old(b) < WAR.brood) wrong(s, a, b, WAR.dream, CAS.glory); }
  }
}
function griefDay(s) { brood(s); const G = pwOf(s).gr; if (!G) return; for (const k in G) if (--G[k][0] < 1) delete G[k]; const K = Object.keys(G); if (K.length > WAR.keep) for (const k of K.sort((x, y) => G[x][0] - G[y][0]).slice(0, K.length - WAR.keep)) delete G[k]; if (!K.length) delete pwOf(s).gr; }
// Ce que a a sur le cœur contre b, tel que son maire le pèse : [points, cause].
export function griefOf(s, a, b, raw = false) { // raw : sans compter ce qui les lie
  const m = chiefMind(s, a), v = tie(s, a, b), o = ((s.w.pw || {}).gr || {})[key(a, b)], t = townOf(s, a), u = townOf(s, b), L = []; if (m.i < 0 || !u) return [0, 0];
  const add = (p, why) => { if (p) L.push([p, why]); }; if (v < -30) add(Math.round((-v - 30) * 0.5), CAS.feud); if (o) add(o[0], o[1]);
  if (embargoOf(s, b, a)) add(10, CAS.embargo); if (blockadeOf(s, b, a)) add(16, CAS.block); if (banned(s, a, b)) add(6, CAS.shut);
  let sum = L.reduce((x, y) => x + y[0], 0); if (!sum) return [0, 0]; const why = L.sort((x, y) => y[0] - x[0])[0][1]; sum += (m.war - 1) * 6 - (m.aim === AIM.faith || m.aim === AIM.people ? 8 : 0) - (t.want >= 4 && why !== CAS.hunger ? 8 : 0) + (moodsOf(s, a)[3] >= 70 ? 4 : 0) - (moodsOf(s, a)[4] < 25 ? 6 : 0);
  if (m.aim === AIM.crown) sum += b === CROWN.seat ? -14 : (((s.w.rk || {}).ur || {})[b] || [0])[0] >= 40 ? 6 : 0; // qui veut plaire au roi épargne son siège et mord ceux qui grondent contre lui
  if (!raw) { if (pactOf(s, a, b)) sum -= pactOf(s, a, b)[2] === 3 ? 14 : 30; if (bound(s, a, b)) sum -= 40; } else if (lordOf(s, a) === b) sum += 8; sum -= Math.round(holdOf(s, b, a) * 20); return [Math.max(0, Math.round(sum)), why]; // on ne mord pas la main qui vous nourrit
}
// a a-t-il l'oeil sur b : voisin d'une seule route, lié, en guerre, un espion sur place, ou une nouvelle fraîche de lui. Sinon il compte ses toits.
export const eyes = (s, a, b) => a === b || waysTo(a, b).length === 1 || bound(s, a, b) || atWar(s, a, b) || ((s.w.pw || {}).sp || []).some((p) => p[1] === a && p[2] === b) || hears(s, a, 'pw', (x) => herald.about(x, b), 8).length > 0;
export const seenForce = (s, a, b) => (eyes(s, a, b) ? forceOf(s, b) : 0.5 + ((townOf(s, b) || {}).pop | 0) * WAR.home);
// Le rapport des forces tel qu'on le voit de chez a : ses hommes et ses alliés contre ceux de b, et les alliés de b dont on a entendu parler.
export const oddsOf = (s, a, b) => { const sum = (id, foe) => seenForce(s, a, id) + alliesOf(s, id).filter((q) => q !== foe && (id === a || q === a || eyes(s, a, id))).reduce((x, q) => x + seenForce(s, a, q) * 0.5 * trustOf(s, q, a), 0); return sum(a, b) / Math.max(1, sum(b, a)); };

// -- L'exigence -----------------------------------------------------------------------------------------------------------------------------------
export function askOf(s, a, b, why) { // ce que a demande à b : [genre, montant ou camp]
  const m = chiefMind(s, a), u = townOf(s, b), g = ((s.w.pw || {}).gr || {})[key(a, b)]; if (why === CAS.camp && g && g[3] !== undefined && patronOf(s, g[3]) === b) return [ASK.camp, g[3]]; if (embargoOf(s, b, a) || blockadeOf(s, b, a)) return [ASK.open, 0];
  if (m.aim === AIM.glory && oddsOf(s, a, b) > 1.5) return [ASK.kneel, 5]; return [ASK.coins, Math.max(20, Math.min(160, Math.round(Math.max(0, u.c) * 0.12)))];
}
export function claim(s, a, b, why, by = -1, betray = false) { // betray : il rompt son serment, mais seulement une fois le messager parti
  if (quarrelOf(s, a) || quarrelOf(s, b) || (pactOf(s, a, b) && !betray) || list(s).length >= WAR.max + 1) return null; const [ask, n] = askOf(s, a, b, why); if (by !== a && !send(s, a, b, WAR.claimKind)) return null; if (betray) breakOath(s, a, b);
  const P = pwOf(s), w = [a, b, by === a ? 2 : 1, s.day, why, 0, 0, 0, ask, n, [], []]; (P.wr || (P.wr = [])).push(w); herald(s, PN.claim, [a, b, ask, n, why], a, 1); s.events.push({ t: 'claim', k: 'sent', from: a, town: b, ask, n, why, tick: s.tick }); return w;
}
export const closeWar = (s, w) => { const P = pwOf(s); P.wr = list(s).filter((x) => x !== w); if (!P.wr.length) delete P.wr; P.rs = Object.assign(P.rs || {}, { [w[0]]: s.day, [w[1]]: s.day }); for (const id of [w[0], w[1], ...w[10], ...w[11]]) standDown(s, id); }; // rs : on souffle avant de recommencer
// b cède-t-il ? Il compte les hommes, regarde son grenier et son caractère.
export function yields(s, w) { const [a, b] = w, m = chiefMind(s, b), odds = 1 / Math.max(0.05, oddsOf(s, b, a)), t = townOf(s, b); if (w[8] === ASK.coins && t.c < w[9]) return false; const nerve = 1.3 + m.war * 0.35 + (m.aim === AIM.glory ? 0.5 : 0) + (w[8] === ASK.kneel ? 1.2 : 0) - (t.want >= 3 ? 0.3 : 0) - (m.aim === AIM.people || m.aim === AIM.faith ? 0.4 : 0); return odds > nerve; }
// La réponse est venue (le messager a parlé, ou le maire a changé d'avis avant le terme).
export function answered(s, w, ok) {
  const [a, b] = w; if (!ok) { w[2] = 2; w[3] = s.day; herald(s, PN.ultimatum, [a, b, s.day + WAR.ultimatum, w[8], w[9]], b, 1); s.events.push({ t: 'claim', k: 'refused', from: a, town: b, tick: s.tick }); return; }
  if (w[8] === ASK.coins) { const t = townOf(s, b), n = Math.min(w[9], Math.max(0, Math.floor(t.c))); t.c -= n; townOf(s, a).c += n; } answered.pay && answered.pay(s, w); closeWar(s, w); warm(s, a, b, -4, WHY.war); wrong(s, b, a, 12, CAS.feud); nudge(s, b, 3, -8); nudge(s, a, 3, 5); const G = pwOf(s).gr; if (G) delete G[key(a, b)]; // on a payé, on n'oubliera pas
  if (w[8] !== ASK.kneel) herald(s, PN.yield, [b, a, w[8], w[9]], b, 1); s.events.push({ t: 'claim', k: 'paid', from: a, town: b, ask: w[8], n: w[9], tick: s.tick });
}

// q prend les armes aux côtés de id dans la guerre w, sauf lié à l'ennemi, déjà pris ailleurs, ou sans maire.
export function enlist(s, w, q, id) { const k = id === w[0] ? 10 : 11, foe = w[k === 10 ? 1 : 0]; if (q === foe || quarrelOf(s, q) || w[10].includes(q) || w[11].includes(q) || chiefMind(s, q).i < 0 || bound(s, q, foe)) return false; w[k].push(q); warm(s, q, foe, -12, WHY.war); herald(s, PN.side, [q, id, foe], q, 1); return true; }
// Une alliance jurée en pleine guerre y fait entrer celui qui la jure (treaty.swearTreaty.on).
export function joinWars(s, a, b) { for (const w of warsOf(s)) for (const [q, id] of [[a, b], [b, a]]) if (w[0] === id || w[1] === id) enlist(s, w, q, id); }

// -- La déclaration -----------------------------------------------------------------------------------------------------------------------------
export function declare(s, w) {
  const [a, b] = w; w[2] = 3; w[3] = s.day; const t = treatyOf(s, a, b); if (t && t[2] !== TR.tribute) perjure(s, a, b, CAS.feud); else if (t) dropTreaty(s, t); const p = pactOf(s, a, b); if (p) perjure(s, a, b, p[2]);
  if (declare.on) declare.on(s, a, b); const D = s.w.dpl; if (p && D.p.includes(p)) D.p.splice(D.p.indexOf(p), 1); shut(s, a, b); embargo(s, a, b, -1, 99); embargo(s, b, a, -1, 99); warm(s, a, b, -20, WHY.war);
  for (const id of [a, b]) for (const q of alliesOf(s, id)) { const m = chiefMind(s, q), foe = id === a ? b : a; if (m.word <= 1 && m.i >= 0 && !bound(s, q, foe) && !quarrelOf(s, q) && tie(s, q, id) < 45 && forceOf(s, foe) > forceOf(s, q) * 1.2) perjure(s, q, id, CAS.oath); else enlist(s, w, q, id); } // l'appel aux alliés : qui a une parole vient, qui n'en a pas trahit
  herald(s, PN.war, [a, b, w[4]], a, 2); herald(s, PN.war, [a, b, w[4]], b, 2); s.events.push({ t: 'war', k: 'start', a, b, why: w[4], tick: s.tick }); return w;
}

// Rompre ce qu'on avait juré, avant l'heure : parjure, et le pacte tombe.
export function breakOath(s, a, b) { const p = pactOf(s, a, b), D = s.w.dpl; perjure(s, a, b, p ? p[2] : CAS.feud); if (p && D.p.includes(p)) D.p.splice(D.p.indexOf(p), 1); }

// Un jour de querelles : les torts s'effacent, un maire à bout exige, un ultimatum arrive à terme.
export function claimsDay(s) {
  griefDay(s); const out = [], P = pwOf(s);
  for (const w of [...list(s)]) {
    if (w[2] < 3 && pactOf(s, w[0], w[1])) { closeWar(s, w); s.events.push({ t: 'claim', k: 'truce', from: w[0], town: w[1], tick: s.tick }); out.push([w[0], 'truce', w[1]]); continue; } // un émissaire ou le roi les a mis d'accord avant le terme
    if (chiefMind(s, w[0]).i < 0 || !townOf(s, w[1]).pop) { if (w[2] < 3) closeWar(s, w); continue; }
    if (w[2] === 1 && s.day - w[3] > WAR.wait && !missionFrom(s, w[0])) answered(s, w, yields(s, w)); // le messager n'a pas trouvé le maire : la réponse vient par lettre
    if (w[2] === 2 && s.day - w[3] >= WAR.ultimatum) { const [g] = griefOf(s, w[0], w[1]), o = oddsOf(s, w[0], w[1]), m = chiefMind(s, w[0]); if (yields(s, w)) answered(s, w, true); else if (warsOf(s).length < WAR.max && o >= WAR.dare - m.war * 0.12 && g >= WAR.claim * 0.5) { declare(s, w); out.push([w[0], 'war', w[1]]); } else { closeWar(s, w); nudge(s, w[0], 3, -10); nudge(s, w[0], 4, 4); s.events.push({ t: 'claim', k: 'bluff', from: w[0], town: w[1], tick: s.tick }); out.push([w[0], 'bluff', w[1]]); } }
  }
  if (s.day >= WAR.start) for (const a of townIds()) { // les premiers jours, chacun prend la mesure de l'autre
    const m = chiefMind(s, a), lord = lordOf(s, a); if ((s.day + a) % WAR.pace || quarrelOf(s, a) || (P.rs && s.day - (P.rs[a] ?? -99) < WAR.rest / (m.word < 2 ? 2 : 1))) continue; let best = null; // un vassal ne se dresse que contre son suzerain
    for (const b of townIds()) { const R = waysTo(a, b); if (b === a || !R.length || R.length > 4 || quarrelOf(s, b) || (lord >= 0 && b !== lord) || (P.rs && s.day - (P.rs[b] ?? -99) < WAR.rest / 2)) continue; const tied = !!pactOf(s, a, b) || bound(s, a, b), [g, why] = griefOf(s, a, b, tied); if (g >= (tied && b !== lord ? WAR.sworn : WAR.claim) && (!tied || (m.word <= (b === lord ? 2 : 1) && oddsOf(s, a, b) >= WAR.sure)) && (!best || g > best[0])) best = [g, b, why, tied]; }
    if (best && oddsOf(s, a, best[1]) >= WAR.dare - m.war * 0.12 && claim(s, a, best[1], best[2], -1, best[3])) out.push([a, 'claim', best[1]]);
  }
  for (const k in P.rs || {}) if (s.day - P.rs[k] > WAR.rest) delete P.rs[k]; if (P.rs && !Object.keys(P.rs).length) delete P.rs; return out;
}
(pwCheck.more || (pwCheck.more = [])).push((s, P) => { const ok = (i) => SETTLEMENTS[i] && SETTLEMENTS[i].r > 0; for (const w of P.wr || []) if (w.length !== 12 || !ok(w[0]) || !ok(w[1]) || w[0] === w[1] || !(w[2] >= 1 && w[2] <= 4) || !(Math.abs(w[5]) <= 100) || !(w[6] >= 0 && w[7] >= 0)) return 'guerre mal formée : ' + JSON.stringify(w); return (P.wr || []).length > WAR.max + 1 ? 'trop de guerres' : ''; });
