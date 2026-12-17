// www/src/small_life.js — La petite faune (pur, headless) : lièvres, oiseaux, abeilles. Trop nombreux pour être des êtres du monde,
// ils sont comptés par maille (16 x 16 cases) d'après le pays (herbe, couvert, friche, fleurs, saison) ; seul ce que l'on en prend
// est sauvegardé (s.w.sm = { maille: part prise 0..1 }), et se refait de jour en jour (portées du printemps plus vite).
// Les meutes y chassent (food_chain.js) et l'épuisent ; les abeilles pollinisent (baies en plus à la cueillette) ; les oiseaux
// (corbeaux) nettoient les charognes plus vite (life.js). Le rendu (gfx_small.js) montre ce que cette maille porte.
// smallAt.wood : la petite faune des bois et des lisières (écureuils, passereaux, gélinottes, papillons, lucioles, chauves-souris),
// lue de la même façon dans le pays (couvert, sous-bois, fleurs, eau, saison) ; jamais prélevée ni sauvée : gfx_small_wood.js la montre.
import { grass, forage } from './habitat.js';
import { sampleBiome, BIOME } from './biome.js';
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

// La petite faune des bois autour de (x, y), de 0 à 1 par saison de la flore. Les arbres (glands, faînes, cônes) font l'écureuil et le
// passereau ; le sous-bois, la gélinotte ; les fleurs des prés et des clairières, le papillon ; l'herbe humide de l'été, la luciole ;
// la lisière et l'eau, la chauve-souris (moustiques et papillons de nuit). La lisière vaut presque le bois (oiseaux, chauves-souris).
const WOOD_SEASON = [[1, 1.25, 1, 0.8, 0.25, 0.6], [1, 1, 1, 1, 1, 1], [1.2, 0.75, 1, 0.45, 0, 0.6], [0.35, 0.4, 0.8, 0, 0, 0]]; // [écureuil, passereau, gélinotte, papillon, luciole, chauve-souris]
const O = {}, TREE_B = [0, 1, 1, 0.15, 0, 0, 1, 0.2, 0, 0], FLOWER_B = [1, 0.15, 0, 0.3, 0.2, 0.7, 0.6, 0.2, 0, 0.3]; // par biome : couvert d'arbres, fleurs
smallAt.wood = (s, x, y) => {
  const b = sampleBiome(s.seed, x, y, O), k = WOOD_SEASON[floraSeason(s)], tree = TREE_B[b.b], v = getCell(s.grid, x, y), wet = ((v >> 7) & 7) >= 4 || b.w > 0.6;
  let edge = 0; for (const [dx, dy] of [[6, 0], [-6, 0], [0, 6], [0, -6]]) edge = Math.max(edge, TREE_B[sampleBiome(s.seed, x + dx, y + dy, O).b]); // un bois à 6 cases : la lisière
  const fo = forage(s.seed, x, y), wood = Math.max(tree, edge * 0.6);
  return { squirrel: clamp(tree * fo * 1.15 * k[0]), song: clamp((wood * 0.85 + 0.1) * k[1]), grouse: clamp(tree * (b.b === BIOME.BIRCH ? 0.5 : fo) * 0.9 * k[2]),
    moth: clamp((FLOWER_B[b.b] * (1 - tree * 0.7) + (wildCell(s.grid, x, y, v) >= 4 ? 0.15 : 0)) * k[3]), glow: clamp((wet ? 0.9 : 0.25) * (0.4 + edge * 0.6) * k[4]), bat: clamp((wet ? 0.6 : 0.2) + edge * 0.4) * k[5] };
};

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
