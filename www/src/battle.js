// www/src/battle.js — Deux osts face à face (pur). Loin du héros la mêlée se compte minute par minute : la force de chacun (hommes debout, armes, moral)
// use l'autre, des hommes tombent, blessés ou morts, le moral cède, un camp tourne le dos. Sous les yeux du héros, battle_near.js fait la même bataille avec
// de vrais duels ; les tombés, le moral et la déroute se comptent ici pour les deux. L'attaquant porte bt = [ost ennemi, minute du début, x, y, hommes debout
// des deux camps au premier choc]. Une bataille a des suites : prisonniers, butin, avance dans la guerre, nouvelles (battle.after).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { slay, inView } from './cause_acts.js';
import { strike } from './eco_hunt.js';
import { solidAt } from './collide.js';
import { r1, living } from './zone_ledger.js';
import { PH, OST, ostsOf, ostById, ostOf, menOf, powerOf, versus, nowMin, chiefIn, leave, grip } from './ost.js';
import { stride, centre, aim, rest, wtO } from './ost_march.js';
import { SETTLEMENTS } from './settlement.js';

const FL = MATH_CAPS.FLAGS, N = {}, roll = (s, a, b) => ((hash2D(a, b, s.seed ^ 0x0b57) >>> 0) % 1000) / 1000;
// meet : cases entre deux têtes de colonne qui se voient ; hit : points de vie perdus par point de force et par minute ; back, left : moral et part des hommes
// sous lesquels on tourne le dos ; chief : moral perdu quand le chef tombe ; down : minutes à terre ; wall : force de ceux qui tiennent une brèche ; long : la nuit sépare
export const BT = Object.freeze({ meet: 13, hit: 0.03, back: 20, left: 0.34, chief: 24, down: 240, wall: 1.25, long: 150, win: 14, big: 12 });

export const fights = (s) => ostsOf(s).filter((o) => o.bt).map((o) => [o, ostById(s, o.bt[0])]).filter(([, b]) => b);
export const inFight = (s, o) => !!o.bt || ostsOf(s).some((q) => q.bt && q.bt[0] === o.id);
export const foesAt = (s, o, r) => { const [x, y] = centre(s, o); return ostsOf(s).filter((q) => q !== o && q.ph !== PH.muster && q.ph !== PH.wall && !q.rt && versus(s, o.t, q.t) > 0 && menOf(s, q).length && Math.hypot(centre(s, q)[0] - x, centre(s, q)[1] - y) <= r); };

export function engage(s, a, b, x, y) {
  a.bt = [b.id, nowMin(s), Math.round(x), Math.round(y), Math.max(1, menOf(s, a).length), Math.max(1, menOf(s, b).length)]; for (const o of [a, b]) for (const i of o.m) if (living(s, i)) { grip(s, i); rest(s, i, false); }
  s.events.push({ t: 'ost', k: 'battle', town: a.t, to: b.t, x: a.bt[2], y: a.bt[3], tick: s.tick }); return a.bt;
}

// Un homme tombe : quatre sur cinq sont blessés et restent à terre, les autres meurent. by : qui l'a frappé (-1 : dans la mêlée, hors de vue).
export function fell(s, i, by = -1) {
  const o = ostOf(s, i), n = getNpc(s, i, N), e = s.ext[i], dead = roll(s, i, s.tick) < OST.die, chief = !!o && o.c === i, n0 = o ? Math.max(3, o.n) : 9;
  if (o && wtO(s).up.has(o.id)) wtO(s).up.get(o.id).delete(i); if (s.react) delete s.react[i]; if (dead) { if (by >= 0) strike(s, by, i, 9999, 'war'); else slay(s, i, 'war', -1, false); if (o) { o.ld = (o.ld | 0) + 1; leave(s, o, i); } }
  else { setNpc(s, i, { hp: Math.max(1, Math.min(n.hp, Math.floor(n.maxHp * (OST.fall - 0.05)))), bitFlags: (n.bitFlags | FL.ASLEEP) & ~FL.FLEE, actionAnim: 3 }); e.ko = Math.max(e.ko | 0, s.tick + BT.down * 10); s.events.push({ t: 'ko', idx: i, by, k: 'blow', war: 1, tick: s.tick }); }
  if (!o) return dead; o.mo = Math.max(0, r1(o.mo - 45 / n0 - (chief ? BT.chief : 0))); if (chief) { s.events.push({ t: 'ost', k: 'chief', idx: i, town: o.t, tick: s.tick }); chiefIn(s, o); } return dead;
}
export function hurt(s, i, dmg, by = -1) { const n = getNpc(s, i, N); if (n.hp - dmg <= n.maxHp * OST.fall) { fell(s, i, by); return true; } if (by >= 0) return strike(s, by, i, dmg, 'war'); setNpc(s, i, { hp: n.hp - dmg }); return false; }

// Une minute hors de vue : chaque camp rend les coups selon sa force ; ils tombent sur deux ou trois hommes.
function grind(s, from, onto, k) {
  const L = menOf(s, onto); if (!L.length) return; let d = powerOf(s, from) * BT.hit * k * (0.6 + 0.8 * roll(s, from.id, nowMin(s))); const c = Math.min(3, L.length);
  for (let j = 0; j < c; j++) { const i = L[Math.floor(roll(s, onto.id * 7 + j, nowMin(s)) * L.length)]; if (living(s, i) && !(s.ext[i].ko > s.tick)) hurt(s, i, Math.max(1, Math.round(d / c))); }
}
// Les deux lignes, hors de vue : chacun à sa place, face à face, à une longueur de pique.
export function line(s, a, b) {
  const [, , x, y] = a.bt, A = centre(s, a), dx = A[0] - x, dy = A[1] - y, d = Math.hypot(dx, dy) || 1, ux = d > 1.5 ? dx / d : 1, uy = d > 1.5 ? dy / d : 0;
  for (const [o, k] of [[a, 1.5], [b, -1.5]]) menOf(s, o).forEach((i, m) => { const w = ((m >> 1) + 1) * (m & 1 ? 1 : -1) * 0.8, r = k + Math.sign(k) * (m % 3), px = Math.round(x + ux * r - uy * w), py = Math.round(y + uy * r + ux * w); if (!solidAt(s, px, py)) stride(s, i, px, py); });
}
export const seen = (s, a) => inView(s, a.bt[2], a.bt[3], -6);

// Une minute de bataille -> null, ou { win, lose } quand un camp a rompu. duel(s, a, b) : la même minute sous les yeux du héros.
export function battle(s, a, b, k = {}) {
  const near = seen(s, a), many = fights(s).filter(([, q]) => q === b).length || 1, kb = (k.b || 1) / many;
  if (near && battle.duel) battle.duel(s, a, b); else { if (a.nr) { delete a.nr; for (const o of [a, b]) for (const i of o.m) if (s.react) delete s.react[i]; } line(s, a, b); grind(s, a, b, k.a || 1); if (menOf(s, b).length) grind(s, b, a, kb); } if (near) a.nr = 1;
  const pa = powerOf(s, a) * (k.a || 1), pb = powerOf(s, b) * kb, slide = (o, me, him) => { if (me < him * 0.5) o.mo = Math.max(0, r1(o.mo - 1.5)); else if (me > him * 1.6) o.mo = Math.min(95, r1(o.mo + 0.5)); }; slide(a, pa, pb); slide(b, pb, pa);
  const done = (o, n0) => { const L = menOf(s, o).length; return !L || L < Math.max(1, n0 * BT.left) || o.mo < BT.back; }, fa = done(a, a.bt[4]), fb = done(b, a.bt[5]);
  if (fa || fb) return finish(s, a, b, fa && (!fb || pa < pb) ? b : a);
  if (nowMin(s) - a.bt[1] > BT.long) return finish(s, a, b, pa > pb ? a : b, 1); // la nuit tombe sur des hommes épuisés : le plus faible se retire
  return null;
}
function finish(s, a, b, win, tired = 0) {
  const lose = win === a ? b : a, bt = a.bt, had = win === a ? bt[5] : bt[4], out = { win, lose, x: bt[2], y: bt[3], tired, had }; for (const [q, z] of fights(s)) if (q === lose || z === lose) delete q.bt; delete a.bt; delete a.nr;
  for (const o of [a, b]) for (const i of o.m) { if (s.react) delete s.react[i]; wtO(s).run.delete(i); } win.mo = Math.min(95, r1(win.mo + BT.win)); lose.mo = Math.max(0, r1(lose.mo - 10)); lose.lost = 1;
  if (battle.after) battle.after(s, out); return out;
}
battle.duel = battle.after = null;

// La déroute, ou le retour : l'ost repart d'où il est vers son bourg.
export function homeward(s, o, rout = 0) { const T = SETTLEMENTS[o.t], [x, y] = centre(s, o); o.ph = PH.home; if (rout) o.rt = 1; else delete o.rt; delete o.pause; delete o.z; delete o.bt; delete o.as; delete o.e; aim(s, o, x, y, T.x, T.y + 1); return o; }
