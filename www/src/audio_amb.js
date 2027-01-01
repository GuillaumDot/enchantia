// www/src/audio_amb.js — Vie sonore par zone : oiseaux, corbeaux, cloche, grillons, hibou, loups, grenouilles, rafales, feu.
// Fichiers : boucles amb_birds_day (0 A.D.) / amb_crickets_night (vrais grillons) / amb_frogs (Bloc 4), one-shots amb_owl / amb_wolf_howl (1..4).
// Synthèse Web Audio en repli tant qu'un fichier est absent ou pas décodé (jamais les deux en même temps).
// Planificateur déterministe (hash du temps), contrôlé à 4 Hz, 0 allocation hors création des nœuds audio.
// Chaque voix a sa cause sous les yeux du héros (HERE) : des arbres pour l'oiseau, de l'eau pour la grenouille, du vent pour la rafale ; le
// corbeau, le loup, l'ours sont de vraies bêtes (audio_macro). Sans cause, le silence.
import { spatialIn, SP } from './audio_space.js';
import { REAL, loopIt, LOOP_LEN } from './audio_files.js'; import { seasonPhase, airTemp } from './climate.js';

// [clé, zones (bits 1..5), moment : 0 jour / 1 nuit / 2 toujours, cadence par minute réelle]
const EVENTS = [
  ['bird', 0b000110, 0, 7], ['crow', 0b010110, 0, 1.6], ['bell', 0b111110, 2, 0.25], ['crickets', 0b001110, 1, 9],
  ['owl', 0b000110, 1, 1.4], ['wolf', 0b111110, 1, 0.7], ['apex', 0b111110, 2, 0.45], ['frog', 0b001000, 2, 10], ['gust', 0b100100, 2, 2.2],
  ['creak', 0b010000, 2, 1.5], ['drip', 0b011000, 2, 4]
];
const S = { t: 0, seed: 0x51ed, next: new Float32Array(EVENTS.length), fireT: 0, dropT: 0, ct: 0, c: null }, DEEP = -10240; // DEEP : à l'ouest de là (m), les égouts (drain_map.LOW) : ça goutte de la voûte
const LOOPS = [['bird', 'amb_birds_day', 0.2], ['crickets', 'amb_crickets_night', 0.13], ['frog', 'amb_frogs', 0.16]]; // [évènement, fichier boucle 29 s, volume] : fond léger, les voix nettes viennent d'audio_nature.js
const SHOTS = { owl: 'amb_owl', wolf: 'amb_wolf_howl', crow: 'beast_crow_idle' }; // évènement -> one-shot fichier (toutes ses variantes décodées)
const L = LOOPS.map(([key]) => ({ ev: EVENTS.find((e) => e[0] === key), s: null, g: null, on: false }));

function active(ev, bit, hour, night, wet) { // mêmes règles zone / heure / météo pour la synthèse et les boucles
  const [key, zones, when] = ev;
  if (!(zones & bit) || (when === 0 && night) || (when === 1 && !night) || (wet && key !== 'gust' && key !== 'drip' && key !== 'frog')) return false;
  return key !== 'bell' || (hour >= 5.9 && hour < 6.1) || (hour >= 11.9 && hour < 12.1) || (hour >= 17.9 && hour < 18.1); // cloche du bourg : aube, midi, crépuscule
}
// Ce qui est là pour faire ce bruit, 0..1 : arbres et eau à 10 m (SP.info, audio_env.envAt), vent, chaleur, saison.
const up = (v, a, b) => Math.max(0, Math.min(1, ((v || 0) - a) / (b - a))), warm = (c, a, b) => (c ? up(c.T, a, b) : 1);
const HERE = { bird: (i, c) => up(i.trees, 1, 14) * (c && c.ph === 2 ? 0 : 1), owl: (i) => up(i.trees, 3, 8), crickets: (i, c) => warm(c, 8, 16) * (1 - up(i.walls, 10, 50) * 0.7), frog: (i, c) => up(i.water, 2, 16) * warm(c, 5, 12),
  gust: () => (SP.wind ? up(SP.wind.f, 0, 2) : 1), creak: (i) => up(i.walls, 4, 12), drip: (i) => up(i.water, 0, 6) };
function here(key) { const f = HERE[key], s = SP.s; if (!f || !SP.info.env) return 1; if (s && (S.ct -= 0.25) <= 0) { S.ct = 20; S.c = { T: airTemp(s), ph: s.weather === 4 ? 2 : seasonPhase(s).k }; } return f(SP.info, S.c); }
const ready = (A, f) => { const b = A.buf && A.buf.get(`./audio/${f}.mp3`); return !!(b && b.duration); };
const loopFile = (key) => { for (const [k, f] of LOOPS) if (k === key) return f; return null; };
function shotReady(A, f) { for (let v = 1; v <= (REAL[f] || 4); v++) if (!ready(A, `${f}_${v}`)) return false; return true; }

function stepLoops(A, bit, hour, night, wet, x) { // boucles : fondu 2 s à l'entrée / sortie des conditions, coupées sous terre
  for (let j = 0; j < L.length; j++) {
    const l = L[j], f = LOOPS[j][1], k = A.indoor && x < -1024 ? 0 : active(l.ev, bit, hour, night, wet) ? here(l.ev[0]) : 0, on = k > 0.05; // sous un toit : l'oreille les assourdit (audio_ear)
    if (on === l.on) { if (on && Math.abs(k - l.k) > 0.1) { l.k = k; l.g.gain.setTargetAtTime(LOOPS[j][2] * k, A.ctx.currentTime, 1.5); } continue; }
    if (on && !ready(A, f)) { if (A.load && !A.buf.has(`./audio/${f}.mp3`)) A.load(`./audio/${f}.mp3`); continue; }
    const c = A.ctx, t = c.currentTime; l.on = on;
    if (on) {
      const s = c.createBufferSource(), g = c.createGain(), b = A.buf.get(`./audio/${f}.mp3`), a = loopIt(s, b, f);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(LOOPS[j][2] * k, t + 2); l.k = k; s.connect(g); g.connect(A.amb); s.start(t, a + rnd() * (LOOP_LEN[f] || b.duration - a)); l.s = s; l.g = g;
    } else if (l.s) { const g = l.g.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + 2); l.s.stop(t + 2.1); l.s = l.g = null; }
  }
}

const MAC = {};
function rnd() { let h = (S.seed = (S.seed + 0x6d2b79f5) | 0); h = Math.imul(h ^ (h >>> 15), h | 1); h ^= h + Math.imul(h ^ (h >>> 7), h | 61); return ((h ^ (h >>> 14)) >>> 0) / 4294967296; }

function out(A, x, z, dist, vol, lpHz) { // panner + passe-bas de distance -> bus Ambiance (dist < 0 : source exactement en x, z)
  const a = rnd() * 6.283, d = dist < 0 ? 0 : dist || 8 + rnd() * 18;
  if (!lpHz && SP.verb) return spatialIn(A, A.indoor && A.loc ? A.loc : A.amb, x + Math.cos(a) * d, dist < 0 ? 0.8 : 4, z + Math.sin(a) * d, vol); // son 3D, salle, murs et vent (audio_space.js)
  const c = A.ctx, p = c.createPanner(), lp = c.createBiquadFilter(), g = c.createGain();
  p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = 6; p.rolloffFactor = 0.6;
  p.positionX.value = x + Math.cos(a) * d; p.positionY.value = 4; p.positionZ.value = z + Math.sin(a) * d;
  lp.type = 'lowpass'; lp.frequency.value = lpHz || (dist < 0 ? 12000 : 9000 - d * 220); g.gain.value = vol;
  g.connect(lp); lp.connect(p); p.connect(A.indoor && A.loc ? A.loc : A.amb); // à l'égout : ça goutte ici, pas dehors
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
  apex(A, d, t) { tone(A.ctx, d, 'sawtooth', t, 2.6, 62, 46, 0.22, 4); noise(A, d, t + 0.1, 2.3, 150, 1.2, 0.55, 0.7); }, // grondement d'ours ou de wyrm, de loin
  wolf(A, d, t) { tone(A.ctx, d, 'triangle', t, 3.2, 380, 520, 0.18, 9); tone(A.ctx, d, 'sine', t + 0.9, 2.4, 560, 430, 0.1, 7); },
  frog(A, d, t) { for (let i = 0; i < 2; i++) { tone(A.ctx, d, 'square', t + i * 0.16, 0.1, 190, 150, 0.06); noise(A, d, t + i * 0.16, 0.1, 600, 6, 0.15); } },
  gust(A, d, t) { noise(A, d, t, 3 + rnd() * 2, 350 + rnd() * 300, 0.8, 0.5, 2.2); },
  creak(A, d, t) { tone(A.ctx, d, 'sawtooth', t, 0.9, 95, 70, 0.05, 14); noise(A, d, t, 0.5, 220, 2, 0.2, 0.6); },
  drip(A, d, t) { tone(A.ctx, d, 'sine', t, 0.08, 1500 + rnd() * 900, 700, 0.12); }
};

export function stepAmbience(A, x, z, zone, hour, weather, fire, dt) { // fire = [x, y, z] du feu le plus proche ou null // appelé à 4 Hz par audio.js (playerPulse)
  if (!A.ctx || A.ctx.state !== 'running') return;
  const night = hour < 5.5 || hour >= 20.5, wet = weather === 2 || weather === 3, bit = 1 << zone;
  stepLoops(A, bit, hour, night, wet, x); if (A.indoor) { if (x < DEEP && (S.dropT -= dt) <= 0) { S.dropT = 0.9 + rnd() * 4; const a = rnd() * 6.283, d = 3 + rnd() * 9; PLAY.drip(A, out(A, x + Math.cos(a) * d, z + Math.sin(a) * d, -1, 1.6), A.ctx.currentTime + 0.05); } if (x < DEEP) crackle(A, x, z, fire, dt); return; }
  S.t += dt;
  for (let i = 0; i < EVENTS.length; i++) {
    const key = EVENTS[i][0], rate = EVENTS[i][3], lf = loopFile(key);
    if (!active(EVENTS[i], bit, hour, night, wet) || (lf && ready(A, lf))) continue; // boucle fichier en cours : pas de synthèse
    if (S.next[i] === 0) S.next[i] = key === 'bell' ? S.t : S.t + rnd() * 60 / rate; // la cloche sonne à l'heure, pas au hasard
    if (S.t < S.next[i]) continue;
    S.next[i] = S.t + (0.4 + rnd() * 1.2) * 60 / rate * (wet && key === 'drip' ? 0.3 : 1);
    if (A.macro && (key === 'bell' || key === 'wolf' || key === 'apex' || key === 'crow')) { // repères lointains : la vraie source, dans sa vraie direction (audio_macro.js)
      const m = A.macro(key, x, z, MAC); if (!m) continue; // ni clocher, ni meute, ni prédateur à portée : silence
      if (SHOTS[key] && A.shot && shotReady(A, SHOTS[key])) A.shot(SHOTS[key], m.x, m.z, m.vol); else { const o = out(A, m.x, m.z, -1, m.vol, m.lp), t = A.ctx.currentTime + 0.05; PLAY[key](A, o, t); if (key === 'bell') { PLAY.bell(A, o, t + 2.3); PLAY.bell(A, o, t + 4.6); } } // trois coups
      continue;
    }
    if (key === 'apex' || key === 'crow' || key === 'wolf' || here(key) < 0.15) continue;
    if (SHOTS[key] && A.shot && shotReady(A, SHOTS[key])) { const a = rnd() * 6.283, d = key === 'wolf' ? 13 + rnd() * 4 : 6 + rnd() * 6; A.shot(SHOTS[key], x + Math.cos(a) * d, z + Math.sin(a) * d, 1); continue; }
    PLAY[key](A, out(A, x, z, key === 'bell' ? 30 : key === 'wolf' ? 26 : 0, key === 'gust' ? 0.5 : 1), A.ctx.currentTime + 0.05);
  }
  crackle(A, x, z, fire, dt);
}
function crackle(A, x, z, fire, dt) { // le feu ou la lanterne à côté, dehors comme à l'égout
  const fd = fire ? Math.sqrt((fire[0] - x) ** 2 + (fire[2] - z) ** 2) : 99; roar(A, fire, fd);
  if (fd < 12 && (S.fireT -= dt) <= 0) { // feu à < 12 m : crépitements (petits claquements + éclat de bûche de temps en temps)
    S.fireT = 0.08 + rnd() * 0.3; const g = out(A, fire[0], fire[2], -1, 0.9 * (1 - fd / 14)), t = A.ctx.currentTime;
    for (let k = 0, n = 2 + (rnd() * 4 | 0); k < n; k++) noise(A, g, t + rnd() * 0.22, 0.015 + rnd() * 0.03, 1800 + rnd() * 4200, 5, 0.35 + rnd() * 0.4);
    if (rnd() < 0.12) noise(A, g, t + 0.1, 0.06, 700 + rnd() * 500, 2, 0.9, 0.5);
  }
}
function roar(A, fire, d) { // souffle grave continu du feu (bruit filtré en boucle), volume selon la distance
  const c = A.ctx; let r = S.roar;
  if (!r) { if (!fire || d > 14 || !A.noise) return; const s = c.createBufferSource(), lp = c.createBiquadFilter(), g = c.createGain(), p = c.createPanner();
    s.buffer = A.noise; s.loop = true; lp.type = 'lowpass'; lp.frequency.value = 420; g.gain.value = 0; p.panningModel = 'equalpower'; p.refDistance = 6; p.rolloffFactor = 0.6;
    s.connect(lp); lp.connect(g); g.connect(p); p.connect(A.loc || A.amb); s.start(); r = S.roar = { g, p, lp }; }
  if (fire) { r.p.positionX.value = fire[0]; r.p.positionY.value = 4; r.p.positionZ.value = fire[2]; }
  r.lp.frequency.setTargetAtTime(380 + rnd() * 160, c.currentTime, 0.2); r.g.gain.setTargetAtTime(fire && d < 14 ? 0.5 * (1 - d / 14) : 0, c.currentTime, 0.6);
}
stepAmbience.events = EVENTS; stepAmbience.loops = L;
