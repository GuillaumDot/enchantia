// www/src/amity_trade.js — Le commerce d'un bourg à l'autre, vu par les bourgs (pur, 0 DOM/Three/aléa). Les attelages (caravan.js)
// font déjà circuler les denrées ; ici ce que les bourgs en font : l'octroi levé sur les charrettes foraines (payé de la bourse du
// roulier à la caisse du bourg, jamais créé), les portes fermées (une charrette de l'autre bourg passe sans rien troquer), la préférence
// (on charge d'abord pour l'allié, pour celui qui a faim), et le registre des échanges par paire de bourgs. Chaque soir, ce registre
// réchauffe ou refroidit l'entente (amity.js) : qui commerce s'entend, qui étrangle l'autre à l'octroi se fâche, qui a faim devant un
// grenier plein s'aigrit. Branché sur caravan.stepCarts (ban, bias, dealt) par amity_tick.js.
import { SETTLEMENTS } from './settlement.js';
import { getNpc } from './state.js';
import { townOf } from './economy.js';
import { transientOf } from './climate.js';
import { traitsOf } from './hero_traits.js';
import { mayorOf } from './mayor.js';
import { AMITY, WHY, tiesOf, tie, warm, pairOf, pactOf, banned, charterOf, nearOf, townIds } from './amity.js';

export const TOLL = Object.freeze({ rate: [0, 0.02, 0.05], keep: 24, pact: 1.3, need: 1.6, cold: 0.8, feud: 0.5, fed: 60, hungry: 3, fade: 0.85, cap: 35, see: 40 }); // part de la valeur troquée, bourse laissée au roulier, poids des routes, cuivres qui nourrissent un bourg affamé, jours de faim, oubli du registre, borne, vue du héros
const GREEDY = /^(greedy|thrifty|sly)$/, MILD = /^(gentle|jovial|dreamy|loyal)$/, P = {};

// Palier d'octroi d'un bourg (0 franc, 1 ordinaire, 2 lourd) : villes et cité le lèvent, un maire âpre le monte, un maire doux le
// baisse, une caisse à sec le monte. Rien de sauvé : il se relit du maire et de la caisse, une fois par jour.
export function tollOf(s, id) {
  const wt = transientOf(s), C = wt.amb && wt.amb.d === s.day ? wt.amb : (wt.amb = { d: s.day, t: {} }); if (C.t[id] !== undefined) return C.t[id];
  const T = SETTLEMENTS[id], t = townOf(s, id), m = T && T.r > 0 ? mayorOf(s, id) : -1, k = m >= 0 ? traitsOf(s, m).temper.k : '';
  const v = (T && (T.kind === 'city' || T.kind === 'town') ? 1 : 0) + (GREEDY.test(k) ? 1 : MILD.test(k) ? -1 : 0) + (t && t.c < -(t.pop | 0) * 2 ? 1 : 0);
  return (C.t[id] = tollOf.free && tollOf.free(s, id) ? 0 : Math.max(0, Math.min(2, v))); // free : franchise décrétée (decree.js)
}
// Palier que paie une charrette du bourg `own` au bourg `at` : rien chez soi, rien sous pacte ni sous charte du roi ; un cran de
// plus pour ceux d'un bourg en froid, un de moins pour des amis.
export function dueOf(s, own, at) {
  if (own === at || !(own >= 0) || charterOf(s, own)) return 0;
  const p = pactOf(s, own, at); if (p && p[2] < 3) return 0;
  const v = tie(s, own, at); return Math.max(0, Math.min(2, tollOf(s, at) + (v <= AMITY.cold ? 1 : v >= AMITY.bond ? -1 : 0)));
}

// caravan.depart : la charrette c ne va pas troquer au bourg U si les portes sont fermées entre U et les siens. Les rouliers des autres
// bourgs passent toujours, et l'on rentre toujours chez soi : un bourg au bout d'une seule route n'est jamais coupé du monde.
export const ban = (s, c, U) => c.own !== U.id && banned(s, c.own, U.id);
// caravan.depart : poids de la route de T vers U dans le choix du roulier.
export function bias(s, c, T, U) {
  const p = pactOf(s, T.id, U.id), v = tie(s, T.id, U.id), u = townOf(s, U.id);
  return (p && p[2] < 3 ? TOLL.pact : 1) * (p && p[2] === 2 && u && u.want >= 2 ? TOLL.need : 1) * (v <= AMITY.feud ? TOLL.feud : v <= AMITY.cold ? TOLL.cold : 1);
}
// caravan.trade : la charrette c vient de vendre pour `sold` et d'acheter pour `paid` au bourg T, avant de partir vers U. Le registre
// du jour (s.w.dpl.t, sauvé : une partie coupée à midi ne perd rien) note qui a commercé avec qui, versé au registre chaque soir ; puis T lève son octroi sur la bourse.
export function dealt(s, c, T, U, sold, paid) {
  const v = sold + paid; if (!(v > 0)) return v;
  const D = tiesOf(s), A = D.t || (D.t = {}), own = c.own, home = SETTLEMENTS[own] && SETTLEMENTS[own].r > 0;
  if (sold > 0 && home && own !== T.id) { const p = pairOf(own, T.id); A[p] = Math.round((A[p] || 0) + sold); }
  if (paid > 0 && U && U.id !== T.id) { const p = pairOf(T.id, U.id); A[p] = Math.round((A[p] || 0) + paid); }
  const lvl = home ? dueOf(s, own, T.id) : 0, t = lvl ? townOf(s, T.id) : null, due = t ? Math.min(Math.round(v * TOLL.rate[lvl]), Math.max(0, Math.floor(c.c) - TOLL.keep)) : 0;
  if (due > 0) {
    c.c -= due; t.c += due; if (lvl > 1) (D.h || (D.h = {}))[pairOf(own, T.id)] = 1;
    const h = s.playerIdx >= 0 ? getNpc(s, s.playerIdx, P) : null;
    if (h && Math.abs(c.x - h.gridX) < TOLL.see && Math.abs(c.y - h.gridY) < TOLL.see) s.events.push({ t: 'toll', id: c.id, town: T.id, from: own, c: due, lvl, x: c.x, y: c.y, tick: s.tick });
  }
  return v;
}

// Le soir (amity_tick.amityDay) : le registre du jour entre au registre sauvé (qui s'oublie de 15 % par jour), et l'entente suit.
// Rend le nombre d'ententes touchées.
export function tradeDay(s) {
  const D = tiesOf(s), A = D.t || {}, H = D.h || {}; let n = 0;
  for (const p in D.v) { const v = Math.floor(D.v[p] * TOLL.fade); if (v > 0) D.v[p] = v; else delete D.v[p]; }
  for (const p in A) {
    const [a, b] = pairOf.ends(+p), vol = A[p], v = Math.min(999, (D.v[p] | 0) + Math.round(vol / 10)); if (v > 0) D.v[p] = v;
    if (vol < TOLL.fed) continue; const ta = townOf(s, a), tb = townOf(s, b); // le commerce ordinaire pèse sur le fond (amity_cause.aimOf)
    if ((ta && ta.want >= TOLL.hungry) || (tb && tb.want >= TOLL.hungry)) { warm(s, a, b, 2, WHY.fed); n++; } // on n'oublie pas qui a nourri le bourg
  }
  for (const p in H) { const [a, b] = pairOf.ends(+p); warm(s, a, b, -1, WHY.toll, { min: -TOLL.cap }); n++; }
  for (const a of townIds()) { // la faim regarde le grenier plein du voisin qui ne vend rien
    const t = townOf(s, a); if (!t || t.want < TOLL.hungry) continue;
    for (const b of nearOf(a)) { const u = townOf(s, b); if (u && u.g[0] > (u.pop | 0) * 3 && !(A[pairOf(a, b)] > 0)) { warm(s, a, b, -1, WHY.envy, { min: -TOLL.cap }); n++; } }
  }
  delete D.t; delete D.h;
  return n;
}
