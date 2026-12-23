// www/src/mind_goals.js — Ce qu'un habitant décide de faire maintenant (pur, 0 DOM/Three/aléa). Rien au hasard : chaque but naît
// de son état (faim, blessure, fièvre), de son métier, de sa bourse, de son caractère et de ce que le monde lui offre (demandes
// ouvertes de ses voisins, malades du bourg, mendiant sur la place, maître qui enseigne). Chaque but est noté ; le meilleur, s'il
// dépasse le seuil, devient un plan d'étapes (mind_verbs). Quand le fil « parole » est là, ce que l'habitant dit poursuivre
// (npc_goals.goalOf) pèse dans son choix : il fait ce qu'il dit. Mémoire courte s.mmem (transitoire) : on ne prie pas dix fois par jour.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { illOf } from './body.js';
import { itemInfo } from './inventory.js';
import { barterTrade } from './locations.js';
import { npcChoose } from './interact_npc.js';
import { willOf, capOf, dares, affOf, rollOf } from './mind_will.js';
import { NQ, offersNear, preyFor, spareOf, npcHave } from './npc_quests.js';
import { stallFor, orderPrice, masterFor } from './mind_trade.js';
import { walkMin } from './mind_go.js';
import { mask } from './mind_links.js';

const FL = MATH_CAPS.FLAGS, N = {}, G = {};
export const GOAL = Object.freeze({ min: 45, hungry: 150, fed: 90, hurt: 0.55, rich: 80, rest: 180 });
const FOOD = ['bread', 'roast', 'cheese', 'fish', 'egg', 'turnip', 'honey', 'berries', 'mushroom', 'milk', 'meat'];
const SRC = { plank: 'chop', stone: 'mine', ore_: 'mine', berries: 'gather', herb: 'gather', mushroom: 'gather', honey: 'gather', reed: 'gather', resin: 'gather', fish: 'fish', branch: 'deadwood', twig: 'deadwood' }; // bois mort : à la main, au pied des arbres (deadwood.js)
const YIELD = { chop: 3, mine: 1, gather: 2, fish: 1, deadwood: 2 };
const PREY = { meat: 'stag', hide: 'stag', antler: 'stag', pelt: 'wolf', tusk: 'boar', fat: 'bear' };
const TOOL = { chop: 'hatchet', mine: 'pickaxe', gather: 'sickle', fish: 'rod' };
const SELL = ['pelt', 'hide', 'sinew', 'antler', 'tusk', 'fat', 'meat', 'ore_iron', 'ore_copper', 'stone', 'plank', 'mushroom', 'berries', 'herb', 'fish', 'reed', 'resin'];
const SAYS = { buy: 'arms', learn: 'learn', sell: 'sell', heal: 'heal', food: 'eat', nurse: 'nurse', beg: 'beg', pray: 'pray' }; // goalOf (fil parole) -> nos buts
const cheb = (a, x, y) => Math.max(Math.abs(a.gridX - x), Math.abs(a.gridY - y));
const value = (k) => (barterTrade.valueOf ? barterTrade.valueOf(k) : 3);
export const edible = (inv) => FOOD.find((k) => (inv[k] | 0) > 0 && itemInfo(k).kind === 'food') || '';
const mem = (s, i) => { const M = s.mmem || (s.mmem = new Map()); let o = M.get(i); if (!o) M.set(i, o = {}); return o; };

// Plan d'une demande q pour i (ou null s'il ne peut pas) : { S, min, gain }. Il achète, récolte ou chasse, selon ce qu'il a et ce qu'il ose.
export function questPlan(s, i, q, W = willOf(s, i), C = capOf(s, i)) {
  const me = getNpc(s, i, N), g = getNpc(s, q.idx, G), k = q.kind || 'fetch', S = [{ k: 'take', j: q.idx }];
  let min = walkMin(cheb(me, g.gridX, g.gridY)), gain = q.reward + Object.keys(q.it || {}).reduce((a, x) => a + value(x) * q.it[x], 0);
  if (k === 'stalk') return null; // une bête légendaire se chasse en troupe (lgd_hunt.js)
  if (k === 'hunt') {
    if (spareOf(s, q.key) < q.n) return null; // il en resterait trop peu
    const L = preyFor(s, q, me.gridX, me.gridY); if (L.length < q.n || !dares(s, i, L[0], W)) return null;
    for (let t = 0; t < q.n; t++) S.push({ k: 'hunt', key: q.key });
    min += walkMin(cheb(me, getNpc(s, L[0], N).gridX, getNpc(s, L[0], N).gridY)) * 2 + 25 * q.n;
  } else if (k === 'visit' || k === 'deliver') {
    const d = Math.hypot(q.x - g.gridX, q.y - g.gridY); if (d > 420) return null;
    S.push({ k: 'visit' }); min += walkMin(d) * (k === 'visit' ? 2 : 1);
  } else {
    const need = q.n - npcHave(s, i, q), key = q.key === 'ore_' ? 'ore_iron' : q.key, mk = npcChoose.market;
    const sold = need > 0 && mk && Object.values(mk.STOCK).some((st) => key in st) ? stallFor(s, i, key, (s.ext[i] || {}).town ?? -1) : -1;
    if (need <= 0) { /* déjà dans le sac */ }
    else if (sold >= 0 && value(key) * need * 1.3 < q.reward * (1.1 - W.greed * 0.4)) { S.push({ k: 'buy', key, n: need, to: sold }); min += 20; gain -= Math.ceil(value(key) * need * 1.2); }
    else if (SRC[q.key]) {
      const o = SRC[q.key]; if (TOOL[o] && !C.tools[o]) { const to = q.reward >= 18 && o !== 'fish' ? stallFor(s, i, '', (s.ext[i] || {}).town ?? -1, 'smith') : -1; if (to < 0 || (me.copper | 0) < orderPrice(s, i, to, TOOL[o])) return null; S.push({ k: 'order', key: TOOL[o], to }); min += 60; gain -= 10; } // l'outil d'abord, commandé au forgeron
      for (let t = 0; t < Math.ceil(need / YIELD[o]) + 2; t++) S.push({ k: 'have' }, { k: 'env', o, key: o === 'gather' ? q.key : o === 'deadwood' ? 'dead' : '' });
      min += 25 * Math.ceil(need / YIELD[o]) + 20;
    } else if (PREY[q.key]) {
      const sp = PREY[q.key], L = spareOf(s, sp) >= Math.ceil(need / 2) ? preyFor(s, q, me.gridX, me.gridY, sp) : [];
      if (!L.length || !C.tools.skin || !dares(s, i, L[0], W)) return null;
      for (let t = 0; t < Math.ceil(need / 2); t++) S.push({ k: 'have' }, { k: 'hunt', key: sp }, { k: 'butcher' });
      min += 40 * Math.ceil(need / 2) + 30;
    } else return null;
    S.push({ k: 'have' });
  }
  S.push({ k: 'turn' });
  return { S, min, gain };
}

// Meilleur but de l'habitant i à cette heure (act = activité de son emploi du temps), ou null. -> { k, sc, S, q?, line? }
export function chooseGoal(s, i, act) {
  const n = getNpc(s, i, N), e = s.ext[i] || {}, inv = e.inv || {}, W = willOf(s, i), C = capOf(s, i), M = mem(s, i), now = s.day * 1440 + s.minute, out = [], add = (k, sc, S, o) => { if (!(M['f' + k] > now - GOAL.rest)) out.push({ k, sc, S, ...o }); }; // un but manqué attend 3 h
  const free = act === 'work' || act === 'wander' || act === 'social' || act === 'eat', said = mask('goalOf', s, i), want = said && SAYS[said.k];
  // le corps d'abord
  if (n.hunger >= GOAL.hungry) {
    const f = edible(inv); if (f) add('eat', 95, [{ k: 'eat', key: f }]);
    else if ((n.copper | 0) >= 4) add('eat', 80, [{ k: 'buy', key: 'bread', n: (n.copper | 0) >= 8 ? 2 : 1 }, { k: 'eat', key: 'bread' }]);
    else if (C.tools.gather) add('eat', 65, [{ k: 'env', o: 'gather' }, { k: 'eat', key: '' }]);
    else if (W.role === 'beggar' || !(W.brave > 0.65)) add('beg', 50, [{ k: 'beg', to: -1 }]);
  }
  const ill = illOf(n), hurt = n.hp < n.maxHp * GOAL.hurt || n.injuryFlags & 32;
  if (hurt || ill.sev >= 3) {
    if ((inv.bandage | 0) > 0 && hurt) add('heal', 92, [{ k: 'eat', key: 'bandage' }]);
    else if ((inv.herb | 0) > 0 && ill.sev) add('heal', 70, [{ k: 'eat', key: 'herb' }]);
    else if (W.role !== 'priest' && (n.copper | 0) >= 6 && M.heal !== s.day) { const to = near(s, i, e, 'priest'); if (to >= 0) add('heal', 60 + 40 * (1 - n.hp / Math.max(1, n.maxHp)), [{ k: 'heal', to }]); else M.heal = s.day; } // pas de prêtre à portée : il se repose (healBodies)
  }
  if (!free) return pick(out, want);
  if (e.nu) add('use', 85, [{ k: 'use' }]); // on lui a apporté de quoi réparer, bâtir, soigner : il s'en sert (need_use.js)
  // le métier et le caractère
  if (W.role === 'priest' && e.town !== undefined && !(e.nu && (e.nu[0] === 'remedy' || e.nu[0] === 'salve'))) { const j = sickNear(s, i, n, e); if (j >= 0) add('nurse', 55 + 30 * W.kind, [{ k: 'nurse', to: j }], { tg: j }); } // promis à un malade : il y va avec les herbes (use)
  if (W.role === 'hunter' && !C.tools.skin && (n.copper | 0) >= 6 && M.tool !== s.day) add('tool', 40, [{ k: 'buy', key: 'dagger_iron' }], { mem: 'tool' });
  const keys = W.role === 'merchant' ? [] : SELL.filter((k) => (inv[k] | 0) > 0 && !(chooseGoal.keep && chooseGoal.keep(s, i, k)) && !(M.q && M.q.key && (k === M.q.key || k.startsWith(M.q.key)))), worth = keys.reduce((a, k) => a + value(k) * inv[k], 0);
  if (worth >= 8 && M.sell !== s.day) { const to = near(s, i, e, 'merchant', 6); if (to >= 0) add('sell', 30 + 35 * W.greed + Math.min(20, worth / 3), [{ k: 'sell', keys, to }], { mem: 'sell' }); else M.sell = s.day; }
  if (act !== 'eat' && (n.level | 0) < 12 && (n.copper | 0) >= 28 && W.curious >= 0.5 && !(M.learn > s.day - 3)) { const to = want === 'learn' && said.of >= 0 ? said.of : masterFor(s, i); if (to >= 0) add('learn', 25 + 40 * W.curious, [{ k: 'learn', to }], { mem: 'learn' }); else M.learn = s.day; }
  if (W.pious >= 0.6 && M.pray !== s.day && act !== 'work') add('pray', 20 + 40 * W.pious, [{ k: 'pray' }], { mem: 'pray' });
  if (W.kind >= 0.65 && (n.copper | 0) >= 25) { const b = beggarNear(s, i, n); if (b >= 0 && M.alms !== s.day) add('alms', 20 + 30 * W.kind, [{ k: 'alms', to: b }], { mem: 'alms' }); }
  if (chooseGoal.more) for (const f of chooseGoal.more) { const g = f(s, i, act, W, C); if (g) add(g.k, g.sc, g.S, g.o); } // vendetta, expédition, apprentissage (memo_tick)
  if (want === 'arms' && said.of >= 0 && (n.copper | 0) >= 30) add('arms', 50, [{ k: 'order', key: C.w.range > 1 ? 'bow_iron' : 'sword_iron', to: said.of }], { mem: 'arms' });
  // les demandes des voisins (même système que le héros)
  if ((act === 'work' || act === 'wander') && !(M.qt > s.day * 1440 + s.minute - 120) && (s.nq ? s.nq.size : 0) + (s.nqr ? s.nqr.size : 0) < NQ.max) {
    M.qt = s.day * 1440 + s.minute;
    let best = null;
    const O = offersNear(s, i);
    for (let c = 0; c < Math.min(6, O.length); c++) { // six demandes au plus, tour à tour (le budget de la minute)
      const { j, q } = O[(c + i * 7 + s.day) % O.length], P = questPlan(s, i, q, W, C); if (!P) continue;
      const rel = Math.min(2, P.gain / (10 + (n.copper | 0) * 0.25)), sc = 30 + 25 * rel * (0.6 + W.greed) - 30 * W.sloth + affOf(s, i, j) / 4 - P.min / 30 + (W.rich ? -10 : 0);
      if (!best || sc > best.sc) best = { k: 'quest', sc, S: P.S, j, min: P.min };
    }
    if (best) out.push(best);
  }
  return pick(out, want);
}

function pick(out, want) {
  let best = null;
  for (const o of out) { const sc = o.sc + (want && (o.k === want || (want === 'eat' && o.k === 'eat')) ? 25 : 0); if (sc >= GOAL.min && (!best || sc > best.sc)) best = { ...o, sc }; }
  return best;
}

// Prêtre, marchand… du bourg, sinon le plus proche à 120 cases (cu : qui a de quoi payer) ; -1 si aucun.
const near = (s, i, e, role, cu = 0) => { const j = stallFor(s, i, '', e.town ?? -1, role, 40, cu); return j >= 0 ? j : stallFor(s, i, '', -1, role, 120, cu); };
// Malade ou blessé du bourg (le plus mal en point), pour le prêtre ; -1 si personne.
function sickNear(s, i, n, e) {
  let best = -1, bw = 0;
  for (let j = 0; j < s.npcCount; j++) {
    const o = getNpc(s, j, G), ej = s.ext[j]; if (j === i || !ej || ej.town !== e.town || !(o.bitFlags & FL.ALIVE) || o.bitFlags & (FL.PLAYER | FL.BEAST)) continue;
    const w = (1 - o.hp / Math.max(1, o.maxHp)) * 2 + illOf(o).sev / 4 + (o.injuryFlags & 32 ? 1 : 0); if (w > 0.9 && w > bw && (o.copper | 0) >= 6) { bw = w; best = j; }
  }
  return best;
}
// Mendiant à moins de 15 cases ; -1 sinon.
function beggarNear(s, i, n) {
  for (const j of rollOf(s).role.beggar || []) { const o = getNpc(s, j, G); if (j !== i && o.bitFlags & FL.ALIVE && cheb(n, o.gridX, o.gridY) <= 15 && (o.copper | 0) < 5) return j; }
  return -1;
}
chooseGoal.mem = mem;
chooseGoal.keep = null; // (s, i, objet) -> vrai : gardé pour les voisins, pas pour l'étal (barter_life.js)
chooseGoal.more = []; // buts proposés par d'autres modules : f(s, i, act, W, C) -> { k, sc, S, o } ou null
