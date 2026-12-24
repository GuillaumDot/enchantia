// www/src/mate_talk_lines.js — Ce que les compagnons se disent entre eux, et avec les gens du bourg (pur, données). Chaque échange est une
// suite de répliques alternées (le premier, l'autre, le premier…), choisie d'après ce qui est vrai à l'instant : le combat d'où l'on sort, la
// plaie de l'un, la pluie, le pays traversé, le métier laissé, le caractère, ce qu'on pense du héros, l'amitié ou la rancune (mate_talk.js).
// %a : celui qui parle, %b : l'autre, %h : le héros, %w : « ta forge », %m : « ma forge », %t : le bourg, %o : le bourg de l'autre, %n : l'absent,
// %s : un dicton. (m|f) : genre de celui qui parle ; [m|f] : de celui à qui il parle ; {m|f} : du héros. Le choix et l'accord : fitLine.
import { personOf } from './npc_names.js';

export const CHAT = Object.freeze({
  kill: [['Joli coup, tout à l\'heure.', 'Tu l\'occupais. Je n\'ai eu qu\'à frapper.'], ['Où as-tu appris à frapper comme ça ?', 'Nulle part. J\'ai eu peur, c\'est tout.', 'Alors garde ta peur. Elle te va bien.'],
    ['Il était coriace, celui-là.', 'Moins que toi.'], ['Tu as frappé avant même que je lève mon arme.', 'Tu me remercieras à l\'auberge.', 'Un verre. Un seul.']],
  beast: [['Cette bête ne mordra plus personne.', 'Pauvre bête, quand même.', 'Tu diras ça à mes mollets.'], ['J\'ai encore son souffle dans le cou.', 'Moi, j\'ai encore son odeur.']],
  assist: [['Sans toi, il m\'échappait.', 'Sans toi, il me tuait. On est quittes.'], ['On commence à se battre comme une vraie bande.', 'Il était temps.']],
  steal: [['Celui-là était à moi.', 'Il fallait frapper plus vite.'], ['Tu attends toujours que je l\'aie usé pour le finir ?', 'J\'appelle ça bien choisir son moment.']],
  revive: [['Je te dois la vie, %b.', 'Tu me dois surtout un repas.', 'Marché conclu.'], ['J\'ai bien cru y rester.', 'Pas tant que je suis là.']],
  heal: [['Merci pour le bandage.', 'Garde-le propre. Je ne recouds pas deux fois.'], ['Tu as la main douce, pour panser.', 'C\'est toi qui as la peau dure.']],
  down: [['Tu m\'as fait une belle peur.', 'Je me suis fait une belle peur aussi.'], ['Quand tu es [tombé|tombée], je n\'ai plus rien vu d\'autre.', 'Je suis debout. Regarde devant toi.']],
  win: [['Tout le monde est entier ?', 'Compte mes doigts, on verra.'], ['On en a réchappé, cette fois.', 'On en réchappera la prochaine.'], ['J\'ai encore les mains qui tremblent.', 'Les miennes aussi. Ça passe en marchant.']],
  death: [['On marche trop en silence, depuis %n.', 'Personne ne sait quoi dire.', 'Alors disons son nom, de temps en temps.'], ['%n aurait eu un mot pour rire, là.', 'Tais-toi. Ou raconte-moi encore.']],
  hurt: [['Tu boites. Appuie-toi sur moi.', 'Ça ira. Marche.'], ['Montre-moi cette blessure.', 'Elle est moins laide que toi.', 'Bon. Tu vas vivre.'], ['Tu serres les dents depuis un moment.', 'Si je les desserre, je crie.']],
  tired: [['On a assez marché pour deux jours.', 'Dis-le à %h.', 'Dis-le, toi. Tu as plus de courage.'], ['Tu dors en marchant.', 'Je me repose les yeux.'], ['Quand on s\'arrêtera, je ne me relèverai plus.', 'Je te porterai. Une heure, pas plus.']],
  hungry: [['Tu entends ? C\'est mon ventre.', 'Je croyais que c\'était un ours.'], ['À quoi tu penses ?', 'À une soupe au lard.', 'Tais-toi, tu me fais mal.'], ['S\'il ne reste qu\'un quignon, on partage ?', 'On partage. Moitié pour moi, moitié pour moi.']],
  thirsty: [['J\'ai la langue comme du cuir.', 'La mienne, c\'est du bois.'], ['Si on croise un ruisseau, je le bois en entier.', 'Laisse-m\'en la moitié.']],
  cold: [['Je ne sens plus mes doigts.', 'Souffle dedans, et marche.'], ['Rapproche-toi, on aura moins froid.', 'Si ça se sait, je nie tout.']],
  rain: [['Encore cette pluie.', 'Ça lave les bottes.'], ['Tu aimes la pluie, toi ?', 'Sous un toit, oui.'], ['On laisse des traces partout, avec cette boue.', 'Qu\'on nous suive. On aura de la compagnie.']],
  storm: [['Compte, entre l\'éclair et le tonnerre.', 'J\'ai compté deux.', 'Alors marche plus vite.'], ['Reste loin des arbres.', 'Et toi loin de moi, avec ta ferraille.']],
  snow: [['Enfant, j\'aimais la neige.', 'Moi aussi. J\'avais des bottes.'], ['On ne voit plus le chemin.', 'Mets tes pas dans les miens.']],
  dawn: [['J\'aime cette heure. Tout est encore propre.', 'Moi, j\'aimais mon lit.'], ['Bien dormi ?', 'Une racine dans le dos, un caillou sous l\'oreille. Comme un roi.']],
  dusk: [['Regarde ce ciel.', 'Je regarde les buissons. C\'est là que ça bouge.'], ['Encore un jour de gagné.', 'Ne dis pas ça avant la nuit.']],
  night: [['Tu as peur du noir ?', 'Du noir, non. De ce qu\'il y a dedans.'], ['Parle plus bas.', 'Pourquoi ?', 'La nuit écoute.'], ['Tu sais compter les étoiles ?', 'Jusqu\'à ce que je m\'endorme.']],
  wood: [['On dirait que les arbres se referment derrière nous.', 'Alors ne te retourne pas.'], ['Ça sent la résine. J\'aime ça.', 'Moi, je trouve que ça sent le loup.'], ['Tu sais reconnaître les champignons ?', 'Ceux qui tuent, oui. Après coup.']],
  marsh: [['Si je m\'enfonce, tire-moi par les bras.', 'Par les cheveux, c\'est plus court.'], ['Quelque chose a bougé dans cette eau.', 'Des bulles.', 'Des bulles avec des yeux.']],
  high: [['D\'ici, on voit presque chez moi.', 'Où ça ?', 'Derrière la brume. Crois-moi.'], ['Ne regarde pas en bas.', 'Trop tard.']],
  open: [['On nous voit de loin, ici.', 'Nous aussi, on voit loin.'], ['Un jour, je voudrais un bout de pré comme celui-ci.', 'Avec des moutons ?', 'Avec personne.']],
  shore: [['Tu sais nager ?', 'Comme une enclume.'], ['J\'ai toujours voulu voir l\'autre rive.', 'Elle est comme celle-ci, avec d\'autres ennuis.']],
  town: [['Des murs, un puits, du pain. Que demander de plus ?', 'Un lit.'], ['Garde la main sur ta bourse.', 'Elle est vide.', 'Alors garde la main sur la mienne.'], ['Tu crois qu\'on a l\'air de quoi, à %t ?', 'De gens qui ont dormi dehors.']],
  home: [['Te voilà chez toi, %b.', 'Ça paraît plus petit qu\'avant.'], ['C\'est ici que tu as grandi ?', 'À deux rues. La porte grinçait.', 'Toutes les portes grincent.'], ['Tu veux passer voir les tiens ?', 'Si %h nous laisse le temps.']],
  fire: [['Raconte quelque chose.', 'Il était une fois quelqu\'un qui voulait dormir.', 'Elle est courte, ton histoire.'], ['Ma mère disait qu\'il ne faut jamais dormir sans feu.', 'Elle avait raison, la tienne.'], ['Chez nous, on dit : « %s »', 'Chez nous aussi. Personne n\'écoute.'],
    ['Tu crois qu\'on mangera chaud demain ?', 'Si personne ne brûle le ragoût, oui.'], ['Tu ronfles, tu sais.', 'Moi ? Jamais.', 'Demande aux loups. Ils sont partis.']],
  jobLow: [['Tu penses encore à %w ?', 'Moins qu\'avant. On s\'habitue au grand air.'], ['Tu avais quoi, avant de prendre la route ?', 'J\'avais %m. Et le dos en miettes.', 'Tu as gardé le dos.']],
  jobHigh: [['Tu penses encore à %w ?', 'Chaque matin, avant d\'ouvrir les yeux.', 'Tu y retourneras.'], ['Tu ne dis plus rien.', 'Je pensais à %m.', 'Parle-m\'en, si ça t\'aide.']],
  smith: [['Tu saurais redresser cette lame ?', 'Avec une enclume et une heure, oui.', 'J\'ai une pierre et cinq minutes.']],
  hunter: [['Comment tu fais, pour marcher sans bruit ?', 'Je regarde où tu poses les pieds, et je les pose ailleurs.']],
  miner: [['Tu n\'avais pas peur, sous la terre ?', 'Du noir, non. Du silence, oui.']],
  farmer: [['Qui s\'occupe de ta terre, à présent ?', 'Les corbeaux, je suppose.']],
  fisher: [['C\'est vrai que tu parlais aux poissons ?', 'Ils répondent moins que toi.']],
  innkeeper: [['À l\'auberge, c\'était quoi, le pire client ?', 'Celui qui chante. Toujours celui qui chante.']],
  priest: [['Tu pries encore ?', 'Pour vous tous. Ça prend du temps.']],
  merchant: [['Combien tu me vendrais ?', 'Avec ou sans les bottes ?']],
  watch: [['Le guet, c\'était comment ?', 'Debout, dans le froid, à regarder une porte.', 'Comme ici, sans la porte.']],
  herbalist: [['Elle sert à quoi, cette herbe ?', 'À guérir, ou à tuer. C\'est une question de dose.', 'Je préfère ne pas y goûter.']],
  mage: [['Tu pourrais changer quelqu\'un en crapaud ?', 'Avec toi, la moitié du travail est faite.']],
  mason: [['Tu touches toujours les murs, en passant.', 'Je regarde s\'ils tiendront.', 'Et alors ?', 'Ne t\'appuie pas.']],
  logger: [['Tu choisis comment, l\'arbre à abattre ?', 'Je prends celui qui ne tombera pas sur moi.']],
  groom: [['Les chevaux, ça te manque ?', 'Ils se plaignaient moins que vous.']],
  scout: [['Comment tu sais où on va ?', 'La mousse, le vent, et beaucoup d\'aplomb.']],
  beggar: [['Tu dormais dehors, avant ?', 'Toujours. Mais il n\'y avait personne à côté.']],
  t_hot: [['Respire. Personne ne t\'a rien fait.', 'Pas encore.']], t_greedy: [['Tu manges encore ?', 'Je goûte. C\'est pour vous protéger.']],
  t_thrifty: [['Tu comptes encore tes pièces ?', 'Elles ne se comptent pas toutes seules.']], t_dreamy: [['À quoi tu penses ?', 'À une chanson. J\'ai perdu la fin.']],
  t_curious: [['Tu poses toujours autant de questions ?', 'Pourquoi, ça te gêne ?']], t_jovial: [['Comment tu fais, pour rire de tout ?', 'J\'ai essayé de pleurer. C\'est plus fatigant.']],
  t_grim: [['Tu ne dis pas grand-chose.', '…', 'Voilà. C\'est ce que je disais.']], t_sly: [['D\'où sort cette bourse ?', 'Elle cherchait quelqu\'un.']],
  t_proud: [['Tu as de la boue sur l\'épaule.', 'Sur moi, ça s\'appelle une décoration.']], t_wary: [['Tu regardes encore derrière nous ?', 'Quelqu\'un doit bien le faire.']],
  t_gentle: [['Tu donnes toujours ta part ?', 'Elle est meilleure quand on la donne.']], t_loyal: [['Et si %h se trompait de chemin ?', 'Alors on se trompera ensemble.']],
  t_hardy: [['Tu n\'es jamais [fatigué|fatiguée] ?', 'Je le serai quand on sera arrivés.']], t_bold: [['Un jour, tu vas te faire tuer.', 'Un jour, oui. Pas aujourd\'hui.']],
  t_stoic: [['Ça ne te fait jamais rien, tout ça ?', 'Si. Mais ça ne regarde que moi.']], t_pious: [['Tu crois qu\'on nous regarde, de là-haut ?', 'Je l\'espère. Et qu\'on détourne les yeux, parfois.']],
  heroUp: [['On a bien fait de suivre %h.', 'Redemande-moi ça à la fin du mois.'], ['Tu mourrais pour %h, toi ?', 'J\'aimerais mieux vivre pour. Mais oui.']],
  hero: [['%h sait où on va ?', 'Mieux que nous, j\'espère.'], ['Tu {le|la} trouves comment, {notre chef|notre cheffe} ?', 'Vivant{|e}. C\'est déjà beaucoup.']],
  heroLow: [['Tu lui fais confiance, toi, à %h ?', 'Parle moins fort.'], ['On n\'a pas vu la couleur d\'une pièce depuis longtemps.', 'Attends le prochain bourg. Après, on verra.']],
  friend: [['Si je tombe, tu prendras mes bottes ?', 'Elles sont trop petites. Alors ne tombe pas.'], ['Quand tout ça sera fini, on ouvre une auberge ?', 'Toi aux tables, moi aux fourneaux.', 'Alors personne ne viendra.'],
    ['Je dors mieux quand c\'est toi qui veilles.', 'Et moi je t\'écoute ronfler.'], ['Tiens, j\'ai gardé ça pour toi.', 'Une noix ?', 'La meilleure du lot.']],
  rival: [['Tu marches sur mes talons.', 'Marche plus vite.'], ['Tu comptes parler longtemps ?', 'Jusqu\'à ce que tu partes.'], ['C\'était mon morceau de pain.', 'Il n\'y avait pas ton nom dessus.'], ['Ne me tourne pas autour.', 'Rassure-toi. Je t\'évite.']],
  pet: [['Cette bête me regarde manger.', 'Elle attend que tu faiblisses.'], ['Tu crois qu\'elle comprend ce qu\'on dit ?', 'Souvent mieux que toi.']],
  small: [['D\'où tu viens, au juste ?', 'De %o. Tu connais ?', 'J\'y ai perdu un chapeau.'], ['J\'ai mal aux pieds.', 'Tout le monde a mal aux pieds.'], ['Tu sais ce que je ferais, avec mille cuivres ?', 'Tu les perdrais en une nuit.', 'Oui, mais quelle nuit.'],
    ['Tu chantais quoi, tout à l\'heure ?', 'Une chanson de chez moi.', 'Elle est triste.', 'Elles le sont toutes.'], ['Si tu pouvais être ailleurs, là, tout de suite ?', 'Dans un bain chaud.', 'Tu en aurais besoin.'], ['Tu as déjà vu un wyrm ?', 'Un jour. De loin.', 'Et alors ?', 'Et alors, je cours encore.'],
    ['Qui a mangé le dernier morceau de fromage ?', 'Quel fromage ?'], ['Tu te souviens de ton premier jour avec nous ?', 'Tu tenais ton sac à deux mains.', 'Je le tiens encore.'], ['Tu as entendu ce bruit ?', 'C\'était moi. Pardon.']]
});
// Le troisième, qui n'a pu s'empêcher d'écouter.
export const THIRD = Object.freeze({ warm: ['Et moi, on ne me demande rien ?', 'On vous entend jusqu\'à la mer.', 'Là, je suis d\'accord.', 'Vous avez fini, tous les deux ?', 'Gardez votre souffle pour la marche.'], cold: ['Assez. On nous entendrait à une lieue.', 'Vous réglerez ça plus tard.', 'Vous allez me donner mal au crâne.'] });
// La dispute : quatre répliques, puis on se tourne vers le héros. Sa sentence : à qui il donne raison, à l'autre, aux deux, la poignée de main.
export const QUARREL = Object.freeze([['Tu as pris plus que ta part, l\'autre jour.', 'J\'ai pris ce que j\'avais gagné.', 'Gagné ? En restant derrière ?', 'Répète un peu.'], ['Tu t\'es [endormi|endormie] à ta garde.', 'Et toi, tu n\'as pas vu que je veillais.', 'On aurait pu se faire égorger.', 'Par tes ronflements, peut-être.'],
  ['La prochaine fois, reste à ta place.', 'Ma place était devant toi. Tu reculais.', 'Je ne recule jamais.', 'Alors tu marches à l\'envers.'], ['Tu fais du bruit comme une charrette.', 'Et toi, tu te plains comme un essieu.', 'On va se faire repérer à cause de toi.', 'Alors commence par te taire.']]);
export const JUDGE = Object.freeze({ ask: ['%h, dis-lui quelque chose.', 'Tranche, %h. Moi, j\'ai fini de parler.', '%h, c\'est [lui|elle] ou moi.'], win: ['Merci. Il fallait que quelqu\'un le dise.', 'Tu vois ? %h l\'a dit.'], lose: ['Je m\'en souviendrai.', 'Très bien. Je me tais.'],
  both: ['… D\'accord. On marche.', 'Bon. J\'ai dit ce que j\'avais à dire.'], hand: ['Bon. Ta main.', 'Sans rancune, alors.'], hand2: ['Sans rancune.', 'Pour cette fois.'], no: ['Plutôt serrer la patte d\'un ours.', 'Pas aujourd\'hui.'] });
// Un compagnon et un habitant : v : c'est l'habitant qui commence, m : le compagnon.
export const TOWN = Object.freeze({
  home: { v: [['%b ! Te revoilà.', 'Je ne fais que passer, avec %h.', 'Tu as maigri. Passe manger.'], ['Tiens, %b. On te croyait [mort|morte].', 'Pas encore. Et ici ?', 'Toujours pareil.'], ['Alors, la route ?', 'Longue. Et ici, c\'est petit, tout à coup.'], ['Ta place est vide, tu sais.', 'Garde-la-moi encore un peu.']] },
  fresh: { v: [['Alors c\'est vrai, tu suis %h ?', 'C\'est vrai. Et je ne regrette pas.'], ['Tu pars pour de bon ?', 'On verra. Garde un œil sur ma porte.', 'Comme sur la mienne.'], ['Et ton ouvrage, qui va le faire ?', 'Quelqu\'un de plus jeune.'], ['Tu vas nous manquer, [grand|grande] bavard[|e].', 'Une semaine, pas plus.']], m: [['Si on te demande où je suis…', 'Avec %h. Tout le bourg le sait déjà.']] },
  kin: { v: [['Tu manges à ta faim, au moins ?', 'Oui. Ne t\'inquiète pas.', 'Je m\'inquiète quand même.'], ['Reviens-nous [entier|entière].', 'Promis.'], ['Tu dors où, la nuit ?', 'Près du feu. Au chaud.', 'Près du feu… Prends ma couverture.']] },
  trade: { m: [['Tu travailles encore comme ça, toi ?', 'Comme mon père. Ça tient, non ?', 'Ça tient. J\'aurais fait pareil.'], ['C\'était mon métier, tu sais.', 'Alors tu sais ce que ça coûte.']] },
  shop: { m: [['Combien, pour ça ?', 'Pour toi ? Le double.', 'Toujours le mot pour rire.'], ['Les affaires vont bien ?', 'Elles iraient mieux si tu achetais.']] },
  guard: { v: [['Les armes restent au fourreau, ici.', 'On connaît la règle.'], ['Vous êtes combien, dans votre troupe ?', 'Assez pour rentrer entiers.']], m: [['La nuit a été calme ?', 'Deux ivrognes et un chat.', 'Une bonne nuit, donc.'], ['Rien vu passer, sur la route ?', 'Des marchands. Et vous.']] },
  inn: { m: [['Il te reste une table ?', 'Et de la soupe. Dis à %h d\'entrer.'], ['C\'est quoi, cette odeur ?', 'Le ragoût.', 'Alors on reste.']] },
  farmer: { m: [['La terre donne, cette année ?', 'Elle donne ce qu\'elle veut.', 'Comme partout.'], ['Il va geler, tu crois ?', 'Mes genoux disent que oui.', 'Mieux vaut écouter ses genoux.'], ['Belles bêtes, par ici.', 'Regarde-les, mais ne les compte pas. Ça porte malheur.']] },
  smith: { m: [['Tu aurais une pierre à aiguiser ?', 'Celle-là. Rends-la-moi sèche.', 'Merci.'], ['Il fait bon, près de ta forge.', 'Reviens en été, on en reparle.']] },
  beggar: { v: [['Une piécette ?', 'Je n\'ai rien sur moi. Tiens bon.'], ['Tu as l\'air d\'avoir bon cœur, toi.', 'Bon cœur, bourse vide.']] },
  child: { v: [['Vous êtes des héros ?', 'Des marcheurs. Avec mal aux pieds.', 'Moi, je serai (un héros|une héroïne).'], ['C\'est vrai que tu as tué un ours ?', 'Un petit.', 'Un ours, c\'est jamais petit !'], ['Je peux toucher ton couteau ?', 'Non.', 'Même pas le manche ?']] },
  small: { v: [['Vous venez de loin ?', 'D\'assez loin pour avoir mal aux pieds.'], ['C\'est toi qui marches avec %h ?', 'Depuis un moment, oui.', 'Fais attention à toi.']], m: [['Quoi de neuf, par ici ?', 'Rien. Et c\'est très bien comme ça.'], ['On peut boire à votre puits ?', 'L\'eau est à tout le monde. La corde est à moi.'], ['C\'est toujours aussi calme ?', 'Attends la nuit.'], ['On cherche du pain, à cette heure-ci.', 'Suis ton nez.']] }
});
export const REPORT = Object.freeze(['%n vient de me dire : « %q »', 'J\'ai causé avec %n. « %q »', 'Tu sais ce que raconte %n ? « %q »']);
// Un compagnon qui se mêle de ce que le héros dit à un habitant (mate_voice.js) ; %b : l'habitant.
export const ASIDE = Object.freeze({
  hire: ['Bienvenue dans la troupe, %b.', 'Une bouche de plus à nourrir. Bienvenue.', 'Tu verras, %b, on s\'y fait.'], market: ['Trop cher, si tu veux mon avis.', 'Regarde bien la marchandise, %h.', 'J\'ai vu mieux ailleurs. Et moins cher.'],
  news: ['On m\'a dit la même chose sur la route.', 'Les nouvelles vont plus vite que nous.', 'Ça ne me dit rien qui vaille.'], work: ['Un travail honnête, ça nous changera.', 'Dis oui, %h. On a besoin de cuivre.', 'Je connais ce genre de service. Ça finit toujours par mordre.'],
  hot: ['%h… pas ici. Tout le monde regarde.', 'Ça va mal finir, cette histoire.', 'Je surveille la rue. Fais vite.'], way: ['Je connais ce chemin. Il monte.', 'Je retiens, au cas où tu te perdrais.'], known: ['On se connaît, %b et moi.', '%b est quelqu\'un de droit. Tu peux me croire.'],
  who: ['Moi, c\'est %a. Puisque personne ne me présente.', 'N\'aie pas peur, %b. On ne mord pas.'], court: ['Je vais regarder ailleurs.', 'Bon. Je tiens la chandelle, alors.'], kind: ['C\'est bien, ce que tu fais là.', 'Voilà pourquoi je te suis.'] });
export const TIES = Object.freeze({ amis: ['%n ? Je lui confierais mon sac.', 'Avec %n, je dors tranquille.'], rivaux: ['%n… Qu\'on marche loin l\'un de l\'autre, c\'est mieux.', 'Ne me parle pas de %n.'], '': ['%n, ça va. On se fait l\'un à l\'autre.', '%n ? On apprend à se connaître.'], none: ['Quels autres ? Il n\'y a que toi et moi.'] });

const TU = { ma: 'ta', mon: 'ton', mes: 'tes' };
// La réplique t dite par a à b, accordée et remplie. o : { t, o, n, s, w (« ma forge »), q }.
export function fitLine(s, t, a, b, o = {}) {
  if (!t) return ''; const A = personOf(s, a), B = b >= 0 ? personOf(s, b) : A, H = s.playerIdx >= 0 ? personOf(s, s.playerIdx) : A, w = o.w || '';
  return t.replace(/\(([^()|]*)\|([^()|]*)\)/g, (_, m, f) => (A.sex ? f : m)).replace(/\[([^\][|]*)\|([^\][|]*)\]/g, (_, m, f) => (B.sex ? f : m)).replace(/\{([^{}|]*)\|([^{}|]*)\}/g, (_, m, f) => (H.sex ? f : m))
    .replace(/%([abhwmtonsq])/g, (_, k) => (k === 'a' ? A.first : k === 'b' ? B.first : k === 'h' ? H.first : k === 'm' ? w : k === 'w' ? w.replace(/^\S+/, (x) => TU[x] || x) : o[k] || '')).replace(/^\S/, (c) => c.toUpperCase());
}
