// www/src/power_band.js — Les brigands dans le jeu des bourgs (pur, 0 DOM/Three ; aléa : hachage). Une bande vend deux choses : tenir la route d'un
// ennemi, ou laisser passer les charrettes de qui paie. Le maire rusé, ou en guerre, la paie contre un autre ; le maire sans gardes achète son passage ;
// le chef de bande accepte, refuse ou change de payeur selon son caractère (chief.chiefMind). Le bourg visé ne l'apprend que quand la nouvelle lui
// arrive (learn.on) : c'est alors un tort de plus. Le héros peut faire parler le chef, payer un passage, ou conseiller le marché au maire (power_talk).
// Sauvé : s.w.pw.bd = { bande: [payeur, 1 tenir la route | 2 laisser passer, bourg visé (-1), dernier jour, route (-1), prix] }.
import { townOf, townWage } from './economy.js';
import { tie, warm, WHY, townIds, pactOf } from './amity.js';
import { groupsOf, recOf, setState } from './causes.js';
import { roadNear } from './habitat.js';
import { mayCross } from './zone_border.js';
import { stepOutlawsMinute } from './outlaws.js';
import { learn, heroHears, heroKnows, birth, tidByKey } from './tidings.js';
import { mayorOf } from './mayor.js';
import { hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { pwOf, pwCheck, bandsOf, waysTo, POWER } from './power.js';
import { blockOf } from './power_need.js';
import { chiefMind } from './chief.js';
import { clanWhy } from './clans.js';
import { herald, PN, nm, of, at, vb } from './power_lines.js';
import { bandChoices } from './band_talk.js';
import { purseOf, gain, esteem, faithOf } from './power_hero.js';
import { wrong, foesOf, CAS, W } from './war.js';
import { warsDay, forceOf } from './war_day.js';
import { bound } from './treaty.js';

export const BAND = Object.freeze({ near: 90, days: 9, base: 18, man: 6, pass: 0.6, keep: 4, max: 3, pace: 5, start: 7, cold: -25, weak: 5, turn: 1.3, lead: 0.8 });
const L = (s) => (s.w && s.w.pw && s.w.pw.bd) || {}, NO = { 1: /^(gentle|pious|loyal|dreamy)$/, 2: /^(proud|grim)$/ };
export const dealOf = (s, gid) => { const d = L(s)[gid]; return d && d[3] >= s.day ? d : null; };
export const hiredBy = (s, a, b) => Object.keys(L(s)).filter((g) => { const d = dealOf(s, g); return d && d[1] === 1 && d[0] === a && (b === undefined || d[2] === b); }).map(Number);
const put = (s, gid, d) => { const P = pwOf(s); (P.bd || (P.bd = {}))[gid] = d; return d; };
const drop = (s, gid) => { const P = pwOf(s); if (!P.bd) return; delete P.bd[gid]; if (!Object.keys(P.bd).length) delete P.bd; };
export const priceOf = (s, g, kind) => Math.round((BAND.base + g.n * BAND.man) * (1 + chiefMind(s, POWER.band + g.id).purse * 0.15) * (kind === 2 ? BAND.pass : 1));
// Le chef prend-il cet argent-là ? Le doux ne barre pas une route pour un maire ; l'orgueilleux ne vend pas son passage.
export const takes = (s, gid, kind) => { const m = chiefMind(s, POWER.band + gid); return m.i >= 0 && !NO[kind].test(m.k); };

// Où la bande g se posterait sur une route menant à b ; la bande la mieux placée pour le faire : { g, w (la case de la route) } | null.
function postOf(s, g, b) { const R = townIds().filter((q) => q !== b).map((q) => waysTo(q, b)).filter((r) => r.length).map((r) => r[r.length - 1]), w = roadNear(g.x, g.y, R); return w.r >= 0 && w.d <= BAND.near && mayCross(s, g.id, g.x, g.y, w.x, w.y) ? w : null; }
export function bandFor(s, b) {
  let best = null; for (const id of bandsOf(s)) { const g = groupsOf(s).G.get(id - POWER.band); if (!g || g.ad < 2 || g.near || dealOf(s, g.id) || !takes(s, g.id, 1)) continue; const w = postOf(s, g, b); if (w && (!best || w.d < best.w.d)) best = { g, w }; } return best;
}
const pays = (s, a, n) => { const t = townOf(s, a); return !!t && t.c - t.pop * BAND.keep >= n; };
// Une seule nouvelle par marché, née chez qui paie : la redemander au chef ne la fait pas naître deux fois.
const keyOf = (gid, d) => `pw:brig:${gid}:${d[0]}.${d[2]}:${d[3]}`, bruit = (s, gid, d) => birth(s, 'pw', { at: d[0], lv: 1, a: [PN.brig, d[0], d[2], d[4]], u: keyOf(gid, d) });
const sworn = (s, a, b) => !!bound(s, a, b) || !!pactOf(s, a, b); // allié, vassal, pacte ou trêve : on ne paie pas de brigands contre lui
export function hireBand(s, a, b) { // a paie, la bande change de route ; la nouvelle part de chez a : on voit passer la bourse
  const q = hireBand.may(s, a, b), c = q ? priceOf(s, q.g, 1) : 0; if (!q || !pays(s, a, c)) return null;
  const r = recOf(s, q.g.id); r.c = (r.c | 0) + townWage(s, a, c); hold(s, q.g, r, q.w); const d = put(s, q.g.id, [a, 1, b, s.day + BAND.days, q.w.r, c]);
  bruit(s, q.g.id, d); s.events.push({ t: 'brig', k: 'hire', g: q.g.id, from: a, town: b, r: q.w.r, x: q.w.x, y: q.w.y, tick: s.tick }); return d;
}
hireBand.may = (s, a, b) => (a === b || sworn(s, a, b) || hiredBy(s, a).length || Object.keys(L(s)).length >= BAND.max ? null : bandFor(s, b));
function hold(s, g, r, w) { if (!(r.st === 'ambush' && r.t && r.t[0] === 'r' && r.t[1] === w.r)) setState(s, g.id, 'roam', ['r', w.r]); r.w = [w.x, w.y]; delete r.a; for (const i of g.ids) s.ext[i].work = r.w; }
// Qui menace les charrettes ou les greniers de a : la bande postée sur une de ses routes, ou qui le rançonne.
export function menace(s, a) {
  const out = []; for (const id of bandsOf(s)) { const g = groupsOf(s).G.get(id - POWER.band), r = g && recOf(s, g.id); if (!r || !r.t || dealOf(s, g.id)) continue; if ((r.t[0] === 't' && r.t[1] === a) || (r.t[0] === 'r' && r.st === 'ambush' && townIds().some((b) => b !== a && waysTo(a, b)[0] === r.t[1]))) out.push(g); } return out;
}
// Acheter le passage du bourg a. hero : l'argent sort de sa poche (déjà pris), sinon de la caisse.
export function payPass(s, a, g = menace(s, a)[0], hero = false) {
  if (!g || !takes(s, g.id, 2) || dealOf(s, g.id) || Object.keys(L(s)).length > BAND.max) return null; const c = priceOf(s, g, 2); if (!hero && !pays(s, a, c)) return null; const r = recOf(s, g.id); r.c = (r.c | 0) + (hero ? c : townWage(s, a, c));
  if (r.t && r.t[0] === 't' && r.t[1] === a) setState(s, g.id, 'hide'); s.events.push({ t: 'brig', k: 'pass', g: g.id, town: a, c, hero: hero ? 1 : 0, tick: s.tick }); return put(s, g.id, [a, 2, -1, s.day + BAND.days, -1, c]);
}

// Un jour : les marchés finissent, un chef sans parole passe à qui paie plus, un maire sur cinq traite avec eux.
export function bandDay(s) {
  const out = [];
  for (const k of Object.keys(L(s))) {
    const d = L(s)[k], g = groupsOf(s).G.get(+k); if (d[3] < s.day || !g || !recOf(s, +k) || recOf(s, +k).k !== 'band' || (d[1] === 1 && sworn(s, d[0], d[2]))) { drop(s, k); s.events.push({ t: 'brig', k: 'end', g: +k, from: d[0], tick: s.tick }); continue; } // terme échu, bande tombée, ou parole donnée entre les deux bourgs
    const m = chiefMind(s, POWER.band + g.id), n = Math.round(d[5] * BAND.turn); if (d[1] !== 1 || m.word > 1 || !knows(s, d[2], d[0]) || (hash2D(g.id, s.day, s.seed ^ 0xb2d) >>> 0) % 3 || !pays(s, d[2], n) || chiefMind(s, d[2]).word > 2) continue;
    recOf(s, g.id).c += townWage(s, d[2], n); const [a, , b] = d, q = postOf(s, g, a); if (q) hold(s, g, recOf(s, g.id), q); put(s, k, q ? [b, 1, a, s.day + BAND.days, q.r, n] : [b, 2, -1, s.day + BAND.days, -1, n]); herald(s, PN.turn, [b, a], b, 1); s.events.push({ t: 'brig', k: 'turn', g: g.id, from: b, town: a, tick: s.tick }); out.push([b, 'turn', a]);
  }
  if (s.day >= BAND.start) for (const a of townIds()) {
    if ((s.day + a * 3) % BAND.pace !== 3) continue; const m = chiefMind(s, a); if (m.i < 0) continue; const F = foesOf(s, a), cold = townIds().filter((b) => b !== a && tie(s, a, b) <= BAND.cold && waysTo(a, b).length && waysTo(a, b).length < 5).sort((x, y) => tie(s, a, x) - tie(s, a, y));
    const b = F.length && m.word < 3 ? F[0] : m.guile >= 2 && m.word <= 2 ? cold[0] : undefined; if (b !== undefined && hireBand(s, a, b)) { out.push([a, 'hire', b]); continue; }
    if (m.war < 2 && forceOf(s, a) < BAND.weak && payPass(s, a)) out.push([a, 'pass']); // qui n'a pas de gardes paie
  }
  return out;
}
// Le lieu me sait-il que a paie des brigands contre b (contre lui, par défaut) ?
export const knows = (s, me, a, b = me) => !!(s.w.nv && s.w.nv.L.some((t) => t.k === 'pw' && t.a[0] === PN.brig && t.a[1] === a && t.a[2] === b && t.kn[me] !== undefined));

// Le héros devant le chef ou le second (band_talk.js) : pour qui l'on tient cette route, et un passage payé de sa poche pour le bourg qui lui fait
// confiance, parmi ceux que cette bande gêne (-1 : elle ne gêne personne).
const TELL = 15, harms = (s, r, a) => !!r && !!r.t && (r.t[0] === 't' ? r.t[1] === a : townIds().some((b) => b !== a && waysTo(a, b).includes(r.t[1])));
const mineOf = (s, g) => (townIds().filter((a) => harms(s, recOf(s, g.id), a)).map((a) => [faithOf(s, a) * 10 - Math.hypot(SETTLEMENTS[a].x - g.x, SETTLEMENTS[a].y - g.y), a]).sort((x, y) => y[0] - x[0])[0] || [0, -1])[1];
const aware = (s, gid, d) => { const t = tidByKey(s, keyOf(gid, d)); return !!t && heroKnows(s, t.i); }; // déjà payé, ou déjà appris : la réponse est gratuite
function offers(s, i, mate) {
  const gid = (s.ext[i] || {}).grp, g = groupsOf(s).G.get(gid), r = g && recOf(s, gid); if (!r || r.k !== 'band') return []; const d = dealOf(s, gid), out = [], paid = !!d && d[1] === 1 && !mate && !aware(s, gid, d);
  if (r.t && r.t[0] === 'r') out.push({ k: 'bd:paid', label: 'Pour qui tenez-vous cette route ?' + (paid ? ` (${TELL} c)` : ''), off: paid && purseOf(s) < TELL });
  if (!d && mineOf(s, g) >= 0) { const a = mineOf(s, g), c = priceOf(s, g, 2); out.push({ k: 'bd:pass', label: `Laissez passer les charrettes ${of(a)} (${c} c)`, off: purseOf(s) < c }); } return out;
}
function answer(s, i, k) {
  if (k !== 'bd:paid' && k !== 'bd:pass') return null; const gid = s.ext[i].grp, g = groupsOf(s).G.get(gid), d = dealOf(s, gid); if (!g) return null;
  if (k === 'bd:pass') { const a = mineOf(s, g), c = priceOf(s, g, 2); if (d || a < 0 || purseOf(s) < c) return { text: 'Reviens avec la somme.' }; if (!payPass(s, a, g, true)) return { text: 'Mon passage ne s\'achète pas. Il se prend.' }; gain(s, -c); esteem(s, a, 8); return { text: `Marché conclu. ${BAND.days} jours. Dis-leur ${at(a)} de peindre une croix sur les bâches.` }; }
  if (!d || d[1] !== 1) return { text: d ? `Pour nous. Mais les gens ${of(d[0])} ont payé : eux, ils passent.` : 'Pour nous. La route est à qui la tient.' };
  if (!bandChoices.mate(s, i) && !aware(s, gid, d)) { if (chiefMind(s, POWER.band + gid).word >= 3) return { text: 'Garde tes cuivres. On ne vend pas qui nous paie.' }; if (purseOf(s) < TELL) return { text: 'Quinze cuivres, et la mémoire me revient.' }; gain(s, -TELL); recOf(s, gid).c += TELL; }
  const t = bruit(s, gid, d); if (t && !heroKnows(s, t.i)) heroHears(s, t.i, 'walker', -1); return { text: `Pour le maire ${of(d[0])}. Il veut que plus rien n'arrive ${at(d[2])}. Et ${nm(d[2])} ${vb(d[2], 'paierait', 'paieraient')} cher pour le savoir.` };
}

export function installBands() {
  bandChoices.more = offers; bandChoices.say = answer;
  stepOutlawsMinute.deal = dealOf; learn.on(told); if (!warsDay.more.includes(lead)) warsDay.more.push(lead); if (!clanWhy.more.includes(feel)) clanWhy.more.push(feel);
  blockOf.payer = (s, me, gid) => { const d = dealOf(s, gid); return d && d[1] === 1 && (d[0] === me || knows(s, me, d[0], d[2])) ? d[0] : -1; };
}
function told(s, t, place) { if (t.k !== 'pw' || t.a[0] !== PN.brig || place !== t.a[2] || mayorOf(s, place) < 0) return; warm(s, place, t.a[1], -9, WHY.thug); wrong(s, place, t.a[1], 18, CAS.brig); }
function lead(s, w) { const A = [w[W.a], ...w[W.A]], B = [w[W.b], ...w[W.B]], n = (X, Y) => X.reduce((k, x) => k + Y.reduce((q, y) => q + hiredBy(s, x, y).length, 0), 0); return (n(A, B) - n(B, A)) * BAND.lead; } // seulement les bandes payées contre ce camp-là
function feel(s, id, c, add) { for (const g in L(s)) { const d = dealOf(s, g); if (d && d[0] === id) add(d[1] === 1 ? [0, 0, -5, -5, 0][c] : [4, 2, 0, -8, -3][c], d[1] === 1 ? 'le maire traite avec des coupe-jarrets' : c < 2 ? 'les charrettes passent, au moins' : 'on paie des brigands au lieu de les chasser'); } }
(pwCheck.more || (pwCheck.more = [])).push((s, P) => { for (const g in P.bd || {}) { const d = P.bd[g]; if (d.length !== 6 || !(d[0] >= 0 && d[0] < 100) || !(d[1] === 1 || d[1] === 2) || (d[1] === 1 && !(d[2] >= 0))) return 'marché de brigands mal formé : ' + JSON.stringify(d); } return Object.keys(P.bd || {}).length > BAND.max + 2 ? 'trop de marchés de brigands' : ''; });
