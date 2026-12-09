// www/src/biome.js — Biomes naturels (headless, zéro Three/DOM) : fbm + domain warp déterministes (hash2D), massifs forestiers,
// lisières, clairières autour des lieux, micro-relief. Partagé par grid.js (gameplay) et gfx_flora.js (rendu) : même résultat partout.
import { hash2D } from './state.js';
import { LOCATIONS } from './data_world.js';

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

function clearingAt(x, y) { // 1 au coeur d'un lieu (village, taverne…), 0 au-delà de 11 cases : lisière douce
  let best = 1e9;
  for (let i = 0; i < LOCATIONS.length; i++) { const dx = x - LOCATIONS[i].x, dy = y - LOCATIONS[i].y, d = dx * dx + dy * dy; if (d < best) best = d; }
  return 1 - sm(36, 121, best);
}

// Échantillon complet d'une case, écrit dans `out` (zéro allocation) :
// e élévation, m humidité, f densité forestière (massifs + clairières), c clairière, r micro-relief, b biome.
export function sampleBiome(seed, x, y, out = {}) {
  seed >>>= 0;
  const wx = x + (fbm(x, y, 38, seed ^ 0xa1b2, 2) - 0.5) * 26, wy = y + (fbm(x, y, 38, seed ^ 0xc3d4, 2) - 0.5) * 26;
  const e = fbm(wx, wy, 56, seed ^ 0x51, 4), m = fbm(wx + 913, wy - 377, 72, seed ^ 0x77e1, 3);
  const c = clearingAt(x, y);
  let f = fbm(wx, wy, 22, seed ^ 0x3355, 3) * (1 - c);
  let b;
  if (e < 0.4 && m > 0.46) b = BIOME.MARSH;
  else if (e > 0.75) b = BIOME.HIGHLAND;
  else if (m > 0.55) b = BIOME.DEEPWOOD;
  else if (m > 0.36) b = BIOME.PINEWOOD;
  else if (m < 0.2) b = BIOME.HEATH;
  else b = BIOME.MEADOW;
  out.e = e; out.m = m; out.c = c; out.f = f; out.b = b;
  out.r = vnoise(x, y, 5, seed ^ 0x2468) * 0.6 + vnoise(x, y, 2.5, seed ^ 0x1357) * 0.4;
  return out;
}

// Probabilité d'arbre (case bloquante) par biome : massifs denses au centre, lisières clairsemées ; ≤ 0.46 pour rester traversable.
export function treeChance(s) {
  const f = s.f;
  switch (s.b) {
    case BIOME.PINEWOOD: return 0.02 + sm(0.36, 0.66, f) * 0.44;
    case BIOME.DEEPWOOD: return 0.03 + sm(0.3, 0.6, f) * 0.44;
    case BIOME.MARSH: return 0.03 + sm(0.5, 0.8, f) * 0.12;
    case BIOME.HIGHLAND: return 0.02 + sm(0.55, 0.85, f) * 0.14;
    case BIOME.HEATH: return 0.01 + sm(0.65, 0.9, f) * 0.1;
    default: return 0.008 + sm(0.68, 0.9, f) * 0.22; // bosquets isolés dans la prairie
  }
}

// Espèce d'arbre (rendu) : 0 sapin, 1 arbre tordu, 2 arbre mort. Tirage déterministe `h` ∈ [0,1).
export function treeSpecies(s, h) {
  switch (s.b) {
    case BIOME.DEEPWOOD: return h < 0.55 ? 1 : h < 0.95 ? 0 : 2;
    case BIOME.MARSH: return h < 0.55 ? 1 : 2;
    case BIOME.HIGHLAND: return h < 0.8 ? 0 : 2;
    case BIOME.HEATH: return h < 0.6 ? 2 : 1;
    case BIOME.MEADOW: return h < 0.35 ? 1 : h < 0.93 ? 0 : 2;
    default: return h < 0.9 ? 0 : h < 0.97 ? 1 : 2;
  }
}
