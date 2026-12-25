// www/src/craft_book.js — Livre de recettes (pur, headless) : toutes les fabrications du jeu réunies en un catalogue lisible.
// Une recette = un résultat + des variantes (matériau, base…) ; chaque variante dit ce qu'il faut, ce qu'on a, ce qui manque.
import { WEAPON_MATRIX, ARMOR_MATRIX, ALCHEMY_MATRIX, RECIPES } from './data_gear.js';
import { craftGear, brewAlchemy, cookMeal, brewDrink } from './crafting.js';
import { craftAtBench } from './building.js';
import { itemInfo } from './inventory.js';
import { SEW_BOOK, SEW_WHERE } from './surv_items.js'; import { CLOTH_BOOK } from './textile.js'; import { RES_BOOK, RES_WHERE } from './zone_craft.js';

export const CRAFT_CATS = [['all', 'Tout'], ['weapon', 'Armes'], ['armor', 'Armures'], ['ammo', 'Munitions'], ['care', 'Soins'],
  ['food', 'Cuisine'], ['potion', 'Alchimie'], ['tool', 'Outils'], ['build', 'Construction'], ['trap', 'Pièges'], ['material', 'Matériaux']];
export const BENCH_FR = { hand: 'À la main', wood: 'Établi à bois', stone: 'Établi à pierre', forge: 'Forge', fire: 'Feu de camp', alembic: 'Alambic' };
const FR = { ore_iron: 'Minerai de fer', ore_coal: 'Charbon', ingot_iron: 'Lingot de fer', ingot_steel: 'Lingot d\'acier', ingot_bronze: 'Lingot de bronze',
  ingot_silver: 'Lingot d\'argent', ingot_starsteel: 'Lingot d\'astracier', stone_block: 'Pierre taillée', feather: 'Plumes', wall_wood: 'Mur en bois',
  wall_stone: 'Mur en pierre', castle_wall: 'Mur du château', castle_gate: 'Portail du château', well: 'Puits', wood_pile: 'Réserve de bois', signpost: 'Panneau', dummy: 'Mannequin d\'exercice', target: 'Cible de tir', road: 'Route pavée', door: 'Porte', door_wood: 'Porte', roof: 'Toit', bed: 'Lit', table: 'Table', chest: 'Coffre', forge_master: 'Grande forge', mill: 'Moulin à bras', chair: 'Chaise', bookshelf: 'Bibliothèque',
  cupboard: 'Armoire', rug: 'Tapis', candelabra: 'Candélabre', alchemy_table: 'Table d\'alchimie', peg: 'Jambe de bois', hook: 'Crochet',
  articulated: 'Prothèse articulée', snare: 'Collet', bear_trap: 'Piège à mâchoires', spike_pit: 'Fosse à pieux', tripwire_bell: 'Fil à clochette',
  oil_slick: 'Flaque d\'huile', deadfall: 'Assommoir', turnip: 'Navet', barley: 'Orge', milk: 'Lait', salt: 'Sel', hops: 'Houblon', grape: 'Raisin',
  honey: 'Miel', sage: 'Sauge', nightshade: 'Belladone', yarrow: 'Achillée', mandrake: 'Mandragore', moss: 'Mousse', ember_root: 'Racine-braise',
  water: 'Eau', spirit: 'Alcool', oil: 'Huile' };
const EFFECT_FR = { antiseptic: 'Antiseptique', poison: 'Poison', clot: 'Coagulant', sleep: 'Somnifère', warm: 'Réchauffant', fire_oil: 'Huile de feu' };
const MAT_ORDER = ['wood', 'bronze', 'iron', 'steel', 'silver', 'starsteel'];
// où trouver un ingrédient manquant (indice court affiché sous l'ingrédient)
const WHERE = [[/^log$/, 'Abattre un arbre (hache)'], [/^(twig|branch)$/, 'Bois mort au pied des arbres (à la main)'], [/^plank$/, 'Bûches à l\'établi à bois'], [/^stone$/, 'Casser une roche (pioche)'], ...RES_WHERE, [/^ore_/, 'Miner un filon (pioche)'],
  [/^ingot_(iron|steel)$/, 'Fondre du minerai à la forge'], [/^ingot_/, 'Marchand ou butin'], [/^(leather|hide|pelt|meat|feather|fat)$/, 'Chasser un animal'],
  [/^(wheat|barley|turnip|flax|hops|grape)$/, 'Cultiver ou acheter'], [/^(milk|wool|honey|egg)$/, 'Élevage ou marché'], [/^fish$/, 'Pêcher (canne)'], [/^reed$/, 'Cueillir au bord de l\'eau'],
  [/^(sage|nightshade|yarrow|mandrake|moss|ember_root)$/, 'Cueillir dans la nature'], [/^(water|spirit|oil|salt)$/, 'Marchand ou taverne']];

export const labelOf = (k) => FR[k] || itemInfo(k).label;
export const whereOf = (k) => { for (const [re, t] of SEW_WHERE) if (re.test(k)) return t; for (const [re, t] of WHERE) if (re.test(k)) return t; return 'Marchand ou butin'; };
const iconOf = (k, cat) => cat === 'tool' ? itemInfo(k).icon : cat === 'trap' ? 'trap' : cat === 'potion' ? 'potion' : itemInfo(k).icon;
const v = (out, inp, make, extra = {}) => ({ out, inp, make, n: 1, ...extra });

const OF = / (?:de |d')(bois|bronze|fer|acier|argent|astracier)$/; // « Épée d'acier » : la pièce, et sa matière

let BOOK = null;
function build() { // catalogue figé, construit une fois (les matrices sont constantes)
  const book = [], add = (r) => book.push(r);
  const groups = {}; // armes/armures : une recette par base, une variante par matériau
  for (const k in WEAPON_MATRIX) { const w = WEAPON_MATRIX[k]; if (w.base !== 'fists') (groups[w.base] || (groups[w.base] = { cat: 'weapon', keys: [] })).keys.push(k); }
  for (const k in ARMOR_MATRIX) { const a = ARMOR_MATRIX[k]; (groups['a_' + a.base] || (groups['a_' + a.base] = { cat: 'armor', keys: [] })).keys.push(k); }
  for (const g in groups) {
    const keys = groups[g].keys.sort((a, b) => MAT_ORDER.indexOf(a.split('_').pop()) - MAT_ORDER.indexOf(b.split('_').pop()));
    const l0 = itemInfo(keys[0]).label, base = l0.replace(OF, '');
    add({ id: g, cat: groups[g].cat, label: base, bench: 'forge', icon: itemInfo(keys[0]).icon,
      vars: keys.map((k) => v(k, craftGear.cost(k), (s, i) => craftGear(s, i, k), { tag: (OF.exec(itemInfo(k).label) || ['', itemInfo(k).label])[1], mat: itemInfo(k).mat })) });
  }
  const CAT = { arrow: 'ammo', bolt: 'ammo', bandage: 'care', tourniquet: 'care', peg: 'care', hook: 'care', articulated: 'care',
    hatchet: 'tool', pickaxe: 'tool', torch: 'tool', campfire: 'tool', sickle: 'tool', rod: 'tool', ingot_iron: 'material', ingot_steel: 'material', plank: 'material', stone_block: 'material',
    snare: 'trap', bear_trap: 'trap', spike_pit: 'trap', tripwire_bell: 'trap', oil_slick: 'trap', deadfall: 'trap' };
  for (const k in RECIPES) { if (k === 'road') continue; // une route se trace en marchant (page Chemins, way_hero.js)
    const r = RECIPES[k], cat = CAT[k] || 'build', n = r.out === 'arrow' || r.out === 'bolt' ? 10 : 1;
    const make = n === 1 && (r.bench === 'wood' || r.bench === 'stone') ? (s, i) => craftAtBench(s, i, r.bench, k) : (s, i) => craftGear(s, i, k);
    add({ id: k, cat, label: labelOf(k), bench: r.bench, icon: iconOf(k, cat), vars: [v(r.out, r.inp, make, { n })] });
  }
  for (const r of [...SEW_BOOK, ...CLOTH_BOOK, ...RES_BOOK]) add(r); // fil, corde, aiguille en os, gourde en peau (surv_items.js)
  for (const m in cookMeal.need) add({ id: m, cat: 'food', label: m === 'fish' ? 'Poisson grillé' : labelOf(m), bench: 'fire', icon: 'food', vars: [v(m, cookMeal.need[m], (s, i) => cookMeal(s, i, m))] });
  for (const d in brewDrink.need) add({ id: d, cat: 'food', label: labelOf(d), bench: 'fire', icon: 'drink', vars: [v(d, brewDrink.need[d], (s, i) => brewDrink(s, i, d))] });
  const herbs = {};
  for (const k in ALCHEMY_MATRIX) { const a = ALCHEMY_MATRIX[k]; (herbs[a.herb] || (herbs[a.herb] = [])).push(k); }
  for (const h in herbs) {
    const fx = ALCHEMY_MATRIX[herbs[h][0]].effect;
    add({ id: 'potion_' + h, cat: 'potion', label: 'Potion ' + EFFECT_FR[fx].toLowerCase(), bench: 'alembic', icon: 'potion', note: 'Herbe : ' + labelOf(h),
      vars: herbs[h].map((k) => { const a = ALCHEMY_MATRIX[k]; return v('potion_' + k, { [a.herb]: 2, [a.base]: 1 }, (s, i) => brewAlchemy(s, i, a.herb, a.base),
        { tag: labelOf(a.base), stats: { Puissance: a.power, Conservation: a.days + ' j' } }); }) });
  }
  return book;
}

export function recipeBook() { return BOOK || (BOOK = build()); }

export function variantStatus(inv, va) { // { rows:[{k,label,need,have,ok,where}], ok, times, missing }
  const rows = []; let times = Infinity, missing = 0;
  for (const k in va.inp) {
    const need = va.inp[k], have = inv[k] | 0, ok = have >= need;
    rows.push({ k, label: labelOf(k), need, have, ok, where: ok ? '' : whereOf(k) });
    times = Math.min(times, Math.floor(have / need)); if (!ok) missing++;
  }
  return { rows, ok: missing === 0, times: times === Infinity ? 0 : times, missing };
}

export function listRecipes(s, idx, cat = 'all') { // recettes de la catégorie, fabricables d'abord ; best = meilleure variante possédée
  const inv = (s.ext[idx] && s.ext[idx].inv) || {}, out = [];
  for (const r of recipeBook()) {
    if (cat !== 'all' && r.cat !== cat) continue;
    let best = 0, bs = null;
    r.vars.forEach((va, i) => { const st = variantStatus(inv, va); if (!bs || st.times > bs.times || (!bs.ok && st.missing < bs.missing)) { bs = st; best = i; } });
    out.push({ r, best, st: bs });
  }
  return out.sort((a, b) => (b.st.ok - a.st.ok) || (a.st.missing - b.st.missing) || a.r.label.localeCompare(b.r.label));
}

export function craftRecipe(s, idx, id, vi = 0, times = 1) { // fabrique 1..times fois ; { ok, made, label, reason }
  const r = recipeBook().find((x) => x.id === id), va = r && r.vars[vi];
  if (!va) return { ok: false, reason: 'unknown', made: 0 };
  let made = 0, res = null;
  for (let t = 0; t < Math.max(1, times); t++) { res = va.make(s, idx); if (!res || !res.ok) break; made++; }
  if (!made) return { ok: false, reason: (res && res.reason) || 'materials', made: 0 };
  if (!s.events.some((e) => e.t === 'crafted' && e.tick === s.tick)) s.events.push({ t: 'crafted', idx, out: va.out, cat: r.cat, n: made, uid: res.item ? res.item.uid : 0, tick: s.tick }); // cat, n, uid : lus par practice.js
  const it = res.item, q = it ? ` (qualité ${it.q})` : '';
  return { ok: true, made, label: r.cat === 'weapon' || r.cat === 'armor' ? itemInfo(va.out).label : r.label, q, n: va.n * made };
}
