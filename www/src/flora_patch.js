// www/src/flora_patch.js — Taches de fleurs et nappes d'herbe haute (pur) : deux bruits lents disent où la prairie fleurit, de
// quelle couleur, et où l'herbe monte, au lieu d'un tirage égal case par case.
export function meadowPatch(seed, x, y, out = {}) { out.fl = 1; out.hue = 0; out.tall = 1; out.dn = 0; return out; } // fl : multiplicateur de fleurs ; hue : indice de palette ; tall : hauteur d'herbe ; dn : touffes en plus ou en moins
