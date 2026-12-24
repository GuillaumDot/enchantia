// www/src/cart_rush.js — Forcer le passage (pur, 0 DOM/Three/aléa) : le roulier hardi qu'un brigand ou un garde veut arrêter fouette sa bête
// et file au trot, si elle est fraîche, la charge légère et la voie libre devant. Lu par hail.js (sommation des brigands), cart_flag.js
// (contrôle du guet), carter.stepCarter (une case par minute au moins) et cart_lane.trot (la seconde). La bête s'y essouffle.
// État : s.wt.rush = Map(id de charrette -> minutes de galopade) ; transitoire, rien n'est sauvegardé.
import { transientOf } from './climate.js';
import { roadLen, mudAt, climbs } from './cart_road.js';
import { lanePath, laneAt } from './cart_lane.js';
import { pullOf } from './cart_load.js';
import { willOf } from './mind_will.js';

export const RUSHC = Object.freeze({ mins: 12, e: 0.35, puff: 45, look: 5, bold: 0.5, odds: 50 }); // minutes lancé ; effort et essoufflement au plus ; cases libres devant ; cran qu'il faut ; chances sur cent, à cran entier

// L'effort de la bête ici même : la charge, la boue, la montée (flat : la route entière compte, pas la côte du moment).
const effort = (s, c, flat) => pullOf(s, c, mudAt(s, c.r, c.k), flat ? 0 : climbs.rise(s, c.r, Math.max(0, Math.min(roadLen(c.r) - 1, c.k + c.d)), c.d)).e;
export const rushing = (s, id) => !!(s.wt && s.wt.rush && s.wt.rush.get(id) > 0);
// L'attelage c peut-il filer ? Il roule droit, sur sa voie, sans pont ni attelage devant.
export function canRush(s, c) {
  if (c.st !== 0 || c.by || c.bog > 0 || c.wh || (c.tw | 0) > RUSHC.puff || mudAt(s, c.r, c.k) > 0 || effort(s, c) > RUSHC.e) return false;
  const L = lanePath(s, c.r, c.d), n = roadLen(c.r), at = s.wt && s.wt.cartAt;
  for (let j = 1; j <= RUSHC.look; j++) { const k = c.k + j * c.d; if (k < 0 || k >= n || laneAt.narrow(s, c.r, k)) return false; const w = at && at.get(L[k * 2] * 4096 + L[k * 2 + 1]); if (w && w !== c) return false; }
  return true;
}
// Le meneur de c a-t-il le cran de passer en force ? h : son humeur du moment, 0 à 99.
export function dares(s, c, h) { if (!(c.drv >= 0) || !canRush(s, c)) return false; const b = willOf(s, c.drv).brave; return b >= RUSHC.bold && h < b * RUSHC.odds; }
canRush.effort = effort;
export function startRush(s, c) { const T = transientOf(s); (T.rush || (T.rush = new Map())).set(c.id, RUSHC.mins); }
// Une minute de galopade (carter.stepCarter) : il ne compte plus le poids, il avance.
export function stepRush(s, c) { const M = s.wt && s.wt.rush, v = M ? M.get(c.id) | 0 : 0; if (!v) return 0; if (v > 1) M.set(c.id, v - 1); else M.delete(c.id); c.t = 99; return v; }
