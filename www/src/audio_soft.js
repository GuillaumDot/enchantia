// www/src/audio_soft.js — Sons EAV-5 (refonte v22) ramenés dans le mélange de main et adoucis (pur : 0 DOM/Three/aléa, cœur headless).
// Mesure (tools/audio_levels.mjs, RMS des passages actifs) : les pas EAV-5 (variantes 5..8) sortaient 10 dB au-dessus des pas de main,
// les coups, moulinets, gestes de travail et charges de bêtes 3 à 8 dB au-dessus des sons de main qu'ils remplacent, crête à -2 dBFS ;
// les bruits procéduraux (pas sur pierre, prises de grimpe, faucille, trempe) gardaient 40 à 80 % de leur énergie au-dessus de 6 kHz :
// un souffle de synthèse. Ici : un niveau par famille (TRIM, en dB, toujours une baisse), un plafond d'aigus par famille (CAP, Hz,
// passe-bas de la chaîne 3D, audio_space), et une variation de chaque coup (niveau, hauteur, timbre) pour qu'aucun ne sonne deux fois pareil.
import { EAV5_REAL } from './audio_eav5.js';

const D = Object.freeze;
// Familles mêlées (8 variantes : 1..4 de main, 5..8 EAV-5) : seule la moitié EAV-5 est réglée. Cible : le son de main remplacé, 1 dB
// dessous, mesuré dans le vrai moteur (tools/pw/audio.mjs --mix : énergie d'un coup à 3 m) et en RMS actif (tools/audio_levels.mjs).
export const TRIM = D({
  step_grass: -7, step_mud: -11, step_snow: -8.5, step_stone: -10, step_water: -6, step_wood: -10.5, // pas : au niveau de ceux de main, tirés au hasard avec eux
  hit_blade: -8, crit: -2.5, parry: -8, hit_axe: -6, hit_mace: -6.5, parry_perfect: -5, guard_break: -5, dodge_roll: -8, // coups : sous « hit » + « clash » de main
  swing_sword: -4.5, swing_axe: -7, swing_mace: -7, bow_draw: -6, arrow_whiz: -3, beast_bite: -6.5, beast_claw: -5, beast_charge: -10,
  act_anvil: -4, act_build_hammer: -5, act_build_saw: -2.5, act_cauldron_bubble: -8, act_chop: -8, act_hoe_dig: -5, act_mine: -8.5,
  act_harvest: -1, act_log_split: -2, act_rock_crumble: -1, act_tree_fall: -1.5, act_cook_chop: -4.5, act_cook_stir: -5.5,
  act_forge_bellows: -5, act_forge_quench: -2, act_climb_grip_stone: -3, act_climb_grip_wood: -6.5, act_climb_land: -5,
  act_climb_scrape_stone: -2, act_climb_scrape_wood: -4, act_climb_slip: -1, amb_thunder_near: -3, amb_thunder_far: -8, // le lointain sortait plus fort que le proche
  npc_c_murmur: -4.5, npc_o_murmur: -4.5, npc_m_murmur: -4.5, npc_f_murmur: -4.5, npc_c_work: -3, npc_o_work: -3, npc_m_work: -3, npc_f_work: -3,
  beast_fox_idle: -5, beast_pig_idle: -5, beast_boar_idle: -4, beast_hound_idle: -3, beast_eel_idle: -2, beast_cow_idle: -1.5,
  beast_wolf_idle: -1.5, beast_chamois_idle: -1.5, beast_ghoul_idle: -1.5, beast_fox_alert: -3.5, beast_stag_alert: -2, beast_boar_death: -2
});
// Plafond des aigus (Hz) : bruits procéduraux trop soufflés ; 8,5 kHz pour les autres gestes EAV-5 (la chaîne 3D coupe déjà à 9,65 kHz) ; voix, cris et tonnerre intacts.
export const CAP = D({ step_stone: 4000, step_grass: 5000, step_snow: 5500, act_climb_grip_stone: 4500, act_harvest: 5000, act_climb_scrape_stone: 5000,
  beast_claw: 5500, act_forge_quench: 6000, act_cook_chop: 6000, act_rock_crumble: 6500, act_log_split: 7000, act_mine: 7000 });
const WHOLE = /^(npc_|beast_[a-z]+_(idle|alert|attack|hurt|death)$|amb_)/;

// Le fichier `<key>_<v>.mp3` vient-il d'EAV-5 ? (familles mêlées : variantes 5 et plus.)
export function eav5Of(key, v) { const n = EAV5_REAL[key]; return !!n && (n < 8 || (v | 0) >= 5); }

// Réglage d'un coup : [gain, facteur de hauteur, plafond d'aigus en Hz (0 : aucun)] ; null : son de main, rien à changer.
// t (secondes du contexte audio) varie chaque coup : -2 à 0 dB, ±3 % de hauteur en plus de celle d'audio.voice, plafond ±20 %.
export function mixOf(key, v, t = 0) {
  if (!eav5Of(key, v)) return null;
  let h = Math.imul(((t * 1000) | 0) ^ Math.imul(v | 0, 0x9e3779b1), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  const a = (h & 255) / 255, b = ((h >>> 8) & 255) / 255, c = ((h >>> 16) & 255) / 255, cap = CAP[key] || (WHOLE.test(key) ? 0 : 8500);
  return [Math.pow(10, (TRIM[key] || 0) / 20) * (0.8 + 0.2 * a), 1 + (b - 0.5) * 0.06, cap ? Math.round(cap * (0.8 + 0.4 * c)) : 0];
}
