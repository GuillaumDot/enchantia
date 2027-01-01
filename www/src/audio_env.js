// www/src/audio_env.js — Ce que l'espace fait au son (pur, headless) : le lieu où l'on se tient (pré, forêt, rue, pièce, grande salle,
// ruine, vallée, marais) choisit la réverbération ; un mur entre la source et l'oreille étouffe le son (occlusion) ; le vent porte les
// voix plus loin sous le vent et les mange contre lui (comme dans les grands mondes ouverts : des bribes qui voyagent avec le vent).
// Lecture seule de la grille (getCell) : surface, couvert (2 = arbre), drapeaux (20 = obstacle, 23 = intérieur), hauteur en terrasses.
import { getCell } from './grid.js';
import { sampleBiome, BIOME } from './biome.js';

export const ENVS = Object.freeze(['open', 'forest', 'town', 'room', 'hall', 'ruin', 'valley', 'marsh']);
const B = {}, R = 5; // fenêtre de 11 × 11 cases (22 m) autour de l'auditeur
const solid = (v) => (v >> 20) & 1, inside = (v) => (v >> 23) & 1, cover = (v) => (v >> 10) & 3, surf = (v) => v & 15, high = (v) => (v >> 12) & 3;

// Lieu sonore autour de la case (x, y). out = { env, trees, water, walls, inside, rooms, paved, rough, biome }.
export function envAt(grid, x, y, out = {}) {
  x = Math.round(x); y = Math.round(y);
  let trees = 0, water = 0, walls = 0, rooms = 0, paved = 0, road = 0, lo = 9, hi = -1;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const v = getCell(grid, x + dx, y + dy), c = cover(v), su = surf(v), h = high(v);
    if (c === 2) trees++; else if (solid(v)) walls++;
    if (su === 4) water++; if (su === 9) paved++; else if (su === 2) road++; if (inside(v)) rooms++;
    if (h < lo) lo = h; if (h > hi) hi = h;
  }
  const here = getCell(grid, x, y), bi = grid.seed !== undefined ? sampleBiome(grid.seed, x, y, B).b : 0;
  out.trees = trees; out.water = water; out.walls = walls; out.rooms = rooms; out.paved = paved; out.rough = hi - lo; out.inside = inside(here); out.biome = bi;
  out.env = out.inside ? (rooms > 40 || x < -1024 ? 'hall' : 'room') // une galerie résonne comme une grande salle
    : paved > 30 || (walls > 26 && paved + road > 8) ? 'town' // place dallée, ou rues bordées de maisons
    : walls > 18 ? 'ruin'
    : trees > 30 ? 'forest'
    : out.rough >= 2 || bi === BIOME.ALPINE || bi === BIOME.HIGHLAND && out.rough >= 1 ? 'valley'
    : bi === BIOME.MARSH || bi === BIOME.BOG || water > 30 ? 'marsh'
    : trees > 12 ? 'forest' : walls > 10 ? 'town' : 'open';
  return out;
}

// Occlusion 0..1 entre deux cases (auditeur a, source b) : murs et maisons traversés, arbres un peu, dedans contre dehors beaucoup.
// skip(x, y) : case à ne pas compter (les murs de la pièce où l'on est : hearing.soundPath les compte à part, selon la porte) ; alors seul ce
// qui est haut arrête le son (couvert 3 : maison, rempart, roche), jamais un étal, un tonneau, une clôture.
export function occlusion(grid, ax, ay, bx, by, skip = null) {
  ax = Math.round(ax); ay = Math.round(ay); bx = Math.round(bx); by = Math.round(by);
  const dx = Math.abs(bx - ax), dy = Math.abs(by - ay), sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1, ia = inside(getCell(grid, ax, ay));
  let err = dx - dy, x = ax, y = ay, o = !skip && ia !== inside(getCell(grid, bx, by)) ? 0.5 : 0; // skip : la règle d'ouïe compte elle-même les murs des maisons (hearing.soundPath)
  for (let k = 0; k < 24 && (x !== bx || y !== by); k++) {
    const e2 = err * 2; if (e2 > -dy) { err -= dy; x += sx; } if (e2 < dx) { err += dx; y += sy; }
    if (x === bx && y === by) break; if (skip && skip(x, y)) continue;
    const v = getCell(grid, x, y); o += cover(v) === 2 ? 0.08 : solid(v) && (!skip || cover(v) === 3) ? (inside(v) && ia ? 0.25 : 0.6) : 0;
    if (o >= 1) return 1;
  }
  return Math.min(1, o);
}

// Portage du vent -1..1 : +1 la source est juste au vent de l'auditeur (le vent pousse le son vers lui), -1 contre le vent.
// wind = climate.windOf(s) ({ dx, dy } sens où il souffle, f 0..3) ; positions en mêmes unités (cases ou mètres).
export function windCarry(wind, sx, sy, lx, ly) {
  if (!wind || !wind.f) return 0;
  const vx = lx - sx, vy = ly - sy, d = Math.hypot(vx, vy), wl = Math.hypot(wind.dx, wind.dy) || 1;
  return d < 1e-6 ? 0 : (vx * wind.dx + vy * wind.dy) / (d * wl) * wind.f / 3;
}

// Réverbération de chaque lieu : rt (s, chute de 60 dB), pré-délai (ms), réflexions [ms, gain], amortissement (Hz), envoi.
export const SPACES = Object.freeze({
  open: { rt: 0.35, pre: 8, er: [[23, 0.3], [41, 0.15]], damp: 6000, wet: 0.06 },
  forest: { rt: 1.3, pre: 12, er: [[19, 0.2], [27, 0.2], [38, 0.18], [52, 0.15], [66, 0.12], [83, 0.1]], damp: 3600, wet: 0.17 },
  town: { rt: 1, pre: 10, er: [[17, 0.5], [29, 0.35], [47, 0.3], [71, 0.2], [103, 0.15]], damp: 5000, wet: 0.2 },
  room: { rt: 0.5, pre: 3, er: [[5, 0.6], [9, 0.5], [13, 0.4], [17, 0.3]], damp: 4500, wet: 0.3 },
  hall: { rt: 2.4, pre: 18, er: [[23, 0.4], [37, 0.3], [61, 0.25]], damp: 3500, wet: 0.3 },
  ruin: { rt: 1.8, pre: 15, er: [[31, 0.45], [67, 0.35], [95, 0.2]], damp: 2400, wet: 0.24 },
  valley: { rt: 1.2, pre: 10, er: [[340, 0.32], [610, 0.18], [880, 0.09]], damp: 3000, wet: 0.14 },
  marsh: { rt: 0.7, pre: 10, er: [[29, 0.2]], damp: 4000, wet: 0.1 }
});
