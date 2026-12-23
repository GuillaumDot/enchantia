// www/src/fauna_niche.js — Gîtes des espèces à fiche nest (fauna.js) : mailles du pays ou curiosités, valeur d'un gîte (pur : 0 DOM/Three/aléa, cœur headless)
// Deux façons de chercher, une seule règle de valeur :
//   nest.mesh : une case par maille du pays (hardes d'aurochs et de tarpans, élans) : l'espèce se répartit sur tout le pays qui lui convient ;
//   sinon     : les curiosités `spot` de la fiche (basilic des pierres, troll des chaos) ; nest.spots : les deux (rats : un vrai trou d'abord).
// Le pays se compte depuis son cœur (heart : entre le départ du héros et la capitale), la distance au départ (nest.d) depuis le départ.
// Un gîte vaut par ce qu'on y mange et boit (wild_water.livable). Qui ne craint pas l'homme s'installe d'abord là où le pays est passant
// (calme entre quiet[0] et quiet[1] cases d'une route ou d'un bourg) : la faune commune se voit en balade ; les monstres, au calme, se cherchent.
// Tout dérive du pays et de la graine : même graine, mêmes gîtes ; la liste d'une espèce est gardée en cache.
import { hash2D } from './state.js';
import { checkClearance, getCell } from './grid.js';
import { sampleBiome } from './biome.js';
import { FAUNA } from './fauna.js';
import { openDens, quiet, settled } from './habitat.js';
import { SETTLEMENTS } from './settlement.js';
import { livable, wetFor } from './wild_water.js';
import { zoneNests, denOk } from './zone_lairs.js';

const O = {}, CACHE = new Map();
const bioOk = (s, F0, x, y) => F0.bio.includes(sampleBiome(s.seed, x, y, O).b);
// Valeur du gîte c pour l'espèce k : le vivre et l'eau, le pays passant pour les bêtes communes, le pays perdu pour les monstres.
function worth(s, k, c, q) {
  const F0 = FAUNA[k], N = F0.nest, seen = q <= N.quiet[1], own = N.top && F0.bio.indexOf(sampleBiome(s.seed, c.x, c.y, O).b) < N.top; // top : les premiers biomes de la fiche sont les siens
  return livable(s, k, c.x, c.y) + (own ? 1.2 : 0) + (N.shy ? Math.min(q, 60) / 40 : seen ? 0.8 : 0) + (c.hole ? 0.6 : 0) - c.d / 300;
}
// Cœur du pays joué : à mi-chemin du départ du héros (sx, sy) et de la capitale.
export const heart = (sx, sy) => { const T = SETTLEMENTS[0]; return T ? [(sx + T.x) >> 1, (sy + T.y) >> 1] : [sx, sy]; };

// Tous les gîtes possibles de l'espèce k autour de (sx, sy), du meilleur au moins bon : [{ x, y, d, v }]. Fixe pour une graine.
export function nestSites(s, k, sx, sy) {
  const key = k + ':' + sx + ':' + sy, c0 = CACHE.get(key); if (c0 && c0.seed === s.seed) return c0.list;
  const F0 = FAUNA[k], N = F0.nest; if (N.zone) return zoneNests(s, k, N); // golem, vampire : les ruines de leur zone, si loin qu'elles soient
  const R = N.R || 230, list = [], [hx, hy] = heart(sx, sy), was = s.grid.sparse; if (!was) getCell.sparse(s.grid, true);
  const keep = (x, y, hole) => { // dans le pays, le biome de l'espèce, loin du départ, hors des lieux habités, assez de calme, de l'eau pour qui boit
    const d = Math.hypot(x - hx, y - hy); if (d > R || Math.hypot(x - sx, y - sy) < N.d || !bioOk(s, F0, x, y) || settled(x, y) || !denOk(s.seed, k, x, y)) return;
    const q = quiet(x, y); if (q < N.quiet[0] || (!F0.dry && !wetFor(s, k, x, y))) return;
    const c = { x, y, k: 0, d, hole }; c.v = worth(s, k, c, q); list.push(c);
  };
  if (N.mesh) {
    const M = N.mesh, j = M - 6, salt = s.seed ^ (0x51e5 + k.length * 977 + k.charCodeAt(0));
    for (let gy = -R; gy <= R; gy += M) for (let gx = -R; gx <= R; gx += M) {
      for (let t = 0; t < 3; t++) { // trois essais par maille : la première case dégagée
        const h = hash2D(gx + t * 7919, gy, salt) >>> 0, x = hx + gx + (h % j) - (j >> 1), y = hy + gy + ((h >>> 8) % j) - (j >> 1);
        if (checkClearance(s.grid, x, y, N.clear ?? 2)) { keep(x, y, 0); break; }
      }
    }
  }
  if (!N.mesh || N.spots) for (const c of openDens(s, k, hx, hy, R, [], 0, !!N.rim)) keep(c.x, c.y, 1);
  if (!was) getCell.sparse(s.grid, false);
  list.sort((a, b) => b.v - a.v || a.d - b.d);
  CACHE.set(key, { seed: s.seed, list });
  return list;
}

// Gîtes libres de l'espèce k : loin des siens (nest.apart) et de toute tanière prise (nest.near, 16 cases ; 10 pour les hardes, qui
// paissent volontiers près d'une autre ; 8 pour le troll : le chevreuil qu'il mange, présent partout, ne lui ferme pas ses rochers). own : [[x, y]] des groupes de l'espèce.
export function nestNiches(s, k, sx, sy, own, taken) {
  const A = FAUNA[k].nest.apart, T = FAUNA[k].nest.near || 16;
  return nestSites(s, k, sx, sy).filter((c) => !own.some((q) => Math.hypot(q[0] - c.x, q[1] - c.y) < A) && !taken.some((q) => Math.hypot(q[0] - c.x, q[1] - c.y) < T)).map((c) => ({ ...c }));
}
nestNiches.clear = () => CACHE.clear();
