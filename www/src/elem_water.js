// www/src/elem_water.js — L'eau sous les pieds (CORE pur, 0 Three/DOM/aléa) : profondeur d'une case, qui y a pied, freinage, sol humide.
// Une seule profondeur, posée sur le lit dessiné (relief.reliefCell) : une berge et un gué se passent à pied, le milieu d'une rivière
// ou d'un lac non ; le chenal du Fleuve commun (fleuve.js, code d'eau 2) n'a aucun gué, seule sa lisière se laisse patauger. Chacun a pied jusqu'à la moitié de son corps : un enfant s'arrête avant un homme, un cheval passe où le chien nage.
// moistureAt(s, x, y) : humidité du sol, nourrie par l'eau proche (flore et champs ; à lire par flora_hydro.hydroAt, qui la retient).
import { MATH_CAPS } from './data_world.js';
import { getCell } from './grid.js';
import { hash2D } from './state.js';
import { sampleBiome, BIOME } from './biome.js';
import { reliefCell } from './relief.js';
import { iceAt } from './climate.js';
import { fleuveAt } from './fleuve.js';
import { FAUNA, FAUNA_KINDS } from './fauna.js';

export const WATER_PHYS = Object.freeze({
  bodyH: 1.7, waistK: 0.5, lakeDeep: 2.4, riverDeep: 1.15, fleuve: 1.6, basin: 1.05, ford: 5, fordMax: 0.8, drag: 0.58, moistR: 5,
  child: [0.4, 0.55, 0.7, 1], // part de la taille adulte, par âge (ageLife)
  beast: { horse: 0.95, cow: 0.85, stag: 0.85, bear: 0.8, deer: 0.65, ghoul: 0.8, bandit: 0.8, boar: 0.5, roe: 0.5, chamois: 0.5, wolf: 0.5, eel: 9, wyrm: 9, small: 0.35, ...Object.fromEntries(FAUNA_KINDS.filter((k) => FAUNA[k].look).map((k) => [k, FAUNA[k].kg[2]])) },
});

const DEEP = -1024, FL = MATH_CAPS.FLAGS, W = WATER_PHYS, WILD = ['wolf', 'boar', 'bear', 'stag'], S = {}, RC = {}, FV = {};
const wet = (g, x, y) => (getCell(g, x, y) & 15) === 4, shore = (g, x, y) => !wet(g, x + 1, y) || !wet(g, x - 1, y) || !wet(g, x, y + 1) || !wet(g, x, y - 1);

// Profondeur d'eau (m) en (x, y), sans tenir compte de la glace ni des ponts : 0 au sec, 0,85 au plus où un adulte a pied.
export function waterDepthAt(s, x, y) {
  if (x < DEEP) return waterDepthAt.under ? waterDepthAt.under(s, x, y) : 0; // sous terre : l'eau des égouts (drain_water.js)
  const g = s && s.grid; if (!g || !wet(g, x, y)) return 0;
  const { rv, e, b } = sampleBiome(s.seed, x, y, S), rc = reliefCell(g, x, y, RC), bed = rc.water > rc.ground ? rc.water - rc.ground : 0.12;
  if (rv === 2 || (e < 0.2 && fleuveAt(s.seed, x, y, FV).d < FV.w)) { // fleuve : profond partout, sauf la case au ras d'une berge quand elle n'est pas sur l'axe (une barrière sans trou, de la source au bout de l'estuaire, où son chenal reste creusé sous la mer)
    const d = fleuveAt(s.seed, x, y, FV).d; return d > 0.75 && shore(g, x, y) ? W.fordMax : W.fleuve + Math.max(0, 1 - d / 5) * 0.8;
  }
  if (rv && e > 0.155) { // rivière : la berge, et les gués (une anse de 16 m sur cinq, tirée de la graine) ; ailleurs le courant est profond (au fond d'un lac ou de la mer, son lit n'a plus de gué)
    const bank = shore(g, x, y);
    return bank || (hash2D(x >> 3, y >> 3, s.seed ^ 0x90e) >>> 0) % W.ford === 0 ? Math.min(W.fordMax, Math.max(0.2, bed + (bank ? 0 : 0.2))) : Math.max(W.riverDeep, bed + 0.75);
  }
  if (e < 0.2) { const t = Math.max(0, Math.min(1, (0.2 - e) / 0.045)); return Math.max(bed, 0.18 + t * t * W.lakeDeep); } // lac, mer : la pente depuis la rive
  return b === BIOME.MARSH || b === BIOME.BOG ? Math.min(W.fordMax, Math.max(0.25, bed)) : Math.max(W.basin, bed + 0.6); // mare de marais ; bief ou bassin
}

// Jusqu'où l'être i a pied (m) : la moitié de sa taille, selon son âge ou son espèce.
export function wadeLimit(s, i) {
  const o = i * 64, f = s.dv.getUint32(o + 32, true), e = s.ext && s.ext[i], B = W.beast;
  if (f & FL.BEAST) return B[(e && e.kind) || WILD[s.dv.getUint8(o + 27) & 3]] || B.small;
  return W.bodyH * W.waistK * W.child[Math.min(3, s.dv.getUint8(o + 63) & 7)];
}

// Profondeur (m) où se tient l'être i : 0 au sec, sur un pont, sur la glace ou en barque.
export function wadeAt(s, i) {
  if (!s || !s.grid || !(i >= 0) || i >= s.npcCount) return 0;
  const o = i * 64, x = s.dv.getInt16(o + 4, true), y = s.dv.getInt16(o + 6, true), v = getCell(s.grid, x, y);
  if (x < DEEP) return waterDepthAt(s, x, y);
  if ((v & 15) !== 4 || ((v >> 10) & 3) === 3 || iceAt(s, x, y, v) || (s.ext && s.ext[i] && s.ext[i].afloat)) return 0;
  return waterDepthAt(s, x, y);
}

// Allure dans l'eau : 1 au sec, 0,42 quand elle monte à mi-corps (input_move.js pour le héros, npc_path.js pour les autres).
export function waterDrag(s, i) {
  const d = wadeAt(s, i); return d > 0.02 ? 1 - W.drag * Math.min(1, d / wadeLimit(s, i)) : 1;
}

// Humidité du sol [0..1] : l'eau à moins de cinq cases, la case elle-même, son biome.
export function moistureAt(s, x, y) {
  const g = s && s.grid; if (!g) return 0.3;
  const v = getCell(g, x, y); if ((v & 15) === 4) return 1;
  let near = 0;
  for (let r = 1; r <= W.moistR && !near; r++) for (let k = -r; k <= r; k++) {
    if (wet(g, x + k, y - r) || wet(g, x + k, y + r) || wet(g, x - r, y + k) || wet(g, x + r, y + k)) { near = 1 - (r - 1) / (W.moistR + 0.5); break; }
  }
  const b = sampleBiome(s.seed, x, y, S), bio = (b.b === BIOME.MARSH || b.b === BIOME.BOG ? 0.25 : 0) + b.m * 0.35;
  return Math.max(0, Math.min(1, Math.max(((v >> 7) & 7) / 7 * 0.55 + bio * 0.45, near * 0.92)));
}
