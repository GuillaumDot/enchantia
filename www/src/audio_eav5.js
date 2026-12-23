// www/src/audio_eav5.js — Sons surround EAV-5 (refonte v22, 521 fichiers à plat dans www/audio) : quelles clés existent, combien de
// variantes, quelles boucles, et le choix du son selon l'être, l'arme, le geste, le temps et le lieu. Pur (aucun nœud audio) : les
// modules audio_* le lisent, les tests aussi. Licences : docs/MANIFEST_LICENCES.md.
import { FAUNA } from './fauna.js';

// Les 17 espèces qui ont leurs cris par état (beast_<espèce>_<état>_1..3) ; rat et corbeau gardent les fichiers de main.
export const FAUNA17 = /^(wolf|boar|bear|stag|hound|horse|chicken|goat|sheep|pig|cow|wyrm|eel|fox|lynx|chamois|ghoul)$/;
const BST = { pain: 'hurt', effort: 'attack', attack: 'attack', alert: 'alert', death: 'death', idle: 'idle' };
export const BEAST_STATES = ['idle', 'alert', 'attack', 'hurt', 'death'];
export function beastKey(kind, what) { return FAUNA17.test(kind || '') ? `beast_${kind}_${BST[what] || 'idle'}` : null; } // 'beast_wolf_hurt'

// Variantes de chaque famille : 4 si rien n'est dit (act_anvil, act_chop, swing_sword, npc_c_greet…).
const V3 = ['act_forge_quench', 'act_forge_bellows', 'act_log_split', 'act_rock_crumble', 'act_cook_chop', 'act_cook_stir', 'act_cauldron_bubble', 'act_build_saw',
  'act_climb_scrape_stone', 'act_climb_scrape_wood', 'act_climb_slip', 'swing_axe', 'swing_mace', 'bow_draw', 'arrow_whiz', 'beast_charge'];
const V4 = ['act_anvil', 'act_chop', 'act_mine', 'act_harvest', 'act_hoe_dig', 'act_build_hammer', 'act_climb_grip_stone', 'act_climb_grip_wood', 'act_climb_land',
  'swing_sword', 'hit_axe', 'hit_mace', 'parry_perfect', 'guard_break', 'dodge_roll', 'beast_claw', 'beast_bite'];
export const NPC_NEW = { c: ['greet', 'murmur', 'effort', 'work', 'pain', 'attack', 'death'], o: ['greet', 'murmur', 'effort', 'work', 'pain', 'attack', 'death'], m: ['attack', 'death', 'murmur', 'work'], f: ['attack', 'death', 'murmur', 'work'] };
export const EAV5_REAL = (() => {
  const R = {};
  for (const sp of FAUNA17.source.slice(2, -2).split('|')) for (const st of BEAST_STATES) R[`beast_${sp}_${st}`] = 3;
  for (const k of ['step_grass', 'step_stone', 'step_mud', 'step_snow', 'step_water', 'step_wood', 'parry', 'crit', 'hit_blade']) R[k] = 8; // 1..4 de main + 5..8
  for (const k of V3) R[k] = 3;
  for (const k of V4) R[k] = 4;
  R.act_tree_fall = 2;
  for (const w in NPC_NEW) for (const k of NPC_NEW[w]) R[`npc_${w}_${k}`] = 4;
  for (const k of ['amb_thunder_near', 'amb_thunder_far']) R[k] = 3;
  return Object.freeze(R);
})();
// Boucles de 20 s utiles (pad de 0,3 s avant et après, comme main) ; lits stéréo : jamais dans un panoramique HRTF.
export const EAV5_LOOPS = Object.freeze(['amb_wind_breeze', 'amb_wind_gusts', 'amb_wind_cliff', 'amb_wind_blizzard', 'amb_rain_drizzle', 'amb_rain_downpour', 'amb_storm',
  'amb_sur_forest', 'amb_sur_village', 'amb_sur_tavern', 'amb_sur_forge', 'amb_sur_ruins', 'amb_sur_swamp', 'amb_sur_mountain', 'amb_sur_night',
  'amb_crowd_market', 'amb_crowd_tavern', 'amb_crowd_village'].reduce((o, k) => { o[k] = 20; return o; }, {}));

// Voix des habitants : enfant (npc_c_*), vieillard (npc_o_*, vieille femme plus haut), homme et femme. Enfant et vieillard n'ont pas
// d'« alert » : l'enfant crie (attack), le vieillard a peur (pain). age = ageLife & 7 ; old = âge > 46 ans (npc_look).
export function npcKey(age, old, sex, kind) {
  if (age < 2) return 'npc_c_' + (kind === 'alert' ? 'attack' : NPC_NEW.c.includes(kind) ? kind : 'effort');
  if (old) return 'npc_o_' + (kind === 'alert' ? 'pain' : NPC_NEW.o.includes(kind) ? kind : 'effort') + (sex ? '@1.35' : '');
  return `npc_${sex ? 'f' : 'm'}_${kind}`;
}

// Armes : famille du moulinet et de l'impact. Dague et lance : moulinet d'épée plus aigu.
export function weaponFam(w) {
  const k = String(w || 'fists');
  return /bow/.test(k) ? 'bow' : /mace|hammer|club|maul|flail|morning|staff|cudgel/.test(k) ? 'mace' : /axe|hatchet/.test(k) ? 'axe' : /dagger|knife|spear|pike|pitchfork|lance/.test(k) ? 'pierce' : /fist|^$/.test(k) ? 'fist' : 'sword';
}
export function swingOf(w) { const f = weaponFam(w); return f === 'mace' ? ['swing_mace', 1] : f === 'axe' ? ['swing_axe', 1] : f === 'pierce' ? ['swing_sword', 1.15] : f === 'sword' ? ['swing_sword', 1] : null; }
export function hitOf(w) { const f = weaponFam(w); return f === 'mace' ? 'hit_mace' : f === 'axe' ? 'hit_axe' : f === 'sword' || f === 'pierce' ? 'hit_blade' : 'hit'; }
export function beastBlowOf(kind) { // [son de l'attaque, traînée] en plus du cri beast_<espèce>_attack
  const L = FAUNA[kind] && FAUNA[kind].look, k = L ? { claw: 'bear', bite: 'wolf', charge: 'stag' }[L.blow] : kind || '';
  return /^(bear|lynx|ghoul|wyrm)$/.test(k) ? ['beast_claw', 'claw'] : /^(wolf|hound|fox|eel|boar|pig)$/.test(k) ? ['beast_bite', ''] : /^(stag|cow|goat|horse|chamois)$/.test(k) ? ['beast_charge', ''] : null;
}
export const BIG_BEAST = new RegExp('^(bear|wyrm|cow|horse|stag' + Object.keys(FAUNA).filter((k) => FAUNA[k].look && FAUNA[k].look.big).map((k) => '|' + k).join('') + ')$');

// Gestes de travail (instant d'un clip, audio_clips.BY_CLIP « marque:clip ») -> [son EAV-5, effet visuel (vfx3d FLIP_EL), voix « work »].
export const WORK = Object.freeze({
  'impact:chop': ['act_chop', 'wood_chips', 1], 'impact:mine': ['act_mine', 'stone_chips', 1], 'impact:pick_low': ['act_mine', 'stone_chips', 1],
  'impact:hoe': ['act_hoe_dig', 'work_dust', 1], 'impact:dig': ['act_hoe_dig', 'work_dust', 1], 'cut:harvest': ['act_harvest', 'work_dust', 1],
  'knock:build': ['act_build_hammer', 'work_dust', 1], 'scrape:saw': ['act_build_saw', 'wood_chips', 1], 'poke:chisel': ['act_build_hammer', 'stone_chips', 0],
  'poke:lay_stone': ['act_build_hammer', 'work_dust', 0], 'impact:forge_strike': ['act_anvil', 'forge_sparks', 1], 'swish:pump_bellows': ['act_forge_bellows', '', 0],
  'squirt:quench': ['act_forge_quench', 'cauldron_steam', 0], 'cut:butcher': ['act_cook_chop', '', 0], 'pot:stir': ['act_cook_stir', 'cauldron_steam', 0],
  'pot:cook_stir': ['act_cook_stir', 'cauldron_steam', 0], 'cut:cook_chop': ['act_cook_chop', '', 0]
});

// Temps : boucle de vent selon le temps et la zone, pluie selon l'intensité, tonnerre proche (v 1-2) ou lointain (3-4).
const WIND_T = ['amb_wind_low', 'amb_wind_mid', 'amb_wind_high']; // EAV-6 (v22.2) : par beau temps, le vent mesuré par le moteur (tier 0..2, audio_elem)
export function windBed(weather, zone, tier = -1) { // [clé, facteur de gain] ; weather : 0 clair, 1 brouillard, 2 pluie, 3 orage, 4 neige
  if (weather <= 1 && tier >= 0 && !(zone >= 4 && tier < 2)) return [WIND_T[tier], weather === 1 ? 0.6 : 1]; // sommets : la falaise tant qu'il ne forcit pas
  return weather === 4 ? ['amb_wind_blizzard', 1] : weather === 3 ? ['amb_storm', 1] : weather === 2 ? ['amb_wind_gusts', 1] : weather === 1 ? ['amb_wind_breeze', 0.6] : zone >= 4 ? ['amb_wind_cliff', 1] : ['amb_wind_breeze', 1];
}
export function rainBed(weather, k) { return weather === 2 ? [k < 0.5 ? 'amb_rain_drizzle' : 'amb_rain_downpour', k < 0.5 ? 0.35 : 0.5] : null; } // l'orage a sa pluie dans amb_storm
export function thunderKey(v) { return (v | 0) <= 2 ? 'amb_thunder_near' : 'amb_thunder_far'; }

// Lit du lieu : intérieur (taverne, forge) sur A.loc, sinon la zone (1 village, 2 bois, 3 marais, 4 ruines, 5 sommets), la nuit dehors.
const ZONE_BED = ['', 'amb_sur_village', 'amb_sur_forest', 'amb_sur_swamp', 'amb_sur_ruins', 'amb_sur_mountain'];
export function placeBed(zone, night, loc) {
  if (loc === 'tavern' || loc === 'inn' || loc === 'tavern_port') return ['amb_sur_tavern', 1];
  if (loc === 'smithy') return ['amb_sur_forge', 1];
  if (night && zone !== 5) return ['amb_sur_night', 0];
  return ZONE_BED[zone | 0] ? [ZONE_BED[zone | 0], 0] : null;
}
export function crowdBed(loc, zone, n) { // foule : 0,25 × densité (habitants à moins de 15 m, 8 = plein)
  const k = loc === 'market' ? 'amb_crowd_market' : loc === 'tavern' || loc === 'inn' || loc === 'tavern_port' ? 'amb_crowd_tavern' : zone === 1 ? 'amb_crowd_village' : '';
  return k && n > 0 ? [k, 0.25 * Math.min(1, n / 8)] : null;
}

// Panoramique par famille : [distance de référence (m), atténuation] ; voix 2 m, grosses bêtes 4 m, pas et escalade 1,5 m.
export function shapeOf(key, big) {
  const k = key || '';
  if (/^beast_/.test(k)) return [big ?? BIG_BEAST.test(k.split('_')[1]) ? 4 : 2.5, 0.7];
  if (/^(npc_|vo_)/.test(k)) return [2, 1];
  if (/^(step_|act_climb)/.test(k)) return [1.5, 1.3];
  return [2.5, 1];
}
