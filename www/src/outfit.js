// www/src/outfit.js — Ce que chacun porte et garde chez lui a une cause (pur, 0 DOM/Three ; aléa = graine).
// Avant : arme et armure tirées au sort pour tout le monde (nourrissons compris), coffres remplis par une table, primes, cadeaux
// et chopes tombés du ciel. Ici : la tenue suit le métier, le rang et le métal qu'on travaille au bourg (kitOf) ; l'outil de
// travail est à soi ou loué au forgeron du bourg (owner.js) ; qui devient adulte ou perd son outil l'achète sur le stock du bourg
// ou le loue ; un coffre montre les économies du foyer et ses provisions, et ce qu'on y prend sort vraiment de la bourse du chef
// de famille et du stock du bourg ; primes, lots et cadeaux se paient de même (payOut, handOver, provide, takeIn).
// La tenue de métier n'est jamais écrite dans la sauvegarde : save.js ne garde que ce qui s'en écarte (kitOf.gear, kitOf.same).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { npcRole } from './npc_look.js';
import { SETTLEMENTS } from './settlement.js';
import { roomById } from './interiors.js';
import { GOODS, townOf, townFor, townTake, townPay, townWage, goodPrice, marketReport } from './economy.js';
import { ownerOf, residents, rentOut, leaseOf, stepLeasesDay } from './owner.js';
import { armsKit } from './arsenal.js'; import { ROLE_BAG } from './bags.js';

const FL = MATH_CAPS.FLAGS, ST = 64, N = {}, E0 = Object.freeze({});
const TOWNS = new Map(SETTLEMENTS.map((t) => [t.id, t]));
export const OUTFIT = Object.freeze({ poor: 20, keep: 6, arson: 5, arsonLvl: 4, vet: 9 }); // bourse sous laquelle on loue son outil ; cuivres qu'on garde toujours ; incendiaires ; rang des vétérans
const G = (good) => GOODS.indexOf(good);
const flags = (s, i) => s.dv.getUint32(i * ST + 32, true), adult = (s, i) => (s.dv.getUint8(i * ST + 63) & 7) >= 3;

// Métal du lieu : fer là où l'on forge ou mine, bronze ailleurs (hameaux, camps, grands chemins).
export const metalOf = (town) => { const t = TOWNS.get(town); return t && ((t.lots || []).some((l) => l.loc === 'smithy') || (t.spots && t.spots.mine)) ? 'iron' : 'bronze'; };
// Filière et unités de stock d'un objet : celles de l'étal (economy.js), sinon selon sa matière.
function sector(key) {
  if (!key) return [null, 1];
  const g = marketReport.item(key); if (g) return [g, marketReport.units(key)];
  if (/^(leather|gambeson|hide|whip)_/.test(key) || /^helm_(hood|fur|straw)$/.test(key)) return ['cloth', 3];
  if (/_wood$/.test(key)) return ['plank', 2];
  if (/_(bronze|iron|steel)$/.test(key) || key.startsWith('helm_')) return ['iron', /^(mail|plate|scale|brigandine)_/.test(key) ? 5 : 2];
  return [null, 1];
}

// Tenue et sac de métier du PNJ i : { weapon, armor, off?, head?, inv, tool? } ; null pour une bête, un héros, un compagnon de route.
export function kitOf(s, i) {
  const n = getNpc(s, i, N), e = s.ext[i]; if (!e || n.bitFlags & (FL.BEAST | FL.PLAYER) || n.faction === 0) return null;
  const role = npcRole(n, e), lvl = n.level | 0, k = armsKit(s, i, n, e, role, lvl), h = hash2D(n.entityId, 0x0F17, s.seed) >>> 0; // métier, rang, bourg, pays : arsenal.js
  if (ROLE_BAG[role] && !e.nosac && (n.ageLife & 7) >= 2) k.bag = ROLE_BAG[role]; // le sac du métier : la balle du marchand, la hotte du paysan, la besace du lettré
  if (!k.weapon) k.weapon = 'fists'; // arme de base sans modèle dans aucune matière (gearKey nul) : les poings, pas un objet nul
  if (role === 'cultist') k.inv.potion_nightshade_water = 1; // la dague et son venin (afflict.js)
  if (n.faction >= 2 && lvl >= OUTFIT.arsonLvl && hash2D(i, 77, s.seed) % OUTFIT.arson === 0) { k.inv.oil = 1; k.inv.torch = 1; } // l'incendiaire de la bande (combat_ai.js)
  if (role === 'bandit' && lvl >= 4 && (h >>> 5) % 5 === 0) k.inv[(h >>> 9) & 1 ? 'potion_mandrake_water' : 'potion_nightshade_water'] = 1; // détrousseur : endormir ou empoisonner
  if (role === 'bandit' && (h >>> 11) % 4 === 0) k.inv.bandage = 1; // un homme sur quatre a de quoi panser les siens (mate_fight, combat_ai)
  return k;
}
const gearOf = (k) => { const g = { weapon: k.weapon, armor: k.armor }; if (k.off) g.off = k.off; if (k.head) g.head = k.head; if (k.bag) g.bag = k.bag; return g; };
kitOf.gear = (s, i) => { const k = kitOf(s, i); return k ? gearOf(k) : null; };
kitOf.same = (g, q) => !!g && !!q && g.weapon === q.weapon && (g.armor || null) === (q.armor || null) && (g.off || null) === (q.off || null) && (g.head || null) === (q.head || null) && (g.bag || null) === (q.bag || null);

// Une tenue en une ligne pour la sauvegarde : « arme|armure|bouclier|coiffe|sac », les vides de la fin omis, « - » : sac ôté exprès. '' : ne s'écrit pas ainsi.
const LINE = ['weapon', 'armor', 'off', 'head', 'bag'];
kitOf.pack = (g) => (!('armor' in g) || Object.keys(g).some((k) => !LINE.includes(k)) || /[|]/.test(Object.values(g).join('')) ? '' : [g.weapon, g.armor || '', g.off || '', g.head || '', g.bag === null ? '-' : g.bag || ''].join('|').replace(/[|]{1,3}$/, ''));
kitOf.unpack = (t) => { const [weapon, armor, off, head, bag] = t.split('|'), g = { weapon, armor: armor || null }; if (off) g.off = off; if (head) g.head = head; if (bag) g.bag = bag === '-' ? null : bag; return g; };

// Habille le PNJ i de sa tenue de métier (peuplement d'un monde neuf). Retourne la tenue.
export function outfitNpc(s, i) {
  const k = kitOf(s, i), e = s.ext[i]; if (!k) return null;
  e.gear = gearOf(k); e.inv = e.inv || {};
  for (const key in k.inv) e.inv[key] = Math.max(e.inv[key] | 0, k.inv[key]);
  return k;
}

// Qui loue des outils dans le bourg : le forgeron, sinon l'habitant le plus aisé. Map bourg -> index.
function lessors(s) {
  const L = new Map(), rich = new Map();
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i], f = flags(s, i); if (!e || e.town === undefined || !(f & FL.ALIVE) || !(f & FL.CIVIL) || e.follow || !adult(s, i)) continue;
    const c = s.dv.getUint32(i * ST + 36, true);
    if ((e.cls | 0) === 4 && !L.has(e.town)) L.set(e.town, i);
    if (c >= 30 && !(rich.get(e.town) && rich.get(e.town)[1] >= c)) rich.set(e.town, [i, c]);
  }
  for (const [t, r] of rich) if (!L.has(t)) L.set(t, r[0]);
  return L;
}
// Monde neuf, une fois peuplé : chacun reçoit sa tenue de métier ; qui n'a pas de quoi posséder son outil le tient en location.
export function outfitWorld(s) {
  for (let i = 0; i < s.npcCount; i++) outfitNpc(s, i);
  const L = lessors(s); let n = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i], k = e && e.town !== undefined && flags(s, i) & FL.CIVIL && adult(s, i) ? kitOf(s, i) : null, by = k && k.tool ? L.get(e.town) : undefined;
    if (by === undefined || by === i || !(e.inv[k.tool] > 0) || s.dv.getUint32(i * ST + 36, true) >= OUTFIT.poor) continue;
    (e.lz || (e.lz = {}))[k.tool] = by; n++;
  }
  return n;
}

// Le PNJ i achète n objets au bourg qui le fournit : le stock baisse, sa bourse paie la caisse au prix du jour. Retourne le nombre obtenu.
export function provide(s, i, key, n = 1, o = E0) {
  const e = s.ext[i], id = townFor(s, e), [g, u] = sector(key); let got = 0; if (!e || !g || !townOf(s, id)) return 0;
  for (; got < n; got++) {
    const c = getNpc(s, i, N).copper, price = o.free ? 0 : Math.max(1, Math.round(goodPrice(s, id, G(g)) * u));
    if (c - price < (o.keep | 0) || !townTake(s, id, g, u)) break;
    if (price) { setNpc(s, i, { copper: c - price }); townPay(s, id, price); }
    if (!o.wear) e.inv[key] = (e.inv[key] | 0) + 1;
  }
  return got;
}
provide.sector = sector;
// Un lot ou un cadeau pour le héros : pris dans le sac du donneur, sinon sur les réserves de son bourg. Retourne ce qui change de mains.
export function handOver(s, i, key, n = 1) {
  const e = s.ext[i], me = s.ext[s.playerIdx]; if (!e || !me) return 0;
  let got = Math.min(n, (e.inv || E0)[key] | 0);
  if (got) { e.inv[key] -= got; if (!e.inv[key]) delete e.inv[key]; }
  if (got < n) got += provide(s, i, key, n - got, { free: 1, wear: 1 });
  if (got) me.inv[key] = (me.inv[key] | 0) + got;
  return got;
}
// Ce qu'on remet à un habitant rejoint les réserves de son bourg (ou son sac, faute de filière).
export function takeIn(s, i, key, n = 1) {
  const e = s.ext[i], [g, u] = sector(key); if (!e || n <= 0) return 0;
  if (!g || !townTake(s, townFor(s, e), g, -u * n)) e.inv[key] = (e.inv[key] | 0) + n;
  return n;
}
// Une prime : la bourse du commanditaire d'abord (il garde OUTFIT.keep cuivres), la caisse de son bourg pour le reste. Retourne ce qui est payé.
export function payOut(s, i, c) {
  const n = getNpc(s, i, N), own = Math.max(0, Math.min(c, n.copper - OUTFIT.keep)), id = townFor(s, s.ext[i]);
  if (own) setNpc(s, i, { copper: n.copper - own });
  const p = own + (c > own && townOf(s, id) ? townWage(s, id, c - own) : 0);
  if (p) setNpc(s, s.playerIdx, { copper: getNpc(s, s.playerIdx, N).copper + p });
  return p;
}

const WANT = { cottage: { bread: 2, herb: 2 }, house: { bread: 2, bandage: 1, torch: 1 }, manor: { ale: 2, bandage: 2 }, farm: { bread: 3, meat: 2, rope: 1 }, cabin: { plank: 3, rope: 1, meat: 1 },
  smithy: { dagger_iron: 1, ingot_iron: 1 }, barracks: { arrow: 8, bandage: 2, torch: 2 }, prison: { rope: 2, bandage: 1 }, black_market: { dagger_iron: 1 } };
const supplier = (s, r) => townFor(s, { town: r.town, work: [r.x, r.y] });
// Coffre de la pièce rid : la moitié de la bourse du chef de foyer (ou une part de la caisse, dans un bâtiment du bourg) et les
// provisions que le stock du bourg permet. Maison vide ou maison du héros : rien que ce qu'on y a mis. Rien n'est encore prélevé.
export function homeChest(s, rid) {
  const r = roomById(rid), o = r ? ownerOf(s, { rid }) : null, inv = {}; if (!o || o.mine || o.kind === 'none') return inv;
  const t = townOf(s, supplier(s, r)), c = o.who >= 0 ? getNpc(s, o.who, N).copper >> 1 : t ? Math.min(20, Math.floor(t.c / 30)) : 0;
  if (c > 0) inv.copper = c;
  const W = WANT[r.type] || WANT.house, mouths = o.who >= 0 ? residents(s, rid).length + 1 : 9;
  if (t) for (const k in W) { const [g, u] = sector(k), n = Math.min(W[k], mouths, Math.floor(Math.max(0, t.g[G(g)] - 2) / u)); if (n > 0) inv[k] = n; }
  return inv;
}
// Ce que le héros a sorti du coffre (room_use.roomChest.sync) quitte vraiment la bourse du foyer, la caisse ou le stock du bourg.
homeChest.take = (s, rid, key, n) => {
  const r = roomById(rid), o = r ? ownerOf(s, { rid }) : null, id = r ? supplier(s, r) : -1; if (!o || n <= 0) return 0;
  if (key !== 'copper') { const [g, u] = sector(key), t = townOf(s, id); return g && t && townTake(s, id, g, Math.min(u * n, t.g[G(g)])) ? n : 0; }
  if (o.who < 0) return townOf(s, id) ? townWage(s, id, n) : 0;
  const c = getNpc(s, o.who, N).copper, d = Math.min(n, c); setNpc(s, o.who, { copper: c - d }); return d;
};

// Chaque aube : les loyers (owner.js), puis qui n'a plus son outil ou sa tenue se fournit au bourg, un objet par jour : acheté si
// la bourse suit, l'outil loué au forgeron sinon ; la garde est équipée sur les réserves du bourg. Retourne le nombre d'objets acquis.
export function stepOutfitDay(s) {
  stepLeasesDay(s);
  const L = lessors(s); let got = 0;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i], f = e && e.town !== undefined ? flags(s, i) : 0; if (!(f & FL.ALIVE) || !(f & FL.CIVIL) || f & FL.PRISON || !adult(s, i)) continue;
    const k = kitOf(s, i), g = e.gear || (e.gear = { weapon: 'fists', armor: null }); if (!k) continue;
    if (k.tool && !(e.inv[k.tool] > 0)) {
      const by = L.get(e.town);
      if (provide(s, i, k.tool, 1, { keep: OUTFIT.poor })) got++;
      else if (by !== undefined && by !== i && leaseOf(s, i, k.tool) < 0 && getNpc(s, i, N).copper >= 3 && ((s.ext[by].inv[k.tool] | 0) > 0 || provide(s, by, k.tool, 1, { keep: OUTFIT.keep })) && rentOut(s, by, i, k.tool)) got++;
      continue;
    }
    const slot = g.weapon === 'fists' && k.weapon !== 'fists' ? 'weapon' : !g.armor && k.armor ? 'armor' : !g.off && k.off ? 'off' : !g.head && k.head ? 'head' : !g.bag && k.bag ? 'bag' : '';
    if (slot && provide(s, i, k[slot], 1, (e.cls | 0) === 0 ? { free: 1, wear: 1 } : { keep: OUTFIT.keep, wear: 1 })) { g[slot] = k[slot]; got++; s.events.push({ t: 'outfit', idx: i, key: k[slot], tick: s.tick }); }
  }
  return got;
}
