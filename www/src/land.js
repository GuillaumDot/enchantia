// www/src/land.js — Terrain brut des deux îles (pur) : ce que la nature donne AVANT que les hommes s'installent.
// Lu par biome.js (qui y ajoute les clairières des lieux habités) et par settle_land.js (qui choisit où bâtir : sol plat, eau,
// forêt, roche). Trois feuilles sans import pour seules dépendances (zone_canon.js : profil de la variante tirée par la graine ;
// isles.js : place de l'île PvP ; fleuve.js : tracé du Fleuve commun) : settlement.js peut le lire sans cycle d'imports.
// Île -> régions Z1-Z5 en anneaux puis la mer -> élévation (fbm + crêtes) -> rivières et fleuve -> humidité -> température -> biome (Whittaker).
import { profileAt } from './zone_canon.js';
import { ISLES, pvpOf, onPvp, ringOf } from './isles.js';
import { fleuveOf, fleuveAt } from './fleuve.js';
import { RIVER, riverOf, riverAt } from './rivieres.js';
export const LAND = Object.freeze({ MEADOW: 0, PINEWOOD: 1, DEEPWOOD: 2, MARSH: 3, HIGHLAND: 4, HEATH: 5, BIRCH: 6, BOG: 7, ALPINE: 8, SHORE: 9 });
const BIOME = LAND;
// Bruit de valeur sur une grille de pas sc, puis ses octaves. Lu des millions de fois (à l'ouverture et à chaque case fabriquée) : les quatre
// coins de la maille sont hachés sur place, leurs produits partagés, sans appel ni division ; au bit près ce que donne hash2D (un test l'impose).
const K = 1 / 4294967296;
export function vnoise(x, y, sc, seed) {
  const px = x / sc, py = y / sc, gx = Math.floor(px), gy = Math.floor(py), fx = px - gx, fy = py - gy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = 1 - u;
  const X = Math.imul(gx | 0, 0x27d4eb2d), T = (X + 0x27d4eb2d) | 0, Y = seed ^ Math.imul(gy | 0, 0x165667b1), Z = seed ^ Math.imul((gy | 0) + 1, 0x165667b1);
  let h = Y ^ X; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); let p = ((h ^ (h >>> 16)) >>> 0) * w;
  h = Y ^ T; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); p += ((h ^ (h >>> 16)) >>> 0) * u;
  h = Z ^ X; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); let q = ((h ^ (h >>> 16)) >>> 0) * w;
  h = Z ^ T; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); q += ((h ^ (h >>> 16)) >>> 0) * u;
  return (p * (1 - v) + q * v) * K;
}

export function fbm(x, y, sc, seed, oct = 3) { // 0..1, contraste ré-étiré (la somme d'octaves se tasse autour de 0.5)
  let s = 0, a = 0.5, px = x / sc, py = y / sc;
  for (let i = 0; i < oct; i++, a *= 0.5, px *= 2, py *= 2, seed = (seed + 0x9e3779b9) | 0) { // vnoise recopié : appelé, il coûterait deux fois plus
    const gx = Math.floor(px), gy = Math.floor(py), fx = px - gx, fy = py - gy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = 1 - u;
    const X = Math.imul(gx | 0, 0x27d4eb2d), T = (X + 0x27d4eb2d) | 0, Y = seed ^ Math.imul(gy | 0, 0x165667b1), Z = seed ^ Math.imul((gy | 0) + 1, 0x165667b1);
    let h = Y ^ X; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); let p = ((h ^ (h >>> 16)) >>> 0) * w;
    h = Y ^ T; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); p += ((h ^ (h >>> 16)) >>> 0) * u;
    h = Z ^ X; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); let q = ((h ^ (h >>> 16)) >>> 0) * w;
    h = Z ^ T; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); q += ((h ^ (h >>> 16)) >>> 0) * u;
    s += (p * (1 - v) + q * v) * K * a;
  }
  const r = (s / (1 - 2 * a) - 0.5) * (1.55 + oct * 0.12) + 0.5;
  return r < 0 ? 0 : r > 1 ? 1 : r;
}

const sm = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const cl = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// Coordonnée de bord de l'île où l'on est : 1 au centre … COAST au rivage, plus en mer. Île PvE : anneaux autour de l'origine,
// bords déformés (~470 cases = 940 m du centre, ~2,8 km²) : la difficulté et le climat montent en s'éloignant, Z1 au centre, Z5 en
// couronne. Île PvP (isles.js) : même échelle de 1 à COAST, rivage en étoile autour de son centre (le bruit ne dépend que de la
// direction : la coordonnée ne redescend jamais en s'éloignant), anneaux inversés (isles.ringOf). Au-delà de COAST le sol plonge :
// chaque île est entourée d'eau profonde. La valeur PvE est rendue telle quelle sous COAST ; au large, la plus petite des deux.
const RING = 105;
export const COAST = 5.3;
const hyp = (x, y) => { x = Math.abs(x); y = Math.abs(y); const m = x > y ? x : y; if (m === 0) return 0; x /= m; y /= m; return Math.sqrt(x * x + y * y) * m; }; // Math.hypot écrit sur place (le même nombre au bit près dans tous les moteurs, sans la liste d'arguments qu'il fabrique) : lu à chaque case
const pve = (seed, x, y) => 1 + Math.max(0, (hyp(x, y) + (fbm(x, y, 70, seed ^ 0x2f0e, 2) - 0.5) * 70) / RING - 0.15);
function pvp(seed, x, y) {
  const p = pvpOf(seed), dx = x - p.cx, dy = y - p.cy, d = hyp(dx, dy), k = d < 1 ? 0 : ISLES.LOBE / d; // bruit lu sur un cercle, dans la direction de la case
  return 1 + Math.max(0, (d + (fbm(p.cx + dx * k, p.cy + dy * k, 50, seed ^ 0x9b1d, 2) - 0.5) * ISLES.WARP * Math.min(1, d / ISLES.LOBE)) / p.ring - 0.15);
}
let PV = 0; // île de la dernière coordonnée rendue par isle : 0 PvE, 1 PvP
function isle(seed, x, y) {
  const zr = pve(seed, x, y); PV = 0;
  if (zr < COAST || !onPvp(seed, x, y)) return zr;
  const zp = pvp(seed, x, y); if (zp >= zr) return zr;
  PV = 1; return zp;
}
export function zoneRaw(seed, x, y) { return isle(seed, x, y); }
zoneRaw.pvp = (seed, x, y) => (isle(seed, x, y), PV); // 1 : la coordonnée rendue est celle de l'île PvP (sa terre et ses eaux)
zoneRaw.last = () => PV; // l'île de la dernière coordonnée lue, sans la recalculer (biome.zoneAt)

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
  NV[o + 4] = NV[o + 5] = NaN; NX[i * 2] = x; NX[i * 2 + 1] = y; NS[i] = seed; NOK[i] = 1;
  return i;
}
noiseAt.reset = () => NOK.fill(0);
elev.reset = noiseAt.reset; // vide le cache (tests : le même relief, gardé ou recalculé)

// Élévation brute + lit de rivière (sans pente) : réutilisé pour les voisins (différence finie). zf : coordonnée de bord de la
// case (zoneRaw), pv : son île (0 PvE, 1 PvP). Le profil P (zone_canon.profileAt : relief, crêtes, climat de la variante que la
// graine a tirée pour cette zone, ou de l'anneau PvP) est gardé tant que graine, coordonnée et île ne changent pas : landAt le lit
// une fois pour la case et ses voisines. elev.at(seed, x, y, lo) : la même élévation, île et coordonnée cherchées ici.
const E = { e: 0, rv: 0, bank: 0, rw: 0, rn: 0, lo: 0, hi: 0 }, P = { sd: -1, zf: 0, pv: 0 }, F = { d: 0, w: 0, t: 0, k: 0, e: 0, v: 0, s: 0 };
// Sommets arrondis (profil so) : au-dessus de 0,6 la montée ralentit, sans cassure de pente, et n'atteint le plafond 1 qu'à 1,4. Sans cela
// de hautes crêtes sont coupées net à 1 : 4 cases sur 10 des Pics Glaciaires formaient un seul plateau, à la même hauteur au centimètre.
const round = (v, so) => { if (v <= 0.6) return v; const t = Math.min(1, (v - 0.6) / 0.8); return v + (0.6 + 0.4 * t * (2 - t) - v) * so; };
// Génération du terrain, posée comme la graine avant de charger le jeu (globalThis.ENCHANTIA_GEN : boot.js). 2 : les cours d'eau descendent des hauteurs
// (rivieres.js). 1 : lignes de niveau d'un bruit, gardées telles quelles pour les parties commencées avant (octet 34 de l'en-tête de sauvegarde, 0 : une
// partie d'avant) : leur pays ne bouge pas d'une case. landAt.gen() la rend ; landAt.gen(g) la change (essais : bourgs et routes déjà tracés ne bougent pas).
let V2 = globalThis.ENCHANTIA_GEN !== 1; const RI = { d: 0, w: 0, e: 0, v: 0 };
export function elev(seed, x, y, zf, lo, pv = 0) {
  const r = V2 ? riverAt(seed, x, y, RI) : null, f = fleuveAt(seed, x, y, F); // lus d'abord : le premier appel d'une graine trace les cours et le fleuve, et passe par raw
  raw(seed, x, y, zf, lo, pv); if (f.d < f.w + f.v) carve(f, zf, lo); if (r && r.d < 1e9) brook(r, lo); return E;
}
function brook(r, lo) { // un cours d'eau : son lit, sa berge humide ; rien dans un lac, la mer ou le chenal du Fleuve
  if (E.e < 0.2 || E.rv === 2) return; const b = 1 - sm(r.w, r.w + RIVER.BANK, r.d);
  E.e = riverAt.cut(E.e); if (lo) E.lo = riverAt.cut(E.lo); if (b > E.bank) E.bank = b; if (r.w > E.rw) E.rw = r.w; if (r.d < r.w) E.rv = 1;
}
// Le Fleuve commun (fleuve.js) creuse sa vallée jusqu'au niveau de son lit, qui ne remonte jamais vers l'aval : berges douces en plaine,
// gorge dans les hauteurs ; aucune coupure d'altitude, contrairement aux ruisseaux. rv = 2 : son chenal. Dans la mer, plus de chenal.
function carve(f, zf, lo) {
  if (E.e < 0.2 && zf > COAST - 0.28) return;
  E.e = fleuveAt.cut(E.e); if (lo) E.lo = fleuveAt.cut(E.lo);
  E.bank = Math.max(E.bank, 1 - sm(f.w, f.w + 5, f.d)); if (E.rw < 0.024) E.rw = 0.024; if (f.d < f.w) E.rv = 2;
}
// Gorges (profil gg) : fond du canyon, plateau (élévation, et part des ondulations du pays), demi-largeur du fond et des parois (en bruit de rivière : 0,006 par case environ).
const GORGE = Object.freeze({ low: 0.33, high: 0.82, roll: 0.13, floor: 0.034, wall: 0.018 }), gorge = (n, q) => GORGE.low + (GORGE.high - GORGE.low) * q + (n - 0.5) * GORGE.roll;
function raw(seed, x, y, zf, lo, pv) { // le terrain sans le fleuve
  const o = noiseAt(seed >>> 0, x, y) * 6, wx = NV[o], wy = NV[o + 1], ridge = NV[o + 2];
  if (P.zf !== zf || P.sd !== seed || P.pv !== pv) { profileAt(seed, zf, pv, P); P.sd = seed; P.zf = zf; P.pv = pv; }
  const hi = P.hi, low = P.low, rk = ridge * ridge * (0.1 + hi * 0.3) * P.kr; // hautes terres relevées, basses terres affaissées, crêtes
  let e = NV[o + 3] * 0.7 + rk + hi * 0.12 - low * 0.1 + 0.1 + P.ae; e += (0.5 + P.av - e) * P.ap; if (P.so > 0) e = round(e, P.so); // socle de la variante, plateau aplani, sommets
  // Rivières : lignes de niveau d'un bruit lent, larges en plaine, ruisseaux en montée, sources au pied des collines.
  const G = P.gg; let rn = 1, q = 0; if (!V2 || G > 0) { rn = NV[o + 4]; if (rn !== rn) rn = NV[o + 4] = Math.abs(fbm(wx * 0.9 - 211, wy * 0.9 + 97, 96, seed ^ 0x7a7, 3) - 0.5); } // pays de gorges : la rivière coule au fond d'un canyon à parois raides, le reste est un plateau
  if (G > 0) { q = sm(GORGE.floor, GORGE.floor + GORGE.wall * (0.6 + vnoise(x, y, 44, seed ^ 0x90e9) * 1.5), rn); e += (gorge(NV[o + 3], q) - e) * G; }
  const w = V2 ? 0 : (0.008 + sm(0.56, 0.3, e) * 0.016) * (1 - sm(0.5, 0.56, e)), bank = V2 ? 0 : (1 - sm(w, w * 5 + 0.02, rn)) * (1 - q * G); // génération 1 seulement
  const cut = bank * 0.08 * (1 - hi * 0.5) * P.kc, sea = zf > COAST - 0.28; e -= cut; // la rivière creuse sa vallée (berges en pente douce ; gorges)
  if (sea) e = e * (1 - sm(COAST - 0.28, COAST, zf)) - sm(COAST, COAST + 0.1, zf) * 0.2; // grève puis mer profonde
  if (lo) { // relief.js : la même élévation sans ses petites ondulations (2 octaves sur 4) = grandes formes du pays
    if (NV[o + 5] !== NV[o + 5]) NV[o + 5] = fbm(wx, wy, 56, seed ^ 0x51, 2);
    let m = (0.5 + (NV[o + 5] - 0.5) * 0.907) * 0.7 + rk + hi * 0.12 - low * 0.1 + 0.1 + P.ae; m += (0.5 + P.av - m) * P.ap; if (P.so > 0) m = round(m, P.so); if (G > 0) m += (gorge(0.5 + (NV[o + 5] - 0.5) * 0.907, q) - m) * G; m -= cut;
    if (sea) m = m * (1 - sm(COAST - 0.28, COAST, zf)) - sm(COAST, COAST + 0.1, zf) * 0.2;
    E.lo = cl(m); E.hi = hi;
  }
  E.e = cl(e); E.rv = w > 0.001 && rn < w ? 1 : 0; E.bank = bank; E.rw = w; E.rn = rn; // rn : écart à la ligne de niveau d'une rivière (l'eau est à moins de rw : wild_water.js)
  return E;
}
elev.at = (seed, x, y, lo) => { const zr = isle(seed, x, y); return elev(seed, x, y, zr, lo, PV); };
fleuveOf.ground = { coast: COAST, zone: (seed, x, y) => pve(seed, x, y), angle: (seed) => Math.atan2(pvpOf(seed).uy, pvpOf(seed).ux), sol: (seed, x, y) => raw(seed, x, y, pve(seed, x, y), 1, 0).lo };
riverOf.ground = { noise: vnoise, sol: (seed, x, y) => { const zr = isle(seed, x, y), pv = PV, f = fleuveAt(seed, x, y, F); raw(seed, x, y, zr, 1, pv); if (f.d < f.w + f.v) carve(f, zr, 1); return E; } };
// Arbre de décision des biomes (Whittaker) à partir de e, m, t ; db : décalage du bruit boulaie / prairie (lecture de l'autre côté du seuil).
const Q = { seed: 0, x: 0, y: 0, j: 0, s: 0, lake: 0, bank: 0, rv: 0, rw: 0, bs: 0, bl: 0, dry: 0, fo: 0, ma: 0, bn: 0, bg: 0, k: 1, nb: 0, ea: 0, eh: 0 }; // case en cours ; ea, eh : altitude des névés, des hautes terres ; bn, bg : bruits lus au plus une fois
function pick(e, m, t, db) {
  const j = Q.j;
  if (!Q.dry && (e < Q.bs || (e < Q.bl && !Q.rv))) return BIOME.SHORE; // plage de mer, puis rive de lac hors du pays des marais (0 en mode lite : le tracé des bourgs ne bouge pas)
  if (e > Q.eh || (Q.s > 0.75 && e > 0.6)) return e > Q.ea ? BIOME.ALPINE : BIOME.HIGHLAND; // névés au-dessus de la limite des arbres
  if ((e < 0.38 && m > 0.62 + j) || (Q.lake > 0.3 && m > 0.52 + j && Q.s < 0.35)) { // tourbière au coeur
    if (!(m > 0.8 + j && Q.ma > 0.3)) return BIOME.MARSH;
    if (Q.bg !== Q.bg) Q.bg = fbm(Q.x + 71, Q.y - 33, 34, Q.seed ^ 0xb06, 2);
    return Q.bg > 0.46 ? BIOME.BOG : BIOME.MARSH;
  }
  if (!Q.dry && (e < 0.255 + j * 0.4 || (Q.bank > 0.9 && !Q.rv && e < 0.6 && Q.rw > 0.004))) return BIOME.SHORE; // grève des lacs, bancs de galets des rivières
  if (m > 0.6 + j) return t < 0.42 + j ? BIOME.PINEWOOD : BIOME.DEEPWOOD;
  if (m > 0.45 + j) {
    if (t < 0.5 + j) return BIOME.PINEWOOD;
    if (Q.bn !== Q.bn) Q.bn = fbm(Q.x - 150, Q.y + 420, 52, Q.seed ^ 0xb1c, 2);
    return Q.bn + db > 0.5 - Q.fo * 0.12 ? BIOME.BIRCH : BIOME.MEADOW; // boulaie claire
  }
  return m < 0.22 + j || (t > 0.66 && m < 0.28 + j) ? BIOME.HEATH : BIOME.MEADOW; // lande sèche
}
// Lisière : marge au seuil le plus proche qui change le biome, rapportée à ce que la valeur gagne en RIM cases (pentes médianes mesurées
// sur l'île) -> Q.k (0 à la frontière, 1 à RIM cases et plus) et Q.nb (biome de l'autre côté, ou b). Seuils [valeur, part de la gigue].
const RIM = 12, TE = [0.87, 1, 0.76, 1, 0.38, 0, 0.255, 0.4], TM = [0.8, 1, 0.62, 1, 0.6, 1, 0.52, 1, 0.45, 1, 0.28, 1, 0.22, 1], TT = [0.42, 1, 0.5, 1, 0.66, 0];
const WE = RIM * 0.015, WM = RIM * 0.0087, WT = RIM * 0.02, WB = RIM * 0.0134;
function rim(b, e, m, t) {
  Q.k = 1; Q.nb = b;
  for (let i = 0; i < TM.length; i += 2) { const h = TM[i] + Q.j * TM[i + 1], k = Math.abs(m - h) / WM; if (k < Q.k) { const n = pick(e, m > h ? h - 1e-6 : h + 1e-6, t, 0); if (n !== b) { Q.k = k; Q.nb = n; } } }
  for (let i = 0; i < TE.length; i += 2) { const h = i ? i === 2 ? Q.eh : TE[i] + Q.j * TE[i + 1] : Q.ea, k = Math.abs(e - h) / WE; if (k < Q.k) { const n = pick(e > h ? h - 1e-6 : h + 1e-6, m, t, 0); if (n !== b) { Q.k = k; Q.nb = n; } } }
  for (let i = 0; i < TT.length; i += 2) { const h = TT[i] + Q.j * TT[i + 1], k = Math.abs(t - h) / WT; if (k < Q.k) { const n = pick(e, m, t > h ? h - 1e-6 : h + 1e-6, 0); if (n !== b) { Q.k = k; Q.nb = n; } } }
  if (Q.bn === Q.bn) { const h = 0.5 - Q.fo * 0.12 - Q.bn, k = Math.abs(h) / WB; if (k < Q.k) { const n = pick(e, m, t, h + (h > 0 ? 1e-6 : -1e-6)); if (n !== b) { Q.k = k; Q.nb = n; } } }
}
// Une eau à portée de grève : lac, mer ou rivière à 3 ou 6 cases (R) dans l'une des huit directions (lue pour les seules cases de grève).
function shoreNear(seed, x, y, zr, pv, R) {
  for (let r = 3; r <= R; r += 3) for (let i = 0; i < 8; i++) { const o = elev(seed, x + SX[i] * r, y + SX[(i + 2) & 7] * r, zr, 0, pv); if (o.e < 0.2 || o.rv) return true; }
  return false;
}
const SX = [1, 0.7, 0, -0.7, -1, -0.7, 0, 0.7];
// Échantillon complet d'une case, écrit dans `out` (zéro allocation) ; c = clairière du lieu habité (0 : terrain vierge) :
// e élévation, m humidité, t température, s pente, w eau proche (0..1), rv rivière (1 ruisseau de bruit, 2 chenal du Fleuve commun), pv île (0 PvE, 1 PvP), z zone 1..5 dans la
// numérotation de son île (PvP : anneaux inversés), sea mer (0/1), f densité forestière (massifs + clairières), c clairière, r micro-
// relief, b biome, ca cr cs cd habillage de la zone (cendre, roche nue, neige, bois morts : zone_canon.js) ; hors mode lite aussi :
// k lisière : 0 à la frontière de biome, 1 au cœur (à RIM cases et plus) ; nb biome de l'autre côté de cette frontière (b au cœur) ;
// v variante (bruit lent, biome_var.variantOf) ; g bosquets (0..1, taches d'une dizaine de cases) ; landAt.pool : mares du marais.
export function landAt(seed, x, y, out = {}, c = 0, lite = false) { // lite : sans la pente (3 fois moins cher) : sondes de settle_land.js
  seed >>>= 0;
  const el = fleuveAt.near(seed, x, y) || (V2 && riverAt.near(seed, x, y)) ? elev : raw; // loin de toute vallée : une seule lecture pour les trois élévations
  const zr = isle(seed, x, y), pv = PV, zf = Math.min(5.49, zr), ex = lite ? -1 : el(seed, x + 1, y, zr, 0, pv).e, ey0 = lite ? -1 : el(seed, x, y + 1, zr, 0, pv).e, g = el(seed, x, y, zr, 0, pv), e = g.e, ey = lite ? e : ey0, vale = el === elev && F.d < F.w + F.v;
  const s = lite ? 0 : cl((Math.abs(ex - e) + Math.abs(ey - e)) * 9);
  const lake = sm(0.3, 0.18, e), w = Math.max(g.bank, lake);
  const forestZ = P.fo, marshZ = P.ma, hi = P.hi; // pays de forêt, pays de marais, hautes terres : profil de la case (lu par elev juste au-dessus)
  const rain = fbm(x + 913, y - 377, 80, seed ^ 0x77e1, 3);
  const m = cl(rain * 0.72 * P.kn + w * 0.32 + forestZ * 0.14 + marshZ * 0.2 - hi * 0.08 + 0.02 + P.an);
  const shade = (ey - e) * 6; // versants nord (y+) plus frais
  const t = cl(0.9 - e * 0.62 - shade + (fbm(x - 640, y + 210, 120, seed ^ 0x3e3, 2) - 0.5) * 0.3 - P.tz);
  Q.seed = seed; Q.x = x; Q.y = y; Q.j = (vnoise(x, y, 4, seed ^ 0x5a5) - 0.5) * 0.08; // lisières dentelées, pas de frontière droite
  Q.s = s; Q.lake = lake; Q.bank = g.bank; Q.rv = g.rv; Q.fo = forestZ; Q.ma = marshZ; Q.bn = Q.bg = NaN; Q.rw = lite ? 1 : g.rw; Q.bs = Q.bl = Q.dry = 0;
  Q.ea = 0.87 + Q.j; Q.eh = 0.76 + Q.j; if (V2) { Q.ea += sm(0.2, 0.34, t) * 0.2; Q.eh -= s * 0.24; } // les névés veulent du froid (rien sur une colline tempérée) ; sous eux, un versant raide est de roche : jamais la neige contre un pré
  if (!lite) { // variante du biome (bruit lent à part) et bosquets ; elle élargit ou resserre aussi la plage
    out.v = fbm(x + 57, y - 311, 110, seed ^ 0x6b1d, 2); out.g = vnoise(x, y, 13, seed ^ 0x960e) * 0.8 + vnoise(x, y, 5, seed ^ 0x3c1) * 0.2;
    if (zf > COAST - 0.32) Q.bs = 0.265 + out.v * 0.075 + Q.j * 0.4; else if (marshZ < 0.3) Q.bl = 0.222 + out.v * 0.03 + Q.j * 0.3;
  }
  const rv = g.rv, gb = g.bank; let b = pick(e, m, t, 0);
  if (!lite && b === BIOME.SHORE && e >= Math.max(0.2, vale ? 0 : Q.bs) && !shoreNear(seed, x, y, zr, pv, vale ? 3 : 6)) { Q.dry = 1; b = pick(e, m, t, 0); } // cuvette, vallon sans eau, haut de la berge du fleuve : pas de grève à sec
  if (!lite) { rim(b, e, m, t); out.k = Q.k; out.nb = Q.nb; }
  let f = fbm(x, y, 22, seed ^ 0x3355, 3) * 0.75 + m * 0.35 - 0.1 + forestZ * 0.2;
  f = cl(f) * (1 - c) * (1 - sm(0.45, 0.9, s) * 0.8) * (1 - sm(0.55, 0.95, gb) * 0.7); // pentes raides et berges : moins d'arbres
  out.e = e; out.m = m; out.t = t; out.s = s; out.w = w; out.rv = rv; out.pv = pv; out.z = pv ? ringOf(zr) : Math.round(zf); out.sea = zr > COAST - 0.05 ? 1 : 0; out.c = c; out.f = f; out.b = b;
  out.ca = P.ca; out.cr = P.cr; out.cs = P.cs; out.cd = P.cd; out.cw = P.cw;
  if (lite && b !== BIOME.MARSH && b !== BIOME.BOG) { out.r = out.st = 0; return out; } // la sonde du tracé ne lit ce bruit que pour les mares
  out.r = vnoise(x, y, 5, seed ^ 0x2468) * 0.6 + vnoise(x, y, 2.5, seed ^ 0x1357) * 0.4;
  out.st = cl((vnoise(x, y, 7, seed ^ 0x57a) - 0.5) * 1.6 + 0.5); // peuplement : les arbres d'un même bosquet se ressemblent (espèce, teinte)
  return out;
}
landAt.gen = (g) => { if (g && g > 1 !== V2) { V2 = g > 1; fleuveOf.forget(); } return V2 ? 2 : 1; };
// Mares du marais et trous d'eau de la tourbière : nappes de 6 à 25 cases avec îlots, plus vastes en roselière, rares sous la saulaie.
landAt.pool = (seed, x, y, s) => {
  if (s.b !== BIOME.MARSH && s.b !== BIOME.BOG) return false;
  const n = vnoise(x, y, 7, (seed ^ 0x9001) >>> 0) * 0.94 + vnoise(x, y, 4, (seed ^ 0x9002) >>> 0) * 0.06;
  return n < (s.b === BIOME.BOG ? 0.37 : 0.29 + (s.v > 0.76 ? 0.08 : s.v < 0.2 ? -0.08 : 0)) * (s.k < 0.25 ? s.k * 4 : 1);
};
