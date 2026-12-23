// www/src/mind_trade.js — Échanges entre habitants (pur, 0 DOM/Three/aléa) : acheter, vendre, commander un outil ou une lame au
// forgeron, se faire soigner, prendre une leçon, faire l'aumône. Mêmes étals et mêmes prix que pour le héros (interact_npc :
// l'étal se garnit dans le stock du bourg, le prix suit la rareté), sauf l'accueil du bourg (propre au héros) remplacé par
// l'affinité entre les deux : on fait un geste pour un ami. Tout se paie, rien ne sort de nulle part : le forgeron prend son fer et
// ses planches dans le stock du bourg, forge avec la même fonction que le héros (crafting.craftGear) et vend ce qu'il a forgé.
import { MATH_CAPS } from './data_world.js';
import { WEAPON_MATRIX } from './data_gear.js';
import { getNpc, setNpc } from './state.js';
import { npcChoose } from './interact_npc.js';
import { barterTrade } from './locations.js';
import { marketValue, stockShop } from './economy.js';
import { craftGear } from './crafting.js';
import { equipItem } from './inventory.js';
import { cureIll } from './body.js';
import { affOf, favor, rollOf } from './mind_will.js';

const FL = MATH_CAPS.FLAGS, N = {}, A = {}, B = {};
export const TRADE = Object.freeze({ heal: 6, lesson: 8, xp: 18, maxLvl: 15, cut: 0.6 });
const TOOL_IN = { hatchet: { ingot_iron: 1, plank: 1 }, pickaxe: { ingot_iron: 2, plank: 1 }, sickle: { ingot_iron: 1, plank: 1 }, rod: { plank: 1, reed: 2 } };
const value = (k) => (barterTrade.valueOf ? barterTrade.valueOf(k) : 3);
const inv = (s, i) => { const e = s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 }); return e.inv || (e.inv = {}); };
const live = (s, j) => !!(getNpc(s, j, N).bitFlags & FL.ALIVE);
const pay = (s, a, b, c) => { const x = getNpc(s, a, A), y = getNpc(s, b, B); setNpc(s, a, { copper: (x.copper | 0) - c }); setNpc(s, b, { copper: (y.copper | 0) + c }); };
const sold = (s, a, b, c, item, n) => { if (c > 0) s.events.push(item ? { t: 'npc_trade', idx: b, from: a, c, item, n, tick: s.tick } : { t: 'npc_trade', idx: b, from: a, c, tick: s.tick }); }; // un par achat ; pas 'coin' : le tintement est celui du héros

// Prix d'un objet chez le vendeur pour cet acheteur : prix du lieu (economy.js), adouci ou durci par l'affinité (± 20 %).
export function priceFor(s, seller, buyer, key) {
  return Math.max(1, Math.ceil(marketValue(s, seller, key, value(key)) * (1 - affOf(s, seller, buyer) / 500)));
}

// Habitant du bourg `town` (ou près de i si town < 0) dont l'étal a `key` (ou le métier `role`), le plus proche de i ; -1 sinon.
export function stallFor(s, i, key, town, role = '', rad = 40, cu = 0) {
  const me = getNpc(s, i, N), mk = npcChoose.market, R = rollOf(s).role, L = [];
  for (const r of role ? [role] : Object.keys((mk && mk.STOCK) || {}).filter((x) => key in mk.STOCK[x])) for (const j of R[r] || []) {
    if (j === i) continue;
    const e = s.ext[j], n = getNpc(s, j, A); if (!e || !(n.bitFlags & FL.ALIVE) || e.follow || (n.copper | 0) < cu) continue;
    if (town >= 0 ? e.town !== town : Math.max(Math.abs(n.gridX - me.gridX), Math.abs(n.gridY - me.gridY)) > rad) continue;
    L.push([Math.hypot(n.gridX - me.gridX, n.gridY - me.gridY) + (r === 'merchant' && stallFor.away ? stallFor.away(s, j) : 0), j]); // celui qui est à son étal d'abord
  }
  L.sort((a, b) => a[0] - b[0]);
  for (const [, j] of L) { if (!key || role) return j; mk.shop(s, j); if ((s.ext[j].inv[key] | 0) > 0) return j; } // l'étal se garnit d'abord (une fois par jour, dans le stock du bourg), du plus proche au plus loin
  return -1;
}

// buyer achète n × key à seller. -> { ok, n, paid }
export function npcBuy(s, buyer, seller, key, n = 1) {
  const si = inv(s, seller), bi = inv(s, buyer); let got = 0, paid = 0;
  for (; got < n && (si[key] | 0) > 0; got++) {
    const c = priceFor(s, seller, buyer, key); if ((getNpc(s, buyer, N).copper | 0) < c) break;
    si[key]--; bi[key] = (bi[key] | 0) + 1; pay(s, buyer, seller, c); paid += c;
  }
  if (!si[key]) delete si[key]; sold(s, buyer, seller, paid, key, got);
  return { ok: got > 0, n: got, paid };
}

// seller vend n × key à l'étal de buyer (prix de rachat du héros : 60 % du prix du lieu, selon la bourse de l'étal). -> { ok, n, got }
export function npcSell(s, seller, buyer, key, n = 1) {
  const si = inv(s, seller), bi = inv(s, buyer), mk = npcChoose.market; let k = 0, got = 0, why = '';
  for (; k < n && (si[key] | 0) > 0; k++) {
    why = npcSell.full ? npcSell.full(s, buyer, key) || '' : ''; if (why) break; // il en a déjà trop, ou n'en a pas l'usage (refuse.js)
    const c = mk && mk.sellPrice ? mk.sellPrice(s, buyer, key) : Math.max(1, Math.floor(marketValue(s, buyer, key, value(key)) * TRADE.cut));
    if ((getNpc(s, buyer, N).copper | 0) < c) break;
    si[key]--; bi[key] = (bi[key] | 0) + 1; pay(s, buyer, seller, c); got += c;
  }
  if (!si[key]) delete si[key]; sold(s, buyer, seller, got, key, k);
  return { ok: k > 0, n: k, got, why: k ? '' : why };
}

const needOf = (key) => { const w = WEAPON_MATRIX[key]; return TOOL_IN[key] || (w ? { ['ingot_' + w.mat]: Math.max(1, Math.ceil(w.grams / 1000)) } : null); };
// Prix d'une commande : façon (deux fois la valeur de l'objet) + matière, moins l'amitié du forgeron.
export function orderPrice(s, buyer, smith, key) {
  const need = needOf(key) || {};
  return Math.max(4, Math.ceil(value(key) * 2 + Object.keys(need).reduce((a, k) => a + value(k) * need[k], 0) * (1 - affOf(s, smith, buyer) / 500)));
}

// Commande au forgeron : un outil (hachette, pioche, serpe, canne) ou une arme forgée, payée au prix du lieu. -> { ok, key, paid }
export function commission(s, buyer, smith, key) {
  const w = WEAPON_MATRIX[key], need = needOf(key), price = orderPrice(s, buyer, smith, key);
  if (!need || !live(s, smith)) return { ok: false, why: 'none' };
  if ((getNpc(s, buyer, N).copper | 0) < price) return { ok: false, why: 'poor', price };
  const si = inv(s, smith); stockShop(s, smith, need); // fer et planches pris dans le stock du bourg
  for (const k in need) if ((si[k] | 0) < need[k]) return { ok: false, why: 'stock', price };
  const r = craftGear(s, smith, key); if (!r.ok) return { ok: false, why: r.reason, price };
  if (r.item) r.item.owner = buyer; // la lame forgée change de main (son poinçon reste celui du forgeron)
  else { si[r.out] -= 1; if (!si[r.out]) delete si[r.out]; const bi = inv(s, buyer); bi[r.out] = (bi[r.out] | 0) + 1; }
  pay(s, buyer, smith, price); sold(s, buyer, smith, price, key, 1); favor(s, buyer, smith, 3);
  if (w) equipItem(s, buyer, key);
  s.events.push({ t: 'crafted_for', idx: smith, by: buyer, key, tick: s.tick });
  return { ok: true, key, paid: price };
}

// Le prêtre (ou guérisseur) soigne : comme pour le héros, six cuivres, un tiers des PV, le sang arrêté ; une herbe s'il en a pour la fièvre.
export function npcHeal(s, healer, patient) {
  const p = getNpc(s, patient, N), fee = affOf(s, healer, patient) >= 50 ? 0 : TRADE.heal;
  if ((p.copper | 0) < fee) return { ok: false, why: 'poor' };
  if (fee) { pay(s, patient, healer, fee); sold(s, patient, healer, fee); }
  setNpc(s, patient, { hp: Math.min(p.maxHp, p.hp + Math.ceil(p.maxHp * 0.3)), injuryFlags: p.injuryFlags & ~32 });
  const hi = inv(s, healer); if ((hi.herb | 0) > 0 && (p.disease & 63)) { hi.herb--; cureIll(s, patient, 2); }
  favor(s, patient, healer, 6);
  s.events.push({ t: 'care', a: healer, d: patient, tick: s.tick });
  return { ok: true, fee };
}

// Leçon d'un maître de la même voie (combat, chasse, forge, prière…) : huit cuivres, de l'expérience, un rang de plus avec le temps.
export function npcLesson(s, master, pupil) {
  const m = getNpc(s, master, A), p = getNpc(s, pupil, N), e = s.ext[pupil];
  if (!e || (m.level | 0) <= (p.level | 0) || (p.copper | 0) < TRADE.lesson) return { ok: false };
  pay(s, pupil, master, TRADE.lesson); sold(s, pupil, master, TRADE.lesson);
  e.xp = (e.xp | 0) + TRADE.xp + ((m.level - p.level) | 0) * 2;
  let up = false; if (e.xp >= 30 + 10 * (p.level | 0) && p.level < TRADE.maxLvl) { setNpc(s, pupil, { level: p.level + 1, maxHp: p.maxHp + 6 }); e.xp = 0; up = true; }
  favor(s, pupil, master, 4);
  s.events.push({ t: 'npc_lesson', idx: pupil, by: master, up, tick: s.tick });
  return { ok: true, up };
}

// Aumône : c cuivres d'un passant à un mendiant.
export function npcAlms(s, giver, beggar, c = 1) {
  if ((getNpc(s, giver, N).copper | 0) < c + 5) return false;
  pay(s, giver, beggar, c); sold(s, giver, beggar, c); favor(s, beggar, giver, 5 * c); s.events.push({ t: 'alms', idx: giver, to: beggar, n: 1, c, tick: s.tick }); // l'âme de qui donne (soul_feed.js)
  return true;
}

// Maître de la voie de i (même classe, rang plus haut), dans son bourg d'abord, sinon à moins de 120 cases ; -1 sinon.
export function masterFor(s, i) {
  const me = getNpc(s, i, N), e = s.ext[i] || {}, cls = e.cls ?? me.primaryDisc; let best = -1, bl = me.level | 0;
  for (let j = 0; j < s.npcCount; j++) {
    const n = getNpc(s, j, A), ej = s.ext[j]; if (j === i || !ej || !(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.HOSTILE | FL.BEAST | FL.PLAYER) || ej.follow) continue;
    if ((ej.cls ?? n.primaryDisc) !== cls || (n.level | 0) <= bl + 1) continue;
    if (ej.town !== e.town && Math.hypot(n.gridX - me.gridX, n.gridY - me.gridY) > 120) continue;
    bl = n.level | 0; best = j;
  }
  return best;
}
