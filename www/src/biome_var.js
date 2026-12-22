// www/src/biome_var.js — Variantes à l'intérieur d'un biome (pur) : un même biome n'est pas partout le même pays. Un bruit lent
// indépendant (land.landAt : s.v, 0..1) tire une variante rare aux deux bouts de son échelle, comme le « weirdness » de Minecraft :
// pré fleuri ou bocage dans la prairie, vieille futaie ou taillis en forêt profonde, lande en fleurs ou pierrier… Lue par
// biome.treeChance / grid.genCell (ce qui pousse et bloque) et par la flore dessinée (gfx_flora*). Sans s.v : aucune variante.
import { LAND } from './land.js';

export const VAR = Object.freeze({ NONE: 0, FLOWERS: 1, BOCAGE: 2, OLD: 3, THICKET: 4, GAPS: 5, BLOOM: 6, SCREE: 7, REEDS: 8, CARR: 9, ALP: 10, FERNS: 11 });
// [biome] = [variante du bas de l'échelle, seuil bas, variante du haut, seuil haut]
const TABLE = { [LAND.MEADOW]: [VAR.BOCAGE, 0.2, VAR.FLOWERS, 0.78], [LAND.DEEPWOOD]: [VAR.THICKET, 0.16, VAR.OLD, 0.8], [LAND.PINEWOOD]: [VAR.NONE, 0, VAR.GAPS, 0.8],
  [LAND.HEATH]: [VAR.SCREE, 0.16, VAR.BLOOM, 0.74], [LAND.MARSH]: [VAR.CARR, 0.2, VAR.REEDS, 0.76], [LAND.HIGHLAND]: [VAR.NONE, 0, VAR.ALP, 0.7], [LAND.BIRCH]: [VAR.NONE, 0, VAR.FERNS, 0.8] };

export function variantOf(s) { // s : échantillon de sampleBiome / landAt
  const v = s.v, r = TABLE[s.b];
  if (v === undefined || !r) return VAR.NONE;
  return v < r[1] ? r[0] : v > r[3] ? r[2] : VAR.NONE;
}
variantOf.edge = (s) => { const v = s.v, r = TABLE[s.b]; if (v === undefined || !r) return 0; return Math.max(0, Math.min(1, v < r[1] ? (r[1] - v) / 0.06 : v > r[3] ? (v - r[3]) / 0.06 : 0)); }; // 0 au bord de la variante, 1 au cœur : fondu sur quelques cases
