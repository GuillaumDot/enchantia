// www/src/physique.js — Six morphologies qui se lisent sur le corps (pur, headless). Le corps n'est pas choisi : il est la trace de la
// vie menée. La faim fait fondre la graisse, la bonne table la refait ; l'effort du jour (coups portés, arbres abattus, roche
// cassée, enclume) bâtit le muscle, l'oisiveté le défait. Avant : chacun perdait 1 de forme par jour sauf épuisé, et tout le monde
// finissait décharné. Ici un habitant tend vers le corps de son métier, le héros et les siens vers celui de leurs journées.
// Deux octets déjà présents dans l'état chaud suffisent (bodyFat, bodyFitness) : rien de plus à sauvegarder que l'effort du jour.
import { MATH_CAPS } from './data_world.js';
import { hash2D } from './state.js';

const FL = MATH_CAPS.FLAGS;
// dmg / acc : corps à corps ; wind : souffle (fatigue en moins) ; kg : charge en plus ; cold : résistance au froid en plus.
const M = (k, fr, note, dmg, acc, wind, kg, cold) => Object.freeze({ k, fr, note, dmg, acc, wind, kg, cold });
export const MORPHS = Object.freeze({
  emacie: M('emacie', 'Émacié', 'La faim a mangé le muscle : le bras tremble, le froid mord', -2, -3, 0, -6, -20),
  sec: M('sec', 'Sec', 'Rien de trop : vif, endurant, vite transi', 0, 1, 0.04, 0, -8),
  commun: M('commun', 'Commun', 'Un corps ordinaire, ni fort ni faible', 0, 0, 0, 0, 0),
  corpulent: M('corpulent', 'Corpulent', 'La bonne table : tient le froid, s\'essouffle', 1, -3, 0, 4, 22),
  athlete: M('athlete', 'Athlète', 'Forgé par l\'exercice : précis, infatigable', 1, 2, 0.08, 4, 0),
  colosse: M('colosse', 'Colosse', 'Masse et muscle : cogne dur, porte lourd', 3, -1, 0, 10, 12)
});
export const BODY = Object.freeze({ thin: 62, lean: 92, fit: 150, bulk: 135, fat: 160, hard: 24, work: 8, idle: 1, floor: 70, cap: 235 });
const FIT_T = [165, 150, 85, 95, 175, 150, 155, 130]; // forme visée par métier : guerrier, rôdeur, mage, prêtre, forgeron, paysan, chasseur, roublard

export function morphOf(fat, fit) {
  if (fat < BODY.thin) return MORPHS.emacie;
  if (fit >= BODY.fit) return fat >= BODY.bulk ? MORPHS.colosse : MORPHS.athlete;
  if (fat >= BODY.fat) return MORPHS.corpulent;
  return fat < BODY.lean ? MORPHS.sec : MORPHS.commun;
}
export const morphOfNpc = (n) => morphOf(n.bodyFat | 0, n.bodyFitness | 0);

// L'effort du jour (héros et recrues) : ext.eff, remis à zéro chaque matin par bodyDay.
export function addEffort(s, i, k) {
  const e = s.ext[i]; if (!e || !(i === s.playerIdx || e.follow) || !(k > 0)) return 0;
  e.eff = Math.min(99, (e.eff | 0) + k);
  return e.eff;
}

// La forme que donne un métier à qui l'exerce depuis des années (à ±10 près selon l'individu ; un vieillard a fondu) : vers elle tend
// chaque habitant jour après jour, et c'est avec elle qu'il naît au monde (town_life.js) — un forgeron arrive fort, un érudit non.
export function fitGoal(n) {
  return FIT_T[(n.primaryDisc | 0) % FIT_T.length] + ((hash2D(n.entityId | 0, 3, 0xB0D1) >>> 0) % 21) - 10 - ((n.ageLife & 7) === 4 ? 30 : 0);
}

// Un jour de plus pour le corps de i (n = son état, e = son ext). Retourne { bodyFat, bodyFitness } à écrire.
export function bodyDay(s, i, n, e) {
  let fat = n.bodyFat | 0, fit = n.bodyFitness | 0;
  const mine = i === s.playerIdx || !!e.follow, eff = e.eff | 0, was = morphOf(fat, fit), old = (n.ageLife & 7) === 4;
  if (n.bitFlags & FL.BEAST) return { bodyFat: fat, bodyFitness: fit };
  if (n.hunger > 200) fat -= 3; else if (n.hunger > 150) fat -= 1; // la faim fond la graisse
  else if (n.hunger < 70) fat += mine ? (eff >= BODY.hard ? (fat > 112 ? -1 : 0) : eff < BODY.work && fat < 190 ? 1 : 0) : fat < 120 ? 1 : 0; // bien nourri : on s'arrondit, sauf à trimer
  if (mine) {
    fit += eff >= BODY.hard ? 2 : eff >= BODY.work ? 1 : eff <= BODY.idle && fit > BODY.floor ? -1 : 0;
    if (n.hunger > 200 && fit > BODY.floor) fit -= 1; // on ne bâtit pas de muscle le ventre vide
    if (e.eff) delete e.eff;
  } else {
    fit += Math.sign(fitGoal(n) - (n.hunger > 200 ? 20 : 0) - fit);
  }
  fat = Math.max(30, Math.min(BODY.cap, fat)); fit = Math.max(30, Math.min(BODY.cap, fit));
  const now = morphOf(fat, fit);
  if (mine && now !== was) s.events.push({ t: 'morph', idx: i, k: now.k, from: was.k, tick: s.tick });
  return { bodyFat: fat, bodyFitness: fit };
}

// Ce qu'il faut pour changer de corps, dit simplement (fiche du héros).
export function morphHint(n) {
  const fat = n.bodyFat | 0, fit = n.bodyFitness | 0, m = morphOf(fat, fit);
  if (m === MORPHS.emacie) return 'Mange à ta faim plusieurs jours de suite.';
  if (fit < BODY.fit) return `Encore ${BODY.fit - fit} jours d'effort (combats, hache, pioche, enclume) pour un corps d'athlète.`;
  return m === MORPHS.athlete ? 'Mange gras et garde l\'effort : tu deviendras colosse.' : 'Garde l\'effort : un corps se défait en quelques semaines d\'oisiveté.';
}
