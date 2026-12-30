// www/src/war_day.js — Ce qu'une guerre coûte chaque jour (pur, 0 DOM/Three/aléa). Pas de bataille ici (LINK warsDay.fight : fil des batailles et
// des sièges) : on use l'autre par la faim, l'argent, les barrages, les épées louées et les alliés. L'avance (w[5]) dit qui gagne, l'usure (w[6], w[7])
// dit qui n'en peut plus. La levée arme de vrais bras : un paysan qui monte la garde ne laboure plus, et la caisse lui doit un gage de milicien.
//   forceOf(s, id) -> hommes qui comptent      leviesOf(s, id) -> [index]      warsDay(s) -> [[a, b, avance, usure de a, usure de b]]
// Un levé garde de quoi le rendre à sa vie : ext.levy = [métier (cls), poste, job]. Il rentre quand la querelle finit.
import { MATH_CAPS } from './data_world.js';
import { SETTLEMENTS } from './settlement.js';
import { getNpc, setNpc } from './state.js';
import { heroKin } from './zone_ledger.js';
import { townOf } from './economy.js';
import { tradeOf } from './livelihood.js';
import { transientOf } from './climate.js';
import { townIds } from './amity.js';
import { mercAt } from './merc.js';
import { townNeed } from './merc_need.js';
import { holdOf } from './power_flow.js';
import { chiefMind } from './chief.js';
import { moodsOf, sour, clanWhy } from './clans.js';
import { decree, wants, ruled, DEC } from './decree.js';
import { blockadeOf } from './econ_war.js';
import { warsOf, quarrelOf, foesOf, W } from './war.js';

const FL = MATH_CAPS.FLAGS, N = {}, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r1 = (v) => Math.round(v * 10) / 10;
export const DAY = Object.freeze({ soldier: 1.5, merc: 1.6, levy: 0.7, part: 0.12, top: 5, wear: 1.6, long: 45 });

// Combien d'hommes défendent (ou servent) le bourg id ce jour : garde, garnison du roi, levés, épées louées, compté une fois par jour.
export function forceOf(s, id) {
  const T = transientOf(s); if (!T.pwm || T.pwm.d !== s.day) {
    const M = {}; for (const t of townIds()) M[t] = 0.5; for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || M[e.town] === undefined || e.site !== undefined || i === s.playerIdx || e.follow || e.hos) continue; const n = getNpc(s, i, N); if ((n.bitFlags & (FL.ALIVE | FL.HOSTILE | FL.PRISON)) !== FL.ALIVE) continue; if (e.levy) M[e.town] += DAY.levy; else if (e.unit !== undefined) M[e.town] += DAY.soldier; else if (tradeOf(s, i) === 'watch') M[e.town] += 1; }
    const C = mercAt(s); if (C) for (const g in C.g) { const k = C.g[g].k; if (k && k.t === 'guard' && M[k.at] !== undefined) M[k.at] += k.n * DAY.merc; } T.pwm = { d: s.day, M };
  }
  return r1(T.pwm.M[id] || 0);
}
export const leviesOf = (s, id) => { const out = []; for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.levy && e.town === id && s.dv.getUint8(i * 64 + 32) & 1) out.push(i); } return out; };
function enroll(s, id) { // les plus solides des paysans, un sur huit au plus
  const T = SETTLEMENTS[id], L = []; let adults = 0; for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || e.town !== id || e.site !== undefined || heroKin(s, i)) continue; const n = getNpc(s, i, N); if ((n.bitFlags & (FL.ALIVE | FL.HOSTILE | FL.PRISON | FL.EMPLOYEE)) !== FL.ALIVE || (n.ageLife & 7) < 3) continue; adults++; if ((n.ageLife & 7) > 4 || e.levy || e.bw || e.cart !== undefined || e.guet || e.unit !== undefined || e.mj || e.grp !== undefined || e.hos || e.spy || (e.job && e.job !== 'beggar') || !/^(peasant|farmer|logger|beggar|mason)$/.test(tradeOf(s, i))) continue; L.push([n.level * 10 + n.bodyFitness, i]); }
  const want = Math.min(DAY.top, Math.floor(adults * DAY.part)) - leviesOf(s, id).length; let k = 0;
  for (const [, i] of L.sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, Math.max(0, want))) { const e = s.ext[i]; e.levy = [e.cls | 0, e.work || null, e.job || '']; delete e.job; Object.assign(e, { guet: 1, cls: 0, work: [Math.round(T.x), Math.round(T.y) + 1] }); if (s.rt) s.rt[i] = null; k++; }
  if (k) s.events.push({ t: 'war', k: 'levy', town: id, n: k, tick: s.tick }); return k;
}
export function release(s, i) { const e = s.ext[i]; if (!e || !e.levy) return false; e.cls = e.levy[0]; if (e.levy[1]) e.work = e.levy[1]; else delete e.work; if (e.levy[2]) e.job = e.levy[2]; delete e.guet; delete e.levy; delete e.qt; delete e.wp; if (s.rt) s.rt[i] = null; return true; }
const armed = (s, id) => foesOf(s, id).length > 0 || ((quarrelOf(s, id) || [])[W.st] | 0) >= 2;
// Plus de querelle ni d'ennemi : l'ordre de levée tombe, chacun rentre chez soi (war.closeWar).
export function standDown(s, id) { if (armed(s, id)) return 0; const D = s.w.pw && s.w.pw.dc; if (D && D[id]) { D[id] = D[id].filter((d) => d[0] !== DEC.levy); if (!D[id].length) delete D[id]; } let n = 0; for (const i of leviesOf(s, id)) if (release(s, i)) n++; return n; }
export function leviesDay(s) { let n = 0; const busy = new Set(); for (const id of townIds()) if (ruled(s, id, DEC.levy)) { busy.add(id); n += enroll(s, id); } else if (armed(s, id)) busy.add(id); // l'ordre a expiré, pas la guerre
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.levy && !busy.has(e.town)) release(s, i); } return n; }

// Ce que la journée a changé pour chacun : l'avance va à qui mange, paie, barre et compte le plus d'hommes ; l'usure, à tous les deux.
const side = (w, k) => (k > 0 ? [w[W.a], ...w[W.A]] : [w[W.b], ...w[W.B]]);
function wear(s, id, lead) { const t = townOf(s, id), m = moodsOf(s, id); return Math.max(0.5, DAY.wear + (t.want >= 2 ? 1.6 : 0) + (t.c < t.pop ? 1.5 : 0) + (sour(s, id, 4) ? 1.4 : 0) + (sour(s, id, 0) ? 0.8 : 0) + (sour(s, id, 2) ? 0.6 : 0) - (m[3] > 60 ? 0.4 : 0) - (lead > 30 ? 0.8 : 0) - chiefMind(s, id).war * 0.2); }
export function warsDay(s) {
  const out = [];
  for (const w of warsOf(s)) {
    const [a, b] = w, f = (k) => side(w, k).reduce((x, id, j) => x + forceOf(s, id) * (j ? 0.5 : 1), 0), A = townOf(s, a), B = townOf(s, b);
    let d = clamp(Math.log2((f(1) + 1) / (f(-1) + 1)) * 1.2, -2.5, 2.5) + (B.want >= 2 ? 1.2 : 0) - (A.want >= 2 ? 1.2 : 0) + (blockadeOf(s, a, b) ? 1.4 : 0) - (blockadeOf(s, b, a) ? 1.4 : 0) + (holdOf(s, a, b) - holdOf(s, b, a)) * 3 + (B.c < B.pop ? 0.6 : 0) - (A.c < A.pop ? 0.6 : 0);
    for (const g of warsDay.more) d += g(s, w) || 0; // espions, faux ordres, héros
    if (warsDay.fight) d += warsDay.fight(s, w) || 0; w[W.sc] = r1(clamp(w[W.sc] + d, -100, 100)); w[W.wa] = r1(Math.min(120, w[W.wa] + wear(s, a, w[W.sc]))); w[W.wb] = r1(Math.min(120, w[W.wb] + wear(s, b, -w[W.sc]))); out.push([a, b, w[W.sc], w[W.wa], w[W.wb]]);
  }
  return out;
}
warsDay.more = []; warsDay.fight = null;

export function installWarDay() {
  if (!wants.more.includes(call)) wants.more.push(call); if (!townNeed.more.includes(swords)) townNeed.more.push(swords); if (!clanWhy.more.includes(feel)) clanWhy.more.push(feel);
}
function swords(s, id, o) { const q = quarrelOf(s, id), foe = foesOf(s, id)[0] ?? (q && q[W.st] === 2 ? (q[0] === id ? q[1] : q[0]) : -1), T = SETTLEMENTS[foe]; if (!T) return; o.sc += foesOf(s, id).length ? 22 : 14; o.why = 'war'; o.x = T.x; o.y = T.y; o.g = -1; } // en guerre, on loue des épées, et les deux camps enchérissent
function call(s, id, m, add) { const q = quarrelOf(s, id); if (q && q[W.st] >= 2 || foesOf(s, id).length) add(DEC.levy, 9 + m.war * 2 - (sour(s, id, 1) ? 3 : 0)); } // un bourg menacé arme des bras avant tout le reste
function feel(s, id, c, add) { // au premier jour on acclame, au trentième on compte les absents
  const F = foesOf(s, id); if (!F.length) return; const w = warsOf(s).find((x) => x[0] === id || x[1] === id || x[W.A].includes(id) || x[W.B].includes(id)), d = s.day - w[W.d], hot = d < 5;
  add([-10, -6, -8, hot ? 8 : 2, hot ? 2 : -Math.min(14, 2 + Math.floor(d / 3))][c], c === 3 ? 'on nous donne enfin des hommes' : hot && c === 4 ? 'on va leur apprendre' : 'cette guerre n\'en finit pas'); }
export const levyNow = (s, id) => (ruled(s, id, DEC.levy) ? 0 : (decree(s, id, DEC.levy), enroll(s, id))); // le héros écouté fait armer le bourg (power_hero.js)
