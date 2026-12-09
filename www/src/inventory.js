// www/src/inventory.js — Sac et équipement (pur, headless) : catalogue d'objets, 4 emplacements visibles, consommables, poids porté.
// Emplacements : weapon (main D), off (main G : bouclier), armor (corps), head (casque). L'objet équipé reste dans le sac (marqué).
import { WEAPON_MATRIX, ARMOR_MATRIX, COOKING_MATRIX, ALCHEMY_MATRIX } from './data_gear.js';
import { getNpc, setNpc } from './state.js';

export const ITEM_SLOTS = ['weapon', 'off', 'head', 'armor'];
const HELMS = { hood: [1, 0.02, 400], cap: [1, 0.03, 500], skullcap: [3, 0.05, 1200], nasal: [4, 0.08, 1800], kettle: [5, 0.1, 2200], horned: [6, 0.12, 2600] };
const TWO_HANDS = /^(greatsword|bow|crossbow|spear)$/;
const W_FR = { dagger: 'Dague', sword: 'Épée', axe: 'Hache', mace: 'Masse', spear: 'Lance', greatsword: 'Espadon', bow: 'Arc', crossbow: 'Arbalète', sling: 'Fronde', fists: 'Poings' };
const A_FR = { gambeson: 'Gambison', leather: 'Armure de cuir', mail: 'Cotte de mailles', plate: 'Harnois', shield: 'Bouclier' };
const H_FR = { hood: 'Capuche', cap: 'Bonnet de cuir', skullcap: 'Calotte de fer', nasal: 'Casque à nasal', kettle: 'Chapel de fer', horned: 'Casque à cornes' };
const M_FR = { wood: 'bois', bronze: 'bronze', iron: 'fer', steel: 'acier', silver: 'argent', starsteel: 'astracier', flesh: '' };
const MISC_FR = { bread: 'Pain', stew: 'Ragoût', fish: 'Poisson', cheese: 'Fromage', porridge: 'Bouillie', pie: 'Tourte', roast: 'Rôti', jerky: 'Viande séchée',
  ale: 'Bière', wine: 'Vin', mead: 'Hydromel', bandage: 'Bandage', tourniquet: 'Garrot', arrow: 'Flèches', bolt: 'Carreaux', stone: 'Pierres', plank: 'Planches',
  log: 'Bûches', meat: 'Viande crue', pelt: 'Fourrure', hide: 'Peau', leather: 'Cuir', wheat: 'Blé', wheat_seed: 'Semences de blé', campfire: 'Feu de camp', wool: 'Laine', flax: 'Lin' };
const W_ICO = { greatsword: 'sword', crossbow: 'bow' }; // icônes : ids de ui_icons.js (base par défaut)
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const cap = (k) => k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, ' ');

export function itemInfo(key) { // { key, kind, slot, label, icon, grams, stats }
  const w = WEAPON_MATRIX[key], a = ARMOR_MATRIX[key];
  if (w) return { key, kind: 'weapon', slot: 'weapon', two: TWO_HANDS.test(w.base), label: W_FR[w.base] + (M_FR[w.mat] ? ' de ' + M_FR[w.mat] : ''), icon: W_ICO[w.base] || w.base, mat: w.mat, grams: w.grams,
    stats: { Dégâts: w.dmg, Précision: w.acc, Pénétration: Math.round(w.pen * 100) + ' %', Portée: w.range, PA: w.ap } };
  if (a) return { key, kind: 'armor', slot: a.base === 'shield' ? 'off' : 'armor', label: A_FR[a.base] + ' de ' + M_FR[a.mat], icon: a.base, mat: a.mat, grams: a.grams,
    stats: { Seuil: a.dt, Réduction: Math.round(a.dr * 100) + ' %', ...(a.cover ? { Couverture: a.cover + ' %' } : {}), Fatigue: Math.round(a.fat * 100) + ' %' } };
  if (key.startsWith('helm_') && HELMS[key.slice(5)]) { const [dt, dr, g] = HELMS[key.slice(5)]; return { key, kind: 'armor', slot: 'head', label: H_FR[key.slice(5)], icon: key === 'helm_hood' || key === 'helm_cap' ? 'hood' : 'helm', mat: dt >= 3 ? 'iron' : 'wood', grams: g, stats: { Seuil: dt, Réduction: Math.round(dr * 100) + ' %' } }; }
  const c = COOKING_MATRIX[key];
  if (c) return { key, kind: 'food', label: MISC_FR[key] || cap(key), icon: c.drink ? 'drink' : 'food', grams: 300, use: c.drink ? 'Boire' : 'Manger', stats: c.drink ? { Soif: -c.thirst, Ivresse: '+' + c.intox } : { Faim: -c.hunger, ...(c.thirst ? { Soif: -c.thirst } : {}) } };
  if (key === 'bandage' || key === 'tourniquet') return { key, kind: 'care', label: MISC_FR[key], icon: 'care', grams: 80, use: 'Soigner', stats: key === 'bandage' ? { PV: '+12', Saignement: 'stoppé' } : { Saignement: 'stoppé' } };
  if (key.startsWith('potion_') && ALCHEMY_MATRIX[key.slice(7)]) { const p = ALCHEMY_MATRIX[key.slice(7)]; return { key, kind: 'care', label: 'Potion (' + p.effect.replace('_', ' ') + ')', icon: 'potion', grams: 250, use: 'Boire', stats: { Puissance: p.power } }; }
  if (key === 'arrow' || key === 'bolt' || key === 'stone') return { key, kind: 'ammo', label: MISC_FR[key], icon: 'ammo', grams: 30, stats: {} };
  return { key, kind: 'material', label: MISC_FR[key] || cap(key), icon: 'material', grams: 500, stats: {} };
}

function owned(s, idx, key) { // exemplaires (pile du sac + objets forgés marqués à son nom)
  let n = ext(s, idx).inv[key] | 0;
  for (const it of s.items) if (it.owner === idx && it.key === key) n++;
  return n;
}

export function listInventory(s, idx) { // [{ ...itemInfo, n, equipped, q }] trié : équipé, armes, armures, soins, vivres, munitions, matériaux
  const e = ext(s, idx), out = new Map(), ORDER = { weapon: 0, armor: 1, care: 2, food: 3, ammo: 4, material: 5 };
  const add = (key, n, q) => { if (!(n > 0) || key === 'fists') return; const r = out.get(key) || { ...itemInfo(key), n: 0, q: 0 }; r.n += n; r.q = Math.max(r.q, q | 0); out.set(key, r); };
  for (const k in e.inv) add(k, e.inv[k] | 0, 0);
  for (const it of s.items) if (it.owner === idx) add(it.key, 1, it.q);
  const eq = new Set(ITEM_SLOTS.map((k) => e.gear[k]).filter(Boolean));
  return [...out.values()].map((r) => ((r.equipped = eq.has(r.key)), r))
    .sort((a, b) => (b.equipped - a.equipped) || (ORDER[a.kind] - ORDER[b.kind]) || a.label.localeCompare(b.label));
}

export function gearStats(s, idx) { // résumé pour la fiche : attaque, défense, poids porté
  const g = ext(s, idx).gear, w = WEAPON_MATRIX[g.weapon] || WEAPON_MATRIX.fists;
  let dt = 0, dr = 0, cover = 0;
  for (const k of ['armor', 'off', 'head']) { if (!g[k]) continue; const i = itemInfo(g[k]), a = ARMOR_MATRIX[g[k]]; dt += a ? a.dt : i.stats.Seuil | 0; dr += a ? a.dr : (HELMS[g[k].slice(5)] || [0, 0])[1]; cover += a ? a.cover : 0; }
  return { dmg: w.dmg, acc: w.acc, range: w.range, dt, dr: Math.min(0.8, dr), cover, grams: carried(s, idx) };
}

function carried(s, idx) {
  let g = 0; for (const r of listInventory(s, idx)) g += r.grams * r.n;
  setNpc(s, idx, { carryGrams: g });
  return g;
}

export function equipItem(s, idx, key) { // { ok, slot, removed[] } : arme à deux mains <-> bouclier exclusifs
  const info = itemInfo(key), e = ext(s, idx), g = e.gear;
  if (!info.slot) return { ok: false, reason: 'not_gear' };
  if (owned(s, idx, key) < 1) return { ok: false, reason: 'missing' };
  const removed = [];
  if (info.slot === 'off' && WEAPON_MATRIX[g.weapon] && TWO_HANDS.test(WEAPON_MATRIX[g.weapon].base)) { removed.push(g.weapon); g.weapon = 'fists'; }
  if (info.two && g.off) { removed.push(g.off); g.off = null; }
  if (g[info.slot] && g[info.slot] !== 'fists' && g[info.slot] !== key) removed.push(g[info.slot]);
  g[info.slot] = key;
  s.events.push({ t: 'equip', idx, slot: info.slot, key, tick: s.tick });
  carried(s, idx);
  return { ok: true, slot: info.slot, removed };
}

export function unequipSlot(s, idx, slot) {
  const g = ext(s, idx).gear; if (!ITEM_SLOTS.includes(slot) || !g[slot] || g[slot] === 'fists') return { ok: false, reason: 'empty' };
  const key = g[slot]; g[slot] = slot === 'weapon' ? 'fists' : null;
  s.events.push({ t: 'equip', idx, slot, key: null, tick: s.tick });
  return { ok: true, key };
}

function take(s, idx, key) { // retire 1 exemplaire : pile d'abord, puis objet forgé de moindre qualité
  const e = ext(s, idx);
  if ((e.inv[key] | 0) > 0) { e.inv[key]--; return true; }
  let best = -1; s.items.forEach((it, i) => { if (it.owner === idx && it.key === key && (best < 0 || it.q < s.items[best].q)) best = i; });
  if (best < 0) return false;
  s.items.splice(best, 1); return true;
}

export function useItem(s, idx, key) { // vivres, boissons, soins, potions
  const info = itemInfo(key); if (!info.use) return { ok: false, reason: 'not_usable' };
  const n = getNpc(s, idx); if (!take(s, idx, key)) return { ok: false, reason: 'missing' };
  const c = COOKING_MATRIX[key], fx = key.startsWith('potion_') ? ALCHEMY_MATRIX[key.slice(7)].effect : null, patch = {};
  if (c) Object.assign(patch, { hunger: n.hunger - (c.hunger | 0) * 2, thirst: n.thirst - (c.thirst | 0) * 2, intox: n.intox + (c.intox | 0) });
  if (key === 'bandage' || fx === 'antiseptic') Object.assign(patch, { hp: Math.min(n.maxHp, n.hp + 12), injuryFlags: n.injuryFlags & ~32 });
  if (key === 'tourniquet' || fx === 'clot') patch.injuryFlags = n.injuryFlags & ~32;
  if (fx === 'sleep') patch.fatigue = n.fatigue - 60;
  if (fx === 'warm') patch.cold = n.cold - 60;
  setNpc(s, idx, patch); carried(s, idx);
  s.events.push({ t: 'use', idx, key, tick: s.tick });
  return { ok: true, key };
}

export function dropItem(s, idx, key) { // jette 1 exemplaire ; déséquipe si c'était le dernier
  if (!take(s, idx, key)) return { ok: false, reason: 'missing' };
  const g = ext(s, idx).gear;
  if (owned(s, idx, key) < 1) for (const k of ITEM_SLOTS) if (g[k] === key) unequipSlot(s, idx, k);
  carried(s, idx);
  return { ok: true };
}

export function grantStarterKit(s, idx) { // une fois par personnage (anciennes sauvegardes comprises)
  const e = ext(s, idx); if (e.kit) return false;
  e.kit = 1;
  for (const [k, n] of [['sword_iron', 1], ['dagger_bronze', 1], ['bow_wood', 1], ['arrow', 20], ['gambeson_wood', 1], ['leather_bronze', 1], ['shield_wood', 1], ['helm_hood', 1], ['helm_nasal', 1]]) e.inv[k] = (e.inv[k] | 0) + n;
  const g = e.gear || {}; // équipement du profil (progression.js) : rangé dans le sac pour pouvoir le retirer / remettre
  for (const k of ITEM_SLOTS) if (g[k] && g[k] !== 'fists') { if (itemInfo(g[k]).slot !== k) g[k] = k === 'weapon' ? 'fists' : null; else if (owned(s, idx, g[k]) < 1) e.inv[g[k]] = 1; }
  e.gear = { weapon: 'sword_iron', armor: 'gambeson_wood', off: null, head: null, ...(g.weapon && g.weapon !== 'fists' ? g : {}) };
  carried(s, idx);
  return true;
}
