// www/src/audio_mat_fx.js — Recettes de synthèse des matières (audio_mat.js choisit laquelle) et des gestes du corps qui restaient muets.
// Matières : métal qui sonne, mailles qui cliquettent, bois qui toque, tissu qui froisse, cuir qui craque, verre qui tinte, pierre qui
// cogne, pièces qui sonnent, papier, os, vivres, liquide qui clapote. Sols : herbe, pierre, plancher, neige. Gestes : porte de bois,
// herse, serrure, os qui casse, chair qui s'ouvre, oreilles qui sifflent, chute d'un corps, réveil, cadenas. Même forme que
// audio_synth.js : (K, t, r) => durée en s ; K.p = hauteur (objet léger : aigu, lourd : grave).
const ring = (K, t, f, vol, d, parts = [1, 2.76, 5.4, 8.93]) => parts.forEach((m, i) => K.tone('sine', t, d / (1 + i * 0.6), f * m, f * m * 0.997, vol / (1 + i)));

export const MAT_SYNTH = Object.freeze({
  // --- matières (prendre, poser, faire tomber, recevoir un coup) ---
  syn_mat_metal(K, t, r) { const f = (520 + r() * 160) * K.p; ring(K, t, f, 0.22, 0.9 / K.p, [1, 2.41, 3.9, 6.2]); K.noise(t, 0.02, 3800, 2, 0.4, 1, 'bandpass', 0.05); return 0.9 / K.p; },
  syn_mat_chain(K, t, r) { const n = 6 + (r() * 5 | 0); for (let i = 0; i < n; i++) { const k = t + i * (0.018 + r() * 0.03), f = (2400 + r() * 2600) * K.p; K.tone('sine', k, 0.07, f, f, 0.1); K.noise(k, 0.012, f * 1.3, 4, 0.26, 1, 'bandpass', 0.05); } return n * 0.035 + 0.1; },
  syn_mat_wood(K, t, r) { const f = (190 + r() * 70) * K.p; K.tone('triangle', t, 0.12, f * 1.6, f, 0.45); K.tone('sine', t, 0.18, f * 2.7, f * 2.6, 0.12); K.noise(t, 0.04, 900 * K.p, 1.5, 0.35, 0.7, 'bandpass', 0.05); return 0.22; },
  syn_mat_cloth(K, t, r) { K.noise(t, 0.16 + r() * 0.08, 1300 * K.p, 0.7, 0.22, 0.6, 'bandpass', 0.4); K.noise(t + 0.06, 0.12, 600, 0.8, 0.12, 0.8, 'lowpass', 0.3); return 0.3; },
  syn_mat_leather(K, t, r) { K.tone('sawtooth', t, 0.11, (150 + r() * 40) * K.p, 110 * K.p, 0.06, 20); K.noise(t, 0.12, 700 * K.p, 1.2, 0.25, 0.8); K.tone('sine', t + 0.04, 0.08, 120 * K.p, 80, 0.25); return 0.2; },
  syn_mat_glass(K, t, r) { const f = (1900 + r() * 500) * K.p; ring(K, t, f, 0.12, 0.45, [1, 2.32, 4.25]); if (r() < 0.5) ring(K, t + 0.09 + r() * 0.05, f * 1.06, 0.06, 0.3, [1, 2.32]); return 0.5; },
  syn_mat_stone(K, t, r) { K.tone('sine', t, 0.12, 140 * K.p, 70 * K.p, 0.55); K.noise(t, 0.07, 1500 * K.p, 1.2, 0.5, 0.5, 'bandpass', 0.05); if (r() < 0.6) K.noise(t + 0.12, 0.05, 2200, 2, 0.2, 0.6, 'bandpass', 0.05); return 0.25; },
  syn_mat_coin(K, t, r) { const n = 4 + (r() * 5 | 0); for (let i = 0; i < n; i++) { const f = (3200 + r() * 2600) * K.p; ring(K, t + i * (0.025 + r() * 0.04), f, 0.07, 0.22, [1, 2.7]); } return n * 0.05 + 0.2; },
  syn_mat_paper(K, t, r) { for (let i = 0; i < 3; i++) K.noise(t + i * (0.04 + r() * 0.03), 0.05, 4200 + r() * 2000, 0.9, 0.18, 0.7, 'highpass', 0.2); return 0.2; },
  syn_mat_bone(K, t, r) { const f = (1100 + r() * 300) * K.p; K.noise(t, 0.03, f, 5, 0.4, 0.8, 'bandpass', 0.05); K.tone('triangle', t, 0.05, f * 0.6, f * 0.4, 0.15); return 0.1; },
  syn_mat_food(K, t, r) { K.noise(t, 0.1, (420 + r() * 120) * K.p, 1.2, 0.35, 0.6, 'lowpass', 0.1); K.tone('sine', t, 0.07, 110 * K.p, 70, 0.2); return 0.15; },
  syn_mat_liquid(K, t, r) { for (let i = 0; i < 3; i++) K.noise(t + i * 0.09, 0.14, (480 + r() * 300) * K.p, 3, 0.18, 1.8, 'bandpass', 0.3); K.tone('triangle', t, 0.08, 230 * K.p, 160, 0.22); return 0.45; },
  // --- sols : ce que l'objet (ou le corps) frappe ---
  syn_surf_soft(K, t) { K.tone('sine', t, 0.1, 95 * K.p, 55, 0.45); K.noise(t, 0.08, 380, 0.8, 0.25, 0.6, 'lowpass', 0.05); return 0.15; },
  syn_surf_hard(K, t, r) { K.tone('sine', t, 0.07, 180 * K.p, 90, 0.4); K.noise(t, 0.05, 2400 + r() * 800, 1.3, 0.35, 0.6, 'bandpass', 0.05); return 0.12; },
  syn_surf_wood(K, t, r) { const f = (125 + r() * 25) * K.p; K.tone('triangle', t, 0.22, f, f * 0.85, 0.45); K.tone('sine', t, 0.3, f * 2.3, f * 2.2, 0.08); K.noise(t, 0.04, 700, 1.2, 0.25, 0.7); return 0.3; },
  syn_surf_snow(K, t, r) { K.noise(t, 0.12 + r() * 0.05, 1600, 0.9, 0.25, 0.5, 'lowpass', 0.15); K.tone('sine', t, 0.08, 80 * K.p, 50, 0.2); return 0.2; },
  // --- portes, herses, serrures ---
  syn_door_wood(K, t, r) { const d = 0.5 + r() * 0.5, f = (380 + r() * 220) * K.p; K.tone('sawtooth', t, d, f, f * (0.6 + r() * 0.6), 0.035, 30); K.noise(t, d, f * 2, 6, 0.06, 0.8, 'bandpass', 0.3); K.tone('triangle', t + d, 0.1, 150, 90, 0.35); return d + 0.15; },
  syn_gate(K, t, r) { const n = 14 + (r() * 6 | 0); for (let i = 0; i < n; i++) K.noise(t + i * 0.06, 0.03, 2600 + r() * 1800, 4, 0.12, 1, 'bandpass', 0.05); ring(K, t + n * 0.06, 260, 0.25, 0.9, [1, 2.41, 3.9]); K.tone('sine', t + n * 0.06, 0.2, 90, 50, 0.5); return n * 0.06 + 0.9; },
  syn_lock(K, t, r) { K.noise(t, 0.015, 3600, 4, 0.4, 1, 'bandpass', 0.02); ring(K, t + 0.06 + r() * 0.04, 1900, 0.07, 0.12, [1, 2.4]); K.noise(t + 0.08, 0.02, 2200, 3, 0.3, 1, 'bandpass', 0.02); return 0.2; },
  // --- corps ---
  syn_crack(K, t, r) { K.noise(t, 0.02, 2600 + r() * 600, 2, 0.8, 0.5, 'bandpass', 0.02); K.noise(t + 0.015, 0.05, 900, 1.5, 0.5, 0.6, 'bandpass', 0.02); K.tone('sine', t, 0.08, 160, 60, 0.4); return 0.15; },
  syn_gash(K, t, r) { K.noise(t, 0.18 + r() * 0.06, 1100, 1.2, 0.4, 0.5, 'bandpass', 0.05); K.noise(t + 0.05, 0.14, 380, 1.5, 0.3, 0.7, 'lowpass', 0.1); return 0.3; },
  syn_ring(K, t, r) { const f = 3800 + r() * 900; K.tone('sine', t, 2.6, f, f * 0.98, 0.04); K.tone('sine', t, 2.2, f * 1.004, f * 0.985, 0.03); return 2.6; },
  syn_fall(K, t, r) { K.noise(t, 0.12, 900, 1, 0.3, 0.5); K.tone('sine', t + 0.1, 0.22, 75 * K.p, 45, 0.7); K.noise(t + 0.1, 0.16, 300, 0.8, 0.4, 0.6, 'lowpass', 0.05); if (r() < 0.5) K.tone('sine', t + 0.35, 0.12, 70 * K.p, 45, 0.3); return 0.5; },
  syn_slip(K, t) { K.noise(t, 0.25, 1600, 0.9, 0.25, 0.5, 'bandpass', 0.6); return 0.3; },
  syn_pour(K, t, r) { for (let i = 0; i < 7; i++) K.noise(t + i * 0.07 + r() * 0.03, 0.09, 700 + r() * 900, 4, 0.14, 1.3, 'bandpass', 0.3); return 0.6; }
});
