// www/src/small_life.js — La petite faune (pur, headless) : lièvres, oiseaux, abeilles. Trop nombreux pour être des êtres du monde,
// ils sont comptés par maille (16 x 16 cases) d'après le pays (herbe, couvert, friche, fleurs, saison) ; seul ce que l'on en prend
// est sauvegardé (s.w.sm = { maille: part prise 0..1 }), et se refait de jour en jour (portées du printemps plus vite).
// Les meutes y chassent (food_chain.js) et l'épuisent ; les abeilles pollinisent (baies en plus à la cueillette) ; les oiseaux
// (corbeaux) nettoient les charognes plus vite (life.js). Le rendu (gfx_small.js) montre ce que cette maille porte.
// smallAt.wood : la petite faune des bois et des lisières (écureuils, passereaux, gélinottes, papillons, lucioles, chauves-souris),
// lue de la même façon dans le pays (couvert, sous-bois, fleurs, eau, saison) ; jamais prélevée ni sauvée : gfx_small_wood.js la montre.
// smallAt.water : au bord de l'eau (hérons, canards, grenouilles, mouettes, crabes, feux follets de la tourbière) ; smallAt.open : les
// milieux ouverts et les hauteurs (perdrix, rapace, marmottes, chocards, corneilles). Même lecture, plus l'heure et le temps qu'il fait ;
// rien dans un bourg. Montrées par gfx_small_water.js et gfx_small_open.js, jamais prélevées ni sauvées.
import { grass, forage } from './habitat.js';
import { sampleBiome, BIOME } from './biome.js';
import { zoneRaw, COAST } from './land.js';
import { getCell } from './grid.js';
import { wildCell } from './wild.js';
import { worldOf } from './climate.js';
import { floraSeason } from './pasture.js';
import { hash2D } from './state.js';
import { townCell, TC } from './settlement.js';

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
  const b = sampleBiome(s.seed, x, y, O), i = b.b, k = WOOD_SEASON[floraSeason(s)], tree = TREE_B[i], v = getCell(s.grid, x, y), wet = ((v >> 7) & 7) >= 4 || b.w > 0.6;
  let edge = 0; for (const [dx, dy] of [[6, 0], [-6, 0], [0, 6], [0, -6]]) edge = Math.max(edge, TREE_B[sampleBiome(s.seed, x + dx, y + dy, O).b]); // un bois à 6 cases : la lisière (O est relu : le biome de la case est gardé dans i)
  const fo = forage(s.seed, x, y), wood = Math.max(tree, edge * 0.6);
  return { squirrel: clamp(tree * fo * 1.15 * k[0]), song: clamp((wood * 0.85 + 0.1) * k[1]), grouse: clamp(tree * (i === BIOME.BIRCH ? 0.5 : fo) * 0.9 * k[2]),
    moth: clamp((FLOWER_B[i] * (1 - tree * 0.7) + (wildCell(s.grid, x, y, v) >= 4 ? 0.15 : 0)) * k[3]), glow: clamp((wet ? 0.9 : 0.25) * (0.4 + edge * 0.6) * k[4]), bat: clamp((wet ? 0.6 : 0.2) + edge * 0.4) * k[5] };
};

// L'heure et le temps, communs aux deux lectures : [jour, crépuscule, nuit] ; pluie et neige (2 et plus), orage (3).
smallAt.hour = (m) => (m >= 330 && m < 1200 ? 0 : m >= 1290 || m < 270 ? 2 : 1);
const inTown = (b, x, y) => b.c > 0.5 || townCell(x, y) >= TC.TOWN; // bourg, lieu-dit, champs, routes : rien de sauvage ne s'y pose
const patch = (s, x, y, k) => 0.55 + 0.9 * hash2D(x >> 4, y >> 4, (s.seed ^ k) >>> 0) / 4294967296; // chaque maille a ses coins préférés
const RING = [1, 0, 1, 1, 0, 1, -1, 1, -1, 0, -1, -1, 0, -1, 1, -1];
// Distance (cases) à l'eau libre la plus proche, dans huit directions : 0 dans l'eau, 9 au-delà de 5 cases.
smallAt.shore = (s, x, y) => {
  if ((getCell(s.grid, x, y) & 15) === 4) return 0;
  for (let r = 1; r <= 5; r++) for (let i = 0; i < 16; i += 2) if ((getCell(s.grid, x + RING[i] * r, y + RING[i + 1] * r) & 15) === 4) return r;
  return 9;
};
const NEAR = [1, 1, 0.8, 0.55, 0.3, 0.15];
const WATER_SEASON = [[1, 1, 1, 0.8, 0.8, 0.7], [1, 0.85, 1, 1, 1, 1], [0.8, 1.1, 0.5, 1, 0.6, 1], [0.35, 0.5, 0, 0.7, 0, 0.4]]; // [héron, canard, grenouille, mouette, crabe, feu follet]
const HERON_B = [0.6, 0.25, 0.3, 1, 0.15, 0.45, 0.4, 0.5, 0, 0.85], DUCK_B = [0.8, 0.4, 0.4, 1, 0.2, 0.55, 0.6, 0.4, 0, 1], FROG_B = [0.5, 0.25, 0.4, 1, 0.1, 0.25, 0.4, 0.85, 0, 0.35]; // par biome
// Au bord de l'eau, de 0 à 1. La grève de la mer (le bord de l'île, pas les étangs de la région 5) porte plus de mouettes et de crabes que
// celle d'un lac ; le héron et le canard sont du matin au soir, la grenouille du crépuscule à l'aube (et sous la pluie), le feu follet de la nuit noire et sèche.
smallAt.water = (s, x, y) => {
  const b = sampleBiome(s.seed, x, y, O), i = b.b, sea = b.z >= 5 && zoneRaw(s.seed, x, y) > COAST - 0.2, k = WATER_SEASON[floraSeason(s)], w = s.weather | 0, h = smallAt.hour(s.minute), town = inTown(b, x, y), n = town ? 0 : NEAR[smallAt.shore(s, x, y)] || 0;
  const strand = i === BIOME.SHORE || (sea && n === 1) ? 1 : 0;
  return { heron: clamp(HERON_B[i] * (sea ? 0.5 : 1) * n * k[0] * [0.9, 1, 0][h] * (w >= 2 ? 0.8 : 1) * patch(s, x, y, 0x4e1)), duck: clamp(DUCK_B[i] * (sea ? 0.4 : 1) * n * k[1] * [1, 0.9, 0.25][h] * patch(s, x, y, 0xd0c)),
    frog: sea ? 0 : clamp(FROG_B[i] * n * k[2] * (h ? 1 : w === 2 ? 0.4 : 0) * (w === 2 ? 1.3 : 1) * patch(s, x, y, 0xf09)), gull: clamp(strand * (sea ? 1.1 : 0.75) * n * k[3] * [1, 0.6, 0][h] * (w === 3 ? 0 : w === 2 ? 0.6 : 1) * patch(s, x, y, 0x901)),
    crab: clamp(strand * (sea ? 1.1 : 0.6) * n * k[4] * [1, 0.9, 0.3][h] * patch(s, x, y, 0xc2a)), wisp: town || h !== 2 || w >= 2 ? 0 : clamp((i === BIOME.BOG ? 1 : i === BIOME.MARSH ? 0.4 * (n > 0 ? 1 : 0.5) : 0) * k[5] * patch(s, x, y, 0x3f1)) };
};
const OPEN_SEASON = [[1, 1, 1, 0.9, 0.9], [1, 1, 1, 0.8, 0.8], [1, 0.9, 0.6, 1, 1], [0.7, 0.6, 0, 1, 1]]; // [perdrix, rapace, marmotte, chocard, corneille]
const PART_B = [0.8, 0, 0, 0.05, 0.35, 1, 0.1, 0.05, 0, 0.15], RAPT_B = [0.6, 0.1, 0.05, 0.35, 1, 1, 0.2, 0.3, 0.8, 0.35], CROW_B = [0.9, 0, 0, 0.15, 0.1, 0.45, 0.15, 0.1, 0, 0.35];
// Les milieux ouverts et les hauteurs, de 0 à 1, de jour : la marmotte veut l'altitude, une pente douce où creuser et la belle saison (elle
// dort l'hiver) ; le rapace, l'air chaud du milieu du jour ; le chocard, les rochers des sommets ; la pluie cloue tout ce monde au sol.
smallAt.open = (s, x, y) => {
  const b = sampleBiome(s.seed, x, y, O), i = b.b, e = b.e, sl = b.s, k = OPEN_SEASON[floraSeason(s)], w = s.weather | 0, h = smallAt.hour(s.minute), up = i === BIOME.HIGHLAND || i === BIOME.ALPINE;
  if (inTown(b, x, y)) return { partridge: 0, raptor: 0, marmot: 0, chough: 0, crow: 0 };
  const dry = w >= 2 ? 0 : 1, noon = s.minute >= 480 && s.minute < 1110 ? 1 : 0;
  return { partridge: clamp(PART_B[i] * k[0] * [0.9, 1, 0][h] * (w >= 2 ? 0.6 : 1) * patch(s, x, y, 0x9e2)), raptor: clamp(RAPT_B[i] * k[1] * noon * (w === 1 ? 0.5 : w ? 0 : 1) * patch(s, x, y, 0x2a9)),
    marmot: up ? clamp((0.6 + (e - 0.7) * 1.5) * (sl > 0.7 ? 0.35 : 1) * k[2] * (h ? 0 : 1) * dry * patch(s, x, y, 0x3a7)) : 0, chough: up ? clamp((i === BIOME.ALPINE ? 1 : 0.7) * k[3] * (h ? 0 : 1) * dry * patch(s, x, y, 0xc40)) : 0,
    crow: clamp(CROW_B[i] * k[4] * (h ? 0 : 1) * (w === 3 ? 0 : 1) * patch(s, x, y, 0xc20)) };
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
