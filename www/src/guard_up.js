// www/src/guard_up.js — La Parade selon ce qu'on tient (pur, 0 DOM/Three/aléa) : bouclier levé (on bloque), lame en travers
// (on pare), mains nues, arc ou bête (on esquive : l'agilité aide, la charge et une jambe blessée pèsent). Tient jusqu'au prochain
// tour de celui qui se garde (combat_env.turnEnv). Lu par combat_env (malus au toucher de l'assaillant), combat_react (part du coup
// qui passe quand la parade tient), combat_guard (le bouclier levé bloque plus souvent), ui_tactics et ui_combat (aperçu, journal).
import { getNpc } from './state.js';
import { guardOf } from './combat_guard.js';
import { armOf, bodyOf, limp } from './combat_body.js';
import { loadOf } from './body.js';

export const GUARD = Object.freeze({ shield: 25, blade: 20, bare: 12, agile: 8, load: 25000, heavy: 6, leg: 8, floor: 4, block: 20,
  keep: Object.freeze({ shield: 0.3, blade: 0.5, bare: 0.6 }) }); // malus au toucher par prise ; part du coup qui passe la parade
const N = {}, BO = {};
const WORD = { shield: ['Bouclier levé', 'bloque', 'bloquez', 'Bouclier'], blade: ['En garde', 'pare', 'parez', 'Parade'], bare: ['Sur ses gardes', 'esquive', 'esquivez', 'Esquive'] };

// { k: 'shield' | 'blade' | 'bare', pen, keep, word (note d'aperçu), he / you (verbe), label (bouton) }
export function guardUp(s, i) {
  const n = getNpc(s, i, N), w = armOf(s, i, n), k = guardOf(s, i).shield && bodyOf(s, i, n, BO).shield ? 'shield' : w.base !== 'fists' && !w.ammo && !w.nat ? 'blade' : 'bare';
  let pen = GUARD[k];
  if (k === 'bare') pen += Math.max(0, Math.min(GUARD.agile, Math.round(((n.bodyFitness | 0) - 100) / 12))); // le corps entraîné se dérobe mieux
  if (loadOf(n).lvl >= 2) pen -= GUARD.heavy; // surchargé pour sa force (body.js, la même loi que la marche) : le sac fige
  if (limp(s, i)) pen -= GUARD.leg; // une jambe touchée : on ne recule plus
  const W = WORD[k];
  return { k, pen: Math.max(GUARD.floor, pen), keep: GUARD.keep[k], word: W[0], he: W[1], you: W[2], label: W[3] };
}
