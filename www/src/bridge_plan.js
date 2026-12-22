// www/src/bridge_plan.js — Plan des ponts (pur) : chaque passage d'une route, d'une rue ou d'un sentier sur l'eau est un ouvrage
// décrit une fois (rives, largeur, portée, genre), au lieu d'être deviné trois fois (grille, relief, rendu). Construit au premier
// usage, une fois routes et sentiers tracés. Genres : pas de pierres (sentier, eau étroite), passerelle de planches à main courante,
// pont de bois à garde-corps, pont de pierre à arches (grande route, près d'une ville).
export const BRIDGE = Object.freeze({ STONES: 0, PLANK: 1, WOOD: 2, STONE: 3 });
let LIST = null;
export function bridgesOf() { return LIST || (LIST = []); } // [{ id, x0, y0, x1, y1, w, span, type, cells: [x, y, …] }]
export function bridgeAt(x, y) { return null; } // ouvrage qui couvre la case, ou null
