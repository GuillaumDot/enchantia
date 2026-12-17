// www/src/views_say.js — Ce que chacun dit de ses avis (pur, 0 DOM/Three/aléa). Une réplique = sa position (cinq crans : déteste,
// n'aime pas, partagé, aime, adore ; deux tournures par cran, il garde la sienne) puis sa raison, tirée de ce qui pèse le plus dans son
// avis (views.js : dîme, grenier vide, solde, vol subi, guet qui a frappé, deuil, verres, années de métier…). Le roi peut être une reine,
// le bourg a son nom, le mort de la maison aussi. replyView : la réponse de l'autre (d'accord, il proteste, il se laisse gagner).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { personOf } from './npc_names.js';
import { nameOfPlace, aP } from './npc_story.js';
import { kingOf, TAX_FR } from './crown.js';
import { viewOf } from './views.js';
import { oathOf } from './voice.js';

const FL = MATH_CAPS.FLAGS, N = {};
const ST = [ // [sujet][cran 0..4] : deux tournures
  [["{K} ? Qu'{il} crève sur son trône.", 'Je crache sur {K}.'], ['Je n\'attends rien {dK}.', '{Kc} ne fait rien pour nous.'], ['{Kc}… Je n\'en pense ni bien ni mal.', 'Le trône, c\'est loin d\'ici.'],
    ['{Kc} tient le pays, c\'est déjà ça.', 'On pourrait tomber plus mal que {K}.'], ['Longue vie {aK} !', 'Je donnerais ma vie pour {K}.']],
  [['Le guet ? Une bande de vauriens en cuirasse.', 'Je ne confierais pas mes poules au guet.'], ['Le guet ne sert pas à grand-chose.', 'Je me méfie du guet.'],
    ['Le guet fait ce qu\'il peut, je suppose.', 'Le guet ? Ni bien ni mal.'], ['Le guet fait son travail.', 'Heureusement qu\'on a le guet.'], ['Sans le guet, on serait tous morts.', 'Le guet, c\'est ce qu\'on a de meilleur.']],
  [['Les marchands ? Des voleurs, tous autant qu\'ils sont.', 'Je ne donnerais pas un cuivre à un marchand.'], ['Les marchands se servent sur notre dos.', 'Je me méfie des marchands.'],
    ['Les marchands… Il en faut bien.', 'Le marché, j\'y vais quand il faut.'], ['Les marchands font vivre le bourg.', 'J\'aime bien le jour du marché.'], ['Sans marchands, pas de bourg.', 'Le marché, c\'est le cœur du bourg.']],
  [['Les dieux ? Ils se moquent bien de nous.', 'Je ne mets plus les pieds au temple.'], ['Je ne crois plus guère aux prêtres.', 'Le temple, je n\'y vais qu\'aux enterrements.'],
    ['Je prie quand il le faut.', 'Les dieux ont leurs affaires, j\'ai les miennes.'], ['Je prie chaque jour.', 'La flamme veille sur nous.'], ['La flamme est tout pour moi.', 'Sans les dieux, nous ne serions rien.']],
  [['La taverne ? Un repaire d\'ivrognes.', 'Je n\'y mettrais pas les pieds.'], ['La taverne, très peu pour moi.', 'On y perd son temps et sa paie.'],
    ['Un verre de temps en temps, pourquoi pas.', 'La taverne ? J\'y passe, sans plus.'], ['J\'aime bien la taverne, le soir.', 'Rien de tel qu\'un verre après l\'ouvrage.'], ['La taverne, c\'est ma seconde maison.', 'On n\'est jamais aussi bien qu\'à la taverne.']],
  [['Les étrangers ? Qu\'ils restent chez eux.', 'Je ne fais pas confiance aux étrangers.'], ['Je me méfie des étrangers.', 'Les gens d\'ailleurs, il faut les surveiller.'],
    ['Les étrangers, il y en a des bons et des mauvais.', 'D\'où qu\'on vienne, on juge sur pièce.'], ['J\'aime bien voir des têtes nouvelles.', 'Un étranger, c\'est un ami qu\'on ne connaît pas encore.'], ['Tout étranger est le bienvenu chez moi.', 'Plus on est de fous, plus on rit.']],
  [['Mon ouvrage ? Je le maudis chaque matin.', 'Je hais ce que je fais.'], ['Mon ouvrage me pèse.', 'Si je pouvais faire autre chose…'], ['Mon ouvrage ? Il faut bien vivre.', 'C\'est un métier comme un autre.'],
    ['J\'aime mon ouvrage.', 'Mon métier me plaît.'], ['Mon métier, c\'est toute ma vie.', 'Je ne ferais rien d\'autre pour tout l\'or {dK}.']],
  [['{T} ? Je partirai dès que je pourrai.', 'Je maudis le jour où j\'ai posé mon sac {aT}.'], ['{T}, ce n\'est plus ce que c\'était.', 'On vit mal, {aT}.'], ['{T}, c\'est chez moi. Ni pire ni mieux qu\'ailleurs.', 'On vit comme on peut, {aT}.'],
    ['J\'aime bien {T}.', 'On est bien, {aT}.'], ['Il n\'y a pas plus bel endroit que {T}.', '{T}, c\'est le plus beau bourg de l\'île.']]];
const R = { // raison : [quand ça pèse contre, quand ça pèse pour] ; 'sujet:raison' quand elle dépend du sujet
  tax: ['Avec une {tax}, il ne nous reste rien.', 'La dîme est légère, il faut le reconnaître.'], want: ['Le grenier est vide, et personne là-haut ne s\'en soucie.', ''],
  hunger: ['J\'ai le ventre creux pendant qu\'on festoie au manoir.', ''], pay: ['On me doit encore ma solde.', 'Ma solde tombe à l\'heure.'], '0:role': ['', 'Je {le} sers : je ne vais pas cracher dans la soupe.'],
  rich: ['', 'Mes affaires tournent, je n\'ai pas à me plaindre.'], poor: ['Ce sont toujours les petits qui paient.', ''], anger: ['Tout le bourg gronde, et ça ne date pas d\'hier.', ''],
  serf: ['J\'ai fui un seigneur : je sais ce qu\'ils valent, tous.', ''], '1:serf': ['Les gens d\'armes, j\'en ai assez vu pour une vie.', ''], outlaw: ['Sa loi s\'arrête où commence la forêt.', ''],
  '1:outlaw': ['Des chiens en cuirasse, voilà ce qu\'ils sont.', ''], band: ['On laisse les brigands courir les routes.', ''], '1:band': ['Les brigands rôdent et ils ne bougent pas.', ''],
  '0:temper': ['Je n\'aime pas qu\'on me dise quoi faire.', 'On doit fidélité à la couronne, un point c\'est tout.'], '1:role': ['', 'Je porte la lance moi-même : je sais ce qu\'on vaut.'],
  safe: ['', 'Grâce à eux, on dort tranquille.'], abuse: ['J\'ai vu un garde s\'en prendre à un pauvre bougre.', ''], robbed: ['On m\'a volé{e}, et personne n\'a rien fait.', ''],
  crime: ['On a volé et frappé sous leur nez.', ''], '5:crime': ['La dernière fois, c\'était un étranger qui avait fait le coup.', ''], saved: ['', 'Un garde a tiré un pauvre bougre d\'un mauvais pas, je l\'ai vu.'],
  '3:saved': ['', 'Le prêtre a soigné des gens sans rien demander.'], '1:temper': ['Je n\'aime pas qu\'on me surveille.', 'Il faut bien quelqu\'un pour veiller.'],
  sell: ['', 'C\'est mon gagne-pain : sans marchands, pas de marché.'], '4:sell': ['', 'C\'est ma maison : on y mange, on y boit, on y chante.'], prices: ['Le pain se vend au prix de l\'or, ces temps-ci.', ''],
  '2:poor': ['Je n\'ai jamais de quoi leur acheter quoi que ce soit.', ''], '2:rich': ['', 'J\'ai de quoi, alors un étal garni, ça me plaît.'], '2:came': ['', 'J\'ai colporté moi-même : je sais ce que c\'est.'],
  kind: ['', 'J\'en ai vu un rendre service sans rien demander.'], '2:temper': ['Je compte chaque quignon, moi.', 'J\'aime les étals bien garnis.'],
  '3:role': ['', 'Je sers le temple : c\'est toute ma vie.'], faith: ['C\'est la maison du vice.', 'La flamme m\'a toujours gardé{e}.'], mourn: ['Les dieux m\'ont pris {dead}.', '{Dead} est auprès de la flamme, je le sais.'],
  '7:mourn': ['On y a enterré trop des miens.', ''], sick: ['Je prie, et la fièvre ne me lâche pas.', ''], novice: ['J\'ai porté la robe : je sais ce qu\'il y a dessous.', ''],
  study: ['Je crois ce que je lis, pas ce qu\'on prêche.', ''], '3:temper': ['Les prêtres parlent trop.', 'Ça ne fait de mal à personne.'], drink: ['', 'Un verre, ça réchauffe le cœur.'],
  '4:poor': ['On y laisse sa paie, et on en sort plus pauvre.', ''], '4:temper': ['Trop de bruit, trop de bière, trop de bavards.', 'On y rit, on y chante : que demander de plus ?'],
  came: ['', 'Je suis venu{e} d\'ailleurs, moi aussi.'], '7:came': ['', 'Il m\'a accueilli{e} quand je n\'avais plus rien.'], clients: ['', 'Ils paient comme tout le monde.'],
  shame: ['Le dernier étranger qui est passé a fait assez de mal.', ''], fame: ['', 'Le dernier étranger qui est passé nous a bien aidés.'], '5:kind': ['', 'J\'ai vu un étranger aider des gens d\'ici.'],
  '5:temper': ['On ne sait jamais d\'où ils sortent.', 'Ils ont toujours une histoire à raconter.'], idle: ['Je n\'ai pas d\'ouvrage. Je tends la main.', ''],
  skill: ['', 'Je connais mon affaire, après toutes ces années.'], tired: ['Je me tue à la tâche.', ''], hard: ['C\'est un ouvrage qui vous casse le dos.', ''],
  '6:rich': ['', 'Il me fait vivre, et bien.'], '6:poor': ['Il ne nourrit pas son monde.', ''], taught: ['', 'J\'apprends, chaque jour un peu plus.'], '6:temper': ['Je rêve d\'autre chose.', 'J\'aime l\'ouvrage bien fait.'],
  born: ['', 'J\'y suis {né}, j\'y mourrai.'], '7:want': ['Le grenier est vide.', ''], cold: ['Plus une bûche, et l\'hiver qui mord.', ''], plight: ['On ne dort plus tranquille, avec ce qui rôde autour.', ''],
  '7:rich': ['', 'J\'y ai fait ma place.'], '7:temper': ['On s\'y ennuie à mourir.', 'C\'est chez moi.'], heard: ['C\'est ce que tout le monde dit, en tout cas.', 'C\'est ce que tout le monde dit, en tout cas.'] };
const HEARD = ['C\'est ce que tout le monde dit, en tout cas.', 'On me l\'a assez répété.', 'Les voisins le disent, et ils n\'ont pas tort.', 'On en parlait encore l\'autre soir.', 'C\'est ce qu\'on dit à la veillée.', 'Un ami me l\'a dit, et je le crois.']; // ce qu'il tient d'une causerie (views_talk)
const ASK = ['Du roi ?', 'Du guet ?', 'Des marchands ?', 'Du temple ?', 'De la taverne ?', 'Des étrangers ?', 'De ton ouvrage ?', 'De ton bourg ?', 'De moi ?'];
const AGREE = [['Tu l\'as dit.', 'Ça, c\'est bien vrai.', 'Je pense pareil.'], ['Tu prêches un convaincu.', 'Je ne te le fais pas dire.']];
const CLASH = ['Moi, je dis le contraire.', 'Là, tu te trompes.', 'Pas d\'accord du tout.', 'Tu dis ça parce que tu n\'as pas vu ce que j\'ai vu.'];
const SWAY = ['Tu crois ? Peut-être bien.', 'Je n\'y avais pas pensé.', 'Hm. Tu n\'as pas tort.', 'Si tu le dis…'];
const band = (v) => (v <= -6 ? 0 : v <= -3 ? 1 : v < 3 ? 2 : v < 6 ? 3 : 4);
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// Les mots du sujet pour l'habitant i : roi ou reine (ou couronne sans roi), son bourg, le mort de sa maison.
export function wordsOf(s, i) {
  const k = kingOf(s), f = k >= 0 && personOf(s, k).sex, e = s.ext[i] || {}, me = personOf(s, i).sex, R0 = s.w && s.w.rk;
  const dead = [e.spouse, ...(e.children || []), ...(e.parents || [])].find((j) => j != null && j >= 0 && j < s.npcCount && !(getNpc(s, j, N).bitFlags & FL.ALIVE));
  const K = k < 0 ? 'la couronne' : f ? 'la reine' : 'le roi';
  return { K, Kc: cap(K), dK: k < 0 ? 'de la couronne' : f ? 'de la reine' : 'du roi', aK: k < 0 ? 'à la couronne' : f ? 'à la reine' : 'au roi', il: k < 0 || f ? 'elle' : 'il', le: k < 0 || f ? 'la' : 'le',
    T: e.town !== undefined ? nameOfPlace(e.town) : 'ce coin', aT: e.town !== undefined ? aP(e.town) : 'ici', tax: TAX_FR[R0 ? R0.tax : 2] || 'dîme',
    dead: dead != null ? personOf(s, dead).first : 'les miens', e: me ? 'e' : '', né: me ? 'née' : 'né' };
}
const fill = (t, W) => t.replace(/\{(\w+|né)\}/g, (m, k) => (k === 'Dead' ? cap(W.dead) : W[k] ?? ''));

// La raison dite (ou '') : pourquoi i pense v du sujet t.
export function reasonOf(s, i, t, why, v, W = wordsOf(s, i)) { if (why === 'heard') return HEARD[(i * 7 + t) % HEARD.length]; const r = R[t + ':' + why] || R[why]; return r ? fill(r[v >= 0 ? 1 : 0], W) : ''; }
// Sa position sur le sujet t (sans la raison) ; h choisit la tournure (une par habitant et par jour).
export function stanceOf(s, i, t, v, h = 0, W = wordsOf(s, i)) { const L = ST[t] && ST[t][band(v)]; return L ? cap(fill(L[(h >>> 0) % L.length], W)) : ''; }
// Ce que i dit du sujet t : sa position puis sa raison. { line, v, why, short } ; short : la position seule (bulles).
export function sayView(s, i, t, h = hash2D(i, s.day, 0x51e)) {
  const x = viewOf(s, i, t), W = wordsOf(s, i), st = stanceOf(s, i, t, x.v, h, W), why = Math.abs(x.v) >= 2 ? reasonOf(s, i, t, x.why, x.v, W) : '';
  return { line: why ? `${st} ${why}` : st, v: x.v, why: x.why, short: st };
}
// La réponse de b quand a lui dit son avis va sur le sujet t : { k: 'agree' | 'clash' | 'sway' | 'shrug', line, vb }.
export function replyView(s, b, t, va, h = 0, said = '') {
  const x = viewOf(s, b, t), vb = x.v, W = wordsOf(s, b), w0 = reasonOf(s, b, t, x.why, vb, W), why = w0 && said.includes(w0.slice(0, 12)) ? '' : w0; // il ne répète pas la raison de l'autre
  if (Math.sign(vb) === Math.sign(va) && Math.abs(vb) >= 2) { const L = AGREE[Math.abs(vb) >= 6 ? 1 : 0]; return { k: 'agree', vb, line: L[(h >>> 0) % L.length] + (why && (h >>> 4) & 1 ? ' ' + why : '') }; }
  if (Math.sign(vb) === -Math.sign(va) && Math.abs(vb) >= 3) return { k: 'clash', vb, line: (Math.abs(vb) >= 6 ? oathOf(s, b) + ' ! ' : '') + CLASH[(h >>> 2) % CLASH.length] + ' ' + (why || stanceOf(s, b, t, vb, h, W)) };
  if (Math.abs(vb) <= 2) return { k: 'sway', vb, line: SWAY[(h >>> 3) % SWAY.length] };
  return { k: 'shrug', vb, line: 'Chacun son idée.' };
}
// Les questions « Que penses-tu de… ? » (dialogue) : libellé du sujet t.
export const askLabel = (t) => ASK[t] || '';
sayView.band = band;
