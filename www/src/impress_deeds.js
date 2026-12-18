// www/src/impress_deeds.js — Ce que l'on sait de ce qu'un être a fait et de ce qu'il est devenu (pur, 0 DOM/Three/aléa), pour le regard
// d'impress.js. La renommée du héros dans le bourg de qui regarde (repute.standing), l'estime d'un habitant ; le surnom qu'on connaît
// ici (renown.fameAt : le Louvetier est respecté, l'ombre crainte) ; ses actes vus, subis ou entendus aux veillées (memo : exploits
// contre bêtes et brigands, vie sauvée, aide, présent, leçon, grâce accordée, parole tenue ; meurtre, vol, coups, incendie, parole
// trahie) ; sa main, que seul un connaisseur sait jauger (knack.knackRead : doué, génie, ou bleu qui porte une arme). Les actes ne
// s'effacent pas parce qu'on se connaît : ils ne sont pas pondérés par la connaissance. Les répliques et les mots de la fiche suivent.
import { getNpc } from './state.js';
import { standing, placeAt } from './repute.js';
import { aboutOf, strength, kindOf } from './memo.js';
import { fameAt } from './renown.js';
import { knackRead } from './knack.js';

const N = {}, M = {};
const FEAT = /^(slay|avenge)$/, KIND = /^(save|help|gift|teach|spare|kept|wed)$/, CRIME = /^(kill|burn|rob|theft|beat)$/, FAITH = /^(broke|lie|left|quit)$/;

// Ajoute à l'élan (add de impress.judgeLook) ce que i sait de j. t : ce qui compte pour i (impress.tasteOf) ; P : ce que j dégage.
export function deedsLook(s, i, j, t, P, add) {
  const n = getNpc(s, i, M);
  if (j === s.playerIdx) {
    const tn = t.town >= 0 ? t.town : placeAt(n.gridX, n.gridY), st = tn >= 0 ? standing(s, tn) : '';
    if (st === 'honored') add('fame', 'resp', 18); else if (st === 'liked') add('fame', 'like', 9); else if (st === 'hated') add('fame', 'scorn', 22); else if (st === 'disliked') add('fame', 'scorn', 9); else if (st === 'feared') add('fame', 'fear', 20);
  } else { const es = getNpc(s, j, N).esteem | 0; if (es > 100) add('fame', 'resp', (es - 100) / 6); }
  const E = fameAt(s, j, n.gridX, n.gridY); // son surnom, s'il est connu ici
  if (E && E.rank > 0) {
    if (E.dark) { add('dark', t.outlaw ? 'resp' : 'fear', 12 * E.rank, true); if (t.law) add('dark', 'scorn', 8 * E.rank, true); }
    else {
      add('renown', 'resp', 12 * E.rank, true); if (t.child || t.soft) add('renown', 'like', 6 * E.rank, true);
      if (t.outlaw) add('renown', 'fear', 8 * E.rank, true); else if (t.T === 'hot' || t.T === 'proud') add('renown', 'envy', 5 * E.rank, true);
    }
  }
  const L = aboutOf(s, i, j); // ses actes que i a vus, subis ou entendus, les plus forts d'abord
  for (let k = 0; k < Math.min(3, L.length); k++) {
    const m = L[k], kd = kindOf(m), w = Math.min(1.5, strength(s, m) / 4), me = m[3] === i;
    if (FEAT.test(kd)) { add('feat', t.outlaw ? 'fear' : 'resp', 16 * w, true); if (t.child || t.soft) add('feat', 'like', 8 * w, true); }
    else if (KIND.test(kd)) { add('kind', 'like', (me ? 26 : 12) * w, true); if (me && kd === 'save') add('kind', 'resp', 10 * w, true); else if (t.outlaw && !me) add('kind', 'scorn', 6 * w, true); }
    else if (CRIME.test(kd)) {
      if (t.outlaw) add('crime', 'resp', 8 * w, true);
      else { add('crime', me || t.soft || t.child ? 'fear' : 'scorn', (me ? 30 : 16) * w, true); if (t.law) add('crime', 'scorn', 10 * w, true); }
    } else if (FAITH.test(kd)) add('faith', 'scorn', (me ? 22 : 10) * w, true);
  }
  if ((t.fight || t.smith || t.outlaw) && P.arm >= 2) { // la main de qui porte une arme, lue par qui s'y connaît
    const r = knackRead(s, i, j);
    if (r >= 3) add('skill', t.outlaw && !t.fight ? 'fear' : 'resp', 10 * (r - 2), true); else if (r === 0 && t.fight) add('green', 'scorn', 7);
  }
}

// Répliques (2e personne), mots glissés à un tiers, noms de la fiche : fusionnés dans impress_say.
export const DEED_TO = Object.freeze({
  feat: { resp: ['C\'est toi qui as fait ça ? Chapeau.', 'On m\'a raconté ton exploit. Respect.'], like: ['C\'est toi le héros ! Raconte !'], fear: ['Je sais ce que tu as fait aux miens…'] },
  kind: { like: ['Tu as bon cœur. Je ne l\'oublie pas.', 'Les gens comme toi, il n\'y en a pas assez.'], resp: ['Je te dois la vie. Ma porte t\'est ouverte.'], scorn: ['Toujours à jouer les bons samaritains…'] },
  crime: { scorn: ['Je sais ce que tu as fait.', 'On ne veut pas de gens comme toi ici.'], fear: ['N\'approche pas… Je sais de quoi tu es capable.'], resp: ['Il paraît que tu ne fais pas dans la dentelle.'] },
  faith: { scorn: ['Ta parole ne vaut pas un clou.', 'Tu m\'as trahi{e}. Je m\'en souviens.'] },
  renown: { resp: ['C\'est toi dont on parle partout ?', 'Ton nom court les routes.'], like: ['C\'est toi, le héros ? Pour de vrai ?'], fear: ['On parle de toi jusque dans les bois. Ça ne me plaît pas.'], envy: ['La gloire, toujours la gloire…'] },
  dark: { fear: ['Je sais qui tu es… Laisse-moi tranquille.'], scorn: ['Ton nom sent le sang.'], resp: ['On parle de toi dans les bois. Respect.'] },
  skill: { resp: ['Toi, tu sais tenir une arme.', 'Belle main. Ça se voit à ta façon de la porter.'], fear: ['Tu sais t\'en servir, de ta lame…'] },
  green: { scorn: ['Tu tiens ton arme comme un balai.'] }
});
export const DEED_ABOUT = Object.freeze({ feat: ['{N} a fait un sacré exploit.'], kind: ['{N} a bon cœur.'], crime: ['Méfie-toi de {N}, on connaît ses méfaits.'], faith: ['{N} n\'a qu\'une parole : la mauvaise.'],
  renown: ['C\'est {N}, celui dont on parle partout !'], dark: ['C\'est {N}… On dit des choses terribles à son sujet.'], skill: ['{N} sait tenir une arme.'], green: ['{N} tient son arme comme un balai.'] });
export const DEED_WHY = Object.freeze({ feat: 'exploits', kind: 'bonté passée', crime: 'méfaits', faith: 'parole trahie', renown: 'renommée', dark: 'sombre renom', skill: 'main sûre', green: 'main de bleu' });
