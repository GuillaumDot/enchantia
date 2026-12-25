// www/src/cart_flag_lines.js — Ce qu'on se dit quand quelqu'un arrête une charrette (pur, données). CALL : le signe de celui qui l'arrête,
// selon sa raison ; YES, NO : le meneur s'arrête ou refuse, et pourquoi ; HUFF : ce que l'autre lui lance quand elle passe sans ralentir ;
// LATE : il repart sans lui ; DO : pendant l'échange ; DONE : comment il finit ; OFF : le voyageur descend. {to} : où il va ; {at} : le bourg du garde ; {c} : cuivres ;
// {g} : la marchandise. Phrases sans accord de genre : n'importe qui les dit.
export const CALL = Object.freeze({
  check: ['Halte ! On contrôle ce qui roule vers {at}.', 'Holà, la charrette ! Montre-nous ce que tu transportes.', 'Arrête tes bêtes ! Ordre de {at}.'],
  ban: ['Halte ! Les gens de chez toi n\'ont rien à faire par ici.', 'Stop ! Tes gens sont fâchés avec {at}. Descends les guides.'],
  esc: ['Toi ! Je te reconnais : tu as filé sous mon nez l\'autre jour. Arrête !', 'Halte ! Cette charrette-là, on la cherche.'],
  ride: ['Ho ! Tu vas vers {to} ?', 'Hé ! Une petite place pour {to} ?', 'Attends ! Tu passes par {to} ? Mes jambes n\'en peuvent plus.'],
  hurt: ['À l\'aide… je saigne. Emmène-moi à {to}.', 'Arrête-toi, par pitié ! Je ne tiens plus debout.'],
  food: ['Hé, l\'ami ! Tu n\'aurais pas de quoi manger à vendre ?', 'Attends ! Ça sent bon sous ta bâche. Vends-m\'en un peu.'],
  drink: ['Holà ! Un godet à vendre ? J\'ai la gorge en feu.', 'Attends ! C\'est de la bière que j\'entends clapoter ?'],
  beg: ['Pitié… je n\'ai rien mangé depuis hier.', 'Un quignon, je t\'en prie. Je n\'ai pas un sou.'],
  buy: ['Attends ! Le garde-manger est vide, vends-moi ça ici.', 'Ho ! Pourquoi courir au marché ? Tu as ce qu\'il me faut.']
});
export const YES = Object.freeze({
  check: ['Ho, tout doux… Regarde, j\'ai rien à cacher.', 'Ça va, ça va, je m\'arrête.', 'Encore ? Bon. Fais vite.'],
  ride: ['Monte. {c} cuivres, et tu me tiens compagnie.', 'Ho ! C\'est sur ma route. {c} cuivres et tu grimpes.', 'Pour {c} cuivres, je t\'emmène.'],
  free: ['Garde tes sous. Monte.', 'Allez, grimpe. On ne laisse personne sur la route.', 'Monte, ça me fera de la compagnie.'],
  hurt: ['Ho ! Allonge-toi derrière, on file.', 'Bon sang… Monte vite, je t\'emmène.'],
  food: ['Ho ! Ça se trouve. Qu\'est-ce qu\'il te faut ?', 'Pour qui paie, il y a toujours quelque chose.'],
  drink: ['Ho ! Un godet, ça se partage… contre monnaie.', 'Approche, j\'en perce un.'],
  beg: ['Tiens, prends. J\'ai connu ça.', 'Ho… Viens là, je ne mangerai pas tout.'],
  buy: ['Ho ! Si tu paies comptant, ça me va.', 'Pourquoi pas. Ça allégera la bête.']
});
export const NO = Object.freeze({
  full: ['Plus de place, on est déjà serrés !', 'Désolé, c\'est complet.'],
  heavy: ['Ma bête tire déjà trop. Pas avec ce poids-là.', 'Je suis à pleine charge, impossible.'],
  late: ['La nuit tombe, je ne m\'arrête plus.', 'Trop tard, je veux être au relais avant la nuit.'],
  broke: ['Pas de sous, pas de place.', 'Reviens avec une bourse moins plate.'],
  grudge: ['Toi ? Tu peux marcher.', 'Pour toi, je ne m\'arrête pas. Tu sais pourquoi.'],
  feud: ['Je n\'emmène pas les gens de ton bourg.', 'Demande à ceux de chez toi !'],
  mean: ['Débrouille-toi.', 'Chacun ses ennuis.', 'Pousse-toi de là !'],
  hurry: ['Pas le temps, on m\'attend !', 'Une autre fois !'],
  kept: ['Tout est déjà vendu, l\'ami.', 'C\'est promis à d\'autres.']
});
export const RUSH = Object.freeze({ drv: ['Hue ! Hue ! On ne s\'arrête pas !', 'Écarte-toi, elle ne freine pas !', 'Hue ! Pas aujourd\'hui !'], by: ['Reviens ici ! Je te retrouverai !', 'Il force le passage ! Retenez bien cette charrette !'] });
export const HUFF = Object.freeze({
  ride: ['Merci bien…', 'À pied, donc.', 'Que ta roue casse !'], hurt: ['Ne me laisse pas là…'], food: ['Garde-les, tes miches !', 'Tant pis.'], drink: ['Radin !', 'Tant pis pour ma gorge.'],
  beg: ['Que les dieux te le rendent…', 'Même pas un regard…'], buy: ['Bon, bon… J\'irai au marché.']
});
export const LATE = Object.freeze(['Bon, je ne vais pas t\'attendre jusqu\'à la nuit. Hue !', 'Tu viens ou pas ? Tant pis, je repars.']);
export const DO = Object.freeze({ check: ['Soulève la bâche.', 'Et là-dessous, qu\'est-ce que c\'est ?', 'D\'où tu viens, avec tout ça ?'], ban: ['Tu sais ce qu\'on pense de tes gens, ici ?'], esc: ['Alors, on file toujours aussi vite ?'] });
export const DONE = Object.freeze({
  ok: ['C\'est bon, passe.', 'Rien à redire. Bonne route.', 'File, et prends garde aux brigands.'],
  fee: ['Ça fera {c} cuivres pour le passage. Va.', '{c} cuivres, c\'est le droit d\'entrée. Merci.'],
  ban: ['{c} cuivres d\'amende, et ne traîne pas.', 'Tu laisses {c} cuivres et tu disparais.'],
  esc: ['{c} cuivres pour m\'avoir fait courir. Recommence, et c\'est la charrette que je garde.'],
  bribe: ['{c} cuivres pour moi, et je n\'ai rien vu.', 'Tu sais, une roue, ça se casse vite… {c} cuivres et tu passes.'],
  mild: ['Tu n\'as pas de quoi ? Va, ça ira pour cette fois.'],
  ride: ['Merci ! Je m\'installe.', 'Hue ! En route.', 'Ah, enfin s\'asseoir…'], hurt: ['Merci… Fais vite.'],
  food: ['Encore bon ! Merci, l\'ami.', 'Ça me sauve la journée.'], drink: ['Ahh… Ça fait du bien.', 'À ta santé !'], beg: ['Merci. Je n\'oublierai pas.', 'Les dieux te gardent.'],
  buy: ['Parfait. Je range ça à la maison.', 'Affaire conclue !']
});
export const OFF = Object.freeze({ inn: ['Je prends un lit ici, moi aussi. Merci pour la route !', 'La nuit tombe, je m\'arrête à l\'auberge. Merci !'], here: ['C\'est ici que je descends. Merci !', 'Arrête-moi là ! Merci pour la route.', 'J\'y suis. Bonne route à toi !'], far: ['Tu tournes ? Je finis à pied, merci.', 'Je descends là, ce n\'est plus mon chemin.'], bad: ['Tout le monde descend…', 'Bon. À pied, alors.'] });

// Une phrase de la liste, tirée par h, ses {blancs} remplis par o.
export function flagLine(L, h, o = {}) {
  if (!L || !L.length) return '';
  return L[(h >>> 0) % L.length].replace(/\{(\w+)\}/g, (_, k) => (o[k] === undefined ? '' : o[k])).replace(/ à Les /g, ' aux ').replace(/ à Le /g, ' au ').replace(/\bde Les /g, 'des ').replace(/\bde Le /g, 'du ').replace(/(^|[.!?…] )?\b1 cuivres/g, (_, a) => (a === undefined ? 'un cuivre' : a + 'Un cuivre'));
}
