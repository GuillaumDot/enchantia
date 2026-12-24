// www/src/zone_res.js — Ce que chaque zone donne, case par case (pur ; aléa = graine et case). Une carrière a son filon à elle (settle_quarry.js). Les listes de zone_canon.ZONES[].res y deviennent
// vraies : un filon, une roche, une berge, un buisson et un arbre rendent ce que leur zone et sa variante portent, au jour comme au fond.
//   veinOf(seed, x, y)      le filon d'une case ORE : { k, key, n, mesh, … } (zone_goods.VEIN) ; lu par ecology.mineAction ET gfx_build.syncOres
//   rockOf(seed, x, y)      [objet, combien] d'une roche cassée : calcaire (Z1), pierre, silex (Z3), cristal (Z4), basalte (Z5)
//   bankAt(s, x, y)         argile de cette berge (0 : aucune) ; clayAct la prend (interact_env, par survival.useEnv.more)
//   pickOf(seed, x, y, h, base)  la cueillette d'un buisson : le lin et l'argile du Foyer, les plantes rares des Marches
//   woodOf(seed, x, y)      planches en plus ou en moins à l'abattage : grands bois, terres brûlées
//   mineOre(seed, z, side, h), sideOre(U, h, deep)   le minerai d'une mine, et ce qui s'y mêle : même table que les filons du jour
//   gemAt / shelfOf / makeOf  ce que l'étal et la part du mineur d'un bourg portent, selon sa zone
// Zones 1 et 2 : cuivre, charbon, fer, donc un départ jouable. Île PvP : l'anneau n donne ce que donne la zone n.
import { hash2D } from './state.js';
import { zoneAt } from './biome.js';
import { variantOf } from './zone_canon.js';
import { getCell } from './grid.js';
import { VEIN } from './zone_goods.js';
import { quarryAt } from './settle_quarry.js';

const fz = Object.freeze, z0 = (seed, x, y) => zoneAt(seed, x, y) || 1;
// Poids des filons par zone, puis retouche par variante (zone_canon : vallée, colline, port ; pins, bocage, coteaux ; marais, gorges, vieille
// forêt ; citadelle, mines, catacombes ; caldeira, glacier, terres foudroyées).
export const LODE = fz([null,
  { coal: 34, copper: 33, iron: 33 }, { copper: 40, coal: 38, iron: 22 }, { iron: 44, sulfur: 24, flint: 24, coal: 8 },
  { iron: 28, coke: 26, silver: 20, gold: 12, crystal: 14 }, { starsteel: 38, orichalc: 14, iron: 14, gold: 12, sulfur: 12, crystal: 10 }].map((o) => fz(o)));
const TWIST = fz([null, [{}, { iron: 10 }, { copper: 10 }], [{ coal: 14 }, {}, { copper: 14, iron: 8 }], [{ iron: 16 }, { flint: 20, sulfur: 10 }, { flint: 8 }],
  [{ crystal: 18, silver: 6 }, { coke: 16, gold: 10 }, { silver: 18 }], [{ sulfur: 22, orichalc: 6 }, { crystal: 22 }, { starsteel: 18 }]]);
const LC = new Map();
function lode(seed, z) { // [filon, borne cumulée] de la zone pour cette graine
  const c = (seed >>> 0) * 8 + z; let L = LC.get(c); if (L) return L;
  const o = { ...LODE[z] }, w = TWIST[z][variantOf(seed >>> 0, z)]; for (const k in w) o[k] += w[k];
  let t = 0; L = Object.keys(o).map((k) => [k, (t += o[k])]); L.sum = t; if (LC.size > 64) LC.clear(); LC.set(c, L); return L;
}
const draw = (L, h) => { const v = h % L.sum; for (const [k, b] of L) if (v < b) return k; return L[0][0]; };
const deck = Object.fromEntries(Object.keys(VEIN).map((k) => [k, fz({ k, ...VEIN[k] })]));

export function veinOf(seed, x, y) { const q = quarryAt(seed, x, y); return q && deck[q] ? deck[q] : deck[draw(lode(seed, z0(seed, x, y)), (hash2D(x, y, seed ^ 0x0e) >>> 0) >>> 5)]; }

const ROCK = fz([null, [['limestone', 2, 55], ['stone', 2, 45]], [['stone', 2, 92], ['limestone', 2, 8]], [['stone', 2, 70], ['flint', 2, 30]], [['stone', 2, 94], ['crystal', 1, 6]], [['basalt', 2, 72], ['stone', 2, 28]]]);
export function rockOf(seed, x, y) { let v = (hash2D(x, y, seed ^ 0x0e) >>> 0) % 100; for (const r of ROCK[z0(seed, x, y)]) if ((v -= r[2]) < 0) return r; return ROCK[2][0]; }

// L'argile : les berges d'eau douce du Foyer en portent partout, celles des Terres Basses et des marais par places. Une berge creusée se refait en 6 jours.
export const CLAY = fz({ back: 6, n: 3, tire: 8, share: fz([0, 60, 22, 30, 0, 0]) });
const near4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export function bankAt(s, x, y) {
  if ((getCell(s.grid, x, y) & 15) !== 4 || x < -1024 || zoneAt.sea(s.seed, x, y)) return 0;
  let land = 0; for (const [a, b] of near4) { const c = getCell(s.grid, x + a, y + b) & 15; if (c === 0 || c === 1 || c === 5) land++; } if (!land) return 0;
  if ((hash2D(x, y, s.seed ^ 0xc1a7) >>> 0) % 100 >= CLAY.share[z0(s.seed, x, y)]) return 0;
  const c = s.cut && s.cut[x + ',' + y]; return c && c[2] > s.day ? 0 : CLAY.n;
}
// Prendre l'argile de la berge, à pleines mains. { got } ou null : l'appelant met au sac et dit la phrase.
export function clayAct(s, x, y) { const n = bankAt(s, x, y); if (!n) return null; (s.cut || (s.cut = {}))[x + ',' + y] = ['bank', 0, s.day + CLAY.back]; return { got: n }; }

// La cueillette [objet, combien, herbe] : base est celle du pays (interact_env.GATHER). Les Marches portent les plantes que les potions
// demandent ; ailleurs elles se font rares, et le Foyer donne du lin.
const RARE = fz(['mandrake', 'saffron', 'wolfsbane', 'ember_root', 'nightshade']), COMMON = fz(['yarrow', 'sage', 'moss']);
const OWN = fz([null, null, null, ['mandrake', 'saffron', 'wolfsbane'], null, ['ember_root', 'saffron', 'ember_root']]);
export function pickOf(seed, x, y, h, base) {
  const z = z0(seed, x, y), g = h >>> 3, rare = RARE.includes(base[2]);
  if (z === 1 && g % 4 === 0) return ['flax', 2, COMMON[(g >>> 4) % 3]];
  if (z <= 2) return rare && g % 5 > 1 ? [base[0], base[1], COMMON[(g >>> 4) % 3]] : base;
  if (z === 3) return [base[0] === 'berries' ? 'herb' : base[0], base[1], rare ? base[2] : g % 3 ? OWN[3][variantOf(seed >>> 0, 3)] : RARE[(g >>> 5) % 5]];
  return z === 5 && g % 2 ? [base[0], base[1], OWN[5][variantOf(seed >>> 0, 5)]] : base;
}
pickOf.many = (seed, x, y, herb) => (RARE.includes(herb) && zoneAt(seed, x, y) === 3 ? 2 : 1); // deux brins de la plante rare là où elle est chez elle
const WOOD = fz([0, 0, 1, 0, 0, -1]), WVAR = fz([null, [0, 0, 0], [1, 0, -1], [0, -1, 2], [0, 0, 0], [0, 0, -1]]);
export function woodOf(seed, x, y) { const z = z0(seed, x, y); return WOOD[z] + WVAR[z][variantOf(seed >>> 0, z)]; }

// Au fond : ce qu'une mine porte (trois filons par région et par pays), et ce qui s'y mêle (sideOre). z : la zone de sa bouche.
const MINE = fz([null, { val: ['coal', 'copper', 'iron'], mont: ['copper', 'iron', 'coal'] }, { val: ['coal', 'copper', 'iron'], mont: ['iron', 'copper', 'coal'] },
  { val: ['iron', 'sulfur', 'coal'], mont: ['iron', 'flint', 'sulfur'] }, { val: ['coke', 'iron', 'silver'], mont: ['silver', 'gold', 'crystal'] }, { val: ['iron', 'starsteel', 'gold'], mont: ['starsteel', 'gold', 'orichalc'] }]);
export function mineOre(z, side, h) { return MINE[z >= 1 && z <= 5 ? z : 1][side === 'mont' ? 'mont' : 'val'][h % 7 < 4 ? 0 : h % 7 < 6 ? 1 : 2]; }
const DEEP = fz([null, 'iron', 'silver', 'sulfur', 'gold', 'orichalc']), MIX = fz([null, ['coal', 'copper'], ['coal', 'copper'], ['flint', 'iron'], ['coke', 'iron'], ['iron', 'gold']]);
export function sideOre(own, z, h, deep) { // h 0..99 ; 72 fois sur 100 le filon de la mine
  if (h < 72) return own; const zz = z >= 1 && z <= 5 ? z : 1; if (deep && h > 93) return DEEP[zz]; const [a, b] = MIX[zz]; return own === a ? b : own === b ? a : h < 86 ? a : b;
}
sideOre.deep = (z) => DEEP[z >= 1 && z <= 5 ? z : 1];

// Le bourg vend et partage ce que sa zone donne : l'étal du forgeron et du marchand, la part de nuit du mineur (barter_day.MAKE).
const SHELF = fz([null, { merchant: { flax: 4 } }, { smith: { ore_copper: 3 } }, { merchant: { sulfur: 2, flint: 4 }, smith: { flint: 4 }, herbalist: { mandrake: 1, saffron: 1, wolfsbane: 1 } },
  { smith: { coke: 4, ore_silver: 1 }, merchant: { crystal: 1, coke: 2 } }, { smith: { coke: 2, ore_starsteel: 1 }, merchant: { sulfur: 1 } }]);
export function shelfOf(role, z, base) { const x = SHELF[z] && SHELF[z][role]; return x ? { ...base, ...x } : base; }
const SHARE = fz([null, null, null, ['flint', 2], ['coke', 1], ['sulfur', 1]]);
export function makeOf(tr, z, base, h) { return tr === 'miner' && SHARE[z] && h % 2 ? SHARE[z] : base; }

// Un mot du canon (ZONES[].res) -> l'objet qui le porte au sac.
const CANON = fz({ wood: 'plank', herb: 'mandrake', stone: 'stone', clay: 'clay', flax: 'flax', limestone: 'limestone', basalt: 'basalt' });
veinOf.canon = (res) => CANON[res] || (VEIN[res] ? VEIN[res].key : '');
veinOf.odds = (seed, z) => { const L = lode(seed, z); let p = 0; return Object.fromEntries(L.map(([k, b]) => { const w = (b - p) / L.sum; p = b; return [k, w]; })); }; // part de chaque filon dans la zone
