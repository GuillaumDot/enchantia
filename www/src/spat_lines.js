// www/src/spat_lines.js — Les mots d'une prise de bec (pur, 0 DOM/Three/aléa). Celui qu'on colle s'énerve et intimide, selon son
// caractère et qui le colle (mendiant, enfant, rival, inconnu, le héros) ; l'autre recule, ou riposte en paroles, et sa pique tape là où
// ça fait mal et qui est vrai (la bourse vide, le métier, la balafre, l'âge, la peur affichée) ; puis le dernier mot, le recul ou la
// bousculade. Choix par hachage (jamais d'aléa). npc_spat.js décide qui dit quoi.
import { hash2D } from './state.js';

const pick = (L, a, b, k) => L[(hash2D(a, b, k) >>> 0) % L.length];
// Le caractère en trois humeurs : chaud (s'emporte), froid (menace à voix basse), doux (supplie presque).
export const MOOD = Object.freeze({ hot: 'hot', proud: 'hot', grim: 'hot', bold: 'hot', greedy: 'hot', wary: 'cold', stoic: 'cold', thrifty: 'cold', sly: 'cold', curious: 'cold' });
export const moodOf = (k) => MOOD[k] || 'soft';

const THREAT = {
  beggar: { hot: ['Lâche-moi, la main tendue, ou je te la casse !', 'Encore toi ? Va mendier ailleurs avant que je m\'énerve !'], cold: ['Je n\'ai rien pour toi. Suis-moi encore et tu le regretteras.', 'Va-t\'en. Je ne le dirai pas deux fois.'], soft: ['Je n\'ai rien, je te dis… Laisse-moi, s\'il te plaît.', 'Arrête de me suivre, je n\'ai pas un sou pour toi.'] },
  child: { hot: ['File chez ta mère, morveux, ou je te tire l\'oreille !', 'Encore dans mes jambes ? Disparais !'], cold: ['Va jouer plus loin. Tout de suite.', 'Tu veux que je dise à ton père ce que tu fais ?'], soft: ['Va jouer, petit, j\'ai à faire.', 'Allez, laisse-moi travailler, veux-tu ?'] },
  rival: { hot: ['Encore toi ? Tu me suis comme une ombre. Approche encore et je te fais ravaler tes dents !', 'Tu cherches les ennuis ? Tu vas les trouver.'], cold: ['Je sais ce que tu manigances. Recule, tant que tu le peux.', 'Ne me suis plus. La prochaine fois, je ne parlerai pas.'], soft: ['Pourquoi tu me suis partout ? Laisse-moi tranquille.', 'Va-t\'en, je ne veux pas d\'histoires avec toi.'] },
  any: { hot: ['Tu me colles depuis tout à l\'heure. Recule, ou je te fais reculer !', 'Qu\'est-ce que tu me veux, à me coller comme ça ? Dégage !'], cold: ['Tu me suis. Pourquoi ? … Recule.', 'Je n\'aime pas qu\'on me colle. Va voir ailleurs.'], soft: ['Tu as besoin de quelque chose ? Sinon, laisse-moi un peu.', 'Tu me suis depuis tout à l\'heure… Ça me met mal à l\'aise.'] },
  hero: { hot: ['Tu me colles encore ? Un pas de plus et je t\'en colle une !', 'Je t\'ai dit que j\'avais à faire. Lâche-moi, ou ça va mal finir !'], cold: ['Tu me suis. Arrête. Tout de suite.', 'Je t\'ai assez vu. Recule.'], soft: ['Pourquoi tu me suis ? Laisse-moi, s\'il te plaît.', 'Tu me fais peur, à me suivre comme ça. Va-t\'en.'] }
};
// La pique tape sur un fait vrai de celui qui menace ; sans fait, la bravade de son caractère.
const JAB = {
  poor: ['Des menaces ? Toi qui n\'as pas trois sous en poche ?', 'Parle plus bas : avec ta bourse vide, tu ne fais peur à personne.'],
  job: ['Retourne à ta besogne de {job}, tu ne sais faire que ça, et encore.', 'Un {job} qui menace ? On aura tout vu.'],
  scar: ['Tu veux une deuxième balafre pour aller avec la première ?', 'Ta cicatrice ne t\'a rien appris, on dirait.'],
  old: ['Garde ton souffle, l\'ancien, tu en auras besoin pour rentrer.', 'À ton âge, on menace avec une canne ?'],
  soft: ['Toi qui tremblais tout à l\'heure, tu menaces maintenant ?', 'Tu fais le fier, mais ta voix tremble.'],
  hot: ['Répète ça, pour voir !', 'Tu crois me faire peur ? Essaie donc !'], cold: ['Des menaces ? Tu aboies beaucoup pour un chien sans dents.', 'Je passe où je veux. Ce n\'est pas toi qui vas m\'en empêcher.'],
  any: ['Cause toujours. La route est à tout le monde.', 'Va donc aboyer ailleurs.']
};
const BACK = { child: ['Pardon, pardon !', 'C\'est bon, je m\'en vais…'], any: ['Ça va, ça va… je m\'en vais.', 'Pardon. Je ne voulais pas te déranger.', 'Bon, bon. Je te laisse.'] };
const END = {
  last: ['Cause toujours. Et ne reviens pas.', 'Hmpf. Je t\'aurai prévenu.'], yield: ['… Bah. Tu ne vaux pas la peine.', 'Pfff. Je n\'ai pas de temps à perdre avec toi.'],
  shove: ['Ferme-la, ou je te la ferme !', 'Tiens, ça t\'apprendra !'], won: ['C\'est ça, file.', 'Voilà. Et que je ne te revoie plus.']
};

// Menace de a (humeur m) contre son collant ; ctx : beggar, child, rival, any, hero.
export const threatLine = (ctx, m, a, b, d) => pick((THREAT[ctx] || THREAT.any)[m] || THREAT.any.soft, a, b * 7 + d, 0x5a71);
// Riposte de b contre a : fait vrai (fact : poor, job, scar, old, soft) d'abord, sinon selon son humeur m.
export const jabLine = (fact, m, a, b, d, job = '') => pick(JAB[fact] || JAB[m] || JAB.any, b, a * 7 + d, 0x5a72).replace('{job}', job || 'métier');
export const backLine = (child, a, b, d) => pick(child ? BACK.child : BACK.any, b, a + d, 0x5a73);
export const endLine = (k, a, b, d) => pick(END[k] || END.last, a, b + d, 0x5a74);
