// www/src/hostage.js — Les otages (pur, 0 DOM/Three/aléa). Un vaincu dont on doute laisse un des siens en gage : un vrai parent du maire (à défaut,
// un notable) part vivre chez le vainqueur, mange à sa table, et ne rentre que quand la parole a tenu. Un espion pris finit de la même façon. Tant
// qu'il est là, son maire y regarde à deux fois avant de frapper. S'il trahit quand même, l'hôte rend l'otage s'il a du cœur ; sinon il le tue, et
// deux bourgs s'en souviennent. Le héros peut racheter un otage (power_hero.js).
// État : s.w.pw.ho = [[qui, de quel bourg, chez qui, dernier jour, vie d'avant { town, home, work, hearth, house }]] ; l'otage porte ext.hos = 1.
import { MATH_CAPS } from './data_world.js';
import { SETTLEMENTS } from './settlement.js';
import { getNpc } from './state.js';
import { mayorOf } from './mayor.js';
import { kinOf } from './memo.js';
import { slay, relocate } from './cause_acts.js';
import { warm, WHY } from './amity.js';
import { isRoyal } from './royals.js';
import { heroKin } from './zone_ledger.js';
import { recover } from './livelihood.js';
import { pwOf, pwCheck } from './power.js';
import { chiefMind, AIM } from './chief.js';
import { clansIn } from './clans.js';
import { herald, PN } from './power_lines.js';

const FL = MATH_CAPS.FLAGS, N = {}, KEYS = ['town', 'home', 'work', 'hearth', 'house'];
export const HOST = Object.freeze({ days: 25, max: 5, ransom: 60, calm: 12 });
export const hostagesOf = (s) => (s.w && s.w.pw && s.w.pw.ho) || [];
export const hostageAt = (s, at, from = -1) => hostagesOf(s).filter((h) => h[2] === at && (from < 0 || h[1] === from));
export const hostageMe = (s, i) => hostagesOf(s).find((h) => h[0] === i) || null;
const fit = (s, i) => { const e = s.ext[i], n = getNpc(s, i, N); return !!e && !heroKin(s, i) && !e.hos && !e.spy && !e.levy && !e.pik && !e.guet && !e.bw && e.grp === undefined && e.unit === undefined && e.ost === undefined && e.cart === undefined && e.site === undefined && e.job !== 'mayor' && !isRoyal(s, i) && (n.bitFlags & (FL.ALIVE | FL.HOSTILE | FL.PRISON | FL.BEAST | FL.PLAYER)) === FL.ALIVE; };

// Quelqu'un change de toit : on garde de quoi le rendre à sa vie. Rend l'ancienne vie, ou null (sous les yeux du héros, on attend).
export function lodge(s, i, to) {
  recover(s, i); const e = s.ext[i], T = SETTLEMENTS[to], was = {}; for (const k of KEYS) if (e[k] !== undefined) was[k] = e[k]; const at = [Math.round(T.x) + 1, Math.round(T.y) + 2];
  if (!relocate(s, [i], at[0], at[1])) return null; delete e.house; delete e.den; Object.assign(e, { town: to, work: at, hearth: at }); if (s.rt) s.rt[i] = null; return was;
}
export function unlodge(s, i, was) { const e = s.ext[i]; if (!e || e.grp !== undefined || heroKin(s, i)) return; recover(s, i); delete e.bw; const h = was.home || [SETTLEMENTS[was.town].x, SETTLEMENTS[was.town].y + 1]; relocate(s, [i], Math.round(h[0]), Math.round(h[1])); for (const k of KEYS) { if (was[k] !== undefined) e[k] = was[k]; else delete e[k]; } delete e.den; if (s.rt) s.rt[i] = null; } // vu du héros, il rentre à pied : son toit a changé, ses pas suivent

// Le bourg `from` laisse un des siens à `to`. who : un espion pris ; sinon un proche du maire, puis le plus en vue des marchands ou des paysans.
export function takeHostage(s, from, to, who = -1, was = null) {
  if (from === to || hostagesOf(s).length >= HOST.max || hostageAt(s, to, from).length) return null; const m = mayorOf(s, from);
  const L = who >= 0 ? [who] : [...(m >= 0 ? kinOf(s, m) : []), ...clansIn(s, from).slice(0, 2).map((c) => c.lead)].filter((i) => i >= 0 && s.ext[i] && s.ext[i].town === from && fit(s, i));
  for (const i of L) { const w = was || lodge(s, i, to); if (!w) continue; s.ext[i].hos = 1; const h = [i, from, to, s.day + HOST.days, w], P = pwOf(s); (P.ho || (P.ho = [])).push(h); herald(s, PN.hostage, [from, to, i], to, 1); s.events.push({ t: 'hostage', k: 'taken', idx: i, from, town: to, tick: s.tick }); return h; }
  return null;
}
const drop = (s, h) => { const P = pwOf(s); P.ho = hostagesOf(s).filter((x) => x !== h); if (!P.ho.length) delete P.ho; };
const ours = (s, h) => { if (!heroKin(s, h[0])) return false; drop(s, h); delete s.ext[h[0]].hos; return true; }; // parti avec le héros, ou marié à lui : plus le gage de personne
export function freeHostage(s, h, by = 0) { drop(s, h); const e = s.ext[h[0]]; if (e) delete e.hos; unlodge(s, h[0], h[4]); warm(s, h[1], h[2], 6, WHY.peace); herald(s, PN.freed, [h[1], h[2], by], h[2], 0); s.events.push({ t: 'hostage', k: 'freed', idx: h[0], from: h[1], town: h[2], by, tick: s.tick }); return true; }
// `from` a frappé l'hôte : que fait-il de l'otage ? Rend 1 (tué), -1 (rendu), 0 (gardé).
export function reckon(s, from, to) {
  let r = 0; for (const h of hostageAt(s, to, from)) { if (ours(s, h)) continue; const m = chiefMind(s, to); if (m.aim === AIM.people || m.aim === AIM.faith || m.word >= 3) { freeHostage(s, h); r = -1; } else if (m.war >= 2 && m.word <= 1 && slay(s, h[0], 'hostage', -1, false)) { drop(s, h); reckon.slain(s, h); r = 1; } } return r;
}
reckon.slain = (s, h) => { warm(s, h[1], h[2], -20, WHY.war); herald(s, PN.slain, [h[1], h[2], h[0]], h[2], 2); s.events.push({ t: 'hostage', k: 'slain', idx: h[0], from: h[1], town: h[2], tick: s.tick }); }; // war.js y ajoute le tort

// Le jour : la parole a tenu, il rentre ; il est mort chez l'hôte, on n'y croit pas. Rend [[de, chez, 'free' | 'dead']].
export function hostageDay(s, atWar = null) {
  const out = []; for (const h of [...hostagesOf(s)]) { const n = getNpc(s, h[0], N), e = s.ext[h[0]]; if (!e || !e.hos || !(n.bitFlags & FL.ALIVE)) { drop(s, h); warm(s, h[1], h[2], -12, WHY.war); s.events.push({ t: 'hostage', k: 'dead', idx: h[0], from: h[1], town: h[2], tick: s.tick }); out.push([h[1], h[2], 'dead']); } else if (ours(s, h)) out.push([h[1], h[2], 'gone']); else if (h[3] < s.day && !(atWar && atWar(s, h[1], h[2]))) { freeHostage(s, h); out.push([h[1], h[2], 'free']); } } return out;
}
(pwCheck.more || (pwCheck.more = [])).push((s, P) => { for (const h of P.ho || []) if (!SETTLEMENTS[h[1]] || !SETTLEMENTS[h[2]] || !h[4] || h[4].town === undefined) return 'otage mal formé : ' + JSON.stringify(h); return (P.ho || []).length > HOST.max ? 'trop d\'otages' : ''; });
