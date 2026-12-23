// www/src/cart_wear.js — Ce que la route use, casse et renverse (pur, 0 DOM/Three ; aléa = graine). Chaque case roulée use les roues
// et l'essieu (c.wr, 0 à 100) : plus dans la boue, sur le bas-côté, en charge ; davantage sur une roue de fortune ; énormément quand
// on traîne la caisse sur son moyeu. Une roue cède (c.wh = 2) d'autant plus souvent que tout est usé. Le roulier qui a sa hache (c.ax,
// ou une hache du chargement) et un arbre à portée taille une roue de fortune (c.fix minutes, le jour, c.wh = 1) ; sinon il traîne la
// charrette sur sa roue cassée, au pas, jusqu'au prochain bois ou jusqu'au bourg, et si l'usure va au bout l'essieu cède : la
// charrette est perdue (épave, caravan.js). Une charrette verse (c.tip) dans une descente, sur le bas-côté, dans la boue, chargée ou
// boiteuse : la moitié du chargement se répand dans le fossé (tas réel, ground.js ; dans l'eau, il est perdu), le roulier se fait mal,
// une roue casse parfois, une vieille caisse s'y brise. On la redresse à bras et au cheval (les passants s'arrêtent aider, le héros
// aussi : cart_jobs.js) puis on recharge ce qui reste dans le fossé. Au bourg, le charron remet tout en état contre la bourse de la
// charrette et des planches du bourg, et vend une hache à l'attelage qui n'en a pas.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { transientOf } from './climate.js';
import { townOf, goodPrice } from './economy.js';
import { dropAt, pileAt, prunePile } from './ground.js';
import { CARGO, ROAD, climbs, treeNear, ditchOf, roadLen } from './cart_road.js';
import { heave, driverOf } from './carter.js';
import { wrightOf, smithOf } from './cart_make.js';
import { laneAt } from './cart_lane.js';
import { BODY, dryK, bodyStep, bodyText } from './cart_body.js';

const FL = MATH_CAPS.FLAGS, N = {}, PLANK = 6, LOG = 5, IRON = 8, AXE = 9; // marchandises : planches, grumes, fer, outils (une hache)
export const WEAR = Object.freeze({ max: 100, base: 0.012, mud: 0.004, side: 0.05, load: 0.0005, temp: 1.6, drag: 0.8, brk: 0.000045, tip: 0.000035, wood: 6, fix: 90, mend: 40, axe: 80, frail: 70 });
// usure par case (sol ferme, par point de boue, bas-côté, par unité chargée) ; x roue de fortune ; + roue traînée ; risques de base
// (roue qui cède, charrette qui verse) par case ; cases jusqu'à l'arbre ; minutes de taille ; usure que le charron reprend ; attelages
// armés d'une hache (%) ; usure au-delà de laquelle une caisse qui verse peut s'y briser.
const load = (c) => { let n = 0; for (const k in c.g) n += c.g[k]; return n; };
const roll = (s, c, salt) => ((hash2D(c.id * 7919 + c.k, s.day * 1440 + s.minute + (c.t | 0), s.seed ^ salt) >>> 0) & 0xffff) / 65536;
const ev = (s, c, t, o) => s.events.push(Object.assign({ t, id: c.id, x: c.cx, y: c.cy, tick: s.tick }, o));

const crack = (s, c) => { c.wh = 2; c.ws = (hash2D(c.id * 31 + c.k, s.day * 1440 + s.minute, s.seed ^ 0x51de) >>> 9) & 1 ? 1 : -1; }; // une roue cède : la droite ou la gauche (c.ws)

// L'attelage est arrêté par sa charrette : prise dans l'ornière, renversée, essieu rompu, roue en cours de taille, ou arrêtée au bord
// du chemin pour un ouvrage (cart_care.js).
export const stuckOf = (c) => c.bog > 0 || c.tip > 0 || c.fix > 0 || c.bk > 0 || (!!c.jb && c.st === 0);
// A-t-il de quoi tailler une roue ? Sa hache de bord (tirée à la naissance de l'attelage), ou une hache du chargement.
export function axeOf(s, c) {
  if (c.ax === undefined) c.ax = (hash2D(c.id, 0xa7e, s.seed) >>> 0) % 100 < WEAR.axe ? 1 : 0;
  return c.ax > 0 || c.g[AXE] >= 1;
}
// Risque que la roue cède en entrant sur une case (0..1).
export function breakRisk(c, mud, ld, side) {
  return WEAR.brk * (1 + (c.wr || 0) / 25) * (1 + mud / 8) * (side ? 3 : 1) * (c.wh === 1 ? 3 : 1) * (0.6 + ld / 45) * (c.rim ? 0.5 : 1); // cerclées de fer : deux fois moins
}
// Risque de verser en entrant sur une case (0..1) : la descente, le bas-côté, la boue, la charge, la roue cassée.
export function tipRisk(c, mud, ld, side, down) {
  return WEAR.tip * (down ? 4 : 1) * (side ? 5 : 1) * (mud >= ROAD.slow ? 2.5 : 1) * (ld > 24 ? 1.6 : 1) * (c.wh === 2 ? 6 : 1);
}

// La charrette c est perdue (essieu brisé, caisse fendue) : le cheval est dételé ; caravan.wreck en fait une épave au même instant.
function collapse(s, c, why) {
  const he = c.h >= 0 && s.ext[c.h]; if (he && he.cart === c.id) delete he.cart;
  delete c.tip; delete c.fix; delete c.sp; delete c.spx; ev(s, c, 'cart_collapse', { why, drv: c.drv });
  return 3;
}

// La charrette verse : la moitié du chargement part dans le fossé (ou à l'eau), le roulier se fait mal, une roue casse parfois.
export function tipCart(s, c) {
  const h = hash2D(c.id, s.day * 1440 + s.minute + c.k, s.seed ^ 0x719) >>> 0, [x, y, wet] = ditchOf(s, c), inv = {}, sp = {}; let n = 0;
  for (const k in c.g) { const m = Math.floor(c.g[k] / 2); if (m < 1) continue; c.g[k] -= m; if (!(c.g[k] > 0)) delete c.g[k]; sp[k] = m; inv[CARGO[k]] = m; n += m; }
  if (n && !wet) { dropAt(s, x, y, inv, { title: 'Chargement renversé' }); c.sp = sp; c.spx = [x, y]; }
  const dn = driverOf(s, c, N); if (dn) setNpc(s, c.drv, { hp: Math.max(Math.min(dn.hp, 12), dn.hp - 4 - (h % 10)) }); // jeté du banc
  c.bd = Math.min(95, (c.bd || 0) + BODY.tip); if ((h >>> 4) % 3 === 0) crack(s, c); // la caisse prend le choc, une roue n'y survit pas toujours
  ev(s, c, 'cart_tip', { n, lost: wet && n ? 1 : 0, wh: c.wh === 2 ? 1 : 0 });
  if ((c.wr || 0) > WEAR.frail && (h >>> 8) % 3 === 0) return collapse(s, c, 'tip'); // la vieille caisse s'est fendue
  c.tip = Math.round(30 + load(c) * 1.5 + (h >>> 12) % 20); c.bt = 0; delete c.fix;
  return 2;
}

// Après chaque case roulée (caravan.stepCarts) : usure, roue qui cède, charrette qui verse, essieu qui casse. Retourne 0 rien, 1 roue
// cassée, 2 renversée, 3 perdue (caravan en fait une épave), 4 essieu rompu (jamais dans un passage étroit, un détour ou un bourg).
export function wearStep(s, c, mud, ld, side) {
  const wh = c.wh | 0, down = side ? 0 : climbs(s, c.r, c.k - c.d, -c.d);
  c.wr = Math.round(((c.wr || 0) + (WEAR.base + mud * WEAR.mud + (side ? WEAR.side : 0) + ld * WEAR.load) * (wh === 1 ? WEAR.temp : 1) * (c.rim ? 0.6 : 1) * dryK(c) + (wh === 2 ? WEAR.drag : 0)) * 1000) / 1000;
  if (c.wr >= WEAR.max) {
    if (wh === 2) return collapse(s, c, 'wear'); // traînée jusqu'au bout : l'essieu cède
    c.wr = WEAR.max * 0.75; crack(s, c); ev(s, c, 'cart_break', { axe: axeOf(s, c) ? 1 : 0, worn: 1 }); return 1; // usée jusqu'à la corde
  }
  if (wh < 2 && roll(s, c, 0x6b7e) < breakRisk(c, mud, ld, side)) { crack(s, c); ev(s, c, 'cart_break', { axe: axeOf(s, c) ? 1 : 0 }); return 1; }
  if (!(c.bog > 0) && roll(s, c, 0x7195) < tipRisk(c, mud, ld, side, down)) return tipCart(s, c);
  const held = !((c.bd || 0) > BODY.old) || c.bog > 0 || c.by || c.hs || c.k < 3 || c.k > roadLen(c.r) - 4 || roadLen.inLane(c.r, c.k) || laneAt.narrow(s, c.r, c.k);
  if (bodyStep(c, mud, ld, side, held ? 2 : roll(s, c, 0x5a4b))) { ev(s, c, 'cart_snap', { drv: c.drv }); return 4; }
  return 0;
}

// Remise sur ses roues : les sacs posés à côté remontent, et ce qui reste dans le fossé de ce qui y était tombé. by : 'self' | 'cart' | 'hero' | 'town'.
export function rightCart(s, c, by) {
  for (const k in c.lt || {}) c.g[k] = (c.g[k] || 0) + c.lt[k]; delete c.lt;
  const p = c.sp && c.spx && pileAt(s, c.spx[0], c.spx[1]); let back = 0;
  if (p) { for (const k in c.sp) { const key = CARGO[k], m = Math.min(p.inv[key] | 0, c.sp[k]); if (m > 0) { p.inv[key] -= m; c.g[k] = (c.g[k] || 0) + m; back += m; } } prunePile(s, p); }
  delete c.sp; delete c.spx; delete c.tip; delete c.bt; delete c.b0; delete c.hp;
  ev(s, c, 'cart_right', { by, back, drv: c.drv });
  return true;
}
// Une minute de taille (roulier ou héros) : la roue de fortune est posée quand c.fix tombe à zéro.
export function fixStep(s, c, mins = 1, by = 'self') {
  c.fix -= mins; if (c.fix > 0) return false;
  delete c.fix; c.wh = 1; c.wr = Math.min(c.wr || 0, 60); ev(s, c, 'cart_fixed', { by, drv: c.drv });
  return true;
}

// Une minute où l'attelage pourrait rouler (jour, roulier éveillé) : renversée, on la redresse ; roue en taille, on taille ; roue cassée
// avec une hache et du bois à portée, on s'y met. Retourne true si la charrette reste sur place cette minute.
export function cartHeld(s, c) {
  if (c.tip > 0) {
    const A = transientOf(s).aid, help = (A && A.get(c.id)) || []; if (A) A.delete(c.id);
    c.bt = (c.bt | 0) + 1;
    const g = heave(s, c, [c.h, c.drv, ...help], ROAD.slow);
    if (!g && load(c) >= 2) { const lt = c.lt || (c.lt = {}); for (const k in c.g) { const m = Math.ceil(c.g[k] / 2); lt[k] = (lt[k] || 0) + m; c.g[k] -= m; if (!(c.g[k] > 0)) delete c.g[k]; } } // trop lourde : on décharge sur le talus
    c.tip -= g; if (c.tip <= 0) rightCart(s, c, help.length ? 'cart' : 'self');
    return true;
  }
  if (c.fix > 0) { fixStep(s, c); return true; }
  if (c.wh !== 2 || !axeOf(s, c)) return false;
  const T = transientOf(s), M = T.nowood || (T.nowood = new Map()); if (M.get(c.id) === c.k) return false; // pas d'arbre ici : on traîne jusqu'au prochain
  if (!treeNear(s, c.cx, c.cy, WEAR.wood)) { M.set(c.id, c.k); return false; }
  M.delete(c.id); c.fix = WEAR.fix + ((hash2D(c.id, s.day, s.seed ^ 0xf1c) >>> 0) % 60); ev(s, c, 'cart_fix', { drv: c.drv });
  return true;
}

// Arrivée au bourg T : on remet la charrette sur ses roues s'il le faut, le charron répare (planches du bourg, sinon une roue de
// fortune taillée dans une grume), la bourse paie ; une hache pour qui n'en a pas. Retourne ce que la bourse a payé.
export function mendAt(s, c, T) {
  if (c.tip > 0) rightCart(s, c, 'town');
  if (c.fix > 0) delete c.fix;
  const t = townOf(s, T.id); if (!t) return 0;
  let paid = 0;
  if (!axeOf(s, c) && t.g[AXE] >= 1) { const p = Math.ceil(goodPrice(s, T.id, AXE)); if (c.c >= p) { t.g[AXE] -= 1; c.c -= p; t.c += p; c.ax = 1; paid += p; } }
  if (mendAt.body) paid += mendAt.body(s, c, T, t); // la caisse, l'essieu, le pot de graisse (cart_care.js)
  if (!(c.wh > 0) && !((c.wr || 0) >= WEAR.mend)) return paid;
  const wh = c.wh | 0, cost = Math.min(Math.floor(c.c), Math.round(4 + (c.wr || 0) / 8 + (wh ? 6 : 0)));
  const W = wrightOf(T); // sans charron, on ne fait qu'une roue de fortune et l'on resserre les moyeux
  if (wh && W && t.g[PLANK] >= 2) { t.g[PLANK] -= 2; delete c.wh; delete c.ws; if (c.rim) { if (smithOf(T) && t.g[IRON] >= 1) t.g[IRON] -= 1; else delete c.rim; } } // roue neuve, recerclée s'il y a forge et fer
  else if (wh === 2 && t.g[LOG] >= 1) { t.g[LOG] -= 1; c.wh = 1; } // sinon de fortune ; sans bois au bourg, elle repart comme elle est
  c.wr = c.wh ? Math.min(c.wr || 0, 40) : W ? 0 : Math.min(c.wr || 0, 30); c.c -= cost; t.c += cost; paid += cost;
  ev(s, c, 'cart_mend', { town: T.id, cost, wh: c.wh | 0 });
  return paid;
}

// Son état en mots, le pire d'abord (dialogues, gestes du monde).
export function wheelText(c) {
  if (c.tip > 0) return 'couchée dans le fossé';
  if (c.bk > 0) return bodyText(c);
  if (c.fix > 0) return 'une roue à tailler';
  if (c.wh === 2) return 'traînée sur une roue cassée';
  if (c.wh === 1) return 'sur une roue de fortune';
  const b = bodyText(c); return (c.bd || 0) >= BODY.frail || !((c.wr || 0) > 60) ? b : 'fatiguée, les roues ont du jeu';
}
