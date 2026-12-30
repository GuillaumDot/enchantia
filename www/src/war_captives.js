// www/src/war_captives.js — Les prisonniers de guerre (pur) : les vaincus restés à terre suivent la colonne du vainqueur, sont tenus dans son bourg (hostage.lodge :
// même toit, même table que tout le monde, sous l'œil du guet), rachetés par les leurs, s'évadent parfois, et rentrent tous à la paix.
// ost.cp : [[homme, geôlier, jour, son bourg, ancienne vie ou null tant que le héros regarde]].
import { getNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { townOf, townWage, townPay } from './economy.js';
import { lodge, unlodge } from './hostage.js';
import { living, heroKin } from './zone_ledger.js';
import { atWar } from './war.js';
import { PH, ostW, ostAt, menOf, leave, loose, grip, ostCheck } from './ost.js'; import { release } from './war_day.js';

export const CAPT = Object.freeze({ max: 6, each: 15, every: 3, run: 0.06 }); // prisonniers sur l'île ; rançon par homme ; jours entre deux marchandages ; évasion par jour
const N = {}, roll = (s, a, b) => ((hash2D(a, b, s.seed ^ 0x3ca9) >>> 0) % 1000) / 1000;
export const heldBy = (s, id) => ((ostAt(s) || {}).cp || []).filter((c) => c[1] === id);
export const heldFrom = (s, id) => ((ostAt(s) || {}).cp || []).filter((c) => c[3] === id);
export const captMe = (s, i) => ((ostAt(s) || {}).cp || []).find((c) => c[0] === i) || null;
const count = (O) => O.cp.length + O.L.reduce((a, o) => a + (o.pr ? o.pr.length : 0), 0);

// Après la bataille : ceux du camp vaincu qui gisent sur le terrain sont pris, un pour deux vainqueurs debout.
export function seize(s, win, lose) {
  const O = ostW(s), L = lose.m.filter((i) => living(s, i) && s.ext[i].ko > s.tick && !heroKin(s, i) && !s.ext[i].peer), cap = Math.min(CAPT.max - count(O), Math.ceil(menOf(s, win).length / 2)), out = [], kept = win.q === 2 || win.ph === PH.hold || (win.ph === PH.camp && (!!win.so || (lose.q !== 2 && lose.ph !== PH.hold))); // qui reste sur place les fait mener chez lui ; une colonne les emmène
  for (const i of L.slice(0, Math.max(0, cap))) { leave(s, lose, i); if (kept) hold(s, i, win.t); else { grip(s, i); (win.pr || (win.pr = [])).push(i); } out.push(i); }
  if (out.length) s.events.push({ t: 'ost', k: 'taken', town: win.t, from: lose.t, n: out.length, idx: out[0], tick: s.tick }); return out;
}
export function hold(s, i, at) { const O = ostW(s), e = s.ext[i], from = e.town; if (from === undefined || from === at) return loose(s, i); loose(s, i); release(s, i); delete e.qt; delete e.wp; e.hos = 1; O.cp.push([i, at, s.day, from, null]); place(s, O.cp[O.cp.length - 1]); return true; }
function place(s, c) { if (c[4]) return; const was = lodge(s, c[0], c[1]); if (was) c[4] = was; }
export function arrive(s, o) { for (const i of o.pr || []) if (living(s, i)) hold(s, i, o.t); delete o.pr; } // la colonne rentre avec ses prisonniers
export function setFree(s, c, why = 'peace') { const O = ostW(s), e = s.ext[c[0]]; O.cp = O.cp.filter((x) => x !== c); if (!e || !living(s, c[0])) return false; delete e.hos; if (c[4]) unlodge(s, c[0], c[4]); s.events.push({ t: 'ost', k: why === 'run' ? 'escaped' : 'freed', idx: c[0], town: c[3], from: c[1], tick: s.tick }); return true; }

export function captivesHour(s) { const O = ostAt(s); if (O && O.cp.length) for (const c of O.cp) if (!c[4]) place(s, c); }
export function captivesDay(s) {
  const O = ostAt(s); if (!O || !O.cp.length) return []; const out = [];
  for (const c of [...O.cp]) {
    const e = s.ext[c[0]]; if (!living(s, c[0]) || !e || !e.hos || e.follow) { O.cp = O.cp.filter((x) => x !== c); if (e) delete e.hos; continue; }
    if (!atWar(s, c[1], c[3])) { setFree(s, c); out.push([c[0], 'peace']); continue; } const t = townOf(s, c[3]);
    if (c[4] && s.day > c[2] && (s.day - c[2]) % CAPT.every === 0 && t && t.c - CAPT.each > t.pop * 2) { townPay(s, c[1], townWage(s, c[3], CAPT.each)); setFree(s, c, 'ransom'); out.push([c[0], 'ransom']); }
    else if (c[4] && s.day > c[2] + 1 && roll(s, c[0], s.day) < CAPT.run) { setFree(s, c, 'run'); out.push([c[0], 'run']); }
  }
  return out;
}
ostCheck.more.push((s, O) => { for (const c of O.cp) if (!SETTLEMENTS[c[1]] || !SETTLEMENTS[c[3]] || (c[4] && c[4].town === undefined)) return 'prisonnier mal formé : ' + JSON.stringify(c); for (const o of O.L) for (const i of o.pr || []) if (o.m.includes(i)) return 'prisonnier et soldat : ' + i; return O.cp.length > CAPT.max + 2 ? 'trop de prisonniers' : ''; });
export const bounds = (s, o) => (o.pr || []).filter((i) => { if (!living(s, i) || !(getNpc(s, i, N).hp > 0)) return false; if (!s.ext[i].bd) return true; loose(s, i); return false; }); // le héros en a lié un : il est à lui
