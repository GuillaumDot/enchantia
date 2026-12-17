// www/src/gest_trade.js — Les gestes de travail de chaque métier réel (pur : 0 Three, 0 DOM, 0 aléa). Le rôle lu sur le corps (npcRole)
// ne dit pas tout : un « paysan » de bourg est meunier, pêcheur, bûcheron, mineur ou maçon selon livelihood.tradeOf (le lieu, la maison,
// le port, la mine). Chaque métier a ses boucles (clips_work, clips_task, clips_trade, ou du modèle .glb), tenues 20 min chacune ; chaque
// être les fait dans son propre ordre (sa graine) : deux meuniers voisins ne portent pas le sac au même moment.
import { MJ_WORK } from './mine_jobs.js';
// Métier (livelihood.TRADES) -> boucles de travail ; les métiers de la mine (mine_jobs.MJ_WORK) : piqueur, boiseur, herscheur, trieuse, porion, galibot
export const TRADE_WORK = Object.freeze({ ...MJ_WORK,
  peasant: ['hoe', 'gather', 'pitch_hay', 'dig', 'carry'], farmer: ['hoe', 'harvest', 'sow', 'pitch_hay', 'dig'], miller: ['carry_sack', 'pour_grain', 'crank', 'sweep'],
  smith: ['forge_hammer', 'pump_bellows', 'sharpen', 'quench', 'tend_fire'], mason: ['chisel', 'lay_stone', 'build', 'carry_heavy'], fisher: ['mend_net', 'haul_net', 'fish_wait', 'gut_fish'],
  logger: ['chop', 'saw', 'stack_logs', 'carry_heavy'], miner: ['mine', 'pick_low', 'dig', 'carry_heavy'], hunter: ['skin_hide', 'fletch', 'sharpen', 'crouch'],
  groom: ['curry_horse', 'muck_out', 'pitch_hay', 'carry'], merchant: ['count_coins', 'weigh_goods', 'talk', 'arms_crossed'], innkeeper: ['wipe_mug', 'pour_ale', 'carry', 'sweep'],
  priest: ['pray', 'bless', 'read', 'talk'], herbalist: ['grind_mortar', 'gather', 'hang_herbs', 'stir'], mage: ['trace_rune', 'read', 'meditate', 'think'],
  watch: ['guard', 'hands_behind', 'hand_on_hilt', 'arms_crossed'], scout: ['hands_hips', 'guard', 'read_map', 'hand_on_hilt'], soldier: ['drill', 'guard', 'hand_on_hilt', 'sharpen'],
  home: ['sweep', 'knead', 'wash', 'stir', 'beat_rug', 'spin_wool'], beggar: ['beg', 'rattle_cup'], child: ['gather', 'carry', 'sweep', 'sow'],
  mayor: ['read_scroll', 'talk', 'hands_behind', 'arms_crossed'], court: ['hands_behind', 'read_scroll', 'think', 'arms_crossed'] // le maire au panneau (mayor.js) ; la cour (royals.js : chacun ses gestes, ROLE_WORK)
});
// Rôles que tradeOf ne distingue pas (roulier, roi, archer des pillards…) -> boucles de travail
export const ROLE_WORK = Object.freeze({ carter: ['check_wheel', 'tie_load', 'carry_heavy', 'hands_hips'], king: ['hands_behind', 'read_scroll', 'think', 'arms_crossed'],
  consort: ['bless', 'talk', 'pray', 'hands_behind'], prince: ['drill', 'guard', 'hand_on_hilt', 'hands_behind'], dowager: ['pray', 'read', 'think', 'talk'],
  raider_bow: ['fletch', 'sharpen', 'crouch', 'arms_crossed'], child: TRADE_WORK.child, beggar: TRADE_WORK.beggar });
const REFINE = /^(farmer|smith|hunter|merchant|priest|guard|scout|scholar|mayor)$/; // rôles que le métier réel précise

// Boucle de travail de i (role : npcRole ; trade : tradeOf ; slot : tranche de 20 min), ou null si ni le métier ni le rôle n'en ont.
export function workOf(role, trade, i, slot) {
  const L = (REFINE.test(role || '') && TRADE_WORK[trade]) || ROLE_WORK[role]; if (!L) return null;
  const n = L.length, h = Math.imul((i | 0) + 1, 0x9e3779b1) >>> 0, off = h % n, back = (h >>> 9) & 1; // son ordre : un départ, un sens
  return L[(off + (back ? n - 1 : 1) * (slot >>> 0)) % n];
}
