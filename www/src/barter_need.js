// www/src/barter_need.js — Ce que chacun cherche et ce qu'il a de trop (pur, 0 DOM/Three/aléa). Rien au hasard : on cherche à manger
// quand le garde-manger baisse, des herbes quand on est malade, son outil quand on le loue ou qu'on n'en a pas, du bois quand la maison
// est froide, la matière de son métier (viande et poisson pour l'aubergiste, charbon et minerai pour le forgeron), et chacun a son péché
// mignon. On a de trop ce qui dépasse sa tenue de métier, sa faim, sa fièvre et ce qu'on lui a prêté ou loué. Sert aux échanges entre
// habitants (barter.js), aux tuyaux (barter_tips.js) et au dialogue avec le héros (barter_talk.js).
// État transitoire : s.wt.sh (ce que chacun a pris ou reçu aujourd'hui, par objet : barter_day.js le range le soir), s.wt.fw (maisons chauffées).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { transientOf } from './climate.js';
import { marketValue } from './economy.js';
import { barterTrade } from './locations.js';
import { npcRole } from './npc_look.js';
import { tradeOf } from './livelihood.js';
import { illOf } from './body.js';
import { kitOf } from './outfit.js';
import { npcChoose } from './interact_npc.js';
import { homeOf } from './water_home.js';
import { TX } from './textile_jobs.js'; import { wordsOfGood } from './zone_goods.js';
import { pantryOf, MARKET } from './market_trip.js';

const FL = MATH_CAPS.FLAGS, N = {}, E0 = Object.freeze({}), E0E = Object.freeze([]);
// hungry : faim qui presse ; purse : cuivres sous lesquels on ne se paie pas une envie ; cold : froid qui fait chercher du bois
export const NEED = Object.freeze({ hungry: 130, purse: 14, cold: 100, urgent: 70, real: 40, mats: 2 });
// Objet qui s'échange -> 'le|ton|partitif|un|plusieurs' (les mots de barter_lines.js). Ce qui n'est pas ici ne s'échange pas entre voisins.
export const WORDS = Object.freeze(Object.fromEntries(`bread:le pain|ton pain|du pain|un pain|pains
cheese:le fromage|ton fromage|du fromage|un fromage|fromages
fish:le poisson|ton poisson|du poisson|un poisson|poissons
meat:la viande|ta viande|de la viande|un morceau de viande|morceaux de viande
roast:le rôti|ton rôti|du rôti|un rôti|rôtis
jerky:la viande séchée|ta viande séchée|de la viande séchée|un morceau de viande séchée|morceaux de viande séchée
stew:le ragoût|ton ragoût|du ragoût|une part de ragoût|parts de ragoût
pie:la tourte|ta tourte|de la tourte|une tourte|tourtes
milk:le lait|ton lait|du lait|une cruche de lait|cruches de lait
berries:les baies|tes baies|des baies|un panier de baies|paniers de baies
mushroom:les champignons|tes champignons|des champignons|un panier de champignons|paniers de champignons
honey:le miel|ton miel|du miel|un pot de miel|pots de miel
egg:les œufs|tes œufs|des œufs|un œuf|œufs
ale:la bière|ta bière|de la bière|une cruche de bière|cruches de bière
wheat:le blé|ton blé|du blé|un sac de blé|sacs de blé
herb:les herbes|tes herbes|des herbes|une botte d'herbes|bottes d'herbes
bandage:le bandage|ton bandage|un bandage|un bandage|bandages
log:les bûches|tes bûches|des bûches|une bûche|bûches
branch:le bois mort|ton bois mort|du bois mort|un fagot|fagots
torch:la torche|ta torche|une torche|une torche|torches
rope:la corde|ta corde|une corde|une corde|cordes
plank:les planches|tes planches|des planches|une planche|planches
hide:la peau|ta peau|une peau|une peau|peaux
pelt:la fourrure|ta fourrure|une fourrure|une fourrure|fourrures
wool:la laine|ta laine|de la laine|un ballot de laine|ballots de laine
ore_coal:le charbon|ton charbon|du charbon|un sac de charbon|sacs de charbon
ore_iron:le minerai|ton minerai|du minerai de fer|un sac de minerai|sacs de minerai
hatchet:la hache|ta hache|une hache|une hache|haches
pickaxe:la pioche|ta pioche|une pioche|une pioche|pioches
sickle:la serpe|ta serpe|une serpe|une serpe|serpes
rod:la canne à pêche|ta canne à pêche|une canne à pêche|une canne à pêche|cannes à pêche`.split('\n').map((l) => { const k = l.indexOf(':'); return [l.slice(0, k), Object.freeze(l.slice(k + 1).split('|'))]; })));
// Les mots d'un objet : [« la hache », « ta hache », « une hache », « une hache » (un), « haches » (plusieurs)] ou null. D'autres fils y ajoutent les leurs (wordsOf.more : clé -> ces cinq mots, ou null).
export const wordsOf = (k) => { if (WORDS[k]) return WORDS[k]; for (const f of wordsOf.more) { const w = f(k); if (w) return w; } return null; };
wordsOf.more = [wordsOfGood]; // les matières des zones (zone_goods.js)
export const FOODS = Object.freeze(['stew', 'pie', 'roast', 'fish', 'meat', 'bread', 'cheese', 'jerky', 'milk', 'berries', 'mushroom', 'honey', 'egg']);
export const FUEL = Object.freeze(['log', 'branch']);
export const TOOL = Object.freeze({ logger: 'hatchet', miner: 'pickaxe', mason: 'pickaxe', farmer: 'sickle', peasant: 'sickle', herbalist: 'sickle', fisher: 'rod' });
// Matières qu'un métier rachète à ses voisins (elles rejoignent le soir l'ouvrage du bourg : barter_day.js).
export const MATS = Object.freeze({ innkeeper: ['meat', 'fish', 'mushroom', 'honey'], smith: ['ore_coal', 'ore_iron', 'hide', 'coke', 'flint'], herbalist: ['mushroom', 'honey', 'sulfur'], priest: ['herb', 'honey', 'sulfur'], mason: ['plank', 'log', 'clay', 'limestone'], groom: ['wheat'], miller: ['wheat', 'wool'], mage: ['herb', 'mushroom', 'crystal'], ...TX.mats });
const LIKES = ['fish', 'cheese', 'honey', 'meat', 'berries', 'ale', 'milk', 'bread', 'mushroom', 'ale']; // le péché mignon de chacun
const WORTH = { hatchet: 12, pickaxe: 14, sickle: 9, rod: 5, cheese: 3, roast: 5, jerky: 4, stew: 5, pie: 6, egg: 1, herb: 3, berries: 2, log: 1, branch: 1, ore_coal: 3 }; // là où la référence générale ne distingue pas
const food = new Set(FOODS);
export const isFood = (k) => food.has(k);
export const isTool = (k) => k === 'hatchet' || k === 'pickaxe' || k === 'sickle' || k === 'rod';

// Valeur d'un objet entre voisins, là où vit i (cuivres, non arrondie) : référence × racine de la rareté du bourg (economy.marketValue).
// Le marchand fait payer toute la rareté ; entre gens qui se croisent chaque jour, on n'ose pas.
export function worth(s, i, k) { const b = WORTH[k] ?? barterTrade.valueOf(k); return b * Math.sqrt(marketValue(s, i, k, b) / b); }

// Ce que chacun a pris ou reçu aujourd'hui pour l'échanger ou s'en servir : Map i -> { objet: n } (transitoire).
export function shareOf(s, i, make = false) {
  const T = transientOf(s), M = T.sh || (T.sh = new Map()); let o = M.get(i); if (!o && make) M.set(i, o = {}); return o || E0;
}
// add : sa part à céder ; got : ce qu'un voisin lui a cédé, pour s'en servir (clé '+objet' : ça ne se revend pas dans l'heure).
shareOf.add = (s, i, k, n) => { const o = shareOf(s, i, true); o[k] = Math.max(0, (o[k] | 0) + n); if (!o[k]) delete o[k]; };
shareOf.got = (s, i, k) => shareOf(s, i)['+' + k] | 0;
export const likeOf = (s, i) => LIKES[(hash2D(getNpc(s, i, N).entityId, 0xb1, s.seed | 0) >>> 0) % LIKES.length];

// Peut-il échanger ? (vivant, adulte, ni bête, ni hors-la-loi, ni compagnon de route)
export function trader(s, i) {
  const n = getNpc(s, i, N), e = s.ext[i]; return !!e && !!(n.bitFlags & FL.ALIVE) && !(n.bitFlags & (FL.BEAST | FL.PLAYER | FL.HOSTILE | FL.PRISON | FL.GHOST)) && (n.ageLife & 7) >= 3 && !e.follow;
}
const heldFood = (inv) => { let c = 0; for (const k of FOODS) c += inv[k] | 0; return c; };
const lentIn = (e, k) => { let c = 0; if (e.ln) for (const r of e.ln) if (r[2] === k) c += r[3]; return c; }; // objets qu'on lui a prêtés

// Ce que i cherche, du plus pressé au moins pressé : [{ k: objet ou 'food', n, w: 0..100 }].
export function wantsOf(s, i) {
  if (!trader(s, i)) return [];
  const n = getNpc(s, i, {}), e = s.ext[i], inv = e.inv || E0, out = [], add = (k, q, w) => out.push({ k, n: q, w });
  const t = tradeOf(s, i, n, e), H = homeOf(s, i, e), got = shareOf(s, i), bag = heldFood(inv), stall = t === 'merchant' || (t !== 'innkeeper' && e.shopDay === s.day);
  if (n.hunger >= NEED.hungry && !bag) add('food', 1, 85);
  else if (H && H.L.length * MARKET.low > pantryOf(s, H.k) + bag * MARKET.per) add('food', 2, 46);
  const ill = illOf(n), hurt = n.hp < n.maxHp * 0.6 || n.injuryFlags & 32;
  if (hurt && !(inv.bandage > 0)) add('bandage', 1, 78);
  if (ill.sev && !(inv.herb > 0)) add('herb', 1, 60 + ill.sev * 3);
  const tl = TOOL[t]; if (tl && !(wantsOf.gave && wantsOf.gave(s, i, tl)) && (!(inv[tl] > 0) || (e.lz && e.lz[tl] !== undefined))) add(tl, 1, inv[tl] > 0 ? 42 : 56); // loué : il voudrait le sien
  if (n.cold > NEED.cold && H && !warmed(s, H.k) && !FUEL.some((k) => inv[k] > 0)) add('log', 2, 50);
  if (!stall) for (const k of MATS[t] || []) if ((got['+' + k] | 0) < NEED.mats) add(k, NEED.mats, 40);
  if (!stall && (n.copper | 0) >= NEED.purse && !got.fav) { const k = likeOf(s, i); if (!(inv[k] > 0)) add(k, 1, 22); } // une envie, une fois par jour
  if (!stall && wantsOf.wish) { const k = wantsOf.wish(s, i); if (k && !(inv[k] > 0) && !out.some((w) => w.k === k)) add(k, 1, 30); } // ce qu'il a vu sur un étal et qui lui fait envie
  if (!stall && Object.keys(got).some((k) => isFood(k))) out.push({ k: 'other', n: 2, w: 20, swap: 1 }); // il a fait du pain : il le troquerait volontiers contre autre chose
  for (const f of wantsOf.more) { const L = f(s, i); if (L) out.push(...L); }
  return out.sort((a, b) => b.w - a.w);
}
wantsOf.more = []; // d'autres fils y posent leurs envies : (s, i) -> [{ k, n, w: 0..100 }] ou null (la carte d'une contrée, un livre…)
wantsOf.wish = null; // (s, i) -> l'objet d'un étal qui lui fait envie aujourd'hui, ou '' (stall_life.js)
wantsOf.gave = null; // (s, i, outil) -> vient-il de le rendre ? (barter.js)
const warmed = (s, k) => { const T = transientOf(s); return !!(T.fw && T.fw.get(k) === s.day); };
wantsOf.warm = (s, k) => { const T = transientOf(s); (T.fw || (T.fw = new Map())).set(k, s.day); }; // ce foyer a eu son feu aujourd'hui

// Ce que i peut céder : [[objet, n]] (le plus précieux d'abord). L'étal d'un marchand compte s'il est garni.
export function spareOf(s, i) {
  if (!trader(s, i)) return [];
  const e = s.ext[i], inv = e.inv || E0, out = []; let kit = null, n = null, t = '';
  for (const k in inv) {
    if (!(inv[k] > 0) || !(WORDS[k] || wordsOfGood(k))) continue; // et les matières des zones ; les objets des autres fils passent par spareOf.more
    if (!n) { n = getNpc(s, i, {}); kit = (kitOf(s, i) || E0).inv || E0; t = tradeOf(s, i, n, e); }
    const mk = npcChoose.market, stall = e.shopDay === s.day && mk && mk.STOCK[npcRole(n, e)], shown = stall && k in stall;
    let q = inv[k] - (e.lz && e.lz[k] !== undefined ? 1 : 0) - lentIn(e, k) - shareOf.got(s, i, k);
    if (TOOL[t] === k) q -= 1; else if (!shown && !isTool(k)) q -= kit[k] | 0; // son outil et ce que son métier lui fait porter restent à lui
    if (e.gear && (e.gear.weapon === k || e.gear.armor === k)) q -= 1;
    if (isFood(k) && !shown && n.hunger >= NEED.hungry) q -= 1;
    if (k === 'herb' && illOf(n).sev) q -= 1;
    if ((MATS[t] || E0E).includes(k)) q = 0; // la matière de son ouvrage ne se revend pas
    if (e.nu && !shown && !isFood(k)) q = Math.min(q, 0); // promis à un ouvrage (need_use.js)
    if (q > 0) out.push([k, q]);
  }
  for (const f of spareOf.more) { const L = f(s, i); if (L) for (const x of L) { const q = x[1] - shareOf.got(s, i, x[0]); if (q > 0 && !out.some((o) => o[0] === x[0])) out.push([x[0], q]); } }
  const m = s.mind && s.mind[i]; if (m && m.q && m.q.key) return out.filter(([k]) => k !== m.q.key && !k.startsWith(m.q.key)); // promis à un commanditaire
  return out.sort((a, b) => worth(s, i, b[0]) - worth(s, i, a[0]));
}
spareOf.more = []; // et ce qu'on peut céder d'eux : (s, i) -> [[objet, n]] ou null
// Dans la liste L de ce que l'autre peut céder, ce qui répond au besoin w : [objet, n] ou null ('food' : ce qu'il préfère, sinon le moins cher).
export function meets(s, i, w, L) {
  if (w.k === 'other') { const inv = (s.ext[i] || E0).inv || E0; return L.find((x) => isFood(x[0]) && !(inv[x[0]] > 0)) || null; }
  if (w.k !== 'food') return L.find((x) => x[0] === w.k) || (w.k === 'log' ? L.find((x) => x[0] === 'branch') : null) || null;
  const F = L.filter((x) => isFood(x[0])), like = likeOf(s, i); return F.find((x) => x[0] === like) || F[F.length - 1] || null;
}
