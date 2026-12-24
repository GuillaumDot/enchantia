// www/src/habitat.js — Lire le pays (pur, 0 DOM/Three/aléa) : ce qui retient un groupe quelque part, et où il irait s'il devait partir.
// L'herbe et l'eau font la harde, la harde fait la meute, le bétail à portée fait le monstre, la route passante fait la bande, le
// silence fait l'ermite. Rien ici ne modifie le monde : ce sont les mesures dont se servent wild_life (premier peuplement),
// food_chain / wild_fate (chasse, migration), outlaws (cible) et retreats (retraite).
import { sampleBiome } from './biome.js';
import { SETTLEMENTS, ROADS, townCell } from './settlement.js';
import { SITES } from './settle_sites.js';
import { gatherSpots } from './biome_feat.js';
import { checkClearance, getCell } from './grid.js';
import { FAUNA } from './fauna.js';

export const TOWNS = SETTLEMENTS.filter((t) => t.r > 0);
// Par biome (prairie, pinède, forêt profonde, marais, hautes terres, lande, boulaie, tourbière, névés, grève) :
const GRASS = [1, 0.45, 0.5, 0.55, 0.35, 0.8, 0.65, 0.3, 0.12, 0.25]; // pâture des hardes
const FORAGE = [0.5, 0.7, 0.9, 0.6, 0.55, 0.4, 0.7, 0.45, 0.15, 0.35]; // baies, racines, glands, poisson : sangliers et ours
const WILDNESS = [0, 0.3, 0.6, 0.7, 0.8, 0.2, 0.3, 0.9, 1, 0.4]; // ce qui rend un coin difficile d'accès : la retraite de l'ermite
// Curiosités (biome_feat.js) où chaque espèce s'installe : étang 1, clairière 2, pierres 3, chaos 4, bosquet 5, ruine 7, tanière 8.
export const SPOT = Object.freeze({ stag: [1, 2], boar: [1, 5], wolf: [8, 4], bear: [8, 4], wyrm: [4, 8, 7], eel: [1], mage: [3, 7, 5, 4],
  ...Object.fromEntries(Object.keys(FAUNA).map((k) => [k, FAUNA[k].spot])) }); // renard, lynx, chamois, goule (fauna.js)
export const HABITAT = Object.freeze({ apart: 16, pack: 46, town: 12, span: 150 }); // écart entre deux tanières, entre deux meutes, aux lieux habités ; portée d'une recherche

const O = {};
function mean(tab, seed, x, y) { // moyenne sur le lieu et quatre points à 8 cases : un territoire, pas une case
  let v = tab[sampleBiome(seed, x, y, O).b];
  for (const [dx, dy] of [[8, 0], [-8, 0], [0, 8], [0, -8]]) v += tab[sampleBiome(seed, x + dx, y + dy, O).b];
  return v / 5;
}
export const grass = (seed, x, y) => mean(GRASS, seed, x, y);
export const forage = (seed, x, y) => mean(FORAGE, seed, x, y);
export const wildness = (seed, x, y) => mean(WILDNESS, seed, x, y);
// Têtes qu'une pâture nourrit (3 à 7) : la harde ne grossit pas au-delà, la meute non plus sans gibier.
// herdRoom.pasture : ce qui nourrit l'espèce sp en (x, y) : le sous-bois (glands, ronces, pousses) pour le sanglier et le chevreuil, l'herbe pour les autres.
const pasture = (seed, sp, x, y) => (sp === 'boar' || (FAUNA[sp] && FAUNA[sp].wood) ? forage(seed, x, y) : grass(seed, x, y));
export const herdRoom = (seed, sp, x, y) => 3 + Math.round(pasture(seed, sp, x, y) * 4);
herdRoom.pasture = pasture;

// Bourg le plus proche (distance au bord) qui satisfait ok(T) : { T, d } ou null.
export function townNear(x, y, ok, max = 1e9) {
  let T = null, bd = max;
  for (const t of TOWNS) { if (ok && !ok(t)) continue; const d = Math.hypot(t.x - x, t.y - y) - t.r; if (d < bd) { bd = d; T = t; } }
  return T ? { T, d: Math.max(0, bd) } : null;
}
// Case de route la plus proche : { d, x, y, r (index de ROADS) }. only : ne regarder que ces routes.
export function roadNear(x, y, only) {
  const o = { d: 1e9, x, y, r: -1 };
  for (let r = 0; r < ROADS.length; r++) {
    if (only && !only.includes(r)) continue;
    const c = ROADS[r].cells;
    for (let j = 0; j < c.length; j += 2) { const d = Math.max(Math.abs(c[j] - x), Math.abs(c[j + 1] - y)); if (d < o.d) { o.d = d; o.x = c[j]; o.y = c[j + 1]; o.r = r; } }
  }
  return o;
}
// Le calme d'un lieu, en cases : distance au plus proche de ce qui fait du bruit (bourg, lieu-dit, route).
export function quiet(x, y) {
  let d = roadNear(x, y).d;
  for (const t of TOWNS) d = Math.min(d, Math.hypot(t.x - x, t.y - y) - t.r);
  for (const t of SITES) d = Math.min(d, Math.hypot(t.x - x, t.y - y) - t.r);
  return Math.max(0, Math.round(d));
}
// Un lieu habité (bourg, lieu-dit) à moins de `pad` cases de son bord ?
export function settled(x, y, pad = HABITAT.town) {
  if (townCell(x, y)) return true;
  for (const t of SETTLEMENTS) if (Math.hypot(t.x - x, t.y - y) < t.r + pad) return true;
  for (const t of SITES) if (Math.hypot(t.x - x, t.y - y) < t.r + pad) return true;
  return false;
}

// Emplacements libres pour une tanière de l'espèce sp autour de (cx, cy), du plus proche au plus lointain : curiosité du pays qui
// convient à l'espèce, hors des lieux habités, à l'écart des tanières déjà prises (taken : [[x, y], …]), sol dégagé. rim : le gîte
// au pied d'un chaos ou d'un cercle de pierres (leur cœur est bloqué), pour le chamois et le lynx ; rim 2 : au pied des murs d'une ruine aussi, pour la goule.
export function openDens(s, sp, cx, cy, R = HABITAT.span, taken = [], apart = HABITAT.apart, rim = false) {
  const out = [], was = s.grid.sparse;
  if (!was) getCell.sparse(s.grid, true); // lecture clairsemée : on ne génère pas de chunk pour lire trois cases au loin
  for (const f of gatherSpots(s.seed, cx, cy, R, SPOT[sp] || SPOT.wolf)) {
    const e = f.k === 1 ? f.r : rim && (f.k === 3 || f.k === 4 || (rim === 2 && f.k === 7)) ? Math.ceil(f.r) + 2 : 0; // étang : sur la berge
    for (const [ox, oy] of [[e, 0], [-e, 0], [0, e], [0, -e]]) {
      const x = f.x + ox, y = f.y + oy;
      if (settled(x, y) || taken.some((q) => Math.hypot(q[0] - x, q[1] - y) < apart) || !checkClearance(s.grid, x, y, 2)) continue;
      if (openDens.ok && !openDens.ok(s, sp, x, y)) continue; // une bête ne s'établit que là où elle boit (wild_home.js)
      out.push({ x, y, k: f.k, d: Math.hypot(x - cx, y - cy) }); break;
    }
  }
  if (!was) getCell.sparse(s.grid, false);
  return out;
}

const WILD_PREY = { stag: 1, boar: 1, ...Object.fromEntries(Object.keys(FAUNA).filter((k) => FAUNA[k].game).map((k) => [k, 1])) }, BIG = { cow: 1, pig: 1, sheep: 1, goat: 1, horse: 1 };
// Gibier (hardes et compagnies sauvages) à moins de R cases : { n têtes, list: [groupes, du plus proche au plus lointain] }.
export function gameNear(I, x, y, R, skip = -1) {
  const list = []; let n = 0;
  for (const g of I.G.values()) {
    if (g.hum || !WILD_PREY[g.sp] || g.id === skip) continue;
    const d = Math.hypot(g.x - x, g.y - y); if (d > R) continue;
    list.push(g); g.dd = d; n += g.n;
  }
  return { n, list: list.sort((a, b) => a.dd - b.dd) };
}
// Troupeaux des fermes à moins de R cases (big : gros bétail seulement, la proie d'un monstre), du plus proche au plus lointain.
export function stockNear(I, x, y, R, big = false) {
  const list = [];
  for (const g of I.G.values()) {
    if (g.farm === undefined || (big && !BIG[g.sp])) continue;
    const d = Math.hypot(g.x - x, g.y - y); if (d <= R) { g.dd = d; list.push(g); }
  }
  return list.sort((a, b) => a.dd - b.dd);
}
// Tanières des groupes d'une nature donnée (fiches du registre R) : [[x, y], …] — pour tenir les meutes à distance les unes des autres.
export function densOf(I, R, kinds, skip = -1) {
  const out = [];
  for (const g of I.G.values()) { const r = R[g.id]; if (r && kinds.includes(r.k) && g.id !== skip) out.push([g.x, g.y]); }
  return out;
}

// Le meilleur territoire libre pour un prédateur sp parti de (cx, cy) : la tanière d'où l'on atteint le plus de gibier (à `reach`
// cases), loin des autres meutes ; null si le pays n'a plus de place. min : gibier minimal pour que ça vaille le voyage.
export function bestRange(s, I, R, sp, cx, cy, reach, min = 3, skip = -1) {
  const packs = densOf(I, R, ['pack', 'apex'], skip), all = [...I.G.values()].map((g) => [g.x, g.y]), cand = openDens(s, sp, cx, cy, HABITAT.span, all);
  for (const g of gameNear(I, cx, cy, HABITAT.span, skip).list) { const c = beside(s, g.x, g.y, [24, 34], all); if (c && (!bestRange.ok || bestRange.ok(s, sp, c.x, c.y))) { c.d = Math.hypot(c.x - cx, c.y - cy); cand.push(c); } } // suivre les hardes elles-mêmes, là où l'on boit
  let best = null, bv = 0;
  for (const c of cand) {
    if (packs.some((q) => Math.hypot(q[0] - c.x, q[1] - c.y) < HABITAT.pack)) continue;
    const g = gameNear(I, c.x, c.y, reach, skip).n, v = g - c.d / 60; // à gibier égal, le plus proche
    if (g >= min && v > bv) { bv = v; best = c; }
  }
  return best;
}
// Une case libre, hors des lieux habités, à l'une des distances `rs` de (x, y) : la lisière d'où l'on guette une harde ou un pâturage.
export function beside(s, x, y, rs, taken = [], apart = HABITAT.apart, fit = null) { // fit(x, y) : une condition de plus, par exemple rester dans son pays
  const was = s.grid.sparse; let out = null;
  if (!was) getCell.sparse(s.grid, true);
  for (const r of rs) { for (let k = 0; k < 8 && !out; k++) {
    const a = k * Math.PI / 4, cx = Math.round(x + Math.cos(a) * r), cy = Math.round(y + Math.sin(a) * r);
    if (!settled(cx, cy) && (!fit || fit(cx, cy)) && !taken.some((q) => Math.hypot(q[0] - cx, q[1] - cy) < apart) && checkClearance(s.grid, cx, cy, 2)) out = { x: cx, y: cy, k: 0 };
  } if (out) break; }
  if (!was) getCell.sparse(s.grid, false);
  return out;
}
