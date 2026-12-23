// www/src/under.js — Le repli du sous-sol (pur, sans import). Une galerie de mine passe sous des bois, des champs, des maisons : ses cases
// réelles sont déjà prises. La couche de profondeur k (1, 2) garde donc les mêmes coordonnées, décalées en x de -2048 cases par couche, loin de
// toute terre (fold.js fait pareil pour les étages, vers +x). Ceux du fond et ceux du jour ne se touchent, ne se voient ni ne s'entendent donc
// jamais, sans un test de plus dans les boucles du jeu ; la profondeur de chacun se lit dans sa position. Qui veut le pays au-dessus de sa tête
// (biome, région, carte, bourg le plus proche) lit surfX(x).
export const UNDER = Object.freeze({ W: 2048, EDGE: -1024, DEEP: 2 }); // largeur d'une couche, bord ouest du monde du jour, couches creusées
export const depthOf = (x) => (x < -1024 ? ((-1025 - x) >> 11) + 1 : 0); // 0 : au jour
export const surfX = (x) => (x < -1024 ? x + 2048 * (((-1025 - Math.floor(x)) >> 11) + 1) : x);
surfX.of = (n) => { n.gridX = surfX(n.gridX); return n; }; // l'être n (copie lue par getNpc) ramené au jour : carte, boussole, bourg le plus proche
export const underX = (x, k) => x - 2048 * k; // case du jour -> case de la couche k
