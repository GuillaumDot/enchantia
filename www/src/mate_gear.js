// www/src/mate_gear.js — Équiper les siens (pur, 0 DOM/Three/aléa). Avant, une recrue gardait à vie la fourche et la chemise avec lesquelles
// on l'avait engagée. Ici : tendre un objet de la main à la main (le poids compte, il faut être près, jamais en plein combat), lui faire
// porter le meilleur de ce qu'on a, reprendre ce qu'elle porte. Ce qu'on lui a prêté (ext.lent) se reprend sans un mot ; ce qui était à
// elle, elle le donne, mais ça lui pèse. Qui te quitte rend le prêté (handOver.settle, une fois la minute). Interface : ui_mate_gear.js.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { itemInfo, listInventory, equipItem, unequipSlot, compareItem, ITEM_SLOTS } from './inventory.js';
import { loadOf } from './body.js';
import { isMate } from './squad.js';
import { dropAt } from './ground.js';
import { ownGear as own } from './gear_sets.js'; import { fitsWith } from './bag_fit.js';

const FL = MATH_CAPS.FLAGS, A = {}, B = {}, P = {};
export const LEND = Object.freeze({ near: 4, load: 2, hurt: 8 }); // cases entre les deux mains ; palier de charge au-delà duquel on refuse ; loyauté perdue quand on prend ce qui était à elle
const say = (reason, text) => ({ ok: false, reason, text });

// Peut-on tendre quelque chose de a à b, là, maintenant ? '' ou la raison, en clair.
export function handWhy(s, a, b) {
  const m = a === s.playerIdx ? b : a, x = getNpc(s, a, A), y = getNpc(s, b, B);
  if (!isMate(s, m)) return 'Il ne te suit pas.';
  if (getNpc(s, m, B).bitFlags & FL.BEAST) return 'Une bête n\'a pas de mains.';
  if (s.combat) return 'Pas en plein combat.';
  getNpc(s, b, B); if (Math.max(Math.abs(x.gridX - y.gridX), Math.abs(x.gridY - y.gridY)) > LEND.near) return 'Trop loin pour se passer quoi que ce soit.';
  return '';
}

// n exemplaires de key passent de a à b (l'objet forgé garde son nom et son histoire). { ok, n, text, reason }.
export function handOver(s, a, b, key, n = 1, wear = false) { // wear : porté aussitôt (dressMate), seule la pièce remplacée demande des cases
  const why = handWhy(s, a, b); if (why) return say('hand', why); own(s, a === s.playerIdx ? b : a);
  const g = itemInfo(key).grams | 0, t = getNpc(s, b, B); if (loadOf({ ...t, carryGrams: (t.carryGrams | 0) + g * n }).lvl > LEND.load) return say('load', b === s.playerIdx ? 'Tu es trop chargé.' : 'Trop lourd pour qui porte déjà tant.');
  const sl = itemInfo(key).slot, G0 = s.ext[b].gear; if (wear && sl) s.ext[b].gear = { ...G0, [sl]: key }; const room = sl === 'bag' || fitsWith(s, b, { [key]: n }); s.ext[b].gear = G0;
  if (!room) return say('room', b === s.playerIdx ? 'Plus de place dans ton sac.' : 'Plus de place dans son sac.');
  const from = s.ext[a], to = s.ext[b]; from.inv = from.inv || {}; to.inv = to.inv || {}; let k = 0;
  for (; k < n; k++) { const it = listInventory.take(s, a, key, true); if (!it) break; if (it === true) to.inv[key] = (to.inv[key] | 0) + 1; else { it.owner = b; s.items.push(it); } }
  if (!k) return say('missing', 'Plus aucun exemplaire.');
  if (!from.inv[key]) delete from.inv[key];
  if (listInventory.owned(s, a, key) < 1) for (const q of ITEM_SLOTS) if (from.gear[q] === key) unequipSlot(s, a, q);
  listInventory.carried(s, a); listInventory.carried(s, b);
  if (b !== s.playerIdx) { const L = to.lent || (to.lent = {}); L[key] = (L[key] | 0) + k; }
  else { // elle rend : ce qu'on lui avait prêté, sans un mot ; ce qui était à elle, à contrecœur
    const L = from.lent || {}, back = Math.min(k, L[key] | 0); if (back) { L[key] -= back; if (!L[key]) delete L[key]; } if (from.lent && !Object.keys(from.lent).length) delete from.lent;
    if (k > back) { const m = getNpc(s, a, A); setNpc(s, a, { loyalty: Math.max(0, m.loyalty - LEND.hurt) }); }
  }
  s.events.push({ t: 'lend', a, idx: b, key, n: k, tick: s.tick });
  return { ok: true, n: k, text: `${itemInfo(key).label}${k > 1 ? ' ×' + k : ''}` };
}

// Il ne te suit plus (congé, faim, désertion) : ce que tu lui avais prêté et qui se porte te revient, dans ton sac s'il est à côté, sinon à terre où il
// se tient. Les soins et les vivres donnés le restent ; sur un mort, tout est sur le corps (ground.stripCorpse). Rend le nombre de ceux qui ont rendu.
handOver.settle = (s) => {
  let k = 0;
  for (let i = 0; i < s.ext.length; i++) {
    const e = s.ext[i], L = e && e.lent; if (!L || isMate(s, i)) continue; delete e.lent; const n = getNpc(s, i, {}); if (!(n.bitFlags & FL.ALIVE)) continue;
    const p = getNpc(s, s.playerIdx, {}), near = Math.max(Math.abs(n.gridX - p.gridX), Math.abs(n.gridY - p.gridY)) <= LEND.near, pile = {}, forged = [], names = []; let drop = 0;
    for (const key in L) {
      const it = itemInfo(key); if (!it.slot) continue;
      for (let q = Math.min(L[key] | 0, listInventory.owned(s, i, key)); q > 0; q--) {
        const o = listInventory.take(s, i, key, true), me = getNpc(s, s.playerIdx, P), mine = near && loadOf({ ...me, carryGrams: (me.carryGrams | 0) + (it.grams | 0) }).lvl <= LEND.load; if (!o) break; names.push(it.label);
        if (mine) { if (o === true) { const v = s.ext[s.playerIdx].inv; v[key] = (v[key] | 0) + 1; } else { o.owner = s.playerIdx; s.items.push(o); } listInventory.carried(s, s.playerIdx); } else { drop = 1; if (o === true) pile[key] = (pile[key] | 0) + 1; else forged.push(o); }
      }
      if (!e.inv[key]) delete e.inv[key]; if (listInventory.owned(s, i, key) < 1) for (const q of ITEM_SLOTS) if (e.gear[q] === key) unequipSlot(s, i, q);
    }
    if (!names.length) continue; k++; listInventory.carried(s, i); if (drop) dropAt(s, n.gridX, n.gridY, pile, { own: 1, forged });
    s.events.push({ t: 'mate_say', idx: i, k: 'give_back', text: drop ? 'Tes affaires sont là, par terre.' : 'Tiens, je te rends ce que tu m\'avais prêté.', tick: s.tick }, { t: 'lend_back', idx: i, items: names, drop, tick: s.tick });
  }
  return k;
};

// Faire porter key à la recrue m : from 'me', on le lui tend d'abord (le plus beau des exemplaires) ; 'bag', elle l'a déjà. Ce qu'elle portait à cet endroit reste dans son sac.
export function dressMate(s, m, key, from = listInventory.owned(s, m, key) > 0 ? 'bag' : 'me') {
  own(s, m); const r = from === 'bag' ? { ok: true, text: itemInfo(key).label } : handOver(s, s.playerIdx, m, key, 1, true); if (!r.ok) return r;
  const x = equipItem(s, m, key); return x.ok ? { ok: true, slot: x.slot, text: r.text, removed: x.removed } : say(x.reason, 'Elle ne peut pas porter ça.');
}

// Ce qu'elle pourrait porter à cet emplacement : [{ ...objet, from: 'me' | 'bag', up }], le mieux d'abord (up : gain sur ce qu'elle porte).
export function choicesFor(s, m, slot) {
  const main = slot === 'weapon' ? 'Dégâts' : slot === 'bag' ? 'Cases' : 'Seuil', out = [], add = (idx, from) => {
    for (const r of listInventory(s, idx)) {
      if (r.slot !== slot || (r.equipped && (from === 'bag' || (slot === 'bag' && r.n < 2)))) continue; // le sac qu'on a au dos ne se propose pas
      const c = compareItem(s, m, r.key), x = c && c.rows.find((q) => q.k === main); out.push({ ...r, from, up: x ? x.up * Math.abs(x.d) || 0 : 0 });
    }
  };
  add(m, 'bag'); add(s.playerIdx, 'me');
  return out.sort((a, b) => b.up - a.up || (a.equipped | 0) - (b.equipped | 0) || a.label.localeCompare(b.label));
}
// Ce qu'on peut lui glisser dans le sac : soins, vivres, préparations.
export const sparesOf = (s, idx) => listInventory(s, idx).filter((r) => !r.slot && /^(care|food|potion|ammo)$/.test(r.kind));
