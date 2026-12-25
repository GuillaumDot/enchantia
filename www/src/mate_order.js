// www/src/mate_order.js — Les ordres de camp (pur, 0 DOM/Three/aléa) : dormir, faire un feu, se soigner, soigner le héros, camper, manger,
// debout. On les donne à toute l'escouade par le panneau d'ordres (ui_squad.js) ou à l'un des siens en lui parlant (choix « mo:* », rangés
// sous « Ordres »). Ce sont des gestes qu'on fait et qu'on finit, pas des positions (squad.ORDERS) : ils n'écrivent rien dans ext.order. Chacun
// répond à sa façon ; un ordre impossible est grisé et dit pourquoi. Tout ordre de marche réveille celui qui dort et lève le camp (giveOrder.rouse).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { mates, selected, giveOrder } from './squad.js';
import { sendOn } from './mate_go.js';
import { bedOf, bedDown, bedUp } from './mate_bed.js';
import { askFire } from './mate_fire.js';
import { askHeal, unwell, dress, kitFor } from './mate_heal.js';
import { needsCare, kitOf } from './mate_care.js';
import { waitState, campSet } from './camp_set.js';
import { hearthLit } from './hearth.js';
import { stepCamp } from './npc_camp.js';
import { WARD } from './mate_watch.js';
import { discLevel, D } from './disciplines.js';
import { useItem } from './inventory.js';
import { townCell } from './settlement.js';
import { askOf, bagOf, bump } from './mate_ask.js';
import { orderSay } from './mate_order_lines.js';
import { mateTrain } from './train_hero.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const CAMP_ORDERS = Object.freeze([
  { k: 'sleep', label: 'Dormir', hint: 'Se couche, près du feu', g: '☾' }, { k: 'up', label: 'Debout', hint: 'Réveille les dormeurs', g: '☀' },
  { k: 'fire', label: 'Faire un feu', hint: 'Va au bois s\'il le faut', g: '🔥' }, { k: 'camp', label: 'Camper', hint: 'On s\'installe ici', g: '⛺' },
  { k: 'heal', label: 'Se soigner', hint: 'Panse ses plaies', g: '✚' }, { k: 'healme', label: 'Me soigner', hint: 'Panse les tiennes', g: '❤' }, { k: 'eat', label: 'Manger', hint: 'Son sac, sinon le tien', g: '🍖' }, { k: 'train', label: 'S\'exercer', hint: 'Mannequin ou cible', g: '🎯' }].map(Object.freeze));
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const beast = (s, i) => (getNpc(s, i, N).bitFlags & FL.BEAST) !== 0;
const sleeps = (s, i) => (getNpc(s, i, N).bitFlags & FL.ASLEEP) !== 0 || !!bedOf(s, i);
const foodFor = (s, i) => bagOf(s, i) || bagOf(s, s.playerIdx);

// Pourquoi l'ordre k n'a pas de sens pour who, maintenant ('' : il en a un). Le panneau le grise et l'écrit à la place de l'aide.
export function campWhy(s, k, who) {
  const men = who.filter((i) => !beast(s, i)), me = s.playerIdx, p = getNpc(s, me, P);
  if (s.combat) return 'Pas en plein combat';
  if (k === 'sleep') return who.length && who.every((i) => sleeps(s, i)) ? 'Déjà couché' : '';
  if (k === 'up') return who.some((i) => sleeps(s, i)) ? '' : 'Personne ne dort';
  if (!men.length) return 'Aucun compagnon pour ça';
  if (k === 'fire') return hearthLit.at(s, p.gridX, p.gridY, 5) ? 'Un feu brûle déjà' : askFire.busy(s) >= 0 ? 'Le bois arrive' : '';
  if (k === 'camp') return s.wt && s.wt.wait && s.wt.wait.ask ? 'Le camp est monté' : '';
  if (k === 'heal') return men.some((i) => unwell(s, i)) ? '' : 'Personne n\'est blessé';
  if (k === 'healme') return unwell(s, me) ? '' : 'Tu n\'as rien';
  if (k === 'train') return mateTrain.why(s, men);
  return men.some((i) => foodFor(s, i)) ? '' : 'Plus rien à manger';
}

// On campe ici : le camp tient tant que le héros reste dans les parages (npc_wait, w.ask) ; le feu se fait, chacun prend sa part (npc_camp.js).
export function pitch(s, by = -1) {
  const w = waitState(s), p = getNpc(s, s.playerIdx, P), who = mates(s).filter((i) => s.ext[i].order !== 'ride' && cheb(getNpc(s, i, N), p) <= 24);
  w.x = p.gridX; w.y = p.gridY; w.m = Math.max(1, w.m | 0); w.camp = null; w.role = null; w.ask = 1;
  for (const i of who) if (/^(hold|goto|attack)$/.test(s.ext[i].order || '')) s.ext[i].order = 'follow';
  campSet(s, w, who, 'ask', by); return who.length;
}
// Le héros panse i de ses mains, jusqu'à ce que ce ne soit plus grave. Rend le nombre de soins.
export function careMate(s, i) {
  const me = s.playerIdx; if (s.combat || cheb(getNpc(s, me, P), getNpc(s, i, N)) > 1) return 0;
  let k = 0; while (k < 5 && unwell(s, i) && (!k || needsCare(getNpc(s, i, N))) && dress(s, me, i)) k++;
  if (k) bump(s, i, { op: 4, loy: 3, why: 'cared' }); return k;
}
function feed(s, i, j) { // il mange : son sac d'abord, sinon le tien
  if (getNpc(s, i, N).hunger < 40) return [false, 'eat_full'];
  const own = bagOf(s, i), f = own || bagOf(s, s.playerIdx); if (!f) return [false, 'eat_none'];
  if (!own) { const a = s.ext[s.playerIdx].inv, b = s.ext[i].inv || (s.ext[i].inv = {}); if (!--a[f]) delete a[f]; b[f] = (b[f] | 0) + 1; s.events.push({ t: 'mate_given', idx: i, from: s.playerIdx, key: f, tick: s.tick }); }
  return [!!useItem(s, i, f).ok, 'eat'];
}
const healer = (s, L) => { const p = getNpc(s, s.playerIdx, P), v = (i) => (kitOf(s, i) ? 40 : 0) + discLevel(s, i, D.REMEDES) - cheb(getNpc(s, i, N), p) * 2; return L.slice().sort((a, b) => v(b) - v(a))[0]; };

// L'ordre k à who (la sélection du panneau). Rend { ok, text (en bas de l'écran), say: [[qui, sa réplique]] }.
export function orderCamp(s, k, who = selected(s)) {
  const o = CAMP_ORDERS.find((x) => x.k === k), why = !o ? 'Ordre inconnu.' : !who.length ? 'Aucune recrue à commander.' : campWhy(s, k, who); if (why) return { ok: false, text: why, say: [] };
  const men = who.filter((i) => !beast(s, i)), say = [], me = s.playerIdx; let n = 0, j = 0; const tell = (i, r) => { if (r.ok) n++; if (r.text) say.push([i, r.text]); j++; };
  if (k !== 'sleep' && k !== 'up') for (const i of men) if (sleeps(s, i) && (k !== 'heal' || unwell(s, i))) bedUp(s, i, 'order', true);
  if (k === 'sleep') { for (const i of who) if (!sleeps(s, i)) tell(i, bedDown(s, i, false, j)); }
  else if (k === 'up') { for (const i of who) if (bedUp(s, i, 'order', true)) tell(i, { ok: true, text: beast(s, i) ? '' : orderSay(s, i, 'up_order', j) }); }
  else if (k === 'fire') { const r = askFire(s, men); tell(r.by, r); }
  else if (k === 'camp') { n = pitch(s, men[0]); const p = getNpc(s, me, P); for (const i of men.slice(0, 2)) say.push([i, orderSay(s, i, townCell(p.gridX, p.gridY) ? 'camp_town' : 'camp', j++)]); }
  else if (k === 'heal') { for (const i of men) if (unwell(s, i)) tell(i, askHeal(s, i, i, j)); }
  else if (k === 'healme') { const i = healer(s, men); tell(i, askHeal(s, i, me)); }
  else if (k === 'train') { for (const i of men) { const [ok, l] = mateTrain(s, i, (st, a, w) => orderSay(st, a, w)); tell(i, { ok, text: orderSay(s, i, l, j) }); } }
  else for (const i of men) { const [ok, l] = feed(s, i, j); tell(i, { ok, text: orderSay(s, i, l, j) }); }
  s.events.push({ t: 'squad_order', k, who: who.slice(), tick: s.tick });
  return { ok: n > 0, text: n > 0 ? `${n > 1 ? n + ' compagnons' : 'Un compagnon'} : ${o.label.toLowerCase()}` : say.length ? say[0][1] : 'Rien à faire.', say };
}

// Le dialogue d'une recrue : [{ k: 'mo:sleep', label, off }] ; sa propre demande du même sujet (mate_ask) les remplace.
const TALK = { sleep: 'Va dormir.', fire: 'Fais-nous un feu.', camp: 'On campe ici.', heal: 'Soigne-toi.', care: 'Laisse-moi te panser.', healme: 'Soigne-moi.', eat: 'Mange un morceau.', train: 'Exerce-toi un peu.' };
const CLOSE = /^(sleep|camp|fire|heal|healme|train)$/;
export function orderChoices(s, i) {
  const e = s.ext[i]; if (!e || !e.follow || beast(s, i) || s.combat) return [];
  const q = askOf(s, i), me = s.playerIdx, L = [i], out = [], add = (k, off = false) => out.push({ k: 'mo:' + k, label: TALK[k], off, low: true, fam: 'team', top: 1 });
  if (!(q && q.k === 'sleep')) add('sleep');
  if (!(q && q.k === 'fire') && !campWhy(s, 'fire', L)) add('fire');
  if (!campWhy(s, 'camp', L)) add('camp');
  if (!(q && q.k === 'heal') && unwell(s, i)) { add('heal'); if (kitFor(s, me, i)) add('care'); }
  if (unwell(s, me)) add('healme');
  if (!(q && (q.k === 'food' || q.k === 'meal')) && getNpc(s, i, N).hunger >= 60 && foodFor(s, i)) add('eat');
  if (!campWhy(s, 'train', L)) add('train');
  return out;
}
export function orderChoose(s, i, k) {
  if (!k.startsWith('mo:')) return null;
  const a = k.slice(3); if (a === 'care') return { text: careMate(s, i) ? orderSay(s, i, unwell(s, i) ? 'heal_out' : 'heal_done') : 'Approche, je n\'y arrive pas d\'ici.' };
  const r = orderCamp(s, a, [i]), own = r.say.find((x) => x[0] === i); return { text: own ? own[1] : r.text, close: r.ok && CLOSE.test(a) };
}

// Branché une fois (mate_answer.installMateAsk) : un ordre de marche réveille, fait lâcher la course en cours et lève le camp ; avant de dormir, on panse.
export function installMateOrders() {
  giveOrder.rouse = (s, who, k) => {
    for (const i of who) { bedUp(s, i, 'order', true); sendOn.drop(s, i); const M = s.wt && s.wt.mate; if (M && M.heal) delete M.heal[i]; if (M && M.fire && M.fire.by === i) M.fire = null; }
    const w = s.wt && s.wt.wait; if (w && k !== 'hold') { delete w.ask; w.role = null; }
  };
  stepCamp.wake.beds = bedUp.all; WARD.tuck = (s, list) => dress.all(s, list);
}
