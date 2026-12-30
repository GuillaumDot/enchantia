// www/src/hints.js — Un seul indice, une seule fois (pur, headless). Aucun didacticiel : une ligne gravée, gris pâle, au tout premier
// geste vers un lieu, un être ou une fenêtre, puis plus rien. Le reste s'apprend en vivant, ou dans la page 1 du Livre Ancien.
// Réglages > « Conseils du début » le coupe. s.settings.seen : 1 = déjà montré. Une vie rêvée apprend ses gestes un à un (lessons.js) : ceci reste aux parties d'avant.
export const FIRST_HINT = 'Touche un lieu ou un être pour aller à lui et agir. Maintiens appuyé sur un ennemi pour viser.';

// La ligne à graver maintenant, '' sinon. did : le joueur vient d'agir sur quelque chose. À appeler quelques fois par seconde.
export function firstHint(s, did) {
  if (!did || s.settings.hints === false || s.settings.seen) return '';
  s.settings.seen = 1; return FIRST_HINT;
}
