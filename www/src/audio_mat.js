// www/src/audio_mat.js — De quoi un objet est fait et combien il pèse, donc quel bruit il fait (pur : clés et matrices, rien d'audio).
// Chaque objet du jeu a une matière sonore : métal, mailles, bois, tissu, cuir, verre, pierre, pièces, papier, os, vivres, liquide,
// chair. Le poids donne la hauteur (léger = aigu, lourd = grave) et l'appui. Le sol où il tombe change le son : herbe et boue étouffent,
// pavé et pierre claquent, plancher résonne, l'eau éclabousse, la neige avale. Les recettes de synthèse sont dans audio_mat_fx.js.
import { WEAPON_MATRIX, ARMOR_MATRIX, COOKING_MATRIX } from './data_gear.js'; import { GOOD } from './zone_goods.js';

export const MATS = Object.freeze(['metal', 'chain', 'wood', 'cloth', 'leather', 'glass', 'stone', 'coin', 'paper', 'bone', 'food', 'liquid', 'flesh', 'thing']);
const RX = [ // [matière, motif dans la clé] : le premier qui colle
  ['coin', /coin|copper|silver_c|gold|purse|money|ducat|denier/],
  ['glass', /potion|flask|bottle|vial|glass|lens|^ink/],
  ['liquid', /^(ale|wine|mead|water|milk|oil|beer|cider|brine)|jug|keg|bucket/],
  ['paper', /book|letter|scroll|map|deed|note|parchment|writ|charter|ledger|page|tome/],
  ['chain', /^mail|chain|shackle|fetter/],
  ['metal', /iron|steel|bronze|silver|starsteel|ore|ingot|nail|pot$|kettle|pan$|helm|plate|horseshoe|pick|sickle|knife|saw|tongs|anvil|hammer|key|lock|lantern|bell|blade|hook|scythe|shears|prosth/],
  ['stone', /stone|rock|flint|gem|clay|brick|salt|coal|whet|quern|marble/],
  ['bone', /bone|tusk|antler|horn|skull|tooth|teeth|scale|claw|shell|heart/],
  ['leather', /leather|hide|pelt|fur|boot|belt|strap|saddle|harness|bridle|skin|quiver|sling/],
  ['cloth', /cloth|wool|flax|linen|bandage|rope|tunic|robe|cape|hood|bag|satchel|pack|basket|sack|tourniquet|gambeson|dress|shirt|blanket|thread|net|outfit/],
  ['wood', /wood|plank|log|bow|arrow|bolt|shaft|stick|branch|chest|table|chair|bed|barrel|door|wall|fence|torch|club|staff|crate|cart|wheel|bench|shelf|cradle|ladder|loom|roof|campfire/],
  ['food', /bread|meat|fish|cheese|berr|mushroom|egg|herb|honey|apple|wheat|seed|grain|stew|pie|roast|jerky|porridge|carrot|turnip|cabbage|onion|flour|rot$|fat$/]
];
const GRAMS = { metal: 900, chain: 1500, wood: 1200, cloth: 300, leather: 600, glass: 250, stone: 1500, coin: 40, paper: 60, bone: 300, food: 250, liquid: 800, flesh: 0, thing: 500 };
const METAL = { wood: 'wood', bronze: 'metal', iron: 'metal', steel: 'metal', silver: 'metal', starsteel: 'metal', flesh: 'flesh' };
const ARMOR = { gambeson: 'cloth', leather: 'leather', mail: 'chain', plate: 'metal' };
const PR = [1.35, 1, 0.8, 0.62], CACHE = new Map(), SOFT = /^(cloth|paper|food)$/;

// { mat, grams, w (0 léger, 1 moyen, 2 lourd, 3 très lourd), pr (hauteur du son) } ; objet partagé figé : ne pas modifier.
export function matOf(key) {
  const k = String(key || ''); let c = CACHE.get(k);
  if (c) return c;
  const w = WEAPON_MATRIX[k], a = ARMOR_MATRIX[k]; let mat = 'thing', g = 0;
  if (w) { mat = w.base === 'bow' || (w.base === 'crossbow' && w.mat === 'wood') ? 'wood' : w.base === 'sling' ? 'leather' : METAL[w.mat] || 'metal'; g = w.grams; }
  else if (a) { mat = a.base === 'shield' ? (a.mat === 'wood' ? 'wood' : 'metal') : ARMOR[a.base] || 'metal'; g = a.grams; }
  else if (GOOD[k]) { mat = GOOD[k].snd; g = GOOD[k].g; }
  else if (COOKING_MATRIX[k]) mat = COOKING_MATRIX[k].drink ? 'liquid' : 'food';
  else for (const [m, re] of RX) if (re.test(k)) { mat = m; break; }
  g = g || GRAMS[mat];
  const wc = g < 150 ? 0 : g < 1300 ? 1 : g < 5000 ? 2 : 3;
  c = Object.freeze({ mat, grams: g, w: wc, pr: PR[wc] });
  if (CACHE.size > 600) CACHE.clear();
  CACHE.set(k, c);
  return c;
}

// Sol d'une case (getCell) : 'soft' herbe/terre/boue, 'hard' pierre/route/pavé, 'wood' plancher/pont, 'water', 'snow'.
const SURF = ['soft', 'soft', 'hard', 'hard', 'water', 'soft', 'hard', 'snow', 'wood', 'hard'];
export function surfaceOf(cell, winter = false) {
  if (cell & (1 << 23)) return (cell & 0x38f) === 0x81 ? 'hard' : 'wood'; // drapeau Interior (grid.js) ; roche des galeries (mine_map.FLOOR)
  const s = cell & 15, cover = (cell >> 10) & 3, f = SURF[s] || 'soft';
  if (cover === 3 && s === 2) return 'wood'; // route sur l'eau = pont de planches
  return winter && f === 'soft' ? 'snow' : f;
}

// Clés de synthèse d'un geste sur un objet : act 'take' (on le prend), 'drop' (il tombe sur surf), 'equip', 'hit' (il reçoit un coup).
// Retourne [[clé, volume, hauteur], …] (1 à 2 couches) ; [] si rien à entendre.
export function objectSound(key, act, surf = 'soft', out = []) {
  const m = matOf(key); out.length = 0;
  if (m.mat === 'flesh') return out;
  const mk = 'syn_mat_' + (m.mat === 'thing' ? 'wood' : m.mat), hv = 0.55 + m.w * 0.15;
  if (act === 'take' || act === 'equip') { out.push([mk, act === 'equip' ? 0.7 : 0.5, m.pr * 1.08]); return out; }
  if (act === 'hit') { out.push([mk, 0.8, m.pr]); return out; }
  if (surf === 'water') { out.push(['syn_splash', 0.4 + m.w * 0.2, m.pr]); return out; }
  if (surf === 'snow') { out.push(['syn_surf_snow', hv, m.pr]); return out; }
  out.push([mk, surf === 'soft' ? 0.45 : 0.85, m.pr]); // l'herbe étouffe le tintement
  if (!SOFT.test(m.mat) && (m.w >= 1 || surf !== 'soft')) out.push(['syn_surf_' + surf, hv, m.pr]); // tissu, papier, vivres : pas de choc
  return out;
}

// Ce qu'on entend d'un être qui marche selon ce qu'il porte : 'syn_mat_chain' (mailles), 'syn_mat_metal' (plates), 'syn_mat_coin'
// (bourse lourde), 'syn_mat_leather' (cuir qui craque) ou ''. gear = ext.gear, heavy = bourse qui tinte (money.jingles).
export function gearRattle(gear, heavy) {
  if (heavy) return 'syn_mat_coin';
  const a = gear && gear.armor ? ARMOR_MATRIX[gear.armor] : null;
  if (!a) return gear && /^helm_(skullcap|nasal|kettle|horned)/.test(gear.head || '') ? 'syn_mat_metal' : '';
  return a.base === 'mail' ? 'syn_mat_chain' : a.base === 'plate' ? 'syn_mat_metal' : a.base === 'leather' ? 'syn_mat_leather' : '';
}
