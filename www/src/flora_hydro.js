// www/src/flora_hydro.js — Végétation nourrie par l'eau (pack v22.2, CORE pur : 0 Three, 0 DOM, 0 aléa).
// hydroAt(s, x, y) : humidité du sol 0..1 d'une case (elem_water.moistureAt : eau proche, creux, biome), gardée en mémoire un
// jour de jeu — le calcul coûte ~20 µs par case, 27 ms pour une fenêtre de 36×36 si rien n'est retenu. Sans monde : rend -1.
// hydroLook(h, out) : palette d'hydratation du pack (flora_hydration_palette.json, 5 paliers du sec au luxuriant) : teinte de
// l'herbe, du feuillage et des roseaux (hex sRGB, couleur finale à l'écran), hauteur, densité, rugosité. Rien n'est sauvegardé.
import { moistureAt } from './elem_water.js';

export const HYDRO = Object.freeze({
  stops: [0, 0.25, 0.5, 0.75, 1],
  grass: [0x7a6a49, 0x66623d, 0x4c5933, 0x3a502b, 0x2e4824],
  leaf: [0x5e5339, 0x4e5234, 0x3d4d2c, 0x2f4625, 0x263f21],
  reed: [0x6b5f42, 0x5d5a3b, 0x4b5735, 0x3e522e, 0x344b29],
  height: [0.68, 0.82, 1, 1.18, 1.32], density: [0.55, 0.78, 1, 1.22, 1.38], rough: [0.92, 0.86, 0.78, 0.66, 0.56],
  cap: 8192 // cases retenues : 6 fenêtres de 36×36
});

const C = { grid: null, day: -1, m: new Map() };
const key = (x, y) => ((x + 16384) << 15) | ((y + 16384) & 32767);

export function hydroAt(s, x, y) {
  if (!s || !s.grid) return -1;
  const d = s.day | 0;
  if (C.grid !== s.grid || C.day !== d || C.m.size >= HYDRO.cap) { C.grid = s.grid; C.day = d; C.m.clear(); }
  const k = key(x, y); let v = C.m.get(k);
  if (v === undefined) { v = moistureAt(s, x, y); C.m.set(k, v); }
  return v;
}
hydroAt.clear = () => { C.grid = null; C.m.clear(); };
hydroAt.size = () => C.m.size;

const mix = (T, i, t) => T[i] + (T[i + 1] - T[i]) * t;
const mixHex = (T, i, t) => {
  const a = T[i], b = T[i + 1];
  const r = ((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t, g = ((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t, bl = (a & 255) + ((b & 255) - (a & 255)) * t;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
};

// out : { h, grass, leaf, reed (hex), hk (hauteur), dk (densité), ro (rugosité), w (écart au sol moyen, 0 au palier 0,5 et 1 aux bouts) }
export function hydroLook(h, out = {}) {
  const v = h < 0 ? 0 : h > 1 ? 1 : +h || 0, f = Math.min(3.9999, v * 4), i = f | 0, t = f - i;
  out.h = v; out.grass = mixHex(HYDRO.grass, i, t); out.leaf = mixHex(HYDRO.leaf, i, t); out.reed = mixHex(HYDRO.reed, i, t);
  out.hk = mix(HYDRO.height, i, t); out.dk = mix(HYDRO.density, i, t); out.ro = mix(HYDRO.rough, i, t); out.w = Math.abs(v - 0.5) * 2;
  return out;
}
