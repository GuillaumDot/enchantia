// www/src/hero_traits.js — Origine (16) et Tempérament (16) : d'où l'on vient, comment on réagit (pur, headless).
// Symétrie héros / PNJ : le héros choisit (ext.ori, ext.tmp), chaque PNJ a les siens, tirés par la graine sans rien stocker.
// Les effets restent modestes et ne touchent que des grandeurs existantes : un souvenir à la ceinture, quelques pièces, la carrure,
// l'estime des gens, le moral. Un vagabond reste un vagabond : aucune origine ne rend riche.
import { hash2D } from './state.js';

const O = (k, fr, line, fx) => Object.freeze({ k, fr, line, fx: Object.freeze(fx) });
export const ORIGINS = Object.freeze([
  O('serf', 'Serf en fuite', 'Le dos fait à la peine, la peur du maître aux trousses.', { fit: 12, esteem: -6, inv: { wheat: 2 } }),
  O('shepherd', 'Berger des landes', 'Des nuits dehors et deux poignées de laine brute.', { fit: 6, inv: { wool: 2 } }),
  O('fisher', 'Enfant de pêcheur', 'Les mains crevassées, un poisson séché à la ceinture.', { fit: 3, inv: { fish: 1 } }),
  O('lumber', 'Bûcheron', 'Des épaules de cognée, peu de mots.', { fit: 14, fat: 4 }),
  O('miner', 'Mineur de fond', 'Les poumons gris, le cuir épais.', { maxHp: 5, fit: 4 }),
  O('smith', 'Apprenti de forge', 'Chassé de l\'enclume avant d\'avoir sa marque.', { fit: 8, maxHp: 2 }),
  O('novice', 'Novice défroqué', 'On sait encore panser, on ne sait plus prier.', { esteem: 6, inv: { bandage: 1, herb: 1 } }),
  O('peddler', 'Colporteur ruiné', 'Il reste la langue bien pendue et quelques pièces.', { copper: 7 }),
  O('deserter', 'Soldat déserteur', 'Le pas cadencé, le regard qui fuit.', { maxHp: 6, esteem: -8 }),
  O('poacher', 'Braconnier', 'Le gibier du seigneur nourrit qui sait se taire.', { inv: { jerky: 1, arrow: 4 } }),
  O('sailor', 'Marin échoué', 'La mer a tout repris, sauf la soif.', { fit: 6, inv: { ale: 1 } }),
  O('jester', 'Saltimbanque', 'Un sourire ouvre plus de portes qu\'une lame.', { esteem: 12, copper: 2 }),
  O('orphan', 'Orphelin des rues', 'Vif, maigre, habitué à n\'être vu de personne.', { fat: -10, copper: 3 }),
  O('herbalist', 'Enfant d\'herboriste', 'Chaque talus est un garde-manger et une pharmacie.', { inv: { herb: 3 } }),
  O('bastard', 'Bâtard de petite noblesse', 'Un nom qu\'on ne peut pas porter, des manières qui restent.', { esteem: 14, copper: 5, fit: -8 }),
  O('pilgrim', 'Pèlerin égaré', 'Le sanctuaire était vide. La route, elle, continue.', { moral: 20, inv: { bread: 1 } })
]);
export const TEMPERS = Object.freeze([
  O('stoic', 'Stoïque', 'Encaisse sans un mot.', { moral: 12 }),
  O('hot', 'Sanguin', 'Vite en colère, vite au contact.', { fit: 6, esteem: -3 }),
  O('wary', 'Méfiant', 'Ne dort que d\'un œil.', { maxHp: 3 }),
  O('bold', 'Téméraire', 'Fonce, réfléchit ensuite.', { moral: 10, maxHp: -2 }),
  O('gentle', 'Doux', 'Désarme par la parole.', { esteem: 8 }),
  O('proud', 'Fier', 'Ne plie devant personne.', { esteem: 4, moral: 6 }),
  O('sly', 'Rusé', 'Trouve toujours une pièce de plus.', { copper: 3, esteem: -2 }),
  O('dreamy', 'Rêveur', 'La tête ailleurs, le cœur léger.', { moral: 8, fit: -3 }),
  O('thrifty', 'Économe', 'Compte chaque quignon.', { copper: 4 }),
  O('hardy', 'Endurant', 'Marche encore quand les autres s\'assoient.', { fit: 9 }),
  O('jovial', 'Jovial', 'On l\'invite volontiers à sa table.', { esteem: 6, moral: 6 }),
  O('grim', 'Taciturne', 'Parle peu, tient bon.', { moral: 9, esteem: -4 }),
  O('pious', 'Pieux', 'Trouve du réconfort là où d\'autres n\'en voient pas.', { moral: 14 }),
  O('curious', 'Curieux', 'Pose trop de questions, retient les réponses.', { esteem: 3, moral: 4 }),
  O('greedy', 'Gourmand', 'A toujours eu de quoi sur les os.', { fat: 12, moral: 4 }),
  O('loyal', 'Loyal', 'Une parole donnée est une parole tenue.', { esteem: 7, moral: 3 })
]);
const pick = (v, n) => ((v | 0) % n + n) % n;

// Origine et tempérament d'un être : ceux du héros sont choisis, ceux d'un PNJ viennent de la graine (rien dans la sauvegarde).
export function traitsOf(s, idx) {
  const e = (s.ext && s.ext[idx]) || {}, h = hash2D(idx, s.seed >>> 0, 0x0717);
  return { origin: ORIGINS[pick(e.ori ?? (h & 15), 16)], temper: TEMPERS[pick(e.tmp ?? ((h >>> 4) & 15), 16)] };
}

// Somme des effets d'un couple origine / tempérament : { maxHp, fit, fat, esteem, moral, copper, inv }.
export function traitFx(ori, tmp) {
  const out = { maxHp: 0, fit: 0, fat: 0, esteem: 0, moral: 0, copper: 0, inv: {} };
  for (const t of [ori >= 0 ? ORIGINS[ori & 15] : null, tmp >= 0 ? TEMPERS[tmp & 15] : null]) { // négatif : sans passé déclaré
    if (t) for (const k in t.fx) { if (k === 'inv') for (const i in t.fx.inv) out.inv[i] = (out.inv[i] || 0) + t.fx.inv[i]; else out[k] += t.fx[k]; }
  }
  return out;
}
