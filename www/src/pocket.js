// www/src/pocket.js — Sans sac (pur, headless). Qui n'a pas de besace ne porte que ce que tiennent ses mains et sa ceinture : SIX objets
// différents d'au moins cent grammes, dix kilos en tout. Ce qu'il a sur lui (arme au fourreau, habit, casque) ne compte pas, ni les menues
// choses (clé, fil, herbes, linge). Le surplus tombe à ses pieds, le dernier ramassé d'abord : un vrai tas (ground.js), à reprendre plus tard.
// e.nosac = 1 : né sans sac (création, inconnu débarqué) ; une besace dans l'inventaire (achetée au marchand, cousue à l'Atelier, trouvée)
// lève la limite, la perdre la rend. Les parties d'avant n'ont pas nosac : rien ne change pour elles.
import { itemInfo, dropItem, ITEM_SLOTS } from './inventory.js';

export const POCKET = Object.freeze({ kinds: 6, grams: 10000, small: 100 });
export const sackless = (e) => !!(e && e.nosac && !((e.inv && e.inv.satchel) > 0));

// Ce que tiennent les mains et la ceinture : { list: [[clé, nombre, grammes l'un]…] dans l'ordre où c'est venu, kinds, grams, over }.
export function pocketOf(s, i) {
  const e = s.ext[i] || {}, inv = e.inv || {}, g = e.gear || {}, worn = {}, list = []; let grams = 0, kinds = 0;
  for (const k of ITEM_SLOTS) if (g[k]) worn[g[k]] = 1;
  for (const k in inv) {
    const n = (inv[k] | 0) - (worn[k] | 0); if (n <= 0) continue;
    const gr = itemInfo(k).grams | 0; grams += gr * n; if (gr >= POCKET.small) kinds++;
    list.push([k, n, gr]);
  }
  return { list, kinds, grams, over: kinds > POCKET.kinds || grams > POCKET.grams };
}

// Chaque minute, pour le héros sans sac : le trop-plein tombe. Retourne [[clé, nombre]…] tombés (événement « pocket » : hud, son du tas).
export function stepPocket(s, i = s.playerIdx) {
  if (i < 0 || s.combat || !sackless(s.ext[i])) return null; // en plein combat, on serre tout contre soi
  const P = pocketOf(s, i); if (!P.over) return null;
  const out = []; let { kinds, grams } = P;
  for (let j = P.list.length - 1; j >= 0 && (kinds > POCKET.kinds || grams > POCKET.grams); j--) {
    const [k, n, gr] = P.list[j]; if (gr < POCKET.small) continue;
    const m = kinds > POCKET.kinds ? n : Math.min(n, Math.ceil((grams - POCKET.grams) / gr)), r = dropItem(s, i, k, m); if (!r.ok) continue;
    grams -= gr * r.n; if (r.n >= n) kinds--; out.push([k, r.n]);
  }
  if (out.length) s.events.push({ t: 'pocket', idx: i, items: out, tick: s.tick });
  return out;
}
// Ce que dit l'inventaire de celui qui n'a pas de sac.
stepPocket.line = (s, i) => { if (!sackless(s.ext[i])) return ''; const P = pocketOf(s, i); return `Sans sac : mains et ceinture, ${P.kinds}/${POCKET.kinds} objets, ${(P.grams / 1000).toFixed(1).replace('.', ',')}/${POCKET.grams / 1000} kg`; };
stepPocket.said = (items) => { const L = items.map(([k, n]) => (n > 1 ? n + ' × ' : '') + itemInfo(k).label.toLowerCase()); return `Tes mains sont pleines : ${L.join(', ')} à tes pieds. Une besace aiderait.`; };
