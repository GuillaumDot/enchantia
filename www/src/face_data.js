// www/src/face_data.js — Repères du visage de chaque corps dans le repère de sa texture (pur). ÉCRIT par scripts/make_humans.mjs
// (scripts/beings/human/face.mjs : faceGeo) : ne pas retoucher à la main. 16 nombres par corps = uFg[4] du shader (gfx_face.js) :
//   [sx, sy, ox, oy,  ex, ey, ew, eh,  by, my, mw, k,  sourcil, lèvre, cils, 1]   fiche (m) = (sx · (u − 0,5) + ox, oy − sy · v)
//   ex, ey : centre de l'œil ; ew, eh : ses demi-axes ; by : sourcil ; my, mw : bouche et sa demi-largeur ; k : taille du visage
//   sculpt_* (dernier nombre 2) : ew = rayon du globe, eh = avancée des lèvres, cils = profondeur de l'œil
export const FACE_GEO = Object.freeze({
  "adult_m": [0.18579, 0.26241, 0, 1.80131, 0.03264, 1.6827, 0.0146, 0.0073, 1.70624, 1.60533, 0.02407, 1.07, 1, 0.55, 0, 1],
  "sculpt_m": [0.18802, 0.25619, 0, 1.80235, 0.0326, 1.6827, 0.0125, 0.09849, 1.70616, 1.6055, 0.02251, 1.07, 1, 0.55, 0.0762, 2],
  "adult_f": [0.17804, 0.25165, 0, 1.79937, 0.03202, 1.68493, 0.0152, 0.0087, 1.70803, 1.60901, 0.02363, 1.05, 0.65, 1, 1, 1],
  "sculpt_f": [0.17047, 0.22321, 0, 1.70221, 0.03022, 1.59129, 0.01308, 0.09086, 1.61303, 1.52084, 0.02012, 0.99167, 0.65, 1, 0.07253, 2],
  "child": [0.17336, 0.1893, 0, 1.04822, 0.0295, 0.9395, 0.0146, 0.0096, 0.9585, 0.894, 0.0142, 0.92, 0.3, 0.65, 0, 1],
  "sculpt_c": [0.2006, 0.22192, 0, 1.78844, 0.03491, 1.65546, 0.01721, 0.08963, 1.67931, 1.60349, 0.01879, 1.08507, 0.3, 0.65, 0.07135, 2],
  "child_f": [0.16603, 0.16832, 0, 1.04686, 0.0295, 0.9395, 0.015, 0.0103, 0.959, 0.894, 0.0138, 0.92, 0.25, 0.85, 1, 1],
  "sculpt_cf": [0.2006, 0.21087, 0, 1.75797, 0.03491, 1.62498, 0.01721, 0.08963, 1.64884, 1.57301, 0.01879, 1.08507, 0.25, 0.85, 0.07135, 2],
  "infant": [0.115, 0.1265, 0, 0.5685, 0.0205, 0.4955, 0.0095, 0.0068, 0.5095, 0.4665, 0.0102, 0.62, 0.28, 0.78, 0, 1]
});
