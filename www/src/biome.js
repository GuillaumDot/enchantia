// www/src/biome.js — Monde naturel (headless, zéro Three/DOM), partagé par grid.js (gameplay) et gfx_flora.js (rendu).
// Modèle physique simplifié : deux îles (isles.js) ; île PvE en anneaux Z1-Z5 dont la graine tire la variante (zone_canon.js ; pays
// historique : Z1 vallées habitées, Z2 grandes forêts, Z3 basses terres marécageuses, Z4 hautes terres, Z5 Frontière Maudite : bois
// morts et cendre), île PvP aux anneaux inversés, puis la mer, eau profonde tout autour de chaque île -> élévation (fbm + crêtes) -> rivières qui creusent leur vallée -> humidité (pluie + proximité de l'eau)
// -> température (altitude, ombre des versants) -> biome (diagramme de Whittaker, lisières dentelées). Pente = différence finie.
// 10 biomes : prairie, pinède, forêt profonde, marais, hautes terres, lande + boulaie claire, tourbière noire, névés d'altitude, grève.
// Curiosités naturelles (étangs, cercles de pierres, ruines…) : biome_feat.js. Bourgs et lieux aplanis : index de clairières (CLR).
import { LAND, fbm as landFbm, vnoise, zoneRaw, COAST, elev, landAt } from './land.js';
import { ringOf } from './isles.js';
import { LOCATIONS } from './data_world.js';
import { SITES } from './settle_sites.js';
import { OUTER } from './settle_strait.js'; import { dressTrees, dressSpecies } from './zone_dress.js';
import { SETTLEMENTS } from './settlement.js';
import { variantOf } from './biome_var.js'; import { surfX } from './under.js';

export const BIOME = LAND;
export const BIOME_NAMES = Object.freeze(['meadow', 'pinewood', 'deepwood', 'marsh', 'highland', 'heath', 'birch', 'bog', 'alpine', 'shore']);
export const BIOME_FR = Object.freeze(['Prairie', 'Pinède', 'Forêt profonde', 'Marais', 'Hautes terres', 'Lande', 'Boulaie', 'Tourbière', 'Névés', 'Grève']);

export const fbm = landFbm; // 0..1, contraste ré-étiré (land.js)
const sm = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

// Clairières : disques [x, y, rayon plein] des lieux (LOCATIONS), bourgs entiers (fermes comprises) et lieux de regroupement,
// rangés par dalles de 32 cases (le monde compte des dizaines de lieux : jamais de boucle complète par case).
const CLR = new Map(), CK = (x, y) => (x + 64) * 256 + (y + 64);
function clr(x, y, r) { for (let ty = (y - r - 11) >> 5; ty <= (y + r + 11) >> 5; ty++) for (let tx = (x - r - 11) >> 5; tx <= (x + r + 11) >> 5; tx++) { const k = CK(tx, ty); (CLR.get(k) || CLR.set(k, []).get(k)).push(x, y, r); } }
for (const l of LOCATIONS) clr(l.x, l.y, 6);
for (const t of SETTLEMENTS) { clr(t.x, t.y, t.r ? t.r + Math.min(3, t.flat ?? 3) : 6); for (const f of t.flats || []) clr(f[0], f[1], f[2]); } // + replats des motifs à l'écart (mare, port, cimetière, château)
for (const t of [...SITES, ...OUTER.places]) if (t.kind !== 'bridge' && t.kind !== 'runes' && t.kind !== 'quay' && !t.pit) clr(t.x, t.y, (t.wide || t.r) + 4);
function clearingAt(x, y) { // 1 au coeur d'un lieu (village, taverne, camp…), 0 à 5 cases de son bord : lisière douce
  const l = CLR.get(CK(x >> 5, y >> 5)); if (!l) return 0;
  let best = 1e9;
  for (let i = 0; i < l.length; i += 3) { const d = Math.hypot(x - l[i], y - l[i + 1]) - l[i + 2]; if (d < best) best = d; }
  if (best < 9) best += (vnoise(x, y, 7, 0x1c1a) - 0.5) * 5; // bord tremblé : la forêt s'avance par endroits, jamais un cercle parfait
  return best <= 0 ? 1 : 1 - sm(0, 5, best);
}

// Zone 1..5 dans la numérotation de son île (land.zoneRaw : coordonnée de bord). Île PvE : la difficulté et le climat montent en
// s'éloignant du centre ; île PvP : anneaux inversés, Z5 au centre, Z1 au rivage (isles.ringOf) ; au-delà de COAST, la mer.
export function zoneAt(seed, x, y, cur = 0) { // cur : zone actuelle -> hystérésis (pas d'aller-retour sur une frontière)
  seed >>>= 0; const zr = Math.min(5.49, zoneRaw(seed, surfX(x), y)), pv = zoneRaw.last(), zf = pv ? 6 - zr : zr; // surfX : au fond d'une mine, le pays est celui d'au-dessus (under.js)
  return cur >= 1 && cur <= 5 && Math.abs(zf - cur) < 0.7 ? cur : pv ? ringOf(zr) : Math.round(zf);
}
zoneAt.sea = (seed, x, y) => zoneRaw(seed >>> 0, surfX(x), y) > COAST + 0.12; // pleine mer (au large de la grève de l'une ou l'autre île)
zoneAt.pvp = (seed, x, y) => zoneRaw.pvp(seed >>> 0, surfX(x), y) === 1; // la case est sur l'île PvP (ou dans ses eaux)
zoneAt.tier = (seed, x, y) => zoneAt(seed, x, y) + (zoneRaw.last() ? 5 : 0); // palier de danger 1..10 : île PvE 1..5, île PvP 6..10

// Échantillon complet d'une case (land.landAt) + clairière des lieux habités : e, m, t, s, w, rv, z, sea, f, c, r, b, st.
export function sampleBiome(seed, x, y, out = {}) { const X = surfX(x); return landAt(seed, X, y, out, clearingAt(X, y)); }

sampleBiome.elev = (seed, x, y) => elev.at(seed >>> 0, x, y, true); // { e, lo, rv, bank, hi } d'un point (objet réutilisé) : relief.js

// Probabilité d'arbre (case bloquante) par biome : massifs denses au centre, lisières clairsemées ; ≤ 0.46 pour rester traversable.
function wood(b, s) {
  const f = s.f;
  switch (b) {
    case BIOME.PINEWOOD: return 0.03 + sm(0.24, 0.53, f) * 0.43;
    case BIOME.DEEPWOOD: return 0.03 + sm(0.17, 0.43, f) * 0.43;
    case BIOME.MARSH: return 0.008 + sm(0.46, 0.8, f) * 0.09; // saules épars
    case BIOME.HIGHLAND: return s.e > 0.82 ? 0.004 : 0.01 + sm(0.48, 0.8, f) * 0.09; // limite des arbres
    case BIOME.HEATH: return 0.008 + sm(0.6, 0.9, f) * 0.08;
    case BIOME.BIRCH: return 0.03 + sm(0.25, 0.7, f) * 0.26; // sous-bois lumineux, troncs espacés
    case BIOME.BOG: return 0.01 + sm(0.34, 0.78, f) * 0.075; // arbres noyés
    case BIOME.ALPINE: return 0;
    case BIOME.SHORE: return 0.004;
    default: return 0.002 + sm(0.7, 0.94, f) * 0.09; // la prairie : de loin en loin un arbre
  }
}
// Lisière : la chance glisse vers celle du biome voisin (s.nb) quand s.k tombe vers 0 : arbres isolés puis bosquets côté ouvert, futaie
// qui s'éclaircit côté forêt ; les deux côtés se rejoignent à LO de l'écart, jamais une marche. Rives et névés gardent leur loi.
const LO = 0.38;
export function treeChance(s) {
  const b = s.b, n = s.nb; let a = dressTrees(s, variantOf.trees(s, wood(b, s)));
  if ((b === BIOME.MEADOW || b === BIOME.HEATH) && s.w > 0.45 && !(s.c > 0)) a = Math.max(a, sm(0.45, 0.8, s.w) * 0.09); // galerie clairsemée au bord de l'eau : on l'atteint toujours entre deux arbres
  if (!(s.k < 1) || n === b || b === BIOME.SHORE || n === BIOME.SHORE) return a;
  const o = wood(n, s), k = 1 - s.k, q = k * Math.sqrt(k);
  return a + (o - a) * q * (o > a ? LO : 1 - LO);
}

// Espèce d'arbre (rendu) : 0 sapin, 1 arbre tordu (feuillu), 2 arbre mort. Tirage déterministe `h` ∈ [0,1). Le froid favorise le sapin.
export function treeSpecies(s, h) {
  const cold = (s.t ?? 0.5) < 0.38;
  if (s.st !== undefined) h = h < 0.72 ? s.st * 0.92 : (h - 0.72) / 0.28; // 7 arbres sur 10 suivent leur peuplement, les autres s'y mêlent (bois mort épars, jamais tout un bosquet sauf au marais)
  if (h < s.cd) return 2; // bois morts du pays (zone_canon.js : Terres Foudroyées, Caldeira, plateau des cendres de l'île PvP)
  const own = dressSpecies(s, h); if (own >= 0) return own; // futaie de sapins, haies de feuillus (zone_dress.js)
  switch (s.b) {
    case BIOME.DEEPWOOD: return cold ? (h < 0.7 ? 0 : 1) : h < 0.6 ? 1 : h < 0.96 ? 0 : 2;
    case BIOME.MARSH: return h < 0.8 ? 1 : 2;
    case BIOME.HIGHLAND: return h < 0.93 ? 0 : 2;
    case BIOME.HEATH: return h < 0.5 ? 1 : h < 0.88 ? 0 : 2; // bois mort épars
    case BIOME.BIRCH: return h < 0.86 ? 1 : h < 0.96 ? 0 : 2;
    case BIOME.BOG: return h < 0.78 ? 2 : 1;
    case BIOME.SHORE: return 1;
    case BIOME.MEADOW: return cold ? (h < 0.8 ? 0 : 1) : h < 0.66 ? 1 : h < 0.98 ? 0 : 2;
    default: return h < 0.9 ? 0 : h < 0.97 ? 1 : 2;
  }
}

// Taille d'un arbre selon son milieu (rendu et grimpe) : futaie ancienne au coeur des massifs, arbres rabougris et couchés par le
// vent en approchant de la limite des arbres, plus courts au bord de l'eau et dans les tourbières.
treeSpecies.scale = function treeScale(s) {
  const core = 0.9 + sm(0.45, 0.85, s.f) * 0.3, line = 1 - sm(0.66, 0.84, s.e) * 0.45;
  return core * line * variantOf.scale(s) * (s.b === BIOME.BOG || s.b === BIOME.SHORE ? 0.85 : 1);
};
