// www/src/level_kind.js — Quels niveaux a un bâtiment, et ce qu'on y trouve (pur) : chaque lieu selon ce qu'il est. L'auberge a ses chambres à louer
// en haut et sa cave à vin ; l'église sa crypte et le logis du clergé ; le château ses appartements et ses cachots ; l'atelier le logis de ses gens ;
// une maison sa chambre, et parfois un cellier. Un bâtiment trop bas pour un étage (cabane, geôle, étuves) n'a que son sous-sol, un appentis rien.
// floorsOf(r) -> [{ k (-1 cave, 1 étage, 2 combles), h plafond (m), look: wood | stone | rock | beam, bars, spec }] ; spec : level_plan.js.
// Meuble : [modèle, usage, place (C coin, B mur, M milieu, R tapis), échelle, sièges autour]. Un seul coffre à butin par maison, au rez-de-chaussée :
// ceux des autres niveaux se rangent et se fouillent comme un placard.
const F = (k, use, at = 'B', sc = 1, n = 0) => [k, use, at, sc, n];
const BED = F('int_bed', 'bed', 'C'), COT = F('int_straw_bed', 'bed', 'C'), CUP = F('int_cupboard', 'store'), TRUNK = F('int_chest', 'store'), BOOKS = F('int_bookshelf', 'store'), RUG = F('int_rug', '', 'R'), CANDLE = F('int_candelabra', '', 'C');
const TABLE = (n) => F('int_table_wood', 'table', 'B', 1, n), LONG = (n) => F('int_table_long', 'table', 'M', 1, n), BENCH = F('int_bench', 'seat'), BARREL = F('prop_barrel', 'store', 'C'), TUN = F('prop_barrel_02', 'store'), CRATE = F('prop_crate', 'store', 'C'), CASE = F('prop_crate_02', 'store', 'C');
const SHELF = F('int_shelf', 'store'), WINE = F('int_wine_rack', 'store'), KEGS = F('int_kegs', 'store'), TOMB = F('int_coffin', 'store'), TOMB_M = F('int_coffin', 'store', 'M'), ARMS = F('int_weapon_rack', 'store'), HAY = F('haystack', 'store', 'C', 0.75), SACKS = F('int_sacks', 'store', 'C'), HEARTH = F('int_hearth', 'hearth'), LECTERN = F('int_lectern', 'store'), WEAVE = F('int_tapestry', '');

const CHAMBER = ['Chambre', [BED, CUP, RUG, TRUNK, BED, CANDLE]], LODGE = ['Chambre à louer', [BED, TRUNK, TABLE(1), RUG, CUP]], LANDING = ['Palier', [TRUNK]], HALLWAY = ['Couloir', [CANDLE, CUP]], ATTIC = ['Grenier', [CRATE, SACKS, TRUNK, BARREL]];
const HOME = { rooms: [CHAMBER, ['Chambre des enfants', [COT, COT, TRUNK]], ATTIC], land: LANDING }, LOFT = { rooms: [['Soupente', [COT, CRATE, SACKS, COT]], ATTIC], land: ['Palier', [SACKS]] };
const CELLAR = { rooms: [['Cellier', [SHELF, BARREL, SACKS, CRATE]], ['Cave', [TUN, CRATE, SHELF]]], land: ['Bas de l\'escalier', [BARREL]] }, OVER = (name, ...more) => ({ rooms: [[name, [BED, TABLE(2), CUP, BED, ...more]], CHAMBER, ATTIC], land: LANDING });
const INN_UP = { rooms: [LODGE, LODGE, LODGE], again: 3, wide: 2.6, land: HALLWAY }, INN_LOW = { rooms: [['Cave à vin', [WINE, KEGS, WINE, TUN, BARREL, WINE]], ['Cellier', [SHELF, SACKS, CRATE, SHELF, BARREL]]], again: 2, wide: 4, land: ['Descente de cave', [BARREL, TUN]] };
const CRYPT = { rooms: [['Crypte', [TOMB_M, TOMB, TOMB, CANDLE, TOMB_M, TOMB, TOMB, CANDLE]], ['Caveau', [TOMB, CANDLE, TOMB, TOMB]], ['Ossuaire', [SHELF, TOMB, SHELF, CANDLE]]], again: 2, wide: 4, long: 1, land: ['Galerie', [CANDLE, CANDLE]] };
const CLERGY = { rooms: [['Bibliothèque', [BOOKS, LECTERN, TABLE(2), BOOKS, BOOKS, RUG]], ['Cellule', [BED, LECTERN, TRUNK]], ['Cellule', [BED, TRUNK, CANDLE]], ['Vestiaire', [CUP, TRUNK, CUP, BENCH]]], again: 2, land: ['Couloir du clergé', [CANDLE, BENCH]] };
const ROYAL = { rooms: [['Chambre royale', [F('int_bed_royal', 'bed', 'B'), HEARTH, BOOKS, TRUNK, RUG, WEAVE, TABLE(2)]], ['Salle du conseil', [LONG(6), BOOKS, CUP, WEAVE, CANDLE, CANDLE]], ['Bibliothèque', [BOOKS, BOOKS, TABLE(2), LECTERN, BOOKS, RUG]], ['Chambre des princes', [BED, BED, TRUNK, RUG, WEAVE]], ['Chambre des pages', [COT, COT, TRUNK, CUP]]], again: 2, wide: 3.2, land: ['Galerie', [WEAVE, BENCH, CANDLE, BENCH]] };
const JAIL = { rooms: [['Cachot', [COT, F('prop_barrel', 'store', 'C', 0.7)]], ['Cachot', [COT]]], again: 2, wide: 2, land: ['Couloir des cachots', [BENCH, F('prop_brazier', '', 'C')]] };
const VAULTS = { rooms: [['Salle du trésor', [TRUNK, TRUNK, SHELF, TRUNK, CANDLE, TRUNK]], ['Armurerie', [ARMS, ARMS, CASE, ARMS, BENCH]], ['Cellier royal', [WINE, KEGS, SACKS, TUN, SHELF]], ['Cachot', [COT, F('prop_barrel', 'store', 'C', 0.7)]]], again: 1, wide: 3.2, land: ['Souterrain', [F('prop_brazier', '', 'C'), F('prop_brazier', '', 'C')]] };
const ARMORY = { rooms: [['Armurerie', [ARMS, ARMS, CASE, BENCH, ARMS]], ['Cellier', [SACKS, BARREL, SHELF, CRATE]]], again: 2, land: ['Bas de l\'escalier', [CASE]] };
const lord = { rooms: [['Chambre du seigneur', [F('int_bed_royal', 'bed', 'B'), HEARTH, TRUNK, RUG, WEAVE, BOOKS]], ['Salle des cartes', [LONG(4), BOOKS, CUP, WEAVE]], ['Chambre des écuyers', [COT, COT, ARMS, TRUNK]]], again: 1, wide: 3, land: ['Galerie', [WEAVE, CANDLE]] };
const dorm = { rooms: [['Dortoir', [COT, COT, TRUNK, COT, COT, TRUNK, COT]], ['Chambre du capitaine', [BED, TABLE(1), CUP, ARMS]]], again: 2, wide: 3.2, land: ['Palier', [ARMS, BENCH]] };
const manor = { rooms: [['Chambre de maître', [BED, HEARTH, CUP, RUG, TRUNK, WEAVE]], ['Cabinet', [TABLE(1), BOOKS, BOOKS, CANDLE]], CHAMBER], again: 1, land: ['Palier', [WEAVE, TRUNK]] }, garret = { rooms: [['Chambre des gens', [COT, COT, TRUNK]], ATTIC], land: ['Palier', [CRATE]] };

const up = (spec, h = 2.6, look = 'wood', k = 1) => ({ k, h, look, spec }), low = (spec, h = 2.4, look = 'stone', bars = 0) => ({ k: -1, h, look, bars, spec });
const KIND = {
  house: [up(HOME, 2.5, 'beam')], cottage: [up(LOFT, 2.3, 'beam')], farm: [up({ rooms: [['Fenil', [HAY, COT, SACKS, CRATE, COT]], ATTIC], land: LANDING }, 2.4, 'beam')], manor: [up(manor, 2.7), up(garret, 2.3, 'beam', 2), low(INN_LOW)],
  tavern: [up(INN_UP), low(INN_LOW, 2.5)], temple: [up(CLERGY, 2.6, 'beam'), low(CRYPT, 2.8)], castle: [up(ROYAL, 3.2, 'stone'), low({ ...VAULTS }, 2.8, 'stone', 1)], keep: [up(lord, 2.8, 'stone'), low(ARMORY, 2.6)],
  barracks: [up(dorm, 2.6), low(ARMORY)], prison: [low(JAIL, 2.4, 'stone', 1)], smithy: [up(OVER('Logis du forgeron'), 2.5, 'beam')], workshop: [up(OVER('Logis des compagnons', COT), 2.5, 'beam')], store: [up(OVER('Logis du marchand'), 2.5, 'beam'), low({ rooms: [['Entrepôt bas', [CASE, CRATE, SHELF, TUN, CASE]]], land: ['Bas de l\'escalier', [CRATE]] })],
  granary: [up({ rooms: [['Plancher à grain', [SACKS, SACKS, COT, SACKS, CRATE]]], land: ['Palier', [SACKS]] }, 2.4, 'beam')], mill: [up({ rooms: [['Chambre du meunier', [BED, SACKS, CUP, COT, SACKS]]], land: ['Palier', [SACKS]] }, 2.4, 'beam')], barn: [up({ rooms: [['Fenil', [HAY, COT, HAY, CRATE]]], land: ['Palier', [SACKS]] }, 2.4, 'beam')],
  stable: [up({ rooms: [['Chambre du palefrenier', [COT, HAY, TRUNK, COT]]], land: ['Palier', [SACKS]] }, 2.3, 'beam')], herbalist: [up(OVER('Logis de l\'herboriste', BOOKS), 2.5, 'beam')], cabin: [low({ rooms: [['Cache à vivres', [SACKS, BARREL, SHELF]]], land: ['Trappe', [CRATE]] }, 2.2, 'rock')],
  black_market: [low({ rooms: [['Cache', [CASE, TRUNK, SHELF, CRATE, CASE]]], land: ['Trappe', [BARREL]] }, 2.3, 'rock')], bathhouse: [low({ rooms: [['Chaufferie', [HEARTH, F('woodpile', 'store', 'B', 0.6), TUN, F('woodpile', 'store', 'B', 0.6)]]], land: ['Bas de l\'escalier', [BARREL]] }, 2.4)]
};
KIND.tavern_port = KIND.inn = KIND.tavern; KIND.chapel = KIND.temple;
const HERBS = low({ rooms: [['Séchoir', [SHELF, SHELF, F('int_table_wood', 'store'), BARREL]]], land: ['Trappe', [SACKS]] }, 2.3, 'rock'), ROOTS = low({ rooms: [['Cave à légumes', [SACKS, SHELF, BARREL, CRATE]]], land: ['Trappe', [SACKS]] }, 2.2, 'rock');

const hash = (x, y) => { let h = Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ 0x3c6ef372; h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
export function floorsOf(r) {
  const small = r.w <= 3 && r.dp <= 3, t = r.type, h = hash(r.x, r.y);
  if (small && t === 'farm') return [ROOTS]; if (small && t === 'herbalist') return [HERBS]; if (small && (t === 'stable' || t === 'shack' || t === 'shed')) return [];
  const L = (KIND[t] || []).slice(); if (t === 'house' && h < 0.4) L.push(low(CELLAR)); if (t === 'cottage' && h < 0.25) L.push(low(CELLAR, 2.2, 'rock')); // un cellier sous une maison sur deux ou trois
  return L.sort((a, b) => a.k - b.k);
}
