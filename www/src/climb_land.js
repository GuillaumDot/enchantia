// www/src/climb_land.js — Se recevoir d'une chute (pur, 0 aléa, 0 rendu). Jusqu'à 1,2 m (CLIMB.safe) les jambes amortissent ; jusqu'à
// 2,5 m on pose une main au sol (trois appuis) ; jusqu'à 3,5 m, un grimpeur adroit (Grimpe 20 ou plus), peu chargé, jambes saines et
// encore du souffle roule dans le sens de sa chute ; sinon, ou avec un os brisé, la réception est lourde (moins de 1,5 m) ou l'on finit à
// terre, d'où l'on se relève blessé s'il y a des dégâts. La chute elle-même : libre, g = 9,81 ; bras qui battent au-delà de 0,6 m de vide.
export const LAND = Object.freeze({ soft: 1.2, crouch: 2.5, roll: 3.5, hard: 1.5, lvl: 20, load: 0.4, wind: 0.2, g: 9.81, air: 0.6 });

// h : hauteur de la chute (m) ; o : { lvl niveau de Grimpe, load charge 0-1, legs jambe atteinte, wind souffle 0-1, bone os brisé }.
// Rend le geste : land_soft, land_crouch, land_roll, land_hard, ou 'down' (à terre : knock_down).
export function landOf(h, o = {}) {
  if (!(h > LAND.soft)) return 'land_soft';
  if (o.bone) return h < LAND.hard ? 'land_hard' : 'down';
  if (h <= LAND.crouch) return 'land_crouch';
  if (h <= LAND.roll && (o.lvl | 0) >= LAND.lvl && (o.load || 0) < LAND.load && !o.legs && (o.wind ?? 1) > LAND.wind) return 'land_roll';
  return h < LAND.hard ? 'land_hard' : 'down';
}
// Temps de chute libre depuis y (m), et hauteur restante après t secondes.
export const dropT = (y) => Math.sqrt((2 * Math.max(0, y)) / LAND.g);
export const dropAt = (y, t) => Math.max(0, y - 0.5 * LAND.g * t * t);
