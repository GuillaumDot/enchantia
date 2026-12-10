// www/src/interact_env.js — Environnement interactif (pur, headless) : couper du bois, cueillir, boire, pêcher, miner, cuisiner au feu.
// Kenshi / Gothic : chaque case du monde peut servir. Repousse déterministe (s.harv : case -> jour de repousse), aucune aléa hors s.rng.
import { getNpc, setNpc, hash2D } from './state.js';
import { getCell } from './grid.js';
import { sampleBiome } from './biome.js';
import { fishAction, mineAction } from './ecology.js';
import { cookMeal } from './crafting.js';
import { inspectSecretSite, updateFieldGuide } from './explore.js';
import { itemInfo } from './inventory.js';
import { campMenu, campAct, CAMP_OPTS } from './camp.js';

const N = {}, OCC = 1 << 20;
const FR = { berries: 'baies', herb: 'herbes médicinales', mushroom: 'champignons', reed: 'roseaux', honey: 'miel', resin: 'résine', plank: 'planches',
  stone: 'pierres', fish: 'poisson', meat: 'viande', pelt: 'fourrure', hide: 'peau', relic: 'relique', bones: 'ossements', ore_silver: 'minerai d\'argent',
  ore_iron: 'minerai de fer', ore_copper: 'minerai de cuivre', ore_coal: 'charbon', ore_gold: 'minerai d\'or', ore_starsteel: 'astracier brut', roast: 'rôti', bread: 'pain',
  torch: 'torche', rope: 'corde', milk: 'lait', antler: 'bois de cerf', tusk: 'défense', fat: 'graisse' };
const HERB_FR = { sage: 'Sauge', nightshade: 'Belladone', yarrow: 'Achillée', mandrake: 'Mandragore', moss: 'Mousse', ember_root: 'Racine-braise', saffron: 'Safran', wolfsbane: 'Aconit' };
// Cueillette par biome : [objet, quantité, herbe de l'herbier]
const GATHER = [[['berries', 3, 'yarrow'], ['herb', 2, 'sage']], [['mushroom', 2, 'moss'], ['resin', 1, 'sage']], [['mushroom', 3, 'nightshade'], ['herb', 2, 'wolfsbane']],
  [['reed', 3, 'mandrake'], ['herb', 2, 'moss']], [['herb', 2, 'saffron'], ['berries', 2, 'ember_root']], [['berries', 3, 'yarrow'], ['honey', 1, 'sage']]];
const REGROW = { tree: 3, bush: 2 };
const COOK = [['roast', 'Rôtir la viande', { meat: 2 }], ['fish', 'Griller le poisson', { fish: 1 }], ['bread', 'Cuire du pain', { wheat: 2 }]];

export const itemName = (k) => FR[k] || (itemInfo(k).label || k).toLowerCase();
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const key = (x, y) => x + ',' + y;
const ready = (s, x, y) => !s.harv || !(s.harv[key(x, y)] > s.day);
const regrow = (s, x, y, d) => { (s.harv || (s.harv = {}))[key(x, y)] = s.day + d; };

// Nature d'une case : tree | bush | water | ore | rock | null
function kindAt(s, x, y) {
  const v = getCell(s.grid, x, y), surf = v & 15, cover = (v >> 10) & 3;
  if (surf === 4) return 'water';
  if (surf === 6) return 'ore';
  if (surf === 3) return 'rock';
  if (v >>> 24) return null; // structure posée
  if (v & OCC && cover === 2) return 'tree';
  if (cover === 1 && !(v & OCC)) return 'bush';
  return null;
}

function menuFor(s, idx, k) {
  const p = getNpc(s, idx, N);
  if (k === 'tree') return [{ k: 'chop', label: 'Couper du bois' }];
  if (k === 'bush') return [{ k: 'gather', label: 'Cueillir' }];
  if (k === 'water') return p.thirst > 30 ? [{ k: 'drink', label: 'Boire' }, { k: 'fish', label: 'Pêcher' }] : [{ k: 'fish', label: 'Pêcher' }, { k: 'drink', label: 'Boire' }];
  if (k === 'ore') return [{ k: 'mine', label: 'Extraire le minerai' }, { k: 'search', label: 'Fouiller' }];
  if (k === 'rock') return [{ k: 'search', label: 'Fouiller' }, { k: 'mine', label: 'Casser la roche' }];
  return [];
}

const PRI = { ore: 0, bush: 1, tree: 2, water: 3, rock: 4 };
// Ressource à portée (case du joueur + 8 voisines) ; null si rien d'utile (buisson/arbre déjà récoltés ignorés).
export function findEnvAction(s, p) {
  let best = null, bs = 99;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = p.gridX + dx, y = p.gridY + dy, k = kindAt(s, x, y);
    if (!k || ((k === 'tree' || k === 'bush') && !ready(s, x, y))) continue;
    const sc = PRI[k] * 2 + (dx || dy ? 1 : 0);
    if (sc < bs) { bs = sc; best = { k, x, y }; }
  }
  if (!best) return null;
  const menu = menuFor(s, s.playerIdx, best.k);
  return { kind: 'env', sub: best.k, name: { tree: 'Arbre', bush: 'Buisson', water: 'Eau', ore: 'Filon', rock: 'Rocher' }[best.k], x: best.x, y: best.y, dist: Math.max(Math.abs(best.x - p.gridX), Math.abs(best.y - p.gridY)),
    label: menu[0].label + (menu.length > 1 ? ' …' : ''), menu };
}

// Options du feu de camp : dormir, se réchauffer (sauvegarde), recettes faisables avec le sac (sinon « Cuisiner » explique), ramasser.
export function fireMenu(s, idx, it) {
  const inv = ext(s, idx).inv, out = campMenu(s, idx, it), cook = [];
  for (const [meal, label, need] of COOK) if (Object.keys(need).every((k) => (inv[k] | 0) >= need[k])) cook.push({ k: 'cook_' + meal, label });
  out.splice(2, 0, ...(cook.length ? cook : [{ k: 'cook', label: 'Cuisiner' }]));
  return out;
}

const gain = (o) => '+ ' + Object.keys(o).map((k) => `${o[k]} ${itemName(k)}`).join(', ');
const add = (e, k, n) => { e.inv[k] = (e.inv[k] | 0) + n; };

// Exécute l'option `opt` (défaut : première du menu). Retourne { ok, text, clip }.
export function useEnv(s, idx, it, opt) {
  const e = ext(s, idx), n = getNpc(s, idx, N), o = opt || (it.menu && it.menu[0] && it.menu[0].k) || '';
  if (s.combat) return { ok: false, text: 'Pas le moment !' };
  if (CAMP_OPTS.includes(o)) return campAct(s, idx, it, o);
  if (o === 'cook') return { ok: false, text: 'Rien à cuire : 2 viandes, 1 poisson ou 2 blés.' };
  if (o.startsWith('cook_')) {
    const r = cookMeal(s, idx, o.slice(5));
    return r.ok ? { ok: true, text: gain({ [r.out]: 1 }) + ' (cuit au feu)', clip: 'loot_chest' } : { ok: false, text: 'Il te manque des ingrédients.' };
  }
  if (o === 'chop') {
    const axe = /axe/.test(e.gear.weapon || ''), q = axe ? 3 : 1;
    add(e, 'plank', q); regrow(s, it.x, it.y, REGROW.tree);
    setNpc(s, idx, { fatigue: Math.min(255, n.fatigue + 10) });
    return { ok: true, text: gain({ plank: q }) + (axe ? '' : ' (une hache irait plus vite)'), clip: 'forge_hammer' };
  }
  if (o === 'gather') {
    const b = sampleBiome(s.seed, it.x, it.y).b | 0, h = hash2D(it.x, it.y, s.seed ^ s.day), [k, q, herb] = GATHER[b % GATHER.length][h & 1];
    add(e, k, q); regrow(s, it.x, it.y, REGROW.bush);
    const g = updateFieldGuide(s, 'herb', herb), extra = g.isNew ? ` — Herbier : ${HERB_FR[herb]} !` : '';
    return { ok: true, text: gain({ [k]: q }) + extra, clip: 'loot_chest' };
  }
  if (o === 'drink') {
    setNpc(s, idx, { thirst: Math.max(0, n.thirst - 120) });
    return { ok: true, text: n.thirst > 30 ? 'L\'eau est froide. Ta soif s\'apaise.' : 'Tu bois une gorgée.', clip: 'loot_chest' };
  }
  if (o === 'fish') {
    const r = fishAction(s, idx, it.x, it.y, 'line');
    setNpc(s, idx, { fatigue: Math.min(255, n.fatigue + 4) });
    return r.ok && r.fish ? { ok: true, text: gain({ fish: 1 }), clip: 'loot_chest' } : { ok: false, text: r.reason === 'not_water' ? 'Pas d\'eau ici.' : 'Rien n\'a mordu…' };
  }
  if (o === 'mine') {
    const r = mineAction(s, idx, it.x, it.y, false);
    if (r.ok) return { ok: true, text: gain({ [r.item]: r.amt }), clip: 'forge_hammer' };
    return { ok: false, text: r.reason === 'cave_in' ? 'Éboulement ! Tu es blessé.' : r.reason === 'firedamp' ? 'Une odeur de grisou… recule !' : 'La roche résiste.' };
  }
  if (o === 'search') {
    const r = inspectSecretSite(s, idx, it.x, it.y);
    return r.ok ? { ok: true, text: `${{ cave: 'Grotte', ruin: 'Ruine', shrine: 'Autel' }[r.kind] || 'Crypte'} : ${gain({ [r.loot]: 1 })}`, clip: 'loot_chest' }
      : { ok: false, text: r.reason === 'dark' ? 'Trop sombre sans torche.' : r.reason === 'known' ? 'Déjà fouillé.' : 'Rien d\'intéressant.' };
  }
  return { ok: false, text: '' };
}
useEnv.kindAt = kindAt;
