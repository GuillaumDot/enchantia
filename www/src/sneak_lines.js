// www/src/sneak_lines.js — Ce qui se dit quand on se cache, qu'on s'éclaire, qu'on vole (pur, 0 DOM ni aléa). Une ligne par fait, au ton de
// celui qui parle (son tempérament) : la victime qui sent une main, le témoin, le garde qui tient le voleur, le peureux qui retient son
// souffle, la recrue qui lève sa torche, les enfants qui jouent. Bulles : sneak_fx.js ; dialogue : pilfer_talk.js.
import { traitsOf } from './hero_traits.js';
import { seekLines } from './hide_seek.js';

export const SNEAK_SAY = Object.freeze({
  felt: { any: ['Au voleur ! Ma bourse !', 'Hé ! Lâche ça !', 'Ôte ta main de là !'], hot: ['Je vais te casser les doigts !', 'Voleur ! Reviens ici !'], gentle: ['Oh ! Mais… au voleur !'], wary: ['Je le savais ! Au voleur !'], dreamy: ['Hein ? Mais… ma bourse !'] },
  seen: { any: ['Au voleur ! Là, celui-là !', 'Arrêtez-le ! Il l\'a volé !', 'Je l\'ai vu faire ! Au voleur !'], jovial: ['Eh ! C\'est pas ta bourse, ça !'] },
  miss: { any: ['Ma bourse ! On m\'a volé !', 'Où sont passées mes pièces ?', 'Je les avais ce matin, mes sous…'], hot: ['Quel fils de chien m\'a fait les poches ?'], thrifty: ['Il en manque. Je compte toujours. Il en manque !'], stoic: ['On m\'a volé. Bon.'], gentle: ['Il devait en avoir plus besoin que moi…'] },
  food: { any: ['On m\'a pris mon manger !', 'Et mon souper, il est où ?'] },
  caught: { any: ['Je te tiens ! Rends ça.', 'Fini de courir.', 'Vide tes poches. Tout de suite.'], proud: ['On ne vole pas sous mes yeux.'] },
  sorry: { any: ['Pitié ! Je le rends !', 'J\'avais faim…', 'C\'est bon, c\'est bon ! Tiens.'], hot: ['Lâche-moi, chien de garde !'], proud: ['Tu fais erreur. On me l\'a donnée.'] },
  away: { any: ['Il a filé…', 'Trop rapide pour moi.', 'Je le retrouverai.'] },
  hush: { any: ['Chut… il est encore là ?', 'Ne bouge pas. Ne respire pas.', 'Il m\'a pas vu…'], bold: ['Qu\'il approche, seulement…'] },
  out: { any: ['Il est parti ?', 'Ouf…', 'J\'ai cru y passer.'], stoic: ['Voilà. C\'est fini.'] },
  lit: { any: ['Je t\'éclaire.', 'On n\'y voit goutte. J\'allume.', 'Reste dans ma lumière.'], bold: ['Je passe devant avec la torche.'] },
  dark: { any: ['J\'éteins.', 'Plus de lumière. Compris.', 'Chut. Dans le noir, alors.'] },
  lurk: { any: ['Qui va là ?', 'Il y a quelqu\'un, dans l\'ombre !', 'Je te vois, toi !'] } });
// La phrase du genre k pour i.
export function sneakLine(s, i, k) {
  const L = k === 'caught_kid' ? { any: seekLines.caught } : SNEAK_SAY[k] || (seekLines[k] && { any: seekLines[k] }); if (!L) return ''; const own = L[traitsOf(s, i).temper.k], h = (i * 7 + (s.tick >> 4)) >>> 0;
  return own && h % 3 ? own[h % own.length] : L.any[h % L.any.length];
}
// Ce qu'un fait fait dire : [[qui, genre, d'un ton hostile]], du premier qui parle au dernier.
export function sneakSays(e, s) {
  const i = e.idx, H = s.playerIdx, P = (k, g, hot = 0) => (k >= 0 && k !== H ? [[k, g, hot]] : []);
  switch (e.t) {
    case 'pilfer_cry': return P(i, i === e.of ? 'felt' : 'seen', 1);
    case 'pilfer_miss': return P(i, e.item ? 'food' : 'miss');
    case 'pilfer_end': return e.how === 'caught' ? [...P(e.by, 'caught', 1), ...P(i, 'sorry')] : e.how === 'away' ? P(e.by, 'away') : [];
    case 'lurker': return P(e.by, 'lurk', 1);
    case 'mate_light': return e.on ? P(i, 'lit') : e.why === 'hide' ? P(i, 'dark') : [];
    case 'stoop': return e.p ? (e.why === 'fear' ? P(i, 'hush') : []) : e.was === 'fear' ? P(i, 'out') : [];
    case 'seek': return e.k === 'found' ? [...P(i, 'found'), ...P(e.of, 'caught_kid')] : P(i, e.k);
    default: return [];
  }
}
