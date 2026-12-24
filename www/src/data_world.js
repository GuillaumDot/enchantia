// www/src/data_world.js — Données monde pures (headless, zéro Three/DOM).
import { LOC_POS, SETTLEMENTS } from './settlement.js';
export const MATH_CAPS = Object.freeze({
  CELL_M: 2, ACC_MIN: 5, ACC_MAX: 95, DISC_ACC: 0.4, COVER: [0, 25, 50], FLANK: 20, HEIGHT: 10,
  ANATOMY: [0, 25, 20, 20, 25, 25], HEAD_DMG: 1.5, // torse, tête, bras G, bras D, jambe G, jambe D
  ARMOR_PEN_MAX: 0.65, DR_MAX: 0.75, FATIGUE_RED_MAX: 0.45, CRIT_MAX: 0.35, AP_RED_MAX: 1,
  AP_FLOOR_CIRCLE: 3, AP_FLOOR_ACTION: 2, AP_FLOOR_STEP: 1, AP_TURN: 10, AP_BANK: 2, AP_BANK_PERK: 3,
  HP_HUMAN: [50, 340], HP_APEX: [260, 520], HP_ARCHON: 1400,
  THREAT_GAP: 15, THREAT_USES: 5, DUMMY_STAGE_CAP: 1,
  BUBBLE_IN_M: 15, BUBBLE_OUT_M: 22, BUBBLE_SLOTS: 16, COMBAT_MEMORY_S: 120,
  DOMAIN_TETHER_M: 24, DOMAIN_EMPLOYEES: 12, CLEARANCE: 3, MAP_PINS: 64,
  HITSTOP_MS: 40, SAVE_MAX_BYTES: 90000, FORGED_CAP: 256, CORPSE_DAYS: 4,
  DAYS_SUMMER: 20, DAYS_WINTER: 10, MIN_PER_DAY: 1440, LOD_NODES: 60, NEAR_M: 48,
  CHILD_CURVE: [15, 15, 30, 30], BRIDGE_CARRY_G: 25000, PVP_MIN_LEVEL: 100, THRONE_LOCK_MIN: 15,
  FLAGS: Object.freeze({ ALIVE: 1, PLAYER: 2, COMBAT: 4, DEAD: 8, PRISON: 16, MARRIED: 32, PREGNANT: 64,
    EMPLOYEE: 128, BEAST: 256, CIVIL: 512, DUMMY: 1024, ASLEEP: 2048, HOSTILE: 4096, FLEE: 8192, NEAR: 16384, CARCASS: 32768, GHOST: 65536 })
});

export const RIG_SPEC = Object.freeze({
  unit: 1, up: 'Y', forward: '+Z', pivot: [0, 0, 0], cell: [2, 2], wall: [2, 3],
  sockets: ['Socket_HandR', 'Socket_HandL', 'Socket_Back', 'Socket_Head', 'Socket_Lantern'],
  limbs: ['ArmL', 'ArmR', 'LegL', 'LegR'],
  meshes: (l) => [`Mesh_${l}`, `Mesh_Stump_${l}`, `Mesh_Prosthetic_${l}`],
  morphTargets: ['Thin', 'Stocky', 'Tall', 'Fat', 'Athletic'], morphologies: 6, beastStages: 3
});

export const QUALITY_TIERS = Object.freeze([
  { id: 0, pixelRatio: 1, shadows: false, viewCells: 28, lights: 1, decals: 24, antialias: false },
  { id: 1, pixelRatio: 1.5, shadows: false, viewCells: 36, lights: 2, decals: 48, antialias: false },
  { id: 2, pixelRatio: 2, shadows: true, viewCells: 44, lights: 4, decals: 48, antialias: true }
]);

const P = (key) => ({ kind: 'procedural', key, glb: null, ktx2: null, clips: null });
export const ASSET_MANIFEST = {
  human: P('human'), beast_wolf: P('beast_wolf'), beast_bear: P('beast_bear'), beast_boar: P('beast_boar'),
  wall_wood: P('wall_wood'), wall_stone: P('wall_stone'), tree: P('tree'), rock: P('rock'), boat: P('boat'),
  sword: P('sword'), axe: P('axe'), spear: P('spear'), bow: P('bow'), lantern: P('lantern'), shield: P('shield')
};

const S = (type, freq, dur, vol = 0.2) => ({ url: null, synth: { type, freq, dur, vol } });
export const SOUND_MANIFEST = {
  ui_tap: S('triangle', 660, 0.05), ui_open: S('sine', 440, 0.12), step: S('square', 90, 0.03, 0.05),
  hit: S('sawtooth', 120, 0.09, 0.3), crit: S('sawtooth', 70, 0.2, 0.35), miss: S('sine', 300, 0.06, 0.1),
  spell: S('sine', 880, 0.3), forge: S('square', 220, 0.15), coin: S('triangle', 1320, 0.08), wake: S('sine', 196, 0.8, 0.15)
};

export const CLASSES = [
  { key: 'warrior', acc: 55, hp: 120, disc: 'blade' }, { key: 'ranger', acc: 60, hp: 95, disc: 'bow' },
  { key: 'mage', acc: 50, hp: 70, disc: 'arcane' }, { key: 'priest', acc: 45, hp: 85, disc: 'medicine' },
  { key: 'smith', acc: 50, hp: 110, disc: 'forge' }, { key: 'farmer', acc: 40, hp: 90, disc: 'soil' },
  { key: 'hunter', acc: 58, hp: 100, disc: 'trap' }, { key: 'rogue', acc: 57, hp: 80, disc: 'dagger' }
];

export const LOCATIONS = [
  'tavern', 'tavern_port', 'smithy', 'mill', 'market', 'temple', 'barracks', 'prison', 'bathhouse',
  'herbalist', 'stable', 'black_market', 'cemetery'
].map((key, i) => ({ key, id: i, zone: (SETTLEMENTS.find((t) => t.locs.includes(key)) || {}).zone || 1, x: LOC_POS[key][0], y: LOC_POS[key][1] })); // devant la porte du bâtiment, dans sa ville (settlement.js) ; zone : la vraie zone de ce bourg

export const CROPS = Object.assign([
  { key: 'wheat', days: 8, soil: [1, 0.8, 0.5, 0.3], kg: 4 }, { key: 'barley', days: 7, soil: [0.9, 1, 0.6, 0.4], kg: 4 },
  { key: 'turnip', days: 5, soil: [0.7, 0.9, 1, 0.5], kg: 3 }, { key: 'cabbage', days: 6, soil: [0.8, 0.7, 0.9, 0.6], kg: 3 },
  { key: 'hops', days: 9, soil: [0.6, 1, 0.7, 0.5], kg: 2 }, { key: 'flax', days: 10, soil: [0.5, 0.6, 0.8, 1], kg: 2 }
], { soils: ['loam', 'clay', 'sand', 'peat'] });

export const ORES = [
  { key: 'copper', hard: 2, kg: 3, zone: 1 }, { key: 'iron', hard: 3, kg: 3, zone: 2 }, { key: 'silver', hard: 3, kg: 1, zone: 3 },
  { key: 'gold', hard: 4, kg: 1, zone: 4 }, { key: 'coal', hard: 1, kg: 4, zone: 1 }, { key: 'starsteel', hard: 5, kg: 1, zone: 5 }
];

export const LIVESTOCK = [
  { key: 'chicken', feed: 1, yield: 'egg' }, { key: 'goat', feed: 2, yield: 'milk' }, { key: 'sheep', feed: 2, yield: 'wool' },
  { key: 'pig', feed: 3, yield: 'meat' }, { key: 'cow', feed: 4, yield: 'milk' }, { key: 'horse', feed: 4, yield: 'mount' },
  { key: 'bee', feed: 0, yield: 'honey' }
];

export const WATERCRAFT = [
  { key: 'raft', cap: 1, carry: 40000, ap: 3 }, { key: 'barque', cap: 2, carry: 120000, ap: 3 }, { key: 'skiff', cap: 4, carry: 300000, ap: 3 }
];

export const LAWS = ['no_weapons', 'curfew', 'no_alcohol', 'tithe', 'poaching_ban', 'open_market', 'conscription', 'mercy'];

export const TRAPS = [
  { key: 'snare', dmg: 8, cripple: 1 }, { key: 'bear_trap', dmg: 30, cripple: 1 }, { key: 'spike_pit', dmg: 40, cripple: 0 },
  { key: 'tripwire_bell', dmg: 0, cripple: 0 }, { key: 'oil_slick', dmg: 0, cripple: 0 }, { key: 'deadfall', dmg: 55, cripple: 0 }
];

const CRISES = ['drought', 'flood', 'plague', 'bandits', 'wolves', 'fire', 'famine', 'feud', 'riot', 'heresy', 'debt',
  'theft', 'murder', 'desertion', 'hailstorm', 'cave_in', 'gas_blast', 'poisoned_well', 'fever', 'lost_child', 'duel',
  'witch_hunt', 'tax_revolt', 'smuggling', 'ash_king_tithe', 'stampede', 'frost', 'rats', 'blight', 'mutiny', 'arson',
  'kidnap', 'counterfeit', 'brawl', 'storm', 'locusts', 'collapse', 'ghost_rumor', 'strike', 'scandal', 'pilgrims', 'wedding_feud'];
export const EVENTS = { crises: CRISES, total: CRISES.length * LOCATIONS.length }; // 42 x 13 = 546

export const MILESTONES = ['first_forge', 'domain_claimed', 'first_child', 'apex_slain', 'map_complete',
  'throne_seen', 'master_craft', 'dynasty_3'];
MILESTONES.fr = { first_forge: 'Première forge', domain_claimed: 'Un domaine à soi', first_child: 'Premier enfant', apex_slain: 'Le grand prédateur abattu', map_complete: 'La carte entière', throne_seen: 'Le trône vu de ses yeux', master_craft: 'Un chef-d\'œuvre', dynasty_3: 'Trois générations' }; // Livre et annonce

export const I18N = {
  fr: {
    welcome: 'Bienvenue sur Enchantia', tap: 'Touchez pour commencer', create: 'Nouvelle vie', resume: 'Reprendre',
    crash: 'Erreur interceptée — la partie est sauvegardée.',
    win_character: 'Personnage', win_inv: 'Sac', win_book: 'Livre Ancien', win_craft: 'Atelier', win_map: 'Carte au Fusain',
    note1: 'Garder du bois sec avant le Jour 21 : l\'hiver tue qui n\'a pas de feu.', note2: 'Ne jamais se battre sans couvert : un mur, un arbre, une charrette.', note3: 'Laver le sang avant d\'entrer en ville : on le voit, on en parle.',
    rumor: (w) => `On murmure : ${w}.`
  }
};
