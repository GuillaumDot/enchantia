// www/src/inn_stay.js — Une nuit à l'auberge (pur, 0 DOM/Three/aléa). Le roulier qui monte au relais pour la nuit (cart_halt : c.hn)
// ne dort plus sur son banc : il dételle, entre à l'auberge, paie la soupe et le lit sur la bourse de la charrette (à la caisse du bourg
// dont le relais dépend, comme ce qu'il y charge), soupe, se couche, et ressort à l'aube reprendre les rênes. Sans le sou : le banc,
// comme avant. Au péage et au camp des rouliers (pas d'auberge), rien ne change. État : c.inn = [jour, payé, soupé] (sur la charrette).
import { setNpc } from './state.js';
import { SITES } from './settle_sites.js';
import { townPay, townTake } from './economy.js';
import { haltsOf } from './cart_halt.js';
import { NEEDS } from './needs.js';
import { roomAt } from './interiors.js';
import { heart } from './settle_halls.js';

// bed : cuivres du lit ; meal : la soupe ; hungry : faim qui fait souper ; sleep : heure du coucher ; out : heures avant le départ où il
// ressort (le départ c.w est à l'aube) ; ale : chope du souper (unités du stock du bourg)
export const INN = Object.freeze({ bed: 2, meal: 1, hungry: 20, sleep: 21, out: 0.5, ale: 0.25 });

// Sa paillasse dans la salle du relais (settle_halls.js) : une case libre au pied d'un lit, une par attelage ; à défaut, le milieu du logis.
function pallet(l, id) {
  const m = heart(l), rm = roomAt(m[0], m[1]); if (!rm) return [Math.round(m[0]), Math.round(m[1])];
  const G = roomAt.level(rm, 0), F = G.free.filter((c) => !(c[0] === rm.in[0] && c[1] === rm.in[1]) && !(c[0] === rm.in[0] - rm.d[0] && c[1] === rm.in[1] - rm.d[1])), B = F.filter((c) => G.items.some((q) => q.use === 'bed' && Math.max(Math.abs(q.cx - c[0]), Math.abs(q.cy - c[1])) === 1)), L = B.length ? B : F;
  const q = L.length ? L[Math.abs(id) % L.length] : rm.in; return [q[0], q[1]];
}

// Le relais où l'attelage c passe la nuit, s'il y a une auberge : { site, town, at: [x, y] (dans ses murs) } ; sinon null.
export function innOf(c) {
  if (!c || !c.hb || !c.hn || !(c.hs > 0)) return null;
  const t = SITES[c.hs - 1]; if (!t || t.kind !== 'inn') return null;
  const l = (t.lots || []).find((q) => /^tavern/.test(q.key)); if (!l) return null;
  const st = haltsOf(c.r).find((q) => q.i === c.hs - 1);
  return { site: t.key, town: st ? st.town : -1, at: pallet(l, c.id | 0) };
}

// Crochet carter.stepCarter (stepCarter.inn) : true tant que le meneur i est à l'auberge (l'attelage attend dans la cour).
export function innStay(s, c, i, n, hour) {
  const I = innOf(c); if (!I) { if (c.inn) delete c.inn; return false; }
  const now = s.day * 24 + hour + s.minute % 60 / 60;
  if (c.w !== undefined && now >= c.w - INN.out) { if (c.inn) { delete c.inn; s.events.push({ t: 'inn', idx: i, id: c.id, k: 'out', site: I.site, tick: s.tick }); } return false; } // l'aube : il ressort atteler
  if (!c.inn) {
    if ((c.c || 0) < INN.bed) return false; // pas de quoi payer le lit : le banc
    c.c -= INN.bed; if (I.town >= 0) townPay(s, I.town, INN.bed);
    c.inn = [s.day, INN.bed, 0]; s.events.push({ t: 'inn', idx: i, id: c.id, k: 'in', site: I.site, paid: INN.bed, tick: s.tick });
  }
  if (!c.inn[2] && hour < INN.sleep + 2 && n.hunger > INN.hungry && (c.c || 0) >= INN.meal) { // la soupe et une chope au coin du feu
    c.c -= INN.meal; c.inn[1] += INN.meal; c.inn[2] = 1; if (I.town >= 0) { townPay(s, I.town, INN.meal); townTake(s, I.town, 'ale', INN.ale); }
    setNpc(s, i, { hunger: Math.max(0, n.hunger - NEEDS.meal), thirst: Math.max(0, (n.thirst | 0) - 30) });
    s.events.push({ t: 'inn', idx: i, id: c.id, k: 'meal', site: I.site, tick: s.tick });
  }
  if (n.gridX !== I.at[0] || n.gridY !== I.at[1]) setNpc(s, i, { gridX: I.at[0], gridY: I.at[1] });
  const e = s.ext[i]; if (e && e.home) { e.home[0] = I.at[0]; e.home[1] = I.at[1]; }
  return true;
}

// Crochet npc_routine.cart (sommeil des rouliers) : à l'auberge, il dort de INN.sleep à l'aube ; sinon le bivouac (cart_camp), ou l'horaire.
export function innSleeps(s, i, n) {
  const e = s.ext[i], L = s.w && s.w.carts, c = e && e.cart > 0 && L ? L.find((q) => q.id === e.cart) : null;
  if (c && c.inn) { const h = s.minute / 60; return h >= INN.sleep || h < 6 || n.fatigue > 200; }
  return innSleeps.prev ? innSleeps.prev(s, i, n) : undefined;
}
