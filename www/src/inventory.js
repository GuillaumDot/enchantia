// www/src/inventory.js — Sac et équipement (pur, headless) : catalogue d'objets, 5 emplacements, consommables, poids porté.
// Emplacements : weapon (main D), off (main G : bouclier), armor (corps), head (casque), bag (le sac : bags.js). L'objet équipé reste dans le sac (marqué).
import { alchInfo, usePrep } from './alchemy.js';
import { WEAPON_MATRIX, ARMOR_MATRIX, COOKING_MATRIX, ALCHEMY_MATRIX } from './data_gear.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { placeCampfire } from './camp.js';
import { placeModule } from './building.js';
import { catchIll, cureIll } from './body.js';
import { PROS, fitProsthesis, splint } from './combat_body.js'; import { bandageWound } from './wounds.js';
import { coinGrams } from './money.js';
import { dropAt } from './ground.js';
import { lightTorch } from './light.js'; import { coatWith } from './afflict.js';
import { armOf, HELMS as HM } from './arms.js';
import { kindle, makeTorch } from './deadwood.js';
import { survInfo, isSkin, skinsIn, sipFrom, skinKey, SKIN } from './surv_items.js'; import { clothInfo, isCloth, wearItem, wearing } from './textile.js'; import { lgdInfo } from './lgd_data.js'; import { goodInfo } from './zone_goods.js'; import { wornBag } from './bags.js';
const BUILD_FR = { wall_wood: 'Mur en bois', wall_stone: 'Mur en pierre', castle_wall: 'Mur du château', castle_gate: 'Portail du château', well: 'Puits', wood_pile: 'Réserve de bois', signpost: 'Panneau', dummy: 'Mannequin d\'exercice', target: 'Cible de tir', road: 'Route pavée', door: 'Porte', door_wood: 'Porte', roof: 'Toit', bed: 'Lit', table: 'Table', chest: 'Coffre', forge_master: 'Grande forge', mill: 'Moulin à bras',
  chair: 'Chaise', bookshelf: 'Bibliothèque', cupboard: 'Armoire', rug: 'Tapis', candelabra: 'Candélabre', alchemy_table: 'Table d\'alchimie' };

export const ITEM_SLOTS = ['weapon', 'off', 'head', 'armor', 'bag'];
const HELMS = Object.fromEntries(Object.entries(HM).map(([k, h]) => [k, [h.dt, h.dr, h.g]])); // coiffes : arms.js
// Ce qu'on peut avaler tel quel quand on n'a rien d'autre : [faim, soif, risque de flux de ventre (1 chance sur n, 0 = aucun)]. Cuit, c'est plus sûr et plus nourrissant.
export const RAW_FOOD = Object.freeze({ berries: [6, 4, 0], mushroom: [8, 0, 6], meat: [18, 0, 2], egg: [8, 2, 8], milk: [5, 20, 0], honey: [10, 0, 0], turnip: [8, 3, 0], cabbage: [8, 4, 0], rot: [10, 0, 1] });
const COAT = /^(poison|sleep)$/; // potions qui s'étalent sur une lame au lieu de se boire
const TWO_HANDS = { test: (b) => !!(armOf(b) || {}).two }, PROS_FR = { peg: 'Jambe de bois', hook: 'Crochet', articulated: 'Prothèse articulée' };
const H_FR = Object.fromEntries(Object.entries(HM).map(([k, h]) => [k, h.fr])); // noms : arms.js (armOf.label)
const MISC_FR = { bread: 'Pain', stew: 'Ragoût', fish: 'Poisson', cheese: 'Fromage', porridge: 'Bouillie', pie: 'Tourte', roast: 'Rôti', jerky: 'Viande séchée',
  ale: 'Bière', wine: 'Vin', mead: 'Hydromel', bandage: 'Bandage', tourniquet: 'Garrot', arrow: 'Flèches', bolt: 'Carreaux', stone: 'Pierres', plank: 'Planches',
  log: 'Bûches', meat: 'Viande crue', pelt: 'Fourrure', hide: 'Peau', leather: 'Cuir', wheat: 'Blé', wheat_seed: 'Semences de blé', campfire: 'Feu de camp', twig: 'Brindilles', branch: 'Branches mortes', wool: 'Laine', flax: 'Lin',
  ore_iron: 'Minerai de fer', ore_coal: 'Charbon', ore_copper: 'Minerai de cuivre', ore_silver: 'Minerai d\'argent', ore_gold: 'Minerai d\'or', ore_starsteel: 'Astracier brut', ingot_iron: 'Lingot de fer', ingot_steel: 'Lingot d\'acier', ingot_bronze: 'Lingot de bronze', ingot_silver: 'Lingot d\'argent', ingot_starsteel: 'Lingot d\'astracier',
  stone_block: 'Pierre taillée', paper: 'Papier', charcoal: 'Fusain', feather: 'Plumes', herb: 'Herbes', berries: 'Baies', mushroom: 'Champignons', reed: 'Roseaux', honey: 'Miel', bones: 'Ossements', fat: 'Graisse', egg: 'Œufs', milk: 'Lait', salt: 'Sel', rot: 'Nourriture gâtée', turnip: 'Navets', cabbage: 'Choux' };
const TOOL_FR = { hatchet: ['Hache de bûcheron', 'hatchet', 'Abattre les arbres'], pickaxe: ['Pioche', 'pickaxe', 'Casser roches et filons'], sickle: ['Serpe', 'sickle', 'Cueillir les buissons'], rod: ['Canne à pêche', 'rod', 'Pêcher'], lockpick: ['Crochets de serrurier', 'sickle', 'Crocheter portes, coffres et poternes'] };
const matIcon = (k) => k === 'leather' ? 'm_leather' : k === 'charcoal' ? 'ore:coal' : /^(ore|ingot)_/.test(k) ? k.replace('_', ':') : k; // icônes : ids de ui_icons.js (« base:teinte » pour minerais et lingots)
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const cap = (k) => k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, ' ');

export function itemInfo(key) { // { key, kind, slot, label, icon, grams, stats }
  if (itemInfo.wr && (key.startsWith('wr_') || key === 'paper')) return itemInfo.wr(key); // écrits et papier : wr_store.js
  if (itemInfo.sp && /^(rn|sc)_/.test(key)) { const i = itemInfo.sp(key); if (i) return i; } // runes et parchemins : spells.js
  if (itemInfo.key && key.startsWith('key_')) return itemInfo.key(key); // clés de maison et de poterne : homes.js
  const sv = survInfo(key) || clothInfo(key) || lgdInfo(key) || goodInfo(key); if (sv) return sv; // gourde en peau, fil, tendons, aiguille, corde (surv_items.js)
  const w = WEAPON_MATRIX[key], a = ARMOR_MATRIX[key];
  if (w) return { key, kind: 'weapon', slot: 'weapon', two: TWO_HANDS.test(w.base), label: key === 'fists' ? 'Poings' : armOf.label(key), icon: w.base, mat: w.mat, grams: w.grams,
    stats: { Dégâts: w.dmg, Précision: w.acc, Pénétration: Math.round(w.pen * 100) + ' %', Portée: w.range, PA: w.ap } };
  if (a) return { key, kind: 'armor', slot: a.base === 'shield' ? 'off' : 'armor', label: armOf.label(key), icon: a.form || a.base, mat: a.mat, grams: a.grams,
    stats: { Seuil: a.dt, Réduction: Math.round(a.dr * 100) + ' %', ...(a.cover ? { Couverture: a.cover + ' %' } : {}), Fatigue: Math.round(a.fat * 100) + ' %' } };
  if (key.startsWith('helm_') && HELMS[key.slice(5)]) { const [dt, dr, g] = HELMS[key.slice(5)]; return { key, kind: 'armor', slot: 'head', label: H_FR[key.slice(5)], icon: key, mat: HM[key.slice(5)].metal ? 'iron' : 'wood', grams: g, stats: { Seuil: dt, Réduction: Math.round(dr * 100) + ' %' } }; }
  const c = COOKING_MATRIX[key];
  if (c) return { key, kind: 'food', label: MISC_FR[key] || cap(key), icon: key, grams: 300, use: c.drink ? 'Boire' : 'Manger', stats: c.drink ? { Soif: -c.thirst, Ivresse: '+' + c.intox } : { Faim: -c.hunger, ...(c.thirst ? { Soif: -c.thirst } : {}) } };
  if (key === 'bandage' || key === 'tourniquet') return { key, kind: 'care', label: MISC_FR[key], icon: key, grams: 80, use: 'Soigner', stats: key === 'bandage' ? { PV: '+12', Saignement: 'stoppé' } : { Saignement: 'stoppé' } };
  if (key.startsWith('potion_') && ALCHEMY_MATRIX[key.slice(7)]) { const p = ALCHEMY_MATRIX[key.slice(7)]; return { key, kind: 'care', label: 'Potion (' + p.effect.replace('_', ' ') + ')', icon: 'potion', grams: 250, use: COAT.test(p.effect) ? 'Enduire' : 'Boire', stats: { Puissance: p.power, ...(COAT.test(p.effect) ? { Lame: '3 coups qui saignent ' + (p.effect === 'poison' ? 'empoisonnent' : 'endorment') } : {}) } }; }
  if (RAW_FOOD[key]) { const r = RAW_FOOD[key]; return { key, kind: key === 'rot' ? 'material' : 'food', label: MISC_FR[key] || cap(key), icon: matIcon(key), grams: key === 'meat' ? 500 : 200, use: r[0] < r[1] ? 'Boire' : key === 'meat' ? 'Manger cru' : 'Manger', stats: { ...(r[0] ? { Faim: -r[0] * 2 } : {}), ...(r[1] ? { Soif: -r[1] * 2 } : {}), ...(r[2] ? { Risque: r[2] <= 2 ? 'ventre malade' : 'parfois malade' } : {}) } }; }
  if (key === 'herb') return { key, kind: 'care', label: MISC_FR[key], icon: 'herb', grams: 60, use: 'Mâcher', stats: { Fièvre: 'apaisée', Ventre: 'apaisé' } };
  if (TOOL_FR[key]) return { key, kind: 'tool', label: TOOL_FR[key][0], icon: TOOL_FR[key][1], grams: 900, stats: { Usage: TOOL_FR[key][2] } };
  if (key === 'campfire') return { key, kind: 'material', label: 'Feu de camp', icon: 'campfire', grams: 2500, use: 'Poser', stats: { Usage: 'dormir, cuisiner, sauvegarder' } };
  if (BUILD_FR[key] && placeModule.kinds[key]) return { key, kind: 'material', label: BUILD_FR[key], icon: key === 'chest' ? 'chest' : /^(wall|roof|door)/.test(key) ? 'build' : 'furniture', grams: 4000, use: 'Poser', stats: { Usage: 'construction : se pose devant soi', Solidité: placeModule.kinds[key].hp } };
  if (PROS[key]) return { key, kind: 'care', label: MISC_FR[key] || PROS_FR[key], icon: matIcon(key), grams: key === 'peg' ? 900 : 1400, use: 'Ajuster', stats: { Remplace: key === 'peg' ? 'une jambe' : key === 'hook' ? 'une main' : 'bras ou jambe', Effet: key === 'peg' ? 'marche à 1 PA de plus' : key === 'hook' ? 'frappe et porte un bouclier' : 'comme avant' } };
  if (key === 'lantern') return { key, kind: 'tool', label: 'Lanterne', icon: 'campfire', grams: 6000, use: 'Allumer / souffler', stats: { Nuit: 'éclaire ; ni vent ni pluie ne l\'éteignent', Huile: '12 h ; une fiole la remplit' } }; // prise à son poteau (obj_use.js)
  if (key === 'oil' || key === 'torch') return { key, kind: 'ammo', label: key === 'oil' ? 'Fiole d\'huile' : 'Torche', icon: matIcon(key), grams: 400, stats: { Combat: key === 'oil' ? 'se lance : on y glisse, elle s\'embrase' : 'se lance : met le feu à l\'huile et à l\'herbe sèche', ...(key === 'torch' ? { Nuit: 'éclaire 3 h ; on te voit de loin' } : {}) }, ...(key === 'torch' ? { use: 'Allumer / souffler' } : {}) };
  if (key === 'arrow' || key === 'bolt' || key === 'stone') return { key, kind: 'ammo', label: MISC_FR[key], icon: key, grams: 30, stats: {} };
  if (key === 'twig' || key === 'branch') return { key, kind: 'material', label: MISC_FR[key], icon: 'log', grams: key === 'twig' ? 40 : 700, use: key === 'twig' ? 'Faire un feu' : 'Faire une torche', stats: key === 'twig' ? { Feu: '3 brindilles, 2 branches' } : { Torche: '1 branche, 1 brindille' } }; // bois mort (deadwood.js)
  return alchInfo(key) || { key, kind: 'material', label: MISC_FR[key] || cap(key), icon: matIcon(key), grams: 500, stats: {} }; // préparations et ingrédients d'alchimie : alchemy.js
}

function owned(s, idx, key) { // exemplaires (pile du sac + objets forgés marqués à son nom)
  let n = ext(s, idx).inv[key] | 0;
  for (const it of s.items) if (it.owner === idx && it.key === key) n++;
  return n;
}

export function listInventory(s, idx) { // [{ ...itemInfo, n, equipped, q }] trié : équipé, armes, armures, soins, vivres, munitions, matériaux
  const e = ext(s, idx), out = new Map(), ORDER = { weapon: 0, armor: 1, tool: 2, care: 3, food: 4, ammo: 5, material: 6 };
  const add = (key, n, q) => { if (!(n > 0) || key === 'fists') return; const r = out.get(key) || { ...itemInfo(key), n: 0, q: 0 }; r.n += n; r.q = Math.max(r.q, q | 0); out.set(key, r); };
  for (const k in e.inv) add(k, e.inv[k] | 0, 0);
  for (const it of s.items) if (it.owner === idx) add(it.key, 1, it.q);
  const eq = new Set(ITEM_SLOTS.map((k) => (k === 'bag' ? wornBag(e) : e.gear[k])).filter(Boolean));
  return [...out.values()].map((r) => ((r.equipped = eq.has(r.key) || wearing(e, r.key)), r))
    .sort((a, b) => (b.equipped - a.equipped) || (ORDER[a.kind] - ORDER[b.kind]) || a.label.localeCompare(b.label));
}

export function gearStats(s, idx) { // résumé pour la fiche : attaque, défense, poids porté
  const g = ext(s, idx).gear, w = WEAPON_MATRIX[g.weapon] || WEAPON_MATRIX.fists;
  let dt = 0, dr = 0, cover = 0;
  for (const k of ['armor', 'off', 'head']) { if (!g[k]) continue; const i = itemInfo(g[k]), a = ARMOR_MATRIX[g[k]]; dt += a ? a.dt : i.stats.Seuil | 0; dr += a ? a.dr : (HELMS[g[k].slice(5)] || [0, 0])[1]; cover += a ? a.cover : 0; }
  return { dmg: w.dmg, acc: w.acc, range: w.range, dt, dr: Math.min(0.8, dr), cover, grams: carried(s, idx) };
}

function carried(s, idx) {
  let g = coinGrams(s, idx) + (gearStats.arms ? gearStats.arms(s, idx) : 0); for (const r of listInventory(s, idx)) g += r.grams * r.n; // les pièces pèsent (money.js) ; ce qu'il porte à bras aussi (tote.js)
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
  const e = ext(s, idx), g = e.gear, key = slot === 'bag' ? g.bag || wornBag(e) : g[slot]; if (!ITEM_SLOTS.includes(slot) || !key || key === 'fists') return { ok: false, reason: 'empty' };
  g[slot] = slot === 'weapon' ? 'fists' : null; if (slot === 'bag' && owned(s, idx, key) < 1) delete g.bag; // sac perdu : le prochain se mettra tout seul
  s.events.push({ t: 'equip', idx, slot, key: null, tick: s.tick });
  return { ok: true, key };
}

function take(s, idx, key, fine = false) { // retire 1 exemplaire : pile d'abord, puis objet forgé de moindre qualité ; fine : le plus beau d'abord
  const e = ext(s, idx); let best = -1; s.items.forEach((it, i) => { if (it.owner === idx && it.key === key && (best < 0 || (fine ? it.q > s.items[best].q : it.q < s.items[best].q))) best = i; });
  if ((e.inv[key] | 0) > 0 && !(fine && best >= 0)) { e.inv[key]--; return true; }
  if (best < 0) return false;
  return s.items.splice(best, 1)[0]; // l'objet forgé lui-même (posé au sol, il garde son nom)
}

Object.assign(listInventory, { take, owned, carried }); // pour qui passe un objet d'un sac à l'autre (mate_gear.js)

export function useItem(s, idx, key) { // vivres, boissons, soins, potions
  const info = itemInfo(key); if (!info.use) return { ok: false, reason: 'not_usable' };
  if (info.use === 'Lire' || info.use === 'Écrire') return { ok: true, key, read: info.use === 'Lire', write: info.use === 'Écrire', text: '' }; // ouvre la fenêtre de lecture (ui_read.js)
  if (info.use === 'Lancer') { if (s.net || (s.ext[idx] || {}).peer) return { ok: false, key, text: 'Sur l\'île d\'un ami, la magie se tait.' }; const r = useItem.cast ? useItem.cast(s, idx, key) : { ok: false, text: '' }; carried(s, idx); return r; } // un sort (spell_out.js)
  if (info.use === 'Ajuster') { const r = fitProsthesis(s, idx, key); if (r.ok) carried(s, idx); return Object.assign(r, { key }); } // prothèse posée sur le membre perdu (combat_body.js)
  if (isCloth(key)) return wearItem(s, idx, key); // l'habit s'enfile ou s'ôte, il reste au sac (textile.js)
  if (info.use === 'Poser') { const r = placeCampfire.any(s, idx, key); if (r.ok) carried(s, idx); return Object.assign(r, { key }); } // pose devant soi (camp.js)
  if (key.startsWith('prep_')) { const r = usePrep(s, idx, key); carried(s, idx); return r; } // les 480 préparations (alchemy.js)
  if (info.use === 'Enduire') { const r = coatWith(s, idx, key); if (r.ok) carried(s, idx); return r; } // venin ou somnifère sur la lame (afflict.js)
  if (key === 'twig' || key === 'branch') { const r = key === 'twig' ? kindle(s, idx) : makeTorch(s, idx); if (r.ok) carried(s, idx); return Object.assign(r, { key }); } // feu de camp ou torche avec le bois mort du sac
  if (key === 'torch') return lightTorch(s, idx); // la nuit noire (light.js) : la torche ne s'use qu'en brûlant
  if (key === 'lantern') return lightTorch.lantern(s, idx);
  if (isSkin(key)) { const n0 = getNpc(s, idx); if (!sipFrom(ext(s, idx).inv)) return { ok: false, reason: 'empty' }; setNpc(s, idx, { thirst: Math.max(0, n0.thirst - SKIN.gulp) }); carried(s, idx); s.events.push({ t: 'skin_sip', idx, tick: s.tick }); return { ok: true, key }; } // une gorgée à la gourde entamée (surv_items.js)
  const n = getNpc(s, idx); if (!take(s, idx, key)) return { ok: false, reason: 'missing' };
  const c = COOKING_MATRIX[key], fx = key.startsWith('potion_') ? ALCHEMY_MATRIX[key.slice(7)].effect : null, patch = {};
  if (c) Object.assign(patch, { hunger: n.hunger - (c.hunger | 0) * 2, thirst: n.thirst - (c.thirst | 0) * 2, intox: n.intox + (c.intox | 0) });
  const raw = !c && RAW_FOOD[key];
  if (raw) { Object.assign(patch, { hunger: n.hunger - raw[0] * 2, thirst: n.thirst - raw[1] * 2 }); if (raw[2] && (hash2D(idx + s.tick, s.day, s.seed ^ 0xea7) >>> 0) % raw[2] === 0) catchIll(s, idx, 2, key === 'rot' ? 2 : 1); } // cru ou gâté : le ventre peut le payer
  if (key === 'herb' || key === 'sulfur_balm' || fx === 'antiseptic' || fx === 'warm') cureIll(s, idx, key === 'herb' ? 1 : key === 'sulfur_balm' ? 2 : 3);
  if (key === 'bandage' || key === 'sulfur_balm' || fx === 'antiseptic') Object.assign(patch, { hp: Math.min(n.maxHp, n.hp + 12), injuryFlags: n.injuryFlags & ~32 });
  if (key === 'tourniquet' || fx === 'clot') patch.injuryFlags = n.injuryFlags & ~32;
  if (fx === 'sleep') patch.fatigue = n.fatigue - 60;
  if (fx === 'warm') patch.cold = n.cold - 60;
  setNpc(s, idx, patch); carried(s, idx); if (key === 'bandage') { splint(s, idx); bandageWound(s, idx); } // un os brisé : le bandage sert d'attelle ; sinon il couvre la pire plaie (wounds.js)
  s.events.push({ t: 'use', idx, key, tick: s.tick });
  return { ok: true, key };
}

export function dropItem(s, idx, key, n = 1) { // pose n exemplaires à ses pieds (ground.js : visibles, à reprendre) ; déséquipe si c'était le dernier
  const at = getNpc(s, idx), forged = []; let k = 0;
  for (; k < n; k++) { const it = take(s, idx, key); if (!it) break; if (it !== true) forged.push(it); }
  if (!k) return { ok: false, reason: 'missing' };
  const g = ext(s, idx).gear;
  if (owned(s, idx, key) < 1) for (const q of ITEM_SLOTS) if (g[q] === key) unequipSlot(s, idx, q);
  if (idx === s.playerIdx || ext(s, idx).nosac) wornBag.clear(ext(s, idx)); carried(s, idx);
  dropAt(s, at.gridX, at.gridY, { [key]: k - forged.length }, { own: idx === s.playerIdx || !!ext(s, idx).follow, forged });
  s.events.push({ t: 'put_down', idx, key, n: k, x: at.gridX, y: at.gridY, tick: s.tick });
  return { ok: true, n: k };
}

const RAR = [['Commun', '#a89f8f'], ['Peu commun', '#7fbf4f'], ['Rare', '#5b9cff'], ['Épique', '#b77cff'], ['Légendaire', '#ff9a3c']];
const MAT_R = { wood: 0, flesh: 0, bronze: 0, iron: 1, steel: 2, silver: 3, starsteel: 4 };
export function itemRarity(r) { // { tier 0-4, label, color } : matériau + qualité de forge (q >= 60 : +1, q >= 85 : +2)
  const base = r.mat != null ? MAT_R[r.mat] | 0 : r.kind === 'care' ? 1 : 0, t = Math.min(4, base + (r.q >= 85 ? 2 : r.q >= 60 ? 1 : 0));
  return { tier: t, label: RAR[t][0], color: RAR[t][1] };
}

const LOWER = /^(PA|Fatigue)$/; // stats où « moins » est mieux
export function compareItem(s, idx, key) { // { cur, rows: [{ k, a, b, d, up }] } : chaque stat vs l'objet porté au même emplacement (null si déjà porté)
  const info = itemInfo(key); if (!info.slot) return null;
  const g = { ...ext(s, idx).gear, bag: wornBag(ext(s, idx)) }; if (g[info.slot] === key) return null;
  const cur = g[info.slot] && g[info.slot] !== 'fists' ? itemInfo(g[info.slot]) : info.slot === 'weapon' ? itemInfo('fists') : null;
  const ks = new Set([...Object.keys(info.stats), ...Object.keys(cur ? cur.stats : {})]);
  return { cur: cur ? cur.label : null, rows: [...ks].map((k) => { const a = parseFloat(info.stats[k]) || 0, b = cur ? parseFloat(cur.stats[k]) || 0 : 0, d = Math.round((a - b) * 10) / 10;
    return { k, a, b, d, up: d === 0 ? 0 : (d > 0) !== LOWER.test(k) ? 1 : -1 }; }) };
}

export function setBelt(s, idx, i, key) { // ceinture : 2 consommables à portée de main (bouton « Utiliser » en combat)
  const e = ext(s, idx), b = e.belt || (e.belt = [null, null]);
  if (key && isSkin(key)) key = skinKey(SKIN.cap); // la gourde : une case pour toutes, pleines ou entamées
  if (key && !itemInfo(key).use) return { ok: false, reason: 'not_usable' };
  for (let j = 0; j < b.length; j++) if (key && b[j] === key) b[j] = null;
  b[i] = key || null; return { ok: true };
}
export function useBelt(s, idx, i) { // utilise l'objet de la ceinture ; la case reste réservée (grisée) quand la pile est vide
  const b = ext(s, idx).belt, key = b && b[i];
  if (!key || (isSkin(key) ? !skinsIn(ext(s, idx).inv).water : owned(s, idx, key) < 1)) return { ok: false, reason: 'empty' };
  return useItem(s, idx, key);
}
export const beltState = (s, idx) => (ext(s, idx).belt || [null, null]).map((key) => key && { ...itemInfo((isSkin(key) && skinsIn.on(ext(s, idx).inv)) || key), n: isSkin(key) ? skinsIn(ext(s, idx).inv).water : owned(s, idx, key) }); // gourde : les gorgées qui restent

export function grantStarterKit(s, idx) { // une fois par personnage (anciennes sauvegardes comprises)
  const e = ext(s, idx); if (e.kit) { if (e.kit < 2) { e.kit = 2; for (const k of ['hatchet', 'pickaxe']) e.inv[k] = (e.inv[k] | 0) || 1; } return false; } // outils de récolte (anciennes sauvegardes)
  e.kit = 2;
  for (const [k, n] of [['sword_iron', 1], ['dagger_bronze', 1], ['bow_wood', 1], ['arrow', 20], ['gambeson_wood', 1], ['leather_bronze', 1], ['shield_wood', 1], ['helm_hood', 1], ['helm_nasal', 1], ['hatchet', 1], ['pickaxe', 1], ['bandage', 3], ['bread', 2], ['ale', 1], ['pack', 1]]) e.inv[k] = (e.inv[k] | 0) + n;
  const g = e.gear || {}; // équipement du profil (progression.js) : rangé dans le sac pour pouvoir le retirer / remettre
  for (const k of ITEM_SLOTS) if (g[k] && g[k] !== 'fists') { if (itemInfo(g[k]).slot !== k) g[k] = k === 'weapon' ? 'fists' : null; else if (owned(s, idx, g[k]) < 1) e.inv[g[k]] = 1; }
  if (!e.belt) e.belt = ['bandage', 'bread'];
  e.gear = { weapon: 'sword_iron', armor: 'gambeson_wood', off: null, head: null, ...(g.weapon && g.weapon !== 'fists' ? g : {}) };
  carried(s, idx);
  return true;
}
