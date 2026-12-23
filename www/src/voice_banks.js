// www/src/voice_banks.js — Les comédiens (généré par tools/audio_import.mjs --banks ; ne pas retoucher à la main). Une banque = une seule
// personne : sexe, parler, hauteur médiane (Hz), et pour chaque genre de phrase la durée de ses prises (s) : www/audio/vp_<banque>_<genre>_<n>.mp3.
export const BANKS = Object.freeze({
  m1: { sex: 0, tongue: 'latin', f0: 112, greet: [0.5, 0.6], ask: [0.8, 0.9, 1.1], yes: [0.5, 0.6], no: [0.4], chat: [1.1, 1.4, 1.6, 1.9, 1], long: [2.8, 3.2], call: [0.9, 1, 1], alarm: [1, 1.1, 1.2] },
  f1: { sex: 1, tongue: 'latin', f0: 205, greet: [0.5, 0.6], ask: [0.8, 0.9, 1.1], yes: [0.5, 0.6], no: [0.4], chat: [1.1, 1.4, 1.6, 1.9, 1], long: [2.8, 3.2], call: [0.9, 1, 1], alarm: [1, 1.1, 1.2] }
});
export const TONGUES = Object.freeze([...new Set(Object.values(BANKS).map((b) => b.tongue))].sort());
export const CRIES = Object.freeze({}); // sons sans mots : vo_<genre>_<m|f|c> -> nombre de prises
// Bêtes : nombre de prises par état [repos, alerte, attaque, blessure, mort] ; www/audio/beast_<espèce>_<état>_<n>.mp3.
export const BEASTS = Object.freeze({});
// Basse-cour et petits (coq, poussin, agneau, veau, chiot, chouette) : clé -> nombre de prises.
export const YARD = Object.freeze({});
