// www/src/gfx_flora_wild.js — Végétation vraie pour gfx_flora, rien n'y pousse par hasard :
// - reconquête (wild.js) : autour de ce que les hommes entretiennent, pousses, herbes moyennes, ronces et jeunes plants, puis fourré
//   serré avant le milieu naturel ; un lieu qui se vide voit ces stades gagner ses rues ;
// - lisières : manteau de buissons et de jeunes arbres là où la forêt cède à l'ouvert ; sous-bois : troncs couchés, champignons ;
// - fourrés : îlots de buissons et de jeunes arbres ourlés de fougères dans la prairie, la boulaie et la lande (second bruit, échelle 9) ;
// - ripisylve : galerie de jeunes saules, de buissons et d'herbes grasses le long des rivières et des rives, en bouquets ;
// - variantes du biome (biome_var.js) : sol de fougères, vieille futaie, taillis, roselière, aulnaie, pierrier ;
// - rives : roseaux dans l'eau peu profonde (plus serrés dans l'eau calme), nénuphars en colonies sur les lacs, étangs et mares.
// F = { put, putAbs } vient de gfx_flora (pas d'import croisé) : put pose sur le sol, putAbs à une hauteur donnée (surface de l'eau).
import * as THREE from '../vendor/three.module.min.js';
import { BIOME, treeChance } from './biome.js';
import { hydroAt } from './flora_hydro.js';
import { meadowPatch } from './flora_patch.js';
import { VAR, variantOf } from './biome_var.js';

const _c = new THREE.Color(), _w = new THREE.Color(1, 1, 1);
const hc = (x, y, k) => { let h = (x * 374761393 + y * 668265263 + k * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const PINE = ['pine', 'pine2', 'pine3'], OAK = ['oak1', 'oak2', 'oak3'], BUSH = ['bush1', 'bush2', 'bush3'];
const KF = { birch: 0.8, willow: 0.72, oak1: 0.72, oak2: 0.72, oak3: 0.72 }; // espèces à cartes (6,3 m) ramenées vers le sapin
// Par stade 0..4 : part des cases à jeune plant, taille du plant, part à buisson/ronce, taille du buisson, hauteur et nombre d'herbes.
const SAP = [0, 0.06, 0.09, 0.15, 0.32], SAPK = [0, 0.09, 0.16, 0.27, 0.46], BUS = [0, 0, 0.07, 0.24, 0.52], BUSK = [0, 0, 0.45, 0.65, 0.85];
export const GRASS_H = [0.45, 0.65, 0.95, 1.35, 1.15, 1], GRASS_N = [0, 0, 1, 1, -1, 0];

// Jeune arbre (rendu seul, la case reste praticable) : l'espèce pionnière du milieu.
export function saplingOf(b, h) {
  const bi = b.b;
  if (b.w > 0.55 || bi === BIOME.MARSH || bi === BIOME.BOG || bi === BIOME.SHORE) return h < 0.7 ? 'willow' : 'birch';
  if (bi === BIOME.PINEWOOD || bi === BIOME.HIGHLAND || b.t < 0.4) return h < 0.75 ? PINE[(h * 12) % 3 | 0] : 'birch';
  if (bi === BIOME.DEEPWOOD) return h < 0.5 ? OAK[(h * 6) | 0] : h < 0.8 ? PINE[(h * 9) % 3 | 0] : 'birch';
  if (bi === BIOME.HEATH) return h < 0.6 ? 'birch' : PINE[(h * 7) % 3 | 0];
  return h < 0.55 ? 'birch' : OAK[(h * 9) % 3 | 0];
}
function sapling(F, ctx, x, y, gy, b, k, sc, jx, jz) {
  const lf = saplingOf(b, hc(x, y, k + 7)), s = sc * (KF[lf] || 1), g = 0.85 + hc(x, y, k + 9) * 0.25;
  F.put(ctx, lf, x, y, gy, k, s, s * (0.9 + hc(x, y, k + 8) * 0.35), s, jx, jz, _c.setRGB(g, g * 1.04, g * 0.92));
}

// Case praticable (herbe, terre) au stade st < 5 : jeunes plants, ronces, buissons, ourlet d'orties et de fougères, selon ce que le
// milieu peut porter (humidité, potentiel forestier) ; lande et hautes terres : genêts (branchages) plutôt que buissons.
export function wildFlora(F, ctx, x, y, gy, b, st, cover) {
  const bi = b.b; if (st <= 0 || bi === BIOME.ALPINE) return;
  const pot = treeChance(b), rich = Math.min(1, 0.3 + b.m * 0.8 + pot), open = bi === BIOME.HEATH || bi === BIOME.HIGHLAND || bi === BIOME.SHORE;
  const h1 = hc(x, y, 51), h2 = hc(x, y, 52), h3 = hc(x, y, 53), jx = (h2 - 0.5) * 1.2, jz = (h3 - 0.5) * 1.2;
  if (h1 < SAP[st] * rich) sapling(F, ctx, x, y, gy, b, 41, SAPK[st] * (0.8 + h2 * 0.5), jx, jz);
  if (h2 < BUS[st] * rich && cover !== 1) {
    const k = BUSK[st] * (0.8 + h1 * 0.4), d = st >= 3 ? 0.78 : 0.92; // ronces : feuillage plus sombre, port bas et large
    if (open) F.put(ctx, 'brush', x, y, gy, 42, k * 1.1, k * 0.9, k * 1.1, -jz, jx, _w);
    else F.put(ctx, BUSH[(h3 * 3) | 0], x, y, gy, 42, k * 1.15, k * (st === 3 ? 0.7 : 1), k * 1.15, -jz, jx, _c.setRGB(d * 0.92, d, d * 0.82));
    if (st === 4 && h3 < 0.45 * rich && !open) F.put(ctx, BUSH[(h1 * 3) | 0], x, y, gy, 45, k * 0.9, k, k * 0.9, jz * 0.8, -jx * 0.8, _c.setRGB(0.8, 0.86, 0.74)); // fourré serré
  }
  if (st >= 2 && h3 > (st >= 3 ? 0.62 : 0.86) && !open) F.put(ctx, 'fern', x, y, gy, 44, 0.45 + h1 * 0.3, 0.8 + h2 * 0.6 + st * 0.1, 0.45 + h1 * 0.3, jz, -jx, _c.setRGB(0.78, 0.98, 0.62)); // orties, fougère d'ourlet
}

// Route ou dalle d'un lieu délaissé (stade dynamique ≥ 1) : herbes entre les pierres, puis touffes, puis buissons.
export function roadWeeds(F, ctx, x, y, gy, b, st) {
  for (let i = 0; i < Math.min(3, st); i++) {
    const a = hc(x, y, 81 + i), c = hc(x, y, 85 + i), s = 0.35 + st * 0.12 + a * 0.2;
    F.put(ctx, c < 0.5 ? 'grass1' : 'grass2', x, y, gy, 81 + i, s, s * (0.6 + st * 0.12), s, (a - 0.5) * 1.7, (c - 0.5) * 1.7, _c.setRGB(0.62, 0.68, 0.38));
  }
  if (st >= 3 && hc(x, y, 89) < (st - 2) * 0.12) F.put(ctx, BUSH[(hc(x, y, 90) * 3) | 0], x, y, gy, 89, 0.55, 0.5 + st * 0.06, 0.55, 0.3, -0.2, _c.setRGB(0.8, 0.86, 0.72));
  if (st >= 4 && hc(x, y, 91) < 0.1) sapling(F, ctx, x, y, gy, b, 92, 0.22, -0.2, 0.3);
}

// Milieu naturel (stade 5), case sans arbre : lisière et sous-bois. Rend le nombre de touffes d'herbe à retirer (ombre du couvert).
export function naturalFlora(F, ctx, x, y, gy, b, cover) {
  const seed = ctx && ctx.state ? ctx.state.seed : 0, va = variantOf(b), ve = va ? variantOf.edge(b) : 0, less = cover === 0 && b.b !== BIOME.ALPINE ? understory(F, ctx, x, y, gy, b, seed, va, ve) : 0;
  const hy = hydroAt(ctx && ctx.state, x, y), mW = hy < 0 ? Math.max(b.m || 0, b.w || 0) : hy; // humidité du sol (flora_hydro.js, eau proche) ; sans monde : celle du biome
  if (mW > 0.58 && cover === 0 && b.b !== BIOME.ALPINE && hc(x, y, 69) < (mW - 0.45) * 0.85) F.put(ctx, 'fern', x, y, gy, 69, 0.7 + mW * 0.5, 0.85 + mW * 0.65, 0.7 + mW * 0.5, (hc(x, y, 70) - 0.5) * 1.1, (hc(x, y, 68) - 0.5) * 1.1, _c.setRGB(0.68, 0.96, 0.56));
  if (mW > 0.66 && cover === 0 && b.b !== BIOME.ALPINE && hc(x, y, 93) < (mW - 0.56) * 0.7) { const s = 0.85 + hc(x, y, 94) * 0.5; F.put(ctx, 'tuft', x, y, gy - 0.03, 93, s, s * (0.8 + mW * 0.35), s, (hc(x, y, 95) - 0.5) * 1.3, (hc(x, y, 96) - 0.5) * 1.3, _c.setRGB(0.82, 0.88, 0.74)); } // touffe luxuriante des sols mouillés (v22.2)
  const pot = treeChance(b), bi = b.b, h1 = hc(x, y, 61), h2 = hc(x, y, 62), h3 = hc(x, y, 63), jx = (h2 - 0.5) * 1.1, jz = (h3 - 0.5) * 1.1;
  if (pot > 0.07 && pot < 0.34 && cover === 0 && bi !== BIOME.ALPINE) { // manteau de la lisière : buissons, puis jeunes arbres qui avancent sur l'ouvert
    const e = 1 - Math.abs(pot - 0.2) / 0.14;
    if (h1 < e * 0.2) F.put(ctx, BUSH[(h3 * 3) | 0], x, y, gy, 64, 0.75 + h2 * 0.4, 0.7 + h3 * 0.45, 0.75 + h2 * 0.4, jx, jz, _c.setRGB(0.88, 0.94, 0.82));
    else if (h1 < e * 0.27) sapling(F, ctx, x, y, gy, b, 65, 0.3 + h2 * 0.25, jx, jz);
  }
  const dead = (va === VAR.OLD ? 1 + ve : 1) * (pot < 0.2 ? 0 : bi === BIOME.DEEPWOOD ? 0.04 : bi === BIOME.BOG || bi === BIOME.MARSH ? 0.035 : bi === BIOME.PINEWOOD ? 0.028 : bi === BIOME.BIRCH ? 0.02 : 0.012);
  if (h2 < dead) { // tronc couché, moussu là où l'air est humide ; champignons dessus une fois sur deux
    const s = 0.75 + h3 * 0.45, m = b.m > 0.55 ? 0.82 : 0.95;
    F.put(ctx, 'log', x, y, gy - 0.06, 66, s, s * (0.85 + h1 * 0.3), s, jx * 0.4, jz * 0.4, _c.setRGB(m * 0.92, m, m * 0.86));
    if (h3 < 0.5 && b.m > 0.35) F.put(ctx, 'mush', x, y, gy, 67, 0.8 + h1 * 0.5, 0.8 + h2 * 0.5, 0.8 + h1 * 0.5, -jz * 0.6, jx * 0.6, _w);
  } else if (pot > 0.22 && b.m > 0.5 && h2 > (ctx.grid && ctx.grid.fs === 2 ? 0.95 : 0.982)) F.put(ctx, 'mush', x, y, gy, 68, 0.7 + h3 * 0.6, 0.7 + h1 * 0.6, 0.7 + h3 * 0.6, jx, jz, _w); // ronds de sorcière épars
  return Math.max(less, pot > 0.4 ? 2 : pot > 0.28 ? 1 : 0);
}

// Étage bas en bouquets : galerie des rives, fourrés du pays ouvert, tapis propres à la variante. Rend l'herbe à retirer sous eux.
function understory(F, ctx, x, y, gy, b, seed, va, ve) {
  const bi = b.b, h1 = hc(x, y, 251), h2 = hc(x, y, 252), h3 = hc(x, y, 253), jx = (h2 - 0.5) * 1.3, jz = (h3 - 0.5) * 1.3;
  const bush = (k, s, g) => F.put(ctx, BUSH[(hc(x, y, k + 9) * 3) | 0], x, y, gy, k, s, s * (0.8 + h3 * 0.35), s, jx, jz, _c.setRGB(0.84 * g, 0.94 * g, 0.78 * g));
  const fern = (k, s) => F.put(ctx, 'fern', x, y, gy, k, s, s * (1.3 + h2 * 0.5), s, jz, jx, _c.setRGB(0.72, 0.95, 0.6));
  if (b.w > 0.6 && !b.rv && b.e > 0.2 && bi !== BIOME.SHORE) { // rive : des bouquets, jamais un ruban continu
    const q = (meadowPatch.bank(seed, x, y) - 0.42) * 3 * Math.min(1, (b.w - 0.55) * 3);
    if (q > 0) {
      if (h1 < 0.17 * q) { sapling(F, ctx, x, y, gy, b, 260, 0.24 + h2 * 0.1, jx, jz); return 1; } // plants bas (moins de 0,35 : pas de bosse sur un gué)
      if (h1 < 0.42 * q) { bush(262, 0.6 + h2 * 0.5, 0.95); return 1; }
      if (h1 < 0.8 * q) F.put(ctx, h3 < 0.5 ? 'tuft' : 'reedbank', x, y, gy - 0.02, 264, 0.8 + h2 * 0.4, 0.8 + h3 * 0.5, 0.8 + h2 * 0.4, jz, jx, _c.setRGB(0.84, 0.9, 0.74));
      return 0;
    }
  }
  if (va === VAR.FERNS && h1 < 0.62 * ve) { fern(266, 0.6 + h3 * 0.4); return 1; } // clairière de fougères sous les bouleaux
  if (va === VAR.OLD && h1 < 0.3 * ve) { fern(266, 0.5 + h3 * 0.35); return 1; } // vieille futaie : sous-bois clair
  if (va === VAR.THICKET && h1 < 0.3 * ve) { bush(268, 0.7 + h2 * 0.4, 0.82); return 1; }
  if (va === VAR.REEDS && h1 < 0.4 * ve) { F.put(ctx, h3 < 0.5 ? 'reedbank' : 'reeds', x, y, gy, 270, 0.85 + h2 * 0.4, 0.95 + h3 * 0.5, 0.85 + h2 * 0.4, jx, jz, _w); return 1; }
  if (va === VAR.SCREE && h1 < 0.3 * ve) { F.put(ctx, 'pebble', x, y, gy, 272, 0.9 + h2 * 0.9, 1, 0.9 + h3 * 0.9, jx, jz, _w); return 1; }
  if (bi !== BIOME.MEADOW && bi !== BIOME.BIRCH && bi !== BIOME.HEATH) return 0;
  const t = va === VAR.FLOWERS || va === VAR.SCREE ? 0 : meadowPatch.thicket(seed, x, y); // îlots de broussaille : le cœur se ferme, l'ourlet porte des fougères
  if (t > 0.69) {
    if (h1 < 0.44) { if (bi === BIOME.HEATH) F.put(ctx, 'brush', x, y, gy, 274, 0.8 + h2 * 0.5, 0.8 + h3 * 0.4, 0.8 + h2 * 0.5, jx, jz, _w); else bush(274, 0.62 + h2 * 0.5, 0.9 + h3 * 0.12); return 1; }
    if (h1 < 0.55) { sapling(F, ctx, x, y, gy, b, 276, 0.24 + h3 * 0.2, jx, jz); return 1; }
  } else if (t > 0.63 && h1 < 0.3 && bi !== BIOME.HEATH) fern(278, 0.42 + h2 * 0.25);
  return 0;
}

// Case d'eau (niveau wl, fond gl) : roseaux enracinés au fond qui sortent de l'eau près des rives ; nénuphars en colonies sur
// l'eau calme (ni rivière, ni mer), entre 0,25 et 1,4 m de fond ; quelques fleurs blanches ou roses posées dessus.
export function waterFlora(F, ctx, x, y, b, wl, gl) {
  const depth = wl - gl; if (!(depth > 0) || b.sea) return;
  const still = !b.rv, h1 = hc(x, y, 71), h2 = hc(x, y, 72), h3 = hc(x, y, 73);
  if (depth < 0.6 && h1 < (still ? 0.5 : 0.34) * (1 - depth / 0.65)) {
    const up = 0.75 + depth * 1.1;
    F.put(ctx, h3 < 0.5 ? 'reedbank' : 'reeds', x, y, gl, 74, 0.8 + h2 * 0.5, up * (0.9 + h3 * 0.5), 0.8 + h2 * 0.5, (h2 - 0.5) * 1.2, (h3 - 0.5) * 1.2, _c.setRGB(0.86, 0.92, 0.7)); // joncs à massettes (v22.2) mêlés aux roseaux
  }
  if (!still || depth < 0.25 || depth > 1.4 || meadowPatch.lily(ctx.state ? ctx.state.seed : 0, x, y) < 0.56) return; // colonies aux bords fondus, pas de semis régulier
  const n = 1 + ((h2 * 3) | 0);
  for (let i = 0; i < n; i++) {
    const a = hc(x, y, 76 + i), c = hc(x, y, 80 + i), s = 0.8 + a * 0.6;
    F.putAbs(ctx, 'lily', x, y, wl + 0.012, 76 + i, s, 1, s, (a - 0.5) * 1.6, (c - 0.5) * 1.6, _c.setRGB(0.5 + c * 0.12, 0.66 + a * 0.1, 0.36));
  }
  if (hc(x, y, 97) < 0.3) { const s = 0.85 + h1 * 0.4; F.putAbs(ctx, 'lilyp', x, y, wl + 0.004, 97, s, 1, s, (h3 - 0.5) * 1.1, (h1 - 0.5) * 1.1, _c.setRGB(0.8, 0.86, 0.78)); } // nappe de nénuphars en fleurs (v22.2)
  if (h3 < 0.16) F.putAbs(ctx, 'flower', x, y, wl + 0.02, 79, 0.9, 0.5, 0.9, (h1 - 0.5) * 1.2, (h2 - 0.5) * 1.2, h1 < 0.5 ? _c.setRGB(0.95, 0.93, 0.86) : _c.setRGB(0.92, 0.62, 0.7));
}
