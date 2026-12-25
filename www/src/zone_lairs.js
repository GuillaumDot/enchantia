// www/src/zone_lairs.js — Où rôde ce qui menace (pur, 0 DOM/Three/aléa : tout dérive de la graine). Une menace appartient à sa zone :
//   MINZ     : la première zone où l'espèce gîte (loups et brigands dès la Z2, ours dès la Z3, dragon en Z5) ; aucune sur l'île PvP.
//              Au Foyer (Z1), la pègre seule au premier jour ; plus tard, une bande chassée d'ailleurs peut y prendre un repaire désert (foyer.js : EASY).
//              denOk le dit à toute recherche de tanière (wild_home : habitat.openDens et bestRange), wildOk au premier peuplement.
//   zoneNests : les gîtes des espèces de ruines (fiche nest.zone) : le golem devant la porte d'une ruine de la Z4, le butin de la zone
//              d'abord ; le vampire dans une crypte (chapelle, cimetière, caverne) d'où il atteint un bourg ou un troupeau.
//   dragonLair : l'antre du dragon : le plus haut lieu perdu de la Z5, loin des bourgs et des routes.
//   wildSpots : les meilleurs coins sauvages d'une zone, pour y placer meutes, hardes, camps et retraites (zone_threats.js).
import { hash2D } from './state.js';
import { zoneAt, sampleBiome } from './biome.js';
import { checkClearance, getCell } from './grid.js';
import { quiet, settled } from './habitat.js';
import { zoneGraph } from './zone_graph.js';
import { LAIR } from './zone_poles.js';
import { ruinList } from './ruin_past.js';
import { SETTLEMENTS } from './settlement.js';

const O = {}, KEEP = new Map(), RUIN = Object.freeze({ CHAPEL: 2, TOWER: 3, FORT: 6 });
export const MINZ = Object.freeze({ wolf: 2, bandit: 2, bear: 3, ghoul: 2, troll: 3, basilisk: 2, golem: 4, vampire: 4, wyrm: 5 });
const near = Object.freeze({ bear: 2 }); // affamé, l'ours descend jusqu'en Z2 suivre ce qui se mange ; jamais plus bas
const at = (seed, x, y) => (zoneAt.pvp(seed, x, y) ? 0 : +zoneAt(seed, x, y));

// L'espèce sp peut-elle s'établir en (x, y) ? (départ, faim, essaimage)
// denOk.from : zone la plus basse où ce groupe-là consent à aller, posée par denOk.as(s, êtres, recherche) ; 0, celle de l'espèce.
export const denOk = (seed, sp, x, y) => !MINZ[sp] || at(seed, x, y) >= Math.max(denOk.from, (!denOk.fed && near[sp]) || MINZ[sp]);
denOk.from = 0; denOk.fed = false;
denOk.as = (s, ids, fn, fed = false) => { denOk.from = ids.some((i) => s.ext[i] && s.ext[i].alf) ? 5 : 0; denOk.fed = fed; try { return fn(); } finally { denOk.from = 0; denOk.fed = false; } }; // fn cherche un gîte pour ce groupe-là : un alpha ne quitte pas la Frontière, une bête nourrie (fed) sa zone
// … et y naître au premier jour du monde ?
export const wildOk = (seed, sp, x, y) => { const z = at(seed, x, y); return z > 0 && z >= Math.max(denOk.from, MINZ[sp] || 1); };

function clear(s, x, y, r = 6, free = 1) { // la case dégagée la plus proche de (x, y), à r cases au plus ; null sinon
  for (let d = 0; d <= r; d++) for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) {
    if (Math.max(Math.abs(i), Math.abs(j)) !== d || !checkClearance(s.grid, x + i, y + j, free) || (s.blocked && s.blocked(x + i, y + j))) continue;
    return [x + i, y + j];
  }
  return null;
}
const memo = (s, key, make) => { // une liste par graine et par recherche : le pays ne change pas de place
  const c = KEEP.get(key); if (c && c.seed === s.seed) return c.v;
  const was = s.grid.sparse; if (!was) getCell.sparse(s.grid, true); const v = make(); if (!was) getCell.sparse(s.grid, false);
  KEEP.set(key, { seed: s.seed, v }); return v;
};
const homes = (z) => SETTLEMENTS.filter((t) => t.r > 0 && t.zone >= z);
const toTown = (L, x, y) => L.reduce((d, t) => Math.min(d, Math.hypot(t.x - x, t.y - y) - t.r), 1e9);

// Gîtes d'une espèce de ruines, du meilleur au moins bon : [{ x, y, d, v, k, name }]. N : sa fiche nest (zone, crypt).
export function zoneNests(s, k, N, key = '') { // key : une liste à part, pour qui lit le pays nu (under_road.js)
  return memo(s, 'n' + k + key, () => {
    const Z = zoneGraph(s.seed).zones[N.zone - 1], T = homes(N.zone - 1), loot = Z.poles.find((p) => p.k === 3), out = [], sx = s.start ? s.start.x : 0, sy = s.start ? s.start.y : 0;
    const L = ruinList(s.seed).filter((p) => at(s.seed, p.x, p.y) === N.zone).map((p) => ({ x: N.crypt ? p.heart[0] : p.door[0], y: N.crypt ? p.heart[1] : p.door[1], kind: p.kind, name: p.name }));
    if (N.crypt) for (const l of Z.lairs) if (l.kind === LAIR.GRAVE || l.kind === LAIR.CAVE || l.kind === LAIR.HAUNT) L.push({ x: l.x, y: l.y, kind: l.kind === LAIR.GRAVE ? RUIN.CHAPEL : -1, name: l.name });
    for (const p of L) {
      const q = settled(p.x, p.y) ? null : clear(s, Math.round(p.x), Math.round(p.y)); if (!q || at(s.seed, q[0], q[1]) !== N.zone) continue;
      const d = toTown(T, q[0], q[1]), h = (hash2D(q[0], q[1], s.seed ^ 0x6e57) >>> 0) % 100 / 400; if (d < 14) continue;
      let v = h - d / (N.crypt ? 90 : 220); // au plus près des vivants : le vampire en vit, et une ruine gardée est une ruine que l'on convoite
      if (N.crypt) v += p.kind === RUIN.CHAPEL ? 1.2 : p.kind === RUIN.TOWER || p.kind === RUIN.FORT ? 0.4 : 0;
      else v += (loot && Math.hypot(loot.x - p.x, loot.y - p.y) < 14 ? 3 : 0) + (p.kind >= RUIN.TOWER ? 0.5 : p.kind === RUIN.CHAPEL ? 0.3 : 0);
      out.push({ x: q[0], y: q[1], k: 7, d: Math.hypot(q[0] - sx, q[1] - sy), v, name: p.name });
    }
    return out.sort((a, b) => b.v - a.v);
  });
}

// L'antre du dragon : [x, y], le point le plus haut et le plus perdu de la Z5 (null : pas un coin libre).
export function dragonLair(s) {
  return memo(s, 'dragon', () => {
    const T = homes(1), Z = zoneGraph(s.seed).zones[4]; let best = null, bv = -1e9;
    for (const [calm, room] of [[40, 2], [26, 2], [26, 1], [16, 1]]) if (!best) for (const p of [...Z.poles, ...Z.lairs]) for (let t = 0; t < 40; t++) { // une caldeira de roche sillonnée de sentes garde son dragon : à défaut de coin vaste et perdu, le moins mauvais
      const h = hash2D(p.x + t * 31, p.y - t * 17, s.seed ^ 0xd7a6) >>> 0, x = Math.round(p.x) - 60 + (h % 121), y = Math.round(p.y) - 60 + ((h >>> 9) % 121);
      if (at(s.seed, x, y) !== 5 || quiet(x, y) < calm) continue;
      const b = sampleBiome(s.seed, x, y, O); if (b.sea || b.w) continue;
      const v = b.e * 3 - toTown(T, x, y) / 500; if (v <= bv || !checkClearance(s.grid, x, y, room)) continue; // haut, mais à portée d'ailes des troupeaux
      bv = v; best = [x, y];
    }
    return best;
  });
}

// Les coins sauvages de la zone z, du meilleur au moins bon : autour de ses pôles et de ses repaires, à `calm` cases au moins de tout
// passage, à `far` cases au plus d'un pôle. worth(x, y) : ce que vaut le lieu pour qui le cherche (< 0 : refusé).
export function wildSpots(s, z, key, worth, calm = 12, far = 70) {
  return memo(s, 'w' + key + z, () => {
    const out = [], Z = zoneGraph(s.seed).zones[z - 1];
    for (const p of [...Z.poles, ...Z.lairs]) for (let t = 0; t < 26; t++) {
      const h = hash2D(p.x + t * 13, p.y + t * 29, s.seed ^ (0x3a11 + key.length * 97 + key.charCodeAt(0))) >>> 0, x = Math.round(p.x) - far + (h % (2 * far + 1)), y = Math.round(p.y) - far + ((h >>> 9) % (2 * far + 1));
      if (at(s.seed, x, y) !== z || settled(x, y) || quiet(x, y) < calm || !checkClearance(s.grid, x, y, 2) || out.some((o) => Math.hypot(o.x - x, o.y - y) < 12)) continue;
      const v = worth(x, y); if (v >= 0) out.push({ x, y, v });
    }
    return out.sort((a, b) => b.v - a.v);
  });
}
wildSpots.clear = clear;
