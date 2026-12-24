// www/src/fish_stock.js — Les poissons sont comptés (pur, headless). Chaque maille d'eau de 16 x 16 cases a sa population : une
// rivière en porte moins qu'un lac ou la mer. La ligne du héros, la nasse, les pêcheurs du port y prennent de vrais poissons ;
// l'eau trop pêchée ne mord plus, et se repeuple d'elle-même (croissance logistique, lente l'hiver sous la glace).
// État sauvegardé : s.w.fs = { maille: [poissons, capacité] } pour les seules mailles entamées (absentes = pleines).
import { getCell } from './grid.js';
import { worldOf } from './climate.js';

export const FISH = Object.freeze({ RIVER: 10, STILL: 22, GROW: 0.3, COLD: 0.1, SEED: 0.4 });
const key = (x, y) => ((x >> 4) + 1024) * 2048 + ((y >> 4) + 1024);
const stock = (s) => { const W = worldOf(s); return W.fs || (W.fs = {}); };

// Poissons que peut porter l'eau de cette case : eau vive (bits 17-19 = 1) ou eau calme.
export function fishCap(s, x, y) { const v = getCell(s.grid, x, y); return (v >> 17) & 7 ? FISH.RIVER : FISH.STILL; }
// Poissons présents dans la maille de (x, y).
export function fishAt(s, x, y) { const f = s.w && s.w.fs && s.w.fs[key(x, y)]; return f === undefined ? fishCap(s, x, y) : f[0]; }
// Part de la population (0..1) : la chance de touche s'y règle.
export function fishOdds(s, x, y) { const f = s.w && s.w.fs && s.w.fs[key(x, y)]; return (f === undefined ? 1 : f[0] / f[1]) * (fishCap.clear ? fishCap.clear(s, x, y) : 1); } // clear : fleuve souillé (artery_river.js)

// Prend jusqu'à n poissons à la maille ; rend le nombre pris (entier).
export function takeFish(s, x, y, n = 1) {
  const m = stock(s), k = key(x, y), e = m[k] || [fishCap(s, x, y), fishCap(s, x, y)], q = Math.max(0, Math.min(Math.floor(e[0] * (fishCap.clear ? fishCap.clear(s, x, y) : 1)), n | 0));
  e[0] = Math.round((e[0] - q) * 10) / 10; m[k] = e; return q;
}
// Une case d'eau de la maille de (x, y) (une case sur deux sondée : les rivières sont étroites), ou -1.
function waterIn(s, x, y) { const ox = (x >> 4) << 4, oy = (y >> 4) << 4; for (let j = 0; j < 64; j++) { const cx = ox + (j & 7) * 2 + ((j >> 3) & 1), cy = oy + (j >> 3) * 2; if ((getCell(s.grid, cx, cy) & 15) === 4) return j; } return -1; }
// Pêche d'un port : les barques vont plus loin, sur 5 x 5 mailles autour du bassin (celles qui ont de l'eau) ; rend le nombre pris.
takeFish.bulk = (s, x, y, n) => {
  let got = 0;
  for (let dy = -2; dy <= 2 && got < n; dy++) for (let dx = -2; dx <= 2 && got < n; dx++) {
    const tx = x + dx * 16, ty = y + dy * 16, j = waterIn(s, tx, ty); if (j < 0) continue;
    got += takeFish(s, ((tx >> 4) << 4) + (j & 7) * 2 + ((j >> 3) & 1), ((ty >> 4) << 4) + (j >> 3) * 2, Math.min(3, n - got));
  }
  return got;
};

// Un jour : chaque maille entamée se repeuple ; pleine, elle sort du registre. Rend le nombre de mailles encore entamées.
export function stepFishDay(s) {
  const m = stock(s), r = s.season === 1 ? FISH.COLD : FISH.GROW; let c = 0;
  for (const k in m) {
    const [f, cap] = m[k], nf = f + r * f * (1 - f / cap) + FISH.SEED; // les alevins d'amont repeuplent même une mare vidée
    if (nf >= cap - 0.05) delete m[k]; else { m[k][0] = Math.round(nf * 10) / 10; c++; }
  }
  return c;
}
