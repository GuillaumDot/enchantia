// www/src/biome.js — Monde naturel (headless, zéro Three/DOM), partagé par grid.js (gameplay) et gfx_flora.js (rendu).
// Modèle physique simplifié : régions Z1-Z4 en anneaux (Z1 vallées habitées, Z2 grandes forêts, Z3 basses terres marécageuses,
// Z4 hautes terres) -> élévation (fbm + crêtes) -> rivières qui creusent leur vallée -> humidité (pluie + proximité de l'eau)
// -> température (altitude, ombre des versants) -> biome (diagramme de Whittaker, lisières dentelées). Pente = différence finie.
import { hash2D } from './state.js';
import { LOCATIONS } from './data_world.js';
import { SITES } from './settle_sites.js';

export const BIOME = Object.freeze({ MEADOW: 0, PINEWOOD: 1, DEEPWOOD: 2, MARSH: 3, HIGHLAND: 4, HEATH: 5 });
export const BIOME_NAMES = Object.freeze(['meadow', 'pinewood', 'deepwood', 'marsh', 'highland', 'heath']);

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

function clearingAt(x, y) { // 1 au coeur d'un lieu (village, taverne…), 0 au-delà de 11 cases : lisière douce
  let best = 1e9;
  for (let i = 0; i < LOCATIONS.length; i++) { const dx = x - LOCATIONS[i].x, dy = y - LOCATIONS[i].y, d = dx * dx + dy * dy; if (d < best) best = d; }
  for (let i = 0; i < SITES.length; i++) { const t = SITES[i], d = Math.hypot(x - t.x, y - t.y) - t.r + 2; best = Math.min(best, Math.max(0, d) ** 2); } // camps, relais
  return 1 - sm(36, 121, best);
}

// Région continue 1..4 (anneaux autour de l'origine, bords déformés) : la difficulté et le climat montent en s'éloignant.
const RING = 105;
function zoneF(seed, x, y) {
  const d = Math.hypot(x, y) + (fbm(x, y, 70, seed ^ 0x2f0e, 2) - 0.5) * 70;
  return 1 + Math.max(0, Math.min(3.49, d / RING - 0.15));
}
export function zoneAt(seed, x, y, cur = 0) { // cur : zone actuelle -> hystérésis (pas d'aller-retour sur une frontière)
  const zf = zoneF(seed >>> 0, x, y);
  return cur >= 1 && cur <= 4 && Math.abs(zf - cur) < 0.7 ? cur : Math.round(zf);
}

// Élévation brute + lit de rivière (sans pente) : réutilisé pour les voisins (différence finie).
const E = { e: 0, rv: 0, bank: 0 };
function elev(seed, x, y, zf) {
  const wx = x + (fbm(x, y, 38, seed ^ 0xa1b2, 2) - 0.5) * 26, wy = y + (fbm(x, y, 38, seed ^ 0xc3d4, 2) - 0.5) * 26;
  const hi = sm(3.2, 4.1, zf), low = sm(2.5, 3.0, zf) * (1 - sm(3.5, 3.9, zf)); // Z4 relevé, Z3 affaissé
  const ridge = 1 - Math.abs(fbm(wx + 400, wy, 64, seed ^ 0x6d1, 3) * 2 - 1); // crêtes montagneuses
  let e = fbm(wx, wy, 56, seed ^ 0x51, 4) * 0.7 + ridge * ridge * (0.1 + hi * 0.3) + hi * 0.12 - low * 0.1 + 0.1;
  // Rivières : lignes de niveau d'un bruit lent, larges en plaine, ruisseaux en montée, sources au pied des collines.
  const rn = Math.abs(fbm(wx * 0.9 - 211, wy * 0.9 + 97, 96, seed ^ 0x7a7, 3) - 0.5);
  const w = (0.008 + sm(0.56, 0.3, e) * 0.016) * (1 - sm(0.5, 0.56, e)), bank = 1 - sm(w, w * 5 + 0.02, rn);
  e -= bank * 0.08 * (1 - hi * 0.5); // la rivière creuse sa vallée (berges en pente douce)
  E.e = cl(e); E.rv = w > 0.001 && rn < w ? 1 : 0; E.bank = bank;
  return E;
}

// Échantillon complet d'une case, écrit dans `out` (zéro allocation) :
// e élévation, m humidité, t température, s pente, w eau proche (0..1), rv rivière (0/1), z région 1..4,
// f densité forestière (massifs + clairières), c clairière, r micro-relief, b biome.
export function sampleBiome(seed, x, y, out = {}) {
  seed >>>= 0;
  const zf = zoneF(seed, x, y), ex = elev(seed, x + 1, y, zf).e, ey = elev(seed, x, y + 1, zf).e, g = elev(seed, x, y, zf), e = g.e;
  const s = cl((Math.abs(ex - e) + Math.abs(ey - e)) * 9), c = clearingAt(x, y);
  const lake = sm(0.3, 0.18, e), w = Math.max(g.bank, lake);
  const forestZ = sm(1.4, 2.0, zf) * (1 - sm(2.6, 3.1, zf)), marshZ = sm(2.4, 2.9, zf) * (1 - sm(3.6, 4.0, zf)), hi = sm(3.2, 4.1, zf);
  const rain = fbm(x + 913, y - 377, 80, seed ^ 0x77e1, 3);
  const m = cl(rain * 0.72 + w * 0.32 + forestZ * 0.14 + marshZ * 0.2 - hi * 0.08 + 0.02);
  const shade = (ey - e) * 6; // versants nord (y+) plus frais
  const t = cl(0.9 - e * 0.62 - shade + (fbm(x - 640, y + 210, 120, seed ^ 0x3e3, 2) - 0.5) * 0.3 - (zf - 1) * 0.05);
  const j = (vnoise(x, y, 4, seed ^ 0x5a5) - 0.5) * 0.08; // lisières dentelées, pas de frontière droite
  let b;
  if (e > 0.76 + j || (s > 0.75 && e > 0.6)) b = BIOME.HIGHLAND;
  else if ((e < 0.38 && m > 0.62 + j) || (lake > 0.3 && m > 0.52 + j && s < 0.35)) b = BIOME.MARSH;
  else if (m > 0.6 + j) b = t < 0.42 + j ? BIOME.PINEWOOD : BIOME.DEEPWOOD;
  else if (m > 0.45 + j) b = t < 0.5 + j ? BIOME.PINEWOOD : BIOME.MEADOW;
  else if (m < 0.22 + j || (t > 0.66 && m < 0.28 + j)) b = BIOME.HEATH; // lande sèche
  else b = BIOME.MEADOW;
  let f = fbm(x, y, 22, seed ^ 0x3355, 3) * 0.75 + m * 0.35 - 0.1 + forestZ * 0.2;
  f = cl(f) * (1 - c) * (1 - sm(0.45, 0.9, s) * 0.8) * (1 - sm(0.55, 0.95, g.bank) * 0.7); // pentes raides et berges : moins d'arbres
  out.e = e; out.m = m; out.t = t; out.s = s; out.w = w; out.rv = g.rv; out.z = Math.round(zf); out.c = c; out.f = f; out.b = b;
  out.r = vnoise(x, y, 5, seed ^ 0x2468) * 0.6 + vnoise(x, y, 2.5, seed ^ 0x1357) * 0.4;
  return out;
}

// Probabilité d'arbre (case bloquante) par biome : massifs denses au centre, lisières clairsemées ; ≤ 0.46 pour rester traversable.
export function treeChance(s) {
  const f = s.f;
  switch (s.b) {
    case BIOME.PINEWOOD: return 0.02 + sm(0.3, 0.62, f) * 0.42;
    case BIOME.DEEPWOOD: return 0.03 + sm(0.26, 0.56, f) * 0.43;
    case BIOME.MARSH: return 0.02 + sm(0.4, 0.75, f) * 0.12; // saules épars
    case BIOME.HIGHLAND: return s.e > 0.82 ? 0.004 : 0.015 + sm(0.45, 0.8, f) * 0.12; // limite des arbres
    case BIOME.HEATH: return 0.008 + sm(0.6, 0.9, f) * 0.08;
    default: return 0.006 + sm(0.62, 0.88, f) * 0.2; // bosquets isolés dans la prairie
  }
}

// Espèce d'arbre (rendu) : 0 sapin, 1 arbre tordu (feuillu), 2 arbre mort. Tirage déterministe `h` ∈ [0,1). Le froid favorise le sapin.
export function treeSpecies(s, h) {
  const cold = (s.t ?? 0.5) < 0.38;
  switch (s.b) {
    case BIOME.DEEPWOOD: return cold ? (h < 0.7 ? 0 : 1) : h < 0.6 ? 1 : h < 0.96 ? 0 : 2;
    case BIOME.MARSH: return h < 0.65 ? 1 : 2;
    case BIOME.HIGHLAND: return h < 0.85 ? 0 : 2;
    case BIOME.HEATH: return h < 0.45 ? 2 : h < 0.8 ? 1 : 0;
    case BIOME.MEADOW: return cold ? (h < 0.8 ? 0 : 1) : h < 0.6 ? 1 : h < 0.95 ? 0 : 2;
    default: return h < 0.9 ? 0 : h < 0.97 ? 1 : 2;
  }
}
