// www/src/boss_lines.js — Ce que se disent le patron et celui qui travaille pour lui, et ceux qui font route ensemble (pur, 0 DOM/Three/
// aléa). Données seules : tours de main de chaque métier (appris jour après jour à l'ouvrage, avec leur geste knack.FAM et le savoir
// de lore.js quand il existe), tâches du jour que le patron confie (de vraies quêtes : quests.js), répliques d'embauche, de reproche, de
// renvoi, de paie, et la conversation de la route. Les mêmes phrases servent au héros et aux habitants entre eux.

// Tours de main : [nom, ce que dit le patron, points de geste, savoir (lore.LKEY) ou ''] — appris au 1er, 3e et 6e jour d'ouvrage.
import { TX } from './textile_jobs.js';
export const TECH = Object.freeze({
  smith: [['Le fer qui parle', 'Regarde la couleur, pas le sablier : rouge cerise pour battre, jaune paille pour souder. Le fer te dit quand.', 30, ''],
    ['Laisser tomber le marteau', 'Ne pousse pas le marteau, laisse-le tomber. C\'est son poids qui forge ; toi, tu le guides.', 40, ''],
    ['La trempe à l\'huile', 'Une lame se trempe à l\'huile, pas à l\'eau : elle casse moins. Et on ne bat jamais un fer qui pâlit.', 50, 'forge']],
  miller: [['La meule qui chante', 'Écoute la meule : si elle grince, elle est trop serrée et elle cuit la farine.', 30, ''],
    ['Le grain sec', 'On ne moud jamais un grain humide : il colle, il moisit, et la farine part au cochon.', 40, ''], ['La pâte qui repose', 'Une pâte qu\'on laisse reposer lève toute seule. La patience, c\'est la moitié du pain.', 50, 'cook']],
  farmer: [['Faucher à ras', 'Le geste vient de la hanche, pas du bras. Comme ça, tu tiens la journée.', 30, ''],
    ['Lire le ciel', 'Hirondelles basses et vent d\'ouest : on rentre le foin avant midi.', 40, ''], ['La terre qui repose', 'Une terre qu\'on ne laisse jamais reposer finit par ne plus rien donner. Une année sur trois, la jachère.', 50, 'boar']],
  fisher: [['L\'heure du poisson', 'Le poisson monte à l\'aube et au soir. Le reste du jour, il boude au fond.', 30, 'fish'],
    ['Le nœud du pêcheur', 'Ce nœud-là ne glisse pas, même mouillé. Fais-le dix fois, les yeux fermés.', 40, ''], ['La nasse au courant', 'La nasse se pose bouche vers l\'aval : le poisson remonte et se jette dedans.', 50, '']],
  logger: [['L\'entaille du côté qui penche', 'Un arbre s\'abat du côté où il penche. Entaille d\'abord de ce côté.', 30, 'wood'],
    ['Le bois qui sonne creux', 'Frappe le tronc du plat : s\'il sonne creux, il est pourri dedans. Celui-là, tu le laisses.', 40, ''], ['Fendre dans le fil', 'On fend dans le fil du bois, jamais en travers. La bûche s\'ouvre toute seule.', 50, '']],
  miner: [['La veine qui sonne clair', 'La bonne veine sonne clair sous la pioche. Si ça sonne sourd, tu tapes dans la pierre morte.', 30, 'ore'],
    ['Étayer avant de piquer', 'On étaie avant de piquer plus loin. Le plafond ne prévient qu\'une fois.', 40, ''], ['Écouter la roche', 'Quand la roche craque comme du pain sec, tu sors. Sans discuter.', 50, '']],
  mason: [['Le lit de la pierre', 'Une pierre se pose comme elle a dormi dans la carrière, à plat sur son lit. Sinon elle éclate au gel.', 30, ''],
    ['Le mortier gras', 'Trois de sable pour une de chaux, et l\'eau petit à petit. Un mortier maigre ne tient pas l\'hiver.', 40, ''], ['Le fil à plomb', 'Un mur se monte au fil à plomb, pas à l\'œil. L\'œil ment toujours un peu.', 50, 'ore']],
  hunter: [['Le vent dans la figure', 'Approche toujours le vent dans la figure. La bête te sent bien avant de te voir.', 30, 'stag'],
    ['Dépecer sans trouer', 'La lame à plat, le tranchant vers la chair, jamais vers la peau. Une peau trouée ne vaut plus rien.', 40, ''], ['Le collet sur la sente', 'Un collet se pose sur la sente, pas à côté, et frotté de terre.', 50, 'trap']],
  groom: [['Parler bas', 'Parle bas, et toujours la même chanson. Un cheval aime ce qu\'il connaît.', 30, ''],
    ['La main sous le museau', 'On ne regarde pas une bête dans les yeux tant qu\'elle n\'a pas mangé dans ta main.', 40, 'tame'], ['Curer le sabot', 'Le sabot se cure chaque soir. Un caillou oublié, et c\'est la boiterie.', 50, '']],
  merchant: [['Le premier prix', 'Le premier qui dit un prix a déjà perdu. Laisse parler l\'autre, et regarde ses mains.', 30, 'haggle'],
    ['Le poids juste', 'La balance juste, toujours. Un client volé ne revient pas, et il le dit à dix autres.', 40, ''], ['Le client qui hésite', 'Celui qui hésite, tu ne le presses pas : tu lui parles d\'autre chose, il revient tout seul.', 50, '']],
  innkeeper: [['Le sel à la fin', 'Le sel se met à la fin, la graisse au début. Une viande qui repose reste tendre.', 30, 'cook'],
    ['La bière sans mousse', 'On penche le pichet, on verse le long du bord. La mousse, c\'est de la bière qu\'on donne.', 40, ''], ['Celui qui a trop bu', 'Celui qui a trop bu, tu lui sers de l\'eau dans un pichet de bière, et tu le raccompagnes à la porte en souriant.', 50, 'haggle']],
  priest: [['Serrer puis desserrer', 'Serre la plaie, puis desserre au bout d\'une heure : sinon le membre meurt.', 30, 'herbs'],
    ['Laver avant de bander', 'Laver la plaie à l\'eau bouillie avant de bander. La saleté tue plus que la lame.', 40, ''], ['Les mots qui apaisent', 'Au chevet, on parle doucement et on ne ment jamais : le malade le sent.', 50, '']],
  herbalist: [['La décoction à petit feu', 'Une décoction se fait à petit feu : l\'eau qui bout tue la plante avant qu\'elle donne.', 30, 'brew'],
    ['Cueillir au matin', 'Les simples se cueillent au matin, après la rosée : c\'est là qu\'elles ont toute leur force.', 40, 'herbs'], ['La tige tachée', 'Regarde toujours la tige. Tachée de rouge : jamais. Ni pour toi, ni pour personne.', 50, '']],
  mage: [['Le cercle fermé', 'Un cercle qui ne se ferme pas laisse tout sortir. Repasse toujours sur le point de départ.', 30, ''],
    ['La craie et le souffle', 'On trace en retenant son souffle. Une main qui tremble, c\'est un trait qui ment.', 40, ''], ['La rune lue à l\'envers', 'Lis toujours la rune à l\'envers avant de la tracer. Ce qu\'elle cache se voit là.', 50, 'wyrm']],
  foreman: [['Pousser du dos', 'La berline se pousse du dos et des jambes, pas des bras. Les bras, tu en auras besoin demain.', 30, ''],
    ['La berline qui penche', 'Si la berline penche, tu lâches. Elle tombera seule ; toi, tu restes entier.', 40, ''], ['Le grisou qui siffle', 'Le grisou ne sent rien. Mais la lampe baisse et la roche siffle : tu remontes, et tu cries.', 50, 'ore']],
  mayor: [['Garde haute', 'Garde haute, toujours. Celui qui frappe pour faire peur lâche pied si tu tiens trois coups.', 30, 'bandit'],
    ['La ronde qui change', 'On ne fait jamais la ronde deux fois à la même heure. Le voleur, lui, compte.', 40, ''], ['Lire un visage', 'Regarde les mains et les yeux, pas les habits. Les habits, ça s\'achète.', 50, '']],
  ...TX.tech
});

// Tâches du jour : [genre, clé (objet, ou lieux possibles), nombre, ce que dit le patron]. Rapportées avant la fin de la journée.
const DLV = ['haches', 'saules', 'brumeval', 'relais', 'moulin'];
export const MIS = Object.freeze({
  smith: [['fetch', 'branch', 4, 'La forge a faim. Rapporte-moi quatre branches de bois mort avant ce soir.'], ['fetch', 'ore_', 2, 'Il me manque du minerai : deux morceaux, tirés de la roche ou trouvés au marché.'], ['deliver', DLV, 1, 'Ces fers sont commandés. Porte-les, on t\'attend là-bas.']],
  miller: [['fetch', 'plank', 2, 'La trémie est fendue : deux planches, et vite.'], ['deliver', DLV, 1, 'Porte ce sac de farine. On te paiera à l\'arrivée, rapporte-moi la monnaie.']],
  farmer: [['fetch', 'branch', 4, 'La clôture est tombée au bout du pré : quatre branches pour la refaire.'], ['fetch', 'stone', 3, 'Trois pierres pour le muret, que les bêtes ne passent plus.']],
  fisher: [['fetch', 'fish', 3, 'Trois poissons avant ce soir, que je les porte au marché.'], ['fetch', 'reed', 3, 'Trois roseaux pour les nasses.']],
  logger: [['fetch', 'plank', 4, 'Quatre planches avant ce soir. Tu sais où sont les arbres.'], ['fetch', 'branch', 4, 'Le bois mort, aussi : quatre branches. Rien ne se perd.']],
  miner: [['fetch', 'ore_', 2, 'Deux morceaux de minerai. Cherche la veine qui sonne clair.'], ['fetch', 'stone', 4, 'Quatre pierres pour les murets de la galerie.']],
  mason: [['fetch', 'stone', 4, 'Quatre pierres plates. Pas de cailloux : des pierres.'], ['fetch', 'plank', 2, 'Deux planches pour l\'échafaudage.']],
  hunter: [['fetch', 'hide', 1, 'Une peau, propre, pour le tanneur.'], ['fetch', 'meat', 2, 'Deux morceaux de viande pour le fumoir.']],
  groom: [['fetch', 'herb', 3, 'Trois herbes fraîches pour les chevaux.'], ['fetch', 'berries', 3, 'Trois poignées de baies : les bêtes en raffolent.']],
  merchant: [['deliver', DLV, 1, 'Porte ce ballot. On te paiera à l\'arrivée, et pas un cuivre de moins.'], ['fetch', 'honey', 1, 'Un pot de miel, au meilleur prix que tu trouveras.']],
  innkeeper: [['fetch', 'meat', 2, 'Deux morceaux de viande pour la marmite du soir.'], ['fetch', 'berries', 3, 'Trois poignées de baies pour la sauce.'], ['fetch', 'mushroom', 2, 'Deux champignons des bois. Des bons.']],
  priest: [['fetch', 'herb', 3, 'Trois herbes pour les malades de la salle.'], ['visit', ['autel', 'cemetery'], 1, 'Va prier pour nos morts au lieu saint, et reviens me dire ce que tu as vu.']],
  herbalist: [['fetch', 'herb', 3, 'Trois herbes, cueillies au matin.'], ['fetch', 'mushroom', 2, 'Deux champignons des sous-bois. Je te dirai lesquels.']],
  mage: [['fetch', 'mushroom', 2, 'Deux champignons des sous-bois pour mes études.'], ['visit', ['autel', 'carrefour'], 1, 'Va voir les pierres gravées et décris-les moi.']],
  foreman: [['fetch', 'plank', 2, 'Deux planches pour les étais. Sans étais, personne ne descend.'], ['fetch', 'ore_', 2, 'Deux morceaux de minerai pour finir la berline du jour.']],
  mayor: [['visit', ['carrefour', 'relais', 'autel'], 1, 'Fais la ronde jusqu\'au carrefour et reviens me dire ce que tu as vu sur la route.']],
  ...TX.mis
});

// Embauche : ce que dit le patron qui prend (par métier), ou pourquoi il refuse.
export const YES = Object.freeze({ smith: 'Un bras de plus à la forge, ça ne se refuse pas.', miller: 'Les sacs ne se portent pas tout seuls. Je te prends.', farmer: 'De l\'ouvrage, il y en a toujours aux champs.',
  fisher: 'Les filets se raccommodent pas tout seuls. Viens.', logger: 'Tu as des bras ? Alors tu as de l\'ouvrage.', miner: 'Si tu n\'as pas peur du noir, je te prends.', mason: 'J\'ai un mur à monter. Viens.',
  hunter: 'Je te prends, mais tu marches derrière moi et tu te tais.', groom: 'Les bêtes ont besoin de soins tous les jours. Je te prends.', merchant: 'Un commis honnête, c\'est rare. On verra si tu l\'es.',
  innkeeper: 'La salle est pleine tous les soirs. Je te prends.', priest: 'Les malades ne manquent pas. Je te prends.', herbalist: 'J\'ai besoin de mains qui ne tremblent pas.', mage: 'Tu porteras mes livres et tu te tairas.',
  foreman: 'Il me manque un herscheur. Tu pousseras la berline.', mayor: 'Il me faut un milicien de plus. Tu feras la ronde dans le bourg.', ...TX.yes });
export const NO = Object.freeze({ full: 'J\'ai déjà tout le monde qu\'il me faut.', poor: 'Le bourg ne paie plus personne en ce moment. Je ne pourrais pas te payer.', winter: 'Rien à faire tant que l\'eau est prise par la glace.',
  ban: 'Je t\'ai mis à la porte. Je ne vais pas te reprendre si vite.', wary: 'Je ne te connais pas assez, et ce que je vois ne me plaît pas.', same: 'Tu travailles déjà pour moi, non ?', none: 'Je n\'ai pas d\'ouvrage à donner.' });
export const IDLE = Object.freeze({ smith: 'La forge n\'a plus de minerai : je n\'ai même pas de quoi m\'occuper moi-même.', miller: 'Plus de grain à moudre. Repasse après la moisson.', merchant: 'Les étals sont vides, je n\'ai rien à vendre.',
  innkeeper: 'Plus rien à servir. Personne ne vient.', mason: 'Rien à bâtir, rien à réparer en ce moment.', foreman: 'La mine ne tourne plus. On attend.', ...TX.idle });
export const busyLine = (who) => `Tu sers déjà chez ${who}. Un seul patron à la fois.`;
export const terms = (h, w) => `De ${h(w.a)} à ${h(w.z)}, repas de ${h(w.l0)} à ${h(w.l1)}. ${w.pay} cuivre${w.pay > 1 ? 's' : ''} le soir, selon l'ouvrage. ${w.tol} avertissements, et c'est la porte.`;
// Où se fait l'ouvrage de chaque poste (journal du héros).
export const WHERE = Object.freeze({ smith: 'à la forge', miller: 'au moulin', farmer: 'aux champs', fisher: 'à la pêche', logger: 'au bois', miner: 'à la mine', mason: 'au chantier',
  hunter: 'à la chasse', groom: 'à l\'écurie', merchant: 'à l\'étal', innkeeper: 'à l\'auberge', priest: 'au temple', herbalist: 'à l\'officine', mage: 'à l\'étude', foreman: 'à la berline', mayor: 'à la milice', ...TX.where });

// Reproches (why), dernier avertissement, renvoi, paie, accueil du matin.
export const STRIKE = Object.freeze({ late: 'Tu arrives à cette heure-ci ? Je ne te paie pas à traîner au lit.', left: 'Tu es parti avant la fin. Ici, on finit la journée.',
  absent: 'Pas vu de la journée. Tu crois que l\'ouvrage se fait tout seul ?', idle: 'Je ne te paie pas pour regarder les autres travailler.', mission: 'Ce que je t\'ai demandé n\'est pas fait.',
  early: 'Je t\'ai dit : pas avant l\'heure. Tu as réveillé toute la maison.' });
export const EARLY = (a) => `Pas avant ${a}. Tu vas réveiller toute la maison, et le bois ne se paie pas la nuit.`;
export const LAST = ' Encore une fois, et c\'est la porte.';
export const FIRE = Object.freeze({ late: 'Encore en retard. Ça suffit : prends tes affaires et va-t\'en.', left: 'Tu files avant la fin, encore. Ne reviens pas demain.',
  absent: 'Tu ne viens même plus. Ne compte plus sur moi.', idle: 'Tu ne fais rien. Va traîner ailleurs.', mission: 'Je ne peux pas compter sur toi. C\'est fini.',
  early: 'Tu fais à ta tête, à n\'importe quelle heure. Va faire ça chez toi.' });
export const PRIME = (c) => ` Dont ${c} de prime : le bourg en manquait.`; // ce qu'il a rapporté était rare
export const PAY = (p, low) => (p > 0 ? `${low ? 'C\'est tout ce que vaut ta journée' : 'Tiens, ta journée'} : ${p} cuivre${p > 1 ? 's' : ''}.` : 'Rien aujourd\'hui. Tu n\'as rien fait.');
export const GREET = Object.freeze(['Te voilà. Au travail.', 'Bonjour. On a de quoi faire aujourd\'hui.', 'Ah, tu es là. Bien.', 'Tu tombes bien, j\'ai besoin de toi.']);
export const QUIT = Object.freeze({ yes: 'Comme tu voudras. Tu as été payé de ta dernière journée. Bonne route.', owe: (p) => `Tiens, ce que je te dois : ${p} cuivre${p > 1 ? 's' : ''}.` });

// Entre habitants : celui qui cherche de l'ouvrage, la réponse, le retard, le renvoi.
export const SEEK = Object.freeze({ ask: 'Tu aurais de la place pour travailler ? Je ne demande pas grand-chose.', yes: 'Viens demain à l\'aube. On verra ce que tu vaux.', no: 'Pas de place pour l\'instant. Repasse dans quelques jours.',
  thanks: 'Merci. Tu ne le regretteras pas.', late: 'Tu as vu l\'heure ? Encore une fois et tu prends la porte.', sorry: 'Pardon… Ça ne se reproduira pas.', fire: 'Ça suffit. Prends tes affaires.', plead: 'Attends… S\'il te plaît…',
  quit: 'Sans gages, je ne reste pas. Je m\'en vais.', hero: 'Tu aurais de l\'ouvrage pour moi, chez toi ? On dit que tu tiens une affaire.' });

// La route : où il va, faire route ensemble, l'attente, ce qu'on se dit en marchant, l'arrivée.
export const ROAD = Object.freeze({
  where: (pl, why) => `Je vais ${pl}.${why ? ' ' + why : ''}`, nowhere: 'Je ne vais nulle part : je fais ma journée.',
  yes: ['Volontiers. La route est moins longue à deux.', 'Pourquoi pas. Les brigands y regardent à deux fois quand on est deux.', 'Si tu veux. Mais je ne traîne pas.'],
  no: ['Je préfère faire la route seul, si ça ne te fait rien.', 'Non. Je ne te connais pas.'], wait: 'Je t\'attends. Ne traîne pas trop.', lost: 'Tant pis, je continue seul.', part: 'Comme tu veux. Bonne route.',
  arrive: ['Nous y voilà. Merci de la compagnie.', 'On y est. À deux, le chemin passe plus vite.', 'Voilà. Je te dois une fière chandelle : j\'aurais eu peur, seul.'],
  tip: (who, tr) => ` Si tu cherches de l'ouvrage, ${who}, ${tr}, prend du monde.`,
  talk: ['Il paraît qu\'on a vu des loups près de la route, la semaine dernière.', 'Mon père faisait déjà ce chemin. Rien n\'a changé, sauf les ornières.', 'Quand il pleut, ce chemin devient une rivière.',
    'Tu vois ce chêne ? On dit qu\'un roi s\'y est abrité.', 'Ma femme dit que je marche trop vite. Elle a peut-être raison.', 'Le soir tombe vite, par ici. Mieux vaut ne pas traîner.'],
  pair: ['Tu vas par là ? Moi aussi : faisons route ensemble.', 'Volontiers. À deux, le chemin est plus sûr.']
});
