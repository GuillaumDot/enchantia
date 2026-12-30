// www/src/bag_fit.js — Ce que chacun a sur lui, rangé dans SON sac (pur, 0 DOM/Three/aléa). Le sac porté donne les cases (bags.js) ; ce qu'on
// porte (arme, armure, habit, sac), les armes de rechange (gear_sets.js) et la ceinture n'en prennent pas. Le héros, ses compagnons et qui
// est né sans sac (ext.nosac) sont tenus par leurs cases : le trop-plein tombe à leurs pieds (pocket.stepPocket) ; les autres habitants ont
// le reste chez eux. Une vieille partie reçoit une fois le plus petit sac où tout tient (settleBag) : rien ne se perd.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { itemInfo, listInventory, ITEM_SLOTS } from './inventory.js';
import { bestBag, wornBag, BAGS, POCKETS } from './bags.js'; import { isSkin, skinsIn } from './surv_items.js';
import { cellsOf, packIn, isFlat } from './bag_grid.js';
import { setsOf, ownGear } from './gear_sets.js';
import { wearing } from './textile.js';
import { invKg } from './heft.js';
import { npcRole } from './npc_look.js';
import { stripCorpse } from './ground.js'; import { takeLoot } from './loot.js';

const FL = MATH_CAPS.FLAGS, N = {}, SHUT = /^(copper|fists)$/;
// Tenu par ses cases ?
export const strictBag = (s, i) => { const e = s.ext[i]; return !!e && (i === s.playerIdx || !!e.nosac || !!e.follow) && !(getNpc(s, i, N).bitFlags & FL.BEAST); };

// Le sac porté (clé, '' sans sac), d'après ce qui est noté, ce qu'il possède, puis, pour qui n'a rien de noté, son métier et sa charge.
export function bagOf(s, i, kg = null) {
  const e = s.ext[i]; if (!e || e.bare) return ''; const own = i === s.playerIdx || !!e.nosac, b = wornBag(e, own);
  if (b || e.nosac || e.bg || (e.gear && e.gear.bag === null)) return b; // réglé : ce qu'il a, rien de deviné
  const n = getNpc(s, i, N); if (n.bitFlags & FL.BEAST || ((n.ageLife & 7) < 2 && !(n.bitFlags & FL.PLAYER))) return '';
  return wornBag.guess(n.bitFlags & FL.PLAYER ? '' : npcRole(n, e), kg === null ? invKg(e.inv) - wornKg(e) : kg);
}
const wornKg = (e) => { let g = 0; for (const q of ITEM_SLOTS) { const k = e.gear && e.gear[q]; if (k && e.inv && e.inv[k] > 0) g += itemInfo(k).grams | 0; } return g / 1000; };

// Ce qui doit tenir dans les cases : [{ k, n }], dans l'ordre où c'est venu ; .flat : clés et papiers.
export function looseOf(s, i, plus = null) {
  const e = s.ext[i] || {}, have = {}, off = { ...setsOf.spare(s, i) }, out = [], g = e.gear || {}; out.flat = [];
  for (const k in e.inv || {}) if (e.inv[k] > 0) have[k] = e.inv[k] | 0;
  for (const it of s.items) if (it.owner === i) have[it.key] = (have[it.key] | 0) + 1;
  for (const k in plus || {}) have[k] = (have[k] | 0) + plus[k];
  for (const q of ITEM_SLOTS) if (q !== 'bag' && g[q]) off[g[q]] = 1; const b = bagOf(s, i); if (b) off[b] = 1;
  for (const q of e.belt || []) { const k = q && isSkin(q) ? skinsIn.on(have) : q; if (k && have[k]) off[k] = cellsOf(k).st; } // la gourde change de clé à chaque gorgée
  for (const k in have) { if (SHUT.test(k)) continue; const n = have[k] - (off[k] | 0) - (!off[k] && wearing(e, k) ? 1 : 0); if (n > 0) (isFlat(k) ? out.flat : out).push({ k, n }); }
  return out;
}

const size = (b) => BAGS[b] || POCKETS;
// Le sac ouvert : { bag, fr, W, H, tiles, over, flat, used, cells }. keep : retient les places (héros).
export function openBag(s, i, keep = false) {
  const e = s.ext[i] || {}, bag = bagOf(s, i), z = size(bag), L = looseOf(s, i), r = packIn(L, z.w, z.h, e.gp || null);
  if (keep && strictBag(s, i)) e.gp = packIn.pos(r.tiles);
  return { bag, fr: z.fr, W: z.w, H: z.h, tiles: r.tiles, over: r.over, flat: L.flat, used: r.used, cells: z.w * z.h };
}
// Pose la pile (k, j) à la case x, y ; ce qu'elle recouvre prend sa place, ou le premier trou. false : ça ne rentre pas.
openBag.move = (s, i, k, j, x, y) => {
  const e = s.ext[i], v = openBag(s, i, true), t = v.tiles.find((q) => q.k === k && q.j === j); if (!t || x < 0 || y < 0 || x + t.w > v.W || y + t.h > v.H) return false;
  const p = packIn.pos(v.tiles), hit = v.tiles.filter((q) => q !== t && q.x < x + t.w && q.x + q.w > x && q.y < y + t.h && q.y + q.h > y); if (hit.length > 1 && hit.some((q) => q.w * q.h >= t.w * t.h)) return false;
  for (const q of hit) p[q.k][q.j] = hit.length === 1 && q.w <= t.w && q.h <= t.h ? t.y * 10 + t.x : -1; p[k][j] = y * 10 + x;
  const r = packIn([...looseOf(s, i)], v.W, v.H, p); if (r.over.length > v.over.length) return false; e.gp = packIn.pos(r.tiles); return true;
};
openBag.tidy = (s, i) => { delete s.ext[i].gp; return openBag(s, i, true); }; // tout ranger, du plus grand au plus petit

// Tient-il avec plus = { clé: nombre } en plus (ou en moins) ? bag : avec cet autre sac.
export function fitsWith(s, i, plus = null, bag = bagOf(s, i)) {
  if (!strictBag(s, i)) return true; const e = s.ext[i]; if (e.bt && !plus) return true; if (plus && !(e.gear && e.gear.bag === null)) { const q = bestBag(plus); if (bestBag.room(q) > bestBag.room(bag)) bag = q; } // un sac plus grand va droit au dos (wornBag.gain)
  const z = size(bag), L = looseOf(s, i, plus), heap = (O) => O.reduce((a, r) => { const c = cellsOf(r.k); return a + c.w * c.h; }, 0);
  if (bag !== bagOf(s, i)) { const b = bagOf(s, i), q = L.find((r) => r.k === bag); if (q && --q.n < 1) L.splice(L.indexOf(q), 1); if (b) L.push({ k: b, n: 1 }); }
  const o = packIn(L, z.w, z.h).over; return !o.length || (!!e.bt && heap(o) <= heap(packIn(looseOf(s, i), z.w, z.h).over)); // trop plein d'avant : rien de plus, mais on troque et on prend une clé
}
// Combien de k, sur n, trouvent encore leur place.
fitsWith.count = (s, i, k, n) => { if (fitsWith(s, i, { [k]: n })) return n; let a = 0, b = n; while (b - a > 1) { const m = (a + b) >> 1; if (fitsWith(s, i, { [k]: m })) a = m; else b = m; } return a; };

// Une fois par personnage tenu par ses cases : une vieille partie portait tout sans sac. Elle reçoit le plus petit sac où tout tient, porté
// pour de bon ; si même le plus grand ne suffit pas (ext.bt), rien ne tombe tant qu'il n'a pas fait le tri, mais il ne ramasse rien de plus. Rend la clé du sac reçu, ''.
export function settleBag(s, i) {
  const e = s.ext[i]; if (!e || !strictBag(s, i)) return ''; if (i === s.playerIdx || e.nosac) wornBag.clear(e); if (e.bg) { if (e.bt && !over(s, i)) delete e.bt; return ''; }
  const own = i === s.playerIdx; if (!own) ownGear(s, i); let b = bagOf(s, i), got = ''; e.inv = e.inv || {}; e.gear = e.gear || { weapon: 'fists', armor: null }; e.bg = 1;
  if (e.nosac) { if ((own || e.follow) && over(s, i)) e.bt = 1; return ''; }
  if (packIn(looseOf(s, i), size(b).w, size(b).h).over.length) for (let r = bestBag.room(b) + 1; ; r = bestBag.room(b) + 1) { b = bestBag.from(r); if (b === 'bigpack' || !packIn(looseOf(s, i), size(b).w, size(b).h).over.length) break; }
  if (b && !(e.inv[b] > 0)) { e.inv[b] = 1; got = b; } if (b) e.gear.bag = b; if (over(s, i)) e.bt = 1;
  return got;
}
stripCorpse.bag = (s, i) => bagOf(s, i); takeLoot.room = fitsWith.count; // le sol et le butin ne chargent pas l'inventaire (cycle) : ils passent par ici
const over = (s, i) => openBag(s, i).over.length > 0;
