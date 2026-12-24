// www/src/zone_air.js — L'air de chaque pays (pur, 0 DOM/Three) : teinte et épaisseur de la brume, lumière du soleil, ce qui flotte. Une ligne par
// variante (zone_canon.js : 3 par zone) et une par anneau de l'île PvP : on lit le pays au premier regard, à toute heure — la teinte donne la couleur,
// l'heure garde sa clarté. Lu par gfx_lighting.js et gfx_atmos.js.
//   airOf(seed, z, pv) -> { tint, w, l, fog, sun, d, g, mist, rays }
//   tint : couleur de la brume ; w : sa part (0..1) face à celle de l'heure ; l : clarté (1 : celle de l'heure) ; fog : densité ; sun : teinte du soleil
//   d : [couleur, taille, chute m/s, tourbillon, densité, 0 rond | 1 feuille]   g : [lueur, taille, montée, densité jour, densité nuit]   mist : nappes au sol   rays : puits de lumière
import { variantOf } from './zone_canon.js';

const A = (tint, w, l, fog, sun, d, g, mist, rays) => Object.freeze({ tint, w, l, fog, sun, d: Object.freeze(d), g: Object.freeze(g), mist, rays });
export const AIR_LOOK = Object.freeze([null, [
  A(0x9db2a8, 0.35, 1, 0.016, 0xe6e8f0, [0xd8cdb4, 0.13, 0.12, 0.6, 0.55, 0], [0xffd27a, 0.42, 0.12, 0, 0.55], 0.35, 0.8), // Vallée Fluviale : pollen, lucioles
  A(0xc2ad84, 0.6, 1.08, 0.013, 0xffe4b8, [0xe6cf94, 0.12, 0.1, 1, 0.5, 0], [0xffc65a, 0.4, 0.14, 0, 0.45], 0.12, 1), // Bourg de Colline : air sec, paille au vent
  A(0x94b4c8, 0.84, 1.2, 0.027, 0xbcd4f0, [0xe6f0f6, 0.1, 0.05, 0.9, 0.7, 0], [0xd8ecff, 0.3, 0.05, 0, 0.25], 1.15, 0.3), // Port de Brume : embruns, nappes de mer
], [
  A(0x7f9678, 0.55, 0.92, 0.021, 0xe0d2aa, [0xb07a3a, 0.5, 0.55, 1.4, 0.5, 1], [0xffc070, 0.36, 0.1, 0, 0.3], 0.5, 0.7), // Forêt de Pins : aiguilles, ombre verte
  A(0xcabd86, 0.65, 1.1, 0.014, 0xffe9ae, [0xf0dc92, 0.16, 0.06, 1.2, 0.7, 0], [0xffe08a, 0.4, 0.1, 0, 0.6], 0.2, 1), // Plaines de Bocage : graines, blondeur des champs
  A(0xb98f6a, 0.65, 0.98, 0.016, 0xffcf98, [0xc9a57a, 0.11, 0.18, 1.9, 0.75, 0], [0xffb060, 0.34, 0.1, 0, 0.2], 0.1, 0.8), // Coteaux Rocailleux : poussière d'ocre
], [
  A(0x7da05e, 0.82, 0.95, 0.029, 0xb6d098, [0xa8c88a, 0.12, -0.05, 0.4, 0.7, 0], [0x9ef07a, 0.4, 0.06, 0.4, 0.85], 1.15, 0.35), // Marais Brumeux : brume verte, feux follets
  A(0xab9c92, 0.72, 1.04, 0.018, 0xead8c6, [0xd0bca2, 0.1, 0.28, 3.4, 0.95, 0], [0xffd0a0, 0.3, 0.05, 0, 0.1], 0.08, 0.6), // Gorges Venteuses : le vent charrie le sable
  A(0x3c6650, 0.85, 0.72, 0.031, 0xf0d28a, [0x86a040, 0.46, 0.4, 0.9, 0.6, 1], [0xc8ff8a, 0.4, 0.08, 0.2, 0.9], 0.75, 1.2), // Forêt Millénaire : pénombre, feuilles, rais de soleil
], [
  A(0x5f9c9c, 0.82, 0.95, 0.029, 0xa6d2d0, [0xbfe0de, 0.1, 0.02, 0.5, 0.65, 0], [0x70f0dc, 0.42, 0.05, 0.3, 0.8], 1.2, 0.4), // Citadelle Engloutie : vapeur d'eau morte
  A(0x92725a, 0.7, 0.84, 0.023, 0xdaa678, [0x6a6460, 0.14, 0.25, 0.8, 0.7, 0], [0xff7a2a, 0.4, 0.9, 0.35, 0.6], 0.45, 0.6), // Mines Effondrées : charbon, étincelles
  A(0xa79bb0, 0.72, 0.9, 0.024, 0xd0c6de, [0xd8d0c0, 0.11, 0.04, 0.35, 0.8, 0], [0xb9a2ff, 0.38, 0.05, 0.12, 0.7], 0.7, 0.7), // Catacombes Royales : poussière d'os, lueurs pâles
], [
  A(0xb9582e, 0.84, 0.82, 0.025, 0xffa670, [0x544a46, 0.18, 0.35, 1, 0.95, 0], [0xff6a1e, 0.44, 1.1, 0.8, 0.95], 0.35, 0.5), // Caldeira Volcanique : braise et cendre
  A(0xdceaf6, 0.88, 1.32, 0.025, 0xdcecff, [0xf4faff, 0.13, 0.6, 2.4, 0.95, 0], [0xcfe6ff, 0.26, 0.05, 0.15, 0.2], 0.85, 0.6), // Pics Glaciaires : blanc, froid, poudrerie
  A(0x765ca8, 0.82, 0.82, 0.022, 0xccbaf6, [0x7a7088, 0.13, 0.3, 1.8, 0.75, 0], [0xb48cff, 0.34, 0.6, 0.45, 0.85], 0.5, 0.35), // Terres Foudroyées : violet d'orage, étincelles
]]);
export const RING_LOOK = Object.freeze([null, // l'île PvP, du rivage (1) à la citadelle (5)
  A(0x98a4a2, 0.9, 1, 0.034, 0xb2c0be, [0xe8eef0, 0.1, 0.03, 0.6, 0.6, 0], [0xdfe8ea, 0.3, 0.04, 0.1, 0.25], 1.4, 0.15), // Rivage des Brumes
  A(0x9a8494, 0.7, 0.97, 0.014, 0xf0d8c4, [0xb8a0a8, 0.12, 0.1, 2.2, 0.6, 0], [0xffc860, 0.32, 0.1, 0, 0.2], 0.1, 0.7), // Lande Rase : bruyère et vent
  A(0x2a4c64, 0.85, 0.66, 0.034, 0x9cc4cc, [0x5a7a4a, 0.44, 0.35, 0.7, 0.55, 1], [0x6adfb0, 0.4, 0.06, 0.25, 0.85], 0.9, 0.9), // Bois Profond
  A(0x7f8fb4, 0.78, 1.06, 0.018, 0xccd8f8, [0xb8c2d4, 0.1, 0.25, 2.8, 0.7, 0], [0xbcd0ff, 0.26, 0.05, 0, 0.15], 0.3, 0.6), // Chaos des Crêtes
  A(0x7c3230, 0.84, 0.62, 0.026, 0xd68a76, [0x3c3436, 0.19, 0.3, 1.2, 1, 0], [0xff4a2a, 0.42, 0.9, 0.55, 0.9], 0.6, 0.3), // Plateau des Cendres
]);
export function airOf(seed, z, pv = 0) { const k = Math.max(1, Math.min(5, z | 0)); return pv ? RING_LOOK[k] : AIR_LOOK[k][variantOf(seed >>> 0, k)]; }
