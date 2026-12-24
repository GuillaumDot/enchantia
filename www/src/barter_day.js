// www/src/barter_day.js — La journée des denrées entre voisins (pur, 0 DOM/Three/aléa). La nuit, on compte ce qui revient à ceux qui ont
// produit (crochet economy.stepEconomyDay.share) : au pêcheur deux poissons, au bûcheron des bûches, au forgeron l'outil dont on manque
// le plus. À l'aube, si le stock du bourg le permet encore, chacun prend sa part et la paie au prix de gros ; il la vend, la troque ou la donne dans la journée (barter.js). Le soir on range : les vivres au garde-manger
// (market_trip.js), la bière se boit, le bois chauffe la maisonnée, la matière d'un métier et l'invendu rejoignent le stock du bourg,
// qui les rembourse. Rien ne se crée ni ne se perd : ni denrée, ni cuivre.
// État transitoire : s.wt.due (parts de la nuit : [[i, objet, n, filière, unités, prix, bourg, matière cuite, combien]]), s.wt.sh (barter_need.shareOf).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { transientOf } from './climate.js';
import { GOODS, marketReport, townTake, townPay, townWage, townFor } from './economy.js';
import { tradeOf } from './livelihood.js';
import { useItem } from './inventory.js';
import { homeOf } from './water_home.js';
import { pantryOf, MARKET } from './market_trip.js';
import { TX } from './textile_jobs.js'; import { makeOf } from './zone_res.js'; import { zoneOfTown } from './zone_graph.js'; import { clayDig } from './zone_craft.js';
import { shareOf, spareOf, wantsOf, worth, trader, isFood, FUEL, TOOL } from './barter_need.js';

const FL = MATH_CAPS.FLAGS, N = {};
// every : une part tous les N jours (1 : chaque nuit) ; cut : prix de gros ; tools : outils que le bourg garde ; purse : cuivres gardés ; spare : unités laissées
export const PART = Object.freeze({ every: 1, cut: 0.65, tools: 3, purse: 4, spare: 1, wake: 6, dusk: 20 });
const MAKE = { fisher: [['fish', 2]], hunter: [['meat', 2], ['hide', 1]], farmer: [['milk', 2], ['cheese', 2], ['honey', 1]], peasant: [['bread', 2], ['berries', 2], ['herb', 1], ['mushroom', 2]],
  logger: [['log', 3], ['plank', 2], ['branch', 4]], miner: [['ore_coal', 2]], herbalist: [['herb', 2]], innkeeper: [['ale', 3]], miller: [['bread', 3]], groom: [['wool', 2], ['cheese', 2]], home: [['cheese', 1], ['bread', 2]], ...TX.make };
const good = (k) => marketReport.item(k), unit = (k) => marketReport.units(k);
const gross = (s, i, k, n) => Math.max(1, Math.round(worth(s, i, k) * n * PART.cut)); // prix de gros : ce que le bourg demande, ou rend

function folk(s) { // habitants par bourg, une fois par nuit : Map bourg -> [[i, métier]]
  const T = transientOf(s); if (T.fk && T.fk.d === s.day) return T.fk.M;
  const M = new Map();
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || e.town === undefined || e.site !== undefined || !trader(s, i)) continue; const t = tradeOf(s, i); (M.get(e.town) || M.set(e.town, []).get(e.town)).push([i, t]); }
  T.fk = { d: s.day, M }; return M;
}
// Crochet d'economy.stepEconomyDay : compte les parts du bourg id (t : son stock), jamais en disette. Rien ne quitte le stock avant l'aube
// (une partie sauvegardée puis relue dans la nuit ne perd rien). Rend le nombre de parts.
export function setAside(s, id, t) {
  if (t.want >= 1) return 0;
  const T = transientOf(s), L = folk(s).get(id) || [], due = T.due || (T.due = []), lack = {}, left = t.g.slice(); let c = 0;
  for (const [i, tr] of L) { const k = TOOL[tr]; if (k && (!((s.ext[i].inv || {})[k] > 0) || (s.ext[i].lz && s.ext[i].lz[k] !== undefined))) lack[k] = (lack[k] | 0) + 1; }
  for (const [i, tr] of L) {
    const h = hash2D(i, 0xba, s.seed | 0) >>> 0; if ((h + s.day) % PART.every) continue;
    let k = '', n = 1;
    if (tr === 'mason') { if (kiln(s, i, id, left, due, h + s.day)) c++; continue; }
    if (tr === 'smith') { k = Object.keys(lack).sort((a, b) => lack[b] - lack[a])[0] || ''; if (!k || t.g[GOODS.indexOf('tool')] < PART.tools + 1) continue; lack[k] = 0; } // l'outil dont le bourg manque
    else { const M = MAKE[tr]; if (!M) continue; [k, n] = makeOf(tr, zoneOfTown(id), M[((h >>> 7) + Math.floor(s.day / PART.every)) % M.length], (h >>> 9) + s.day); }
    const g = k === 'rod' ? 'plank' : good(k), z = GOODS.indexOf(g), u = (k === 'rod' ? 1 : unit(k)) * n, cost = gross(s, i, k, n);
    if (!g || left[z] < u + PART.spare || getNpc(s, i, N).copper - cost < PART.purse) continue; left[z] -= u;
    due.push([i, k, n, g, u, cost, id]); c++;
  }
  return c;
}
// Le maçon : sa matière vient de la berge ou de la roche, pas du stock ; seul le bois du four sort du bourg, et il le paie (zone_craft.clayDig.mason).
function kiln(s, i, id, left, due, h) {
  const e = s.ext[i], o = clayDig.mason(e.inv, zoneOfTown(id), h), w = GOODS.indexOf('wood'); if (!o) return false;
  if (!o.fire) { const v = e.inv || (e.inv = {}); v[o.k] = (v[o.k] | 0) + o.n; return false; } // rien à payer : il le garde
  const u = unit('branch') * o.fire, cost = gross(s, i, 'branch', o.fire); if (left[w] < u + PART.spare || getNpc(s, i, N).copper - cost < PART.purse) return false;
  left[w] -= u; due.push([i, o.k, o.n, 'wood', u, cost, id, o.raw, o.q]); return true;
}
// À l'aube : chacun emporte sa part et la paie à la caisse. Rend le nombre de parts.
export function handOut(s) {
  const T = transientOf(s), D = T.due || []; T.due = []; let c = 0;
  for (const [i, k, n, g, u, cost, id, raw, q] of D) {
    const p = getNpc(s, i, N).copper, e = s.ext[i];
    if (!e || !trader(s, i) || p < cost || (raw && !((e.inv && e.inv[raw]) >= q)) || !townTake(s, id, g, u)) continue; // mort ou ruiné dans la nuit, ou stock mangé : la part reste au bourg
    setNpc(s, i, { copper: p - cost }); townPay(s, id, cost);
    const v = e.inv || (e.inv = {}); if (raw) { v[raw] -= q; if (!(v[raw] > 0)) delete v[raw]; }
    v[k] = (v[k] | 0) + n; shareOf.add(s, i, k, n); c++;
  }
  return c;
}
// Partie reprise en pleine journée : les parts du matin ne sont pas sauvegardées. Ce que chacun a de trop, de son ouvrage, en tient lieu : il
// le vend, et le range le soir. Rend le nombre d'objets retrouvés.
handOut.recall = (s) => { let c = 0; for (const L of folk(s).values()) for (const [i, tr] of L) if (MAKE[tr]) for (const [k, q] of spareOf(s, i)) if (MAKE[tr].some((x) => x[0] === k)) { shareOf.add(s, i, k, q); c += q; } return c; };

function warm(s, H, k, n, id) { // le poêle : toute la maisonnée a chaud ; ce bois-là, le bourg n'a pas à le fournir
  for (const j of H.L) { const p = getNpc(s, j, N); if (p.cold > 20) setNpc(s, j, { cold: 20 }); }
  wantsOf.warm(s, H.k); if (id >= 0) townTake(s, id, 'wood', -unit(k) * n);
}
// Le soir : ce que chacun a pris ou reçu trouve sa place. Rend { food, warm, back } (parts au garde-manger, foyers chauffés, unités rendues).
export function stowEvening(s) {
  const M = transientOf(s).sh, out = { food: 0, warm: 0, back: 0 }; if (!M) return out;
  for (const [i, o] of M) {
    const e = s.ext[i], n = getNpc(s, i, N); if (!e || !e.inv || !(n.bitFlags & FL.ALIVE) || e.follow) { M.delete(i); continue; }
    if (s.mind && s.mind[i] && s.mind[i].k === 'quest') continue; // en course pour un autre : il rangera demain
    const H = homeOf(s, i, e), id = townFor(s, e), hold = n.cold > 60 || s.season === 1, ill = n.disease & 63;
    for (const c in o) {
      const k = c[0] === '+' ? c.slice(1) : c; let q = Math.min(o[c] | 0, e.inv[k] | 0); if (c === 'fav' || q <= 0) continue;
      if (k === 'herb' && ill) q--; if (q <= 0) continue; // il garde de quoi se soigner
      if (isFood(k) && !H) { while (q-- > 0 && useItem(s, i, k).ok); continue; }
      e.inv[k] -= q; if (!(e.inv[k] > 0)) delete e.inv[k];
      if (isFood(k)) { pantryOf.add(s, H.k, q * MARKET.per); out.food += q * MARKET.per; } else if (k === 'ale') setNpc(s, i, { moral: Math.min(255, getNpc(s, i, N).moral + 4 * q) });
      else if (FUEL.includes(k) && H && hold) { warm(s, H, k, q, id); out.warm++; } else {
        const g = k === 'rod' ? 'plank' : good(k); if (!g || id < 0) { e.inv[k] = (e.inv[k] | 0) + q; continue; }
        const u = (k === 'rod' ? 1 : unit(k)) * q, pay = gross(s, i, k, q); townTake(s, id, g, -u); out.back += u;
        setNpc(s, i, { copper: getNpc(s, i, N).copper + townWage(s, id, pay) });
      }
    }
    M.delete(i);
  }
  return out;
}
