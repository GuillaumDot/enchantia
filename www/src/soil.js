// www/src/soil.js — Le sol nu d'une case sauvage : herbe, terre, roche ou neige (pur, lu par grid.genCell). Il suit le terrain, pas un tirage :
//   la roche perce là où la pente ne retient plus la terre et sur les sommets secs ; la terre se montre sur les talus, les sols secs et au ras de l'eau ;
//   l'herbe tient les replats et les creux frais ; la neige des névés reste sur le plat, les parois sont nues ; les galets sont sur les grèves en pente.
// Un bruit lissé (b.r, taches de 3 à 6 cases) ne fait qu'en déchirer le bord. Avant, c'est lui qui décidait : des taches de terre et des dalles posées
// n'importe où, et des cases isolées une à une (cendre, roche nue, boue des rives) qui mouchetaient le sol comme un damier.
//   soilAt(b, u)        surface (grid.SURF) d'une case sans route, ni bâti, ni curiosité ; b : échantillon de biome.sampleBiome, u : tirage 0..1 de la case (minerai)
//   soilAt.clump(b)     broussailles par fourrés : 0,3 entre les bosquets, 1,7 au cœur (b.g ; 1 en moyenne)
//   soilAt.stones(seed, x, y)  amas de blocs et de cailloux, 0 sol net … 1 cœur d'un éboulis (rendu : gfx_flora)
//   soilAt.ash(b, u)    la terre de cendre du pays (b.ca, Frontière Maudite) la recouvre-t-elle ?    soilAt.bare(b)  la roche nue du pays (b.cr) ?
import { LAND, vnoise } from './land.js';
const sm = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const GRASS = 0, DIRT = 1, ROCK = 3, ORE = 6, SNOW = 7;
// Ce qui dénude : pente (b.s : 0 plat, 0,35 raide, 0,62 falaise), sécheresse, bord déchiré.
const worn = (b, dry, rag) => b.s + (0.42 - b.m) * dry + (b.r - 0.5) * rag;

// Un filon affleure là où il a toujours affleuré, quelle que soit l'allure du sol autour : une partie en cours garde ses veines, l'économie ses métaux.
const vein = (b, u) => (b.s > 0.62 && b.c < 0.4 ? b.e > 0.6 && u < 0.04 : b.b === LAND.ALPINE ? u < 0.08 && (b.r <= 0.42 || b.cs < 0) : b.b === LAND.HIGHLAND && b.e > 0.82 && u < 0.06);

export function soilAt(b, u) {
  const e = b.e, s = b.s, r = b.r, bi = b.b;
  if (bi === LAND.SHORE) return r + s * 0.7 > 0.72 ? ROCK : DIRT; // galets où la grève est en pente, sable ailleurs
  if (e < 0.24 || (b.w > 0.82 && r > 0.4)) return DIRT; // berge boueuse, par plaques
  if (vein(b, u)) return ORE;
  if (s + (r - 0.5) * 0.24 > 0.6 && b.c < 0.4) return ROCK; // falaise, éboulis
  if (bi === LAND.MARSH || bi === LAND.BOG) return r < (bi === LAND.BOG ? 0.7 : 0.5) ? DIRT : GRASS;
  if (bi === LAND.ALPINE) return !(b.cs < 0) && worn(b, 0, 0.8) < 0.24 ? SNOW : ROCK; // la neige tient sur le plat, les parois sont nues
  if (bi === LAND.HIGHLAND) { const k = worn(b, 0.4, 0.5) + Math.max(0, e - 0.74) * 1.6; return k > 0.36 ? ROCK : k > 0.14 ? DIRT : GRASS; } // dalles des sommets, terre des versants, pelouse des creux
  if (bi === LAND.HEATH) return worn(b, 0.9, 0.7) > 0.5 ? DIRT : GRASS;
  return worn(b, 0.25, 0.4) > 0.4 ? DIRT : GRASS; // un talus trop raide perd son herbe
}
soilAt.ash = (b, u) => b.ca > 0 && b.r * 0.8 + u * 0.2 < 0.5 + (b.ca - 0.5) * 0.5; // nappes de cendre, bords effrangés
soilAt.bare = (b) => b.cr > 0 && b.r + b.s * 0.4 > 0.86 - b.cr * 0.8;
soilAt.clump = (b) => (b.g === undefined ? 1 : 0.3 + 1.4 * sm(0.32, 0.68, b.g));
soilAt.stones = (seed, x, y) => sm(0.46, 0.8, vnoise(x, y, 8, seed ^ 0x60c1) * 0.7 + vnoise(x, y, 3, seed ^ 0x60c2) * 0.3);
