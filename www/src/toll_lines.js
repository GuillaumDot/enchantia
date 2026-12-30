// www/src/toll_lines.js — Ce qu'on dit à qui vient de baisser les armes (pur, 0 DOM/Three/aléa), selon ce qu'il a fait : le garde, le blessé, un
// proche, un passant, le brigand qui a pris sa reddition. Rangées par gravité : 0 personne n'a rien, 1 des bleus, 2 un blessé grave, 3 un mort.
import { hash2D } from './state.js';
import { personOf } from './npc_names.js';
import { traitsOf } from './hero_traits.js';

const L = Object.freeze({
  guard: [['Personne n\'a rien. Range ça, et rentre chez toi.', 'Tu as bien fait d\'arrêter. Personne n\'est blessé, on en reste là.'], ['Tu t\'es rendu, c\'est noté. Mais il y a des bleus à payer.', 'Bas les armes, bien. Maintenant, tu réponds de ces coups.'],
    ['Te rendre ne refermera pas cette plaie. Tu viens avec moi.', 'Tout ce sang, c\'est toi. Lever les mains ne l\'efface pas.'], ['Tu lèves les mains devant un mort. Trop tard.', 'Quelqu\'un est mort. Se rendre n\'y change rien.']],
  care: [['Tu tiens à peine debout. Assieds-toi, on va te panser.', 'Il se vide. Du linge, vite !'], ['On te panse d\'abord. On s\'expliquera après.', 'Appuie là. Plus fort. Le reste attendra.']],
  victim: [null, ['Tu frappes d\'abord et tu te rends après ? Bien commode.', 'Ça va, je tiens debout. Pas grâce à toi.', 'Tu as cogné pour rien. Je m\'en souviendrai.'], ['Je saigne, et il faudrait te dire merci d\'avoir arrêté ?', 'Tu m\'as ouvert la peau. Lève les mains tant que tu veux.', 'Je ne sens plus mon bras. C\'est toi qui as fait ça.']],
  kin: [null, null, ['Qu\'est-ce que tu lui as fait ?! Ne t\'approche plus !', 'Il se rend ? Et le sang par terre, il se rend aussi ?'], ['Assassin ! Et tu respires encore !', 'Tu as du sang plein les mains, et tu les lèves ?!']],
  folk: [['Bon. Tout le monde est entier. On respire.', 'C\'est fini ? Tant mieux.'], ['C\'est ça, baisse les yeux.', 'Il y a mieux à faire que se battre ici.'], ['Reculez… vous avez vu tout ce sang ?', 'Il se rend, oui. Mais regardez l\'autre.'], ['Il y a un mort. Ne le lâchez pas des yeux.', 'Emmenez les petits. Qu\'ils ne voient pas ça.']],
  band: [null, null, ['Tu as salement amoché un des nôtres. Ça va te coûter.', 'Un des miens rampe, à cause de toi. Estime-toi heureux.'], ['Tu en as tué un. On te laisse vivre pour que tu y penses.', 'On enterrera quelqu\'un ce soir. Va-t\'en avant que je change d\'avis.']]
});
const SOFT = { victim: ['C\'est… c\'est fini ? Tu ne frapperas plus ?', 'Aide-moi à me lever, au moins.'], folk: ['Il s\'est arrêté, c\'est déjà ça. Occupez-vous du blessé !', 'Du linge, vite, il saigne !'] };

// La phrase de i à who (rôle r, gravité g), ou ''. k : la k-ième au choix, quand un voisin vient de dire la première.
export function tollLine(s, i, who, r, g, k = 0) {
  const A = L[r] && L[r][Math.min(g, L[r].length - 1)]; if (!A) return ''; const h = hash2D(i, who + s.day * 7, s.seed ^ 0x70) >>> 0, t = traitsOf(s, i).temper.k;
  const B = g === 2 && SOFT[r] && /^(gentle|pious|loyal|wary)$/.test(t) ? SOFT[r] : A, x = B[(h + k) % B.length];
  return personOf(s, who).sex === 1 ? x.replace('Tu t\'es rendu,', 'Tu t\'es rendue,').replace(/^Il se rend/, 'Elle se rend').replace(/^Il se vide/, 'Elle se vide').replace(/^Il s'est arrêté/, 'Elle s\'est arrêtée') : x;
}
