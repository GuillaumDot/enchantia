// www/src/barter_lines.js — Les mots des échanges (pur, 0 DOM/Three/aléa) : proposer, marchander, donner, prêter, rendre, refuser, se
// passer un tuyau, crier sa marchandise au marché. Une réplique et sa réponse, tirées de ce qui se passe vraiment (l'objet, le prix, le
// nom de l'autre, la raison) ; la voix de chacun s'y ajoute (voice.js, dans npc_cross.cross.say).
import { personOf } from './npc_names.js';
import { SETTLEMENTS } from './settlement.js';
import { aP } from './npc_story.js';
import { wordsOf, isFood, isTool } from './barter_need.js';

const NUM = ['', '', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize'];
const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
const W = (k) => wordsOf(k) || ['l\'objet', 'ton objet', 'cet objet', 'un objet', 'objets'];
const pick = (L, h) => L[(h >>> 0) % L.length];
const first = (s, i) => personOf(s, i).first, fem = (s, i) => personOf(s, i).sex === 1;
export const the = (k) => W(k)[0], your = (k) => W(k)[1], some = (k) => (k === 'food' ? 'de quoi manger' : W(k)[2]);
export const count = (k, n = 1) => (k === 'copper' ? coins(n) : n > 1 ? `${NUM[n] || n} ${W(k)[4]}` : W(k)[3]); // « deux poissons », « un fagot »
export const coins = (c) => (c > 1 ? `${NUM[c] || c} cuivres` : 'un cuivre');
const pl = (k, n = 1) => n > 1 || /^(tes|des|les) /.test(W(k)[1]), ofIt = (k, n) => (pl(k, n) ? 'les' : /^(la|une|de la) /.test(W(k)[0]) ? 'la' : 'le'); // « Prends-le », « Prends-les »

// L'échange d (barter.dealOf) en deux répliques : { a: qui parle, b, line, reply }.
export function dealLines(s, d, h = 0) {
  const { x, y, k, n } = d, q = count(k, n), so = some(k), X = first(s, x), Y = first(s, y), hot = d.w >= 70, say = (a, b, line, reply) => ({ a, b, line: cap(line), reply: cap(reply) });
  if (d.v === 'sell') return h & 1
    ? say(y, x, pick([`tu me vendrais ${q} ?`, `il me faudrait ${so}. Tu en as ?`, `combien pour ${q} ?`, `${X}, tu aurais ${so} à vendre ?`], h >>> 2), pick([`${coins(d.c)}, et marché conclu.`, `pour toi, ${coins(d.c)}.`, `${coins(d.c)}. Et je ne te vole pas.`, `donne ${coins(d.c)} et prends-${ofIt(k, n)}.`], h >>> 5))
    : say(x, y, pick([`j'ai ${so} de trop. ${cap(coins(d.c))}, ça te va ?`, `tu cherchais ${so} ? ${cap(q)}, ${coins(d.c)}.`, `${Y}, regarde : ${q}. ${cap(coins(d.c))}, et c'est affaire faite.`], h >>> 2), pick(['Affaire conclue.', 'Ça me va. Tiens.', 'C\'est honnête. Voilà.', d.c > 5 ? 'Tu es dur en affaires… Allez, va.' : 'À ce prix-là, je ne dis pas non.'], h >>> 5));
  if (d.v === 'swap') { const q2 = count(d.k2, d.n2); return h & 1
    ? say(x, y, pick([`${q} contre ${q2}, ça te dit ?`, `je te donne ${q}, tu me donnes ${q2} ?`, `on troque ? ${cap(q)} contre ${q2}.`], h >>> 2), pick(['Tope là.', 'Marché conclu.', 'Ça m\'arrange bien.', 'Volontiers, j\'en cherchais.'], h >>> 5))
    : say(y, x, pick([`j'ai ${q2} dont je ne fais rien. Tu n'aurais pas ${so} ?`, `il me faut ${so}, et je n'ai ${/^u/.test(q2) ? 'qu\'' : 'que '}${q2} à t'offrir.`], h >>> 2), pick([`justement ! ${cap(q)}, et on est quittes.`, `${q}. Échangeons.`, 'Ça tombe bien, il m\'en fallait. Tope là.'], h >>> 5)); }
  if (d.v === 'gift') return hot
    ? say(x, y, pick(k === 'herb' || k === 'bandage' ? ['Tu fais peine à voir. Prends ça.', `tiens, ${so}. Soigne-toi, va.`] : ['Tiens, prends ça. Tu as une mine de carême.', `mange, ${Y}. C'est de bon cœur.`, `tiens, ${q}. On ne laisse pas un voisin le ventre vide.`], h >>> 2), pick(['Merci. Je te revaudrai ça.', 'Tu me sauves. Je ne l\'oublierai pas.', `que les dieux te le rendent, ${X}.`], h >>> 5))
    : say(x, y, pick([`tiens, ${q}. J'en avais de trop.`, `je t'ai gardé ${q}.`, `prends donc ${q}, ça se perdrait.`], h >>> 2), pick(['Oh, merci !', 'Tu penses toujours à moi.', isFood(k) ? 'On le mangera ce soir. Merci.' : 'Ça tombe bien. Merci.'], h >>> 5));
  if (d.v === 'lend') return k === 'copper' ? say(x, y, `tiens, ${coins(n)}. Tu me les rendras quand tu pourras.`, pick([`tu es ${fem(s, x) ? 'une vraie amie' : 'un vrai ami'}.`, 'Je te les rends dès que je peux.'], h >>> 5))
    : say(y, x, pick([`tu me prêterais ${your(k)} ? Je te ${pl(k) ? 'les' : ofIt(k)} rends dans quelques jours.`, `il me manque ${so} pour l'ouvrage. Tu m'en prêtes une ?`], h >>> 2), pick([`prends-${ofIt(k)}, mais rapporte-${ofIt(k)}-moi.`, `entre voisins, c'est normal. Fais-y attention.`], h >>> 5));
  if (d.v === 'no') return d.why === 'debt' ? say(y, x, `tu me prêterais ${your(k)} ?`, pick(['À toi ? On m\'a dit que tu ne rendais jamais rien.', 'Rends d\'abord ce que tu dois aux autres.'], h >>> 5))
    : say(y, x, pick([`tu n'aurais pas ${so} ?`, `il me faudrait ${so}…`], h >>> 2), pick(['Pas pour toi.', 'Pour toi ? Plus rien.', 'Demande à un autre.'], h >>> 5));
  return h & 1 ? say(y, x, `combien pour ${q} ?`, pick([`${coins(d.c)}. C'est mon prix, à prendre ou à laisser.`, `${coins(d.c)}, pas un de moins.`], h >>> 5)) // dear : trop cher
    : say(x, y, `${q}, ${coins(d.c)}. Ça t'intéresse ?`, pick(['À ce prix-là ? Je m\'en passerai.', 'Tu rêves. Bonne journée.', 'C\'est trop cher pour ma bourse.'], h >>> 5));
}
// i rend à j ce qu'il lui avait emprunté (k, n), late : avec du retard.
export function backLines(s, i, j, k, n, late, h = 0) {
  return { a: i, b: j, line: cap(late ? pick([`voilà ${k === 'copper' ? 'tes ' + coins(n) : your(k)}. Pardon d'avoir tardé.`, `je te rends ${k === 'copper' ? 'ton argent' : your(k)}. Mieux vaut tard que jamais.`], h) : pick([`je te rapporte ${k === 'copper' ? 'tes ' + coins(n) : your(k)}. Merci encore.`, `tiens, ${k === 'copper' ? 'tes ' + coins(n) : your(k)}. Comme promis.`], h)),
    reply: late ? pick(['Ah, quand même. Je n\'y croyais plus.', 'J\'allais venir te le réclamer.'], h >>> 4) : pick(['Je savais que je pouvais compter sur toi.', 'Quand tu veux.', 'Voilà qui est honnête.'], h >>> 4) };
}
// Venu exprès pour k, et il n'y en a plus.
export function lateLines(s, i, j, k, give, h = 0) {
  return give ? { a: i, b: j, line: `On m'a dit que tu cherchais ${some(k)}.`, reply: pick(['C\'est gentil, mais j\'ai trouvé.', `Trop tard, je me suis ${fem(s, j) ? 'arrangée' : 'arrangé'}.`], h) }
    : { a: i, b: j, line: pick([`On m'a dit que tu avais ${some(k)} de trop.`, `Il te reste ${some(k)} ?`], h >>> 3), reply: pick(['Trop tard, je n\'en ai plus.', 'Plus maintenant. Repasse un autre jour.'], h) };
}
const townName = (id) => { const k = SETTLEMENTS.findIndex((t) => t.id === id); return k >= 0 ? aP(k) : 'au bourg voisin'; };
const LESS = (r) => (r >= 1.9 ? 'deux fois plus cher' : r > 1 ? 'plus cher' : r <= 0.55 ? 'moitié moins cher' : 'moins cher');
// Un tuyau x (barter_tips.tipBetween) en deux répliques. nm(j) : comment on nomme le tiers.
export function tipLines(s, x, h = 0) {
  const nm = x.j >= 0 ? first(s, x.j) : '', elle = x.j >= 0 && fem(s, x.j), out = (line, reply) => ({ a: x.a, b: x.b, line: cap(line), reply: cap(reply) });
  if (x.kind === 'ask') return out(pick([`tu ne saurais pas qui a ${some(x.k)} ?`, `je cherche ${some(x.k)}. Une idée ?`, `il me faut ${some(x.k)}, et je ne sais plus à qui demander.`], h), pick([`${nm} en a de trop. Va ${elle ? 'la' : 'le'} voir de ma part.`, `demande à ${nm}. J'en ai vu chez ${elle ? 'elle' : 'lui'}.`, `${nm}, je crois bien.`], h >>> 4));
  if (x.kind === 'need') return out(pick([`${nm} cherche ${some(x.k)}. Toi qui en as${isTool(x.k) ? ' une' : ''}…`, `tu as ${some(x.k)} ? ${nm} en demandait partout.`], h), pick([`${nm} ? J'irai ${elle ? 'la' : 'le'} trouver.`, 'Bon à savoir. J\'y passerai.', 'Tiens donc. Ça peut s\'arranger.'], h >>> 4));
  if (x.kind === 'debt') return out(pick([`ne prête rien à ${nm}. ${x.own ? 'J\'attends encore ' + (x.k === 'copper' ? 'mon argent.' : 'qu\'on me rende ' + the(x.k) + '.') : 'On ne revoit rien, avec ' + (elle ? 'elle.' : 'lui.')}`, `${nm} ? Compte tes affaires après son passage.`], h), pick(['Merci de me prévenir.', 'Ah bon ? Je m\'en souviendrai.'], h >>> 4));
  return out(`${townName(x.town)}, ${the(x.k)} ${pl(x.k) ? 'se vendent' : 'se vend'} ${LESS(x.r)} qu'ici.`, pick(['Bon à savoir.', x.up ? 'Autant que ça ? J\'en garderai de côté.' : 'Et moi qui paie le prix fort !', 'Tu m\'en diras tant.'], h >>> 4));
}
// Le cri de qui vend sur la place, un jour de marché.
export const cry = (k, h = 0) => pick([`${cap(some(k))} ! Qui veut ${some(k)} ?`, `Approchez ! J'ai ${some(k)}, et pas cher !`, `${cap(some(k))} ! Approchez, approchez !`], h);
