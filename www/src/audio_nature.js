// www/src/audio_nature.js — La nature qu'on entend, cohérente avec le lieu, l'heure, la saison et le temps. Le jour : merle, pinson,
// mésange, pic, ramier, coucou au printemps, alouette au-dessus des prés, moineaux des bourgs, abeilles et sauterelles quand il fait
// chaud ; léger : peu de voix à la fois, de loin, perchées dans de vrais arbres. La nuit : long silence troué de sons inquiétants mais
// vrais — effraie qui crie, renarde, engoulevent, tronc qui grince, vent qui gémit — et, tout près, une brindille qui casse ou un
// buisson qui bouge là où rôde vraiment une bête. Pluie : les oiseaux se taisent. Hiver : mésanges et pics seulement, pas d'insectes.
import { synthKit } from './audio_synth.js';
import { playReal } from './audio_files.js';
import { spatialIn, SP } from './audio_space.js';
import { getCell } from './grid.js';
import { MATH_CAPS } from './data_world.js';
import { seasonPhase, airTemp } from './climate.js';

const FL = MATH_CAPS.FLAGS, DAWN = 1, DAY = 2, DUSK = 4, NIGHT = 8;
const P = { open: 1, forest: 2, town: 4, room: 0, hall: 0, ruin: 8, valley: 16, marsh: 32 };
const pl = (...k) => k.reduce((m, x) => m | P[x], 0);
// [clé, moments, lieux, condition (ph = phase de l'an, T = °C, w = vent), cadence / min, distance m [min, max], source, volume]
export const NATURE = Object.freeze([
  ['blackbird', DAWN | DAY | DUSK, pl('forest', 'open', 'town', 'valley'), (c) => c.ph !== 2, 2, [10, 26], 'tree', 0.9],
  ['chaffinch', DAWN | DAY, pl('forest', 'open', 'valley'), (c) => c.ph === 0, 2.2, [8, 22], 'tree', 0.8],
  ['tit', DAWN | DAY, pl('forest', 'town', 'open'), () => true, 1.8, [6, 18], 'tree', 0.7],
  ['woodpecker', DAY, pl('forest'), () => true, 0.6, [15, 35], 'tree', 1],
  ['dove', DAWN | DAY, pl('forest', 'town', 'open'), (c) => c.ph !== 2, 0.9, [12, 28], 'tree', 0.8],
  ['cuckoo', DAWN | DAY, pl('forest', 'open', 'valley'), (c) => c.ph === 0 && c.T < 21, 0.45, [30, 50], 'tree', 1],
  ['lark', DAY, pl('open', 'valley'), (c) => c.ph === 0, 1.1, [15, 30], 'sky', 0.7],
  ['sparrow', DAWN | DAY, pl('town'), () => true, 3, [5, 15], 'any', 0.7],
  ['bee', DAY, pl('open', 'town'), (c) => c.ph === 0 && c.T > 14, 1.4, [3, 8], 'bush', 0.6],
  ['grasshopper', DAY, pl('open', 'valley', 'marsh'), (c) => c.T > 18 && c.ph < 2, 2.5, [4, 12], 'bush', 0.6],
  ['screech', NIGHT, pl('open', 'town', 'ruin', 'forest'), () => true, 0.25, [25, 45], 'tree', 0.9],
  ['fox', NIGHT, pl('forest', 'open', 'valley'), () => true, 0.18, [18, 55], 'fox', 0.9], // un vrai renard, là où il est
  ['nightjar', NIGHT, pl('open', 'valley', 'marsh'), (c) => c.ph === 0, 0.4, [20, 40], 'bush', 0.8],
  ['twig', NIGHT, pl('forest', 'ruin', 'open'), () => true, 0.35, [7, 14], 'beast', 1],
  ['rustle', NIGHT | DUSK, pl('forest', 'open', 'marsh'), () => true, 0.5, [5, 11], 'beast', 0.9],
  ['moan', NIGHT, pl('forest', 'ruin', 'valley'), (c) => c.w >= 1, 0.5, [10, 20], 'any', 1],
  ['trunk', NIGHT, pl('forest'), () => true, 0.8, [8, 20], 'tree', 0.9]
]);
const S = { t: 0, next: new Float32Array(NATURE.length), seed: 0x6a7, gap: 0, pos: { x: 0, z: 0, y: 0 }, log: [] }; // log : 12 dernières voix (outils, tests)
function rnd() { let h = (S.seed = (S.seed + 0x6d2b79f5) | 0); h = Math.imul(h ^ (h >>> 15), h | 1); h ^= h + Math.imul(h ^ (h >>> 7), h | 61); return ((h ^ (h >>> 14)) >>> 0) / 4294967296; }
const notes = (K, t, n, f, dur, gap, vol, glide = 1, type = 'sine') => { let k = t; for (let i = 0; i < n; i++) { const g = f(i), d = dur(i); K.tone(type, k, d, g, g * glide, vol); k += d + gap(i); } return k - t; };

export const NATURE_PLAY = Object.freeze({
  blackbird(K, t, r) { const n = 5 + (r() * 4 | 0); let k = t; for (let i = 0; i < n; i++) { const f = 1400 + r() * 1200, d = 0.1 + r() * 0.15; K.tone('sine', k, d, f, f * (0.8 + r() * 0.45), 0.1, 18); k += d + 0.03 + r() * 0.05; } return k - t + notes(K, k, 3, () => 4200 + r() * 900, () => 0.035, () => 0.02, 0.05); },
  chaffinch(K, t, r) { const n = 10 + (r() * 4 | 0); return notes(K, t, n, (i) => 5200 - i * 160, () => 0.045, (i) => 0.09 - i * 0.004, 0.07, 0.92) + notes(K, t + n * 0.08, 3, (i) => 3000 + i * 900, () => 0.07, () => 0.03, 0.08, 1.2); },
  tit(K, t, r) { const n = 3 + (r() * 2 | 0); return notes(K, t, n * 2, (i) => (i % 2 ? 4000 : 6000), (i) => (i % 2 ? 0.09 : 0.07), () => 0.05, 0.06); },
  woodpecker(K, t, r) { const n = 16 + (r() * 7 | 0); for (let i = 0; i < n; i++) K.noise(t + i * 0.05, 0.018, 1600, 4, 0.3 * (1 - i / n * 0.6), 1, 'bandpass', 0.1); return n * 0.05; },
  dove(K, t) { [0.32, 0.5, 0.24, 0.24, 0.5].forEach((d, i) => K.tone('sine', t + [0, 0.45, 1.1, 1.4, 1.7][i], d, 470, 420, 0.11, 3)); return 2.3; },
  cuckoo(K, t, r) { const n = 2 + (r() * 3 | 0); for (let i = 0; i < n; i++) { K.tone('sine', t + i * 0.9, 0.22, 690, 670, 0.12); K.tone('sine', t + i * 0.9 + 0.3, 0.34, 570, 550, 0.12); } return n * 0.9; },
  lark(K, t, r) { const n = 45 + (r() * 20 | 0); return notes(K, t, n, () => 2800 + r() * 2800, () => 0.035 + r() * 0.03, () => 0.012, 0.06, 1.1); },
  sparrow(K, t, r) { const n = 3 + (r() * 4 | 0); return notes(K, t, n, () => 3100 + r() * 500, () => 0.06, () => 0.08 + r() * 0.12, 0.07, 1.3); },
  bee(K, t, r) { const d = 1.6 + r() * 1.4; K.tone('sawtooth', t, d, 215 + r() * 20, 200 + r() * 30, 0.06, 8); return d; },
  grasshopper(K, t, r) { const n = 5 + (r() * 5 | 0); for (let i = 0; i < n; i++) for (let j = 0; j < 6; j++) K.noise(t + i * 0.32 + j * 0.03, 0.02, 7200, 3, 0.14, 1, 'bandpass', 0.2); return n * 0.32; },
  screech(K, t, r) { const d = 1.4 + r() * 0.7; K.noise(t, d, 2800, 1.4, 0.3, 0.88, 'bandpass', 0.15); K.voc(t, d, 1450, 1250, 0.05, 2600, 4200, 0.4, 31); return d; },
  fox(K, t, r) { const n = 1 + (r() * 3 | 0); for (let i = 0; i < n; i++) { const k = t + i * (1 + r() * 0.5); K.voc(k, 0.55, 720, 500, 0.26, 950, 2300, 0.55, 47); K.noise(k, 0.5, 1800, 1, 0.12, 0.7); } return n * 1.4; },
  nightjar(K, t, r) { const d = 2 + r() * 2.5; K.voc(t, d, 1050 + r() * 80, 980, 0.1, 1500, 3100, 0.95, 26 + r() * 6); return d; },
  twig(K, t, r) { K.noise(t, 0.025, 3200, 1.5, 0.6, 0.6, 'bandpass', 0.05); K.tone('triangle', t, 0.04, 900, 280, 0.25); if (r() < 0.6) K.noise(t + 0.18 + r() * 0.2, 0.02, 2600, 2, 0.35, 0.6, 'bandpass', 0.05); return 0.5; },
  rustle(K, t, r) { const n = 2 + (r() * 3 | 0); for (let i = 0; i < n; i++) K.noise(t + i * (0.14 + r() * 0.1), 0.12 + r() * 0.1, 1800 + r() * 1700, 1, 0.35, 0.7); return n * 0.25; },
  moan(K, t, r) { const d = 3.5 + r() * 2.5, f = 260 + r() * 120; K.noise(t, d, f, 9, 0.3, 1.6 + r() * 0.4, 'bandpass', 0.45); return d; },
  trunk(K, t, r) { const d = 0.7 + r() * 0.6; K.tone('sawtooth', t, d, 95 + r() * 30, 70, 0.05, 14); K.noise(t, d * 0.6, 230, 2, 0.15, 0.6); return d; }
});

function cellNear(grid, px, py, lo, hi, want) { // case d'arbre (couvert 2) ou de buisson (1) à la bonne distance, sinon un point du cercle
  const a0 = rnd() * 6.283;
  for (let k = 0; k < 10; k++) {
    const a = a0 + k * 0.63, d = (lo + rnd() * (hi - lo)) / 2, x = Math.round(px + Math.cos(a) * d), y = Math.round(py + Math.sin(a) * d);
    if (!want || ((getCell(grid, x, y) >> 10) & 3) === want) { S.pos.x = x * 2; S.pos.z = y * 2; return true; }
  }
  return false;
}
function beastNear(s, px, py, lo, hi, kind = '') { // la bête vivante (de cette espèce) la plus proche entre lo et hi mètres : c'est elle qui fait craquer le bois
  let bd = hi / 2, ok = false;
  for (let i = 0; i < s.npcCount; i++) {
    const f = s.dv.getUint32(i * 64 + 32, true); if ((f & (FL.ALIVE | FL.BEAST)) !== (FL.ALIVE | FL.BEAST)) continue;
    const x = s.dv.getInt16(i * 64 + 4, true), y = s.dv.getInt16(i * 64 + 6, true), d = Math.hypot(x - px, y - py);
    if (d * 2 >= lo && d < bd && (!kind || (s.ext[i] || {}).kind === kind)) { bd = d; S.pos.x = x * 2; S.pos.z = y * 2; ok = true; }
  }
  return ok;
}

// 4 Hz (audio.js). px, py : case de l'auditeur. Retourne la clé jouée ('' sinon).
export function stepNature(A, s, px, py, dt) {
  if (!A.ctx || A.ctx.state !== 'running' || A.indoor || !s.grid) return '';
  S.t += dt; S.gap -= dt;
  const hour = (s.minute | 0) / 60 % 24, when = hour >= 5 && hour < 7.5 ? DAWN : hour < 19 && hour >= 7.5 ? DAY : hour >= 19 && hour < 21 ? DUSK : NIGHT;
  const wet = s.weather === 2 || s.weather === 3, place = P[SP.info.env || 'open'] | 0, c = { ph: seasonPhase(s).k, T: airTemp(s), w: SP.wind ? SP.wind.f : 0 };
  if (s.weather === 4) c.ph = 2; // neige : comme l'hiver
  const boost = when === DAWN ? 2.5 : 1; // chœur de l'aube
  for (let i = 0; i < NATURE.length; i++) {
    const [key, mom, where, cond, rate, dist, src, vol] = NATURE[i];
    if (!(mom & when) || !(where & place) || (wet && key !== 'moan' && key !== 'trunk') || !cond(c)) continue;
    if (c.ph === 2 && key !== 'tit' && key !== 'woodpecker' && !(mom & NIGHT)) continue;
    if (S.next[i] === 0) { S.next[i] = S.t + rnd() * 60 / rate; continue; }
    if (S.t < S.next[i] || S.gap > 0) continue;
    S.next[i] = S.t + (0.5 + rnd()) * 60 / (rate * boost);
    const ok = src === 'beast' || src === 'fox' ? beastNear(s, px, py, dist[0], dist[1], src === 'fox' ? 'fox' : '') : // pas de bête, pas de brindille qui casse
      cellNear(s.grid, px, py, dist[0], dist[1], src === 'tree' ? 2 : src === 'bush' ? 1 : 0);
    if (!ok) continue;
    const y = src === 'sky' ? 14 : src === 'tree' ? 4 + rnd() * 3 : 0.4, dest = spatialIn(A, A.amb, S.pos.x, y, S.pos.z, vol * Math.min(4, (dist[0] + dist[1]) / 10)); // un merle porte loin : niveau à la source selon sa distance d'écoute
    if (!playReal(A, 'nat_' + key, dest, 0.94 + rnd() * 0.12, 0.3)) NATURE_PLAY[key](synthKit(A, dest, 1), A.ctx.currentTime + 0.05, rnd); // vrai chant enregistré, sinon synthèse
    S.log.push(key); if (S.log.length > 12) S.log.shift();
    S.gap = when === NIGHT ? 3 + rnd() * 4 : 1.2 + rnd() * 1.5; // léger le jour, longs silences la nuit
    return key;
  }
  return '';
}
stepNature.state = S;
