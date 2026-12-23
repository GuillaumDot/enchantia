// www/src/cart_care.js — Réparer et entretenir une charrette (pur, 0 DOM/Three/aléa) : les mêmes ouvrages pour tous (JOB), roulier,
// roulier qui passe, charron, héros. GRAISSER l'essieu (le pot de graisse du bord : c.pot, rempli au bourg), RECLOUER la caisse (une planche),
// REFAIRE une roue à neuf (deux planches), REMONTER l'essieu rompu (une planche et un rondin, ou une hache et un arbre), REMETTRE EN
// ÉTAT une épave encore saine (trois planches et un rondin). Rien n'est gratuit : chaque ouvrage prend de vrais matériaux et du temps.
// LE ROULIER s'occupe de la sienne quand il est arrêté (à l'aube au bivouac, à la halte, au relais) : c.jb = [ouvrage, minutes qui
// restent] ; l'essieu qui hurle, il s'arrête au bord du chemin. LE CHARRON du bourg la prend dès qu'elle arrive fatiguée : c.sh = [bourg,
// minutes], un habitant y travaille sous les yeux du héros (job_world.js : cartJob), puis cart_wear.mendAt la rend réparée. UN AUTRE
// ROULIER qui passe donne ses planches et un coup de main (giveHand). Le héros : cart_hands.js. Le charron à pied : cart_rescue.js.
import { SETTLEMENTS } from './settlement.js';
import { townOf } from './economy.js';
import { roadLen, treeNear } from './cart_road.js';
import { WEAR, axeOf, mendAt } from './cart_wear.js';
import { wrightOf } from './cart_make.js';
import { pitchCamp } from './cart_camp.js';

const PLANK = 6, LOG = 5, BY_ID = Object.fromEntries(SETTLEMENTS.map((t) => [t.id, t]));
// fr : ce qu'on lit ; go : minutes du héros ; npc : minutes d'un roulier ; plank, log : matériaux ; pay : ce que le roulier donne ; tire : fatigue
export const JOB = Object.freeze({
  grease: { fr: 'Graisser l\'essieu', go: 6, npc: 10, plank: 0, log: 0, pay: 2, tire: 3 }, nail: { fr: 'Reclouer la caisse', go: 10, npc: 25, plank: 1, log: 0, pay: 4, tire: 8 },
  mend: { fr: 'Réparer la roue', go: 12, npc: 90, plank: 0, log: 0, pay: 0, tire: 0 }, wheel: { fr: 'Refaire la roue à neuf', go: 18, npc: 60, plank: 2, log: 0, pay: 10, tire: 14 },
  axle: { fr: 'Remonter l\'essieu', go: 20, npc: 120, plank: 1, log: 1, pay: 12, tire: 20 }, wreck: { fr: 'Remettre en état', go: 30, npc: 150, plank: 3, log: 1, pay: 0, tire: 30 } });
export const CARE = Object.freeze({ dry: 25, nail: 20, worn: 50, rest: 40, tired: 45, halt: 85, sound: 5, pots: 4, heal: 35, shop: 40, per: 0.35, hand: 80, pass: 3 });
// héros : à partir de quand on propose de graisser, reclouer, refaire une roue ; roulier : essieu, caisse, au repos ; essieu, en route ;
// jours de pourriture au-delà desquels une épave est perdue ; graissages par pot ; ce que rend une planche ; charron : à partir de quand,
// minutes par point de caisse ; minutes d'une réparation à deux rouliers ; cases d'où l'on s'arrête.

// Les ouvrages dont c a besoin, le plus pressé d'abord (clés de JOB).
export function wantsOf(c) {
  if (c.st === 2) return c.ok || c.rot > CARE.sound ? [] : ['wreck'];
  if (c.tip > 0) return []; // d'abord la redresser
  if (c.bk > 0) return ['axle'];
  const L = []; if (c.wh > 1) L.push('mend'); if (c.wh > 0 || (c.wr || 0) >= CARE.worn) L.push('wheel');
  if ((c.bd || 0) >= CARE.nail) L.push('nail'); if ((c.dry || 0) >= CARE.dry) L.push('grease');
  return L;
}
// L'ouvrage k accompli sur c : ce qui change. by : 'self' | 'cart' | 'hero' | 'wright'.
export function doCare(s, c, k, by = 'self') {
  if (k === 'grease') delete c.dry;
  else if (k === 'nail') { c.bd = Math.max(0, (c.bd || 0) - CARE.heal); c.pt = 1; }
  else if (k === 'wheel') { delete c.wh; delete c.ws; delete c.fix; c.wr = Math.min(c.wr || 0, 4); }
  else if (k === 'axle') { delete c.bk; delete c.jb; c.bd = Math.min(c.bd || 0, 55); delete c.dry; c.pt = 1; }
  else if (k === 'wreck') { c.ok = 1; c.rot = 0; c.bd = Math.min(c.bd || 0, 45); c.wr = Math.min(c.wr || 0, 45); c.pt = 1; for (const q of ['wh', 'ws', 'bk', 'dry', 'tip', 'fix', 'jb', 'sh']) delete c[q]; }
  s.events.push({ t: 'cart_care', id: c.id, k, by, drv: c.drv, x: c.cx, y: c.cy, tick: s.tick });
}

const goods = (c, k, n) => (c.g && c.g[k] >= n);
const take = (c, k, n) => { c.g[k] -= n; if (!(c.g[k] > 0)) delete c.g[k]; };
const timber = (s, c) => axeOf(s, c) && treeNear(s, c.cx, c.cy, WEAR.wood); // sa hache et un arbre à portée
// Le roulier a-t-il de quoi faire k ? use : il s'en sert. Ses planches sont celles du chargement.
function carterHas(s, c, k, use = false) {
  const J = JOB[k]; if (k === 'grease') { if ((c.pot ?? 1) < 1) return false; if (use) c.pot = (c.pot ?? 1) - 1; return true; }
  const pl = goods(c, PLANK, J.plank), lg = !J.log || goods(c, LOG, J.log), tr = pl && lg ? false : k === 'axle' && timber(s, c); if (!(pl && lg) && !tr) return false; // un essieu de fortune, équarri à la hache
  if (use && !tr) { if (J.plank) take(c, PLANK, J.plank); if (J.log) take(c, LOG, J.log); }
  return true;
}
function pick(s, c) { // ce que le roulier entreprend de lui-même
  if (c.bk > 0) return 'axle'; const d = c.dry || 0;
  if (c.st !== 1) return d >= CARE.halt && !c.by && !roadLen.inLane(c.r, c.k) ? 'grease' : ''; // en route : seulement l'essieu qui hurle, jamais dans une ruelle
  return d >= CARE.rest ? 'grease' : (c.bd || 0) >= CARE.tired && !c.wh ? 'nail' : '';
}
// Une minute de l'attelage c (caravan.stepCarts), dv : son meneur (2 : à l'œuvre), day : il fait jour. Retourne 0 rien, 1 l'attelage reste
// sur place cette minute, 2 l'essieu rompu, nul secours depuis des jours : on l'abandonne. L'essieu rompu, le roulier s'y met, ou attend
// (careStep.wait, cart_rescue.js : la nouvelle arrive au bourg) ; la nuit, il campe à côté.
export function careStep(s, c, dv, day) {
  const H = s.wt && s.wt.care; if (H && H.id === c.id) return c.fix > 0 ? 0 : 1; // le héros est à l'ouvrage : on ne bouge pas
  if (c.sh) { if (!day || --c.sh[1] > 0) return 1; const T = BY_ID[c.sh[0]]; delete c.sh; if (T) mendAt(s, c, T); return 1; } // chez le charron
  if (c.bk > 0) {
    c.bk++; if (careStep.wait && careStep.wait(s, c)) return 2;
    if (dv === 2 && !day) { if (c.st === 0) { c.st = 1; c.w = 0; pitchCamp(s, c, 0); } return 1; }
    if (dv === 2 && !c.w) c.st = 0;
    if (dv === 2 && !c.jb) for (const q of s.w.carts) if (q.st === 0 && q !== c && Math.max(Math.abs(q.cx - c.cx), Math.abs(q.cy - c.cy)) <= CARE.pass && giveHand(s, q, c)) break; // on le croise, on le double : qui a du bois lui en laisse
  }
  if (dv < 2 || c.bog > 0 || c.tip > 0 || c.fix > 0) return 0;
  if (c.jb) { if (--c.jb[1] <= 0) { const [k, , by] = c.jb; delete c.jb; doCare(s, c, k, by ? 'cart' : 'self'); } return 1; }
  const k = pick(s, c); if (!k || !carterHas(s, c, k, true)) return c.bk > 0 ? 1 : 0;
  c.jb = [k, JOB[k].npc]; s.events.push({ t: 'cart_fix', id: c.id, k, drv: c.drv, x: c.cx, y: c.cy, tick: s.tick });
  return 1;
}

// L'attelage c passe devant w, l'essieu rompu : il lui laisse ses planches et l'aide à le remonter. Vrai s'il s'arrête cette minute.
export function giveHand(s, c, w) {
  if (!(w.bk > 0) || w.jb || !(w.drv >= 0) || !carterHas(s, c, 'axle')) return false;
  carterHas(s, c, 'axle', true); w.jb = ['axle', CARE.hand, 1]; const due = Math.min(6, Math.floor(w.c)); w.c -= due; c.c += due;
  s.events.push({ t: 'cart_aid', id: c.id, to: w.id, k: 'axle', x: w.cx, y: w.cy, tick: s.tick }); return true;
}

// Arrivée au bourg T : la charrette fatiguée va chez le charron, sinon on la remet en route sur-le-champ. Retourne les minutes qu'il lui faut.
export function shopIn(s, c, T) {
  const t = townOf(s, T.id), b = c.bd || 0, body = b >= CARE.shop, wheel = c.wh > 0 || (c.wr || 0) >= WEAR.mend; delete c.jb;
  if (!t || !wrightOf(T) || !(body || wheel) || !(t.g[PLANK] >= 1) || c.tip > 0) { mendAt(s, c, T); return 0; }
  c.sh = [T.id, Math.round((c.wh > 0 ? 40 : wheel ? 25 : 10) + (body ? b * CARE.per : 0))]; return c.sh[1];
}
// L'ouvrage du charron pour un habitant du bourg `town` (job_world.js) : { kind, x, y, live } ou null.
export function cartJob(s, town) {
  for (const c of (s.w && s.w.carts) || []) if (c.sh && c.sh[0] === town) return { kind: 'cart', x: c.cx, y: c.cy, live: () => !!c.sh };
  return null;
}
// Au bourg (cart_wear.mendAt) : graissée, le pot rempli de suif, à défaut de goudron de bois, contre quelques cuivres ; la caisse reprise par le charron. Retourne le prix.
mendAt.body = (s, c, T, t) => {
  let paid = 0; const W = wrightOf(T), b = c.bd || 0, pay = (n) => { n = Math.min(Math.floor(c.c), n); c.c -= n; t.c += n; paid += n; };
  const fat = t.g[2] >= 1 ? 2 : LOG; if ((c.pot ?? 1) < 2 && t.g[fat] >= 1) { t.g[fat] -= 1; c.pot = CARE.pots; pay(2); } // le suif du boucher, sinon une souche cuite en goudron
  if ((c.pot ?? 1) > 0 && (c.dry || 0) >= CARE.rest) { c.pot = (c.pot ?? 1) - 1; delete c.dry; }
  if (c.bk > 0 || b >= CARE.shop) {
    const n = Math.max(1, Math.min(3, Math.ceil(b / CARE.heal))), k = Math.min(n, Math.floor(t.g[PLANK])); if (k < 1 && !(c.bk > 0)) return paid;
    t.g[PLANK] -= k; c.bd = W && k >= n ? 0 : Math.max(0, b - k * CARE.heal); delete c.bk; if (W && k >= n) delete c.pt; else c.pt = 1; pay(Math.round(2 + b / 10));
    s.events.push({ t: 'cart_care', id: c.id, k: 'body', by: 'wright', town: T.id, drv: c.drv, x: c.cx, y: c.cy, tick: s.tick });
  }
  return paid;
};
