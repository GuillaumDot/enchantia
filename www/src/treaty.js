// www/src/treaty.js — La parole donnée (pur, 0 DOM/Three/aléa). Alliances, vassaux, tributs : ce que deux bourgs se jurent au-delà du commerce
// (les pactes de commerce, d'entraide et les trêves restent dans amity_pact.js). Qui trahit un serment est un parjure : sa victime ne l'oublie
// pas, et chaque bourg qui l'APPREND (la nouvelle voyage) s'en méfie : on ne lui signe plus rien, on lui prête moins, son temple gronde.
// État : s.w.pw.tr = [[a, b, genre, dernier jour, cuivres par jour, jours impayés]] (a : le plus petit numéro pour une alliance ; le suzerain ou celui
// qui reçoit sinon) ; .pj = { bourg: [parjures, jour du dernier] }.
import { townOf } from './economy.js';
import { warm, WHY, tie, pactOf, tiesOf, AMITY } from './amity.js';
import { SETTLEMENTS } from './settlement.js';
import { learn } from './tidings.js';
import { pwOf, pwCheck } from './power.js';
import { chiefMind, hears } from './chief.js';
import { clanWhy } from './clans.js';
import { herald, PN } from './power_lines.js';

export const TR = Object.freeze({ ally: 1, vassal: 2, tribute: 3 });
export const OATH = Object.freeze({ ally: 40, tribute: 16, vassal: 9999, max: 9, fade: 25, sting: -25, word: -6, late: 4, doubt: 0.35 });
const L = (s) => (s.w && s.w.pw && s.w.pw.tr) || [];
export const treatiesOf = (s, id) => L(s).filter((t) => t[0] === id || t[1] === id);
export const treatyOf = (s, a, b, k = 0) => L(s).find((t) => ((t[0] === a && t[1] === b) || (t[0] === b && t[1] === a)) && (!k || t[2] === k)) || null;
export const alliesOf = (s, id) => treatiesOf(s, id).filter((t) => t[2] !== TR.tribute).map((t) => (t[0] === id ? t[1] : t[0])); // un suzerain doit secours à son vassal, et l'inverse
export const lordOf = (s, id) => { const t = L(s).find((x) => x[2] === TR.vassal && x[1] === id); return t ? t[0] : -1; };
export const vassalsOf = (s, id) => L(s).filter((x) => x[2] === TR.vassal && x[0] === id).map((x) => x[1]);

// a et b se jurent k (vassal, tribut : a commande ou reçoit). at : le lieu où l'on signe. Rend le traité.
export function swearTreaty(s, a, b, k, o = {}) {
  if (a === b) return null; const P = pwOf(s), T = P.tr || (P.tr = []); if (k === TR.ally && a > b) [a, b] = [b, a]; const old = treatyOf(s, a, b); if (old) T.splice(T.indexOf(old), 1);
  if (k === TR.vassal) for (const x of T.filter((q) => q[2] === TR.vassal && q[1] === b)) { T.splice(T.indexOf(x), 1); if (swearTreaty.taken) swearTreaty.taken(s, x[0], a, b); } // on n'obéit qu'à un seul
  if (T.length >= OATH.max) { const q = T.filter((x) => x[2] === TR.ally).sort((x, y) => x[3] - y[3])[0] || (k === TR.ally ? null : T.find((x) => x[2] === TR.tribute) || T[0]); if (!q) return null; T.splice(T.indexOf(q), 1); s.events.push({ t: 'treaty', k: 'end', a: q[0], b: q[1], tick: s.tick }); } // une alliance s'oublie avant une victoire
  const t = [a, b, k, s.day + (o.days || (k === TR.ally ? OATH.ally : k === TR.vassal ? OATH.vassal : OATH.tribute)), o.pay | 0, 0]; T.push(t);
  if (k === TR.ally) warm(s, a, b, 14, WHY.pact); herald(s, k === TR.ally ? PN.ally : k === TR.vassal ? PN.vassal : PN.tribute, [a, b, o.pay | 0], o.at ?? b, k === TR.ally ? 1 : 2);
  s.events.push({ t: 'treaty', k: ['', 'ally', 'vassal', 'tribute'][k], a, b, pay: t[4], tick: s.tick }); if (k === TR.ally && swearTreaty.on) swearTreaty.on(s, a, b); return t;
}
export function dropTreaty(s, t) { const P = pwOf(s); P.tr = L(s).filter((x) => x !== t); if (!P.tr.length) delete P.tr; }
// who trahit ce qu'il avait juré à to : le traité tombe, la nouvelle part de chez la victime.
export function perjure(s, who, to, why = 0) {
  const P = pwOf(s), J = P.pj || (P.pj = {}), t = treatyOf(s, who, to), o = J[who]; J[who] = [Math.min(5, (o ? o[0] : 0) + 1), s.day]; if (t) dropTreaty(s, t);
  warm(s, who, to, OATH.sting, WHY.oath); herald(s, PN.perjury, [who, to, why], to, 2); if (perjure.on) perjure.on(s, who, to); s.events.push({ t: 'perjury', from: who, town: to, why, tick: s.tick }); return J[who][0];
}
export const oathsBroken = (s, id) => { const j = s.w && s.w.pw && s.w.pw.pj && s.w.pw.pj[id]; return j ? j[0] : 0; };
// Ce que vaut la parole de id, de 0 à 1, aux yeux du bourg by : les parjures dont il a entendu parler, et le caractère de qui commande.
export const trustOf = (s, id, by = -1) => Math.max(0, 1 - (by < 0 || hears(s, by, 'pw', (a) => a[0] === PN.perjury && a[1] === id, OATH.fade).length ? oathsBroken(s, id) * OATH.doubt : 0) - (chiefMind(s, id).word === 0 ? 0.2 : 0));
// Liés par serment : on ne se frappe pas (econ_war.econMove.bound, war.js).
export const bound = (s, a, b) => !!treatyOf(s, a, b);

// Le jour : traités à terme, tributs versés de caisse à caisse, parjures qui s'oublient. Rend les ruptures [[qui, à qui]].
export function treatyDay(s) {
  const P = pwOf(s), out = [];
  for (const t of [...L(s)]) {
    if (t[3] < s.day) { dropTreaty(s, t); s.events.push({ t: 'treaty', k: 'end', a: t[0], b: t[1], tick: s.tick }); continue; } if (!t[4]) continue;
    const A = townOf(s, t[0]), B = townOf(s, t[1]), n = Math.min(t[4], Math.max(0, Math.floor(B.c))); B.c -= n; A.c += n; t[5] = n < t[4] ? t[5] + 1 : 0; if (t[5] > OATH.late) { out.push([t[1], t[0]]); dropTreaty(s, t); warm(s, t[0], t[1], -10, WHY.oath); herald(s, PN.unpaid, [t[1], t[0]], t[0], 1); s.events.push({ t: 'treaty', k: 'unpaid', a: t[0], b: t[1], tick: s.tick }); if (treatyDay.unpaid) treatyDay.unpaid(s, t[0], t[1]); } // il ne paie plus : l'affaire est rouverte
  }
  for (const id in P.pj || {}) if (s.day - P.pj[id][1] >= OATH.fade) { P.pj[id] = [P.pj[id][0] - 1, s.day]; if (P.pj[id][0] < 1) delete P.pj[id]; } if (P.pj && !Object.keys(P.pj).length) delete P.pj; return out;
}

export function installTreaties() {
  learn.on(rumour); if (!clanWhy.more.includes(feel)) clanWhy.more.push(feel);
}
function rumour(s, t, place) { if (t.k !== 'pw' || t.a[0] !== PN.perjury || !(place >= 0 && place < 100) || place === t.a[1] || place === t.a[2] || !(SETTLEMENTS[place].r > 0)) return; warm(s, place, t.a[1], OATH.word, WHY.oath, { min: AMITY.feud + 5 }); } // on l'apprend, on s'en méfie
function feel(s, id, c, add) { const n = oathsBroken(s, id); if (n && c === 2) add(-9 * n, 'le maire a trahi sa parole'); const l = lordOf(s, id); if (l >= 0) { if (c === 0 || c === 4) add(-7, 'on paie tribut à un autre bourg'); if (c === 3) add(-6, 'on obéit à un autre bourg'); } if (vassalsOf(s, id).length && c === 0) add(8, 'le tribut remplit la caisse'); if (alliesOf(s, id).length && c === 3) add(4, 'on a des alliés'); }
export const amical = (s, a, b) => tie(s, a, b) >= AMITY.warm || !!(pactOf(s, a, b) && tiesOf(s) && pactOf(s, a, b)[2] < 3);
(pwCheck.more || (pwCheck.more = [])).push((s, P) => { const ok = (i) => SETTLEMENTS[i] && SETTLEMENTS[i].r > 0; for (const t of P.tr || []) if (!ok(t[0]) || !ok(t[1]) || t[0] === t[1] || !(t[2] >= 1 && t[2] <= 3) || !(t[4] >= 0)) return 'traité mal formé : ' + JSON.stringify(t); return (P.tr || []).length > OATH.max ? 'trop de traités' : ''; });
