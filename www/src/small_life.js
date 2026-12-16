// www/src/small_life.js — La petite faune (pur, headless) : lièvres, oiseaux, abeilles. Trop nombreux pour être des êtres du monde,
// ils sont comptés par maille (16 x 16 cases) d'après le pays (herbe, couvert, friche, fleurs, saison) ; seul ce que l'on en prend
// est sauvegardé (s.w.sm = { maille: part prise 0..1 }), et se refait de jour en jour (portées du printemps plus vite).
// Les meutes y chassent (food_chain.js) et l'épuisent ; les abeilles pollinisent (baies en plus à la cueillette) ; les oiseaux
// (corbeaux) nettoient les charognes plus vite (life.js). Le rendu (gfx_small.js) montre ce que cette maille porte.
import { grass, forage } from './habitat.js';
import { getCell } from './grid.js';
import { wildCell } from './wild.js';
import { worldOf } from './climate.js';
import { floraSeason } from './pasture.js';

export const SMALL = Object.freeze({ EAT: 0.0025, FLOOR: 0.7, BACK: 0.25, SPRING: 0.4 });
const key = (x, y) => ((x >> 4) + 1024) * 2048 + ((y >> 4) + 1024);
const SEASON = [[1.1, 1, 0.8], [1, 1, 1], [0.9, 1.2, 0.4], [0.6, 0.5, 0]]; // [lièvres, oiseaux, abeilles] par saison de la flore
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// Ce que porte la maille de (x, y) : { hare, bird, bee } de 0 à 1 (lièvres après prélèvement).
export function smallAt(s, x, y) {
  const v = getCell(s.grid, x, y), st = wildCell(s.grid, x, y, v), wildish = st >= 3 ? 1 : st === 2 ? 0.7 : 0.3, k = SEASON[floraSeason(s)];
  const gr = grass(s.seed, x, y), fo = forage(s.seed, x, y), taken = (s.w && s.w.sm && s.w.sm[key(x, y)]) || 0;
  return { hare: clamp(gr * wildish * 1.2 * k[0] * (1 - taken)), bird: clamp((fo * 0.7 + 0.3) * k[1]), bee: clamp(gr * (st <= 3 ? 1.1 : 0.8) * k[2]) };
}
export const birdsAt = (s, x, y) => smallAt(s, x, y).bird;

// Une heure de chasse au petit gibier par `n` mangeurs autour de (x, y) : rend la part trouvée (SMALL.FLOOR à 1) et entame la maille.
export function huntSmall(s, x, y, n = 1) {
  const W = worldOf(s), m = W.sm || (W.sm = {}), k = key(x, y), t = m[k] || 0;
  m[k] = Math.min(1 - SMALL.FLOOR, Math.round((t + SMALL.EAT * n) * 1000) / 1000);
  return 1 - t;
}

// Un jour : lièvres et mulots se refont (plus vite au printemps). Rend le nombre de mailles encore entamées.
export function stepSmallDay(s) {
  const m = worldOf(s).sm; if (!m) return 0;
  const back = floraSeason(s) === 0 ? SMALL.SPRING : floraSeason(s) === 3 ? 0.1 : SMALL.BACK; let c = 0;
  for (const k in m) { const t = Math.round(m[k] * (1 - back) * 1000) / 1000; if (t < 0.01) delete m[k]; else { m[k] = t; c++; } }
  return c;
}
