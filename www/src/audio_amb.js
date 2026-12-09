// www/src/audio_amb.js — Vie sonore par zone, 100 % synthèse Web Audio (0 fichier) : oiseaux, corbeaux, cloche, grillons, hibou,
// loups, grenouilles, rafales, craquements de feu. Sons placés à 8-26 m autour de l'auditeur, filtrés par la distance.
// Planificateur déterministe (hash du temps), contrôlé à 4 Hz, 0 allocation hors création des nœuds audio.

// [clé, zones (bits 1..5), moment : 0 jour / 1 nuit / 2 toujours, cadence par minute réelle]
const EVENTS = [
  ['bird', 0b000110, 0, 7], ['crow', 0b010110, 0, 1.6], ['bell', 0b000010, 0, 0.25], ['crickets', 0b001110, 1, 9],
  ['owl', 0b000110, 1, 1.4], ['wolf', 0b100100, 1, 0.7], ['frog', 0b001000, 2, 10], ['gust', 0b100100, 2, 2.2],
  ['creak', 0b010000, 2, 1.5], ['drip', 0b011000, 2, 4]
];
const S = { t: 0, seed: 0x51ed, next: new Float32Array(EVENTS.length), fireT: 0 };

function rnd() { let h = (S.seed = (S.seed + 0x6d2b79f5) | 0); h = Math.imul(h ^ (h >>> 15), h | 1); h ^= h + Math.imul(h ^ (h >>> 7), h | 61); return ((h ^ (h >>> 14)) >>> 0) / 4294967296; }

function out(A, x, z, dist, vol) { // panner + passe-bas de distance -> bus Ambiance (dist < 0 : source exactement en x, z)
  const c = A.ctx, a = rnd() * 6.283, d = dist < 0 ? 0 : dist || 8 + rnd() * 18, p = c.createPanner(), lp = c.createBiquadFilter(), g = c.createGain();
  p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = 6; p.rolloffFactor = 0.6;
  p.positionX.value = x + Math.cos(a) * d; p.positionY.value = 4; p.positionZ.value = z + Math.sin(a) * d;
  lp.type = 'lowpass'; lp.frequency.value = dist < 0 ? 12000 : 9000 - d * 220; g.gain.value = vol;
  g.connect(lp); lp.connect(p); p.connect(A.amb);
  return g;
}

function tone(c, dest, type, t, dur, f0, f1, vol, vib = 0) { // oscillateur + enveloppe (attaque douce)
  const o = c.createOscillator(), e = c.createGain(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 5.5; lg.gain.value = vib; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.05); }
  e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.04, dur * 0.3)); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(e); e.connect(dest); o.start(t); o.stop(t + dur + 0.05);
}

function noise(A, dest, t, dur, freq, q, vol, sweep = 1) {
  const c = A.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), e = c.createGain();
  s.buffer = A.noise; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(freq * sweep, t + dur);
  e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(vol, t + dur * 0.35); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(e); e.connect(dest); s.start(t, rnd() * 0.5, dur + 0.05);
}

const PLAY = {
  bird(A, d, t) { const f = 2600 + rnd() * 2200, n = 2 + (rnd() * 4 | 0); for (let i = 0; i < n; i++) tone(A.ctx, d, 'sine', t + i * 0.13, 0.09, f * (1 + rnd() * 0.2), f * (1.3 + rnd() * 0.4), 0.18); },
  crow(A, d, t) { const n = 2 + (rnd() * 2 | 0); for (let i = 0; i < n; i++) { const k = t + i * 0.42; tone(A.ctx, d, 'sawtooth', k, 0.26, 640, 470, 0.07); noise(A, d, k, 0.26, 1300, 3, 0.25, 0.7); } },
  bell(A, d, t) { [1, 2.76, 5.4, 8.93].forEach((m, i) => tone(A.ctx, d, 'sine', t, 4.5 - i, 196 * m, 196 * m * 0.998, 0.16 / (i + 1))); },
  crickets(A, d, t) { const f = 4200 + rnd() * 600; for (let i = 0; i < 6; i++) tone(A.ctx, d, 'triangle', t + i * 0.07 + (i > 2 ? 0.25 : 0), 0.04, f, f, 0.05); },
  owl(A, d, t) { tone(A.ctx, d, 'sine', t, 0.32, 410, 380, 0.25); tone(A.ctx, d, 'sine', t + 0.55, 0.55, 420, 360, 0.25, 6); },
  wolf(A, d, t) { tone(A.ctx, d, 'triangle', t, 3.2, 380, 520, 0.18, 9); tone(A.ctx, d, 'sine', t + 0.9, 2.4, 560, 430, 0.1, 7); },
  frog(A, d, t) { for (let i = 0; i < 2; i++) { tone(A.ctx, d, 'square', t + i * 0.16, 0.1, 190, 150, 0.06); noise(A, d, t + i * 0.16, 0.1, 600, 6, 0.15); } },
  gust(A, d, t) { noise(A, d, t, 3 + rnd() * 2, 350 + rnd() * 300, 0.8, 0.5, 2.2); },
  creak(A, d, t) { tone(A.ctx, d, 'sawtooth', t, 0.9, 95, 70, 0.05, 14); noise(A, d, t, 0.5, 220, 2, 0.2, 0.6); },
  drip(A, d, t) { tone(A.ctx, d, 'sine', t, 0.08, 1500 + rnd() * 900, 700, 0.12); }
};

export function stepAmbience(A, x, z, zone, hour, weather, fire, dt) { // fire = [x, y, z] du feu le plus proche ou null // appelé à 4 Hz par audio.js (playerPulse)
  if (!A.ctx || A.ctx.state !== 'running' || A.indoor) return;
  S.t += dt; const night = hour < 5.5 || hour >= 20.5, wet = weather === 2 || weather === 3, bit = 1 << zone;
  for (let i = 0; i < EVENTS.length; i++) {
    const [key, zones, when, rate] = EVENTS[i];
    if (!(zones & bit) || (when === 0 && night) || (when === 1 && !night) || (wet && key !== 'gust' && key !== 'drip' && key !== 'frog')) continue;
    if (key === 'bell' && !((hour >= 11.9 && hour < 12.1) || (hour >= 17.9 && hour < 18.1))) continue; // cloche du village à midi et 18 h
    if (S.next[i] === 0) S.next[i] = S.t + rnd() * 60 / rate;
    if (S.t < S.next[i]) continue;
    S.next[i] = S.t + (0.4 + rnd() * 1.2) * 60 / rate * (wet && key === 'drip' ? 0.3 : 1);
    PLAY[key](A, out(A, x, z, key === 'bell' ? 30 : key === 'wolf' ? 26 : 0, key === 'gust' ? 0.5 : 1), A.ctx.currentTime + 0.05);
  }
  if (fire && (fire[0] - x) ** 2 + (fire[2] - z) ** 2 < 100 && (S.fireT -= dt) <= 0) { // feu de camp à < 10 m : crépitements
    S.fireT = 0.15 + rnd() * 0.5; const g = out(A, fire[0], fire[2], -1, 0.9);
    for (let k = 0; k < 3; k++) noise(A, g, A.ctx.currentTime + k * 0.05 * rnd(), 0.03, 2500 + rnd() * 2500, 4, 0.5);
  }
}
stepAmbience.events = EVENTS;
