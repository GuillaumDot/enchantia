// www/src/face_data.js — Repères du visage de chaque corps dans le repère de sa texture (pur). ÉCRIT par scripts/make_humans.mjs
// (scripts/beings/human/face.mjs : faceGeo) : ne pas retoucher à la main. 16 nombres par corps = uFg[4] du shader (gfx_face.js) :
//   [sx, sy, ox, oy,  ex, ey, ew, eh,  by, my, mw, k,  sourcil, lèvre, cils, 1]   fiche (m) = (sx · (u − 0,5) + ox, oy − sy · v)
//   ex, ey : centre de l'œil ; ew, eh : ses demi-axes ; by : sourcil ; my, mw : bouche et sa demi-largeur ; k : taille du visage
//   sculpt_* (dernier nombre 2) : les quatre premiers = hauteur du cou où la peau peinte s'efface, sur combien, rayon de l'iris (part du globe),
//   hauteur de l'œil ; ew = rayon du globe, eh = avancée des lèvres, cils = profondeur de l'œil
export const FACE_GEO = Object.freeze({
  "adult_m": [0.18579, 0.26241, 0, 1.80131, 0.03264, 1.6827, 0.0146, 0.0073, 1.70624, 1.60533, 0.02407, 1.07, 1, 0.55, 0, 1],
  "sculpt_m": [1.535, 0.03, 0.38, 1.6827, 0.03235, 1.6827, 0.01666, 0.11344, 1.7042, 1.60359, 0.02886, 1.07, 1, 0.55, 0.0762, 2],
  "adult_f": [0.17804, 0.25165, 0, 1.79937, 0.03202, 1.68493, 0.0152, 0.0087, 1.70803, 1.60901, 0.02363, 1.05, 0.65, 1, 1, 1],
  "sculpt_f": [1.45444, 0.02833, 0.4, 1.59129, 0.02972, 1.59129, 0.01592, 0.11036, 1.6116, 1.52773, 0.02498, 0.99167, 0.65, 1, 0.07253, 2],
  "child": [0.17336, 0.1893, 0, 1.04822, 0.0295, 0.9395, 0.0146, 0.0096, 0.9585, 0.894, 0.0142, 0.92, 0.3, 0.65, 0, 1],
  "sculpt_c": [1.54754, 0.02052, 0.44, 1.65546, 0.02951, 1.65546, 0.01738, 0.10872, 1.68082, 1.59763, 0.02448, 1.08507, 0.3, 0.65, 0.07135, 2],
  "child_f": [0.16603, 0.16832, 0, 1.04686, 0.0295, 0.9395, 0.015, 0.0103, 0.959, 0.894, 0.0138, 0.92, 0.25, 0.85, 1, 1],
  "sculpt_cf": [1.51707, 0.02052, 0.44, 1.62498, 0.02868, 1.62498, 0.01727, 0.10965, 1.65034, 1.57204, 0.02354, 1.08507, 0.25, 0.85, 0.07135, 2],
  "infant": [0.115, 0.1265, 0, 0.5685, 0.0205, 0.4955, 0.0095, 0.0068, 0.5095, 0.4665, 0.0102, 0.62, 0.28, 0.78, 0, 1]
});
// Table des traits d'une tête anatomique (textures/humans/face_*_id.webp, scripts/beings/human/sculpt/identite.mjs) : rows = lignes d'un pavé,
// size = mètres (du modèle) que vaut un trait à fond, dans l'ordre des pavés ; old = de combien se tasse la tête d'un vieux ; lue par face_id.js et gfx_cloth_tex.js.
export const FACE_ID = Object.freeze({
  "sculpt_m": {"rows":9,"size":{"afr":0.00993,"asi":0.00999,"square":0.00639,"round":0.00679,"vee":0.0073,"nosew":0.00558,"noseh":0.00635,"nosel":0.01224,"nosev":0.00353,"cheek":0.00592,"chin":0.01381,"jaw":0.00894,"lips":0.00671,"mouthw":0.00502,"brow":0.00994,"front":0.00537,"slant":0.00276,"fold":0.00182,"skew":0.00502,"skew2":0.00204},"old":[0,-0.038,0.032]},
  "sculpt_f": {"rows":9,"size":{"afr":0.01204,"asi":0.01422,"square":0.00601,"round":0.00616,"vee":0.00686,"nosew":0.00524,"noseh":0.00597,"nosel":0.0115,"nosev":0.00332,"cheek":0.00556,"chin":0.01298,"jaw":0.0084,"lips":0.00614,"mouthw":0.00471,"brow":0.00933,"front":0.00504,"slant":0.00259,"fold":0.00171,"skew":0.00472,"skew2":0.00192},"old":[0,-0.03589,0.03022]},
  "sculpt_c": {"rows":9,"size":{"afr":0.00952,"asi":0.01718,"round":0.00865,"vee":0.00882,"nosew":0.00673,"noseh":0.00767,"nosel":0.01478,"nosev":0.00426,"lips":0.00777,"mouthw":0.00606,"slant":0.00333,"skew":0.00606,"skew2":0.00247},"old":[0,-0.038,0.032]},
  "sculpt_cf": {"rows":9,"size":{"afr":0.00929,"asi":0.01457,"round":0.00867,"vee":0.00882,"nosew":0.00673,"noseh":0.00767,"nosel":0.01478,"nosev":0.00426,"lips":0.00898,"mouthw":0.00606,"slant":0.00333,"skew":0.00606,"skew2":0.00247},"old":[0,-0.03589,0.03022]}
});
