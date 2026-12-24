// www/src/biome_feat.js — Curiosités naturelles (pur, zéro Three/DOM, tout dérive de la graine) : ce qu'on croise entre deux bourgs.
// Une curiosité au plus par maille de 36 cases, choisie selon le biome de son centre : étang (point d'eau des hardes), clairière
// fleurie, cercle de pierres levées, chaos rocheux (filons), bosquet ancien aux chênes géants, bois brûlé, ruines, tanière de roche.
// grid.genCell en tire le sol et les obstacles, gfx_flora la végétation, gfx_feat les décors, wild_life les lieux de rassemblement.
import { hash2D } from './state.js';
import { sampleBiome, BIOME as B } from './biome.js';
import { townCell } from './settlement.js';
import { ruinCode, ruinProps } from './ruin_plan.js';
import { fleuveAt } from './fleuve.js';

export const FEAT = Object.freeze({ NONE: 0, POND: 1, GLADE: 2, STONES: 3, CHAOS: 4, GROVE: 5, BURN: 6, RUIN: 7, DEN: 8 });
export const FEAT_FR = Object.freeze(['', 'Étang', 'Clairière fleurie', 'Cercle de pierres', 'Chaos rocheux', 'Bosquet ancien', 'Bois brûlé', 'Ruines', 'Tanière']);
// Effet sur une case (featCode) : eau, herbe dégagée, berge à roseaux, rocher bloquant, roche, arbre forcé, cendre, mur de ruine, dalle
export const FC = Object.freeze({ NONE: 0, WATER: 1, CLEAR: 2, SHORE: 3, BLOCK: 4, ROCK: 5, TREE: 6, ASH: 7, WALL: 8, FLOOR: 9 });
const F = FEAT, M = 36, PAD = 8;
const RAD = [0, 6, 5, 4, 5, 5, 6, 4, 3]; // rayon de base (cases), + 0..1 selon le tirage
const BY = { // curiosités possibles par biome (tirage uniforme) ; ruines : partout, plus fréquentes loin du centre du monde
  [B.MEADOW]: [F.POND, F.STONES, F.POND, F.DEN], [B.PINEWOOD]: [F.GLADE, F.BURN, F.DEN, F.CHAOS, F.POND], [B.DEEPWOOD]: [F.GROVE, F.GLADE, F.GROVE, F.DEN],
  [B.MARSH]: [F.STONES, F.GROVE], [B.HIGHLAND]: [F.CHAOS, F.DEN, F.STONES, F.CHAOS], [B.HEATH]: [F.STONES, F.BURN, F.POND, F.CHAOS],
  [B.BIRCH]: [F.GLADE, F.POND, F.GROVE, F.GLADE], [B.BOG]: [F.STONES], [B.ALPINE]: [F.CHAOS, F.DEN], [B.SHORE]: []
};
const WILD = Object.fromEntries(Object.entries(BY).map(([b, l]) => [b, l.filter((k) => k !== F.STONES)])); // île PvP : sept fûts de colonne en cercle sont l'œuvre d'hommes
const S = {}, FV = {}, cache = new Map();
let cseed = -1;

function make(seed, gx, gy) {
  const h = hash2D(gx, gy, seed ^ 0xfea7) >>> 0;
  if ((h & 0xff) > 168) return null; // ~2 mailles sur 3 portent une curiosité
  const x = gx * M + PAD + ((h >>> 8) % (M - PAD * 2)), y = gy * M + PAD + ((h >>> 14) % (M - PAD * 2));
  const b = sampleBiome(seed, x, y, S); if (b.c > 0 || b.rv || b.e < 0.21 || b.s > 0.7) return null; // ni lieu habité, ni eau, ni falaise
  const list = (b.pv ? WILD : BY)[b.b] || [], ruin = !b.pv && ((h >>> 20) & 15) < b.z && b.b !== B.ALPINE; // île PvP : personne n'y a vécu, ni ruine ni pierres dressées
  const k = ruin ? F.RUIN : list.length ? list[(h >>> 24) % list.length] : 0; if (!k) return null;
  const r = RAD[k] + ((h >>> 28) & 1); if (fleuveAt(seed, x, y, FV).d < FV.w + r + 1) return null; // le Fleuve commun ne passe pas au travers
  for (let dy = -r - 2; dy <= r + 2; dy++) for (let dx = -r - 2; dx <= r + 2; dx++) if (townCell(x + dx, y + dy)) return null; // jamais sur une route, un champ ou un sentier
  return Object.freeze({ k, x, y, r, h, id: (gx + 64) * 128 + gy + 64, bio: b.b, z: b.z, pv: b.pv, rot: ((h >>> 4) & 3) * Math.PI / 2 });
}

function cellF(seed, gx, gy) {
  if (seed !== cseed) { cache.clear(); cseed = seed; }
  const k = (gx + 64) * 128 + gy + 64; let f = cache.get(k);
  if (f === undefined) { f = make(seed, gx, gy); cache.set(k, f); }
  return f;
}

// Curiosité couvrant la case (x, y), ou null. featAt.d = distance au centre / rayon (0 coeur, 1 bord).
export function featAt(seed, x, y) {
  const f = cellF(seed >>> 0, Math.floor(x / M), Math.floor(y / M)); if (!f) return null;
  const d = Math.hypot(x - f.x, y - f.y) / f.r; if (d > 1.12) return null;
  featAt.d = d; return f;
}
featAt.d = 0;

export function featsIn(seed, x0, y0, x1, y1, out = []) { // toutes les curiosités dont le centre tombe dans le rectangle
  out.length = 0;
  for (let gy = Math.floor(y0 / M); gy <= Math.floor(y1 / M); gy++) for (let gx = Math.floor(x0 / M); gx <= Math.floor(x1 / M); gx++) {
    const f = cellF(seed >>> 0, gx, gy); if (f && f.x >= x0 && f.x <= x1 && f.y >= y0 && f.y <= y1) out.push(f);
  }
  return out;
}

const hx = (x, y, k) => (hash2D(x, y, k) >>> 0) / 4294967296;
function ringHit(f, x, y, n, rr) { // la case porte-t-elle une des n pierres du cercle de rayon rr ?
  for (let i = 0; i < n; i++) { const a = f.rot + i * 6.2832 / n; if (Math.round(f.x + Math.cos(a) * rr) === x && Math.round(f.y + Math.sin(a) * rr) === y) return true; }
  return false;
}

// Effet de la curiosité f sur la case (x, y) à la distance relative d : code FC lu par grid.genCell et gfx_flora.
export function featCode(f, x, y, d) {
  const u = hx(x, y, f.h), dx = x - f.x, dy = y - f.y;
  switch (f.k) {
    case F.POND: { // étang ovale aux rives découpées (anses, presqu'îles), pas un disque
      const a = Math.atan2(dy, dx), c = Math.cos(f.rot), sn = Math.sin(f.rot), q = Math.hypot(dx * c + dy * sn, (dy * c - dx * sn) * 1.3) / f.r;
      const e = q - Math.sin(3 * a + (f.h & 7)) * 0.09 - Math.sin(5 * a + ((f.h >>> 3) & 7)) * 0.05 - Math.sin(2 * a + ((f.h >>> 6) & 7)) * 0.06 + (u - 0.5) * 0.08;
      return e < 0.6 ? FC.WATER : e < 0.8 ? FC.SHORE : e < 0.95 ? FC.CLEAR : 0;
    }
    case F.GLADE: return d < 0.95 + (u - 0.5) * 0.2 ? FC.CLEAR : 0;
    case F.STONES: return d > 1 ? 0 : (!dx && !dy) || ringHit(f, x, y, 7, f.r * 0.72) ? FC.BLOCK : FC.CLEAR;
    case F.CHAOS: return d > 1 ? 0 : u < 0.2 * (1.15 - d) + 0.03 ? FC.BLOCK : u < 0.85 - d * 0.4 ? FC.ROCK : 0;
    case F.GROVE: return d > 1.05 ? 0 : d < 0.42 ? FC.CLEAR : d > 0.55 && u < 0.5 ? FC.TREE : 0;
    case F.BURN: return d < 1 + (u - 0.5) * 0.3 ? FC.ASH : 0;
    case F.RUIN: return ruinCode(f, x, y, d); // hameau, ferme, chapelle, tour, domaine ou mine tombés (ruin_plan.js)
    case F.DEN: { // fer à cheval de rochers ouvert d'un côté, sol de terre battue
      if (d > 1) return 0; const a = Math.atan2(dy, dx) - f.rot, open = Math.abs(((a + Math.PI * 5) % (Math.PI * 2)) - Math.PI) < 0.75;
      return d > 0.5 && d < 0.95 && !open ? FC.BLOCK : d < 0.5 ? FC.FLOOR : FC.CLEAR;
    }
    default: return 0;
  }
}

// Décors posés par gfx_feat (clé de modèle, case, rotation, échelle) : murs de ruine, pierres levées, troncs couchés, ossements…
export function featProps(f, out = []) {
  out.length = 0;
  const P = (k, x, y, rot = 0, sx = 1) => out.push({ k, x, y, rot, sx }), u = (i) => hx(f.x + i, f.y - i, f.h ^ 0x51);
  const ring = (n, rr, fn) => { for (let i = 0; i < n; i++) { const a = f.rot + i * 6.2832 / n + u(i) * 0.5; fn(f.x + Math.cos(a) * rr, f.y + Math.sin(a) * rr, a, i); } };
  if (f.k === F.STONES) { for (let i = 0; i < 7; i++) { const a = f.rot + i * 6.2832 / 7; P('pillar_broken', Math.round(f.x + Math.cos(a) * f.r * 0.72), Math.round(f.y + Math.sin(a) * f.r * 0.72), -a, 1.15 + u(i) * 0.5); } P('rubble_pile', f.x, f.y, u(9) * 6, 0.8); }
  else if (f.k === F.GLADE) { P('log_fallen_01', f.x + 1, f.y - 1, u(1) * 6); ring(3, f.r * 0.6, (x, y, a) => P('mushroom_cluster_01', x, y, a)); }
  else if (f.k === F.GROVE) { ring(4, f.r * 0.3, (x, y, a) => P('mushroom_cluster_01', x, y, a, 1.3)); if (f.h & 0x100 && !f.pv) P('shrine_z1', f.x, f.y, f.rot); } // ni oratoire ni barque sur l'île PvP
  else if (f.k === F.BURN) ring(4, f.r * 0.55, (x, y, a, i) => P(i & 1 ? 'log_fallen_01' : 'stump_01', x, y, a * 3));
  else if (f.k === F.POND) { P('log_fallen_01', f.x + Math.cos(f.rot) * f.r * 0.8, f.y + Math.sin(f.rot) * f.r * 0.8, f.rot + 1.2); if (f.h & 0x100 && !f.pv) P('boat_row', f.x - Math.cos(f.rot) * f.r * 0.45, f.y - Math.sin(f.rot) * f.r * 0.45, f.rot); }
  else if (f.k === F.DEN) { P('corpse_stage3', f.x + 0.4, f.y - 0.3, u(2) * 6); P('rubble_pile', f.x - Math.cos(f.rot) * 1.2, f.y - Math.sin(f.rot) * 1.2, u(3) * 6, 0.5); }
  else if (f.k === F.RUIN) ruinProps(f, P);
  return out;
}

// Lieux de rassemblement des bêtes autour de (x, y) : étangs et clairières (hardes), tanières et chaos (prédateurs).
export function gatherSpots(seed, x, y, R, kinds, out = []) {
  return featsIn(seed, x - R, y - R, x + R, y + R, out).filter((f) => kinds.includes(f.k)).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
}
