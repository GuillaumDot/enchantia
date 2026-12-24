// www/src/mine_sites.js — Où sont les vieilles mines (pur ; aléa = graine). On ne creuse pas n'importe où : il faut un versant qui monte devant
// soi, au sec, là où la roche affleure. Deux pays s'y prêtent : le flanc des vallées, que la rivière a ouvert (charbon, cuivre, fer), et les monts
// (fer, argent, or, astracier au bout du monde). Ces mines-là, d'anciens les ont ouvertes puis laissées : loin des bourgs et des routes, elles
// attendent. Les mines où l'on travaille encore sont celles de settle_coron.MINES ; celles qu'on ouvre en jeu, mine_found.js. Rien n'est posé
// dans les bourgs ni les lieux : aucune maison, porte ni route ne bouge.
//   wildMines()            { key, name, x, y, cave, in: [dx, dy] vers la roche, ore, side: 'val' | 'mont', zone, wild: 1, town: -1, site: -1 }
//   mineGround(M)          case -> 1 fermée par la bouche, 2 devant de la mine, 3 roche qui affleure (Map) ; lu par grid.js
import { hash2D } from './state.js';
import { sampleBiome, BIOME } from './biome.js';
import { townCell, SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { MINES } from './settle_coron.js';
import { OUTER } from './settle_strait.js';
import { featAt } from './biome_feat.js';
import { hf } from './settle_grid.js';
import { footDiscs, cellShut } from './foot.js'; import { mineOre } from './zone_res.js';

export const MSITE = Object.freeze({ step: 15, span: 300, val: 5, mont: 5, gap: 58, far: 46, rise: 1.6 }); // maille des sondes, demi-étendue, combien par pays, écarts (cases), montée voulue (m sur 16 m)
const D4 = [[1, 0], [0, 1], [-1, 0], [0, -1]], S = {}, KEY = (x, y) => (((x & 0xffff) << 16) | (y & 0xffff)) >>> 0;
const NAMES = { val: ['Vieille Fosse', 'Puits aux Corneilles', 'Fosse Noire', 'Galerie des Eaux', 'Trou du Sonneur', 'Mine aux Loutres', 'Fosse Sainte-Barbe'], mont: ['Mine des Nains', 'Galerie du Pic', 'Mine Perdue', 'Trou de l\'Ours', 'Mine du Vent', 'Galerie des Rois', 'Mine Haute'] };

const high = (seed, x, y) => { const g = sampleBiome.elev(seed, x, y), p = Math.max(0, g.lo - 0.6); return 15 * g.lo + 34 * p * p; }; // grandes formes du pays (relief.js, sans ses ondulations)
// Le versant qui monte devant (x, y) : { dx, dy, up } (m sur 8 cases), ou null.
export function slopeSide(seed, x, y, need = MSITE.rise) {
  const h = high(seed, x, y); let b = null;
  for (const [dx, dy] of D4) { const up = high(seed, x + dx * 8, y + dy * 8) - h; if (up >= need && (!b || up > b.up) && high(seed, x - dx * 5, y - dy * 5) - h < 0.6) b = { dx, dy, up }; }
  return b;
}
const quiet = (x, y, R) => { for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (townCell(x + dx, y + dy)) return false; return true; };
// (x, y) convient-elle à une bouche de mine ? Au sec, hors des bourgs, des lieux, des routes et des curiosités. Rend le versant, ou null.
export function mineSpot(seed, x, y, need) {
  const b = sampleBiome(seed, x, y, S); if (b.c > 0 || b.rv || b.e < 0.24 || b.w > 0.5 || b.z > 5 || b.sea > 0 || b.b === BIOME.BOG || b.b === BIOME.MARSH || b.b === BIOME.SHORE) return null;
  const zone = b.z, mont = b.b === BIOME.HIGHLAND || b.b === BIOME.ALPINE || b.e > 0.66, sd = slopeSide(seed, x, y, need); if (!sd) return null;
  const front = sampleBiome.elev(seed, x - sd.dx * 3, y - sd.dy * 3); if (front.rv || front.e < 0.22) return null;
  if (!quiet(x, y, 5)) return null; for (const [dx, dy] of [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4], [3, 3], [-3, 3], [3, -3], [-3, -3]]) if (featAt(seed, x + dx, y + dy)) return null;
  sd.side = mont ? 'mont' : 'val'; sd.zone = zone; return sd;
}

// Le minerai du pays, pour une bouche ouverte en (x, y) sur le versant side, région zone.
mineSpot.ore = (seed, x, y, side, zone) => mineOre(zone, side, hash2D(x, y, seed ^ 0x4e11) >>> 0); // la table de la zone (zone_res.js)

let LIST = null;
export function wildMines() {
  if (LIST) return LIST; const seed = hf.seed >>> 0, L = [], WILD = [], { step, span } = MSITE;
  for (let gy = -span; gy <= span; gy += step) for (let gx = -span; gx <= span; gx += step) {
    const h = hash2D(gx, gy, seed ^ 0x6d1e) >>> 0, x = gx + (h % step) - (step >> 1), y = gy + ((h >>> 8) % step) - (step >> 1); if (Math.hypot(x, y) > span) continue;
    if (SETTLEMENTS.some((t) => Math.hypot(t.x - x, t.y - y) < (t.r || 6) + 18) || SITES.some((t) => Math.hypot(t.x - x, t.y - y) < (t.wide || t.r) + 13) || MINES.some((m) => Math.hypot(m.x - x, m.y - y) < MSITE.far)) continue;
    const sd = mineSpot(seed, x, y); if (sd) L.push({ x, y, sd, v: Math.min(sd.up, 6) + ((h >>> 16) % 100) / 25 });
  }
  for (const t of OUTER.places) if (t.crypt) { const [x, y, dx, dy] = t.crypt; WILD.push({ key: 'crypte', name: t.name, x, y, cave: [x, y], in: [dx, dy], ore: mineSpot.ore(seed, x, y, 'mont', t.zone), side: 'mont', zone: t.zone, wild: 1, town: -1, site: -1 }); } // les Catacombes Royales : on y descend comme dans une vieille mine
  L.sort((a, b) => b.v - a.v || a.x - b.x || a.y - b.y); const n = { val: 0, mont: 0 }, near = { val: 0, mont: 0 };
  for (const pass of [0, 1, 2, 3]) for (const c of L) { // d'abord deux de chaque pays à portée d'un voyageur (régions 1 à 3), puis les autres ; un pays sans monts ou noyé (zone_canon.js) : plus serrées, puis de l'autre pays
    const k = c.sd.side; if (n.val + n.mont >= MSITE.val + MSITE.mont) break;
    if ((pass < 3 && n[k] >= MSITE[k]) || (!pass && (c.sd.zone > 3 || near[k] >= 2)) || WILD.some((m) => Math.hypot(m.x - c.x, m.y - c.y) < MSITE.gap * (pass < 2 ? 1 : 0.7))) continue;
    const h = hash2D(c.x, c.y, seed ^ 0x4e11) >>> 0, z = c.sd.zone; near[k]++; n[k]++;
    WILD.push({ key: `w${c.x}_${c.y}`, name: NAMES[k][(h + n[k]) % NAMES[k].length], x: c.x, y: c.y, cave: [c.x, c.y], in: [c.sd.dx, c.sd.dy], ore: mineSpot.ore(seed, c.x, c.y, k, z), side: k, zone: z, wild: 1, town: -1, site: -1 });
  }
  const seen = new Set(); for (const m of WILD) if (m.key !== 'crypte') { const P = NAMES[m.side]; for (let j = 0; seen.has(m.name) && j < 9; j++) m.name = P[(P.indexOf(m.name) + 1) % P.length]; seen.add(m.name); }
  return (LIST = WILD);
}

// Le sol qu'une bouche de mine façonne : le modèle ferme ses cases, le devant est battu, la roche affleure derrière.
export function mineGround(m, out = new Map()) {
  const [cx, cy] = m.cave, [ix, iy] = m.in, rot = Math.atan2(-ix, -iy), D = footDiscs.any('cave_entrance', cx, cy, rot, 1, 1);
  for (let a = -4; a <= 5; a++) for (let b = -4; b <= 4; b++) {
    const x = cx + ix * a - iy * b, y = cy + iy * a + ix * b, shut = Math.abs(a) < 3 && Math.abs(b) < 3 && !(a < 0) && cellShut.close(D, x, y);
    const c = shut ? 1 : a < 0 ? (Math.abs(b) <= 1 + (a > -3 ? 1 : 0) ? 2 : 0) : Math.hypot(a - 1, b) < 4.4 ? 3 : 0; if (c) out.set(KEY(x, y), c);
  }
  return out;
}
wildMines.seed = () => hf.seed >>> 0;
let GROUND = null;
mineGround.key = KEY;
mineGround.wild = () => { if (!GROUND) { GROUND = new Map(); for (const m of wildMines()) mineGround(m, GROUND); } return GROUND; }; // toutes les vieilles mines de ce monde
