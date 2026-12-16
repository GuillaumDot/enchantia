// www/src/carry_sim.js — Le pas de simulation de ce qui se porte et se voit (pur, 0 DOM/Three/aléa), appelé par sim_core.simTick :
// lames tirées qui retournent au fourreau (wield.js), cercles tracés d'avance qui s'effacent (rite_ready.js), regards et réactions
// des témoins (unease.js). Charge une fois le catalogue d'armes du fil voisin s'il existe (carry_links.js).
import { loadCarryLinks } from './carry_links.js';
import { stepWield } from './wield.js';
import { stepRites } from './rite_ready.js';
import { stepUnease } from './unease.js';

export function stepCarrySim(s, clk) {
  if (!loadCarryLinks.p) loadCarryLinks();
  stepWield(s); stepRites(s);
  return stepUnease(s, clk);
}
