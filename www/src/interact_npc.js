// www/src/interact_npc.js — Conversations PNJ (pur, headless) : nouvelles, commerce, quêtes, recrutement, cour, soins, chemin, menaces.
// Baldur's Gate / Gothic : chaque métier a ses sujets. Choix = [{ k, label, off? }] ; npcChoose(k) -> { text, mode?, close?, combat? }.
import { MATH_CAPS, LOCATIONS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { npcRole } from './npc_look.js';
import { barterTrade } from './locations.js';
import { courtNpc } from './family.js';
import { socialChoices, socialChoose } from './interact_social.js';
import { addMapPin } from './explore.js';
import { enterCombat } from './combat.js';
import { provoke } from './relations.js';
import { itemName } from './interact_env.js';
import { questOffer, questOf, questCard, acceptQuest, turnInQuest, questLog, questState } from './quests.js';
import { offerText } from './quest_data.js';
import { lessonOffer, takeLesson, masterLine } from './masters.js';
import { stockShop, marketValue, marketReport, townPay } from './economy.js';
import { purseOf, changeCoins, coinText, COIN } from './money.js';
import { FIRST, shortName } from './npc_names.js';
import { talkWho, talkWhy, talkPast, talkGreet } from './npc_talk.js';
import { talkNews } from './npc_news.js';
import { hear } from './npc_meet.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const NAMES = FIRST[0].flatMap((m, k) => [m, FIRST[1][k]]); // homme, femme en alternance (npc_names.js : 64 prénoms chacun)
export const LINES = ['Oui ?']; // l'accueil se compose désormais depuis l'état (npc_talk.talkGreet) ; gardé pour les anciens appels
const STOCK = { merchant: { bread: 6, bandage: 4, torch: 3, rope: 3, arrow: 20, ale: 4 }, smith: { dagger_iron: 1, helm_cap: 1, arrow: 10, tourniquet: 2 },
  farmer: { bread: 4, wheat: 6, milk: 3, honey: 2 }, hunter: { meat: 4, arrow: 15, hide: 2, pelt: 1 }, priest: { bandage: 4, herb: 3, tourniquet: 1 } };
const HIRE = { guard: 40, hunter: 30, scout: 30, wanderer: 20, beggar: 5, farmer: 15 };
const GIFTS = ['honey', 'berries', 'bread', 'ale', 'wine', 'pelt', 'herb', 'mushroom'];
const LOC_FR = { tavern: 'la taverne', tavern_port: 'la taverne du port', smithy: 'la forge', mill: 'le moulin', market: 'le marché', temple: 'le temple',
  barracks: 'la caserne', prison: 'la prison', bathhouse: 'les bains', herbalist: 'l\'herboriste', stable: 'l\'écurie', black_market: 'le marché noir', cemetery: 'le cimetière' };
const DIRS = ['à l\'est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l\'ouest', 'au nord-ouest', 'au nord', 'au nord-est'];
const MAX_FOLLOW = 3;

const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
export const nameOf = (n, e) => shortName(n, e); // prénom unique dans son bourg, titre compris (Frère, Maître) : npc_names.js
const roleOf = (s, i) => npcRole(getNpc(s, i, N), s.ext[i]);
const value = (k) => barterTrade.valueOf ? barterTrade.valueOf(k) : 3;
const buyPrice = (s, i, k) => Math.max(1, Math.ceil(marketValue(s, i, k, value(k)) * socialChoose.price(s, i))); // prix du lieu (economy.js) x accueil du bourg (repute.js)
const sellPrice = (s, i, k) => Math.max(1, Math.floor(marketValue(s, i, k, value(k)) * 0.6)); // prix du lieu : la rareté paie (economy.js)
export const followers = (s) => Object.keys(s.ext).filter((i) => s.ext[i] && s.ext[i].follow && (getNpc(s, +i, N).bitFlags & FL.ALIVE)).length;

function shop(s, i) { // stock du métier : l'étal se garnit chaque matin dans les réserves du bourg, rien ne sort de nulle part
  const e = ext(s, i), r = roleOf(s, i);
  if (e.shopDay !== s.day && STOCK[r] && !socialChoose.dry(s, r)) { e.shopDay = s.day; stockShop(s, i, STOCK[r]); } // l'étal se garnit dans le stock du bourg, sauf si plus personne n'y vient vendre (ashes.js)
  return e.inv;
}

// Sujets proposés selon le mode : root | trade | quest
export function npcChoices(s, i, mode = 'root') {
  const so = socialChoices(s, i, mode); if (so.only) return so.list; // interpellation, foyer (interact_social.js)
  const n = getNpc(s, i, N), r = roleOf(s, i), p = getNpc(s, s.playerIdx, P), e = ext(s, i), out = [], me = ext(s, s.playerIdx);
  if (mode === 'trade') {
    const inv = shop(s, i);
    Object.keys(inv).filter((k) => inv[k] > 0).slice(0, 4).forEach((k) => out.push({ k: 'buy:' + k, label: `Acheter ${itemName(k)} — ${buyPrice(s, i, k)} c`, off: p.copper < buyPrice(s, i, k) }));
    const worn = new Set(Object.values(me.gear || {}));
    Object.keys(me.inv).filter((k) => me.inv[k] > (worn.has(k) ? 1 : 0) && value(k) >= 2).sort((a, b) => value(b) - value(a)).slice(0, 4)
      .forEach((k) => out.push({ k: 'sell:' + k, label: `Vendre ${itemName(k)} (${me.inv[k]}) — ${sellPrice(s, i, k)} c`, off: n.copper < sellPrice(s, i, k) }));
    out.push({ k: 'back', label: 'Assez marchandé.' });
    return out;
  }
  if (mode === 'quest') return [{ k: 'accept', label: 'J\'accepte.' }, { k: 'back', label: 'Pas maintenant.' }];
  out.push({ k: 'news', label: 'Quelles nouvelles ?' }, { k: 'who', label: 'Qui es-tu ?' }, { k: 'why', label: 'Qu\'est-ce qui t\'occupe ?' });
  if (r === 'child') return out.concat({ k: 'bye', label: 'Au revoir.' });
  out.push({ k: 'past', label: 'Parle-moi du pays.' });
  const q = questOf(s, n.entityId), qc = q && questCard(s, q); // quêtes : quests.js (chaînes de métier, travaux du jour)
  if (q) out.push({ k: 'turnin', label: qc.ready ? `C'est fait. (${qc.reward})` : `Ta demande : ${qc.goal}${qc.count ? ' (' + qc.count + ')' : ''}` });
  else if (questOffer(s, i)) out.push({ k: 'work', label: (e.qs | 0) > 0 ? 'Tu as encore besoin de moi ?' : 'Tu as du travail ?' });
  if (STOCK[r]) out.push({ k: 'trade', label: 'Commercer' }, { k: 'market', label: 'Comment va le marché ?' });
  if (r === 'merchant' && purseOf(s).c >= COIN.silver + 5) out.push({ k: 'change', label: `Changer ma mitraille (${COIN.fee} %)` });
  const les = lessonOffer(s, i); if (les) out.push({ k: 'lesson', label: les.label, off: les.off }); // maître vivant : palier ou leçon du jour (masters.js)
  if (r === 'priest') out.push({ k: 'heal', label: 'Soigne mes plaies (6 c)', off: p.hp >= p.maxHp });
  if (e.follow) out.push(e.order === 'hold' || e.order === 'goto' ? { k: 'come', label: 'Suis-moi.' } : { k: 'stay', label: 'Attends-moi ici.' }, { k: 'dismiss', label: 'Tu es libre, merci.' });
  else if (e.hired) out.push({ k: 'come', label: 'Reviens avec moi.' });
  else if (HIRE[r]) out.push({ k: 'hire', label: `Rejoins-moi (${HIRE[r]} c)`, off: p.copper < HIRE[r] });
  out.push({ k: 'way', label: 'Où trouver un lieu habité ?' });
  if (GIFTS.some((g) => me.inv[g] > 0)) out.push({ k: 'gift', label: 'Offrir un présent' });
  out.push(...so.list); // dette envers le bourg, cour et demande en mariage, foyer, rachat d'une affaire, embauche
  if (!e.follow) out.push({ k: 'rob', label: 'Ta bourse ou ta vie !' });
  out.push({ k: 'bye', label: 'Au revoir.' });
  return out;
}

function trade(s, i, k) {
  const [act, key] = k.split(':'), me = ext(s, s.playerIdx), e = ext(s, i), p = getNpc(s, s.playerIdx, P), n = getNpc(s, i, N);
  if (act === 'buy') {
    const c = buyPrice(s, i, key); if (p.copper < c || !(e.inv[key] > 0)) return 'Pas de cuivre, pas d\'affaire.';
    e.inv[key]--; me.inv[key] = (me.inv[key] | 0) + 1; setNpc(s, s.playerIdx, { copper: p.copper - c }); setNpc(s, i, { copper: n.copper + c }); s.events.push({ t: 'coin', idx: i, tick: s.tick });
    return `Marché conclu : ${itemName(key)} pour ${c} cuivre.`;
  }
  const hot = socialChoose.hot(s, i, key); if (hot) return hot;
  const c = sellPrice(s, i, key); if (n.copper < c || !(me.inv[key] > 0)) return 'Je n\'ai plus de quoi te payer.';
  me.inv[key]--; e.inv[key] = (e.inv[key] | 0) + 1; setNpc(s, s.playerIdx, { copper: p.copper + c }); setNpc(s, i, { copper: n.copper - c }); s.events.push({ t: 'coin', idx: i, tick: s.tick });
  return `Je t'en donne ${c} cuivre. Affaire faite.`;
}

function nearestPlace(s, n) {
  let best = null, bd = 1e9;
  for (const l of LOCATIONS) { const d = Math.hypot(l.x - n.gridX, l.y - n.gridY); if (d < bd) { bd = d; best = l; } }
  const a = Math.atan2(best.y - n.gridY, best.x - n.gridX), dir = DIRS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
  addMapPin(s, best.x, best.y, 2, LOC_FR[best.key]);
  return `Pour ${LOC_FR[best.key]}, marche ${dir}, à environ ${Math.round(bd * 2 / 10) * 10} mètres. Je te l'ai marqué sur ta carte.`;
}

// Exécute le choix k. Le texte est la réplique du PNJ (ou de la narration).
export function npcChoose(s, i, k) {
  const n = getNpc(s, i, N), r = roleOf(s, i), p = getNpc(s, s.playerIdx, P), e = ext(s, i);
  const so = socialChoose(s, i, k); if (so) return so;
  if (k === 'bye') return { text: '', close: true };
  if (k === 'back') return { text: 'Autre chose ?', mode: 'root' };
  if (k === 'trade') { shop(s, i); return { text: r === 'smith' ? 'Regarde, c\'est du bon fer.' : 'Voilà ce que j\'ai. Les prix sont honnêtes.', mode: 'trade' }; }
  if (k.startsWith('buy:') || k.startsWith('sell:')) return { text: trade(s, i, k), mode: 'trade' };
  if (k === 'market') return { text: marketReport.say(s, e.town) };
  if (k === 'change') { const c = changeCoins(s, s.playerIdx, (fee) => townPay(s, e.town, fee)); return { text: c.ok ? `Voilà : ${coinText(c.purse.total)}. Ta bourse pèse ${c.saved} g de moins. Le change me fait ${c.fee} c.` : 'Tu n\'as pas de quoi faire une pièce d\'argent.' }; }
  if (k === 'news') { const told = [], text = talkNews(s, i, told); for (const f of told) hear(s, i, f, 'dialog'); return { text }; } // ce qu'il sait vraiment : son bourg, son métier, ses deuils, ce qu'on dit du héros (npc_news.js)
  if (k === 'who') return { text: talkWho(s, i) + masterLine(s, i) }; // histoire déduite de la graine et de l'état (npc_story.js)
  if (k === 'why') return { text: talkWhy(s, i) }; // son but du moment (npc_goals.js)
  if (k === 'past') return { text: talkPast(s, i) }; // le passé commun de l'île, vu par lui
  if (k === 'lesson') return { text: takeLesson(s, i).text };
  if (k === 'work') { const o = questOffer(s, i); return o ? { text: offerText(o), mode: 'quest' } : { text: 'Rien pour l\'instant. Repasse demain.' }; }
  if (k === 'accept') {
    const q = acceptQuest(s, i, nameOf(n, e));
    return { text: !q ? 'Trop tard, c\'est réglé.' : q.full ? 'Tu as déjà trop d\'engagements. Finis-en d\'abord.' : 'Marché conclu. Je compte sur toi.', mode: 'root' };
  }
  if (k === 'turnin') return { text: turnInQuest(s, i) };
  if (k === 'heal') {
    if (p.copper < 6) return { text: 'Les bandages coûtent. Six cuivres.' };
    setNpc(s, s.playerIdx, { copper: p.copper - 6, hp: Math.min(p.maxHp, p.hp + Math.ceil(p.maxHp * 0.3)), injuryFlags: p.injuryFlags & ~32 });
    return { text: 'Je nettoie, je recouds, je bande. Ne bouge pas.' };
  }
  if (k === 'hire') {
    if (followers(s) >= MAX_FOLLOW) return { text: 'Tu as déjà trop de monde avec toi.' };
    if (p.copper < HIRE[r]) return { text: 'Paie d\'abord, on causera ensuite.' };
    setNpc(s, s.playerIdx, { copper: p.copper - HIRE[r] }); setNpc(s, i, { copper: n.copper + HIRE[r], faction: 0, bitFlags: n.bitFlags & ~FL.CIVIL, loyalty: Math.max(n.loyalty, 150) });
    e.follow = 1; e.hired = s.day; e.inv.bandage = Math.max(1, e.inv.bandage | 0); // de quoi panser le héros au combat (fight_ai.js)
    return { text: 'Entendu. Je te suis. Montre-moi le chemin.', close: true };
  }
  if (k === 'stay') { e.order = 'hold'; e.ax = n.gridX; e.ay = n.gridY; return { text: 'Je t\'attends ici. Ne tarde pas.', close: true }; }
  if (k === 'come') {
    if (!e.follow && followers(s) >= MAX_FOLLOW) return { text: 'Tu as déjà trop de monde avec toi.' };
    e.follow = 1; e.order = 'follow'; setNpc(s, i, { faction: 0, bitFlags: n.bitFlags & ~FL.CIVIL }); return { text: 'J\'arrive.', close: true };
  }
  if (k === 'dismiss') { e.follow = 0; e.hired = 0; e.order = null; setNpc(s, i, { faction: 1, bitFlags: n.bitFlags | FL.CIVIL }); return { text: 'Bonne route. Tu sais où me trouver.', close: true }; }
  if (k === 'way') return { text: nearestPlace(s, n) };
  if (k === 'gift') {
    const me = ext(s, s.playerIdx), g = GIFTS.find((x) => me.inv[x] > 0), r2 = courtNpc(s, s.playerIdx, i, g);
    if (!r2.ok) return { text: r2.reason === 'married' ? 'C\'est gentil, mais mon cœur est déjà pris.' : 'Merci… mais non.' };
    return { text: r2.affection >= 60 ? `Pour moi ? (${itemName(g)}) Tu sais parler à mon cœur.` : r2.affection >= 30 ? `Oh… merci. (${itemName(g)})` : `Hm. Merci. (${itemName(g)})` };
  }
  if (k === 'rob') {
    if (p.level >= n.level + 2 || r === 'beggar' || r === 'merchant') {
      const take = Math.floor(n.copper / 2); setNpc(s, i, { copper: n.copper - take, moral: Math.max(0, n.moral - 30) });
      setNpc(s, s.playerIdx, { copper: p.copper + take }); socialChoose.rob(s, i, take); // la victime est témoin : le bourg le saura, la garde aussi
      return { text: `Pitié ! Prends tout… (+${take} cuivre)`, close: true };
    }
    e.follow = 0; provoke(s, i, true); // il se défend, et la garde qui voit ça aussi (rancune d'un jour, relations.js) : il ne devient plus brigand à vie
    enterCombat(s, s.playerIdx);
    return { text: 'Essaie donc, voleur !', close: true, combat: true };
  }
  return { text: '' };
}
npcChoose.roleOf = roleOf; npcChoose.greet = (s, i) => { const e = s.ext[i] || (s.ext[i] = {}); const t = socialChoose.greet(s, i) || talkGreet(s, i); if (e.op === undefined) e.op = 0; return t; }; // renommée, foyer, justice d'abord ; sinon ce qu'il voit ou fait. On se parle : on se connaît désormais
npcChoose.questLog = questLog;
npcChoose.questState = questState; // 0 rien, 1 à prendre, 2 en cours, 3 à rendre (marqueurs, dialogue)
