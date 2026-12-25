// www/src/guild_fx.js — Ce que le héros voit et entend de la faction des voleurs (guild_*.js) : le repaire trouvé, l'accueil en bas, un gros coup ou
// une descente du guet dans le bourg où il se trouve. Appelé par home_fx.feedHomeFx ; do_ : { toast, say, near }. Aucun état de jeu.
import { placeName } from './repute.js';

const FOUND = Object.freeze({ voices: 'Des voix, sous le plancher… Il y a une trappe sous l\'échelle : le repaire des voleurs.', eye: 'La poussière est foulée au pied de l\'échelle. Dessous, une trappe : le repaire des voleurs.', drain: 'On parle, derrière ces planches… Le repaire des voleurs donne sur l\'égout.', moved: 'Les tiens ont changé de repaire. Il est marqué sur ta carte.' });
const ASK = ['Qui t\'a montré ce chemin ?', 'Tu t\'es perdu, l\'ami ?', 'Garde tes mains où je les vois.'], HAIL = ['Ah, te voilà.', 'Ferme la trappe derrière toi.', 'Personne ne t\'a suivi ?'];
const IN = 70, many = (n, a, b) => (n > 1 ? `${n} ${b}` : `${n} ${a}`); // IN : cases du centre du bourg où la nouvelle s'entend

export function guildFx(e, do_) {
  if (e.k === 'found') { if (FOUND[e.how]) do_.toast(FOUND[e.how]); return; }
  if (e.k === 'greet') { do_.say(e.idx, e.mine ? HAIL : ASK, false); return; }
  if (e.k === 'done') { do_.toast('La bourse est à toi. Va le dire au chef, ce soir, au repaire.'); return; }
  if (e.k === 'heist' && do_.near(IN)) { do_.toast(`On a forcé la caisse ${placeName.of(e.p)} cette nuit : ${e.coins} cuivres envolés.`); return; }
  if (e.k === 'bust' && (e.kn || do_.near(IN))) do_.toast(`Le guet est descendu au repaire des voleurs ${placeName.of(e.p)} : ${e.n ? many(e.n, 'pris', 'pris') : 'personne n\'y était'}${e.coins ? `, ${many(e.coins, 'cuivre rendu', 'cuivres rendus')} au bourg` : ''}.`);
}
