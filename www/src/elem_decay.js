// www/src/elem_decay.js — Dégradation liée au temps (CORE pur, 0 Three/DOM/aléa).
// Unifie le passage du temps sur les éléments : feux qui s'éteignent, aliments qui périssent (fraîcheur 1 -> 0 modulée
// par la chaleur), eau/flaques qui s'évaporent et humidité des personnages qui sèche avec soleil, vent et feu proche.
import { COOKING_MATRIX } from './data_gear.js';
import { airTemp, transientOf } from './climate.js';
import { waterDepthAt, stepWaterPools } from './elem_water.js';
import { windVec, firesOf, stepElemFire } from './elem_phys.js';

export const DECAY = Object.freeze({
  rawHours: { meat: 48, fish: 48, milk: 36, bread: 120, berries: 96, mushroom: 96, soup: 48, stew: 72, cheese: 240 },
  freshMin: 0.55, staleMin: 0.15, heatRef: 18, heatSlope: 0.045, coldK: 0.35, cellarK: 0.45,
  dryBase: 0.06, fireDryR: 3, fireDryBoost: 0.22,
});

// Carte transitoire de fraîcheur des aliments (s.wt.fresh) et d'humidité corporelle (s.wt.wet) — zéro poids en sauvegarde.
function freshMap(s) { const wt = transientOf(s); return wt.fresh || (wt.fresh = new Map()); }
function wetMap(s) { const wt = transientOf(s); return wt.wet || (wt.wet = new Map()); }

export function foodLifeHours(key) {
  const m = COOKING_MATRIX[key];
  if (m && m.spoilDays) return m.spoilDays * 24;
  return DECAY.rawHours[key] || 0;
}

export function freshnessStage(val) {
  return val > DECAY.freshMin ? 'fresh' : val > DECAY.staleMin ? 'stale' : 'spoiled';
}

// Fraîcheur [0..1] et stade ('fresh' | 'stale' | 'spoiled') d'un aliment key dans l'inventaire du personnage idx.
export function freshnessOf(s, idx, key) {
  const life = foodLifeHours(key);
  if (!life) return { value: 1, stage: 'fresh', perishable: false };
  const e = s.ext && s.ext[idx];
  if (!e || !e.inv || !(e.inv[key] > 0)) return { value: 0, stage: 'spoiled', perishable: true };
  const F = freshMap(s), rec = F.get(idx);
  if (rec && rec[key] !== undefined) {
    const v = Math.max(0, Math.min(1, rec[key]));
    return { value: +v.toFixed(3), stage: freshnessStage(v), perishable: true };
  }
  if (e.perish && e.perish[key] !== undefined) {
    const daysLeft = Math.max(0, e.perish[key] - s.day);
    const v = Math.max(0, Math.min(1, (daysLeft * 24) / life));
    return { value: +v.toFixed(3), stage: freshnessStage(v), perishable: true };
  }
  return { value: 1, stage: 'fresh', perishable: true };
}

// Fait vieillir les aliments périssables sur dtHours heures (accéléré par la chaleur, ralenti par le froid / la cave).
export function stepFoodDecay(s, dtHours = 1) {
  if (!s || !s.ext || !(dtHours > 0)) return 0;
  const temp = airTemp(s);
  const heatK = temp > DECAY.heatRef ? 1 + (temp - DECAY.heatRef) * DECAY.heatSlope : (temp < 2 ? DECAY.coldK : 1);
  const F = freshMap(s);
  let spoiled = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || !e.inv) continue;
    let rec = F.get(i);
    for (const k in e.inv) {
      if (!(e.inv[k] > 0)) continue;
      const life = foodLifeHours(k);
      if (!life) continue;
      if (!rec) { rec = {}; F.set(i, rec); }
      if (rec[k] === undefined) rec[k] = 1;
      const m = COOKING_MATRIX[k];
      const cellK = e.cellar && m && m.affine ? DECAY.cellarK : 1;
      rec[k] -= (dtHours / life) * heatK * cellK;
      if (rec[k] <= 0) {
        e.inv[k]--;
        e.inv.rot = (e.inv.rot | 0) + 1;
        spoiled++;
        if (e.inv[k] > 0) rec[k] = 1;
        else delete rec[k];
      }
    }
  }
  return spoiled;
}

export function wetnessOf(s, idx) {
  const W = s && s.wt && s.wt.wet;
  return W ? (W.get(idx) || 0) : 0;
}

export function addWetness(s, idx, amount) {
  const W = wetMap(s);
  const v = Math.max(0, Math.min(1, (W.get(idx) || 0) + amount));
  if (v <= 0.005) W.delete(idx); else W.set(idx, +v.toFixed(3));
  return v;
}

// Humidité des personnages : se mouillent en gué ou sous la pluie, sèchent avec le soleil, le vent et la proximité d'un feu.
export function stepDryActors(s, dtMin = 10) {
  if (!s) return 0;
  const W = wetMap(s), dt = Math.max(0.1, dtMin) / 60;
  const rain = s.weather === 2 || s.weather === 3;
  const fires = firesOf(s);
  const temp = Math.max(2, airTemp(s));
  const sun = s.weather === 0 && s.minute >= 420 && s.minute <= 1140 ? 1.5 : 0.75;
  // Le héros (et tout acteur suivi dans W) capte l'eau sous ses pieds ou la pluie.
  if (s.playerIdx >= 0 && s.grid) {
    const o = s.playerIdx * 64, px = s.dv.getInt16(o + 4, true), py = s.dv.getInt16(o + 6, true);
    const d = waterDepthAt(s, px, py);
    if (d > 0.04) addWetness(s, s.playerIdx, Math.min(0.6, d * 0.5));
    else if (rain && !((s.cellAt ? s.cellAt(px, py) : 0) & (1 << 23))) addWetness(s, s.playerIdx, 0.18 * dt);
  }
  let dried = 0;
  for (const [idx, val] of W) {
    if (idx < 0 || idx >= s.npcCount) { W.delete(idx); continue; }
    const o = idx * 64, ax = s.dv.getInt16(o + 4, true), ay = s.dv.getInt16(o + 6, true);
    if (s.grid && waterDepthAt(s, ax, ay) > 0.04) continue;
    const wv = windVec(s, ax, ay);
    let nearFire = 0;
    for (const f of fires.values()) {
      if (Math.hypot(f.x - ax, f.y - ay) <= DECAY.fireDryR && f.heat > 15) { nearFire = 1; break; }
    }
    const rate = (rain && !nearFire) ? 0 : (DECAY.dryBase * (0.4 + temp / 20) * (1 + wv.speed * 0.12) * sun + nearFire * DECAY.fireDryBoost) * dt;
    if (rate > 0) {
      const nv = +(val - rate).toFixed(4);
      if (nv <= 0.005) { W.delete(idx); dried++; } else W.set(idx, nv);
    }
  }
  return dried;
}

// Pas unifié appelé depuis sim_core.js (clk > 0 à chaque minute de jeu).
export function stepElemTime(s, clk) {
  if (!clk) return 0;
  const wt = transientOf(s);
  const acc = (wt._elemMin || 0) + clk;
  if (acc < 10) { wt._elemMin = acc; return 0; }
  wt._elemMin = acc - 10;
  stepElemFire(s, 10);
  stepWaterPools(s, 10);
  stepDryActors(s, 10);
  const hr = s.day * 24 + ((s.minute / 60) | 0);
  if (wt._elemHr !== hr) {
    const dh = wt._elemHr !== undefined ? Math.min(24, Math.max(1, hr - wt._elemHr)) : 1;
    wt._elemHr = hr;
    stepFoodDecay(s, dh);
  }
  return 1;
}
// Le temps passé d'un bloc (sommeil, attente : rest.passTime ne joue pas les ticks) : feux, flaques et habits mouillés le rattrapent.
stepElemTime.pass = (s, mins) => { if (!(mins > 0)) return; stepElemFire(s, mins); stepWaterPools(s, mins); stepDryActors(s, mins); };
