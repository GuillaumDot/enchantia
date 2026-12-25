// www/src/mate_order_lines.js — Ce que chacun répond quand le héros lui dit de dormir, de faire un feu, de se soigner, de camper, de manger
// (pur, données). Une phrase par humeur (mate_ask_lines.moodOf : doux, dur, rusé), jamais la même pour toute la troupe : orderSay décale
// le choix de celui qui a parlé juste avant. Un refus dit toujours pourquoi : le héros sait ce qu'il manque. %e : « e » au féminin.
import { hash2D } from './state.js';
import { moodOf, sexed } from './mate_ask_lines.js';

export const ORDER_SAY = Object.freeze({
  sleep: [['Merci… Réveille-moi si tu as besoin de moi.', 'Bonne nuit. Je m\'allonge là.', 'Je ferme les yeux, alors.'], ['Pas trop tôt.', 'Bon. Je dors. Qu\'on me laisse tranquille.', 'Réveille-moi s\'il y a du grabuge.'],
    ['Je ne dirai pas non. Garde un œil sur mon sac.', 'Un somme, et ça ira mieux.', 'Dormir quand on peut : première règle de la route.']],
  sleep_fire: [['Je m\'allonge près du feu.', 'Au chaud… merci.'], ['Je prends la place près du feu.', 'Près du feu. Je ne bouge plus.'], ['La meilleure place est près du feu : je la prends.', 'Près du feu, tant qu\'il brûle.']],
  sleep_day: [['Je n\'ai pas bien sommeil… je m\'allonge quand même.'], ['En plein jour ? Bon. Une heure.'], ['Je ne suis pas fatigué%e, mais un somme, ça ne se refuse pas.']],
  sleep_foe: [['Dormir, avec ce qui rôde par là ?', 'Pas maintenant… il y a quelqu\'un, tout près.'], ['Pas avec un ennemi sous le nez.'], ['On n\'est pas seuls. Je dormirai quand ils seront loin.']],
  sleep_bleed: [['Je saigne… Si je m\'endors comme ça, je ne me réveillerai pas.'], ['Je saigne. Un bandage d\'abord.'], ['Avec cette plaie ouverte ? Il me faut un bandage avant.']],
  up_rest: [['J\'ai bien dormi. Je suis prêt%e.', 'Ça va mieux, merci.'], ['Debout. On y va ?', 'Bon. J\'ai dormi.'], ['Comme une fleur. Enfin, presque.', 'Reposé%e. Qu\'est-ce que j\'ai manqué ?']],
  up_order: [['Hein ? Oui… me voilà.', 'Je suis debout, je suis debout.'], ['Quoi, déjà ?', 'C\'est bon, je suis levé%e.'], ['J\'arrive, j\'arrive…', 'Et moi qui rêvais d\'un vrai lit.']],
  up_far: [['Attends-moi !', 'Tu partais sans moi ?'], ['On ne me laisse pas derrière.'], ['Je dors d\'un œil : tu ne partiras pas sans moi.']],
  up_foe: [['Quelqu\'un approche !'], ['Qui va là ?'], ['Du bruit. Debout !']],
  up_cold: [['Je grelotte trop pour dormir… Il nous faudrait un feu.'], ['On gèle. Du feu, et je me recouche.'], ['Trop froid pour fermer l\'œil. Un feu ?']],
  up_need: [['Je n\'arrive pas à dormir, j\'ai trop soif… ou trop faim.'], ['Le ventre vide, on ne dort pas.'], ['Difficile de dormir quand on n\'a rien avalé.']],
  fire_lit: [['Il brûle déjà, regarde.'], ['Il y a déjà un feu.'], ['Tu as les yeux qui fatiguent ? Le feu est là.']],
  fire_go: [['Je vais chercher du bois, je reviens.', 'Il me faut un peu de bois. J\'en ai pour deux minutes.'], ['Du bois d\'abord. J\'y vais.', 'Je ramasse du bois et je l\'allume.'], ['J\'ai vu du bois mort par là. Je reviens.', 'Laisse-moi trouver du bois sec.']],
  fire_help: [['Je prends l\'autre côté.', 'Je t\'aide, on ira plus vite.'], ['Je vais par là.'], ['À deux, on aura fini avant la nuit.']],
  fire_more: [['Il en faut encore un peu.'], ['Pas assez. J\'y retourne.'], ['Encore une brassée, et on est bons.']],
  fire_done: [['Voilà. Approche, chauffe-toi.', 'Et voilà un bon feu.'], ['C\'est fait.', 'Voilà ton feu.'], ['Un feu en règle. Ne le laisse pas mourir.', 'Voilà de quoi tenir la nuit.']],
  fire_busy: [['J\'y suis, j\'y suis !'], ['J\'y travaille.'], ['Le bois ne se ramasse pas tout seul. J\'y suis presque.']],
  fire_nowood: [['Il n\'y a pas de bois par ici. Rapprochons-nous des arbres.'], ['Pas un arbre à la ronde. Avec quoi, ton feu ?'], ['Sans bois, pas de feu. Il faudrait aller vers les arbres.']],
  fire_short: [['Je n\'en ai pas trouvé assez… Je garde ce que j\'ai.'], ['Trop peu de bois. On verra plus loin.'], ['J\'ai ratissé le coin : il en manque encore un peu.']],
  fire_wet: [['Tout est trempé, il ne prend pas…'], ['Sous cette pluie, rien ne prend.'], ['Bois mouillé, feu perdu. Il faudrait un abri.']],
  fire_room: [['Je n\'ai pas la place ici. Dégageons-nous un peu.'], ['Pas de place pour un feu ici.'], ['Trop serré. Deux pas plus loin, ce sera bon.']],
  heal_go: [['Je m\'en occupe. Laisse-moi un moment.', 'D\'accord, je regarde cette plaie.'], ['Bon. Je me rafistole.', 'Ça ira vite.'], ['Je me soigne avant que ça ne s\'infecte.', 'Un bandage, et il n\'y paraîtra plus.']],
  heal_hero: [['Assieds-toi, laisse-moi faire.', 'Montre-moi ça. Doucement.'], ['Tiens-toi tranquille.', 'Ne bouge pas. Ça va piquer.'], ['Voyons ça… J\'ai connu pire.', 'Laisse faire quelqu\'un qui a l\'habitude.']],
  heal_mate: [['Viens là, je vais te panser.'], ['Montre ça. Ne fais pas l\'enfant.'], ['À toi, maintenant. Fais voir.']],
  heal_done: [['Voilà, ça tient. Merci.', 'Ça va mieux.'], ['Ça tiendra.', 'C\'est bon. On peut repartir.'], ['Comme neuf. Ou presque.', 'Ça tiendra jusqu\'au prochain coup.']],
  heal_done_hero: [['Voilà. Essaie de ne pas recommencer.', 'Te voilà d\'aplomb.'], ['C\'est fait. Tu tiendras.'], ['Voilà. Tu me dois une bière.']],
  heal_fine: [['Je n\'ai rien, je t\'assure.', 'Ça va, vraiment.'], ['Je n\'ai rien.'], ['Pas une égratignure. Tu t\'inquiètes pour moi ?']],
  heal_fine_hero: [['Mais tu n\'as rien !'], ['Tu n\'as rien. Debout.'], ['Rien de cassé. Tu voulais juste que je m\'occupe de toi ?']],
  heal_none: [['Je n\'ai rien pour panser : ni bandage, ni lin, ni herbes.'], ['Avec quoi ? Il faut des bandages.'], ['Sans bandage, je ne fais pas de miracle. Il faudrait du lin, ou un guérisseur.']],
  heal_out: [['C\'est tout ce que j\'avais… Une bonne nuit fera le reste.'], ['Plus de bandages. Ça devra suffire.'], ['Je n\'ai plus de quoi. Le sommeil fera le reste.']],
  heal_pick: [['Il me faut des plantes. Je vais voir dans les buissons.'], ['Plus de bandage. Je vais trouver des herbes.'], ['Je connais une herbe qui fera l\'affaire. Je reviens.']],
  camp: [['Oh oui, posons-nous.', 'Ici ? C\'est parfait.'], ['Bien. On s\'arrête.', 'Ici, ça ira.'], ['Bon endroit : on voit venir.', 'Je vote pour. On s\'installe.']],
  camp_town: [['Ici, en plein bourg ? Bon… on ne gêne personne.'], ['L\'auberge aurait été mieux. Mais bon.'], ['Camper sous les fenêtres des gens… Ça fera parler.']],
  eat: [['Bonne idée, j\'avais un creux.', 'Merci, je mourais de faim.'], ['Enfin.', 'On mange.'], ['Un ventre plein se bat mieux.', 'Volontiers.']],
  eat_full: [['Je n\'ai pas faim, merci.'], ['J\'ai déjà mangé.'], ['Garde ça pour plus tard, je n\'ai pas faim.']],
  eat_none: [['Je n\'ai plus rien à manger…'], ['Manger quoi ? Mon sac est vide.'], ['Avec plaisir. Il ne manque que la nourriture.']],
  train_go: [['D\'accord, je vais me faire la main.', 'J\'en ai bien besoin.'], ['Bien. J\'ai besoin de cogner.', 'Je m\'y mets.'], ['Un peu d\'exercice, ça ne se refuse pas.', 'Regarde bien, tu vas apprendre.']],
  train_done: [['Ouf… C\'est assez pour aujourd\'hui.'], ['Assez pour aujourd\'hui. La main se fait.'], ['Fini pour aujourd\'hui. On progresse, doucement.']],
  train_full: [['J\'ai déjà mon compte pour aujourd\'hui.'], ['Assez pour aujourd\'hui. Demain.'], ['Plus rien à en tirer aujourd\'hui. Demain, si tu veux.']],
  train_tired: [['Je n\'en peux plus… Laisse-moi souffler.'], ['Trop fatigué%e. Je ne frapperais que du vent.'], ['Mes bras ne suivent plus. Après une bonne nuit.']],
  train_none: [['Il n\'y a pas de place pour moi, là.'], ['Pas de place. Un à la fois.'], ['C\'est déjà pris. J\'attends mon tour.']],
  fight: [['Pas maintenant !'], ['En plein combat ?!'], ['Après. Si on est vivants.']]
});

// La réplique de i pour k ; j : son rang parmi ceux qui répondent. Au même instant, deux des siens ne disent jamais la même phrase : la suivante de son
// humeur, sinon celle d'une autre, sinon il obéit sans un mot ('').
export function orderSay(s, i, k, j = 0) {
  const L = ORDER_SAY[k]; if (!L) return ''; const M = s._os && s._os.t === s.tick ? s._os : (s._os = { t: s.tick, by: {} });
  const m = moodOf(s, i), h = hash2D((s.day | 0) * 24 + ((s.minute / 60) | 0), k.length, (s.seed | 0) ^ 0x0d3a) >>> 0;
  for (let q = 0; q < 3; q++) { const P = L[(m + q) % 3] || L[0]; for (let z = 0; z < P.length; z++) { const x = P[(h + j + i + z) % P.length], by = M.by[x]; if (by === undefined || by === i) { M.by[x] = i; return sexed(s, i, x); } } }
  return '';
}
