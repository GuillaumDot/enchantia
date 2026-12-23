// www/src/fold.js — Le repli des niveaux (pur, sans import). Une maison à étages n'occupe qu'une emprise sur la grille : le niveau où se tient le
// héros (à défaut, le rez-de-chaussée) garde les vraies cases ; qui se trouve sur un autre niveau est rangé au même endroit, décalé en x de
// 2048 cases par niveau, loin de toute terre. Deux êtres de deux étages ne se touchent, ne se voient ni ne s'entendent donc jamais, sans un
// test de plus dans les boucles du jeu, et le niveau de chacun se lit dans sa position (jamais dans un champ à côté : rien à perdre au
// chargement). Niveaux : -1 cave, 0 rez-de-chaussée, 1 étage, 2 combles.
const LO = 1024, HI = 9216; // au-delà de HI, ce n'est plus un repli
export const foldX = (x, k) => x + 2048 * (k + 2); // case réelle -> case rangée du niveau k
export const levelOf = (x) => (x > LO && x < HI ? ((x + 1024) >> 11) - 2 : null); // null : une vraie case (le niveau montré)
export const realX = (x) => (x > LO && x < HI ? x - (((x + 1024) >> 11) << 11) : x);
