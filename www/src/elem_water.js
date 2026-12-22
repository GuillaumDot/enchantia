// www/src/elem_water.js — Matière & physique de l'eau (CORE pur, 0 Three/DOM/aléa).
// L'eau stagne dans les creux topographiques : les lacs et mares sont des creux où l'eau persiste durablement,
// la pluie remplit les creux secondaires (flaques temporaires) qui s'évaporent ensuite avec le soleil et le vent.
// Accès à pied jusqu'à la moitié du corps (<= 0.5 * bodyH, env. 0.85 m) avec freinage progressif ; au-delà l'eau bloque.
// La nature se nourrit de l'eau : moistureAt(s, x, y) renforce densité et vigueur végétale autour des points d'eau et creux.
import { getCell } from './grid.js';
import { sampleBiome, BIOME } from './biome.js';
import { heightAt, reliefCell } from './relief.js';
import { airTemp, windOf, transientOf } from './climate.js';

export const WATER_PHYS = Object.freeze({
  bodyH: 1.7, waistK: 0.5, lakeDeep: 2.4, riverDepth: 1.15,
  puddleMax: 0.42, rainFill: 0.045, evapBase: 0.018, hollowMin: 0.06,
  moistR: 5, capPuddles: 96,
});

const S = {}, RC = {};
const pkey = (x, y) => ((x + 4096) << 13) | ((y + 4096) & 8191);

// Creux topographique en (x, y) [0..1] : > 0 si la case est plus basse que son voisinage (bassin, cuvette, lit).
export function hollowAt(s, x, y) {
  const g = s && s.grid; if (!g) return 0;
  const h0 = heightAt(g, x, y);
  let sum = 0, higher = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const dh = heightAt(g, x + dx, y + dy) - h0;
      if (dh > 0) { sum += dh; higher++; }
    }
  }
  if (higher < 3) return 0;
  const avg = sum / 8;
  return avg <= WATER_PHYS.hollowMin ? 0 : Math.min(1, (avg - WATER_PHYS.hollowMin) * 1.4 + (higher >= 6 ? 0.2 : 0));
}

// Carte des flaques temporaires (état transitoire s.wt.puddles, zéro poids en sauvegarde).
export function puddlesOf(s) {
  const wt = transientOf(s);
  return wt.puddles || (wt.puddles = new Map());
}

// Indique si (x, y) est un bassin d'eau persistant (lac, étang, rivière : creux rempli en permanence).
export function isPersistentWater(s, x, y) {
  if (!s || !s.grid) return false;
  const v = getCell(s.grid, x, y);
  return (v & 15) === 4;
}

// Profondeur d'eau en mètres en (x, y) : 0 si sec, <= 0.85 m en berge/gué/flaque/mare, > 0.85 m en lac profond ou rivière.
export function waterDepthAt(s, x, y) {
  if (!s || !s.grid) return 0;
  const v = getCell(s.grid, x, y), surf = v & 15;
  if (surf !== 4) {
    const p = s.wt && s.wt.puddles ? s.wt.puddles.get(pkey(x, y)) : null;
    return p ? p.d : 0;
  }
  const b = sampleBiome(s.seed, x, y, S);
  if (b.rv) {
    const rc = reliefCell(s.grid, x, y, RC);
    return Math.max(WATER_PHYS.riverDepth, (rc.water > rc.ground ? rc.water - rc.ground : 0) + 0.75);
  }
  if (b.e < 0.2) {
    // Lac ou mer dans son creux : peu profond près de la rive (0.18..0.82 m), profond au centre (0.9..2.4 m).
    const t = Math.max(0, Math.min(1, (0.2 - b.e) / 0.045));
    const hol = hollowAt(s, x, y);
    return +(0.18 + t * t * WATER_PHYS.lakeDeep + hol * 0.25).toFixed(3);
  }
  // Mare de marais / tourbière : eau stagnante peu profonde (guéable) ; bief / bassin maçonné de bourg : profond.
  const rc = reliefCell(s.grid, x, y, RC);
  const bed = rc.water > rc.ground + 0.25 ? rc.water - rc.ground : 0.25;
  if (b.b === BIOME.MARSH || b.b === BIOME.BOG) return +Math.min(0.82, bed + hollowAt(s, x, y) * 0.25).toFixed(3);
  return +Math.max(1.05, bed + 0.6).toFixed(3);
}

// Hauteur maximale guéable : exactement la moitié de la taille du corps (0.85 m pour un adulte de 1.70 m).
export function maxWadeDepth(bodyH = WATER_PHYS.bodyH) {
  return Math.max(0.25, bodyH * WATER_PHYS.waistK);
}

// Vrai si la case est accessible à pied (sec ou eau <= moitié du corps).
export function waterWalkable(s, x, y, bodyH = WATER_PHYS.bodyH) {
  return waterDepthAt(s, x, y) <= maxWadeDepth(bodyH);
}

// Freinage progressif dans l'eau [0.42..1.0] proportionnel à la profondeur immergée.
export function waterDrag(s, x, y, bodyH = WATER_PHYS.bodyH) {
  const d = waterDepthAt(s, x, y);
  if (!(d > 0.02)) return 1;
  const lim = maxWadeDepth(bodyH);
  if (d > lim) return 0;
  const k = Math.min(1, d / lim);
  return +(1 - k * 0.58).toFixed(3);
}

// Humidité du sol [0..1] nourrissant la végétation : eau persistante proche, creux humides, flaques et biome.
export function moistureAt(s, x, y) {
  if (!s || !s.grid) return 0.3;
  const v = getCell(s.grid, x, y);
  if ((v & 15) === 4) return 1;
  const cellM = ((v >> 7) & 7) / 7;
  let near = 0;
  const R = WATER_PHYS.moistR;
  for (let r = 1; r <= R; r++) {
    let hit = 0;
    for (let k = -r; k <= r; k += Math.max(1, r)) {
      if ((getCell(s.grid, x + k, y - r) & 15) === 4 || (getCell(s.grid, x + k, y + r) & 15) === 4 ||
          (getCell(s.grid, x - r, y + k) & 15) === 4 || (getCell(s.grid, x + r, y + k) & 15) === 4) { hit = 1; break; }
    }
    if (hit) { near = Math.max(near, 1 - (r - 1) / (R + 0.5)); break; }
  }
  const p = s.wt && s.wt.puddles ? s.wt.puddles.get(pkey(x, y)) : null;
  const pud = p ? Math.min(0.45, p.d * 1.2) : 0;
  const hol = hollowAt(s, x, y) * 0.25;
  const b = sampleBiome(s.seed, x, y, S);
  const bio = (b.b === BIOME.MARSH || b.b === BIOME.BOG ? 0.25 : 0) + b.m * 0.35;
  return +Math.max(0, Math.min(1, Math.max(cellM * 0.55 + bio * 0.45, near * 0.92) + pud + hol)).toFixed(3);
}

// Dépose ou renforce une flaque dans un creux en (x, y).
export function addPuddle(s, x, y, depth = 0.15) {
  if (!s || !s.grid || isPersistentWater(s, x, y)) return 0;
  const P = puddlesOf(s), k = pkey(x, y);
  let p = P.get(k);
  if (!p) {
    if (P.size >= WATER_PHYS.capPuddles) { const first = P.keys().next().value; P.delete(first); }
    p = { x, y, d: 0 }; P.set(k, p);
  }
  p.d = +Math.min(WATER_PHYS.puddleMax, p.d + Math.max(0, depth)).toFixed(3);
  return p.d;
}

// Évolution des flaques temporaires : la pluie remplit les creux autour du héros, soleil + vent évaporent l'eau stagnante.
// Les lacs et rivières restent pleins (creux persistants).
export function stepWaterPools(s, dtMin = 10) {
  if (!s || !s.grid) return 0;
  const P = puddlesOf(s), rain = s.weather === 2, storm = s.weather === 3;
  const dt = Math.max(0.1, dtMin) / 60;
  if ((rain || storm) && s.playerIdx >= 0) {
    const o = s.playerIdx * 64, px = s.dv.getInt16(o + 4, true), py = s.dv.getInt16(o + 6, true);
    const fill = WATER_PHYS.rainFill * (storm ? 1.5 : 1) * dt;
    for (let dy = -6; dy <= 6; dy += 2) {
      for (let dx = -6; dx <= 6; dx += 2) {
        const x = px + dx, y = py + dy;
        if (isPersistentWater(s, x, y)) continue;
        const h = hollowAt(s, x, y);
        if (h > 0.12) addPuddle(s, x, y, fill * (0.5 + h));
      }
    }
  }
  if (!P.size) return 0;
  const temp = Math.max(2, airTemp(s)), w = windOf(s);
  const sun = s.weather === 0 && s.minute >= 420 && s.minute <= 1140 ? 1.6 : 0.8;
  const evap = (rain || storm) ? 0 : WATER_PHYS.evapBase * (0.4 + temp / 18) * (1 + w.f * 0.35) * sun * dt;
  let dried = 0;
  if (evap > 0) {
    for (const [k, p] of P) {
      p.d = +(p.d - evap).toFixed(4);
      if (p.d <= 0.005) { P.delete(k); dried++; }
    }
  }
  return dried;
}
