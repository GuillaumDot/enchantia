// www/src/audio_macro.js — Couche sonore lointaine (pur, headless) : des repères naturels, jamais tirés au hasard.
// Micro = ce qui se passe à moins de 15 m (pas, voix, outils : audio_life / audio_events). Macro = ce qui s'entend de loin et
// oriente sans carte : la cloche du bourg le plus proche à l'aube, à midi et au crépuscule ; les loups réels, la nuit ; le
// grondement d'un prédateur d'élite (ours, wyrm) qui rôde. La direction est toujours la vraie ; seule la distance est comprimée
// pour rester audible (le son s'assourdit et faiblit avec l'éloignement). Pas de source à portée = silence.
import { SETTLEMENTS } from './settlement.js';
import { getNpc } from './state.js';
import { MATH_CAPS } from './data_world.js';
import { beastKind } from './herd.js';

export const BELL_HOURS = Object.freeze([6, 12, 18]);
export const MACRO = Object.freeze({ BELL_R: 170, HOWL: [8, 70], APEX: [8, 45], CROW: [9, 40], NEAR_M: 6, FAR_M: 15 }); // portées en cases (1 case = 2 m)
const FL = MATH_CAPS.FLAGS, N = {};
export const bellHour = (hour) => BELL_HOURS.some((h) => hour >= h - 0.1 && hour < h + 0.1);

export function bellSource(px, py) { // clocher du bourg le plus proche, ou null hors de portée
  let best = null, bd = MACRO.BELL_R;
  for (const t of SETTLEMENTS) { if (!(t.r > 0)) continue; const d = Math.hypot(t.x - px, t.y - py); if (d < bd) { bd = d; best = t; } }
  return best ? { x: best.x, y: best.y, d: bd, name: best.name } : null;
}

function beast(s, px, py, re, lo, hi) { // bête vivante la plus proche dont l'espèce convient, entre lo et hi cases
  let best = null, bd = hi;
  for (let i = 0; i < s.npcCount; i++) {
    const f = s.dv.getUint32(i * 64 + 32, true); if ((f & (FL.ALIVE | FL.BEAST)) !== (FL.ALIVE | FL.BEAST)) continue;
    const dx = s.dv.getInt16(i * 64 + 4, true) - px, dy = s.dv.getInt16(i * 64 + 6, true) - py, d = Math.hypot(dx, dy);
    if (d < lo || d >= bd || !re.test(beastKind(getNpc(s, i, N), s.ext[i]))) continue;
    bd = d; best = { x: px + dx, y: py + dy, d, idx: i };
  }
  return best;
}
export const howlSource = (s, px, py) => beast(s, px, py, /wolf/, MACRO.HOWL[0], MACRO.HOWL[1]);
export const apexSource = (s, px, py) => beast(s, px, py, /bear|wyrm/, MACRO.APEX[0], MACRO.APEX[1]);

// Source lointaine (cases) -> point d'émission audible (mètres) : vraie direction, distance ramenée entre 6 et 15 m (les panneaux du moteur coupent à 22 m),
// volume et passe-bas qui disent l'éloignement. range = portée de ce type de source.
export function macroPlace(src, px, py, range = MACRO.BELL_R, out = {}) {
  const dx = src.x - px, dy = src.y - py, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / range), r = MACRO.NEAR_M + k * (MACRO.FAR_M - MACRO.NEAR_M);
  out.x = px * 2 + dx / d * r; out.z = py * 2 + dy / d * r; out.vol = Math.max(0.14, 1 - k * 0.8); out.lp = 7200 - k * 5400; out.d = d;
  return out;
}

// Pour audio_amb : clé d'évènement ('bell', 'wolf', 'apex', 'crow') + position de l'auditeur en mètres -> point d'émission, ou null.
export function macroSource(s, key, lx, lz, out = {}) {
  const px = lx / 2, py = lz / 2, src = key === 'bell' ? bellSource(px, py) : key === 'wolf' ? howlSource(s, px, py) : key === 'apex' ? apexSource(s, px, py) : key === 'crow' ? beast(s, px, py, /^crow$/, MACRO.CROW[0], MACRO.CROW[1]) : null; // un corbeau croasse s'il y en a un
  return src ? macroPlace(src, px, py, key === 'bell' ? MACRO.BELL_R : key === 'wolf' ? MACRO.HOWL[1] : key === 'crow' ? MACRO.CROW[1] : MACRO.APEX[1], out) : null;
}
