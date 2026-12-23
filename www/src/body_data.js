// www/src/body_data.js — Gabarit de chaque être mesuré sur son modèle 3D (CORE pur). ÉCRIT PAR tools/bodies.mjs : ne pas retoucher à la main.
// Adulte à l'échelle 1, au repos, en mètres. r : demi-largeur du tronc (sans bras, bois, ailes, queue ni équipement) ; zf / zb : du centre au
// museau / à la croupe ; h : hauteur sans les bois ; eye : hauteur de l'œil ; humains : w = largeur bras compris, fat = ce qu'un gros ajoute à r.
export const BODY_DATA = Object.freeze({
  aurochs: { r: 0.39, zf: 1.86, zb: 1.29, h: 1.75, eye: 1.26 },
  basilisk: { r: 0.25, zf: 1.08, zb: 1.44, h: 0.6, eye: 0.53 },
  bear: { r: 0.31, zf: 1.08, zb: 0.86, h: 1.15, eye: 0.84 },
  boar: { r: 0.21, zf: 0.91, zb: 0.6, h: 0.96, eye: 0.68 },
  chamois: { r: 0.15, zf: 0.68, zb: 0.46, h: 1.08, eye: 0.93 },
  chicken: { r: 0.09, zf: 0.2, zb: 0.2, h: 0.42, eye: 0.39 },
  cow: { r: 0.3, zf: 1.29, zb: 1.06, h: 1.39, eye: 1.14 },
  eel: { r: 0.23, zf: 1.68, zb: 1.7, h: 0.37, eye: 0.22 },
  elk: { r: 0.35, zf: 1.65, zb: 1.06, h: 2.03, eye: 1.58 },
  fox: { r: 0.07, zf: 0.46, zb: 0.27, h: 0.56, eye: 0.45 },
  ghoul: { r: 0.25, zf: 0.77, zb: 0.55, h: 0.95, eye: 0.81 },
  goat: { r: 0.12, zf: 0.69, zb: 0.45, h: 0.93, eye: 0.87 },
  horse: { r: 0.3, zf: 1.31, zb: 1.12, h: 2.18, eye: 1.84 },
  hound: { r: 0.13, zf: 0.73, zb: 0.38, h: 0.87, eye: 0.81 },
  lynx: { r: 0.14, zf: 0.56, zb: 0.45, h: 0.85, eye: 0.69 },
  pig: { r: 0.22, zf: 0.79, zb: 0.58, h: 0.75, eye: 0.57 },
  rat: { r: 0.12, zf: 0.44, zb: 0.99, h: 0.42, eye: 0.27 },
  roe: { r: 0.12, zf: 0.66, zb: 0.44, h: 1.08, eye: 0.94 },
  sheep: { r: 0.25, zf: 0.69, zb: 0.46, h: 0.74, eye: 0.61 },
  stag: { r: 0.22, zf: 1.07, zb: 0.79, h: 1.69, eye: 1.51 },
  tarpan: { r: 0.26, zf: 1.17, zb: 0.94, h: 1.7, eye: 1.34 },
  troll: { r: 0.63, zf: 1.12, zb: 1.17, h: 2, eye: 1.52 },
  wolf: { r: 0.13, zf: 0.81, zb: 0.47, h: 1.07, eye: 0.91 },
  wyrm: { r: 1.21, zf: 1.36, zb: 1.95, h: 2.64, eye: 2.27 },
  human: { r: 0.26, zf: 0.18, zb: 0.12, h: 1.81, eye: 1.67, w: 0.66, fat: 0.05 },
  human_f: { r: 0.25, zf: 0.17, zb: 0.12, h: 1.71, eye: 1.58, w: 0.61, fat: 0.04 },
  child: { r: 0.09, zf: 0.11, zb: 0.1, h: 1.06, eye: 0.98, w: 0.38, fat: 0.03 },
  child_f: { r: 0.09, zf: 0.11, zb: 0.1, h: 1.06, eye: 0.98, w: 0.38, fat: 0.03 },
  infant: { r: 0.1, zf: 0.29, zb: 0.3, h: 0.17, eye: 0.16, w: 0.22, fat: 0 }
});
