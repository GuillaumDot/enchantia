// www/src/data_gear.js — Matrices combinatoires d'équipement (pures, headless).
const MATS = [
  { key: 'wood', dmg: 0.7, dt: 1, pen: 0, kg: 0.6 }, { key: 'bronze', dmg: 0.9, dt: 3, pen: 0.05, kg: 1.1 },
  { key: 'iron', dmg: 1, dt: 5, pen: 0.1, kg: 1 }, { key: 'steel', dmg: 1.15, dt: 7, pen: 0.2, kg: 0.95 },
  { key: 'silver', dmg: 1.05, dt: 5, pen: 0.15, kg: 1.05 }, { key: 'starsteel', dmg: 1.35, dt: 10, pen: 0.35, kg: 0.8 }
];

const WBASE = [
  { key: 'dagger', dmg: 14, acc: 10, ap: 2, range: 1, g: 600, part: 'blade' },
  { key: 'sword', dmg: 22, acc: 5, ap: 3, range: 1, g: 1400, part: 'blade' },
  { key: 'axe', dmg: 26, acc: 0, ap: 3, range: 1, g: 1800, part: 'blade', sever: 0.15 },
  { key: 'mace', dmg: 24, acc: 0, ap: 3, range: 1, g: 2000, part: 'head', pen: 0.15 },
  { key: 'spear', dmg: 20, acc: 10, ap: 3, range: 1, g: 1700, part: 'blade' },
  { key: 'greatsword', dmg: 34, acc: -5, ap: 4, range: 1, g: 3200, part: 'blade', sever: 0.2 },
  { key: 'bow', dmg: 18, acc: 0, ap: 3, range: 12, g: 900, part: 'limb', ammo: 'arrow' },
  { key: 'crossbow', dmg: 28, acc: 5, ap: 4, range: 14, g: 3000, part: 'limb', ammo: 'bolt', pen: 0.25 },
  { key: 'sling', dmg: 10, acc: -5, ap: 2, range: 8, g: 200, part: 'limb', ammo: 'stone' },
  { key: 'fists', dmg: 5, acc: 10, ap: 2, range: 1, g: 0, part: 'none' }
];

export const WEAPON_MATRIX = {};
for (const b of WBASE) for (const m of MATS) {
  WEAPON_MATRIX[`${b.key}_${m.key}`] = {
    base: b.key, mat: m.key, dmg: Math.round(b.dmg * m.dmg), acc: b.acc, ap: b.ap, range: b.range,
    pen: Math.min(0.65, (b.pen || 0) + m.pen), sever: b.sever || 0.05, grams: Math.round(b.g * m.kg), ammo: b.ammo || null
  };
}
WEAPON_MATRIX.fists = { base: 'fists', mat: 'flesh', dmg: 5, acc: 10, ap: 2, range: 1, pen: 0, sever: 0, grams: 0, ammo: null };
// Armes ajoutées (fiche descriptive : arms.js). v: 2 = après les anciennes dans la sauvegarde (save.js garde l'ordre des indices).
// mats = matières où elle existe (un gourdin n'est que de bois, une rapière que d'acier ou d'argent) ; range 2 sans munition = allonge.
const NOB = ['wood'], BIF = ['bronze', 'iron', 'steel'], IS = ['iron', 'steel'], ISS = ['iron', 'steel', 'silver'], ALL = ['iron', 'steel', 'silver', 'starsteel'];
const WBASE2 = [
  { key: 'knife', dmg: 9, acc: 12, ap: 2, range: 1, g: 250, mats: BIF }, { key: 'seax', dmg: 16, acc: 8, ap: 2, range: 1, g: 700, mats: BIF, sever: 0.08 },
  { key: 'shortsword', dmg: 18, acc: 8, ap: 2, range: 1, g: 1000, mats: ['bronze', ...ALL], pen: 0.05 }, { key: 'falchion', dmg: 23, acc: 2, ap: 3, range: 1, g: 1500, mats: BIF, sever: 0.12 },
  { key: 'sabre', dmg: 21, acc: 6, ap: 3, range: 1, g: 1300, mats: ISS, sever: 0.1 }, { key: 'longsword', dmg: 28, acc: 6, ap: 3, range: 1, g: 1700, mats: ALL, sever: 0.12, pen: 0.05 },
  { key: 'rapier', dmg: 18, acc: 14, ap: 2, range: 1, g: 1150, mats: ['steel', 'silver', 'starsteel'], pen: 0.2 },
  { key: 'greataxe', dmg: 36, acc: -6, ap: 4, range: 1, g: 3000, mats: IS, sever: 0.25 }, { key: 'francisca', dmg: 17, acc: 0, ap: 2, range: 5, g: 900, mats: BIF, sever: 0.1, ammo: 'francisca' },
  { key: 'club', dmg: 12, acc: 2, ap: 2, range: 1, g: 1200, mats: NOB }, { key: 'staff', dmg: 11, acc: 8, ap: 2, range: 1, g: 1600, mats: NOB },
  { key: 'morningstar', dmg: 26, acc: -2, ap: 3, range: 1, g: 2200, mats: IS, pen: 0.1 }, { key: 'flail', dmg: 27, acc: -6, ap: 3, range: 1, g: 2000, mats: IS, pen: 0.1 },
  { key: 'warhammer', dmg: 23, acc: 0, ap: 3, range: 1, g: 1800, mats: IS, pen: 0.3 }, { key: 'maul', dmg: 32, acc: -8, ap: 4, range: 1, g: 4200, mats: ['wood', 'iron'], pen: 0.2 },
  { key: 'warpick', dmg: 24, acc: -2, ap: 3, range: 1, g: 1900, mats: IS, pen: 0.4 },
  { key: 'pike', dmg: 22, acc: 4, ap: 3, range: 2, g: 3200, mats: IS }, { key: 'halberd', dmg: 30, acc: 0, ap: 4, range: 1, g: 3000, mats: IS, sever: 0.2, pen: 0.15 },
  { key: 'bill', dmg: 25, acc: 0, ap: 3, range: 1, g: 2600, mats: BIF, sever: 0.15 }, { key: 'pitchfork', dmg: 15, acc: 4, ap: 3, range: 1, g: 1800, mats: ['bronze', 'iron'] },
  { key: 'scythe', dmg: 22, acc: -6, ap: 4, range: 1, g: 2200, mats: ['bronze', 'iron'], sever: 0.2 }, { key: 'trident', dmg: 17, acc: 6, ap: 3, range: 1, g: 1600, mats: ['bronze', 'iron'] },
  { key: 'javelin', dmg: 19, acc: 2, ap: 3, range: 6, g: 1100, mats: BIF, ammo: 'javelin' },
  { key: 'longbow', dmg: 25, acc: -2, ap: 4, range: 16, g: 1300, mats: NOB, ammo: 'arrow' }, { key: 'whip', dmg: 6, acc: 4, ap: 2, range: 2, g: 500, mats: NOB, sever: 0 },
  { key: 'knuckles', dmg: 8, acc: 10, ap: 2, range: 1, g: 300, mats: ['bronze', 'iron'] }
];
for (const b of WBASE2) for (const m of MATS) if (b.mats.includes(m.key)) {
  WEAPON_MATRIX[`${b.key}_${m.key}`] = {
    base: b.key, mat: m.key, dmg: Math.round(b.dmg * m.dmg), acc: b.acc, ap: b.ap, range: b.range, v: 2,
    pen: Math.min(0.65, (b.pen || 0) + m.pen), sever: b.sever ?? 0.05, grams: Math.round(b.g * m.kg), ammo: b.ammo || null
  };
}

const ABASE = [
  { key: 'gambeson', dt: 2, dr: 0.1, g: 3000, fat: 0 }, { key: 'leather', dt: 3, dr: 0.15, g: 5000, fat: 0.02 },
  { key: 'mail', dt: 6, dr: 0.25, g: 11000, fat: 0.05 }, { key: 'plate', dt: 10, dr: 0.4, g: 20000, fat: 0.1 },
  { key: 'shield', dt: 4, dr: 0.1, g: 4000, fat: 0.03, cover: 25 }
];
export const ARMOR_MATRIX = {};
for (const a of ABASE) for (const m of MATS) {
  ARMOR_MATRIX[`${a.key}_${m.key}`] = {
    base: a.key, mat: m.key, dt: a.dt + m.dt, dr: Math.min(0.75, a.dr * m.dmg), grams: Math.round(a.g * m.kg), fat: a.fat, cover: a.cover || 0
  };
}
// Armures et boucliers ajoutés (v: 2). Un bouclier garde base 'shield' (main gauche, parade) ; form = lequel (arms.js).
const ABASE2 = [
  { key: 'hide', dt: 3, dr: 0.12, g: 7000, fat: 0.03, mats: NOB }, { key: 'scale', dt: 7, dr: 0.28, g: 13000, fat: 0.06, mats: BIF },
  { key: 'brigandine', dt: 7, dr: 0.26, g: 10000, fat: 0.04, mats: IS },
  { key: 'buckler', form: 1, dt: 2, dr: 0.05, g: 1500, fat: 0.01, cover: 12, mats: ['wood', 'bronze', 'iron', 'steel'] },
  { key: 'kite', form: 1, dt: 5, dr: 0.12, g: 5500, fat: 0.04, cover: 32, mats: ['wood', 'iron', 'steel'] }, { key: 'pavise', form: 1, dt: 6, dr: 0.15, g: 9000, fat: 0.06, cover: 50, mats: NOB }
];
for (const a of ABASE2) for (const m of MATS) if (a.mats.includes(m.key)) {
  ARMOR_MATRIX[`${a.key}_${m.key}`] = {
    base: a.form ? 'shield' : a.key, form: a.key, mat: m.key, dt: a.dt + m.dt, dr: Math.min(0.75, a.dr * m.dmg), grams: Math.round(a.g * m.kg), fat: a.fat, cover: a.cover || 0, v: 2
  };
}

const ELEMS = ['fire', 'frost', 'storm', 'poison', 'blood', 'light'];
const FORMS = [{ key: 'bolt', ap: 3, dmg: 18, area: 0 }, { key: 'nova', ap: 5, dmg: 14, area: 2 }, { key: 'ward', ap: 3, dmg: 0, area: 0 }, { key: 'circle', ap: 3, dmg: 10, area: 3 }];
export const SPELL_MATRIX = {};
for (const e of ELEMS) for (const f of FORMS) SPELL_MATRIX[`${f.key}_${e}`] = { elem: e, form: f.key, ap: f.ap, dmg: f.dmg, area: f.area, heal: 0 };

const HERBS = ['sage', 'nightshade', 'yarrow', 'mandrake', 'moss', 'ember_root'];
const BASES = ['water', 'spirit', 'oil'];
export const ALCHEMY_MATRIX = {};
HERBS.forEach((h, i) => BASES.forEach((b, j) => {
  ALCHEMY_MATRIX[`${h}_${b}`] = { herb: h, base: b, effect: ['antiseptic', 'poison', 'clot', 'sleep', 'warm', 'fire_oil'][i], power: 10 + i * 4 + j * 3, days: 30 + j * 30 };
}));

const FOODS = ['bread', 'stew', 'fish', 'cheese', 'porridge', 'pie', 'roast', 'jerky'];
export const COOKING_MATRIX = {};
FOODS.forEach((f, i) => {
  COOKING_MATRIX[f] = { kcal: 300 + i * 60, hunger: 20 + i * 4, thirst: i === 1 ? 10 : 0, spoilDays: [4, 3, 2, 20, 2, 4, 3, 40][i], affine: f === 'cheese' };
});
COOKING_MATRIX.ale = { drink: true, thirst: 25, intox: 15, spoilDays: 30 };
COOKING_MATRIX.wine = { drink: true, thirst: 20, intox: 25, spoilDays: 90, affine: true };
COOKING_MATRIX.mead = { drink: true, thirst: 20, intox: 30, spoilDays: 60, affine: true };

export const PERKS = {
  steady_hand: { cost: 1, acc: 5 }, iron_lungs: { cost: 1, fatigueRed: 0.15 }, butcher: { cost: 1, yield: 0.25 },
  banker: { cost: 2, bank: 3 }, quickstep: { cost: 2, apRed: 1 }, keen_eye: { cost: 1, crit: 0.1 },
  bonesetter: { cost: 2, heal: 10 }, hardy: { cost: 1, dr: 0.05 }, piercer: { cost: 2, pen: 0.1 },
  sapper: { cost: 1, door: 2 }, forgemaster: { cost: 3, craft: 2 }, green_thumb: { cost: 1, crop: 0.2 },
  angler: { cost: 1, fish: 0.25 }, miner: { cost: 1, ore: 0.25 }, steward: { cost: 2, domain: 0.1 }
};

export const SYNERGIES = [
  { key: 'executioner', need: ['keen_eye', 'piercer'], crit: 0.1, pen: 0.05 },
  { key: 'field_surgeon', need: ['bonesetter', 'butcher'], heal: 5 },
  { key: 'tireless', need: ['iron_lungs', 'quickstep'], fatigueRed: 0.1 },
  { key: 'homesteader', need: ['green_thumb', 'steward'], crop: 0.1, domain: 0.05 },
  { key: 'deep_delver', need: ['miner', 'sapper'], ore: 0.1, door: 1 }
];

export const LEGENDARIES = [
  { key: 'ashbringer', base: 'greatsword_starsteel', dmg: 1.2, zone: 5 }, { key: 'widowmaker', base: 'crossbow_steel', pen: 0.1, zone: 4 },
  { key: 'oath_of_reeds', base: 'spear_silver', acc: 10, zone: 3 }, { key: 'last_lantern', base: 'mace_silver', light: 3, zone: 4 },
  { key: 'archon_crown', base: 'plate_starsteel', dr: 0.05, zone: 5 }
];

const R = (out, inp, bench, ap = 2) => ({ out, inp, bench, ap });
export const RECIPES = {
  ingot_iron: R('ingot_iron', { ore_iron: 2, ore_coal: 1 }, 'forge'), ingot_steel: R('ingot_steel', { ingot_iron: 2, ore_coal: 2 }, 'forge'),
  plank: R('plank', { log: 1 }, 'wood'), stone_block: R('stone_block', { stone: 2 }, 'stone'),
  wall_wood: R('wall_wood', { plank: 4 }, 'wood'), wall_stone: R('wall_stone', { stone_block: 4 }, 'stone'),
  castle_wall: R('castle_wall', { stone_block: 6 }, 'stone'), castle_gate: R('castle_gate', { stone_block: 5, ingot_iron: 2, plank: 2 }, 'stone'),
  well: R('well', { stone_block: 5, plank: 2 }, 'stone'),
  wood_pile: R('wood_pile', { log: 6, plank: 2 }, 'wood'), signpost: R('signpost', { plank: 2 }, 'wood'), dummy: R('dummy', { plank: 2, reed: 2 }, 'wood'), target: R('target', { plank: 2, reed: 3 }, 'wood'),
  road: R('road', { stone: 2 }, 'stone'), door: R('door', { plank: 3, ingot_iron: 1 }, 'wood'),
  door_wood: R('door_wood', { plank: 3, ingot_iron: 1 }, 'wood'), roof: R('roof', { plank: 3 }, 'wood'),
  forge_master: R('forge_master', { stone_block: 8, ingot_iron: 4 }, 'stone'), mill: R('mill', { stone_block: 4, plank: 6 }, 'wood'), chair: R('chair', { plank: 2 }, 'wood'),
  bookshelf: R('bookshelf', { plank: 5 }, 'wood'), cupboard: R('cupboard', { plank: 5 }, 'wood'), rug: R('rug', { wool: 4 }, 'hand'),
  candelabra: R('candelabra', { ingot_iron: 2 }, 'forge'), alchemy_table: R('alchemy_table', { plank: 4, ingot_iron: 1 }, 'wood'),
  bed: R('bed', { plank: 4, wool: 2 }, 'wood'), table: R('table', { plank: 3 }, 'wood'), chest: R('chest', { plank: 3, ingot_iron: 1 }, 'wood'),
  arrow: R('arrow', { plank: 1, feather: 1 }, 'wood'), bolt: R('bolt', { plank: 1, ingot_iron: 1 }, 'forge'),
  bandage: R('bandage', { flax: 1 }, 'hand'), tourniquet: R('tourniquet', { leather: 1 }, 'hand'),
  torch: R('torch', { branch: 1, twig: 1 }, 'hand'), campfire: R('campfire', { twig: 3, branch: 2 }, 'hand'), // bois mort ramassé au pied des arbres (deadwood.js)
  hatchet: R('hatchet', { ingot_iron: 1, plank: 1 }, 'forge'), pickaxe: R('pickaxe', { ingot_iron: 2, plank: 1 }, 'forge'),
  sickle: R('sickle', { ingot_iron: 1, plank: 1 }, 'forge'), rod: R('rod', { plank: 1, reed: 2 }, 'wood'),
  peg: R('peg', { plank: 2 }, 'wood'), hook: R('hook', { ingot_iron: 2, leather: 1 }, 'forge'),
  articulated: R('articulated', { ingot_steel: 3, leather: 2, ingot_silver: 1 }, 'forge'),
  ...Object.fromEntries(['snare', 'bear_trap', 'spike_pit', 'tripwire_bell', 'oil_slick', 'deadfall'].map((t, i) =>
    [t, R(t, i % 2 ? { ingot_iron: 1 + (i >> 1) } : { plank: 2 + (i >> 1) }, i % 2 ? 'forge' : 'wood')]))
};

export const BEAST_TRAITS = {
  wolf: { hp: [60, 140, 280], dmg: [10, 18, 30], dt: [1, 3, 6], pack: true, loot: ['pelt', 'meat'] },
  boar: { hp: [80, 180, 300], dmg: [12, 20, 34], dt: [3, 5, 8], charge: true, loot: ['hide', 'meat', 'tusk'] },
  bear: { hp: [120, 260, 520], dmg: [16, 28, 44], dt: [4, 7, 10], maul: true, loot: ['pelt', 'meat', 'fat'] },
  stag: { hp: [50, 90, 160], dmg: [6, 12, 20], dt: [1, 2, 3], flee: true, loot: ['hide', 'meat', 'antler'] },
  wyrm: { hp: [200, 360, 520], dmg: [20, 34, 50], dt: [6, 9, 12], apex: true, loot: ['scale', 'heart'] }
};
