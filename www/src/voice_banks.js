// www/src/voice_banks.js — Les voix enregistrées (écrit par tools/voice_scan.mjs, ne pas retoucher à la main). Une banque = une seule personne : son
// sexe (1 femme), son parler, sa hauteur médiane (Hz) et, par genre de phrase, la durée de ses prises (s) : www/audio/vp_<banque>_<genre>_<n>.mp3.
export const BANKS = Object.freeze({
  m1: { sex: 0, tongue: 'midi', f0: 113, greet: [0.43, 0.56], ask: [0.51, 0.74], yes: [0.55, 0.74], no: [0.55], chat: [0.86, 0.81, 0.89, 0.94, 0.7], call: [0.88, 0.59, 1.04], alarm: [0.82, 0.92, 0.85] },
  m2: { sex: 0, tongue: 'midi', f0: 164, greet: [0.67, 0.49], ask: [0.77, 0.47, 0.66], yes: [0.88, 0.72], no: [0.59], chat: [1.2, 1.61, 1.4, 1.71, 1.35], call: [1.21, 1.35, 1.17], alarm: [0.63, 1.03, 0.57] },
  m3: { sex: 0, tongue: 'midi', f0: 110, greet: [0.68, 0.61], ask: [0.59, 0.6, 0.64], yes: [0.37, 0.71], no: [0.49], chat: [1.41, 1.42, 1.57, 2.13, 1.69], long: [2.55, 2.21], call: [1.49, 1.94, 1.64], alarm: [1.23, 1.16, 1.35] },
  f1: { sex: 1, tongue: 'midi', f0: 214, greet: [0.43, 0.56], ask: [0.55, 0.55], yes: [0.48, 0.59], no: [0.61], chat: [1.03, 0.86, 0.93, 0.72], call: [0.95, 0.56], alarm: [0.93, 0.39] },
  f2: { sex: 1, tongue: 'midi', f0: 235, greet: [0.43, 0.6], ask: [0.81, 0.45, 0.68], yes: [0.86, 0.75], no: [0.73], chat: [1.29, 1.49, 1.33, 1.88, 1.45], call: [1.27, 1.48, 1.15], alarm: [0.73, 0.95, 0.7] },
  f3: { sex: 1, tongue: 'midi', f0: 228, greet: [0.59, 0.58], ask: [0.66, 0.71, 0.87], yes: [0.82, 0.43], no: [0.63], chat: [1.22, 1.26, 1.81, 1.72, 1.3], long: [2.98, 2.38], call: [1.13, 1.45, 1.25], alarm: [1.22, 1.21, 2.28] },
  f4: { sex: 1, tongue: 'midi', f0: 220, greet: [0.7, 0.59], ask: [0.5, 0.85, 0.46], yes: [0.45, 0.62], no: [0.59], chat: [0.97, 0.64, 0.69, 0.59, 0.45], call: [0.79, 0.76], alarm: [0.75, 0.83] },
  m4: { sex: 0, tongue: 'nord', f0: 121, greet: [0.76, 0.63], ask: [1.18, 1.1, 0.48], yes: [0.63, 0.33], no: [0.49], chat: [1.14, 1.57, 1.94, 2.17, 1.31], long: [3.78, 3.85] },
  m5: { sex: 0, tongue: 'nord', f0: 108, greet: [0.74, 0.44], ask: [0.87, 0.61, 1.15], yes: [0.45, 0.43], no: [0.43], chat: [1.41, 1.51, 1.72, 2.21, 1.31], long: [3.05, 3.61] },
  m6: { sex: 0, tongue: 'est', f0: 109, greet: [0.48, 0.42], ask: [0.86, 0.91, 0.51], yes: [0.49, 0.34], no: [0.34], chat: [1.25, 1.45, 1.87, 2.17, 1.41], long: [3.49, 3.36] },
  m7: { sex: 0, tongue: 'est', f0: 133, greet: [0.39, 0.57], ask: [1.16, 0.91, 0.81], yes: [0.67, 0.61], no: [0.51], chat: [1.05, 1.57, 1.78, 2.18, 1.23], long: [3.25, 3.39] },
  m8: { sex: 0, tongue: 'est', f0: 130, greet: [0.7, 0.71], ask: [1.56, 1.41, 1.02], yes: [0.8, 0.75], no: [0.73], chat: [1.07, 1.59, 1.94, 2.34, 1.47], long: [3.19, 2.94] },
  m9: { sex: 0, tongue: 'nord', f0: 114, greet: [0.72, 0.72], ask: [1.05, 0.86, 0.69], yes: [0.66, 0.5], no: [0.54], chat: [1.07, 1.5, 1.81, 2.16, 1.39], long: [3.01, 2.84] },
  f5: { sex: 1, tongue: 'nord', f0: 201, greet: [0.67, 0.6], ask: [0.95, 0.96, 0.91], yes: [0.68, 0.81], no: [0.62], chat: [1.15, 1.49, 2, 2.25, 1.31], long: [3.79, 2.68] },
  f6: { sex: 1, tongue: 'nord', f0: 265, greet: [0.73, 0.86], ask: [0.67, 0.98, 1.15], yes: [0.69, 0.47], no: [0.54], chat: [1.17, 1.45, 1.81, 2.13, 1.25], long: [2.59, 3.66] },
  f7: { sex: 1, tongue: 'est', f0: 192, greet: [0.52, 0.88], ask: [0.98, 1.34, 1.49], yes: [0.4, 0.37], no: [0.51], chat: [1.11, 1.65, 1.86, 2.14, 1.44], long: [3.05, 3.5] },
  f8: { sex: 1, tongue: 'midi', f0: 216, greet: [0.73, 0.55], ask: [1.2, 1, 1.16], yes: [0.34, 0.53], no: [0.27], chat: [1.21, 1.55, 1.92, 2.26, 1.29], long: [2.88, 2.99] },
  f9: { sex: 1, tongue: 'nord', f0: 294, greet: [0.62, 0.73], ask: [0.69, 0.76, 0.63], yes: [0.42, 0.5], no: [0.57], chat: [1.09, 1.41, 1.99, 2.31, 1.27], long: [3.33, 2.77] },
  f10: { sex: 1, tongue: 'est', f0: 191, greet: [0.69, 0.82], ask: [1.04, 0.51], yes: [0.69, 0.55], no: [0.61], chat: [1.44, 2, 2.21], long: [3.61, 2.89] }
});
export const TONGUES = Object.freeze([...new Set(Object.values(BANKS).map((b) => b.tongue))].sort());
// Sons sans mots (rire, douleur, toux…) : vo_<genre>_<m homme | f femme | c enfant> -> nombre de prises, de personnes différentes.
export const CRIES = Object.freeze({
  vo_attack_f: 4, vo_attack_m: 5, vo_baby: 6, vo_chuckle_f: 3, vo_chuckle_m: 3, vo_cough_f: 4, vo_cough_m: 4, vo_death_f: 4,
  vo_death_m: 4, vo_drunk: 3, vo_effort_f: 5, vo_effort_m: 5, vo_fear_f: 4, vo_fear_m: 4, vo_gasp_f: 3, vo_gasp_m: 3,
  vo_groan_f: 3, vo_groan_m: 3, vo_hum_f: 2, vo_hum_m: 1, vo_laugh_c: 2, vo_laugh_f: 5, vo_laugh_m: 5, vo_oldpain: 4,
  vo_pain_f: 6, vo_pain_m: 6, vo_sigh_f: 3, vo_sigh_m: 3, vo_sneeze_f: 3, vo_sneeze_m: 3, vo_snore: 5, vo_sob_c: 3,
  vo_sob_f: 4, vo_sob_m: 4, vo_throat: 3, vo_whistle: 4, vo_yawn_f: 2, vo_yawn_m: 1
});
// Bêtes : prises par état [repos, alerte, attaque, blessure, mort] ; www/audio/beast_<espèce>_<état>_<n>.mp3.
export const BEASTS = Object.freeze({
  bear: [4, 3, 4, 3, 2], boar: [4, 3, 2, 2, 1], chamois: [3, 3, 2, 2, 2], chicken: [6, 4, 2, 3, 2], cow: [5, 3, 3, 3, 2],
  crow: [6, 4, 2, 2, 2], eel: [3, 3, 3, 2, 2], fox: [4, 4, 3, 3, 2], ghoul: [6, 4, 4, 4, 3], goat: [4, 3, 2, 2, 2],
  horse: [4, 3, 3, 3, 2], hound: [4, 5, 4, 3, 2], lynx: [4, 3, 3, 3, 2], pig: [5, 3, 2, 2, 2], rat: [5, 3, 2, 3, 2],
  roe: [2, 4, 2, 2, 2], sheep: [5, 3, 2, 3, 2], stag: [3, 3, 3, 3, 2], wolf: [3, 4, 4, 3, 2], wyrm: [4, 4, 4, 3, 2]
});
// Basse-cour, petits et nuit (coq, poussin, agneau, veau, chiot ; chouette, loup au loin) : clé -> nombre de prises.
export const YARD = Object.freeze({ amb_owl: 3, amb_wolf_howl: 3, beast_chick: 3, beast_lamb: 1, beast_puppy: 2, beast_rooster: 4 });
