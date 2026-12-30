// www/src/pocket.js — Quand ça ne tient plus (pur, headless). Le sac porté donne les cases (bags.js, bag_fit.js) ; sans sac, il ne reste que
// les poches et la ceinture : huit cases. Le trop-plein tombe à ses pieds, le dernier ramassé d'abord, la gourde et la ceinture en tout
// dernier : un vrai tas (ground.js), à reprendre plus tard. Tenus par leurs cases : le héros, ses compagnons, et qui est né sans sac
// (e.nosac = 1 : création, inconnu débarqué). Une vieille partie reçoit d'abord un sac à sa taille (bag_fit.settleBag).
// Un habitant sans sac qui a deux peaux et des tendons s'en lace un lui-même (stepPocket.sew, chaque heure) : la recette du héros.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { itemInfo, dropItem } from './inventory.js';
import { isSkin, hasBag, SEW_BOOK } from './surv_items.js';
import { POCKETS } from './bags.js'; import { cellsOf } from './bag_grid.js';
import { strictBag, openBag, looseOf, fitsWith, settleBag, bagOf } from './bag_fit.js';

const N = {}, FL = MATH_CAPS.FLAGS, BAG = SEW_BOOK.find((r) => r.id === 'hidebag');
export const POCKET = Object.freeze({ cells: POCKETS.w * POCKETS.h });
export const sackless = (e) => !!(e && e.nosac && !hasBag(e.inv));

// « Sac en peau : il manque une peau et des tendons. », ou qu'il y a de quoi le faire.
const lack = (inv) => { const q = hasBag.need(inv), L = [...(q.skin ? [q.skin > 1 ? 'deux peaux' : 'une peau'] : []), ...(q.sinew ? ['des tendons'] : [])]; return L.length ? `Sac en peau : il manque ${L.join(' et ')}.` : 'Tu as de quoi te faire un sac en peau, à l\'Atelier.'; };

// Ce que tiennent les poches ou le sac : { used, cells, over } (cases prises, cases en tout, ce qui ne tient pas).
export function pocketOf(s, i) { const v = openBag(s, i); return { used: v.used, cells: v.cells, over: v.over.length > 0, bag: v.bag }; }

// Chaque minute, pour chaque être tenu par ses cases (stepPocket.all) : le trop-plein tombe. Retourne [[clé, nombre]…] tombés (événement « pocket » : hud, son du tas).
export function stepPocket(s, i = s.playerIdx) {
  if (i < 0 || s.combat || !strictBag(s, i)) return null; // en plein combat, on serre tout contre soi
  settleBag(s, i); if (fitsWith(s, i)) return null;
  const out = [], belt = s.ext[i].belt || [], L = looseOf(s, i), tied = (q) => isSkin(q.k) || belt.includes(q.k), O = [...L.filter(tied), ...L.filter((q) => !tied(q))], less = {}; let ok = false; // une gorgée change la clé de la gourde, qui repasse en fin de liste : l'ordre seul ne suffit pas
  for (let j = O.length - 1; j >= 0 && !ok; j--) for (let { k, n } = O[j], st = cellsOf(k).st; n > 0 && !ok;) { const m = n % st || st; n -= m; less[k] = (less[k] | 0) - m; ok = fitsWith(s, i, less); }
  const bag = bagOf(s, i); for (const k in less) { const r = dropItem(s, i, k, -less[k]); if (r.ok) out.push([k, r.n]); }
  if (out.length) s.events.push({ t: 'pocket', idx: i, items: out, bag, tick: s.tick });
  return out;
}
stepPocket.all = (s) => { for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && (e.nosac || e.follow || i === s.playerIdx)) stepPocket(s, i); } }; // héros, compagnon ou miséreux : la même règle
// Ce que dit l'inventaire de celui qui n'a pas de sac.
stepPocket.line = (s, i) => (sackless(s.ext[i]) ? `Sans sac, rien que tes poches. ${lack(s.ext[i].inv)}` : '');
stepPocket.said = (items, bag = '') => { const L = items.map(([k, n]) => (n > 1 ? n + ' × ' : '') + itemInfo(k).label.toLowerCase()); return `${bag ? 'Ton sac est plein' : 'Tes poches sont pleines'} : ${L.join(', ')} à tes pieds.${bag ? '' : ' Une besace ou un sac en peau de bête aiderait.'}`; };
// Après avoir dépecé (gameplay.js) : ce qui manque encore au sac en peau, tant qu'on n'a pas de sac et qu'on tient au moins une peau.
stepPocket.tip = (s, i) => { const e = s.ext[i]; return sackless(e) && hasBag.need(e.inv).skin < 2 ? '. ' + lack(e.inv) : ''; };
// Chaque heure, hors combat : l'habitant sans sac qui a de quoi s'en lace un. Retourne le nombre de sacs faits.
stepPocket.sew = (s) => {
  if (s.combat) return 0; let k = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (i === s.playerIdx || !sackless(e)) continue;
    const v = hasBag.need(e.inv).vi; if (v < 0 || (getNpc(s, i, N).bitFlags & (FL.ALIVE | FL.BEAST | FL.ASLEEP)) !== FL.ALIVE) continue;
    if (BAG.vars[v].make(s, i).ok) { k++; s.events.push({ t: 'crafted', idx: i, out: 'hidebag', cat: 'tool', n: 1, tick: s.tick }); }
  }
  return k;
};
