// www/src/gest_trade.js — Les gestes de travail de chaque métier réel (pur : 0 Three, 0 DOM, 0 aléa). Le rôle lu sur le corps (npcRole)
// ne dit pas tout : un « paysan » de bourg est meunier, pêcheur, bûcheron, mineur ou maçon selon livelihood.tradeOf (le lieu, la maison,
// le port, la mine). Chaque métier a ses boucles (clips_work, clips_task, clips_trade, ou du modèle .glb), tenues 20 min chacune ; chaque
// être les fait dans son propre ordre (sa graine) et change à sa minute : deux meuniers voisins ne portent pas le sac au même moment.
// Un geste va avec ce qu'on a devant soi (NEED) : sans enclume, le forgeron affûte ; sans personne, le marchand ne cause pas.
import { MJ_WORK } from './mine_jobs.js';
import { TX } from './textile_jobs.js';
// Métier (livelihood.TRADES) -> boucles de travail ; les métiers de la mine (mine_jobs.MJ_WORK) : piqueur, boiseur, herscheur, trieuse, porion, galibot
export const TRADE_WORK = Object.freeze({ ...MJ_WORK,
  peasant: ['hoe', 'gather', 'pitch_hay', 'dig', 'carry'], farmer: ['hoe', 'harvest', 'sow', 'pitch_hay', 'dig'], miller: ['carry_sack', 'pour_grain', 'crank', 'sweep'],
  smith: ['forge_strike', 'pump_bellows', 'sharpen', 'quench', 'tend_fire'], mason: ['chisel', 'lay_stone', 'build', 'carry_heavy'], fisher: ['mend_net', 'haul_net', 'fish_wait', 'gut_fish'],
  logger: ['chop', 'saw', 'stack_logs', 'carry_heavy'], miner: ['mine', 'pick_low', 'dig', 'carry_heavy'], hunter: ['skin_hide', 'fletch', 'sharpen', 'crouch'],
  groom: ['curry_horse', 'muck_out', 'pitch_hay', 'carry'], merchant: ['count_coins', 'weigh_goods', 'talk', 'arms_crossed'], innkeeper: ['wipe_mug', 'pour_ale', 'carry', 'sweep'],
  priest: ['pray', 'bless', 'read', 'talk'], herbalist: ['grind_mortar', 'gather', 'hang_herbs', 'stir'], mage: ['trace_rune', 'read', 'meditate', 'think'],
  watch: ['guard', 'hands_behind', 'hand_on_hilt', 'arms_crossed'], scout: ['hands_hips', 'guard', 'read_map', 'hand_on_hilt'], mapper: ['write_desk', 'read_map', 'think', 'write_desk'], soldier: ['drill', 'guard', 'hand_on_hilt', 'sharpen'], merc: ['sharpen', 'hand_on_hilt', 'drill', 'arms_crossed'],
  home: ['sweep', 'knead', 'wash', 'stir', 'beat_rug', 'spin_wool'], beggar: ['beg', 'rattle_cup'], child: ['gather', 'carry', 'sweep', 'sow'],
  mayor: ['read_scroll', 'talk', 'hands_behind', 'arms_crossed'], court: ['hands_behind', 'read_scroll', 'think', 'arms_crossed'], ...TX.work // le maire au panneau (mayor.js) ; la cour (royals.js : chacun ses gestes, ROLE_WORK)
});
// Rôles que tradeOf ne distingue pas (roulier, roi, archer des pillards…) -> boucles de travail
export const ROLE_WORK = Object.freeze({ carter: ['check_wheel', 'tie_load', 'carry_heavy', 'hands_hips'], king: ['hands_behind', 'read_scroll', 'think', 'arms_crossed'],
  consort: ['bless', 'talk', 'pray', 'hands_behind'], prince: ['drill', 'guard', 'hand_on_hilt', 'hands_behind'], dowager: ['pray', 'read', 'think', 'talk'],
  raider_bow: ['fletch', 'sharpen', 'crouch', 'arms_crossed'], child: TRADE_WORK.child, beggar: TRADE_WORK.beggar });
const REFINE = /^(farmer|smith|hunter|merchant|priest|guard|scout|scholar|mayor)$/; // rôles que le métier réel précise

// Ce qu'un geste demande sous la main ; absent d'ici : il se fait n'importe où. t : la place (work_fit.standAt) { k (modèle devant lui), soil (surface du sol,
// -1 : une chose est devant), wall (un mur devant), water }. Une forge se bat à l'enclume, une houe entre en terre, une bûche s'empile près du bois.
const on = (re) => (t) => re.test(t.k), WOOD = /^(woodpile|prop_fresh_logs|log_fallen|stump|prop_stump|tree_|dead_tree)/, FIELD = (t) => t.soil === 5, EARTH = (t) => t.soil === 0 || t.soil === 1 || t.soil === 5;
const FORGE = on(/^forge_/), FIRE = on(/^(forge_|campfire|prop_firepit|prop_brazier|brazier|int_hearth)/), ROCK = on(/^(ore_|prop_ore|rock_|rubble)/), BOARD = /^(prop_barrel|prop_crate|prop_cart|market_stall|int_table|int_bench|int_alchemy)/, LINE = /^(laundry_line|fence_wood)/;
const MASONRY = (t) => !!t.wall || /^(rubble|ruin_|wall_|rock_|pillar|statue|castle_|prop_barricade|archway)/.test(t.k), CART = on(/^prop_cart/), WET = (t) => !!t.water;
export const NEED = Object.freeze({ hoe: FIELD, sow: FIELD, harvest: FIELD, dig: EARTH, gather: (t) => EARTH(t) || /^(mushroom|haystack|ore_|prop_ore|crop_)/.test(t.k), pitch_hay: on(/^haystack/), muck_out: on(/^(haystack|fence_wood)/),
  forge_strike: FORGE, forge_hammer: FORGE, pump_bellows: FORGE, quench: FORGE, tend_fire: FIRE, chisel: MASONRY, lay_stone: MASONRY, build: (t) => MASONRY(t) || WOOD.test(t.k) || LINE.test(t.k), mine: ROCK, pick_low: ROCK,
  chop: on(WOOD), saw: on(WOOD), stack_logs: on(/^(woodpile|prop_fresh_logs|log_fallen)/), weigh_goods: on(BOARD), pour_ale: on(BOARD), pour_grain: on(BOARD), knead: on(BOARD), grind_mortar: on(BOARD), stir: (t) => FIRE(t) || BOARD.test(t.k),
  wash: (t) => WET(t) || /^(prop_well|prop_barrel|laundry_line)/.test(t.k), crank: on(/^(prop_well|forge_master)/), beat_rug: on(LINE), hang_herbs: (t) => !!t.wall || LINE.test(t.k), haul_net: WET, fish_wait: WET, check_wheel: CART, tie_load: CART,
  weave: on(/^prop_loom/), stir_vat: (t) => FIRE(t) || /^(prop_dye_vat|prop_barrel)/.test(t.k) });
const LISTS = new Map(), sure = (F) => new Set(F.filter((g) => g !== 'talk' && g !== 'curry_horse')).size; // gestes qui ne demandent personne

// Les gestes de L qui vont avec la place t, dans l'ordre. S'il en manque, de quoi varier : il balaie, il souffle, il affûte (jamais vingt minutes debout, la caisse aux bras).
const ANY = ['sweep', 'hands_hips', 'sharpen', 'arms_crossed'];
export function fitList(L, t) {
  if (!t) return L; const k = L.join() + '|' + t.k + '|' + t.soil + (t.wall ? 'w' : '') + (t.water ? 'e' : ''); let F = LISTS.get(k); if (F) return F;
  F = L.filter((g) => !NEED[g] || NEED[g](t)); const m = F.length < L.length ? 4 : 2; for (const g of ANY) if (sure(F) < m && !F.includes(g)) F.push(g);
  if (LISTS.size > 400) LISTS.clear(); LISTS.set(k, F); return F;
}

// Tranche de 20 min de l'être i : chacun change de geste à SA minute (tout le bourg basculait à la même image).
const mix = (i) => { let h = Math.imul((i | 0) + 1, 0x9e3779b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); return (h ^ (h >>> 13)) >>> 0; };
workOf.slot = (i, minute) => Math.floor((minute + ((mix(i) >>> 20) % 20)) / 20) + i;
// Un geste qui veut quelqu'un (causer) ou une bête (étriller) à portée : sans personne, le suivant. o : { th la place, near quelqu'un, beast une bête }
const alone = (g, o) => (g === 'talk' && !o.near) || (g === 'curry_horse' && !o.beast);
workOf.from = (L, at, step, o) => { const n = L.length; for (let q = 0; q < n; q++) { const g = L[(at + step * q) % n]; if (!o || !alone(g, o)) return g; } return 'hands_hips'; };

// Boucle de travail de i (role : npcRole ; trade : tradeOf ; slot : tranche de 20 min, workOf.slot ; o : la place où il est, facultatif), ou null si ni le métier ni le rôle n'en ont.
export function workOf(role, trade, i, slot, o) {
  const A = (REFINE.test(role || '') && TRADE_WORK[trade]) || ROLE_WORK[role]; if (!A) return null;
  const L = o ? fitList(A, o.th) : A, n = L.length, h = mix(i), off = (h >>> 12) % n, step = (h >>> 9) & 1 ? n - 1 : 1; // son ordre : un départ (bits hauts : les bas suivent i), un sens
  return workOf.from(L, off + step * (slot >>> 0), step, o);
}
