// www/src/zone_goods.js — Les matières que les zones donnent, et ce qu'on en fait (pur, 0 import) : une matière = une fiche. Tout le chemin
// d'un objet se lit ici : nom, poids, prix, d'où il vient, tas au sol, bruit, icône, filon au fond de la mine, mots des voisins, usage.
// inventory.itemInfo, origin, locations.valueOf, ground.familyOf, audio_mat.matOf, economy, craft_book et les mines y viennent d'une ligne.
//   GOOD[clé] = { fr, g (grammes), px (cuivres), src (geste d'origine, '' : ouvrage), fam (tas au sol), snd (matière sonore), icon, say (à quoi
//     ça sert), eco (bien du bourg, unités), w (« le|ton|partitif|un|plusieurs ») }
//   VEIN[filon] = { key (objet au sac), n (par coup de pioche), mesh (modèle du filon, provisoire quand c'est celui d'un autre), fr (« de soufre »),
//     c (teintes dans la paroi), pay (à la berline), eco (indice du bien : 7 minerai, 12 charbon) }
//   goodInfo(clé) -> fiche d'objet du sac ou null ; fuelOf(inp, inv) -> la même fonte avec du coke (moitié moins de charbon)
const G = (fr, g, px, src, fam, snd, icon, say, eco, w) => Object.freeze({ fr, g, px, src, fam, snd, icon, say, eco, w });
export const GOOD = Object.freeze({
  clay: G('Argile', 800, 2, 'bank', 'stone', 'stone', 'stone_block:clay', 'briques, avec un feu de branches', null, 'l\'argile|ton argile|de l\'argile|un panier d\'argile|paniers d\'argile'),
  limestone: G('Calcaire', 900, 2, 'rock', 'stone', 'stone', 'stone:lime', 'se cuit en chaux', null, 'le calcaire|ton calcaire|du calcaire|un bloc de calcaire|blocs de calcaire'),
  flint: G('Silex', 300, 3, 'vein', 'stone', 'stone', 'stone:flint', 'pointes de flèches, briquet', ['ore', 0.5], 'le silex|ton silex|du silex|un rognon de silex|rognons de silex'),
  sulfur: G('Soufre', 300, 7, 'vein', 'ore', 'stone', 'ore:sulfur', 'baume pour les fièvres et la peau', ['ore', 1], 'le soufre|ton soufre|du soufre|un pain de soufre|pains de soufre'),
  coke: G('Coke', 450, 8, 'vein', 'ore', 'stone', 'ore:coal', 'chauffe deux fois plus que le charbon : acier meilleur marché', ['coal', 2], 'le coke|ton coke|du coke|un sac de coke|sacs de coke'),
  basalt: G('Basalte', 1200, 4, 'rock', 'stone', 'stone', 'stone:coal', 'meules et murs de château', null, 'le basalte|ton basalte|du basalte|un bloc de basalte|blocs de basalte'),
  crystal: G('Cristal', 250, 18, 'vein', 'ore', 'glass', 'ore:crystal', 'verre de lanterne ; le Cercle en brûle à ses rites', ['ore', 3], 'le cristal|ton cristal|du cristal|un cristal|cristaux'),
  ore_orichalc: G('Orichalque brut', 600, 48, 'vein', 'ore', 'metal', 'ore:orichalc', 'le métal des légendes : trempe d\'orichalque', ['ore', 8], 'l\'orichalque|ton orichalque|de l\'orichalque|un morceau d\'orichalque|morceaux d\'orichalque'),
  ingot_orichalc: G('Lingot d\'orichalque', 900, 190, '', 'ingot', 'metal', 'ingot:orichalc', 'trempe d\'orichalque à la forge', null, 'l\'orichalque|ton orichalque|un lingot d\'orichalque|un lingot d\'orichalque|lingots d\'orichalque'),
  brick: G('Briques', 700, 3, '', 'stone', 'stone', 'stone_block:clay', 'murs maçonnés à la chaux', null, 'les briques|tes briques|des briques|une pile de briques|piles de briques'),
  lime: G('Chaux', 400, 4, '', 'stone', 'cloth', 'stone:lime', 'mortier des murs', null, 'la chaux|ta chaux|de la chaux|un sac de chaux|sacs de chaux'),
  firesteel: G('Briquet', 120, 16, '', '', 'metal', 'stone:flint', 'un feu prend avec une branche et une brindille de moins', null, 'le briquet|ton briquet|un briquet|un briquet|briquets'),
  sulfur_balm: G('Baume soufré', 120, 14, '', '', 'cloth', 'care', 'mal chassé, plaies assainies', null, 'le baume|ton baume|du baume au soufre|un pot de baume|pots de baume')
});
// Prix des minerais d'avant, qui valaient tous pareil : la zone lointaine paie le voyage.
export const ORE_PRICE = Object.freeze({ ore_silver: 12, ore_gold: 24, ore_starsteel: 34 });
const V = (key, n, mesh, fr, un, c, pay, eco = 7) => Object.freeze({ key, n, mesh, fr, un, c: Object.freeze(c), pay, eco });
export const VEIN = Object.freeze({
  copper: V('ore_copper', 3, 'ore_copper', 'de cuivre', 'du cuivre', [0x3f8a6a, 0x0e2a20], 3), iron: V('ore_iron', 3, 'ore_iron', 'de fer', 'du fer', [0x8a4a2c, 0x2a120a], 2),
  coal: V('ore_coal', 4, 'ore_coal', 'de charbon', 'du charbon', [0x121216, 0x050507], 2, 12), silver: V('ore_silver', 1, 'ore_silver', 'd\'argent', 'de l\'argent', [0xc4ccd6, 0x2a2e34], 6),
  gold: V('ore_gold', 1, 'ore_gold', 'd\'or', 'de l\'or', [0xd8a53a, 0x4a3208], 10), starsteel: V('ore_starsteel', 1, 'ore_starsteel', 'd\'astracier', 'de l\'astracier', [0x7fa0ff, 0x24368a], 14),
  flint: V('flint', 3, 'ore_silver', 'de silex', 'du silex', [0x5a5650, 0x141210], 2), sulfur: V('sulfur', 2, 'ore_gold', 'de soufre', 'du soufre', [0xd9c93a, 0x3a3408], 4),
  coke: V('coke', 3, 'ore_coal', 'de coke', 'du coke', [0x26262c, 0x0a0a0c], 4, 12), crystal: V('crystal', 1, 'ore_starsteel', 'de cristal', 'du cristal', [0xbfe6ee, 0x2a5a66], 9),
  orichalc: V('ore_orichalc', 1, 'ore_copper', 'd\'orichalque', 'de l\'orichalque', [0xe08a4a, 0x5a2408], 18)
});
const BY = Object.fromEntries(Object.keys(VEIN).map((k) => [VEIN[k].key, k]));
export const veinOfItem = (key) => BY[key] || ''; // 'ore_iron' -> 'iron' : ce que la pioche a tiré vient-il d'un filon ?
const KIND = { firesteel: 'tool', sulfur_balm: 'care' }, OLD = { ...ORE_PRICE };
export const goodPrice = (key) => (GOOD[key] ? GOOD[key].px : OLD[key]);
export function goodInfo(key) {
  const o = GOOD[key]; if (!o) return null;
  return { key, kind: KIND[key] || 'material', label: o.fr, icon: o.icon, grams: o.g, ...(key === 'sulfur_balm' ? { use: 'Soigner' } : {}), stats: { Usage: o.say } };
}
export const wordsOfGood = (k) => (GOOD[k] ? GOOD[k].w.split('|') : null); // barter_need.wordsOf.more
// Le coke brûle deux fois plus chaud : dans toute fonte qui demande du charbon, il en faut moitié moins, et la fonte rate deux fois moins souvent.
export function fuelOf(inp, inv) {
  const c = inp.ore_coal | 0, q = Math.ceil(c / 2); if (!c || !inv || (inv.coke | 0) < q) return inp;
  const { ore_coal, ...rest } = inp; return { ...rest, coke: q };
}
// Le briquet en poche : une branche et une brindille de moins pour un feu.
export function sparkOf(inp, inv) { if (!inv || !(inv.firesteel > 0) || !(inp.twig > 1)) return inp; return { ...inp, twig: inp.twig - 1, branch: Math.max(1, (inp.branch | 0) - 1) }; }
