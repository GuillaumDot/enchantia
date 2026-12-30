// www/src/economy.js — Économie 100 % matérielle des bourgs (pur, 0 DOM/Three ; aléa = graine). Rien n'apparaît par magie :
// le grain vient des champs que des fermiers vivants cultivent (moisson tous les 8 jours de belle saison, rien l'hiver, le gel tue
// ce qui est en terre), le pain du grain et du bois, la viande des chasseurs et des pâtures, le poisson du port (pris par la glace),
// le bois et les planches des bûcherons, le fer de la mine et de la forge. Chaque habitant mange, chaque foyer brûle du bois (trois
// fois plus l'hiver). Les étals se garnissent dans le stock du bourg, les prix suivent la rareté, les repas et les gages circulent
// par la caisse du bourg. Avant : stocks de lieux +1 par jour, étals regarnis chaque matin, gages et subsides tombés du ciel.
// État sauvegardé : s.w.eco = { t: { id: { g: [12 stocks], c: caisse, f: [pousse des champs], y: ce qu'ils promettent, want, cold } } }.
import { MATH_CAPS } from './data_world.js';
import { SETTLEMENTS } from './settlement.js'; import { GOOD } from './zone_goods.js';
import { worldOf, airTemp, frozen } from './climate.js'; import { takeFish } from './fish_stock.js';

const FL = MATH_CAPS.FLAGS, ST = 64, WINTER = MATH_CAPS.DAYS_SUMMER, YEAR = WINTER + MATH_CAPS.DAYS_WINTER;
export const GOODS = Object.freeze(['grain', 'bread', 'meat', 'fish', 'ale', 'wood', 'plank', 'ore', 'iron', 'tool', 'cloth', 'herb', 'coal']);
export const GOOD_FR = Object.freeze(['grain', 'pain', 'viande', 'poisson', 'bière', 'bois', 'planches', 'minerai', 'fer', 'outils', 'étoffes et peaux', 'cueillette et laitages', 'charbon']);
const G = Object.fromEntries(GOODS.map((k, i) => [k, i])), BASE = [1, 3, 4, 3, 2, 1, 2, 5, 12, 14, 4, 3, 3]; // prix de référence (cuivres) ; le charbon de terre (mine.js : houillère)
const KEEP = [0.995, 0.8, 0.55, 0.5, 0.98, 1, 1, 1, 1, 1, 1, 0.85, 1]; // part qui se garde d'un jour à l'autre (le gel conserve viande et poisson)
// Objet du sac -> bien du bourg (et combien d'unités il en coûte) : ce que vend un étal sort du stock, ce qu'on lui vend y retourne.
const ITEM = { wheat: 'grain', barley: 'grain', bread: 'bread', meat: 'meat', fish: 'fish', ale: 'ale', log: 'wood', torch: 'wood', twig: 'wood', branch: 'wood', plank: 'plank', arrow: 'plank', ore_iron: 'ore', ore_coal: 'coal', charcoal: 'coal',
  ingot_iron: 'iron', dagger_iron: 'iron', helm_cap: 'iron', hatchet: 'tool', pickaxe: 'tool', sickle: 'tool', lockpick: 'tool', bandage: 'cloth', rope: 'cloth', tourniquet: 'cloth', hide: 'cloth',
  pelt: 'cloth', wool: 'cloth', thread: 'cloth', sinew: 'cloth', waterskin: 'cloth', satchel: 'cloth', hidebag: 'cloth', pack: 'cloth', bigpack: 'cloth', basket: 'plank', needle: 'tool', herb: 'herb', milk: 'herb', honey: 'herb', berries: 'herb', mushroom: 'herb', cheese: 'herb' };
for (const k in GOOD) if (GOOD[k].eco) ITEM[k] = GOOD[k].eco[0]; // coke, silex, soufre, cristal, orichalque : zone_goods.js
const UNITS = { arrow: 0.1, dagger_iron: 2, helm_cap: 2, pelt: 2, torch: 0.5, twig: 0.2, branch: 0.5, thread: 0.25, sinew: 0.5, waterskin: 1.5, satchel: 2.5, hidebag: 2.5, pack: 4, bigpack: 6, basket: 1.5, needle: 0.1 }; for (const k in GOOD) if (GOOD[k].eco) UNITS[k] = GOOD[k].eco[1]; // fil, gourde : surv_items.js
const TOWN = new Map(SETTLEMENTS.filter((t) => t.r > 0).map((t) => [t.id, t]));
const YIELD = 70; // grain d'une moisson (un champ, huit jours)
const r1 = (v) => Math.round(v * 10) / 10, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// Recensement d'un jour : habitants vivants par bourg et par métier (0 garde, 3 prêtre, 4 forgeron, 5 fermier, 6 chasseur, 7 marchand).
export function census(s) {
  const C = {};
  for (let i = 0, b = 0; i < s.npcCount; i++, b += ST) {
    const e = s.ext[i]; if (!e || e.town === undefined || e.site !== undefined || !TOWN.has(e.town)) continue;
    const f = s.dv.getUint32(b + 32, true); if (!(f & FL.ALIVE) || f & (FL.BEAST | FL.HOSTILE)) continue;
    const c = C[e.town] || (C[e.town] = { pop: 0, j: [0, 0, 0, 0, 0, 0, 0, 0], homes: new Set() });
    c.pop++; if (e.house) c.homes.add(e.house[0] * 4096 + e.house[1]);
    if ((s.dv.getUint8(b + 63) & 7) >= 3) c.j[(e.cls | 0) & 7]++; // les enfants ne travaillent pas
  }
  return C;
}

const eco = (s) => { const W = worldOf(s); return W.eco || (W.eco = { t: {} }); };
// Bourg id : stocks, caisse, champs. Au premier besoin, tous les bourgs reçoivent huit à dix jours de réserves selon leur population
// réelle (le monde ne commence pas au bord de la disette).
export function townOf(s, id) {
  const E = eco(s), o = E.t[id]; if (o) { if (o.g.length < GOODS.length) o.g.push(...new Array(GOODS.length - o.g.length).fill(0)); return o; } if (!TOWN.has(id)) return null; // partie d'avant le charbon : le bien de plus, à zéro
  const C = census(s);
  for (const [k, T] of TOWN) {
    if (E.t[k]) continue;
    const c = C[k], pop = c ? c.pop : 0, sp = T.spots || {};
    E.t[k] = { g: [pop * 5, pop * 2, pop, sp.harbor ? pop : 0, pop, pop * 2 + (c ? c.homes.size : 0) * 10, sp.lumber ? 30 : 8, sp.mine ? 20 : 0, 4, 4, 6, 6, 2], c: pop * 18, f: (T.farms || []).map((_, i) => (i * 37 + k * 11) % 60), want: 0, cold: 0, pop, h: c ? c.homes.size : 0 };
  }
  return E.t[id];
}
export const stockOf = (s, id, good) => { const t = townOf(s, id); return t ? t.g[G[good]] : 0; };
// Besoin quotidien du bourg en un bien (habitants pop, foyers h) : sert aux cibles de stock et donc aux prix.
function need(k, pop, h, winter) { return k < 4 ? pop * (k === 1 ? 0.6 : k === 0 ? 0.25 : 0.1) : k === 4 ? pop / 8 : k === 5 ? h * 2.2 : k === 9 ? pop / 40 + 0.2 : k === 12 ? pop / 30 + (winter ? h * 0.15 : 0.2) : 0.4; } // charbon : forge, et poêles l'hiver

// Prix d'un bien dans le bourg : référence × rareté (stock comparé à dix jours de besoin), de moitié prix à trois fois le prix. Le four ne garde jamais plus
// d'un jour de miches : la réserve de pain d'un bourg, c'est son pain et le grain du grenier (un grain, deux pains). On regarde aussi les champs (t.y, 0 à 1 :
// ce qu'ils promettent) : sans bras, occupés ou brûlés, le blé et la miche montent en quelques jours, avant que le grenier soit vide.
const stockAt = (g, k) => (k === G.bread ? g[k] + g[G.grain] * 2 : g[k]), HOPE = 1.2, SIGHT = 0.3; // part du prix en plus quand les champs ne promettent rien ; part du chemin faite en un jour par ce qu'on en dit
export function goodPrice(s, id, k) {
  const t = townOf(s, id); if (!t) return BASE[k];
  const pop = t.pop || 12, target = Math.max(4, need(k, pop, t.h || 4, s.season === 1) * 10);
  return BASE[k] * clamp(Math.sqrt(target / Math.max(0.5, stockAt(t.g, k))) * (k < 2 && t.y !== undefined ? 1 + HOPE * (1 - t.y) : 1), 0.5, 3) * (k < 4 && t.want > 1 ? 1 + Math.min(1, t.want * 0.12) : 1) * (goodPrice.law ? goodPrice.law(s, id, k) : 1); // law : prix plafonné par décret (decree.js)
}
goodPrice.base = (k) => BASE[k];
// Valeur marchande d'un objet du sac chez le PNJ i (son bourg) ; base = prix de référence de l'objet (locations.valueOf).
export function marketValue(s, i, key, base) {
  const e = s.ext[i], good = ITEM[key]; if (!e || !good || !TOWN.has(e.town)) return base;
  return Math.max(1, base * goodPrice(s, e.town, G[good]) / BASE[G[good]]);
}

// L'étal du PNJ i se garnit dans le stock de son bourg (want : { objet: quantité visée }) ; son surplus y retourne. Retourne les objets ajoutés.
export function stockShop(s, i, want) {
  const e = s.ext[i], t = e ? townOf(s, townFor(s, e)) : null; let got = 0; // relais, auberge, camp : fournis par le bourg le plus proche
  for (const key in want) {
    const good = ITEM[key], u = UNITS[key] || 1, have = e.inv[key] | 0;
    if (!t || !good) continue; // ni bourg ni filière : rien n'arrive sur l'étal
    const k = G[good];
    if (have > want[key] * 2) { const back = have - want[key] * 2; e.inv[key] = have - back; t.g[k] = r1(t.g[k] + back * u); continue; } // racheté au joueur : rejoint le stock du bourg
    const take = Math.min(want[key] - have, Math.floor(Math.max(0, t.g[k] - 1) / u)); if (take <= 0) continue;
    e.inv[key] = have + take; t.g[k] = r1(t.g[k] - take * u); got += take;
  }
  return got;
}

// Un repas se sert-il au bourg ? (needs.js) Non quand la disette dure : on saute des repas, l'humeur s'en ressent.
export function townMeal(s, id) { const t = s.w && s.w.eco && s.w.eco.t[id]; return !t || t.want < 2; }
// Les sous d'un repas vont à la caisse du bourg ; les gages en sortent (needs.js). townWage retourne ce qui est réellement payé.
export function townPay(s, id, c) { const t = s.w && s.w.eco && s.w.eco.t[id]; if (t) t.c += c; return c; }
export function townWage(s, id, c) { const t = s.w && s.w.eco && s.w.eco.t[id]; if (!t) return c; const p = Math.max(0, Math.min(c, Math.floor(t.c))); t.c -= p; return p; }
// Bourg qui fournit un habitant : le sien, sinon le bourg à réserves le plus proche de son poste (auberge, relais, camp). -1 : aucun.
export function townFor(s, e) {
  if (!e) return -1; if (TOWN.has(e.town)) return e.town;
  const p = e.work || e.home || e.den; let b = -1, bd = 1e12; if (!p) return -1;
  for (const [id, T] of TOWN) { const d = (T.x - p[0]) ** 2 + (T.y - p[1]) ** 2; if (d < bd) { bd = d; b = id; } }
  return b;
}
// Prend u unités d'un bien dans le stock du bourg (u < 0 : les y verse). Faux si le stock ne suffit pas : don, lot, coffre, tout passe par là.
export function townTake(s, id, good, u = 1) {
  const t = townOf(s, id), k = G[good]; if (!t || k === undefined || (u > 0 && t.g[k] < u)) return false;
  t.g[k] = r1(t.g[k] - u); return true;
}

function produce(s, T, t, c, winter, dy) { // ce que les habitants vivants tirent de leurs champs, bois, mine, port et ateliers
  const g = t.g, cut = !!(stepEconomyDay.shut && stepEconomyDay.shut(s, T.id)), sp = cut ? {} : T.spots || {}, j = c.j, tools = g[G.tool] >= 1 ? 1 : 0.75, wx = s.weather | 0, dry = worldOf(s).cl.dry | 0;
  const hands = cut ? 0 : j[5] + j[1] + j[2]; let sure = 0; // fermiers et sans-métier aux champs ; sure : ce que promettent les champs
  for (let i = 0; i < t.f.length; i++) {
    if (winter) { if (t.f[i] > 0) { t.f[i] = 0; s.events.push({ t: 'crop_lost', town: T.id, tick: s.tick }); } continue; } // le gel tue ce qui est en terre
    if (dy >= WINTER - 8 && t.f[i] === 0) continue; // trop tard pour semer : la moisson n'arriverait pas avant le gel
    t.f[i] += 12.5 * Math.min(1, hands / Math.max(1, t.f.length)) * (wx === 2 ? 1.2 : dry > 5 ? 0.6 : 1) * tools * (stepEconomyDay.yield ? stepEconomyDay.yield(s, T.id, i) : 1) * (stepEconomyDay.soil ? stepEconomyDay.soil(s, T) : 1); // yield : un champ occupé ne se laboure plus (farm_haul.js) ; soil : eau souillée, cendre (zone_arteries.js)
    sure += Math.min(1, hands / Math.max(1, t.f.length)) * (stepEconomyDay.yield ? stepEconomyDay.yield(s, T.id, i) : 1);
    if (t.f[i] >= 100) { const y = stepEconomyDay.crop ? stepEconomyDay.crop(s, T.id, YIELD) : YIELD; t.f[i] = 0; g[G.grain] += stepEconomyDay.reap ? stepEconomyDay.reap(s, T.id, y) : y; s.events.push({ t: 'harvest', town: T.id, tick: s.tick }); } // crop : gâté, prélevé (zone_move.js) ; reap : elle reste en gerbes, on la portera (farm_haul.js)
  }
  if (t.f.length && !winter && dy < WINTER - 8) { const y = t.y ?? 1, n = y + (sure / t.f.length - y) * SIGHT; t.y = n > 0.985 ? 1 : Math.round(n * 100) / 100; }
  if (sp.pasture) { g[G.meat] += 2; g[G.cloth] += 1; g[G.herb] += 1; }
  if (sp.orchard && !winter) g[G.herb] += 2;
  if (!cut) { g[G.meat] += j[6] * (winter ? 1 : 2); g[G.cloth] += j[6] * 0.5; } // chasse : viande et peaux ; cut : assiégé, personne ne sort (siege_cut.js)
  if (sp.harbor && !frozen(s)) g[G.fish] += takeFish.bulk(s, (sp.harbor.x ?? sp.harbor[0]) | 0, (sp.harbor.y ?? sp.harbor[1]) | 0, Math.round(3 + c.pop * 0.12)); // le port nourrit, sauf pris par la glace ; de vrais poissons, qui s'épuisent (fish_stock.js)
  const hh = Math.max(1, c.homes.size); const cutN = sp.lumber ? (g[G.wood] < hh * 70 ? 12 : 3) * tools : 0, cutG = cutN && stepEconomyDay.lumber ? stepEconomyDay.lumber(s, T.id, cutN) : cutN; if (sp.lumber) { const pl = Math.min(3 * tools, cutG); g[G.plank] += pl; g[G.wood] += cutG - pl; } if (g[G.wood] < hh * 32) g[G.wood] += c.pop * (winter ? 0.2 : 0.9); // la coupe, bois et planches (lumber : ce qu'il y reste sur pied, town_yard.js), et les fagots ramassés autour du bourg
  for (let n = j[4] * 3; n > 0; n--) { // forge : minerai + charbon (de terre, de la houillère ; sinon de bois) -> fer ; fer -> outils quand ils manquent. Le minerai vient des mines (mine.js)
    const f = g[G.coal] >= 1 ? G.coal : g[G.wood] >= 1 ? G.wood : -1; if (f < 0) break;
    if (g[G.tool] < 2 + c.pop / 8 && g[G.iron] >= 1) { g[G.iron]--; g[f]--; g[G.tool]++; } else if (g[G.ore] >= 2) { g[G.ore] -= 2; g[f]--; g[G.iron]++; } else break;
  }
  const loaves = Math.min(g[G.grain], c.pop * 0.5, g[G.wood] * 4, Math.max(0, c.pop * 0.9 - g[G.bread]) / 2); // fournil : 1 grain -> 2 pains, au bois
  if (loaves > 0) { g[G.grain] -= loaves; g[G.wood] -= loaves / 8; g[G.bread] += loaves * 2; }
  if (g[G.ale] < c.pop && g[G.grain] > c.pop * 2) { g[G.grain] -= 2; g[G.ale] += 4; } // brassin, seulement quand le grenier est plein
}

function consume(s, T, t, c, winter) { // repas, feu, usure ; retourne ce qui a manqué
  const g = t.g, h = Math.max(1, c.homes.size);
  let eat = Math.max(0, c.pop - (stepEconomyDay.fed ? stepEconomyDay.fed(s, T.id) : 0)); // ce que les garde-manger des foyers ont déjà servi, sorti du stock à l'achat (market_trip.js)
  for (const k of [G.fish, G.meat, G.bread, G.grain]) { const n = Math.min(eat, g[k]); g[k] -= n; eat -= n; } // le plus périssable d'abord ; le grain, en bouillie, en dernier
  const fire = h * (winter ? (airTemp(s, 3) < -6 ? 2.6 : 1.8) : 0.3), wood = Math.min(fire, g[G.wood]), coal = Math.min(g[G.coal], (fire - wood) / 2), burnt = wood + coal * 2; g[G.wood] -= wood; g[G.coal] = r1(g[G.coal] - coal); // le bois manque : le poêle prend du charbon (deux fois la chaleur)
  g[G.ale] = Math.max(0, g[G.ale] - c.pop / 8);
  g[G.tool] = Math.max(0, g[G.tool] - c.pop / 40); // les outils s'usent au travail
  const cold = winter || airTemp(s, 12) < 0;
  for (let k = 0; k < g.length; k++) g[k] = r1(Math.max(0, g[k] * (cold && (k === 2 || k === 3) ? 0.95 : KEEP[k]))); // péremption (le gel conserve)
  const w0 = t.want, c0 = t.cold;
  t.want = eat > 0.5 ? Math.min(30, t.want + 1) : Math.max(0, t.want - 1);
  t.cold = fire - burnt > 0.5 && winter ? Math.min(30, t.cold + 1) : 0;
  if (t.want === 2 && w0 < 2) s.events.push({ t: 'shortage', town: T.id, good: 'food', tick: s.tick });
  if (t.cold === 2 && c0 < 2) s.events.push({ t: 'shortage', town: T.id, good: 'wood', tick: s.tick });
}

// Un jour de jeu pour tous les bourgs : produire, transformer, consommer, laisser périr. Retourne le recensement.
export function stepEconomyDay(s) {
  const C = census(s), winter = s.season === 1, dy = (s.day - 1) % YEAR;
  for (const [id, T] of TOWN) {
    const c = C[id] || { pop: 0, j: [0, 0, 0, 0, 0, 0, 0, 0], homes: new Set() }, t = townOf(s, id);
    t.pop = c.pop; t.h = c.homes.size;
    if (!c.pop) { for (let k = 0; k < t.g.length; k++) t.g[k] = r1(t.g[k] * KEEP[k]); continue; } // bourg vide : les réserves pourrissent seules
    produce(s, T, t, c, winter, dy); if (stepEconomyDay.quarry) stepEconomyDay.quarry(s, id, t); if (stepEconomyDay.share) stepEconomyDay.share(s, id, t); consume(s, T, t, c, winter); // share : la part de chaque métier, mise de côté avant le repas (barter_day.js)
  }
  return C;
}

// Le soir (20 h) : dans un bourg sans bois, l'hiver, les foyers sont froids (humeur « froid », needs.js et répliques).
export function stepEconomyEvening(s) {
  const E = s.w && s.w.eco; if (!E || s.season !== 1) return 0; let n = 0;
  for (let i = 0, b = 0; i < s.npcCount; i++, b += ST) {
    const e = s.ext[i], t = e && e.town !== undefined && e.site === undefined ? E.t[e.town] : null; if (!t || t.cold < 2) continue;
    if (s.dv.getUint32(b + 32, true) & FL.ALIVE && s.dv.getUint8(b + 22) < 170) { s.dv.setUint8(b + 22, 170); n++; }
  }
  return n;
}

// Ce qu'on sait d'un marché quand on y est : [{ good, fr, price, stock, state -1 rare / 0 / 1 abondant }] des biens qui comptent.
export function marketReport(s, id) {
  const t = townOf(s, id), T = TOWN.get(id); if (!t) return null;
  const rows = [G.bread, G.grain, G.meat, G.wood, G.iron].map((k) => { const p = goodPrice(s, id, k); return { good: GOODS[k], fr: GOOD_FR[k], price: Math.max(1, Math.round(p)), stock: Math.round(t.g[k]), state: p > BASE[k] * 1.5 ? -1 : p < BASE[k] * 0.75 ? 1 : 0 }; });
  return { id, name: T.name, pop: t.pop | 0, want: t.want, cold: t.cold, purse: Math.round(t.c), rows };
}
marketReport.item = (key) => ITEM[key] || null; // filière d'un objet du sac
marketReport.units = (key) => UNITS[key] || 1; // ce qu'un objet coûte au stock, en unités de sa filière
// La même chose dite par un marchand : ce qui manque (et se vend cher), ce qui abonde, l'état de la caisse.
const deList = (L) => L.map((x) => (/^[aeéèêiîoôuh]/i.test(x) ? 'd\'' : 'de ') + x).join(', ').replace(/, (?=[^,]*$)/, ' et ');
marketReport.say = (s, id) => {
  const m = marketReport(s, id); if (!m) return 'Je vends ce que je porte, rien de plus.';
  const rare = m.rows.filter((r) => r.state < 0).map((r) => `${r.fr} (${r.price} c)`), full = m.rows.filter((r) => r.state > 0).map((r) => r.fr);
  return (m.want > 1 ? 'On a faim, ici. ' : m.cold > 1 ? 'Plus une bûche au bourg. ' : '') + (rare.length ? `On manque ${deList(rare)} : apportes-en, on paiera bien. ` : 'On ne manque de rien pour l\'instant. ') + (full.length ? `On a trop ${deList(full)}, ça part à bas prix.` : '') + (m.purse < 20 ? ' La caisse du bourg est vide : les gages attendront.' : '');
};
