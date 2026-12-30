// www/src/bar_say.js — Ce qu'on dit devant un obstacle (pur, headless, 0 aléa) : l'événement bar (bar_act.js) devient une phrase, un geste et
// un regard. Chacun parle selon son caractère et ce qui l'arrête. barLine : la réplique ou '' ; barGest : [clip, vers qui] ; barToast : ce que
// le héros doit savoir (on l'appelle à l'aide, on le prévient). Rien ici ne décide : tout vient de l'événement.
import { objInfo } from './heft.js';

const WHAT = { log: 'cet arbre', cart: 'cette charrette', gate: 'la grille', water: 'l\'eau', wall: 'par ici', being: 'tout ce monde' };
const the = (e) => WHAT[e.k] || (e.k && objInfo(e.k).le) || 'ça';
const L = {
  round: ['Bon. On fait le tour.', 'C\'est bouché. Par l\'autre côté.', 'Tant pis, je contourne.'],
  over: ['Hop là.', 'Allez, par-dessus.', 'Ça s\'enjambe.'],
  clear: ['Qui a laissé $ là ?', 'Allez, ôte-toi de là.', 'Je pousse $, ce sera fait.'],
  cut: ['Une bonne hache et c\'est réglé.', 'Écartez-vous, je débite $.', 'On ne va pas dormir là. Au travail.'],
  ask: ['Hé, un coup de main !', 'Tu m\'aides avec $ ?', 'À deux, on y arrive. Tu viens ?'],
  wait: ['J\'attends que ça se dégage.', 'Bon… patience.', 'On finira bien par passer.'],
  quit: ['Tant pis. Une autre fois.', 'Ça ne passe pas. Je laisse.', 'Je ferai autre chose.'],
  lurk: ['Ici. Ils devront s\'arrêter.', 'Une route barrée… quelle aubaine.'],
  warn: ['Passe pas par là, c\'est barré.', 'La route est coupée, plus loin.', 'Fais le tour : y a $ en travers.'],
  open: ['Voilà, la route est libre.', 'C\'est dégagé !', 'Et voilà le travail.'],
  cart: ['Holà ! Un arbre en travers !', 'Doucement… c\'est barré. Je descends voir.'],
  crowd: ['Pardon…', 'On avance, devant ?', 'Laissez passer, s\'il vous plaît.']
};
const AID = { love: ['Pour toi, toujours.', 'J\'arrive, bouge pas !'], kind: ['J\'arrive.', 'Allez, à deux.', 'Bouge pas, je viens.'], coin: ['Pour une pièce, d\'accord.', 'Si tu paies, je pousse.'] };
const NO = { busy: ['J\'ai pas le temps.', 'Plus tard, je travaille.'], tired: ['Je tiens plus debout.', 'Demande à un autre, je suis rompu.'], grudge: ['Toi ? Débrouille-toi.', 'Compte pas sur moi.'], no: ['C\'est pas mon affaire.', 'Et puis quoi encore ?'] };
const HOT = { hot: { wait: 'Mais c\'est pas vrai ! Qui a mis $ là ?', clear: 'Dégage, saleté !', quit: 'J\'en ai assez, je rentre !' }, proud: { ask: 'Toi, là. Débarrasse-moi $.', clear: 'Faut-il que je fasse tout moi-même ?' }, jovial: { over: 'Et hop ! J\'ai encore mes jambes.', aid: 'À nous deux, il va voler !' },
  wary: { round: 'J\'aime pas ça. On fait le tour.', wait: 'Une route barrée… ça sent le guet-apens.' }, pious: { wait: 'C\'est une épreuve. Patience.' }, grim: { quit: 'Évidemment.', wait: 'Comme toujours.' }, dreamy: { wait: 'Il est beau, ce tronc…' }, sly: { ask: 'Tu m\'as l\'air costaud, toi.' } };
const LORD = ['Qu\'on m\'ôte $ du chemin.', 'Toi, dégage $. Je n\'attends pas.'];

// La phrase de l'événement e ; h : un hachage (>= 0) ; temper : son caractère (hero_traits) ; lord : il a l'habitude d'être servi. '' : il n'en dit rien.
export function barLine(e, h, temper = '', lord = false) {
  const own = HOT[temper] && HOT[temper][e.how], p = (l) => l[h % l.length];
  let t = e.how === 'aid' ? (e.why === 'coin' ? p(AID.coin) : own || p(AID[e.why] || AID.kind)) : e.how === 'no' ? p(NO[e.why] || NO.no)
    : e.how === 'ask' && lord ? p(LORD) : (e.how === 'wait' || e.how === 'quit') && e.k === 'being' ? p(L.crowd) : (e.how === 'round' || e.how === 'over') && h % 3 ? '' : own && h & 1 ? own : L[e.how] ? p(L[e.how]) : '';
  if (e.how === 'quit' && e.k === 'wall' && h % 4) return ''; // un petit détour manqué ne mérite pas un discours
  return t ? t.replace('$', the(e)).replace(/^./, (c) => c.toUpperCase()) : '';
}

const G = { ask: 'beckon', aid: 'nod', no: 'shake_head', quit: 'shrug', warn: 'point', open: 'wipe_brow', wait: 'size_up', cart: 'halt', clear: 'size_up', round: 'size_up' };
// Le geste qui va avec : [clip, vers qui (indice ou -1)] ou null.
export const barGest = (e) => (G[e.how] ? [G[e.how], e.to !== undefined && e.to >= 0 ? e.to : -1] : null);
// Le mot au héros, quand l'affaire le regarde ; name : comment il appelle celui qui parle.
export function barToast(e, hero, name) {
  if (e.to !== hero) return '';
  return e.how === 'ask' ? `${name} te demande un coup de main pour ${e.k === 'log' ? 'dégager la route' : 'déplacer ' + the(e)}.` : e.how === 'aid' ? `${name} vient t'aider${e.coin ? ' (' + e.coin + ' cuivre' + (e.coin > 1 ? 's' : '') + ')' : ''}.` : '';
}
