// www/src/spy.js — Les espions (pur, 0 DOM/Three/aléa). Un maire rusé en froid avec un bourg y envoie vivre un des siens, avec vingt cuivres et un
// mensonge. Il écoute au puits : ce que ce bourg apprend, son maire l'apprend aussi, et sait où frapper. Tous les trois jours il tente plus : gâter le
// grain, briser des outils, glisser une fausse lettre entre deux amis. À chaque coup la garde peut le prendre ; mal payée ou fâchée, elle ne voit
// rien. Pris, il devient otage, et l'affaire éclate. Le héros peut le démasquer (power_talk.js) : son histoire ne tient pas.
// État : s.w.pw.sp = [[qui, envoyé par, vit à, depuis, vie d'avant, coups réussis]] ; il porte ext.spy = 1.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { townOf, townWage } from './economy.js';
import { townIds, tie, warm, WHY, pactOf, tiesWith } from './amity.js';
import { newsAt, learn } from './tidings.js';
import { tradeOf } from './livelihood.js';
import { pwOf, pwCheck, waysTo } from './power.js';
import { chiefMind } from './chief.js';
import { moodsOf, clansIn } from './clans.js';
import { heroKin } from './zone_ledger.js';
import { lodge, unlodge, takeHostage } from './hostage.js';
import { herald, PN } from './power_lines.js';

const FL = MATH_CAPS.FLAGS, N = {}, roll = (s, a, b, n) => (hash2D(a * 31 + 7, s.day * 13 + b, s.seed ^ 0x5b7) >>> 0) % n;
export const SPY = Object.freeze({ max: 3, pace: 6, act: 3, days: 24, purse: 20, risk: 9, cold: -10, start: 8 });
export const spiesOf = (s) => (s.w && s.w.pw && s.w.pw.sp) || [];
export const spyMe = (s, i) => spiesOf(s).find((p) => p[0] === i) || null;
export const spyIn = (s, from, to) => spiesOf(s).find((p) => p[1] === from && p[2] === to) || null;
const drop = (s, p) => { const P = pwOf(s); P.sp = spiesOf(s).filter((x) => x !== p); if (!P.sp.length) delete P.sp; };

export function plant(s, from, to) { // un adulte sans charge ni famille, qu'on ne regrettera pas trop
  if (spiesOf(s).length >= SPY.max || spiesOf(s).some((p) => p[1] === from)) return null; let who = -1, best = -1;
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || e.town !== from || heroKin(s, i) || e.bw || e.site !== undefined || e.unit !== undefined || e.ost !== undefined || e.cart !== undefined || e.guet || e.levy || e.hos || e.spy || e.mj || e.grp !== undefined || (e.job && e.job !== 'beggar')) continue; const n = getNpc(s, i, N); if ((n.bitFlags & (FL.ALIVE | FL.HOSTILE | FL.PRISON | FL.MARRIED | FL.EMPLOYEE)) !== FL.ALIVE || (n.ageLife & 7) < 3 || (n.ageLife & 7) > 5 || tradeOf(s, i) === 'watch') continue; const v = 1 + roll(s, i, from, 40); if (v > best) { best = v; who = i; } }
  if (who < 0) return null; const was = lodge(s, who, to); if (!was) return null; const n = getNpc(s, who, N), pay = townWage(s, from, SPY.purse); setNpc(s, who, { copper: n.copper + pay }); s.ext[who].spy = 1; const p = [who, from, to, s.day, was, 0], P = pwOf(s); (P.sp || (P.sp = [])).push(p); s.events.push({ t: 'spy', k: 'out', idx: who, from, to, town: from, tick: s.tick }); return p; // personne ne l'annonce : la nouvelle n'éclate que s'il est pris
}
export function recall(s, p) { drop(s, p); const e = s.ext[p[0]]; if (e) delete e.spy; unlodge(s, p[0], p[4]); }
// Pris : il reste chez ceux qu'il trahissait, en gage. by : le héros l'a dénoncé.
export function unmask(s, p, by = 0) { drop(s, p); const e = s.ext[p[0]]; if (e) delete e.spy; warm(s, p[1], p[2], -16, WHY.plot); herald(s, PN.spy, [p[2], p[1], p[0]], p[2], 2); s.events.push({ t: 'spy', k: 'caught', idx: p[0], from: p[1], town: p[2], by, tick: s.tick }); if (!takeHostage(s, p[1], p[2], p[0], p[4])) unlodge(s, p[0], p[4]); unmask.wrong(s, p); }
unmask.wrong = () => {}; // war.js : un tort de plus
// Le coup du jour : [genre, mot]. grain gâté, outils brisés, ou une lettre qui brouille deux amis.
function act(s, p) {
  const t = townOf(s, p[2]), h = roll(s, p[0], 5, 3), q = tiesWith(s, p[2]).filter((x) => x.id !== p[1] && (x.pact || x.v > 15)).pop();
  if (h === 0 && q) { warm(s, p[2], q.id, -11, WHY.plot); s.events.push({ t: 'spy', k: 'letter', idx: p[0], town: p[2], to: q.id, from: p[1], tick: s.tick }); return 'letter'; }
  if (h === 1 && t.g[9] > 1) { t.g[9] -= 1; s.events.push({ t: 'spy', k: 'tools', idx: p[0], town: p[2], from: p[1], tick: s.tick }); return 'tools'; }
  const n = Math.min(10, Math.floor(t.g[0] * 0.1)); if (n < 2) return ''; t.g[0] -= n; s.events.push({ t: 'spy', k: 'grain', idx: p[0], town: p[2], from: p[1], n, tick: s.tick }); return 'grain';
}
// Le jour. foes(s, id) : les ennemis en guerre d'un bourg (war.js).
export function spyDay(s, foes = null) {
  const out = [];
  for (const p of [...spiesOf(s)]) {
    const e = s.ext[p[0]], n = getNpc(s, p[0], N), war = foes && foes(s, p[1]).includes(p[2]); if (!e || !e.spy || !(n.bitFlags & FL.ALIVE) || heroKin(s, p[0]) || e.grp !== undefined) { drop(s, p); if (e) delete e.spy; continue; } if ((!war && (s.day - p[3] > SPY.days || tie(s, p[1], p[2]) > 0)) || n.bitFlags & FL.PRISON) { if (n.bitFlags & FL.PRISON) unmask(s, p); else recall(s, p); continue; }
    for (const x of newsAt(s, p[2], 0).slice(0, 6)) learn(s, x.t, p[1], 'letter'); if ((s.day - p[3]) % SPY.act || s.day === p[3]) continue;
    const guard = clansIn(s, p[2])[3].n, mood = moodsOf(s, p[2])[3], sees = Math.max(4, SPY.risk + (mood < 30 ? 14 : mood > 65 ? -3 : 0) - Math.min(4, guard >> 1) + chiefMind(s, p[1]).guile); if (roll(s, p[0], 1, sees) === 0) { unmask(s, p); out.push([p[1], p[2], 'caught']); continue; } const k = act(s, p); if (k) { p[5]++; out.push([p[1], p[2], k]); }
  }
  if (s.day >= SPY.start) for (const a of townIds()) { if ((s.day + a) % SPY.pace !== 1 || spiesOf(s).length >= SPY.max) continue; const m = chiefMind(s, a), F = foes ? foes(s, a) : []; if (m.i < 0 || (m.guile < 2 && !(F.length && m.guile >= 1)) || townOf(s, a).c < 60) continue; const b = F[0] ?? tiesWith(s, a).filter((x) => x.v <= SPY.cold && !pactOf(s, a, x.id) && waysTo(a, x.id).length).sort((x, y) => x.v - y.v).map((x) => x.id)[0]; if (b !== undefined && plant(s, a, b)) out.push([a, b, 'out']); }
  return out;
}
(pwCheck.more || (pwCheck.more = [])).push((s, P) => { for (const p of P.sp || []) if (!SETTLEMENTS[p[1]] || !SETTLEMENTS[p[2]] || !p[4]) return 'espion mal formé : ' + JSON.stringify(p); return (P.sp || []).length > SPY.max ? 'trop d\'espions' : ''; });
