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

const sm = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
// Chance d'arbre `a` du biome, reprise par sa variante (fondue à ses bords) ; s.g : bruit des bosquets (0..1).
const TREES = {
  [VAR.FLOWERS]: () => 0, [VAR.BOCAGE]: (a, g) => 0.003 + sm(0.62, 0.72, g) * 0.42, // bosquets de 10 à 40 arbres, prés ouverts entre eux
  [VAR.OLD]: (a) => a * 0.76, [VAR.THICKET]: (a) => Math.min(0.46, a * 1.15), [VAR.GAPS]: (a, g) => a * (1 - sm(0.52, 0.64, g) * 0.95),
  [VAR.BLOOM]: (a) => a * 0.6, [VAR.SCREE]: (a) => a * 0.35, [VAR.REEDS]: (a) => a * 0.35, [VAR.CARR]: (a, g) => a + sm(0.35, 0.7, g) * 0.22,
  [VAR.ALP]: (a) => a * 0.35, [VAR.FERNS]: (a) => a * 0.6
};
variantOf.trees = (s, a) => { const v = variantOf(s); if (!v) return a; const q = variantOf.edge(s); return a + (TREES[v](a, s.g ?? 0.5) - a) * q; };
// Broussailles en plus (ou en moins) sur une case sans arbre : ronces au pied des bosquets, fourrés du taillis, bruyère, joncs…
const BRUSH = { [VAR.FLOWERS]: () => -1, [VAR.BOCAGE]: (g) => sm(0.5, 0.64, g) * 0.24, [VAR.OLD]: () => -0.05, [VAR.THICKET]: () => 0.16, [VAR.GAPS]: (g) => sm(0.5, 0.64, g) * 0.14,
  [VAR.BLOOM]: () => 0.16, [VAR.SCREE]: () => -0.1, [VAR.REEDS]: () => 0.3, [VAR.CARR]: () => 0.12, [VAR.ALP]: () => 0, [VAR.FERNS]: () => 0.14 };
variantOf.brush = (s) => { const v = variantOf(s); return v ? BRUSH[v](s.g ?? 0.5) * variantOf.edge(s) : 0; };
// Sol propre à la variante, ou -1 : 0 herbe, 3 roche (grid.SURF). Pierrier : dalles et pierres entre les bruyères ; alpage : pelouse au lieu de la terre nue.
variantOf.ground = (s) => { const v = variantOf(s); if (v === VAR.SCREE) return s.r > 0.7 - variantOf.edge(s) * 0.12 ? 3 : -1; return v === VAR.ALP && s.e < 0.86 && s.r < 0.5 + variantOf.edge(s) * 0.3 ? 0 : -1; };
variantOf.scale = (s) => { const v = variantOf(s); return v === VAR.OLD ? 1 + 0.24 * variantOf.edge(s) : v === VAR.THICKET ? 1 - 0.26 * variantOf.edge(s) : 1; }; // vieille futaie haute, taillis bas
