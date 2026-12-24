// www/src/cart_load.js — Ce que pèse l'attelage et ce qu'il en coûte à qui le tire (pur, sans Three ni aléa). Chaque marchandise a
// son poids (un lot de lingots pèse sept fois un lot d'herbes) : la charrette et sa charge font un poids à tirer, que le sol retient
// plus ou moins (bonne route, boue, neige, moyeu traîné) et que la pente alourdit ou allège. Ce qu'il faut de force contre ce que la
// bête donne (son niveau, son souffle) : de là l'allure, d'une case par minute à une toutes les six. Un cheval qui force s'essouffle
// (c.tw, 0 à 100) : il tire moins fort, et son roulier l'arrête souffler avant qu'il ne tombe ; à l'arrêt, il récupère. Le cheval
// monté porte son cavalier et son sac : plus ils pèsent et plus le sol colle, moins il trotte. Lu par caravan.js (allure, souffle),
// carter.js (poids à arracher d'une ornière), interact_world.js (jauger), steed.js (allure en selle).
import { getCell } from './grid.js';
import { worldOf, CLIMATE } from './climate.js';
import { LINK, ROAD, softOf, wetOf, mudAt, mudCell, climbs } from './cart_road.js';

// kg d'un lot de chaque marchandise (ordre d'economy.GOODS, 12 en moyenne) ; charrette à vide ; part du poids que retient une bonne
// route, chaque point de boue, la neige, un moyeu traîné ; effort tenu au pas d'une case par minute, effort de plus par minute de
// plus, minutes au plus ; effort sans fatigue, souffle perdu par minute d'effort au-delà, rendu par minute d'arrêt, seuil où l'on
// s'arrête, heures de la halte, force perdue à bout de souffle ; part du poids porté qui freine un cheval monté, et par point de boue ; kg d'un voyageur à bord.
export const LOAD = Object.freeze({ kg: [13, 6, 11, 9, 16, 14, 12, 20, 22, 13, 6, 3, 12], unit: 12, cart: 240, roll: 0.06, mud: 0.014, snow: 0.05, hub: 0.25, ease: 0.6, step: 0.4, max: 6,
  calm: 0.45, tire: 6, rest: 6, blow: 100, halt: 0.15, weak: 0.25, rider: 0.12, ride: 0.012, body: 80 });
const force = (s, h) => (!(h >= 0) ? 0 : LINK.heft ? LINK.heft.forceOf(s, h) : 110 + ((s.ext[h] || {}).lv || 2) * 15);

// Poids d'un chargement { bien: lots } en kg, et de l'attelage entier (la charrette et sa charge).
export function cargoKg(g) { let kg = 0; for (const k in g || {}) kg += (g[k] || 0) * (LOAD.kg[k] ?? LOAD.unit); return Math.round(kg); }
export const rigKg = (c) => rigKg.empty(c) + cargoKg(c.g) + (c.ps ? c.ps.length * LOAD.body : 0); // c.ps : ceux qu'elle emmène (cart_lift.js)
rigKg.empty = () => (LINK.heft ? LINK.heft.massOf('prop_cart') : LOAD.cart);
// Part du poids que le sol retient quand ça roule : boue 0 à 24, neige qui tient sur route ferme, roue cassée traînée sur le moyeu.
export function rollOf(s, mud = 0, wh = 0) { return LOAD.roll + mud * LOAD.mud + (mud < ROAD.slow && worldOf(s).cl.snow >= CLIMATE.snow ? LOAD.snow : 0) + (wh === 2 ? LOAD.hub : 0); }

// Tirer la charrette c dans `mud` de boue, sur une pente `rise` (m par m ; > 0 ça monte) : { kg, need (force qu'il faut), have (celle
// que la bête donne, souffle compris), e (effort : need / have), pace (minutes par case), tw (souffle perdu, 0 à 100) }.
export function pullOf(s, c, mud = 0, rise = 0) {
  const kg = rigKg(c), tw = c.tw | 0, need = kg * Math.max(LOAD.roll * 0.6, rollOf(s, mud, c.wh) + (rise > 0 ? rise : rise * 0.5)), have = Math.max(1, force(s, c.h) * (1 - LOAD.weak * tw / LOAD.blow)), e = need / have;
  return { kg, need: Math.round(need), have: Math.round(have), e, pace: Math.max(c.wh === 2 ? 3 : mud >= ROAD.slow ? 2 : 1, Math.min(LOAD.max, 1 + Math.max(0, Math.ceil((e - LOAD.ease) / LOAD.step)))), tw };
}
// Une case franchie en `mins` minutes à l'effort e : le souffle s'en va. Retourne 1 quand il faut s'arrêter souffler.
export function tire(c, e, mins = 1) { const t = Math.min(LOAD.blow, (c.tw | 0) + Math.round(Math.max(0, e - LOAD.calm) * LOAD.tire * mins)); if (t > 0) c.tw = t; return t >= LOAD.blow ? 1 : 0; }
// `mins` minutes à l'arrêt, dans ses brancards : il reprend son souffle. Retourne ce qu'il lui manque encore.
export function breathe(c, mins = 1) { if (c.tw > 0 && (c.tw -= LOAD.rest * mins) <= 0) delete c.tw; return c.tw | 0; }

// Ce qu'on voit en jaugeant l'attelage c, là où il est (mud : boue sous ses roues) : son poids, et comment la bête le tire.
export function pullText(s, c, mud = 0, rise = 0) {
  const p = pullOf(s, c, mud, rise), e = p.e, how = e < 0.35 ? 'le tire sans peine' : e <= LOAD.ease ? 'le tire d\'un bon pas' : e <= 1 ? 'peine à le tirer' : e <= 1.4 ? 's\'arc-boute dans son collier, au pas' : 'n\'avance plus que pied à pied : c\'est trop pour lui';
  return `Près de ${Math.round(p.kg / 10) * 10} kg avec la charge : le cheval ${how}${mud >= ROAD.slow ? ', les roues collent' : rise > 0.05 ? ', ça monte' : ''}.${p.tw >= 60 ? ' Il est en nage : il lui faut souffler.' : ''}`;
}
pullText.here = (s, c) => pullText(s, c, c.by ? mudCell(s, c.x, c.y) : mudAt(s, c.r, c.k), c.by ? 0 : climbs.rise(s, c.r, c.k + c.d, c.d)); // là où il est, vers la case qui vient

// Le cheval h monté par l'être i (son corps et tout ce qu'il porte), sur la case (x, y) : { kg, e, k (facteur du temps par case, >= 1) }.
export function rideOf(s, h, i, x, y) {
  const kg = LINK.heft ? LINK.heft.loadedKg(s, i) : 80, mud = softOf(getCell(s.grid, x, y), 0) * wetOf(s), e = kg * (LOAD.rider + mud * LOAD.ride) / Math.max(1, force(s, h));
  return { kg, e, k: Math.round((1 + Math.max(0, e - 0.06) * 3 + mud * 0.012) * 100) / 100 };
}
