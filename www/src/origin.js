// www/src/origin.js — D'où vient cet objet ? (pur, 0 DOM/Three/aléa). Tout objet du jeu est soit une matière que le monde donne
// (bois coupé, minerai extrait, blé moissonné, peau prélevée sur une bête…), soit un ouvrage fait de matières par un geste de
// métier (forge, établi, feu, alambic, main). madeOf(clé) donne la recette, rawOf(clé) la ramène aux matières premières : un test
// vérifie que plus rien dans le catalogue n'échappe à cette règle.
// L'origine d'un exemplaire n'est pas stockée : elle se déduit. Un objet forgé garde son poinçon (qui, quel jour) ; une pile du
// sac vient du bourg de qui la porte, et l'artisan est celui du métier dans ce bourg (le forgeron le plus proche sinon, venu par
// la route). Seul le héros retient d'où lui vient chaque ouvrage (ext.src : { objet: lieu }, -2 = fait de ses mains), parce qu'il
// voyage : quelques dizaines d'octets.
//   originOf(s, ref) -> { key, how, src, by, mats, raw, maker, town, day, spoil } ; originText / ownerText : la phrase à afficher.
import { WEAPON_MATRIX, ARMOR_MATRIX, ALCHEMY_MATRIX, RECIPES } from './data_gear.js';
import { MATH_CAPS, CROPS } from './data_world.js';
import { craftGear, cookMeal, brewDrink } from './crafting.js';
import { ALLOYS } from './forge_work.js'; import { GOOD } from './zone_goods.js'; import { MADE } from './zone_craft.js';
import { prepOf } from './alchemy.js';
import { getNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { LGD_KINDS, lgdTrophy } from './lgd_data.js';
import { placeName } from './repute.js';
import { itemName } from './interact_env.js';
import { nameOf } from './interact_npc.js';
import { placeAt, RENT } from './owner.js';
import { docOf, KINDS } from './wr_store.js';

// Ce que la nature donne, et par quel geste.
export const SOURCE_FR = Object.freeze({ wood: 'coupé en forêt', rock: 'tiré de la roche', vein: 'extrait d\'un filon', field: 'récolté aux champs', pick: 'cueilli dans la nature',
  hunt: 'prélevé sur une bête abattue', herd: 'donné par le bétail', fish: 'pêché', water: 'puisé', shore: 'ramassé sur la grève', old: 'façonné par les Anciens et tiré d\'une ruine',
  mint: 'frappé au coin du royaume', time: 'gâté par le temps', dead: 'ramassé au pied des arbres', bank: 'tiré de la berge' });
const RAW = {}, raw = (src, keys) => { for (const k of keys.split(' ')) RAW[k] = src; };
raw('wood', 'log resin'); raw('rock', 'stone'); raw('vein', 'ore_iron ore_coal ore_copper ore_silver ore_gold ore_starsteel'); for (const k in GOOD) if (GOOD[k].src) RAW[k] = GOOD[k].src; // les matières des zones : zone_goods.js
raw('field', CROPS.map((c) => c.key).join(' ') + ' grape fodder'); raw('pick', 'herb berries mushroom reed honey sage nightshade yarrow mandrake moss ember_root saffron wolfsbane');
raw('hunt', 'meat pelt hide tusk fat antler scale heart bones fang gall feather sinew ' + LGD_KINDS.map(lgdTrophy).join(' ')); raw('herd', 'wool milk egg'); raw('fish', 'fish'); raw('water', 'water'); raw('shore', 'salt');
raw('old', 'relic'); raw('mint', 'copper'); raw('time', 'rot'); raw('dead', 'twig branch'); // bois mort (deadwood.js)
// Ouvrages que ni l'Atelier ni la forge ne listaient : la recette dit enfin de quoi ils sont faits.
const X = (inp, bench) => ({ inp, bench });
const EXTRA = { rope: X({ thread: 4 }, 'hand'), thread: X({ flax: 1 }, 'hand'), needle: X({ bones: 1 }, 'hand'), waterskin: X({ hide: 1, thread: 2 }, 'hand'), satchel: X({ hide: 2, thread: 3 }, 'hand'), hidebag: X({ hide: 2, sinew: 1 }, 'hand'), basket: X({ reed: 6, branch: 2 }, 'hand'), pack: X({ leather: 3, thread: 4 }, 'hand'), bigpack: X({ leather: 4, branch: 4, rope: 2 }, 'hand'), // fil, gourde : surv_items.js
  leather: X({ hide: 1 }, 'hand'), oil: X({ fat: 1 }, 'fire'), charcoal: X({ log: 1 }, 'fire'), paper: X({ reed: 2 }, 'hand'),
  spirit: X({ ale: 1 }, 'alembic'), helm_hood: X({ wool: 2 }, 'hand'), helm_cap: X({ leather: 1 }, 'hand'), helm_skullcap: X({ ingot_iron: 1 }, 'forge'), helm_nasal: X({ ingot_iron: 2 }, 'forge'),
  helm_kettle: X({ ingot_iron: 2 }, 'forge'), helm_horned: X({ ingot_iron: 2, antler: 2 }, 'forge'),
  helm_straw: X({ wheat: 2 }, 'hand'), helm_fur: X({ pelt: 1 }, 'hand'), helm_coif: X({ ingot_iron: 3, leather: 1 }, 'forge'), helm_bascinet: X({ ingot_iron: 2 }, 'forge'), helm_greathelm: X({ ingot_iron: 3 }, 'forge'), ingot_bronze: X(ALLOYS.bronze.inp, 'forge'), ingot_silver: X(ALLOYS.silver.inp, 'forge'), ingot_starsteel: X(ALLOYS.starsteel.inp, 'forge'), ...MADE };
const VERB = { pen: 'Écrit', draw: 'Dessiné', forge: 'Forgé', wood: 'Façonné à l\'établi', stone: 'Taillé', hand: 'Fait à la main', fire: 'Préparé au feu', alembic: 'Distillé' };
const TRADE = { forge: 4, alembic: 3 }; // établi -> métier (classe) de l'artisan ; les autres ouvrages se font au foyer

export const sourceOf = (key) => RAW[key] || '';
// Recette d'un ouvrage : { inp: { matière: n }, bench } ; null pour une matière première ou une clé inconnue.
export function madeOf(key) {
  if (RAW[key]) return null;
  if (EXTRA[key]) return EXTRA[key];
  if (/^waterskin_[1-4]$/.test(key)) return X({ waterskin: 1, water: +key.slice(10) }, 'hand'); // la gourde et l'eau puisée dedans
  if (key.endsWith('_seed') && RAW[key.slice(0, -5)]) return X({ [key.slice(0, -5)]: 1 }, 'hand');
  if (RECIPES[key]) return X(RECIPES[key].inp, RECIPES[key].bench);
  const g = WEAPON_MATRIX[key] || ARMOR_MATRIX[key];
  if (g && key !== 'fists') return X(craftGear.cost(key), g.mat === 'wood' ? 'wood' : 'forge');
  if (cookMeal.need[key] || brewDrink.need[key]) return X(cookMeal.need[key] || brewDrink.need[key], 'fire');
  if (key.startsWith('potion_') && ALCHEMY_MATRIX[key.slice(7)]) { const p = ALCHEMY_MATRIX[key.slice(7)]; return X({ [p.herb]: 2, [p.base]: 1 }, 'alembic'); }
  const x = prepOf(key); if (x && x.organ) return X({ [x.plant.k]: 1, [x.mineral.k]: 1, [x.organ.k]: 1 }, 'alembic');
  return null;
}
export const known = (key) => !!(RAW[key] || madeOf(key));
// Matières premières d'un exemplaire, recettes dépliées : { matière: quantité } ; null si une branche ne mène à rien de connu.
export function rawOf(key, n = 1, out = {}, depth = 0) {
  if (RAW[key]) { out[key] = (out[key] || 0) + n; return out; }
  const m = madeOf(key); if (!m || depth > 6) return null;
  for (const k in m.inp) if (!rawOf(k, n * m.inp[k], out, depth + 1)) return null;
  return out;
}
// Tout ce que le jeu sait fabriquer ou récolter (matrices, recettes, cuisine, alchimie, matières).
export function catalog() {
  const S = new Set([...Object.keys(RAW), ...Object.keys(EXTRA), ...Object.keys(RECIPES), ...Object.keys(WEAPON_MATRIX), ...Object.keys(ARMOR_MATRIX), ...Object.keys(cookMeal.need), ...Object.keys(brewDrink.need),
    ...Object.keys(ALCHEMY_MATRIX).map((k) => 'potion_' + k), ...CROPS.map((c) => c.key + '_seed'), ...Object.values(ALLOYS).map((a) => a.ingot)]);
  S.delete('fists'); return [...S];
}

const E0 = Object.freeze({}), N = {}, FL = MATH_CAPS.FLAGS;
const TOWNS = SETTLEMENTS.filter((t) => t.r > 0);
function nearTown(x, y) { let b = -1, bd = 1e9; for (const t of TOWNS) { const d = Math.hypot(t.x - x, t.y - y); if (d < bd) { bd = d; b = t.id; } } return b; }
// L'artisan du métier `cls` au bourg `town` (premier installé, vivant ou non) ; pour la forge, à défaut, celui du bourg le plus proche.
function crafter(s, town, cls) {
  const C = s._mk && s._mk.n === s.npcCount ? s._mk : (s._mk = { n: s.npcCount, m: new Map() }), k = town * 8 + cls;
  if (C.m.has(k)) return C.m.get(k);
  let best = -1, far = -1, bd = 1e9; const T = SETTLEMENTS[town];
  for (let i = 0; i < s.npcCount && best < 0; i++) {
    const e = s.ext[i]; if (!e || (e.cls | 0) !== cls || e.town === undefined || i === s.playerIdx || (s.dv.getUint8(i * 64 + 63) & 7) < 3 || s.dv.getUint32(i * 64 + 32, true) & (FL.HOSTILE | FL.BEAST)) continue;
    if (e.town === town) best = i; else if (T && SETTLEMENTS[e.town]) { const U = SETTLEMENTS[e.town], d = Math.hypot(U.x - T.x, U.y - T.y); if (d < bd) { bd = d; far = i; } }
  }
  C.m.set(k, best >= 0 ? best : far); return C.m.get(k);
}

// Un écrit, une carte : son auteur, son bourg, son jour (wr_store.js).
function penned(s, key, r) {
  const hand = r.a >= 0 && r.a < s.npcCount && getNpc(s, r.a, N).entityId === r.e ? r.a : -1;
  return { key, how: 'made', src: '', by: r.k === 'map' ? 'draw' : 'pen', mats: KINDS[r.k].need, raw: null, maker: hand, pen: r.n, town: r.t ?? -1, day: r.d | 0, spoil: false };
}
// Origine d'un exemplaire. ref : { idx, key } (porté), { item } (objet forgé suivi), { x, y, key } (posé là).
export function originOf(s, ref) {
  const dk = ref.item ? '' : String(ref.key), doc = dk.startsWith('wr_') && docOf(s, dk); if (doc) return penned(s, dk, doc);
  const it = ref.item || null, key = it ? it.key : ref.key, m = madeOf(key), o = { key, how: RAW[key] ? 'raw' : m ? 'made' : 'unknown', src: RAW[key] || '', by: m ? m.bench : '', mats: m ? m.inp : null, raw: rawOf(key), maker: -1, town: -1, day: 0, spoil: false };
  const lz = !it && ref.idx >= 0 && (s.ext[ref.idx] || E0).lz, idx = it ? it.owner : lz && lz[ref.key] !== undefined ? lz[ref.key] % 1000 : ref.idx, e = idx >= 0 ? s.ext[idx] || E0 : E0; // loué : d'où le tient son bailleur
  if (it && it.mark) { o.maker = (it.mark & 0xffff) - 1; o.day = (it.mark >>> 16) & 0xff; o.town = (s.ext[o.maker] || E0).town ?? -1; if (o.maker === s.playerIdx) o.town = -2; return o; } // le poinçon dit tout
  if (idx === s.playerIdx && idx >= 0) o.town = e.src && e.src[key] !== undefined ? e.src[key] : -1;
  else if (idx >= 0) { const n = getNpc(s, idx, N); o.spoil = !!(n.bitFlags & FL.HOSTILE); o.town = o.spoil || e.town === undefined ? nearTown(n.gridX, n.gridY) : e.town; }
  else if (ref.x !== undefined) { const p = placeAt(ref.x, ref.y); o.town = p >= 0 ? p : -1; }
  if (o.how !== 'made' || o.town === -2) { if (o.town === -2) o.maker = s.playerIdx; return o; }
  const cls = TRADE[o.by], home = o.town >= 0 && o.town < 100 ? o.town : -1;
  if (cls !== undefined && home >= 0) { o.maker = crafter(s, home, cls); if (o.maker >= 0 && (s.ext[o.maker] || E0).town !== home) o.far = (s.ext[o.maker] || E0).town; }
  else if (cls === undefined && idx >= 0 && idx !== s.playerIdx && !o.spoil) o.maker = idx; // ouvrage du foyer : fait par qui le porte
  return o;
}

const FR = { barley: 'orge', hops: 'houblon', grape: 'raisin', fodder: 'fourrage', water: 'eau', copper: 'cuivre', charcoal: 'charbon de bois', paper: 'papier', spirit: 'eau-de-vie', snare: 'collet',
  bear_trap: 'piège à ours', spike_pit: 'fosse à pieux', tripwire_bell: 'fil à clochette', oil_slick: 'flaque d\'huile', deadfall: 'assommoir' };
const SELF = { pen: 'Écrit', draw: 'Dessiné', forge: 'Forgé', wood: 'Façonné', stone: 'Taillé', fire: 'Préparé', alembic: 'Distillé' };
const label = (k) => FR[k] || (k.endsWith('_seed') ? 'semences' : itemName(k)), cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const list = (o) => Object.keys(o).map((k) => label(k) + (o[k] > 1 ? ' ×' + o[k] : '')).join(', ');
const who = (s, i) => { const n = getNpc(s, i, N), e = s.ext[i] || E0; return nameOf(n, e) + (e.fam ? ' ' + e.fam : ''); };
const at = (id) => placeName.of(id).replace(/^d(e |u |es )/, (m) => (m === 'de ' ? 'à ' : m === 'du ' ? 'au ' : 'aux '));
// La phrase d'origine (fiche d'objet, fouille) : qui l'a fait, où, de quoi ; ou quel geste l'a tiré du monde.
export function originText(s, o) {
  if (o.how === 'raw') return `${cap(label(o.key))} : ${SOURCE_FR[o.src]}${o.town >= 0 && o.src !== 'old' && o.src !== 'mint' ? ', du côté ' + placeName.of(o.town) : ''}.`;
  if (o.how !== 'made') return '';
  const self = o.maker >= 0 && o.maker === s.playerIdx, place = o.far !== undefined ? o.far : o.town;
  const by = self ? 'de tes mains' : o.maker >= 0 || o.pen ? `par ${o.pen || who(s, o.maker)}` + (place >= 0 ? ', ' + placeName.of(place) : '') : place >= 0 ? at(place) : '';
  const head = `${self ? SELF[o.by] || 'Fait' : VERB[o.by] || 'Fait'}${by ? ' ' + by : ''}${o.day ? `, au jour ${o.day}` : ''}${o.far !== undefined && o.town >= 0 ? `, venu par la route jusqu'${at(o.town).replace(/^à /, 'à ')}` : ''}.`;
  const rawK = o.raw ? Object.keys(o.raw).filter((k) => !(o.mats && o.mats[k])) : [];
  return (o.spoil ? 'Butin de rapine. ' : '') + head + (o.mats ? ` Il y faut : ${list(o.mats)}` + (rawK.length ? ` (au départ : ${rawK.map(label).join(', ')}).` : '.') : '');
}
// À qui c'est, en clair (o = ownerOf(...)).
export function ownerText(s, o) {
  if (o.rent >= 0) return `Loué à ${who(s, o.rent)} (${RENT.fee} c par jour)`;
  if (o.hot) return `Volé ${o.town >= 0 ? at(o.town) : ''}`.trim();
  if (o.mine) return 'À toi';
  if (o.who >= 0) return (o.dead ? 'Revient à ' : 'À ') + who(s, o.who);
  if (o.kind === 'town') return `À la communauté ${placeName.of(o.town)}`;
  return o.kind === 'cart' ? 'Cargaison d\'un attelage' : 'À personne';
}

// Le héros retient d'où lui vient chaque ouvrage : à chaque lot d'événements, ce qui a grossi dans son sac prend le lieu où il se
// tient (-2 s'il vient de le fabriquer). Les matières premières ne retiennent rien : la nature suffit à les expliquer.
export function feedOrigin(s, ev) {
  const p = s.playerIdx, e = p >= 0 ? s.ext[p] : null; if (!e || !e.inv) return 0;
  const T = s._src && s._src.p === p ? s._src : (s._src = { p, sum: -1, inv: {} }), inv = e.inv; let sum = 0, k = 0;
  for (const key in inv) sum += (inv[key] | 0) * 31 + key.length;
  if (sum === T.sum) return 0;
  if (T.sum >= 0) {
    let code = -3;
    for (const key in inv) {
      if (!((inv[key] | 0) > (T.inv[key] | 0)) || RAW[key]) continue;
      if (code === -3) { const n = getNpc(s, p, N); code = ev.some((x) => x.t === 'crafted' && x.idx === p) ? -2 : placeAt(n.gridX, n.gridY); }
      if (code === -1) { if (e.src) delete e.src[key]; } else (e.src || (e.src = {}))[key] = code;
      k++;
    }
    if (e.src) { for (const key in e.src) if (!(inv[key] > 0)) delete e.src[key]; if (!Object.keys(e.src).length) delete e.src; }
  }
  T.sum = sum; T.inv = Object.assign({}, inv);
  return k;
}
export function installOrigin(s) { if (!s.taps.includes(feedOrigin)) s.taps.push(feedOrigin); return s; }
