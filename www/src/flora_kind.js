// www/src/flora_kind.js — Quelle plante va ici (pur : ni rendu, ni aléa) : l'essence d'un arbre à dessiner, et le biome dont une case de
// lisière prend l'herbe et les plantes basses. Lu par gfx_flora ; pur pour que la pose partagée des arbres puisse le lire aussi.
// Arbres plantés (jamais un sapin de hasard, un arbre mort ou tordu) : 0 verger (petit feuillu rond, taille régulière), 1 bosquet de
//   village (essence du pays), 2 arbre de haie ou de coin de champ (petit feuillu), 3 arbre de place ou d'alignement (grand feuillu).
// Arbres sauvages : l'espèce reste celle de biome.treeSpecies (la grimpe la lit aussi) ; ici on choisit le modèle du feuillu. L'arbre
//   tordu ne sort plus que dans la Frontière Maudite, les marais et, rarement, sur la lande battue par le vent.
// Lisières (s.k : 0 à la frontière, 1 au cœur ; s.nb : le biome d'en face ; absents : pas de lisière) : les plantes basses passent d'un
//   biome à l'autre par semis de plus en plus serré, les teintes se mélangent en continu.
import { BIOME as B, treeSpecies, sampleBiome } from './biome.js';
import { planted } from './settle_grid.js';
import { townWet } from './settle_feat.js';
import { gardenAt } from './settle_garden.js';
import { VAR, variantOf } from './biome_var.js';

const hc = (x, y, k) => { let h = (x * 374761393 + y * 668265263 + k * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const OAK = ['oak1', 'oak2', 'oak3'];

// Genre d'arbre planté de la case : -1 aucun, 0 verger, 1 bosquet, 2 haie, 3 place ou alignement.
treeLook.planted = (x, y) => {
  if (!planted(x, y)) return townWet(x, y) === 2 ? 0 : -1;
  const k = planted.kind(x, y); if (k) return k;
  const g = treeLook.garden(x, y); return g && g.kind === 'orchard' ? 0 : 3;
};
treeLook.garden = gardenAt; // remplaçable (tests)

// Espèce (indices de treeSpecies : 0 sapin, 1 feuillu, 2 mort) : un arbre planté vit toujours.
treeLook.sp = (b, h, x, y) => {
  const p = treeLook.planted(x, y); if (p < 0) return treeSpecies(b, h);
  return p === 1 && (b.b === B.PINEWOOD || b.b === B.HIGHLAND) && h < 0.7 ? 0 : 1; // un village de pinède garde ses pins
};

// Modèle du feuillu, ou null (sapin, tordu, mort selon l'espèce sp) ; h : tirage de l'arbre.
export function treeLook(b, sp, h, x, y) {
  const bi = b.b, wet = b.w > 0.45 && bi !== B.HIGHLAND, p = treeLook.planted(x, y);
  if (p === 0) return 'oak1'; // verger : la même essence sur tous les rangs
  if (p > 0 && sp === 1) {
    if (p === 1) return wet || bi === B.MARSH || bi === B.BOG || bi === B.SHORE ? (h < 0.75 ? 'willow' : 'birch') : bi === B.BIRCH || bi === B.HEATH || bi === B.PINEWOOD || bi === B.HIGHLAND ? (h < 0.8 ? 'birch' : OAK[(h * 30) % 3 | 0]) : h < 0.3 ? 'birch' : OAK[(h * 30) % 3 | 0];
    if (p === 2) return h < 0.4 ? 'birch' : OAK[(h * 30) % 3 | 0];
    return h < 0.2 ? 'birch' : OAK[(h * 30) % 3 | 0];
  }
  if (sp === 2 || (sp === 0 && b.cw === 1)) return null; // Forêt de Pins : le sapin tiré est un sapin (zone_dress.js)
  if (sp === 1 && wet && h < 0.82) return 'willow'; // ripisylve : les saules suivent rivières et rives de lac
  const far = b.cd > 0.5; // pays de bois morts (Terres Foudroyées, Caldeira, plateau des cendres) : les arbres tordus y restent chez eux
  switch (bi) {
    case B.MEADOW: return b.t < 0.38 ? (sp === 1 || h < 0.5 ? 'birch' : null) : h < 0.3 ? 'birch' : OAK[(h * 10) % 3 | 0];
    case B.PINEWOOD: return sp === 0 ? (h < 0.12 ? 'birch' : null) : far ? null : h < 0.7 ? 'birch' : OAK[(h * 30) % 3 | 0];
    case B.DEEPWOOD: return sp !== 1 || (far && h >= 0.8) ? null : h < 0.92 ? OAK[(h * 30) % 3 | 0] : 'birch'; // chênaie sombre
    case B.MARSH: return sp === 1 && (h < 0.85 || b.w > 0.5) ? 'willow' : null;
    case B.HEATH: return sp === 1 && h < (far ? 0.4 : 0.7) ? 'birch' : null; // quelques arbres couchés par le vent
    case B.BIRCH: return sp === 1 ? (h < 0.82 ? 'birch' : OAK[(h * 30) % 3 | 0]) : null; // troncs blancs, quelques chênes
    case B.SHORE: return 'willow';
    default: return null;
  }
}

// Facteur de taille sur celui de la pose (0.85 + h2 * 0.6) * treeSpecies.scale(b) : vergers à taille régulière, grands arbres de place,
// petits arbres de haie ; dans les bois, un vétéran sur une quarantaine d'arbres au cœur des massifs (un sur quinze en vieille futaie).
treeLook.grow = (b, h2, x, y) => {
  const p = treeLook.planted(x, y);
  if (p >= 0) return p === 1 ? 1 : (p === 0 ? 0.74 : p === 2 ? 0.78 : 1.2) * (0.93 + hc(x, y, 104) * 0.14) / ((0.85 + h2 * 0.6) * treeSpecies.scale(b));
  return treeLook.old(b, x, y) ? 1.42 + hc(x, y, 105) * 0.26 : 1;
};
treeLook.old = (b, x, y) => { // vétéran : jamais en lisière, jamais là où le sol ne porte pas de grands arbres
  if (!(b.f > 0.55) || (b.k !== undefined && b.k < 0.8) || b.c > 0 || b.cd > 0.5 || b.b === B.BOG || b.b === B.SHORE || b.b === B.ALPINE || b.b === B.HIGHLAND) return false;
  return hc(x, y, 106) < (variantOf(b) === VAR.OLD ? 0.066 : 0.024);
};

// Biome des plantes basses de la case : le sien, ou celui d'en face, une case sur deux à la frontière puis de moins en moins.
export function lowBiome(b, x, y) { const t = lowBiome.t(b); return t > 0 && hc(x, y, 107) < t ? b.nb : b.b; }
lowBiome.t = (b) => { if (b.k === undefined || b.k >= 1 || b.nb === undefined || b.nb === b.b) return 0; const u = 1 - Math.max(0, b.k); return 0.5 * u * u * (3 - 2 * u); }; // 0,5 à la frontière, 0 au cœur : les deux côtés s'y rejoignent
const SHADE = [1, 1, 0.82, 1, 0.9, 1, 1, 0.82, 1, 1]; // feuillages plus sombres en forêt profonde et en tourbière
lowBiome.shade = (b) => { const t = lowBiome.t(b), a = SHADE[b.b]; return t ? a + (SHADE[b.nb] - a) * t : a; };
// Pays d'une case, gardé pour la fenêtre dessinée (64 x 64) : le héros avance d'une case, une seule rangée se recalcule. Objet partagé,
// à lire tout de suite. Rendu seul : la simulation passe par biome.sampleBiome.
const RING = []; lowBiome.at = (seed, x, y) => {
  const i = (y & 63) * 64 + (x & 63), o = RING[i] || (RING[i] = { X: NaN, Y: 0, SD: 0 }); if (o.X === x && o.Y === y && o.SD === seed) return o;
  o.X = x; o.Y = y; o.SD = seed; return sampleBiome(seed, x, y, o);
};
