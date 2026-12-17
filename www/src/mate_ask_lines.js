// www/src/mate_ask_lines.js — Comment chaque recrue demande, insiste, renonce et répond (pur, données). Une demande n'est jamais tirée au
// hasard : elle naît d'un vrai besoin (mate_ask.js) ; ici, seulement les mots, qui viennent de celui qui parle. Le caractère (hero_traits :
// doux, dur, rusé, et quelques tempéraments qui ont leur manière à eux : gourmand, fier, taciturne, loyal, rêveur, méfiant…), son passé
// (orphelin, marin, déserteur…) et son ancien métier (le chasseur propose de chasser, l'aubergiste de faire la soupe) colorent la phrase.
// %e : « e » au féminin. Choix sans hasard : hash2D sur la graine et l'heure.
import { hash2D } from './state.js';
import { traitsOf } from './hero_traits.js';
import { personOf } from './npc_names.js';

const SOFT = new Set(['gentle', 'pious', 'loyal', 'jovial', 'dreamy']), HARD = new Set(['proud', 'hot', 'grim', 'bold']);
export const moodOf = (s, i) => { const k = traitsOf(s, i).temper.k; return SOFT.has(k) ? 0 : HARD.has(k) ? 1 : 2; }; // 0 doux, 1 dur, 2 rusé
// [doux, dur, rusé] : chaque case, une ou plusieurs phrases.
export const ASK_SAY = Object.freeze({
  food: [['Dis… il ne me reste plus rien à manger. Tu aurais un morceau ?', 'Je n\'ose pas demander, mais mon sac est vide. Tu partagerais ?', 'J\'ai le ventre creux depuis ce matin. Il te reste quelque chose ?'],
    ['J\'ai faim. Mon sac est vide.', 'On mange quand ? Je n\'ai plus rien.', 'Plus une miette dans mon sac. Il faut trouver à manger.'],
    ['Mon sac est vide, et toi, tu as encore des vivres, non ?', 'Si on ne trouve pas à manger, je ne vaudrai plus grand-chose demain.', 'Plus rien à manger de mon côté. On s\'organise ?']],
  meal: [['C\'est l\'heure de manger. On fait une pause ?', 'On s\'arrête un moment pour manger ?'], ['C\'est l\'heure. On s\'arrête et on mange.', 'L\'heure du repas est passée. On s\'arrête, oui ou non ?'],
    ['On marchera mieux le ventre plein. Une halte ?', 'Un repas maintenant, et on repart plus vite. Halte ?']],
  fire: [['Il commence à faire froid. On fait un feu ?', 'Un petit feu, ce serait bien, non ?'], ['Je me gèle. Il nous faut un feu.', 'Pas de feu ? On va crever de froid.'],
    ['Un feu éloignera les bêtes, et le froid avec. On en fait un ?', 'Sans feu, on dormira mal. On en fait un ?']],
  sleep: [['Je tombe de sommeil… On pourrait s\'arrêter pour la nuit ?', 'Mes yeux se ferment tout seuls. On dort ici ?'], ['Je n\'en peux plus. On dort.', 'Encore un pas et je m\'écroule. On s\'arrête.'],
    ['Fatigué%e comme je suis, je ne vaudrai rien en cas de coup dur. On se repose ?', 'Une nuit de sommeil, et je repars du bon pied. On s\'arrête ?']],
  drink: [['J\'ai la gorge sèche. Tu aurais à boire ?', 'Une gorgée d\'eau, ce serait bien…'], ['J\'ai soif. Il faut de l\'eau.', 'Ma gourde est vide, et ma gorge aussi.'],
    ['Sans eau, on n\'ira pas loin. Tu as de quoi boire ?', 'Il faudrait trouver de l\'eau avant la nuit.']],
  heal: [['Ça saigne… Tu aurais un bandage ?', 'Ma plaie ne se referme pas. Tu as de quoi la panser ?'], ['Je saigne. Un bandage, vite.', 'Ça pisse le sang. Tu as un bandage ?'],
    ['Si on ne panse pas ça, ça va s\'infecter. Tu as un bandage ?', 'Je perds du sang. Un bandage maintenant m\'éviterait la fièvre.']],
  pray: [['Le soleil se couche. Tu prierais avec moi ?', 'Une prière avant la nuit, ça nous garderait.'], ['On prie, avant la nuit. Ça ne coûte rien.'], ['Une prière ne fait jamais de mal. Tu viens ?']],
  tale: [['Vous voulez que je vous en raconte une bonne ?', 'Une histoire, pour passer la veillée ?'], ['Je connais une histoire qui fait rire même les loups. Je la raconte ?'], ['Une histoire contre un peu de silence ? Je commence ?']],
  stars: [['Regarde là-haut… tu vois cette étoile, toute seule ?', 'Il fait clair, ce soir. On voit toutes les étoiles. Viens voir.'], ['Lève les yeux, pour une fois.'], ['Tu sais lire les étoiles ? Moi, un peu.']]
});
// Le tempérament qui a sa façon de demander (remplace la phrase de son humeur).
const TEMPER = {
  greedy: { food: 'Mon ventre crie famine ! Un quignon, une pomme, n\'importe quoi !', meal: 'Ça sent l\'heure du repas ! On s\'arrête, dis ?' },
  proud: { food: 'Je ne me plains jamais… mais je n\'ai plus rien à manger.', heal: 'Ce n\'est rien… mais si tu as un bandage, je ne dis pas non.' },
  grim: { food: 'Faim. Plus rien dans le sac.', sleep: 'Faut dormir.', fire: 'Du feu. Maintenant.' },
  loyal: { food: 'Je ne veux pas t\'embêter, chef, mais je n\'ai plus rien à manger.', sleep: 'Je te suivrais au bout du monde, mais là, je tombe de sommeil.' },
  dreamy: { food: 'Je rêve d\'une miche toute chaude… Il te reste quelque chose ?', sleep: 'J\'ai déjà un pied dans mes rêves… On dort ?', fire: 'Un feu… on regarderait les flammes. Tu veux bien ?' },
  thrifty: { food: 'J\'ai tout mangé, jusqu\'à la dernière croûte. Tu as encore des réserves ?' },
  wary: { fire: 'La nuit, sans feu, on ne voit rien venir. On en fait un ?', sleep: 'Je dormirais bien, si quelqu\'un veille.' },
  hardy: { sleep: 'Même moi, je commence à fatiguer. On fait halte ?' },
  jovial: { meal: 'À table, la compagnie ! Enfin… si le chef veut bien.' },
  hot: { meal: 'On mange, oui ou non ? Mon ventre n\'attendra pas.' }
};
const ORIGIN = { // ce que son passé lui fait dire
  orphan: { food: 'J\'ai connu la faim, petit%e. Mais là, ça fait mal.' }, sailor: { drink: 'Un marin sans rien à boire, c\'est un marin mort. Tu as une gorgée ?' },
  deserter: { sleep: 'Je dors mal depuis la guerre, mais là, je tombe. On s\'arrête ?' }, pilgrim: { pray: 'Le jour s\'en va. Prions, comme au sanctuaire ?' }, jester: { tale: 'Mesdames, messieurs, et toi, chef : une histoire !' }
};
// Ce que propose l'ancien métier, quand il peut le faire (ajouté à la demande).
export const HELP = Object.freeze({ hunt: 'Laisse-moi chasser, il y a du gibier par ici.', fish: 'Avec ma ligne, je nous trouve un poisson.', gather: 'Je connais les baies du pays, laisse-moi cueillir.',
  cook: 'Donne-moi ce que tu as, je nous fais une vraie soupe.' });
export const REMIND = Object.freeze({ food: ['Tu ne m\'as pas répondu… j\'ai vraiment faim.', 'Toujours rien à manger ?', 'Je te le redis : je n\'ai plus rien à manger.'],
  meal: ['Alors, cette halte ?', 'On mange, ou pas ?', 'Le repas, on l\'oublie ?'], fire: ['Et ce feu ?…', 'On se les gèle. Ce feu ?', 'Il fait de plus en plus froid.'],
  sleep: ['Je dors debout…', 'Je vais m\'écrouler, je te préviens.', 'Je ne tiendrai plus longtemps.'], drink: ['J\'ai toujours aussi soif.', 'De l\'eau. S\'il te plaît.', 'Ma gorge est en feu.'],
  heal: ['Ça saigne encore.', 'Ce bandage ?', 'La plaie ne se ferme pas.'] });
// Quand personne ne répond : il se sert, il endure, il boude (mate_ask.giveUp choisit).
export const GIVE_UP = Object.freeze({ help: 'Je me suis servi%e dans ton sac. Tu ne disais rien.', endure: 'Tant pis. Je tiendrai.', sulk: 'Bon. Je retiendrai qu\'on ne partage pas, ici.',
  fire: 'Tant pis pour le feu. On grelottera.', sleep: 'Si je tombe en route, ce sera ta faute.', drink: 'Je boirai à la prochaine flaque.', heal: 'Je me débrouillerai avec un bout de chemise.' });
// Ce qu'il répond selon ta réponse : [doux, dur, rusé].
export const REPLY = Object.freeze({
  'food:give': ['Merci… ça me remet d\'aplomb.', 'Pas trop tôt. Merci.', 'Merci. Je m\'en souviendrai.'], 'food:go': ['J\'y vais, je ne serai pas long%e.', 'J\'y vais.', 'Bonne idée. Je reviens avec de quoi manger.'],
  'food:share': ['On partage, comme une vraie famille.', 'Ça, c\'est parler.', 'Équitable. Ça me va.'], 'food:later': ['D\'accord… je tiendrai.', 'Plus tard, plus tard… Toujours plus tard.', 'Soit. Mais pas trop tard.'],
  'food:no': ['Ah… Je vois.', 'Débrouille-toi toi-même, la prochaine fois.', 'Je retiens.'],
  'meal:yes': ['Merci ! On mange mieux assis.', 'Enfin.', 'Bien. On repartira plus vite.'], 'meal:walk': ['Bon, je grignote en marchant.', 'En marchant… Si tu veux.', 'Ça ira, je mange en route.'],
  'meal:later': ['D\'accord, au prochain arrêt.', 'Toujours plus tard.', 'Soit.'],
  'fire:make': ['Je m\'en occupe.', 'J\'y vais.', 'Laisse-moi faire.'], 'fire:hero': ['Merci, chef.', 'Fais vite.', 'Bien.'], 'fire:no': ['Bon… on se serrera.', 'On va geler, mais c\'est toi le chef.', 'Prudent. Mais froid.'],
  'fire:wise': ['Tu as raison, on nous verrait de loin.', 'Hm. Bien vu.', 'Sage. Un feu se voit à une lieue.'],
  'sleep:camp': ['Merci… je m\'endors déjà.', 'Pas trop tôt.', 'Sage décision.'], 'sleep:nap': ['Tu veilles ? Merci… juste un moment.', 'Réveille-moi s\'il y a du grabuge.', 'Un somme, et je suis à toi.'],
  'sleep:push': ['D\'accord… encore un effort.', 'Si je tombe, tu me porteras.', 'Encore un peu, alors. Pas plus.'],
  'drink:give': ['Ah… merci, ça fait du bien.', 'Merci.', 'Merci. J\'en avais besoin.'], 'drink:later': ['Je tiendrai.', 'J\'ai la gorge en feu, mais bon.', 'Pas trop longtemps.'],
  'heal:give': ['Merci. Je me panse tout de suite.', 'Enfin.', 'Merci. Ça évitera la fièvre.'], 'heal:hero': ['Merci… doucement.', 'Serre fort, ça ira.', 'Tu as la main sûre.'],
  'heal:later': ['Je serre les dents.', 'Ça saigne, mais bon.', 'Pas trop longtemps.'],
  'pray:yes': ['Gardez-nous du froid, des loups et des mauvaises gens. Ainsi soit-il.', 'Gardez-nous. C\'est tout.', 'Que les dieux nous gardent… et qu\'ils gardent aussi nos bourses.'],
  'pray:alone': ['Je prierai pour nous deux.', 'Je prie seul%e, alors.', 'Comme tu voudras. Ma prière vaudra pour toi aussi.'], 'pray:no': ['Tu ne crois en rien, toi…', 'Hm.', 'Comme tu veux.'],
  'tale:no': ['Une autre fois, alors.', 'Rabat-joie.', 'Comme tu veux.'], 'stars:no': ['Bonne nuit, alors.', 'Tant pis pour toi.', 'Dors, alors.']
});
export const TALES = Object.freeze(['Un meunier vend son âne trois fois au même marchand. La quatrième fois, c\'est l\'âne qui rachète le meunier !',
  'Il était une fois un loup si vieux qu\'il demandait son chemin aux moutons. Ils l\'ont mené tout droit chez le berger.', 'Mon oncle disait avoir battu un ours à la lutte. Ma tante disait que l\'ours, c\'était elle.',
  'Un chevalier perd son épée dans un puits. Il y descend, trouve un trésor, et remonte sans l\'épée. Il en rit encore.', 'Le roi voulut taxer le vent. Depuis, les moulins tournent la nuit, quand ses percepteurs dorment.',
  'Une sorcière change un voleur en chat. Il vole quand même : du lait, et le cœur de la fermière.']);
export const STARS = Object.freeze(['Celle-là, ma grand-mère l\'appelait l\'Œil du Berger. Elle ne bouge jamais : on retrouve toujours son chemin avec.',
  'On dit que chaque étoile est un feu de camp, très loin, où d\'autres veillent comme nous.', 'Quand j\'étais petit%e, je croyais qu\'on pouvait les cueillir.', 'Tu vois la traînée blanche ? Le chemin des âmes. Un jour, on le prendra tous.']);

const pick = (s, i, L, salt = 0) => L[(hash2D(i, (s.day | 0) * 1440 + (s.minute | 0) + salt, (s.seed | 0) ^ 0x5a1d) >>> 0) % L.length];
export const sexed = (s, i, t) => t.replace(/%e/g, personOf(s, i).sex === 1 ? 'e' : '');

// La demande k de i : son passé, puis son tempérament, puis son humeur ; help : ce que son métier propose d'y faire.
export function askSay(s, i, k, help = '') {
  const T = traitsOf(s, i), o = ORIGIN[T.origin.k], t = TEMPER[T.temper.k], own = (o && o[k]) || (t && t[k]), pool = ASK_SAY[k];
  const line = own || (pool ? pick(s, i, pool[moodOf(s, i)] || pool[0]) : '');
  return sexed(s, i, help ? line + ' ' + help : line);
}
export const remindSay = (s, i, k) => sexed(s, i, (REMIND[k] || REMIND.food)[moodOf(s, i)]);
export const replySay = (s, i, key) => { const L = REPLY[key]; return L ? sexed(s, i, L[moodOf(s, i)] || L[0]) : ''; };
export const taleSay = (s, i) => pick(s, i, TALES, 7);
export const starSay = (s, i) => sexed(s, i, pick(s, i, STARS, 3));
