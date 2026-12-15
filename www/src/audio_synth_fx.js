// www/src/audio_synth_fx.js — Recettes de synthèse (voir audio_synth.js) pour les gestes, l'interface et les grands moments du monde :
// récolte (hache, pioche, faux, cueillette), eau (boire, éclaboussure, lancer de ligne), cuisine, feu qu'on allume, dépeçage, chantier,
// marteau du forgeron, équipement (métal, tissu, arc), ramassage, ordres d'escouade, quêtes, jalons, cloches, cor, fenêtres et annonces.
// Même forme : (K, t, r) => durée en secondes. Aucun fichier.
const pluck = (K, t, f, vol = 0.2, d = 0.5) => { K.tone('triangle', t, d, f, f, vol); K.tone('sine', t, d * 0.6, f * 2, f * 2, vol * 0.35); };
const bell = (K, t, f, vol, d) => [1, 2.76, 5.4, 8.93].forEach((m, i) => K.tone('sine', t, d / (i + 1), f * m, f * m * 0.998, vol / (i + 1)));

export const FX_SYNTH = Object.freeze({
  // --- récolte et travail ---
  syn_chop(K, t) { K.tone('triangle', t, 0.06, 220, 110, 0.5); K.noise(t, 0.07, 1400, 1.5, 0.6, 0.4, 'bandpass', 0.05); K.noise(t + 0.02, 0.12, 500, 1, 0.3, 0.6); return 0.2; },
  syn_mine(K, t, r) { const f = 2100 + r() * 500; K.tone('triangle', t, 0.25, f, f * 0.97, 0.22); K.tone('sine', t, 0.18, f * 1.55, f * 1.52, 0.1); K.noise(t, 0.04, 3000, 2, 0.5, 1, 'bandpass', 0.05); return 0.3; },
  syn_hoe(K, t, r) { K.noise(t, 0.2 + r() * 0.06, 1100, 0.9, 0.3, 0.4); K.tone('sine', t, 0.06, 110, 70, 0.2); return 0.3; },
  syn_scythe(K, t) { K.noise(t, 0.3, 3800, 1.2, 0.5, 1.8); return 0.35; },
  syn_rustle(K, t, r) { for (let i = 0; i < 3; i++) K.noise(t + i * 0.07, 0.08, 2800 + r() * 1500, 1, 0.5); return 0.3; },
  syn_hammer(K, t, r) { const f = 1850 + r() * 200; K.tone('triangle', t, 0.18, f, f * 0.98, 0.22); K.tone('sine', t, 0.12, f * 1.5, f * 1.49, 0.1); K.noise(t, 0.025, 2600, 1.5, 0.5, 1, 'bandpass', 0.05); return 0.25; },
  syn_build(K, t, r) { const n = 3 + (r() * 2 | 0); for (let i = 0; i < n; i++) { const k = t + i * 0.19; K.tone('triangle', k, 0.05, 330, 180, 0.45); K.noise(k, 0.03, 900, 1.5, 0.4, 1, 'bandpass', 0.05); } return n * 0.19 + 0.05; },
  syn_butcher(K, t) { K.noise(t, 0.14, 900, 1.4, 0.6, 0.5); K.noise(t + 0.2, 0.1, 1400, 2, 0.4, 0.7); return 0.35; },
  syn_sweep(K, t) { for (let i = 0; i < 2; i++) K.noise(t + i * 0.45, 0.32, 2400, 0.8, 0.4, 1.6); return 0.9; },
  // --- eau, cuisine, feu ---
  syn_drink(K, t) { for (let i = 0; i < 3; i++) K.tone('sine', t + i * 0.21, 0.09, 320 + i * 30, 520 + i * 30, 0.25); return 0.7; },
  syn_splash(K, t, r) { K.noise(t, 0.35, 900, 0.7, 0.5, 0.35, 'bandpass', 0.08); K.noise(t + 0.05, 0.5, 2500 + r() * 600, 0.8, 0.2, 0.5); K.tone('sine', t, 0.12, 300, 120, 0.25); return 0.6; },
  syn_cast(K, t) { K.noise(t, 0.25, 2400, 1.5, 0.15, 2.2); K.tone('sine', t + 0.45, 0.08, 700, 250, 0.3); K.noise(t + 0.45, 0.2, 1800, 1, 0.12, 0.5); return 0.7; },
  syn_sizzle(K, t, r) { K.noise(t, 1.2, 5200, 0.9, 0.4, 1.1); for (let i = 0; i < 6; i++) K.noise(t + r() * 1.1, 0.02, 2500 + r() * 3000, 5, 0.3); return 1.3; },
  syn_ignite(K, t, r) { K.noise(t, 0.5, 450, 0.7, 0.5, 3); for (let i = 0; i < 4; i++) K.noise(t + 0.2 + r() * 0.5, 0.03, 2000 + r() * 3000, 5, 0.35); return 0.8; },
  // --- équipement et objets ---
  syn_equip_metal(K, t, r) { const f = 2500 + r() * 300; K.tone('triangle', t, 0.3, f, f * 0.96, 0.12); K.tone('sine', t, 0.2, f * 1.5, f * 1.48, 0.06); K.noise(t, 0.05, 4000, 1, 0.3, 1, 'bandpass', 0.05); return 0.35; },
  syn_equip_cloth(K, t) { K.noise(t, 0.16, 1800, 0.8, 0.5, 0.5); K.noise(t + 0.12, 0.12, 900, 0.8, 0.35, 1.6); return 0.3; },
  syn_equip_bow(K, t) { K.tone('sawtooth', t, 0.2, 150, 235, 0.14, 8); K.noise(t, 0.2, 700, 2, 0.25, 1.5); return 0.25; },
  syn_pickup(K, t) { K.tone('sine', t, 0.07, 500, 760, 0.2); K.noise(t, 0.05, 2200, 1, 0.15); return 0.12; },
  syn_drop(K, t) { K.tone('sine', t, 0.1, 130, 70, 0.4); K.noise(t, 0.07, 500, 1, 0.25, 0.6, 'bandpass', 0.1); return 0.15; },
  syn_bandage(K, t) { K.noise(t, 0.25, 3200, 1.4, 0.6, 0.6); return 0.3; },
  syn_swing(K, t) { K.noise(t, 0.16, 800, 1.2, 0.6, 3.2); return 0.2; },
  syn_mug(K, t) { K.tone('triangle', t, 0.07, 420, 300, 0.3); K.noise(t, 0.04, 1200, 2, 0.2, 1, 'bandpass', 0.1); return 0.12; },
  // --- escouade, quêtes, monde ---
  syn_whistle(K, t) { K.tone('sine', t, 0.14, 1700, 2300, 0.2); K.tone('sine', t + 0.18, 0.2, 2300, 1900, 0.2); return 0.4; },
  syn_horn(K, t) { K.voc(t, 1.4, 147, 147, 0.32, 450, 900, 0.08, 5); K.voc(t + 0.05, 1.3, 98, 98, 0.22, 400, 800); return 1.5; },
  syn_fanfare(K, t) { [392, 494, 587, 784].forEach((f, i) => pluck(K, t + i * 0.12, f, 0.22, i === 3 ? 0.9 : 0.4)); return 1.3; },
  syn_quest_new(K, t) { K.noise(t, 0.14, 4200, 1, 0.14, 0.6); [587, 784, 880].forEach((f, i) => pluck(K, t + 0.1 + i * 0.11, f, 0.18)); return 0.9; },
  syn_chime(K, t) { K.tone('sine', t, 0.6, 1318, 1316, 0.15); K.tone('sine', t + 0.12, 0.7, 1760, 1757, 0.12); return 0.85; },
  syn_save(K, t) { pluck(K, t, 784, 0.16, 0.45); pluck(K, t + 0.14, 1175, 0.16, 0.6); return 0.8; },
  syn_dawn(K, t) { [523, 659, 784].forEach((f, i) => K.tone('sine', t + i * 0.22, 1.2, f, f, 0.1)); return 1.7; },
  syn_season(K, t, r) { for (let i = 0; i < 6; i++) { const f = 1500 + r() * 2200; K.tone('sine', t + i * 0.16 + r() * 0.08, 0.9, f, f * 0.998, 0.07); } return 1.9; },
  syn_bell(K, t) { bell(K, t, 392, 0.2, 2.6); return 2.7; },
  syn_bells(K, t) { [523, 659, 784, 659, 523].forEach((f, i) => bell(K, t + i * 0.32, f, 0.13, 1.6)); return 3; },
  syn_toll(K, t) { bell(K, t, 147, 0.3, 4); bell(K, t + 1.8, 147, 0.24, 4); return 5.9; },
  syn_rumble(K, t) { K.noise(t, 1.2, 90, 0.7, 0.45, 0.6, 'bandpass', 0.1); K.tone('sine', t, 0.5, 60, 35, 0.5); return 1.3; },
  syn_sting(K, t) { for (let i = 0; i < 2; i++) { const k = t + i * 0.2; K.tone('sine', k, 0.35, 72, 44, 0.6); K.noise(k, 0.18, 180, 0.9, 0.15, 0.6, 'bandpass', 0.05); } return 0.6; },
  syn_turn(K, t) { K.tone('triangle', t, 0.07, 990, 985, 0.18); return 0.1; },
  // --- interface ---
  syn_ui_open(K, t) { K.noise(t, 0.12, 1500, 0.8, 0.3, 2); K.tone('sine', t, 0.08, 520, 700, 0.12); return 0.15; },
  syn_ui_close(K, t) { K.noise(t, 0.1, 2000, 0.8, 0.26, 0.5); K.tone('sine', t, 0.08, 600, 420, 0.1); return 0.12; },
  syn_ui_slide(K, t) { K.noise(t, 0.14, 900, 0.7, 0.3, 2.4); return 0.16; },
  syn_ui_talk(K, t) { K.tone('sine', t, 0.06, 420, 620, 0.14); return 0.08; },
  syn_ui_note(K, t) { K.tone('sine', t, 0.12, 880, 878, 0.15); K.tone('sine', t + 0.07, 0.16, 1320, 1317, 0.1); return 0.25; },
  syn_ui_deny(K, t) { for (let i = 0; i < 2; i++) K.tone('square', t + i * 0.13, 0.09, 150, 112, 0.14); return 0.25; }
});
