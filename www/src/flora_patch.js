// www/src/flora_patch.js — Taches de fleurs et nappes d'herbe haute (pur) : des bruits lents et indépendants disent où le pays fleurit,
// de quelle espèce, et où l'herbe monte, au lieu d'un tirage égal case par case (Minecraft : une tache = une espèce qui domine, une
// seconde s'y mêle au bord ; hautes herbes en nappes ; Tiny Glade : jamais de cercle parfait).
// meadowPatch(seed, x, y, out) -> out.fl densité de fleurs 0..1 (cœur d'une tache = 1, entre les taches = 0 ; taches de 6 à 20 cases),
//   out.hue espèce dominante (0..4, rang dans la palette du biome) et out.hue2, out.mix (0..0.5) sa voisine et sa part au bord,
//   out.tall nappe de hautes herbes 0..1, out.dn touffes en plus ou en moins (réel, -1..1 : l'arrondi se tire au sort case par case).
// meadowPatch.species(biome, hue) : [teinte, hauteur, taille] ; .rate(biome, saison) : ce que le biome fleurit ;
// .thicket / .bank / .lily : bruits des fourrés (échelle 9), des bouquets de rive (6) et des colonies de nénuphars (5), 0..1.
import { vnoise } from './land.js';
import { hash2D } from './state.js';

const G = 15; // une tache possible par maille de 15 cases, son centre tiré n'importe où dans la maille
const sm = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const N9 = 9, P = new Float64Array(N9 * 8); let pgx = 1e9, pgy = 1e9, ps = -1; // les 9 mailles autour de la case en cours : [cx, cy, 1/rayon, cos, sin, allongement, espèce, présente]

function around(seed, gx, gy) { // la fenêtre se balaie par rangées : ces 9 taches servent 15 cases de suite
  if (gx === pgx && gy === pgy && seed === ps) return; pgx = gx; pgy = gy; ps = seed;
  for (let i = 0; i < N9; i++) {
    const tx = gx + (i % 3) - 1, ty = gy + ((i / 3) | 0) - 1, h = hash2D(tx, ty, seed ^ 0xf10e) >>> 0, g = hash2D(tx, ty, seed ^ 0x3c1d) >>> 0, o = i * 8, u = (g & 1023) / 1023, a = ((g >>> 10) & 1023) / 163;
    P[o] = (tx + (h & 1023) / 1024) * G; P[o + 1] = (ty + ((h >>> 10) & 1023) / 1024) * G; // centre
    P[o + 2] = 1 / (3.4 + u * u * 6.6); P[o + 3] = Math.cos(a); P[o + 4] = Math.sin(a); P[o + 5] = 1 + ((g >>> 20) & 255) / 320; // 7 à 20 cases de long, allongées de 1 à 1,8
    P[o + 6] = (h >>> 20) % 5; P[o + 7] = ((h >>> 24) & 255) < 158 ? 1 : 0; // 6 mailles sur 10 fleurissent
  }
}

export function meadowPatch(seed, x, y, out = {}) {
  seed >>>= 0; around(seed, Math.floor(x / G), Math.floor(y / G));
  const w = (vnoise(x, y, 4.5, seed ^ 0x77a1) - 0.5) * 0.8; let d1 = 9, d2 = 9, h1 = 0, h2 = 0, dn = 9, hn = 0;
  for (let o = 0; o < N9 * 8; o += 8) {
    const dx = x - P[o], dy = y - P[o + 1], u = dx * P[o + 3] + dy * P[o + 4], v = (dy * P[o + 3] - dx * P[o + 4]) * P[o + 5], d = Math.sqrt(u * u + v * v) * P[o + 2] + w;
    if (d < dn) { dn = d; hn = P[o + 6]; }
    if (!P[o + 7]) continue;
    if (d < d1) { d2 = d1; h2 = h1; d1 = d; h1 = P[o + 6]; } else if (d < d2) { d2 = d; h2 = P[o + 6]; }
  }
  const fl = sm(1, 0.5, d1), f2 = sm(1, 0.5, d2);
  out.fl = fl; out.hue = fl > 0 ? h1 : hn; // hors des taches : l'espèce de la tache la plus proche (fleurs isolées, bords de chemin)
  if (f2 > 0 && h2 !== h1) { out.hue2 = h2; out.mix = 0.5 * f2 / Math.max(fl, f2); } else { out.hue2 = (out.hue + 2) % 5; out.mix = fl > 0 ? 0.22 * (1 - fl) : 0; } // deux taches se touchent : elles se mêlent ; sinon une compagne au bord
  const t = vnoise(x, y, 11, seed ^ 0x2b85) * 0.68 + vnoise(x, y, 4, seed ^ 0x61c3) * 0.32;
  out.tall = sm(0.53, 0.72, t) * (1 - 0.6 * fl); // les fleurs restent visibles : l'herbe haute s'écarte d'elles
  out.dn = Math.max(-1, Math.min(1, (vnoise(x, y, 7, seed ^ 0x9d17) - 0.5) * 2.4)) + out.tall * 0.4;
  return out;
}

// Espèces : [teinte, hauteur, taille] ; chaque biome a sa palette de 5 rangs (une espèce peut y revenir : elle domine).
const SPEC = [[0xd8c060, 0.85, 1.05], [0xe8e4d8, 1.05, 1], [0x9a6ab8, 1.3, 0.95], [0xc05040, 1.15, 1.1], [0x7a90d0, 1.1, 0.95], [0xa8659c, 0.6, 1.25], [0xd68aa6, 0.95, 1], [0xd6a83a, 1.45, 1.1]]; // bouton d'or, marguerite, sauge, coquelicot, bleuet, bruyère, silène, genêt
const PAL = [[0, 1, 2, 3, 4], [1, 5, 1, 4, 5], [1, 4, 1, 4, 6], [6, 0, 6, 0, 1], [4, 0, 1, 6, 4], [5, 5, 7, 5, 5], [1, 0, 4, 1, 6], [6, 1, 6, 1, 6], [1, 1, 1, 1, 1], [6, 1, 6, 0, 6]]; // par biome (land.LAND)
const RATE = [1, 0.3, 0, 0.12, 0.12, 0.85, 0.85, 0, 0, 0.1]; // floraison du biome : prairie 1, lande et boulaie presque autant, forêt profonde seulement au printemps
meadowPatch.species = (bi, hue) => SPEC[(PAL[bi] || PAL[0])[hue % 5]];
meadowPatch.SPEC = SPEC;
meadowPatch.rate = (bi, fs) => (bi === 2 ? (fs === 0 ? 0.22 : 0) : RATE[bi] || 0);
meadowPatch.pick = (p, u) => (u < p.mix ? p.hue2 : p.hue); // espèce d'une fleur de la tache p, tirage u
meadowPatch.thicket = (seed, x, y) => vnoise(x, y, 9, seed ^ 0x4e2f) * 0.75 + vnoise(x, y, 3.5, seed ^ 0x18b9) * 0.25;
meadowPatch.bank = (seed, x, y) => vnoise(x, y, 6, seed ^ 0x35d1);
meadowPatch.lily = (seed, x, y) => vnoise(x, y, 5, seed ^ 0x6ac7);
