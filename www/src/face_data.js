// www/src/face_data.js — Repères du visage de chaque corps dans le repère de sa texture (pur). ÉCRIT par scripts/make_humans.mjs
// (scripts/beings/human/face.mjs : faceGeo) : ne pas retoucher à la main. 16 nombres par corps = uFg[4] du shader (gfx_face.js) :
//   [sx, sy, ox, oy,  ex, ey, ew, eh,  by, my, mw, k,  sourcil, lèvre, cils, 1]   fiche (m) = (sx · (u − 0,5) + ox, oy − sy · v)
//   ex, ey : centre de l'œil ; ew, eh : ses demi-axes ; by : sourcil ; my, mw : bouche et sa demi-largeur ; k : taille du visage
export const FACE_GEO = Object.freeze({
  "adult_m": [0.1913, 0.26043, 0, 1.80067, 0.03264, 1.6827, 0.0146, 0.0073, 1.70624, 1.60533, 0.02407, 1.07, 1, 0.55, 0, 1],
  "adult_f": [0.18354, 0.25607, 0, 1.80064, 0.03202, 1.68493, 0.0152, 0.0087, 1.70803, 1.60901, 0.02363, 1.05, 0.65, 1, 1, 1],
  "child": [0.17884, 0.19686, 0, 1.05128, 0.0295, 0.9395, 0.0146, 0.0096, 0.9585, 0.894, 0.0142, 0.92, 0.58, 0.65, 0, 1],
  "child_f": [0.16809, 0.17278, 0, 1.05131, 0.0295, 0.9395, 0.015, 0.0103, 0.959, 0.894, 0.0138, 0.92, 0.5, 0.85, 1, 1],
  "infant": [0.115, 0.1265, 0, 0.5685, 0.0205, 0.4955, 0.0095, 0.0068, 0.5095, 0.4665, 0.0102, 0.62, 0.28, 0.78, 0, 1]
});
