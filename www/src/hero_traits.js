// www/src/hero_traits.js — Origine (16) et Tempérament (16) : d'où l'on vient, comment on réagit (pur, headless).
// Symétrie héros / PNJ : le héros choisit son tempérament (ext.tmp), le rêve tire son origine (ext.ori) ; chaque PNJ a les siens, tirés par la graine sans rien stocker.
// Une histoire, rien d'autre : ce que les gens en disent, la façon de parler et de réagir. Ni pièce, ni objet, ni force : tout le monde
// commence les mains vides (hero_start.startLife).
import { hash2D } from './state.js';

const O = (k, fr, line) => Object.freeze({ k, fr, line });
export const ORIGINS = Object.freeze([
  O('serf', 'Serf en fuite', 'Le dos cassé par la peine, la peur du maître aux trousses.'),
  O('shepherd', 'Berger des landes', 'Des nuits dehors à compter les bêtes d\'un autre.'),
  O('fisher', 'Enfant de pêcheur', 'Les mains crevassées, l\'odeur du sel qui ne part pas.'),
  O('lumber', 'Bûcheron', 'Une cognée qui n\'était pas à lui, peu de mots.'),
  O('miner', 'Mineur de fond', 'Les poumons gris, les yeux qui craignent le jour.'),
  O('smith', 'Apprenti de forge', 'Chassé de l\'enclume avant d\'avoir sa marque.'),
  O('novice', 'Novice défroqué', 'On ne sait plus prier. On n\'a jamais su autre chose.'),
  O('peddler', 'Colporteur ruiné', 'Il reste la langue bien pendue.'),
  O('deserter', 'Soldat déserteur', 'Le pas cadencé, le regard qui fuit.'),
  O('poacher', 'Braconnier', 'Le gibier du seigneur nourrissait qui savait se taire.'),
  O('sailor', 'Marin échoué', 'La mer a tout repris, sauf la soif.'),
  O('jester', 'Saltimbanque', 'On riait. Puis on n\'a plus ri.'),
  O('orphan', 'Orphelin des rues', 'Maigre, habitué à n\'être vu de personne.'),
  O('herbalist', 'Enfant d\'herboriste', 'Des noms de plantes, et une maison qui n\'est plus là.'),
  O('bastard', 'Bâtard de petite noblesse', 'Un nom qu\'on ne peut pas porter.'),
  O('pilgrim', 'Pèlerin égaré', 'Le sanctuaire était vide. La route, elle, continue.')
]);
export const TEMPERS = Object.freeze([
  O('stoic', 'Stoïque', 'Encaisse sans un mot.'),
  O('hot', 'Sanguin', 'Vite en colère, vite au contact.'),
  O('wary', 'Méfiant', 'Ne dort que d\'un œil.'),
  O('bold', 'Téméraire', 'Fonce, réfléchit ensuite.'),
  O('gentle', 'Doux', 'Désarme par la parole.'),
  O('proud', 'Fier', 'Ne plie devant personne.'),
  O('sly', 'Rusé', 'Trouve toujours une pièce de plus.'),
  O('dreamy', 'Rêveur', 'La tête ailleurs, le cœur léger.'),
  O('thrifty', 'Économe', 'Compte chaque quignon.'),
  O('hardy', 'Endurant', 'Marche encore quand les autres s\'assoient.'),
  O('jovial', 'Jovial', 'On l\'invite volontiers à sa table.'),
  O('grim', 'Taciturne', 'Parle peu, tient bon.'),
  O('pious', 'Pieux', 'Trouve du réconfort là où d\'autres n\'en voient pas.'),
  O('curious', 'Curieux', 'Pose trop de questions, retient les réponses.'),
  O('greedy', 'Gourmand', 'Pense déjà au prochain repas.'),
  O('loyal', 'Loyal', 'Une parole donnée est une parole tenue.')
]);
const pick = (v, n) => ((v | 0) % n + n) % n;

// Origine et tempérament d'un être : ceux du héros sont choisis, ceux d'un PNJ viennent de la graine (rien dans la sauvegarde).
export function traitsOf(s, idx) {
  const e = (s.ext && s.ext[idx]) || {}, h = hash2D(idx, s.seed >>> 0, 0x0717);
  return { origin: ORIGINS[pick(e.ori ?? (h & 15), 16)], temper: TEMPERS[pick(e.tmp ?? ((h >>> 4) & 15), 16)] };
}
