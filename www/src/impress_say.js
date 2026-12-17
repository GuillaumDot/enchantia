// www/src/impress_say.js — Ce que le premier regard fait dire (pur, 0 DOM/Three/aléa) : la réplique adressée à qui l'on juge (remarkOf),
// le mot glissé à un tiers (aboutOf, pour les causeries npc_cross), ce que la fiche du regard lit dans ses yeux (regardText), ce qu'on
// voit d'un être (presenceLines), la réponse à « Comment me trouves-tu ? » (lookAnswer : franche, polie ou flatteuse selon qui parle).
// Les raisons viennent d'impress.js (why), les mots de presence.js (étoffe, arme). Accords au féminin ; tirages par hachage, jamais d'aléa.
import { hash2D } from './state.js';
import { traitsOf } from './hero_traits.js';
import { personOf } from './npc_names.js';
import { SETTLEMENTS } from './settlement.js';
import { presenceOf } from './presence.js';
import { impressOf } from './impress.js';
import { DEED_TO, DEED_ABOUT, DEED_WHY } from './impress_deeds.js';

// [code][élan] -> répliques à la 2e personne. {e} : accord au féminin ; {du}/{Du} : l'étoffe avec son article ; {sire} ; {homme} ; {ne} : -ne au féminin.
const TO = {
  rich: { resp: ['Belle mise. On ne voit pas ça tous les jours par ici.', 'Te voilà bien mis{e}, dis donc.'], like: ['Une pièce, {sire} ? Une toute petite ?', 'Que les dieux te gardent, {sire}… Tu n\'aurais pas une pièce ?'],
    envy: ['Elle a dû coûter cher, ta tenue.', 'Il y en a qui ont de la chance…', 'Belle bourse que tu dois porter là.'], scorn: ['Tant d\'or sur le dos… Les dieux n\'en demandent pas tant.'] },
  poor: { scorn: ['On ne fait pas crédit aux va-nu-pieds.', 'Passe ton chemin, gueux.', 'Encore un traîne-savates.', 'Tu n\'as pas l\'air d\'avoir un sou.', 'Si c\'est pour mendier, la porte est là.'], like: ['Tu as mangé, au moins ?', 'Pauvre de toi. Viens te réchauffer un moment.'] },
  dirt: { scorn: ['Tu pourrais te laver avant d\'approcher les gens.', 'Tu sens l\'écurie à dix pas.', 'Pouah. Va donc te décrasser à la rivière.'] },
  clean: { like: ['Te voilà propre comme un sou neuf.', 'Ça fait plaisir, quelqu\'un de soigné.'] },
  rags: { scorn: ['Tes hardes font peine à voir.', 'Tu t\'es habillé{e} dans un sac ?', 'Tes habits tombent en loques.'], like: ['Tes habits sont en lambeaux… Le froid va te prendre.'] },
  suit: { like: ['Ah, un des nôtres !', 'Content de voir nos couleurs.'] },
  acc: { like: ['Tes couleurs s\'accordent bien. Tu as du goût.', 'Belle tenue, bien assortie.'] },
  clash: { scorn: ['Qui t\'a habillé{e} ? Un aveugle ?', 'Tu as pris tes habits chez trois brocanteurs ?'] },
  fine: { resp: ['{Du} ! On voit la qualité.', 'Ça, c\'est {du} de qualité.'], envy: ['{Du}… Il y en a qui ont les moyens.'] },
  coarse: { scorn: ['{Du}… On voit le genre.'] },
  drawn: { fear: ['Range ça, je t\'en prie.', 'Pourquoi la lame au clair ?'], resp: ['Tu sais t\'en servir, de ça ?'] },
  armed: { fear: ['Tu portes ton arme bien en vue.', 'Pas besoin d\'arme, ici.'], resp: ['Belle arme. Tu sais t\'en servir ?', 'Ça, c\'est une arme.'], scorn: ['Toujours armé{e}… Tu n\'as donc confiance en personne ?'] },
  mine: { like: ['Hé ! C\'est une de mes lames, ça. Elle te va bien.', 'Je reconnais mon ouvrage. Prends-en soin.'], resp: ['Je reconnais mon ouvrage. Prends-en soin.'] },
  master: { resp: ['Ton arme sort de chez un maître, ça se voit au fil.', 'Ça, c\'est du travail de maître.'] },
  fine_w: { resp: ['De l\'acier, et du bon.', 'Belle lame. Pas de la camelote.'] },
  crude: { scorn: ['Ton arme ne tiendrait pas trois coups.', 'Du bronze ? On n\'est plus au temps des anciens.'] },
  self: { resp: ['Tu l\'as forgée toi-même ? Pas mal du tout.'] },
  spoil: { scorn: ['Cette arme, d\'où tu la tiens ? Elle sent le brigand.'], fear: ['C\'est une arme de brigand, ça…'], like: ['Belle prise. À qui tu l\'as prise ?'] },
  royal: { scorn: ['Armé{e} par le roi… Un chien du roi.'] },
  home: { like: ['Du fer de chez nous. Bon choix.', 'Ça vient de chez nous, ça. Le meilleur fer du pays.'] },
  fit: { resp: ['Tu as de sacrées épaules, toi.', 'Bâti{e} comme un chêne.'], like: ['Tu as fière allure.'] },
  fat: { like: ['On mange bien, chez toi !'], scorn: ['Tu devrais lâcher un peu la marmite.'] },
  thin: { like: ['Tu n\'as que la peau sur les os. Mange un peu.'], scorn: ['Un coup de vent et tu t\'envoles.'] },
  scar: { resp: ['Tu en as vu d\'autres, à ce que je vois.'], fear: ['Ces cicatrices… Tu ne t\'es pas fait ça en cueillant des fleurs.'] },
  hurt: { like: ['Tu es blessé{e}. Fais-toi soigner.', 'Assieds-toi, tu tiens à peine debout.'], envy: ['Tu boites… Ce serait dommage qu\'il t\'arrive malheur.'], fear: ['Tu saignes…'] },
  blood: { fear: ['C\'est du sang, sur toi ?', 'N\'approche pas, tu es couvert{e} de sang !'], scorn: ['D\'où vient ce sang ? Je t\'ai à l\'œil.'] },
  old: { resp: ['Bien le bonjour, l\'ancien{ne}.'] },
  unkempt: { scorn: ['Un coup de rasoir ne te ferait pas de mal.', 'On dirait que tu sors des bois.'] },
  drunk: { scorn: ['Tu as bu. Va cuver ailleurs.'], like: ['Toi, tu sors de la taverne !'] },
  might: { resp: ['On n\'aimerait pas t\'avoir contre soi.', 'Tu as l\'air solide.'], like: ['Tu es fort{e} ! Tu as déjà tué un ours ?'], envy: ['Tu te crois fort{e}, hein ?'], fear: ['Je… je ne cherche pas d\'ennuis.'] },
  charm: { like: ['Tu as de l\'allure, toi.', 'Ça fait plaisir, un visage avenant.'], resp: ['Tu as de l\'allure, toi.'], scorn: ['Toi, tu n\'as pas l\'air commode.'] },
  lore: { resp: ['Tu as l\'air d\'un{e} {homme} de savoir.', 'On voit que tu as lu des livres, toi.'], fear: ['Tu sens la sorcellerie, toi.'] },
  agile: { resp: ['Tu as le pas léger, toi.', 'Souple comme un chat.'], like: ['Tu as le pas léger, toi.'] },
  status: { resp: ['Mes respects, {sire}.', 'Bien le bonjour, {sire}.'], envy: ['Les grands, toujours les grands…', 'Belle vie que la tienne, hein ?'] },
  beneath: { scorn: ['Tu ne sais pas à qui tu parles.', 'Reste à ta place.'] },
  livery: { resp: ['La livrée du roi… Bien le bonjour.'], scorn: ['Un chien du roi.'] },
  ours: { like: ['Salut à la garde !'] }, town: { like: ['Salut, voisin{e} !'] },
  warm: { like: ['Tu as l\'air d\'une bonne personne.', 'Ça fait du bien, un sourire.'] }, cold: { scorn: ['Tu n\'as pas l\'air commode.'] },
  dread: { fear: ['Toi, tu me fais froid dans le dos.'], resp: ['Tu as une sale tête. J\'aime ça.'] },
  fame: { resp: ['Je sais qui tu es. On parle de toi.'], like: ['On dit du bien de toi, par ici.'], scorn: ['Je sais ce que tu as fait. Va-t\'en.'], fear: ['C\'est toi… Je ne veux pas d\'ennuis.'] },
  kin: { like: ['Ah, te voilà !'], scorn: ['Encore toi.'] },
  afraid: { envy: ['Tu trembles ? Tu as bien raison.', 'Je sens ta peur d\'ici.'], scorn: ['Tu trembles comme une feuille.', 'Quelle poule mouillée !'], like: ['N\'aie pas peur, va. Personne ne te veut de mal.'] },
  proud: { scorn: ['Tu te crois au-dessus des autres ?', 'Baisse donc le nez, tu vas attraper la pluie.'], resp: ['Tu portes haut la tête. Ça me plaît.'] },
  brave: { resp: ['Toi, tu n\'as pas froid aux yeux.', 'Il en faut, du cran, pour marcher comme ça.'], like: ['Avec toi, je n\'ai pas peur.'] },
  meek: { scorn: ['Redresse-toi un peu, voyons !'] }
};
// Le mot glissé à un tiers sur {N}.
const ABOUT = {
  rich: ['{N} est bien mis{e}, tu as vu ?', 'Tu as vu la mise de {N} ? Ça doit coûter gros.'], dirt: ['{N} sent l\'écurie à dix pas.'], rags: ['Tu as vu les hardes de {N} ?'],
  clash: ['{N} est attifé{e} n\'importe comment.'], fine: ['Tu as vu ce que porte {N} ? {Du} !'], armed: ['{N} se promène armé{e}. Je n\'aime pas ça.'], drawn: ['{N} a sorti sa lame !'],
  mine: ['{N} porte une de mes lames !'], master: ['L\'arme de {N} sort de chez un maître.'], fit: ['Quelle carrure, {N} !'], scar: ['{N} en a vu d\'autres.'], hurt: ['{N} est blessé{e}. Il faudrait l\'aider.'],
  blood: ['Il y a du sang sur {N}…'], might: ['{N} a l\'air fort{e} comme un bœuf.'], charm: ['{N} a de l\'allure.'], lore: ['{N} a l\'air savant{e}.'], agile: ['{N} a le pas léger.'],
  status: ['C\'est quelqu\'un, {N}.'], beneath: ['{N} ? Personne.'], warm: ['{N} a bon cœur.'], dread: ['{N} me fait froid dans le dos.'], fame: ['On parle beaucoup de {N}.'],
  afraid: ['{N} tremble comme une feuille.'], proud: ['{N} se croit au-dessus de tout le monde.'], brave: ['{N} n\'a peur de rien.'], meek: ['{N} n\'a pas de cran.'],
  drunk: ['{N} a encore bu.'], unkempt: ['{N} aurait besoin d\'un barbier.'], livery: ['{N} porte la livrée du roi.'], poor: ['{N} n\'a pas un sou, ça se voit.']
};
const AX_ABOUT = { like: '{N} me plaît bien.', resp: '{N} inspire le respect.', fear: '{N} me fait peur.', envy: '{N} a de la chance.', scorn: 'Je n\'aime pas la tête de {N}.' };
const AGREE = ['C\'est bien vrai.', 'Je l\'ai remarqué aussi.'], DIS = ['Bah, je n\'ai rien remarqué.', 'Tu exagères.'], NONE = ['Ah ?', 'Si tu le dis.'];
// Pour la fiche : le nom de la raison, « ta … » ou « sa … ».
const WHY = { rich: 'mise', poor: 'pauvreté', dirt: 'crasse', clean: 'mise soignée', rags: 'hardes', suit: 'tenue', acc: 'mise bien accordée', clash: 'accoutrement dépareillé', fine: 'étoffe', coarse: 'toile grossière',
  drawn: 'lame au clair', armed: 'arme', mine: 'lame (son ouvrage)', master: 'arme de maître', fine_w: 'arme d\'acier', crude: 'arme de rien', self: 'arme forgée de tes mains', spoil: 'arme de brigand', royal: 'arme du roi', home: 'fer de chez lui',
  fit: 'carrure', fat: 'embonpoint', thin: 'maigreur', scar: 'cicatrices', hurt: 'blessures', blood: 'sang sur toi', old: 'âge', unkempt: 'air négligé', drunk: 'ivresse', might: 'force', charm: 'allure', lore: 'savoir',
  agile: 'agilité', status: 'rang', beneath: 'basse condition', livery: 'livrée du roi', ours: 'livrée du bourg', town: 'voisinage', warm: 'bonté', cold: 'froideur', dread: 'air menaçant', fame: 'renommée', kin: 'ce qui vous lie', afraid: 'peur', proud: 'fierté', brave: 'courage', meek: 'manque de cran' };
Object.assign(TO, DEED_TO); Object.assign(ABOUT, DEED_ABOUT); Object.assign(WHY, DEED_WHY); // exploits, bonté, méfaits, renom, main (impress_deeds.js)
const PLURAL = /^(hardes|cicatrices|blessures|exploits|méfaits)$/, NOPOS = /^(sang sur toi|ce qui vous lie)$/;
const FEELS = { like: 'te trouve sympathique', resp: 'te respecte', fear: 'te craint', envy: 't\'envie', scorn: 'te regarde de haut' };
const PITY = /^(poor|rags|thin|hurt)$/;

const pick = (a, h) => a[(h >>> 0) % a.length];
const fill = (t, fem, P, N = '') => t.replace(/\{e\}/g, fem ? 'e' : '').replace(/\{ne\}/g, fem ? 'ne' : '').replace(/\{sire\}/g, fem ? 'madame' : 'messire').replace(/\{homme\}/g, fem ? 'femme' : 'homme')
  .replace(/\{du\}/g, DU[(P && P.tex) || ''] || 'du drap').replace(/\{Du\}/g, up(DU[(P && P.tex) || ''] || 'du drap')).replace(/\{N\}/g, N);
const DU = { velours: 'du velours', 'drap fin': 'du drap fin', fourrure: 'de la fourrure', plates: 'des plates', mailles: 'des mailles', 'laine fine': 'de la laine fine', cuir: 'du cuir', laine: 'de la laine', bure: 'de la bure', 'toile grossière': 'de la toile grossière' };
const hh = (s, i, j, k = 0) => hash2D(i * 31 + k, j, (s.seed ^ ((s.day | 0) * 0x9e37)) | 0) >>> 0;
const nameFor = (s, a, j) => { if (j === s.playerIdx) { const f = personOf(s, j).sex; return (s.ext[a] && s.ext[a].hn) ? personOf(s, j).first : f ? 'l\'étrangère' : 'l\'étranger'; } return personOf(s, j).first; };
const up = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);

// Réplique de i à j, tirée de la raison la plus forte de son élan dominant ('' si rien ne le frappe).
export function remarkOf(s, i, j, I = impressOf(s, i, j)) {
  if (!I || !I.k) return '';
  const P = presenceOf(s, j), r = I.why.find((w) => w[1] === I.k && TO[w[0]] && TO[w[0]][w[1]]) || null; if (!r) return ''; // la raison de l'élan qui domine, pas une autre
  return fill(pick(TO[r[0]][r[1]], hh(s, i, j)), P && P.fem, P);
}
// Ce que a dit de j à b : { k: 'look', line, reply } ou null. La réponse de b suit son propre regard sur j.
export function aboutOf(s, a, b, j) {
  const I = impressOf(s, a, j); if (!I || !I.k) return null;
  const P = presenceOf(s, j), r = I.why[0], pool = (r && ABOUT[r[0]]) || [AX_ABOUT[I.k]], h = hh(s, a, j, b);
  const line = fill(pick(pool, h), P && P.fem, P, nameFor(s, a, j)), Ib = impressOf(s, b, j);
  const same = Ib && Ib.k && Math.sign(Ib.score) === Math.sign(I.score), other = Ib && Ib.k && !same;
  return { k: 'look', line: up(line), reply: pick(same ? AGREE : other ? DIS : NONE, h >>> 3) };
}
// La fiche du regard : « Il te regarde de haut : ta crasse, tes hardes ». fem : celui qui regarde est une femme.
export function regardText(I, fem) {
  const il = fem ? 'Elle' : 'Il';
  if (!I || !I.k) return `${il} ne te prête pas grande attention`;
  const top = I.why.filter((w) => w[1] === I.k).slice(0, 2), pity = I.k === 'like' && top.length && PITY.test(top[0][0]);
  const words = top.map((w) => { const x = WHY[w[0]] || w[0]; return NOPOS.test(x) ? x : (PLURAL.test(x.split(' ')[0]) ? 'tes ' : /^[aeiouéâ]/.test(x) ? 'ton ' : FEM_W.test(x) ? 'ta ' : 'ton ') + x; });
  return `${il} ${pity ? 'a pitié de toi' : FEELS[I.k]}${words.length ? ' : ' + words.join(', ') : ''}`;
}
const FEM_W = /^(peur|fierté|parole|main|mise|pauvreté|crasse|tenue|étoffe|toile|lame|arme|carrure|maigreur|force|allure|agilité|livrée|basse|bonté|froideur|renommée|ivresse)/;

// Ce qu'on voit d'un être, en lignes courtes pour la fiche du regard (ui_ken.seenOf) ; you : le héros sur lui-même (ui_sheet).
const DEG = { might: 'de la force', charm: 'du charisme', lore: 'du savoir', agile: 'de l\'agilité', status: 'de l\'autorité', warm: 'de la bonté', dread: 'de la menace' };
const SRC = { master: 'œuvre d\'un maître', spoil: 'butin de brigand', royal: 'de l\'arsenal du roi', crude: 'de bronze ou de bois, sans valeur', fine: 'du bel acier', self: 'faite de ses mains' };
export function presenceLines(P, you = false) {
  if (!P) return [];
  const f = P.fem ? 'e' : '', out = [], dw = P.dirt >= 0.75 ? 'crasseu' + (P.fem ? 'se' : 'x') : P.dirt >= 0.5 ? 'sale' : P.dirt >= 0.3 ? 'poussiéreu' + (P.fem ? 'se' : 'x') : 'propre';
  out.push(`Étoffe : ${P.tex}, ${dw}${P.acc >= 0.85 ? ', bien accordé' + f : P.acc <= 0.55 ? ', dépareillé' + f : ''}${P.wear >= 0.4 ? ', usé' + f + ' jusqu\'à la corde' : ''}`);
  if (P.arm >= 2 && P.wsrc) { const tn = P.wtown >= 0 && SETTLEMENTS[P.wtown] ? SETTLEMENTS[P.wtown].name : ''; const t = SRC[P.wsrc] || (tn ? 'forgée à ' + tn : ''); if (t) out.push(`${you ? 'Ton' : 'Son'} arme : ${you && P.wsrc === 'self' ? 'faite de tes mains' : t}`); }
  const m = [];
  for (const k in DEG) { const v = P[k]; if (v >= 0.6) m.push(DEG[k]); }
  if (m.length) out.push(`${you ? 'Tu dégages' : P.fem ? 'Elle dégage' : 'Il dégage'} ${m.slice(0, 3).join(', ')}`);
  return out;
}

// « Comment me trouves-tu ? » : franche (fier, sanguin, taciturne, curieux, jovial, téméraire, stoïque, méfiant), polie (doux, loyal,
// pieux, rêveur…), flatteuse (marchand, rusé, gourmand). Rend { text, I }.
const HONEST = /^(proud|hot|grim|curious|jovial|bold|stoic|wary)$/, FLATTER = /^(sly|greedy)$/, ARMW = /^(armed|drawn|mine|master|fine_w|crude|self|spoil|royal|home|skill|green)$/;
export function lookAnswer(s, i) {
  const j = s.playerIdx, I = impressOf(s, i, j), T = traitsOf(s, i).temper.k, P = presenceOf(s, j) || {}, h = hh(s, i, j, 7);
  if (!I) return { text: '…', I };
  let good = I.why.find((w) => (w[1] === 'like' || w[1] === 'resp') && TO[w[0]] && TO[w[0]][w[1]]), bad = I.why.find((w) => (w[1] === 'scorn' || w[1] === 'fear' || w[1] === 'envy') && TO[w[0]] && TO[w[0]][w[1]]);
  const say = (w) => fill(pick(TO[w[0]][w[1]], h), P.fem, P), flatter = (FLATTER.test(T) || /merchant|innkeeper/.test(((presenceOf(s, i) || {}).trade) || '')) && ((presenceOf(s, i) || {}).age | 0) >= 3; // l'enfant dit ce qu'il voit
  let text;
  if (good && bad && ARMW.test(good[0]) && ARMW.test(bad[0])) good = null; // l'arme : un seul avis, pas « belle arme, mais elle ne tiendrait pas »
  if (flatter) text = good && !PITY.test(good[0]) ? say(good) + (I.k === 'scorn' ? ' Une vraie allure de seigneur.' : '') : 'Tu as fière allure, l\'ami' + (P.fem ? 'e' : '') + ' ! Avec un peu d\'étoffe neuve, tu serais ' + (P.fem ? 'une princesse.' : 'un prince.');
  else if (HONEST.test(T)) text = good && bad ? `${say(good)} Mais ${lowerFirst(say(bad))}` : bad ? say(bad) : good ? say(good) : 'Tu as l\'air d\'un voyageur comme un autre.';
  else text = good ? say(good) : bad && bad[0] === 'dirt' ? 'Un bain ne te ferait pas de mal, sans vouloir te vexer.' : bad ? 'Je… je ne te connais pas assez pour le dire.' : 'Tu as l\'air d\'un voyageur comme un autre.';
  return { text, I };
}
const lowerFirst = (t) => (t ? t[0].toLowerCase() + t.slice(1) : t);
