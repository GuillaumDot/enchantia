// www/src/biome.js — Monde naturel (headless, zéro Three/DOM), partagé par grid.js (gameplay) et gfx_flora.js (rendu).
// Modèle physique simplifié : régions Z1-Z5 en anneaux (Z1 vallées habitées, Z2 grandes forêts, Z3 basses terres marécageuses,
// Z4 hautes terres, Z5 Frontière Maudite : bois morts et cendre) puis la mer, eau profonde tout autour de l'île -> élévation (fbm + crêtes) -> rivières qui creusent leur vallée -> humidité (pluie + proximité de l'eau)
// -> température (altitude, ombre des versants) -> biome (diagramme de Whittaker, lisières dentelées). Pente = différence finie.
// 10 biomes : prairie, pinède, forêt profonde, marais, hautes terres, lande + boulaie claire, tourbière noire, névés d'altitude, grève.
// Curiosités naturelles (étangs, cercles de pierres, ruines…) : biome_feat.js. Bourgs et lieux aplanis : index de clairières (CLR).
import { hash2D } from './state.js';
import { LOCATIONS } from './data_world.js';
import { SITES } from './settle_sites.js';
import { SETTLEMENTS } from './settlement.js';

export const BIOME = Object.freeze({ MEADOW: 0, PINEWOOD: 1, DEEPWOOD: 2, MARSH: 3, HIGHLAND: 4, HEATH: 5, BIRCH: 6, BOG: 7, ALPINE: 8, SHORE: 9 });
export const BIOME_NAMES = Object.freeze(['meadow', 'pinewood', 'deepwood', 'marsh', 'highland', 'heath', 'birch', 'bog', 'alpine', 'shore']);
export const BIOME_FR = Object.freeze(['Prairie', 'Pinède', 'Forêt profonde', 'Marais', 'Hautes terres', 'Lande', 'Boulaie', 'Tourbière', 'Névés', 'Grève']);

function vnoise(x, y, sc, seed) {
  const gx = Math.floor(x / sc), gy = Math.floor(y / sc), fx = (x / sc) - gx, fy = (y / sc) - gy;
  const a = hash2D(gx, gy, seed) / 4294967296, b = hash2D(gx + 1, gy, seed) / 4294967296;
  const c = hash2D(gx, gy + 1, seed) / 4294967296, d = hash2D(gx + 1, gy + 1, seed) / 4294967296;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

export function fbm(x, y, sc, seed, oct = 3) { // 0..1, contraste ré-étiré (la somme d'octaves se tasse autour de 0.5)
  let s = 0, a = 0.5, t = 0;
  for (let i = 0; i < oct; i++) { s += vnoise(x, y, sc, (seed + i * 0x9e3779b9) >>> 0) * a; t += a; a *= 0.5; sc *= 0.5; }
  const r = (s / t - 0.5) * (1.55 + oct * 0.12) + 0.5;
  return r < 0 ? 0 : r > 1 ? 1 : r;
}

const sm = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const cl = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// Clairières : disques [x, y, rayon plein] des lieux (LOCATIONS), bourgs entiers (fermes comprises) et lieux de regroupement,
// rangés par dalles de 32 cases (le monde compte des dizaines de lieux : jamais de boucle complète par case).
const CLR = new Map(), CK = (x, y) => (x + 64) * 256 + (y + 64);
function clr(x, y, r) { for (let ty = (y - r - 11) >> 5; ty <= (y + r + 11) >> 5; ty++) for (let tx = (x - r - 11) >> 5; tx <= (x + r + 11) >> 5; tx++) { const k = CK(tx, ty); (CLR.get(k) || CLR.set(k, []).get(k)).push(x, y, r); } }
for (const l of LOCATIONS) clr(l.x, l.y, 6);
for (const t of SETTLEMENTS) clr(t.x, t.y, t.r ? t.r + (t.flat ?? 7) : 6);
for (const t of SITES) clr(t.x, t.y, t.r + 4);
function clearingAt(x, y) { // 1 au coeur d'un lieu (village, taverne, camp…), 0 à 5 cases de son bord : lisière douce
  const l = CLR.get(CK(x >> 5, y >> 5)); if (!l) return 0;
  let best = 1e9;
  for (let i = 0; i < l.length; i += 3) { const d = Math.hypot(x - l[i], y - l[i + 1]) - l[i + 2]; if (d < best) best = d; }
  return best <= 0 ? 1 : 1 - sm(0, 5, best);
}

// Région continue 1..5 (anneaux autour de l'origine, bords déformés) : la difficulté et le climat montent en s'éloignant.
// Au-delà de COAST (valeur brute, ~470 cases = 940 m du centre) le sol plonge : l'île (~2,8 km²) est entourée d'eau profonde.
const RING = 105, COAST = 5.3;
function zoneRaw(seed, x, y) { return 1 + Math.max(0, (Math.hypot(x, y) + (fbm(x, y, 70, seed ^ 0x2f0e, 2) - 0.5) * 70) / RING - 0.15); }
const zoneF = (seed, x, y) => Math.min(5.49, zoneRaw(seed, x, y));
export function zoneAt(seed, x, y, cur = 0) { // cur : zone actuelle -> hystérésis (pas d'aller-retour sur une frontière)
  const zf = zoneF(seed >>> 0, x, y);
  return cur >= 1 && cur <= 5 && Math.abs(zf - cur) < 0.7 ? cur : Math.round(zf);
}
zoneAt.sea = (seed, x, y) => zoneRaw(seed >>> 0, x, y) > COAST + 0.12; // pleine mer (au large de la grève)

// Élévation brute + lit de rivière (sans pente) : réutilisé pour les voisins (différence finie).
const E = { e: 0, rv: 0, bank: 0, lo: 0, hi: 0 };
function elev(seed, x, y, zf, lo) {
  const wx = x + (fbm(x, y, 38, seed ^ 0xa1b2, 2) - 0.5) * 26, wy = y + (fbm(x, y, 38, seed ^ 0xc3d4, 2) - 0.5) * 26;
  const hi = sm(3.2, 4.1, zf), low = sm(2.5, 3.0, zf) * (1 - sm(3.5, 3.9, zf)); // Z4 relevé, Z3 affaissé
  const ridge = 1 - Math.abs(fbm(wx + 400, wy, 64, seed ^ 0x6d1, 3) * 2 - 1); // crêtes montagneuses
  let e = fbm(wx, wy, 56, seed ^ 0x51, 4) * 0.7 + ridge * ridge * (0.1 + hi * 0.3) + hi * 0.12 - low * 0.1 + 0.1;
  // Rivières : lignes de niveau d'un bruit lent, larges en plaine, ruisseaux en montée, sources au pied des collines.
  const rn = Math.abs(fbm(wx * 0.9 - 211, wy * 0.9 + 97, 96, seed ^ 0x7a7, 3) - 0.5);
  const w = (0.008 + sm(0.56, 0.3, e) * 0.016) * (1 - sm(0.5, 0.56, e)), bank = 1 - sm(w, w * 5 + 0.02, rn);
  const cut = bank * 0.08 * (1 - hi * 0.5), sea = zf > COAST - 0.28; e -= cut; // la rivière creuse sa vallée (berges en pente douce)
  if (sea) e = e * (1 - sm(COAST - 0.28, COAST, zf)) - sm(COAST, COAST + 0.1, zf) * 0.2; // grève puis mer profonde
  if (lo) { // relief.js : la même élévation sans ses petites ondulations (2 octaves sur 4) = grandes formes du pays
    let m = (0.5 + (fbm(wx, wy, 56, seed ^ 0x51, 2) - 0.5) * 0.907) * 0.7 + ridge * ridge * (0.1 + hi * 0.3) + hi * 0.12 - low * 0.1 + 0.1 - cut;
    if (sea) m = m * (1 - sm(COAST - 0.28, COAST, zf)) - sm(COAST, COAST + 0.1, zf) * 0.2;
    E.lo = cl(m); E.hi = hi;
  }
  E.e = cl(e); E.rv = w > 0.001 && rn < w ? 1 : 0; E.bank = bank;
  return E;
}

// Échantillon complet d'une case, écrit dans `out` (zéro allocation) :
// e élévation, m humidité, t température, s pente, w eau proche (0..1), rv rivière (0/1), z région 1..5, sea mer (0/1),
// f densité forestière (massifs + clairières), c clairière, r micro-relief, b biome.
export function sampleBiome(seed, x, y, out = {}) {
  seed >>>= 0;
  const zr = zoneRaw(seed, x, y), zf = Math.min(5.49, zr), ex = elev(seed, x + 1, y, zr).e, ey = elev(seed, x, y + 1, zr).e, g = elev(seed, x, y, zr), e = g.e;
  const s = cl((Math.abs(ex - e) + Math.abs(ey - e)) * 9), c = clearingAt(x, y);
  const lake = sm(0.3, 0.18, e), w = Math.max(g.bank, lake);
  const forestZ = sm(1.4, 2.0, zf) * (1 - sm(2.6, 3.1, zf)), marshZ = sm(2.4, 2.9, zf) * (1 - sm(3.6, 4.0, zf)), hi = sm(3.2, 4.1, zf);
  const rain = fbm(x + 913, y - 377, 80, seed ^ 0x77e1, 3);
  const m = cl(rain * 0.72 + w * 0.32 + forestZ * 0.14 + marshZ * 0.2 - hi * 0.08 + 0.02);
  const shade = (ey - e) * 6; // versants nord (y+) plus frais
  const t = cl(0.9 - e * 0.62 - shade + (fbm(x - 640, y + 210, 120, seed ^ 0x3e3, 2) - 0.5) * 0.3 - (zf - 1) * 0.05);
  const j = (vnoise(x, y, 4, seed ^ 0x5a5) - 0.5) * 0.08; // lisières dentelées, pas de frontière droite
  let b;
  if (e > 0.76 + j || (s > 0.75 && e > 0.6)) b = e > 0.87 + j ? BIOME.ALPINE : BIOME.HIGHLAND; // névés au-dessus de la limite des arbres
  else if ((e < 0.38 && m > 0.62 + j) || (lake > 0.3 && m > 0.52 + j && s < 0.35)) b = m > 0.8 + j && marshZ > 0.3 && fbm(x + 71, y - 33, 34, seed ^ 0xb06, 2) > 0.46 ? BIOME.BOG : BIOME.MARSH; // tourbière au coeur
  else if (e < 0.255 + j * 0.4 || (g.bank > 0.9 && !g.rv && e < 0.6)) b = BIOME.SHORE; // grève des lacs, bancs de galets des rivières
  else if (m > 0.6 + j) b = t < 0.42 + j ? BIOME.PINEWOOD : BIOME.DEEPWOOD;
  else if (m > 0.45 + j) b = t < 0.5 + j ? BIOME.PINEWOOD : fbm(x - 150, y + 420, 52, seed ^ 0xb1c, 2) > 0.5 - forestZ * 0.12 ? BIOME.BIRCH : BIOME.MEADOW; // boulaie claire
  else if (m < 0.22 + j || (t > 0.66 && m < 0.28 + j)) b = BIOME.HEATH; // lande sèche
  else b = BIOME.MEADOW;
  let f = fbm(x, y, 22, seed ^ 0x3355, 3) * 0.75 + m * 0.35 - 0.1 + forestZ * 0.2;
  f = cl(f) * (1 - c) * (1 - sm(0.45, 0.9, s) * 0.8) * (1 - sm(0.55, 0.95, g.bank) * 0.7); // pentes raides et berges : moins d'arbres
  out.e = e; out.m = m; out.t = t; out.s = s; out.w = w; out.rv = g.rv; out.z = Math.round(zf); out.sea = zr > COAST - 0.05 ? 1 : 0; out.c = c; out.f = f; out.b = b;
  out.r = vnoise(x, y, 5, seed ^ 0x2468) * 0.6 + vnoise(x, y, 2.5, seed ^ 0x1357) * 0.4;
  out.st = cl((vnoise(x, y, 7, seed ^ 0x57a) - 0.5) * 1.6 + 0.5); // peuplement : les arbres d'un même bosquet se ressemblent (espèce, teinte)
  return out;
}

sampleBiome.elev = (seed, x, y) => elev(seed >>> 0, x, y, zoneRaw(seed >>> 0, x, y), true); // { e, lo, rv, bank, hi } d'un point (objet réutilisé) : relief.js

// Probabilité d'arbre (case bloquante) par biome : massifs denses au centre, lisières clairsemées ; ≤ 0.46 pour rester traversable.
export function treeChance(s) {
  const f = s.f;
  switch (s.b) {
    case BIOME.PINEWOOD: return 0.02 + sm(0.3, 0.62, f) * 0.42;
    case BIOME.DEEPWOOD: return 0.03 + sm(0.26, 0.56, f) * 0.43;
    case BIOME.MARSH: return 0.02 + sm(0.4, 0.75, f) * 0.12; // saules épars
    case BIOME.HIGHLAND: return s.e > 0.82 ? 0.004 : 0.015 + sm(0.45, 0.8, f) * 0.12; // limite des arbres
    case BIOME.HEATH: return 0.008 + sm(0.6, 0.9, f) * 0.08;
    case BIOME.BIRCH: return 0.03 + sm(0.25, 0.7, f) * 0.26; // sous-bois lumineux, troncs espacés
    case BIOME.BOG: return 0.02 + sm(0.3, 0.7, f) * 0.1; // arbres noyés
    case BIOME.ALPINE: return 0;
    case BIOME.SHORE: return 0.004;
    default: return 0.006 + sm(0.62, 0.88, f) * 0.2; // bosquets isolés dans la prairie
  }
}

// Espèce d'arbre (rendu) : 0 sapin, 1 arbre tordu (feuillu), 2 arbre mort. Tirage déterministe `h` ∈ [0,1). Le froid favorise le sapin.
export function treeSpecies(s, h) {
  const cold = (s.t ?? 0.5) < 0.38;
  if (s.st !== undefined) h = h < 0.72 ? s.st * 0.92 : (h - 0.72) / 0.28; // 7 arbres sur 10 suivent leur peuplement, les autres s'y mêlent (bois mort épars, jamais tout un bosquet sauf au marais)
  if (s.z >= 5 && h < 0.82) return 2; // Frontière Maudite : bois morts
  switch (s.b) {
    case BIOME.DEEPWOOD: return cold ? (h < 0.7 ? 0 : 1) : h < 0.6 ? 1 : h < 0.96 ? 0 : 2;
    case BIOME.MARSH: return h < 0.65 ? 1 : 2;
    case BIOME.HIGHLAND: return h < 0.85 ? 0 : 2;
    case BIOME.HEATH: return h < 0.45 ? 2 : h < 0.8 ? 1 : 0;
    case BIOME.BIRCH: return h < 0.86 ? 1 : h < 0.96 ? 0 : 2;
    case BIOME.BOG: return h < 0.78 ? 2 : 1;
    case BIOME.SHORE: return 1;
    case BIOME.MEADOW: return cold ? (h < 0.8 ? 0 : 1) : h < 0.6 ? 1 : h < 0.95 ? 0 : 2;
    default: return h < 0.9 ? 0 : h < 0.97 ? 1 : 2;
  }
}

// Taille d'un arbre selon son milieu (rendu et grimpe) : futaie ancienne au coeur des massifs, arbres rabougris et couchés par le
// vent en approchant de la limite des arbres, plus courts au bord de l'eau et dans les tourbières.
treeSpecies.scale = function treeScale(s) {
  const core = 0.9 + sm(0.45, 0.85, s.f) * 0.3, line = 1 - sm(0.66, 0.84, s.e) * 0.45;
  return core * line * (s.b === BIOME.BOG || s.b === BIOME.SHORE ? 0.85 : 1);
};
