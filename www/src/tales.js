// www/src/tales.js — Les histoires grossissent de bouche en bouche (pur, 0 DOM/Three/aléa). Qui a vu raconte ce qu'il a vu ; qui le
// tient d'un autre, qui le tenait d'un autre, en rajoute : le loup devient une meute, le sauvetage dure toute la nuit, le voleur a tout
// pris jusqu'aux bottes. Rien n'est tiré au hasard : la même personne raconte toujours la même version (hachage du souvenir et du
// conteur). Un témoin qui entend la version gonflée rectifie (chatMem.fix). Les légendes grandissent ainsi, et la chronique du héros
// (ui_chronicle) compte les versions qui courent.
import { hash2D } from './state.js';
import { MK } from './memo.js';

export const TALE = Object.freeze({ eye: 2, odds: 2 }); // les 2 premiers qui le savent l'ont vu (ou presque) ; 1 conteur sur 2 en rajoute
const EMB = {
  slay: [' — et pas un seul : une meute entière', ' à mains nues, à ce qu\'il paraît', ' d\'un seul coup, sans même reculer', ' — une bête grande comme un cheval'],
  slayp: [' — et toute sa bande avec lui', ' d\'un seul coup, sans même reculer', ' à un contre cinq, à ce qu\'il paraît'],
  maul: [' — une bête grande comme un cheval', ' — et elle rôde encore, la nuit', ' — on n\'a retrouvé que ses bottes'],
  kill: [' — à la hache, en pleine nuit', ' — sans un mot, sans une raison', ' — et il a ri, paraît-il'],
  save: [' — on le croyait déjà mort', ' — de ses mains, toute la nuit, sans dormir'],
  rob: [' — jusqu\'à ses bottes', ' — toute une année d\'économies'],
  burn: [' — toute la grange, avec les bêtes dedans', ' — on voyait les flammes depuis l\'autre rive'],
  avenge: [' — il l\'a cherché trois jours et trois nuits'], spare: [' — alors qu\'il avait la lame sur sa gorge']
};
const FIX = {
  slay: 'Non, j\'y étais. Une seule bête, et pas si grosse. Les gens en rajoutent.', maul: 'J\'y étais : ça s\'est passé plus simplement que ça. Mais c\'était déjà bien assez.',
  kill: 'J\'y étais. Ne raconte pas n\'importe quoi : c\'est déjà assez terrible comme ça.', save: 'J\'y étais, moi. C\'était moins long, mais c\'était du beau travail.',
  rob: 'Pas jusqu\'aux bottes, quand même. J\'y étais.', burn: 'J\'y étais : une grange, oui. Pas tout le village.'
};
const pos = (m, i) => { const k = m.indexOf(i, 7); return k < 7 ? -1 : k - 7; };

// La version de i du souvenir m : null s'il l'a vu (ou presque), sinon [début, ce qu'il y ajoute] — une fois sur TALE.odds.
export function taleOf(s, i, m) {
  const k = MK[m[1]][0], p = pos(m, i), E = EMB[k === 'slay' && m[3] >= 0 ? 'slayp' : k]; if (p < TALE.eye || !E) return null; // un brigand abattu : pas de meute
  const h = hash2D(m[0] * 31 + m[1], i * 7 + m[2], s.seed | 0) >>> 0; if (h % TALE.odds) return null;
  return ['On raconte que ', E[(h >>> 4) % E.length]];
}
// memo_say (memLine.tale) : la phrase entière, gonflée (« On raconte qu'un loup a tué Aldric — une bête grande comme un cheval »), ou null.
export function taleLine(s, i, m, core) { const T = taleOf(s, i, m); return T ? `${/^[aeiouyéè]/i.test(core) ? 'On raconte qu\'' : T[0]}${core}${T[1]}` : null; }
// chatMem.fix : b a vu ce que a raconte en le gonflant — il rectifie. null sinon.
export function taleFix(s, a, b, m) { const p = pos(m, b); return p >= 0 && p < TALE.eye && taleOf(s, a, m) ? FIX[MK[m[1]][0]] || 'J\'y étais : ce n\'est pas tout à fait ça.' : null; }
// Combien de versions gonflées circulent de m (pour la chronique et la gloire).
export function taleCount(s, m) { let k = 0; for (let j = 7 + TALE.eye; j < m.length; j++) if (taleOf(s, m[j], m)) k++; return k; }
