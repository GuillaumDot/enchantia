// www/src/war_peace.js — Finir une guerre (pur, 0 DOM/Three/aléa). À bout d'usure, un maire envoie demander la paix ; trop loin derrière, il la
// demande à genoux. Un vrai messager la porte, et ses mots dépendent de l'avance : paix blanche, tribut de jour en jour, camp cédé, otage en gage, ou
// vassalité pour qui voulait commander. Le roi, quand la nouvelle est venue jusqu'à sa cour, peut trancher : le juste impose la paix, l'avare la vend,
// le guerrier choisit son camp, le fastueux fait asseoir tout le monde. Ici aussi : chercher un allié avant d'en avoir besoin.
import { townOf } from './economy.js';
import { tie, warm, WHY, townIds, rankOf, pactOf } from './amity.js';
import { lift, sign, PACT } from './amity_pact.js';
import { answerOf, settle } from './amity_rule.js';
import { send, missionFrom, envoysStep } from './amity_envoy.js';
import { envoyLines, WHY_FR } from './amity_lines.js';
import { CROWN, kingOf, chronicle } from './crown.js';
import { temperOf, ledger } from './crown_rule.js';
import { waysTo, campsOf } from './power.js';
import { patronOf, swear } from './power_camp.js';
import { chiefMind, hears, AIM } from './chief.js';
import { nudge } from './clans.js';
import { openUp, unblock } from './econ_war.js';
import { holdOf } from './power_flow.js';
import { swearTreaty, treatiesOf, alliesOf, bound, trustOf, TR } from './treaty.js';
import { warsOf, atWar, quarrelOf, closeWar, answered, yields, wrong, griefOf, seenForce, WAR, W, ASK, CAS } from './war.js';
import { forceOf, DAY } from './war_day.js';
import { takeHostage } from './hostage.js';
import { herald, PN, nm, of, vb } from './power_lines.js';

export const END = Object.freeze({ tired: 62, broken: 100, win: 35, crush: 65, talk: 5, council: 5, fine: 0.06, ally: 5, start: 8 });
export const TERM = Object.freeze({ white: 0, tribute: 1, camp: 2, vassal: 3 });

// Ce que vaudra la paix si l'on signe maintenant : [genre, vainqueur, vaincu, montant ou camp].
export function termsOf(s, w) {
  const sc = w[W.sc], win = sc >= 0 ? w[0] : w[1], lose = sc >= 0 ? w[1] : w[0], k = Math.abs(sc), m = chiefMind(s, win); if (k < END.win) return [TERM.white, win, lose, 0];
  if (k >= END.crush && (m.aim === AIM.glory || w[W.ask] === ASK.kneel)) return [TERM.vassal, win, lose, pay(s, lose)]; const L = campsOf().filter((c) => patronOf(s, c.id) === lose && waysTo(win, c.id).length), camp = (w[W.ask] === ASK.camp && L.find((c) => c.id === w[W.n])) || L[0]; if (camp && (m.aim === AIM.wealth || w[W.ask] === ASK.camp)) return [TERM.camp, win, lose, camp.id]; return [TERM.tribute, win, lose, pay(s, lose)];
}
const pay = (s, id) => { const t = townOf(s, id); return Math.max(2, Math.min(10, Math.round((t.pop | 0) / 6))); }; // un tribut qui se paie : au-delà, il affame et ne rentre pas
// La paix est faite aux termes t (termsOf par défaut) ; by : le roi (CROWN) ou -1.
export function makePeace(s, w, t = termsOf(s, w), king = false) {
  const [a, b] = w, all = [a, b, ...w[W.A], ...w[W.B]]; closeWar(s, w); for (const x of all) for (const y of all) if (x !== y) { openUp(s, x, y, false); unblock(s, x, y); } const [k, win, lose, n] = t;
  if (k === TERM.tribute) swearTreaty(s, win, lose, TR.tribute, { pay: n }); if (k === TERM.vassal) swearTreaty(s, win, lose, TR.vassal, { pay: Math.max(1, n >> 1) }); if (k === TERM.camp) swear(s, n, win, 1); lift(s, a, b, 'king'); sign(s, a, b, PACT.truce, { why: WHY.peace, at: lose });
  if (k !== TERM.white && chiefMind(s, win).word + chiefMind(s, win).guile >= 3) takeHostage(s, lose, win); const G = s.w.pw.gr; if (G) { delete G[a + '>' + b]; delete G[b + '>' + a]; } if (k !== TERM.white) wrong(s, lose, win, 16, CAS.feud); // le vaincu n'oublie pas
  for (const c of [0, 4]) for (const id of [a, b]) nudge(s, id, c, 8); if (k) { nudge(s, win, 3, 10); nudge(s, lose, 3, -12); } herald(s, PN.peace, [a, b, k, win, lose, n], lose, 2); if (win !== lose) herald(s, PN.peace, [a, b, k, win, lose, n], win, 2);
  s.events.push({ t: 'war', k: 'end', a, b, term: k, win: k ? win : -1, king: king ? 1 : 0, tick: s.tick }); return t;
}
// Un jour : qui n'en peut plus envoie son messager (il parle au vainqueur, settle signe) ; sans messager possible, les anciens s'entendent.
export function peaceDay(s) {
  const out = [];
  for (const w of [...warsOf(s)]) {
    const [a, b] = w, days = s.day - w[W.d], sc = w[W.sc], tired = (id, u, lead) => u >= END.broken || (u >= END.tired - (chiefMind(s, id).aim === AIM.crown ? 15 : 0) && (lead <= -END.win || chiefMind(s, id).war < 2 || townOf(s, id).want >= 4));
    if (w[W.st] === 4) { if (days > END.talk || ![a, b].some((x) => (missionFrom(s, x) || [])[4] === 4)) { makePeace(s, w); out.push([a, b]); } continue; }
    const who = tired(b, w[W.wb], -sc) ? b : tired(a, w[W.wa], sc) ? a : days > DAY.long ? (sc < 0 ? a : b) : -1; if (who < 0) continue;
    if (send(s, who, who === a ? b : a, 4)) { w[W.st] = 4; w[W.d] = s.day; herald(s, PN.march, [who, who === a ? b : a], who, 0); } else if (Math.max(w[W.wa], w[W.wb]) >= END.broken) { makePeace(s, w); out.push([a, b]); }
  }
  return out;
}

// Le roi au conseil (R.cn === s.day) : la plus vieille guerre dont la nouvelle est arrivée à sa cour.
export function kingRules(s, R) {
  if (!R || R.cn !== s.day || kingOf(s) < 0) return null; const w = warsOf(s).find((x) => s.day - x[W.d] >= END.council && x[W.st] === 3 && x[0] !== CROWN.seat && x[1] !== CROWN.seat && hears(s, CROWN.seat, 'pw', (q) => q[0] === PN.war && q[1] === x[0] && q[2] === x[1], 40).length); if (!w) return null;
  const tm = temperOf(s, R), [a, b] = w; if (tm === 2) { const fav = tie(s, CROWN.seat, a) >= tie(s, CROWN.seat, b) ? 1 : -1; w[W.sc] = Math.max(-100, Math.min(100, w[W.sc] + fav * 15)); herald(s, PN.king, [fav > 0 ? a : b, fav > 0 ? b : a, 2], CROWN.seat, 2); return { k: 'side', a, b, fav }; } // le guerrier choisit son camp, sans l'arrêter
  if (tm === 3 && Math.min(w[W.wa], w[W.wb]) < 25) return null; if (tm === 1) for (const id of [a, b]) { const t = townOf(s, id), f = Math.max(0, Math.floor(t.c * END.fine)); t.c -= f; R.c += f; ledger(s, R, 1, f); }
  makePeace(s, w, [TERM.white, a, b, 0], true); for (const id of [a, b]) { const u = R.ur && R.ur[id]; if (u) u[0] = Math.min(100, u[0] + 4); } herald(s, PN.king, [a, b, tm], CROWN.seat, 2); chronicle(s, R, 'peace', a); return { k: 'peace', a, b, tm };
}

// Un maire prudent, loyal ou menacé cherche un allié : le même ennemi, ou une vraie amitié.
export function allianceDay(s) {
  const out = []; if (s.day < END.start) return out; for (const a of townIds()) {
    if ((s.day + a * 2) % END.ally || missionFrom(s, a)) continue; const m = chiefMind(s, a), q = quarrelOf(s, a), cold = townIds().some((c) => c !== a && waysTo(a, c).length && tie(s, a, c) <= -20), need = q ? 3 : !cold ? 0 : m.aim === AIM.order ? 2 : m.war < 3 ? 1 : 0; if (m.i < 0 || need < 1 || alliesOf(s, a).length >= (q ? 2 : 1)) continue; let best = null;
    for (const b of townIds()) { if (b === a || bound(s, a, b) || alliesOf(s, b).length >= 2 || (q && (q[0] === b || q[1] === b)) || !waysTo(a, b).length || waysTo(a, b).length > 4) continue; const v = wishes(s, a, b); if (v >= 30 - need * 4 && (!best || v > best[0])) best = [v, b]; } if (best && send(s, a, best[1], WAR.allyKind)) out.push([a, best[1]]);
  } return out;
}
const wishes = (s, a, b) => tie(s, a, b) + 14 * townIds().filter((c) => c !== a && c !== b && rankOf(tie(s, a, c)) < 0 && rankOf(tie(s, b, c)) < 0).length + Math.min(8, forceOf(s, b)); // les ennemis de mes ennemis

// Ce que le caractère de to pèse dans une alliance avec from, et ce qu'il en dit s'il refuse.
export function fond(s, to, from) {
  const m = chiefMind(s, to), war = !!quarrelOf(s, from); if (trustOf(s, from, to) < 0.5) return [-40, 'La parole de ton maire ne vaut plus rien, ici.'];
  return m.aim === AIM.order ? [8, 'Mes murs me suffisent.'] : m.aim === AIM.people || m.aim === AIM.faith ? (war ? [-14, 'Vous êtes en querelle. Je n\'enverrai pas les miens mourir pour ça.'] : [4, 'Nous vous souhaitons la paix, sans rien jurer.']) : m.aim === AIM.glory ? (seenForce(s, to, to) > seenForce(s, to, from) * 1.2 ? [-10, 'Un allié ? C\'est un maître qu\'il vous faudrait.'] : [2, 'Je ne marche derrière personne.'])
    : m.aim === AIM.wealth ? [Math.min(10, Math.round(holdOf(s, from, to) * 25)) - 2, 'Et qu\'est-ce que j\'y gagne ?'] : m.aim === AIM.crown ? [from === CROWN.seat ? 14 : 0, 'Je n\'ai qu\'un seigneur, et c\'est le roi.'] : [0, ''];
}

// Crochets des messagers : exigence (5), alliance (6), et la paix (4) quand il y a une guerre.
const talks = (s, x, y) => warsOf(s, 4).find((w) => (w[0] === x && w[1] === y) || (w[0] === y && w[1] === x)) || null;
const claimed = (s, x, y) => { const q = quarrelOf(s, x); return q && q[0] === x && q[1] === y && q[W.st] <= 2 ? q : null; };
export function installPeace() {
  answerOf.more = (s, from, to, kind) => { const m = chiefMind(s, to); if (kind === WAR.claimKind) { const w = claimed(s, from, to); return !!w && yields(s, w); } if (kind === WAR.allyKind) return m.i >= 0 && trustOf(s, from, to) >= 0.5 && treatiesOf(s, to).length < 3 && !bound(s, from, to) && wishes(s, to, from) + fond(s, to, from)[0] >= 16; if (kind === 4 && talks(s, from, to)) { const w = talks(s, from, to), lead = to === w[0] ? w[W.sc] : -w[W.sc]; return !(m.war >= 3 && lead > END.crush && (to === w[0] ? w[W.wa] : w[W.wb]) < 40); } return kind === 4 && atWar(s, from, to) ? false : undefined; }; // parti avant la guerre, arrivé après : trop tard
  settle.more = (s, from, to, kind, ok) => { if (kind === WAR.claimKind) { const w = claimed(s, from, to); if (w && w[W.st] === 1) answered(s, w, ok); return null; } if (kind === WAR.allyKind) { if (ok) return swearTreaty(s, from, to, TR.ally, { at: to }); warm(s, from, to, -2, WHY.snub); return null; } if (kind === 4 && talks(s, from, to)) { const w = talks(s, from, to); if (ok) makePeace(s, w); else w[W.st] = 3; return null; } return kind === 4 && atWar(s, from, to) ? null : undefined; };
  envoysStep.lost = (s, v) => { if (v[6]) return; if (!v[8] && (v[4] === WAR.claimKind || v[4] === WAR.allyKind)) wrong(s, v[2], v[3], 18, CAS.envoy); const w = v[4] === WAR.claimKind ? claimed(s, v[2], v[3]) : null; if (w) { w[W.why] = CAS.envoy; answered(s, w, false); } }; // il n'est jamais revenu : on croit savoir pourquoi
  envoyLines.more = say;
}
function say(s, v, ok, back) {
  const [, , from, to, kind] = v, w = claimed(s, from, to) || talks(s, from, to); if (kind === 4 && w && !back) return [`Je viens ${of(from)}. Assez de morts et de ventres vides : mon maire demande à parler de paix.`, ok ? 'Qu\'on apporte de quoi écrire. Voici mes conditions.' : 'Trop tard. Dis-lui que nous irons jusqu\'au bout.'];
  if (kind === WAR.claimKind) { if (back) return ok ? [`${nm(to)} ${vb(to, 'a cédé', 'ont cédé')}.`, 'Je savais qu\'ils plieraient.'] : [`${nm(to)} ${vb(to, 'refuse', 'refusent')} tout net.`, 'Alors ils ont cinq jours. Pas un de plus.']; const ask = w ? askLine(s, w) : 'réparation'; return [`Je viens ${of(from)}. Mon maire exige ${ask}. Il n'enverra pas deux messagers.`, ok ? 'Prends, et va-t\'en. Nous n\'oublierons pas.' : 'Exiger, chez moi ? Remporte tes mots avant que je les fasse avaler à ton maire.']; }
  if (kind === WAR.allyKind) { if (back) return ok ? [`${nm(to)} ${vb(to, 'est', 'sont')} avec nous.`, 'Alors nous dormirons mieux.'] : [`${nm(to)} ${vb(to, 'préfère', 'préfèrent')} rester à l'écart.`, 'Nous nous en souviendrons.']; return [`Je viens ${of(from)}. Mon maire propose une alliance : qui touche à l'un aura affaire aux deux.`, ok ? 'Voilà des paroles que j\'attendais. Jurons.' : `${fond(s, to, from)[1] || 'Une alliance, c\'est la guerre des autres à sa porte.'} Non.`]; } return null;
}
export const askLine = (s, w) => (w[W.ask] === ASK.coins ? `${w[W.n]} cuivres, en réparation` : w[W.ask] === ASK.open ? 'que vos portes et vos routes nous soient rouvertes' : w[W.ask] === ASK.camp ? `que ${nm(w[W.n])} revienne à qui l'a nourri` : 'que vous reconnaissiez son autorité');
answered.pay = (s, w) => { const [a, b] = w; for (const [x, y] of [[a, b], [b, a]]) { openUp(s, x, y); unblock(s, x, y); } lift(s, a, b, 'pact'); if (w[W.ask] === ASK.camp) swear(s, w[W.n], a, 1); if (w[W.ask] === ASK.kneel) swearTreaty(s, a, b, TR.vassal, { pay: Math.max(1, pay(s, b) >> 1) }); };
export const griefWord = (s, a, b) => { const [g, c] = griefOf(s, a, b); return g > 8 ? CAUSE_FR[c] || WHY_FR[WHY.old] : ''; };
export const CAUSE_FR = Object.freeze({ 1: 'des années de rancune', 2: 'l\'embargo', 3: 'la route barrée', 4: 'leurs greniers pleins quand nous crevions de faim', 5: 'un camp débauché', 6: 'un serment trahi', 7: 'un messager qui n\'est jamais revenu', 8: 'un espion pris la main dans le sac', 9: 'de la fausse monnaie', 10: 'l\'envie de commander', 11: 'un otage mort', 12: 'les portes fermées', 13: 'les nôtres volés ou tués chez eux', 14: 'un vassal qu\'on nous a pris', 15: 'un tribut jamais payé', 16: 'des brigands payés contre les nôtres', 17: 'notre marché raflé sous notre nez' });
