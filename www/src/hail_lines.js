// www/src/hail_lines.js — Ce qui se dit quand un brigand hèle quelqu'un (pur, 0 DOM/Three/aléa) : la sommation selon ce qu'il demande,
// la réponse de la victime, la réplique du brigand selon ce qu'il décide, et les libellés des réponses du héros. Aucune règle ici :
// hail.js décide, ce module met des mots dessus. Pas d'accord de genre : tout est à la deuxième personne ou neutre.
export const CALL = Object.freeze({
  purse: ['Halte ! Ta bourse ou ta vie.', 'Pas si vite. Ta bourse, et on reste amis.', 'Hé, toi ! Vide tes poches.', 'On ne bouge plus. La bourse.'],
  toll: ['Halte ! On paie le passage, ici : {c} cuivres.', 'Péage de la route : {c} cuivres, et tu passes.', 'Ici, on paie pour passer. {c} cuivres.'],
  load: ['Halte ! Arrête ta carriole : la charge est à nous.', 'Tire sur les rênes, roulier. Ta cargaison, ou ta peau.', 'On ne bouge plus. Ce qu\'il y a sous la bâche : à nous.'],
  food: ['Halte ! Pose ton sac. On a faim.', 'Ce que tu portes à manger : donne.', 'Ton pain. Tout de suite.'],
  sur: ['Pas un geste. Ta bourse, doucement.', 'Chut. Ta bourse, sans faire d\'histoires.', 'Ne te retourne pas. La bourse.']
});
export const ANSWER = Object.freeze({
  pay: ['Tiens, prends. Mais laisse-moi.', 'D\'accord, d\'accord… voilà.', 'Prends, et va-t\'en.'],
  haggle: ['Je n\'ai que ça… la moitié ?', 'Prends ça, c\'est tout ce que je peux.', 'Sois raisonnable : la moitié.'],
  poor: ['Je n\'ai rien, regarde.', 'Pas un sou sur moi, je le jure.', 'Tu vois bien que je n\'ai rien.'],
  plead: ['Pitié, j\'ai des enfants…', 'Laisse-moi passer, je t\'en prie.', 'Je n\'ai rien fait de mal…'],
  warn: ['La garde est juste derrière moi !', 'Au secours ! À la garde !', 'Le guet arrive, file !'],
  defy: ['Viens la chercher, si tu l\'oses.', 'Passe ton chemin, voleur.', 'Essaie donc.'],
  flee: ['Au secours !', 'À l\'aide !', 'Laissez-moi !'], whip: ['Hue ! Hue ! Vous n\'aurez rien !', 'Écartez-vous, elle ne s\'arrête pas !', 'Hue, mon gros ! Fonce !'],
  strike: ['Tu l\'auras voulu !', 'Jamais !', 'Pas aujourd\'hui !'], mute: ['…']
});
export const REPLY = Object.freeze({
  take: ['Sage décision. File.', 'Voilà. On ne s\'est jamais vus.', 'Brave bête. Allez, du vent.'],
  grab: ['Pleure tant que tu veux. La bourse.', 'Tes prières ne paient rien. Donne.', 'Je prends quand même. File.'],
  accept: ['Bon. Ça ira pour cette fois.', 'Radin. Allez, file.', 'La moitié… soit. Disparais.'],
  strip: ['Et le sac avec.', 'Tout. Le sac aussi.', 'Merci pour le casse-croûte.'],
  beat: ['Ça, c\'est pour t\'apprendre.', 'Et un souvenir, en prime.', 'La prochaine fois, tu paieras plus vite.'],
  search: ['Rien, hein ? Et ça, c\'est quoi ?', 'On va vérifier. Tiens donc…', 'Menteur. Tout, maintenant.'],
  spare: ['Va. Je ne détrousse pas les miséreux.', 'Garde tes larmes. File.', 'Allez, va. Et que je ne te revoie pas.'],
  mock: ['Même pas de quoi boire une pinte… Dégage.', 'Pauvre cloche. File avant que je change d\'avis.', 'Cours, petit lapin, cours !'],
  back: ['Bon… pas la peine de s\'énerver.', 'Ça va, ça va. Une autre fois.', 'Tu ne vaux pas le coup.'],
  flee: ['La garde ! On décampe !', 'On file !', 'Pas de guet pour moi, merci.'],
  insist: ['Tout. J\'ai dit tout.', 'Tu crois qu\'on marchande ?', 'Encore un effort.'],
  bluff: ['Quelle garde ? Je ne vois personne.', 'Joli mensonge. Ta bourse.', 'Personne ne viendra. Paie.'],
  attack: ['Tu l\'auras voulu.', 'À l\'attaque !', 'Saigne-le !'],
  chase: ['Rattrapez-le !', 'Tu ne m\'échapperas pas !', 'Cours toujours !']
});
const FOOD_FR = { bread: 'ton pain', meat: 'ta viande', fish: 'ton poisson', cheese: 'ton fromage', jerky: 'ta viande séchée', pie: 'ta tourte', berries: 'tes baies', egg: 'tes œufs', honey: 'ton miel' };
export const foodFr = (k) => FOOD_FR[k] || 'tes vivres';
export const pickLine = (pool, h) => (pool && pool.length ? pool[(h >>> 0) % pool.length] : '');
// La sommation : ce qu'il demande, et comment (surgi de sa cachette, il parle bas).
export const callLine = (dem, h, sur) => pickLine(sur && dem.k !== 'food' && dem.k !== 'load' ? CALL.sur : CALL[dem.k] || CALL.purse, h).replace('{c}', dem.c | 0);
// Les réponses du héros (même liste que celle d'un habitant) : libellés selon ce qu'on lui demande et ce qu'il a.
export function answerLabels(dem, cash, food, round = 0) {
  const pay = dem.k === 'food' ? { k: 'pay', label: food ? `Tiens, prends ${foodFr(food)}.` : 'Prends ma bourse, je n\'ai rien à manger.', off: !food && cash <= 0 }
    : dem.k === 'load' ? { k: 'pay', label: `Prends la charge. (${dem.c | 0} sacs)` } : dem.k === 'toll' ? { k: 'pay', label: `Voilà ton péage. (${Math.min(cash, dem.c | 0)} c)`, off: cash <= 0 } : { k: 'pay', label: `Prends ma bourse. (${cash} c)`, off: cash <= 0 };
  const out = [pay];
  if (round === 0 && dem.k !== 'food') out.push({ k: 'haggle', label: `Je n'ai que ça… (${Math.floor(Math.min(cash, dem.k === 'toll' ? dem.c | 0 : cash) / 2)} c)`, off: cash < 2 });
  out.push({ k: 'poor', label: 'Je n\'ai rien sur moi.' }, { k: 'plead', label: 'Pitié, laisse-moi passer.' });
  if (round === 0) out.push({ k: 'warn', label: 'La garde est juste derrière moi !' });
  out.push({ k: 'defy', label: 'Viens la chercher, si tu l\'oses.' }, { k: 'strike', label: 'Dégainer.' });
  return out;
}
