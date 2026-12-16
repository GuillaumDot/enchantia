// www/src/land.js — Terrain brut de l'île (pur, ZÉRO import) : ce que la nature donne AVANT que les hommes s'installent.
// Lu par biome.js (qui y ajoute les clairières des lieux habités) et par settle_land.js (qui choisit où bâtir : sol plat, eau,
// forêt, roche). Aucune dépendance : settlement.js peut le lire sans cycle d'imports. Mêmes valeurs que l'ancien biome.js.
// Régions Z1-Z5 en anneaux puis la mer -> élévation (fbm + crêtes) -> rivières -> humidité -> température -> biome (Whittaker).
export const LAND = Object.freeze({ MEADOW: 0, PINEWOOD: 1, DEEPWOOD: 2, MARSH: 3, HIGHLAND: 4, HEATH: 5, BIRCH: 6, BOG: 7, ALPINE: 8, SHORE: 9 });
const BIOME = LAND;
function hash2D(x, y, seed) { // même hachage que state.hash2D (recopié : zéro import)
  let h = (seed ^ Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

export function vnoise(x, y, sc, seed) {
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

// Région continue 1..5 (anneaux autour de l'origine, bords déformés) : la difficulté et le climat montent en s'éloignant.
// Au-delà de COAST (valeur brute, ~470 cases = 940 m du centre) le sol plonge : l'île (~2,8 km²) est entourée d'eau profonde.
const RING = 105;
export const COAST = 5.3;
export function zoneRaw(seed, x, y) { return 1 + Math.max(0, (Math.hypot(x, y) + (fbm(x, y, 70, seed ^ 0x2f0e, 2) - 0.5) * 70) / RING - 0.15); }

// Bruits de l'élévation qui ne dépendent que de la case (pas de la région) : gardés dans un petit cache à adresse directe. landAt lit
// l'élévation de la case et de ses deux voisines (pente) : sans cache, chaque case calculait trois fois ses 14 octaves ; avec, une fois.
// Les valeurs sont exactement les mêmes (même calcul, gardé) : le monde ne change pas d'un bit (test « Biomes : bruit gardé »).
const NC = 1 << 14, NX = new Float64Array(NC * 2), NS = new Uint32Array(NC), NOK = new Uint8Array(NC), NV = new Float64Array(NC * 6);
function noiseAt(seed, x, y) { // indice dans NV : wx, wy (déformés), crête, fond, rivière, fond lissé (NaN : pas encore lu)
  const i = (Math.imul(Math.floor(x * 4) | 0, 0x9e3779b1) ^ Math.imul(Math.floor(y * 4) | 0, 0x85ebca6b)) >>> 18;
  if (NOK[i] && NX[i * 2] === x && NX[i * 2 + 1] === y && NS[i] === seed) return i;
  const wx = x + (fbm(x, y, 38, seed ^ 0xa1b2, 2) - 0.5) * 26, wy = y + (fbm(x, y, 38, seed ^ 0xc3d4, 2) - 0.5) * 26, o = i * 6;
  NV[o] = wx; NV[o + 1] = wy;
  NV[o + 2] = 1 - Math.abs(fbm(wx + 400, wy, 64, seed ^ 0x6d1, 3) * 2 - 1); // crêtes montagneuses
  NV[o + 3] = fbm(wx, wy, 56, seed ^ 0x51, 4);
  NV[o + 4] = Math.abs(fbm(wx * 0.9 - 211, wy * 0.9 + 97, 96, seed ^ 0x7a7, 3) - 0.5); // rivières : lignes de niveau d'un bruit lent
  NV[o + 5] = NaN; NX[i * 2] = x; NX[i * 2 + 1] = y; NS[i] = seed; NOK[i] = 1;
  return i;
}
noiseAt.reset = () => NOK.fill(0);
elev.reset = noiseAt.reset; // vide le cache (tests : le même relief, gardé ou recalculé)

// Élévation brute + lit de rivière (sans pente) : réutilisé pour les voisins (différence finie).
const E = { e: 0, rv: 0, bank: 0, lo: 0, hi: 0 };
export function elev(seed, x, y, zf, lo) {
  const o = noiseAt(seed >>> 0, x, y) * 6, wx = NV[o], wy = NV[o + 1], ridge = NV[o + 2];
  const hi = sm(3.2, 4.1, zf), low = sm(2.5, 3.0, zf) * (1 - sm(3.5, 3.9, zf)); // Z4 relevé, Z3 affaissé
  let e = NV[o + 3] * 0.7 + ridge * ridge * (0.1 + hi * 0.3) + hi * 0.12 - low * 0.1 + 0.1;
  // Rivières : lignes de niveau d'un bruit lent, larges en plaine, ruisseaux en montée, sources au pied des collines.
  const rn = NV[o + 4];
  const w = (0.008 + sm(0.56, 0.3, e) * 0.016) * (1 - sm(0.5, 0.56, e)), bank = 1 - sm(w, w * 5 + 0.02, rn);
  const cut = bank * 0.08 * (1 - hi * 0.5), sea = zf > COAST - 0.28; e -= cut; // la rivière creuse sa vallée (berges en pente douce)
  if (sea) e = e * (1 - sm(COAST - 0.28, COAST, zf)) - sm(COAST, COAST + 0.1, zf) * 0.2; // grève puis mer profonde
  if (lo) { // relief.js : la même élévation sans ses petites ondulations (2 octaves sur 4) = grandes formes du pays
    if (NV[o + 5] !== NV[o + 5]) NV[o + 5] = fbm(wx, wy, 56, seed ^ 0x51, 2);
    let m = (0.5 + (NV[o + 5] - 0.5) * 0.907) * 0.7 + ridge * ridge * (0.1 + hi * 0.3) + hi * 0.12 - low * 0.1 + 0.1 - cut;
    if (sea) m = m * (1 - sm(COAST - 0.28, COAST, zf)) - sm(COAST, COAST + 0.1, zf) * 0.2;
    E.lo = cl(m); E.hi = hi;
  }
  E.e = cl(e); E.rv = w > 0.001 && rn < w ? 1 : 0; E.bank = bank;
  return E;
}
// Échantillon complet d'une case, écrit dans `out` (zéro allocation) ; c = clairière du lieu habité (0 : terrain vierge) :
// e élévation, m humidité, t température, s pente, w eau proche (0..1), rv rivière (0/1), z région 1..5, sea mer (0/1),
// f densité forestière (massifs + clairières), c clairière, r micro-relief, b biome.
export function landAt(seed, x, y, out = {}, c = 0, lite = false) { // lite : sans la pente (3 fois moins cher) : sondes de settle_land.js
  seed >>>= 0;
  const zr = zoneRaw(seed, x, y), zf = Math.min(5.49, zr), ex = lite ? -1 : elev(seed, x + 1, y, zr).e, ey0 = lite ? -1 : elev(seed, x, y + 1, zr).e, g = elev(seed, x, y, zr), e = g.e, ey = lite ? e : ey0;
  const s = lite ? 0 : cl((Math.abs(ex - e) + Math.abs(ey - e)) * 9);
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
