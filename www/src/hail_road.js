// www/src/hail_road.js — Sommations sur les grands chemins (pur, 0 DOM/Three/aléa) : rouliers, cavaliers et voyageurs à pied sont
// hélés comme tout le monde (hail.js, hail_npc.js). Ce qui change : le roulier ne laisse pas sa charrette (il paie, ou force le passage
// au trot quand sa charge est légère : whips) et le brigand veut sa charge, sacs et tonneaux qui passent pour de vrai de la charrette à son sac
// (loot) ; le cavalier peut piquer des deux et filer au galop (gallop : riders lit stepRiders.hold, cart_heist.js), et un homme à pied
// ne le rattrape pas. Pendant l'échange chacun s'arrête : carter.stepCarter, carter.stepWalkers et le crochet des cavaliers lisent
// s.react[i].act === 'hail'. État : s.hl.gal = { cavalier: pas jusqu'auquel il galope } (transitoire, rien n'est sauvegardé).
import { cartsOf } from './caravan.js';
import { mountOf } from './riders.js';
import { GOODS } from './economy.js';
import { dares, startRush, rushing } from './cart_rush.js';

export const ROAD = Object.freeze({ load: 2, gallop: 300, more: 1 }); // unités de charge demandées ; pas de galop ; de plus à la fouille

// La charrette que mène v (en état de rouler), ou null.
export function cartOfV(s, v) {
  const e = s.ext[v]; if (!e || !(e.cart > 0)) return null;
  return cartsOf(s).find((c) => c.id === e.cart && c.drv === v && c.st < 2) || null;
}
// Unités de charge à bord de la charrette de v (0 s'il n'en mène pas).
export function loadOf(s, v) { const c = cartOfV(s, v); let n = 0; if (c) for (const k in c.g) n += Math.floor(c.g[k]); return n; }
// v est-il en selle ?
export const mounted = (s, v) => mountOf(s, v) >= 0;

// b prend n unités de la charge de v, les plus abondantes d'abord, dans son sac. Retourne les clés prises (['grain', 'ale', …]).
export function loot(s, b, v, n) {
  const c = cartOfV(s, v), got = []; if (!c || n <= 0) return got;
  const e = s.ext[b] || (s.ext[b] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 }), inv = e.inv || (e.inv = {});
  for (const k of Object.keys(c.g).sort((x, y) => c.g[y] - c.g[x] || +x - +y)) {
    while (n > 0 && c.g[k] >= 1) { c.g[k] -= 1; n--; const key = GOODS[+k]; inv[key] = (inv[key] | 0) + 1; got.push(key); }
    if (!(c.g[k] > 0)) delete c.g[k]; if (n <= 0) break;
  }
  return got;
}

// Le cavalier v pique des deux : il galope ROAD.gallop pas (riders : cases de plus par minute, de jour comme de nuit).
export function gallop(s, v) { const H = s.hl || (s.hl = { b: {}, dn: {}, hh: {} }); (H.gal || (H.gal = {}))[v] = s.tick + ROAD.gallop; }
// Le roulier v fouette sa bête et force le passage (cart_rush.js) : une charge légère, une bête fraîche, la voie libre et du cran.
export function whips(s, v) { const c = cartOfV(s, v); if (c) startRush(s, c); return !!c; }
whips.dares = (s, v, h) => { const c = cartOfV(s, v); return !!c && dares(s, c, h); };
whips.on = (s, v) => { const c = cartOfV(s, v); return !!c && rushing(s, c.id); };
gallop.on = (s, v) => !!(s.hl && s.hl.gal && s.hl.gal[v] > s.tick);
