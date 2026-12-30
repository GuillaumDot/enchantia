// www/src/climate.js — Climat physique (pur, 0 DOM/Three, aléa = graine) : température heure par heure, vent dominant,
// gel des eaux vives (glace mince qui cède, puis glace franche qu'on traverse à pied), manteau de neige, boue après la pluie,
// phases de l'an (belle saison, arrière-saison, hiver, dégel). Tout le monde lit le même état : s.w.cl (sauvegardé, 4 nombres).
// Avant : l'hiver n'était qu'un drapeau (s.season) ; l'eau restait un mur toute l'année et rien ne distinguait un jour doux d'une nuit de gel.
import { MATH_CAPS } from './data_world.js';
import { hash2D } from './state.js';

const YEAR = MATH_CAPS.DAYS_SUMMER + MATH_CAPS.DAYS_WINTER, WINTER = MATH_CAPS.DAYS_SUMMER;
export const CLIMATE = Object.freeze({ thin: 30, solid: 62, snow: 22, autumn: 15, mud: 6 }); // seuils de glace (%), de neige (%), jour d'arrière-saison, heures de boue
export const PHASE_FR = Object.freeze(['Belle saison', 'Arrière-saison', 'Hiver', 'Dégel']);
export const WIND_FR = Object.freeze(['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest']);
const CURVE = [[0, 8], [2, 15], [8, 19], [14, 16], [17, 8], [20, 0], [23, -7], [27, -8], [29, -3], [30, 8]]; // °C moyens selon le jour du cycle de 30 jours
const WX = [0, -1, -2, -3, -2]; // clair, brume, pluie, orage, neige
const DIR = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]]; // d'où vient le vent -> vers où il pousse (y vers le sud)
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), r1 = (v) => Math.round(v * 10) / 10;
const WIND = { dir: 0, dx: 0, dy: 0, f: 0, fr: '' };

// État persistant du monde vivant (climat, économie, attelages, ruines…) : un seul objet sauvegardé, créé à la demande.
export function worldOf(s) { return s.w || (s.w = { h: s.day * 24 + Math.floor(s.minute / 60), d: s.day, cl: { ice: 0, snow: 0, dry: 0, wet: 99 } }); }
// État transitoire (jamais sauvegardé) : traces, trous dans la glace, dernières positions.
export function transientOf(s) { return s.wt || (s.wt = { holes: new Map(), last: null, tracks: null }); }

// Température de l'air (°C) à l'heure donnée : courbe de l'an + cycle du jour (creux vers 3 h, pic vers 15 h) + temps qu'il fait.
export function airTemp(s, hour = s.minute / 60) {
  const dy = ((s.day - 1) % YEAR) + hour / 24; let b = CURVE[0][1];
  for (let i = 1; i < CURVE.length; i++) if (dy <= CURVE[i][0]) { const [d0, t0] = CURVE[i - 1], [d1, t1] = CURVE[i]; b = t0 + (t1 - t0) * (dy - d0) / (d1 - d0); break; }
  return b + 5 * Math.cos((hour - 15) / 12 * Math.PI) + WX[s.weather | 0];
}

// Vent dominant du jour : direction stable sur trois jours, tourne d'un cran au plus ; force 0 (calme) à 3 (tempête). Objet partagé.
export function windOf(s) {
  const h = hash2D((s.day / 3) | 0, 0x77d, s.seed) >>> 0, t = hash2D(s.day, 0x51f, s.seed) >>> 0, wx = s.weather | 0;
  const dir = (h + (t % 3) - 1) & 7, f = wx === 3 ? 3 : wx === 2 || wx === 4 ? 2 : wx === 1 ? 0 : 1 + ((t >>> 8) & 1) * (s.season === 1 ? 1 : 0);
  WIND.dir = dir; WIND.dx = DIR[dir][0]; WIND.dy = DIR[dir][1]; WIND.f = f; WIND.fr = WIND_FR[(dir + 4) & 7]; // fr : d'où il souffle
  return WIND;
}

// Phase de l'an : { k 0..3, fr, toWinter (jours avant l'hiver, 0 pendant), toSpring (jours avant le dégel, 0 hors hiver) }.
export function seasonPhase(s) {
  const dy = (s.day - 1) % YEAR, cl = s.w ? s.w.cl : null, thaw = dy < 3 && s.day > YEAR && cl && (cl.snow > 4 || cl.ice > 4);
  const k = dy >= WINTER ? 2 : thaw ? 3 : dy >= CLIMATE.autumn ? 1 : 0;
  return { k, fr: PHASE_FR[k], toWinter: dy >= WINTER ? 0 : WINTER - dy, toSpring: dy >= WINTER ? YEAR - dy : 0 };
}

// Blancheur du paysage pour le rendu, 0..1 : la glace visible commence quand elle porte un peu (seuil mince), la neige suit son manteau.
export function winterLook(s) { const cl = worldOf(s).cl; return Math.max(cl.ice >= CLIMATE.thin ? Math.min(1, 0.4 + cl.ice * 0.0067) : cl.ice * 0.012, Math.min(1, cl.snow / 60)); }
// Les eaux vives portent-elles de la glace ? (barques au sec, nasses prises ; avant climate.js : toute la saison froide)
export const frozen = (s) => (s.w ? s.w.cl.ice >= CLIMATE.thin : s.season === 1);

// Glace sur la case : 0 eau libre (ou lac / mer : eau profonde, jamais prise), 1 glace mince (peut céder), 2 glace franche.
// La prise est inégale d'une case à l'autre : au début du gel et au redoux, la rivière se traverse par plaques.
export function iceAt(s, x, y, v) {
  if (iceAt.spell && s.frz && iceAt.spell(s, x, y)) return 2; // un pont de gel (spell_out.js)
  const W = s.w; if (!W || !W.cl || W.cl.ice <= 0) return 0;
  if (v === undefined) v = s.cellAt ? s.cellAt(x, y) : 0;
  if ((v & 15) !== 4 || !((v >> 17) & 7)) return 0;
  const hole = s.wt && s.wt.holes.get(x * 4096 + y); if (hole > s.tick) return 0; // trou ouvert par un être passé au travers
  const k = W.cl.ice + (hash2D(x, y, s.seed ^ 0x1ce) & 31) - 16;
  return k >= CLIMATE.solid ? 2 : k >= CLIMATE.thin ? 1 : 0;
}

// Ce que le sol garde d'un passage : 2 neige (traces nettes, pas étouffés), 1 boue (traces), 0 rien.
export function groundHolds(s, x, y, v) {
  if (v === undefined) v = s.cellAt ? s.cellAt(x, y) : 0;
  const surf = v & 15, cl = s.w ? s.w.cl : null;
  if (surf === 4 || surf === 8 || (v >> 23) & 1) return 0;
  if (surf === 7 || (cl && cl.snow >= CLIMATE.snow && surf !== 9)) return 2; // névés toute l'année ; les dalles des places sont balayées
  if (cl && cl.wet < CLIMATE.mud && (surf === 1 || surf === 5 || (surf === 0 && ((v >> 7) & 7) >= 5))) return 1;
  return 0;
}

// Température ressentie sur une case (°C) : air, altitude, vent quand on est à découvert, abri (toit), feux proches.
// heat (optionnel) : apport des foyers et incendies proches, fourni par l'appelant (world_tick.feltTemp).
export function tempAt(s, x, y, heat = 0) {
  const v = s.cellAt ? s.cellAt(x, y) : 0, roof = (v >> 23) & 1 || (v & 15) === 8, cov = (v >> 10) & 3;
  let t = airTemp(s) - ((v >> 12) & 3) * 1.2;
  if (roof) t = Math.max(t + 7, 6); else t -= windOf(s).f * (cov ? 0.5 : 1.3); // le vent mord en terrain nu
  return r1(t + heat);
}

// Une heure de jeu : la glace prend ou fond, la neige tombe ou fond, la boue sèche. Émet 'ice' (st 0/1/2) et 'snow' (on 0/1).
export function stepClimateHour(s) {
  const cl = worldOf(s).cl, t = airTemp(s), wx = s.weather | 0, i0 = cl.ice >= CLIMATE.solid ? 2 : cl.ice >= CLIMATE.thin ? 1 : 0, s0 = cl.snow >= CLIMATE.snow;
  cl.ice = r1(clamp(cl.ice + (t < 0 ? -t * 0.9 : -t * 1.5), 0, 100));
  cl.snow = r1(clamp(cl.snow + (wx === 4 && t < 2 ? 7 : t > 1 ? -t * 0.7 : 0) - (wx === 2 || wx === 3 ? 3 : 0), 0, 100));
  cl.wet = wx === 2 || wx === 3 ? 0 : Math.min(99, (cl.wet | 0) + 1);
  const i1 = cl.ice >= CLIMATE.solid ? 2 : cl.ice >= CLIMATE.thin ? 1 : 0, s1 = cl.snow >= CLIMATE.snow;
  if (i1 !== i0) s.events.push({ t: 'ice', st: i1, was: i0, tick: s.tick });
  if (s1 !== s0) s.events.push({ t: 'snow', on: s1 ? 1 : 0, tick: s.tick });
  if (s.wt && !i1) s.wt.holes.clear();
  return t;
}

// Un jour de jeu : sécheresse (jours sans pluie, attise les incendies), signes avant-coureurs de l'hiver.
export function stepClimateDay(s) {
  const cl = worldOf(s).cl, wx = s.weather | 0, dy = (s.day - 1) % YEAR;
  cl.dry = wx >= 2 ? 0 : Math.min(30, (cl.dry | 0) + 1);
  if (dy === CLIMATE.autumn) s.events.push({ t: 'omen', k: 'autumn', days: WINTER - dy, tick: s.tick }); // les nuits fraîchissent
  else if (dy === WINTER - 2) s.events.push({ t: 'omen', k: 'frost', days: 2, tick: s.tick }); // première gelée blanche
  else if (dy === WINTER) s.events.push({ t: 'omen', k: 'winter', days: 0, tick: s.tick });
  else if (dy === 0 && s.day > 1) s.events.push({ t: 'omen', k: 'thaw', days: 0, tick: s.tick });
  return cl.dry;
}
