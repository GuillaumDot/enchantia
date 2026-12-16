// www/src/crafting.js — Craft combinatoire (armes/boucliers/munitions/armures), alchimie, cuisine, boissons, prothèses.
import { MATH_CAPS } from './data_world.js';
import { WEAPON_MATRIX, ARMOR_MATRIX, ALCHEMY_MATRIX, COOKING_MATRIX, RECIPES } from './data_gear.js';
import { armOf } from './arms.js';
import { getNpc, setNpc, nextItemUid } from './state.js';
import { forgeWeapon } from './progression.js';
import { discLevel, D } from './disciplines.js'; import { jobFx } from './knack_jobs.js'; import { knackFeat } from './knack_trial.js';

const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const INGOT = { wood: 'plank', bronze: 'ingot_bronze', iron: 'ingot_iron', steel: 'ingot_steel', silver: 'ingot_silver', starsteel: 'ingot_starsteel' };
const PROS = { peg: 1, hook: 2, articulated: 3 };

function take(inv, need) {
  for (const k in need) if ((inv[k] | 0) < need[k]) return false;
  for (const k in need) inv[k] -= need[k];
  return true;
}

function quality(s, idx) {
  const n = getNpc(s, idx), e = ext(s, idx);
  return Math.max(1, Math.min(100, 30 + (discLevel(s, idx, D.FORGE) >> 1) + (e.perks.includes('forgemaster') ? 15 : 0) + jobFx(s, idx, 'hammer', 'q') + Math.floor(s.rng() * 15))); // la main du forgeron : sa discipline, son rang au marteau (knack.js)
}

function gearCost(key) { // lingots (+ cuir) d'une arme/armure de la matrice ; null si inconnue
  const w = WEAPON_MATRIX[key], a = ARMOR_MATRIX[key];
  if (!w && !a) return null;
  const own = armOf.cost(key); if (own) return own; // bois, cuir, peaux : gourdin, bâton, fouet, armure de peaux (arms.js)
  const need = { [INGOT[(w || a).mat]]: w ? Math.max(1, Math.ceil(w.grams / 1000)) : Math.max(2, Math.ceil(a.grams / 3000)) };
  if (a && a.base !== 'shield') need.leather = 1;
  return need;
}

export function craftGear(s, idx, key) {
  const w = WEAPON_MATRIX[key], a = ARMOR_MATRIX[key], e = ext(s, idx);
  if (!w && !a) {
    const r = RECIPES[key];
    if (!r || !take(e.inv, r.inp)) return { ok: false, reason: r ? 'materials' : 'unknown' };
    const n = r.out === 'arrow' || r.out === 'bolt' ? 10 : 1;
    e.inv[r.out] = (e.inv[r.out] | 0) + n;
    return { ok: true, out: r.out, n };
  }
  const need = gearCost(key);
  if (!take(e.inv, need)) return { ok: false, reason: 'materials', need };
  const q = quality(s, idx);
  if (w) {
    const item = forgeWeapon(s, key, q, idx);
    stampMakerMark(s, item, idx);
    if (!(s.milestones & 1)) { s.milestones |= 1; s.events.push({ t: 'milestone', key: 'first_forge', tick: s.tick }); }
    return { ok: true, item };
  }
  const item = { uid: nextItemUid(s), key, q, stage: 0, xp: 0, patina: 0, mark: 0, owner: idx };
  if (s.items.length >= MATH_CAPS.FORGED_CAP) s.items.shift();
  s.items.push(item); stampMakerMark(s, item, idx);
  return { ok: true, item };
}

export function craftProsthetic(s, idx, type, limb, patientIdx = idx) {
  const code = PROS[type];
  if (!code || limb < 0 || limb > 3) return { ok: false, reason: 'type' };
  const p = getNpc(s, patientIdx);
  if (!((p.injuryFlags >> limb) & 1)) return { ok: false, reason: 'limb_intact' };
  if (type === 'articulated' && p.zone < 4) return { ok: false, reason: 'zone' }; // Articulée réservée Z4-5
  if (type === 'peg' && limb < 2) return { ok: false, reason: 'peg_is_leg' };
  if (type === 'hook' && limb >= 2) return { ok: false, reason: 'hook_is_arm' };
  const e = ext(s, idx);
  if ((e.inv[type] | 0) < 1) {
    if (!take(e.inv, RECIPES[type].inp)) return { ok: false, reason: 'materials' };
  } else e.inv[type]--;
  setNpc(s, patientIdx, { injuryFlags: (p.injuryFlags & 0x3f) | (code << 6) });
  s.events.push({ t: 'prosthetic', idx: patientIdx, type, limb, tick: s.tick });
  return { ok: true, code };
}

export function brewAlchemy(s, idx, herb, base) {
  const key = `${herb}_${base}`, rec = ALCHEMY_MATRIX[key], e = ext(s, idx);
  if (!rec) return { ok: false, reason: 'unknown' };
  if (!take(e.inv, { [herb]: 2, [base]: 1 })) return { ok: false, reason: 'materials' };
  const out = 'potion_' + key;
  e.inv[out] = (e.inv[out] | 0) + 1;
  (e.perish || (e.perish = {}))[out] = s.day + rec.days;
  return { ok: true, out, effect: rec.effect, power: rec.power };
}

const MEALS = { bread: { wheat: 2 }, stew: { meat: 1, turnip: 1 }, fish: { fish: 1 }, cheese: { milk: 3 }, porridge: { barley: 2 },
  pie: { wheat: 1, meat: 1 }, roast: { meat: 2 }, jerky: { meat: 1, salt: 1 } };
const DRINKS = { ale: { barley: 2, hops: 1 }, wine: { grape: 3 }, mead: { honey: 2 } };

export function cookMeal(s, idx, meal) {
  const m = COOKING_MATRIX[meal], need = MEALS[meal], e = ext(s, idx);
  if (!m || !need) return { ok: false, reason: 'unknown' };
  if (!take(e.inv, need)) return { ok: false, reason: 'materials' };
  if (s.rng() * 100 < jobFx(s, idx, 'pot', 'burn')) return { ok: false, reason: 'burnt' }; // le novice laisse brûler (knack_jobs.js)
  const n = 1 + (s.rng() * 100 < jobFx(s, idx, 'pot', 'more') ? 1 : 0); e.inv[meal] = (e.inv[meal] | 0) + n;
  (e.perish || (e.perish = {}))[meal] = s.day + m.spoilDays; if (/^(pie|roast)$/.test(meal)) knackFeat(s, idx, 'pot'); // un festin : l'épreuve des fourneaux
  return { ok: true, out: meal, n };
}

cookMeal.need = MEALS; brewDrink.need = DRINKS; craftGear.cost = gearCost; // lus par craft_book.js (exports figés)

export function brewDrink(s, idx, drink) {
  const m = COOKING_MATRIX[drink], need = DRINKS[drink], e = ext(s, idx);
  if (!m || !need) return { ok: false, reason: 'unknown' };
  if (!take(e.inv, need)) return { ok: false, reason: 'materials' };
  e.inv[drink] = (e.inv[drink] | 0) + 1;
  (e.perish || (e.perish = {}))[drink] = s.day + m.spoilDays;
  return { ok: true, out: drink };
}

export function fulfillCustomOrder(s, smithIdx, order) {
  const r = craftGear(s, smithIdx, order.key);
  if (!r.ok) return r;
  const buyer = getNpc(s, order.buyerIdx), smith = getNpc(s, smithIdx), price = Math.max(1, order.price | 0);
  if (buyer.copper < price) return { ok: false, reason: 'buyer_poor' };
  setNpc(s, order.buyerIdx, { copper: buyer.copper - price, esteem: buyer.esteem + 2 });
  setNpc(s, smithIdx, { copper: smith.copper + price });
  if (r.item) r.item.owner = order.buyerIdx;
  return { ok: true, item: r.item, price };
}

export function stampMakerMark(s, item, smithIdx) {
  if (!item) return null;
  item.mark = (getNpc(s, smithIdx).entityId & 0xffff) | ((s.day & 0xff) << 16);
  return item.mark;
}
