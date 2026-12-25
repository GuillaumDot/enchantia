// www/src/refuse.js — Dire non (pur, 0 DOM/Three/aléa). Un habitant refuse un objet, un cadeau, une vente, une nouvelle, un tuyau ou une
// offre quand il en a déjà assez (have, full), quand il n'en a pas l'usage (useless), quand il n'aime pas ça (taste) ou quand ça ne
// l'intéresse pas (idle), et il dit pourquoi. Mêmes règles entre voisins, au comptoir et face au héros. Ce qu'il a refusé, on ne le lui
// repropose pas de la journée.
//   whyNot(s, i, k, how)     how : 'gift' (on le lui donne), 'buy' (on veut le lui vendre), 'offer' (on le lui propose sans qu'il ait rien
//                            demandé) -> null (il prend) ou la raison
//   refuseLine(s, i, k, why, h)   sa phrase ; deaf(s, b, tip), deafNews(s, b, t) : la raison de ne pas écouter, ou ''
//   whyNot.more              d'autres fils y ajoutent leurs objets : (s, i, k, how) -> undefined (pas à moi), null (il prend) ou la raison
// État transitoire : s.wt.no = { d, S: Set de « qui|quoi » refusés aujourd'hui }.
import { WEAPON_MATRIX, ARMOR_MATRIX } from './data_gear.js';
import { getNpc, hash2D } from './state.js';
import { transientOf } from './climate.js';
import { itemInfo } from './inventory.js';
import { tradeOf } from './livelihood.js';
import { npcRole } from './npc_look.js';
import { npcChoose } from './interact_npc.js';
import { homeOf } from './water_home.js';
import { pantryOf } from './market_trip.js';
import { affOf, willOf } from './mind_will.js';
import { wordsOf, TOOL, MATS, FUEL, wantsOf, meets, isFood, isTool, likeOf, worth } from './barter_need.js';
import { tipsOf } from './barter_tips.js';
import { some, the } from './barter_lines.js';

const N = {};
// shelf : unités d'un objet au-delà desquelles un étal n'en reprend plus (au moins ; deux fois son stock habituel sinon) ; held : chez un
// particulier ; fed : faim sous laquelle on n'a besoin de rien ; pantry : parts d'avance par bouche ; fond : affinité où l'on accepte pour
// faire plaisir ; luck : une offre sur N tente quand même ; rich : bourse (en soldes) de qui n'a pas besoin de louer son bras
export const REFUSE = Object.freeze({ shelf: 10, held: 2, fed: 60, pantry: 5, fond: 40, luck: 4, rich: 8, curious: 0.35 });
// Ce qu'une échoppe de métier reprend ; le marchand prend de tout.
const DEALS = { smith: /^(ore_|ingot_|arrow|bolt|nail|hide|leather|lockpick|tourniquet|stone_block|charcoal|horn|antler)/, farmer: /^(wheat|flax|wool|milk|honey|egg|turnip|cabbage|reed|feather|bones|rot|sickle|rope|hide)/,
  hunter: /^(hide|pelt|leather|arrow|bolt|antler|sinew|feather|bones|fat|rope|bow|dagger|spear|horn)/, priest: /^(herb|honey|bandage|tourniquet|wr_|paper|potion_|wine|mushroom|flax|salt)/ };
const ARMS = /^(guard|soldier|hunter|scout|smith|bandit|raider_bow|warlord)$/, SOFT = /^(ale|wine|bandage|herb|torch|rope|oil|salt)$/;
const armed = (k) => !!(WEAPON_MATRIX[k] || ARMOR_MATRIX[k] || k.startsWith('helm_'));
const hashK = (k) => { let h = 7; for (let c = 0; c < k.length; c++) h = (h * 31 + k.charCodeAt(c)) | 0; return h; };
const food = (k) => isFood(k) || itemInfo(k).kind === 'food';

// Ce qu'il n'aime pas : un goût ou deux chacun, jamais son péché mignon.
export const hates = (s, i, k) => food(k) && k !== likeOf(s, i) && k !== 'bread' && (hash2D(getNpc(s, i, N).entityId, hashK(k), s.seed | 0) >>> 0) % 9 === 0;

const memo = (s) => { const T = transientOf(s); return T.no && T.no.d === s.day ? T.no.S : (T.no = { d: s.day, S: new Set() }).S; };
export function whyNot(s, i, k, how = 'gift') {
  for (const f of whyNot.more) { const r = f(s, i, k, how); if (r !== undefined) return r; }
  const n = getNpc(s, i, {}), e = s.ext[i] || {}, inv = e.inv || {}, have = inv[k] | 0, role = npcRole(n, e), st = npcChoose.market && npcChoose.market.STOCK[role];
  if (wantsOf(s, i).some((w) => !w.swap && meets(s, i, w, [[k, 1]]))) return null; // il en cherchait
  if (st && (how === 'buy' || (how === 'offer' && role === 'merchant'))) { // une échoppe : de quoi la garnir, pas plus
    if (role !== 'merchant' && !(k in st) && !(DEALS[role] && DEALS[role].test(k)) && !(armed(k) && role === 'smith') && !(isTool(k) && role === 'smith') && !(food(k) && role === 'farmer') && !(k === 'meat' && role === 'hunter')) return 'useless';
    return have >= whyNot.shelf(st, k) ? 'full' : null;
  }
  const t = tradeOf(s, i, n, e), fond = affOf(s, i, s.playerIdx) >= REFUSE.fond && how === 'gift';
  if (isTool(k)) return TOOL[t] !== k ? 'useless' : have > 0 ? 'have' : null;
  if (food(k)) {
    if (hates(s, i, k) && !fond && n.hunger < 130) return 'taste';
    const H = homeOf(s, i, e), full = have > REFUSE.held || (H && n.hunger < REFUSE.fed && pantryOf(s, H.k) >= H.L.length * REFUSE.pantry); if (full && !fond) return 'have';
  } else if (armed(k)) { if (!ARMS.test(role)) return 'useless'; if (have > 0 || (e.gear && (e.gear.weapon === k || e.gear.armor === k))) return 'have'; }
  else if (SOFT.test(k) || FUEL.includes(k)) { if (have >= REFUSE.held) return 'have'; if (k === 'ale' && willOf(s, i).pious >= 0.75 && how !== 'gift') return 'taste'; }
  else if (!(MATS[t] || []).includes(k) && !(how === 'gift' && worth(s, i, k) >= 4)) return 'useless';
  else if (have > REFUSE.held) return 'have';
  if (how === 'gift') return null;
  return k === likeOf(s, i) || (hash2D(i, hashK(k), s.day) >>> 0) % REFUSE.luck === 0 ? null : 'idle'; // rien ne lui manque : de temps en temps il se laisse tenter
}
whyNot.more = []; whyNot.shelf = (st, k) => Math.max(REFUSE.shelf, (st[k] | 0) * 2); // ce qu'une échoppe garde d'un objet, au plus
// Ce que i a refusé aujourd'hui (le menu du héros le grise) : note, ou lecture sans raison.
export const said = (s, i, what) => memo(s).has(i + '|' + what);
said.no = (s, i, what) => { memo(s).add(i + '|' + what); return true; };

// --- ce qu'il en dit ---
const cap = (t) => t[0].toUpperCase() + t.slice(1), pick = (L, h) => L[(h >>> 0) % L.length], de = (t) => (/^([aeiouéèêâîôûœ]|herb)/i.test(t) ? 'd\'' : 'de ') + t;
const ofA = (k) => (wordsOf(k) ? de(some(k).replace(/^(du |de la |des )/, '')) : 'de ça'), ofMany = (k) => (wordsOf(k) ? de(wordsOf(k)[4]) : 'de ça'); // « d'une pioche », « de pain » ; « de haches »
export function refuseLine(s, i, k, why, h = 0, how = 'gift') {
  const w = !!wordsOf(k), so = w ? some(k) : 'ça';
  if (why === 'full') return pick([`J'ai déjà plus ${ofMany(k)} qu'il n'en faut.`, 'Mon étal en déborde. Repasse quand ce sera parti.', 'Non. J\'en ai trop, et ça ne part pas.'], h);
  if (why === 'have') return pick(['J\'en ai déjà, merci.', w ? `J'ai déjà ${so}. Garde ça pour un autre.` : 'J\'ai déjà ce qu\'il me faut.', 'Merci, mais j\'en ai assez pour la semaine.'], h);
  if (why === 'useless') return pick([`Qu'est-ce que je ferais ${ofA(k)} ?`, 'Avec le métier que je fais ? Ça ne me servirait à rien.', 'Je n\'en ai pas l\'usage. Vois avec quelqu\'un du métier.'], h);
  if (why === 'taste') return pick([w ? `Je n'aime pas ${the(k)}.` : 'Je n\'aime pas ça.', `${cap(so)} ? Très peu pour moi.`, 'Sans façon. Ça ne me réussit pas.'], h);
  if (why === 'known') return pick(['Je le savais déjà.', 'Tu ne m\'apprends rien.', 'On me l\'a déjà dit deux fois.'], h);
  if (why === 'mine') return pick(['Ça ne me regarde pas.', 'Les affaires des autres, tu sais…', 'Et alors ? J\'ai bien assez de mes propres affaires.'], h);
  if (why === 'rich') return pick(['Quitter mon toit pour ça ? J\'ai de quoi vivre.', 'Ma bourse est pleine. Trouve quelqu\'un qui a faim.', 'Ça ne m\'intéresse pas. Je suis bien où je suis.'], h);
  return how === 'gift' ? pick(['Non merci, garde-le.', 'Ce n\'est pas la peine, vraiment.'], h) : pick(['Non merci, ça ne m\'intéresse pas.', 'Rien ne me manque aujourd\'hui.', 'Une autre fois, peut-être.', 'Je n\'en ai pas envie, voilà tout.'], h);
}

// --- les paroles qu'on n'écoute pas ---
// b se soucie-t-il du tuyau x (barter_tips) ? '' : oui ; sinon la raison, telle qu'il la dirait.
export function deaf(s, b, x) {
  if (tipsOf(s, b).some((q) => q.t === x.t && q.j === x.j && q.k === x.k)) return 'known';
  if (x.t === 'need' || x.t === 'debt') return willOf(s, b).curious < REFUSE.curious ? 'mine' : ''; // les affaires d'un autre
  return whyNot(s, b, x.k, 'offer') || '';
}
// Une nouvelle t (tidings) : sans gravité, venue d'ailleurs, à qui n'est pas curieux. here : elle vient de chez lui.
export function deafNews(s, b, t, here = false) { return !here && (t.lv | 0) <= 1 && willOf(s, b).curious < REFUSE.curious ? 'mine' : ''; }
// Louer son bras : qui a la bourse pleine et ne doit rien au héros n'en a que faire.
export const deafHire = (s, i, pay) => (((s.ext[i] || {}).op | 0) < 20 && (getNpc(s, i, N).copper | 0) >= pay * REFUSE.rich ? 'rich' : '');
