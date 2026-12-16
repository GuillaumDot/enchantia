// www/src/audio_synth.js — Sons synthétisés en Web Audio pour tout ce qui n'a pas de fichier : bétail (vache, mouton, chèvre, poule, coq,
// cochon, poussin), anguille, souffles et ronflements, mastication, morsure, battement d'ailes, sabots, voix (murmure, rire d'enfant,
// sanglot, cri de nourrisson). Aucun téléchargement, aucune mémoire décodée : chaque son est une poignée de nœuds créés à la demande.
// Recette : (K, t, r) => durée en s ; K = trousse liée à la sortie (tone / noise / voc), K.p = hauteur demandée (1 = normale), r = tirage
// déterministe (jamais deux fois le même cri). Les recettes d'actions, d'interface et du monde sont dans audio_synth_fx.js.
import { FX_SYNTH } from './audio_synth_fx.js';
import { MAT_SYNTH } from './audio_mat_fx.js';

let seed = 0x2f6e35;
function rnd() { let h = (seed = (seed + 0x6d2b79f5) | 0); h = Math.imul(h ^ (h >>> 15), h | 1); h ^= h + Math.imul(h ^ (h >>> 7), h | 61); return ((h ^ (h >>> 14)) >>> 0) / 4294967296; }

function env(c, dest, t, dur, vol, att) { // enveloppe : attaque courte, chute exponentielle
  const e = c.createGain(), a = Math.min(att, dur * 0.4);
  e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + a); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  e.connect(dest); return e;
}

export function synthKit(A, dest, p = 1) { // trousse de synthèse liée à une sortie
  const c = A.ctx;
  const K = { p, c,
    tone(type, t, dur, f0, f1, vol, vib = 0) { // oscillateur glissant de f0 à f1, vibrato optionnel (Hz d'excursion)
      const o = c.createOscillator(); o.type = type;
      o.frequency.setValueAtTime(Math.max(20, f0), t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      if (vib) { const l = c.createOscillator(), g = c.createGain(); l.frequency.value = 5.5; g.gain.value = vib; l.connect(g); g.connect(o.frequency); l.start(t); l.stop(t + dur + 0.05); }
      o.connect(env(c, dest, t, dur, vol, 0.012)); o.start(t); o.stop(t + dur + 0.05);
    },
    noise(t, dur, freq, q, vol, sweep = 1, type = 'bandpass', att = 0.3) { // bruit filtré, fréquence glissante (× sweep) ; bande étroite : niveau compensé
      const s = c.createBufferSource(), f = c.createBiquadFilter(); s.buffer = A.noise; s.loop = true; f.type = type; f.Q.value = q;
      f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, freq * sweep), t + dur);
      s.connect(f); f.connect(env(c, dest, t, dur, vol * Math.min(4, Math.max(1, Math.sqrt(2500 * q / freq))), dur * att)); s.start(t, rnd() * 0.8); s.stop(t + dur + 0.05);
    },
    voc(t, dur, f0, f1, vol, fm1, fm2, trem = 0, hz = 6) { // voix : dent de scie -> 2 formants en parallèle, trémolo (0..1) à hz
      const o = c.createOscillator(), g = c.createGain(), mix = c.createGain(), a = Math.min(0.07, dur * 0.3); o.type = 'sawtooth'; mix.connect(g);
      o.frequency.setValueAtTime(Math.max(20, f0), t); o.frequency.linearRampToValueAtTime(Math.max(20, f1), t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.setValueAtTime(vol, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      for (const [fm, k] of [[fm1, 1], [fm2, 0.6]]) { const b = c.createBiquadFilter(), bg = c.createGain(); b.type = 'bandpass'; b.frequency.value = fm; b.Q.value = 4.5; bg.gain.value = k * 2.2; o.connect(b); b.connect(bg); bg.connect(mix); }
      if (trem) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = hz; lg.gain.value = trem * 0.5; mix.gain.value = 1 - trem * 0.5; l.connect(lg); lg.connect(mix.gain); l.start(t); l.stop(t + dur + 0.05); }
      g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
    } };
  return K;
}

export const SYNTH = Object.freeze({
  // --- bétail et bêtes sans fichier ---
  syn_cow(K, t, r) { const f = 104 * K.p * (0.9 + r() * 0.2), d = 1.1 + r() * 0.6; K.voc(t, d, f * 0.86, f * 1.22, 0.5, 330, 940, 0.12, 5); K.noise(t, d, 280, 0.7, 0.05); return d; },
  syn_sheep(K, t, r) { const f = (330 + r() * 90) * K.p, d = 0.55 + r() * 0.35; K.voc(t, d, f * 1.06, f * 0.9, 0.42, 760, 1900, 0.75, 8 + r() * 3); return d; },
  syn_goat(K, t, r) { const f = (430 + r() * 90) * K.p, d = 0.4 + r() * 0.25; K.voc(t, d, f, f * 0.93, 0.4, 1050, 2500, 0.85, 12 + r() * 4); return d; },
  syn_pig(K, t, r) { const n = 2 + (r() * 2 | 0); for (let i = 0; i < n; i++) { const k = t + i * 0.23; K.voc(k, 0.15, (88 + r() * 30) * K.p, 70 * K.p, 0.5, 520, 1400); K.noise(k, 0.13, 420, 2, 0.1); } return n * 0.23 + 0.1; },
  syn_chicken(K, t, r) {
    const n = 2 + (r() * 4 | 0); let k = t;
    for (let i = 0; i < n; i++) { K.voc(k, 0.06, (520 + r() * 200) * K.p, 390 * K.p, 0.3, 1300, 2600); k += 0.11 + r() * 0.07; }
    if (r() < 0.4) { K.voc(k, 0.26, 610 * K.p, 860 * K.p, 0.32, 1400, 2900, 0.3, 18); k += 0.28; }
    return k - t + 0.05;
  },
  syn_chick(K, t, r) { const n = 2 + (r() * 3 | 0); for (let i = 0; i < n; i++) K.tone('sine', t + i * 0.12, 0.06, 3100 + r() * 500, 3900, 0.14); return n * 0.12 + 0.06; },
  syn_rooster(K, t) { for (const [o, d, a, b] of [[0, 0.16, 520, 720], [0.2, 0.14, 700, 770], [0.38, 0.5, 770, 900], [0.9, 0.6, 880, 500]]) K.voc(t + o, d, a * K.p, b * K.p, 0.4, 1400, 2900, 0.2, 14); return 1.55; },
  syn_eel(K, t, r) { K.noise(t, 0.35, 900, 0.7, 0.45, 0.35); K.noise(t + 0.05, 0.5, 2500 + r() * 600, 0.8, 0.18, 0.5); K.tone('sine', t, 0.12, 300, 120, 0.25); return 0.6; },
  syn_hiss(K, t, r) { K.noise(t, 0.8 + r() * 0.4, 5200, 1.4, 0.5, 0.8); return 1.2; },
  // --- corps : souffles, repas, coups, pas ---
  syn_snore(K, t, r) { K.noise(t, 1.1, 150 + r() * 40, 2.2, 0.4, 1.5); K.noise(t + 1.4, 0.9, 420, 1.2, 0.14, 0.6); return 2.4; },
  syn_breath(K, t) { K.noise(t, 1.2, 300 * K.p, 0.8, 0.22, 1.4); K.noise(t + 1.5, 1.1, 240 * K.p, 0.8, 0.16, 0.7); return 2.7; },
  syn_chew(K, t, r) { const n = 3 + (r() * 2 | 0); for (let i = 0; i < n; i++) K.noise(t + i * 0.24, 0.09, (700 + r() * 500) * K.p, 2.5, 0.4, 0.6); return n * 0.24 + 0.1; },
  syn_bite(K, t) { K.noise(t, 0.05, 2600, 3, 0.5, 0.5, 'bandpass', 0.1); K.tone('sine', t, 0.09, 140, 60, 0.4); return 0.15; },
  syn_flap(K, t, r) { const n = 4 + (r() * 3 | 0); for (let i = 0; i < n; i++) K.noise(t + i * 0.09, 0.06, 350 + r() * 150, 1.2, 0.5, 0.6); return n * 0.09 + 0.06; },
  syn_thud(K, t) { K.tone('sine', t, 0.2, 85 * K.p, 38 * K.p, 0.7); K.noise(t, 0.12, 220, 0.9, 0.18, 0.5, 'bandpass', 0.1); return 0.25; },
  syn_hoof(K, t, r) { K.tone('sine', t, 0.07, 120 * K.p, 55 * K.p, 0.4); K.noise(t, 0.03, (1700 + r() * 600) * K.p, 2.5, 0.2, 1, 'bandpass', 0.1); return 0.1; },
  syn_slither(K, t) { K.noise(t, 0.45, 480, 0.6, 0.28, 1.8); K.tone('sine', t, 0.3, 60, 45, 0.3); return 0.5; },
  syn_whine(K, t) { K.tone('sine', t, 0.25, 900 * K.p, 1500 * K.p, 0.16, 20); K.tone('sine', t + 0.27, 0.3, 1350 * K.p, 820 * K.p, 0.14, 20); return 0.6; },
  // --- voix humaines sans fichier (K.p : 1 homme, 1,7 femme, 2,3 enfant) ---
  syn_babble(K, t, r) {
    const n = 3 + (r() * 3 | 0), f = 122 * K.p; let k = t;
    for (let i = 0; i < n; i++) { const d = 0.11 + r() * 0.08; K.voc(k, d, f * (0.92 + r() * 0.3), f * (0.82 + r() * 0.3), 0.2, 380 + r() * 420, 1100 + r() * 1200); k += d + 0.03 + (r() < 0.25 ? 0.1 : 0); }
    return k - t;
  },
  syn_giggle(K, t, r) { const n = 4 + (r() * 3 | 0); for (let i = 0; i < n; i++) K.voc(t + i * 0.11, 0.07, (300 - i * 16) * K.p, (340 - i * 16) * K.p, 0.24, 1200, 2800); return n * 0.11 + 0.08; },
  syn_sob(K, t) { for (let i = 0; i < 2; i++) K.voc(t + i * 0.55, 0.4, 150 * K.p, 104 * K.p, 0.2, 600, 1500, 0.3, 6); return 1; },
  // --- morts qui ne reposent pas (ghost_fx.js) : plainte, murmure, accord du repos ---
  syn_wail(K, t, r) { const f = (380 + r() * 80) * K.p; K.voc(t, 2.2, f, f * 0.7, 0.2, 650, 1500, 0.45, 9); K.noise(t, 2.4, 900, 0.6, 0.07, 0.6); return 2.5; },
  syn_whisper(K, t, r) { for (let i = 0; i < 5; i++) K.noise(t + i * 0.18, 0.14, 2600 + r() * 1400, 2.5, 0.12, 0.8); return 1; },
  syn_rest(K, t) { K.tone('sine', t, 2.2, 220, 220, 0.12); K.tone('sine', t + 0.15, 2, 277, 277, 0.1); K.tone('sine', t + 0.3, 1.9, 330, 330, 0.09); return 2.4; },
  syn_baby(K, t, r) { for (let i = 0; i < 3; i++) K.voc(t + i * 0.52, 0.44, 430 + r() * 40, 520, 0.3, 1100, 2800, 0.25, 7); return 1.6; },
  ...FX_SYNTH,
  ...MAT_SYNTH
});

// Joue une recette sur `dest` (gain déjà spatialisé par audio.js) ; retourne sa durée en secondes (0 si clé inconnue).
export function playSynth(A, key, dest, pitch = 1) {
  const f = SYNTH[key]; if (!f || !A.ctx || !A.noise) return 0;
  return f(synthKit(A, dest, pitch), A.ctx.currentTime + 0.01, rnd) + 0.1;
}
playSynth.rnd = rnd;
