// www/src/elem_decay.js — Le temps sur les choses (CORE pur, 0 Three/DOM/aléa) : vivres qui passent, corps trempés qui sèchent, feux.
// La date de péremption (e.perish, sauvegardée) est la seule horloge des vivres : ecology.stepSpoilage les gâte, on ne fait ici que la lire.
// Trempé : qui passe un gué ou tombe à l'eau ruisselle (s.wt.wet, transitoire) ; le vent, le soleil, un toit et surtout un feu sèchent,
// et en attendant le froid mord plus fort (body.exposure).
import { MATH_CAPS } from './data_world.js';
import { airTemp, transientOf } from './climate.js';
import { shelterOf } from './body.js';
import { stepSpoilage } from './ecology.js';
import { wadeAt } from './elem_water.js';
import { windVec, stepElemFire } from './elem_phys.js';

export const DECAY = Object.freeze({
  freshMin: 0.55, staleMin: 0.15, // fraîcheur : frais au-dessus, entamé, avarié en dessous
  dry: 0.22, dryRoof: 0.35, dryFire: 1.4, soaked: 0.5 // séchage par heure : dehors, sous un toit, près d'un feu ; soaked : trempé (fiche)
});

const FL = MATH_CAPS.FLAGS;

// Fraîcheur [0..1] et stade ('fresh' | 'stale' | 'spoiled') de la denrée key dans le sac de l'être idx, d'après sa date.
export function freshnessOf(s, idx, key) {
  const life = stepSpoilage.life(key), e = s.ext && s.ext[idx];
  if (!life) return { value: 1, stage: 'fresh', perishable: false };
  const end = e && e.inv && e.inv[key] > 0 ? (e.perish || {})[key] ?? Infinity : -Infinity; // pas encore datée (elle le sera à l'aube) : fraîche
  const v = Math.max(0, Math.min(1, (end - s.day - (s.minute | 0) / 1440) / life));
  return { value: +v.toFixed(3), stage: v > DECAY.freshMin ? 'fresh' : v > DECAY.staleMin ? 'stale' : 'spoiled', perishable: true };
}

export function wetnessOf(s, idx) { const W = s && s.wt && s.wt.wet; return W ? W.get(idx) || 0 : 0; }

// L'eau l'a pris jusque-là (0..1) : gué (tracks.js), plongeon. Rien n'est sauvegardé.
export function soak(s, idx, k) {
  const wt = transientOf(s), W = wt.wet || (wt.wet = new Map()), v = Math.min(1, k);
  if (v > (W.get(idx) || 0)) W.set(idx, v);
}

function dryOff(s, mins) { // chacun sèche là où il est ; sous la pluie, dehors, il reste trempé
  const W = s.wt && s.wt.wet; if (!W || !W.size) return;
  const air = 0.4 + Math.max(2, airTemp(s)) / 20, rain = s.weather === 2 || s.weather === 3, sun = s.weather === 0 && s.minute >= 420 && s.minute <= 1140 ? 1.5 : 0.75;
  for (const [i, v] of W) {
    const b = i * 64; if (i >= s.npcCount || !(s.dv.getUint32(b + 32, true) & FL.ALIVE)) { W.delete(i); continue; }
    if (wadeAt(s, i) > 0) continue;
    const x = s.dv.getInt16(b + 4, true), y = s.dv.getInt16(b + 6, true), sh = shelterOf(s, x, y);
    const h = sh === 2 ? DECAY.dryFire : sh ? DECAY.dryRoof : rain ? 0 : DECAY.dry * air * sun * (1 + windVec(s, x, y).speed * 0.12);
    const n = v - h * mins / 60; if (n <= 0.01) W.delete(i); else W.set(i, n);
  }
}

// Appelé par sim_core.js à chaque minute de jeu : les éléments avancent par pas de dix minutes.
export function stepElemTime(s, clk) {
  if (!clk) return 0;
  const wt = transientOf(s), acc = (wt._elemMin || 0) + 1; // clk vaut 2 à minuit : c'est toujours une minute
  if (acc < 10) { wt._elemMin = acc; return 0; }
  wt._elemMin = 0; stepElemTime.pass(s, 10); return 1;
}
// Le temps passé d'un bloc (sommeil, attente : rest.passTime ne joue pas les ticks) : feux et habits mouillés le rattrapent.
stepElemTime.pass = (s, mins) => { if (mins > 0) { stepElemFire(s, mins); dryOff(s, mins); } };
