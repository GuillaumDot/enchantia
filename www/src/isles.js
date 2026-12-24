// www/src/isles.js — Géométrie de l'île PvP (pur, ZÉRO import : land.js le lit). Le monde compte deux îles sur la même grille :
// l'île PvE autour de l'origine (land.js : anneaux Z1 au centre … Z5 en couronne, rivage à ~470 cases) et l'île PvP, un disque de
// ~334 cases de rayon (1,4 km²) dont le centre est à ~890 cases de l'origine, dans un cône de ±20° autour de l'axe Y : la graine
// tire le côté (nord ou sud), l'angle et la distance. Entre les deux, un détroit d'eau profonde d'au moins 30 cases partout
// (rivage PvE le plus lointain : 502 cases ; rivage PvP le plus proche : D - R - WARP / 2 = 536 cases). Bornes dures respectées :
// terre à x ≤ 1024 (fold.js replie les étages dans x ∈ ]1024, 9216[), |y| < 2000 (clés de case x * 4096 + y).
// Les anneaux de l'île PvP sont inversés : la coordonnée de bord (1 au centre … 5,3 au rivage, land.zoneRaw) donne Z5 PvP au
// centre et Z1 PvP au rivage (ringOf). Le rivage est en étoile autour du centre (le bruit ne dépend que de la direction, land.js) :
// en s'éloignant du centre, la zone ne remonte jamais.
export const ISLES = Object.freeze({
  D: 890, DV: 16, // distance du centre PvP à l'origine : D à D + DV cases
  R: 334, // rayon moyen du rivage PvP (cases)
  CONE: 20, // demi-angle du cône autour de l'axe Y (degrés)
  SPAN: 4.45, // du centre au rivage en unités de zone (land.COAST - 0,85) : un anneau PvP = R / SPAN = 75 cases
  WARP: 40, // découpe du rivage : ±20 cases selon la direction (caps et baies)
  LOBE: 110, // rayon du cercle où ce bruit est lu (~14 caps autour de l'île) ; en deçà, la découpe s'efface vers le centre
  REACH: 80, // eaux de l'île PvP : jusqu'à R + REACH cases du centre (onPvp)
  XMAX: 1024, YMAX: 2000, STRAIT: 30 // bornes dures de la terre PvP ; largeur garantie du détroit d'eau profonde
});
function mix(seed) { // même hachage que state.hash2D (recopié : zéro import)
  let h = (seed ^ 0x15e5a11) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
const PM = new Map(); let LS = -1, LP = null; // îles gardées par graine ; LS, LP : la dernière graine lue (chemin court)
// Île PvP de cette graine : centre (cx, cy) en cases entières, axe unitaire origine -> centre (ux, uy : l'axe du pont), distance d
// du centre à l'origine, rayon r, largeur d'un anneau ring (cases par unité de zone), r2 = (r + REACH)². Objet figé, gardé.
export function pvpOf(seed) {
  seed >>>= 0; if (seed === LS) return LP;
  let p = PM.get(seed);
  if (!p) {
    const h = mix(seed), a = ((h & 0xffff) / 65535 * 2 - 1) * ISLES.CONE * Math.PI / 180, side = (h >>> 16) & 1 ? 1 : -1, d0 = ISLES.D + ((h >>> 17) % (ISLES.DV + 1));
    const cx = Math.round(Math.sin(a) * d0), cy = Math.round(side * Math.cos(a) * d0), d = Math.sqrt(cx * cx + cy * cy); // axe et distance relus sur le centre entier : les mêmes sur toute machine
    p = Object.freeze({ cx, cy, ux: cx / d, uy: cy / d, d, r: ISLES.R, ring: ISLES.R / ISLES.SPAN, r2: (ISLES.R + ISLES.REACH) ** 2 });
    if (PM.size > 255) PM.clear(); PM.set(seed, p);
  }
  LS = seed; LP = p; return p;
}
// La case est-elle dans les eaux de l'île PvP (disque de R + REACH cases autour de son centre) ? Test bon marché, sans bruit :
// hors de ce disque, rien de l'île PvP n'existe ; dedans, land.zoneRaw.pvp dit laquelle des deux îles tient la case.
export function onPvp(seed, x, y) { const p = pvpOf(seed), dx = x - p.cx, dy = y - p.cy; return dx * dx + dy * dy < p.r2; }
// Zone PvP 1..5 d'une coordonnée de bord ze (1 au centre … 5,3 au rivage, plus en mer) : anneaux inversés.
export function ringOf(ze) { return 6 - Math.round(ze > 5.49 ? 5.49 : ze < 1 ? 1 : ze); }
