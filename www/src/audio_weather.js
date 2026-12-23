// www/src/audio_weather.js — Météo sonore séparée : boucle de vent seul (amb_wind_loop, vrai vent 0 A.D.) dosée par le temps et la zone,
// tonnerres amb_thunder_1..4 dont la variante code la distance (1 proche … 4 lointain) : sélection ciblée par vfx_weather.js
// (éclair, puis son retardé de distance / 343 m/s). La pluie reste dans audio.js (amb_rain, seulement s'il pleut).
import { loopIt } from './audio_files.js';
import { thunderKey } from './audio_eav5.js';

const W = { s: null, g: null, mute: 0, thunder: false };
const URL = './audio/amb_wind_loop.mp3';

export function windGain(weather, zone) { // 0,06 temps clair en zones 4-5 ; 0,15 brouillard ; 0,25 neige ; 0,2 pluie / orage
  return weather === 1 ? 0.15 : weather === 4 ? 0.25 : weather === 2 || weather === 3 ? 0.2 : zone >= 4 ? 0.06 : 0;
}

export function stepWeatherAudio(A, weather, zone, dt) { // appelé à 4 Hz par audio.js
  if (!A.ctx || A.ctx.state !== 'running' || !A.load) return 0;
  const g = A.bed && A.bed.wind ? 0 : windGain(weather | 0, zone | 0) * (A.indoor ? 0.5 : 1); // lit de vent EAV-5 décodé (audio_beds) : la boucle de main se tait
  if (g > 0 && !A.buf.has(URL)) A.load(URL); // chargée au besoin (≈ 6 Mo décodée), rendue quand elle s'est tue 30 s (audio_mem.js)
  if (weather !== 2 && weather !== 3) W.thunder = false; // rendus entre deux orages : redemandés au suivant
  else if (!W.thunder) { W.thunder = true; for (let v = 1; v <= 4; v++) A.load(`./audio/amb_thunder_${v}.mp3`); for (const k of ['near', 'far']) for (let v = 1; v <= 3; v++) A.load(`./audio/amb_thunder_${k}_${v}.mp3`); } // prêts avant le premier éclair
  const b = g > 0 && !W.s ? A.buf.get(URL) : null; if (g > 0) W.mute = 0; else if (W.s && (W.mute = (W.mute || 0) + dt) > 30) { W.s.stop(); W.g.disconnect(); W.s = W.g = null; }
  if (b && b.duration) {
    W.s = A.ctx.createBufferSource(); W.g = A.ctx.createGain(); W.g.gain.value = 0;
    W.s.connect(W.g); W.g.connect(A.amb); W.s.start(0, loopIt(W.s, b, 'amb_wind_loop'));
  }
  if (W.g) W.g.gain.setTargetAtTime(g, A.ctx.currentTime, 1.2);
  return g;
}

export function playThunder(A, v) { // variante imposée : 1 très proche … 4 roulement lointain (pas de tirage au hasard)
  if (!A.ctx || !A.voice) return false;
  const k = thunderKey(v), b = A.buf && A.buf.get(`./audio/${k}_1.mp3`); // EAV-5 : proche (1-2) ou lointain (3-4), 3 variantes ; sinon main
  if (b && b.duration) A.voice(k, A.amb, undefined, 0, 0, v === 1 ? 1 : 0.9); else A.voice('amb_thunder', A.amb, undefined, 0, 0, v === 1 ? 1 : 0.9, Math.max(1, Math.min(4, v | 0)));
  return true;
}
stepWeatherAudio.state = W;
