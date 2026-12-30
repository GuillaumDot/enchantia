// www/src/interact_npc.js — Conversations PNJ (pur, headless) : nouvelles, commerce, quêtes, recrutement, cour, soins, chemin, menaces.
// Baldur's Gate / Gothic : chaque métier a ses sujets. Choix = [{ k, label, off? }] ; npcChoose(k) -> { text, mode?, close?, combat? }.
import { MATH_CAPS, LOCATIONS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { npcRole } from './npc_look.js';
import { barterTrade } from './locations.js'; import { shelfOf } from './zone_res.js'; import { zoneOfTown } from './zone_graph.js';
import { courtNpc } from './family.js';
import { socialChoices, socialChoose } from './interact_social.js';
import { realmChoices, realmChoose } from './interact_realm.js'; import { lawChoices, lawChoose } from './law_talk.js'; // lois du bourg, âme, confession (law_talk.js)
import { writeChoices, writeChoose } from './interact_write.js';
import { wardChoices, wardChoose } from './interact_ward.js';
import { addMapPin } from './explore.js';
import { enterCombat } from './combat.js'; import { mates } from './squad.js'; import { handOver } from './mate_gear.js';
import { provoke } from './relations.js';
import { itemName } from './interact_env.js';
import { questOffer, questOf, questCard, acceptQuest, turnInQuest, questLog, questState } from './quests.js';
import { offerText } from './quest_data.js';
import { lessonOffer, takeLesson, masterLine } from './masters.js'; import { knackSay, knackUse, KN } from './knack.js'; import { jobFx, haggle } from './knack_jobs.js'; import { showOffer, showMe, knackFeat } from './knack_trial.js';
import { stockShop, marketValue, marketReport, townPay } from './economy.js';
import { purseOf, changeCoins, coinText, COIN } from './money.js';
import { provide } from './outfit.js'; import { bandChoices, bandChoose } from './band_talk.js'; import { guildChoices, guildChoose } from './guild_talk.js'; import { RENT, leaseOf, rentOut, giveBack } from './owner.js';
import { priceMood } from './wound_seen.js'; import { bandageWound } from './wounds.js'; import { lookChoices, lookChoose, lookPrice } from './interact_look.js'; // le premier regard (impress.js)
import { FIRST, shortName } from './npc_names.js';
import { talkWho, talkWhy, talkPast, talkGreet } from './npc_talk.js';
import { talkNews } from './npc_news.js';
import { hear } from './npc_meet.js';
import { cartChoices, cartChoose } from './cart_jobs.js';
import { newsChoices, newsChoose } from './interact_news.js'; import { faceGreet } from './witness_talk.js'; import { dreamMem } from './dream_mem.js';
import { rsvChoices, rsvChoose } from './reserve_talk.js'; import { followChoices, followParts, noteNews, whoLabel, echo } from './talk_thread.js'; import { hail, replyChoices, replyChoose } from './talk_reply.js'; // ce qu'il tait, élude ou travestit ; délier sa langue (reserve.js)
import { memoChoices, memoChoose } from './interact_memo.js'; import { askGreet, memoPrice } from './asks_do.js'; import { bossChoices, bossChoose } from './boss_talk.js'; // souvenirs, questions, savoir, héros, recrue (interact_memo.js)
import { moreNpcChoices, moreNpcChoose } from './interact_more.js';
import { viewChoices, viewChoose } from './views_talk.js'; import { barterChoices, barterChoose } from './barter_talk.js'; import { pilferChoices, pilferChoose } from './pilfer_talk.js'; import { textileChoices, textileChoose } from './textile_talk.js'; import { voiced } from './voice.js'; import { homeLine } from './quest_home.js'; // ses avis, sa voix, son logis

const FL = MATH_CAPS.FLAGS, N = {}, P = {};
export const NAMES = FIRST[0].flatMap((m, k) => [m, FIRST[1][k]]); // homme, femme en alternance (npc_names.js : 64 prénoms chacun)
export const LINES = ['Oui ?']; // l'accueil se compose désormais depuis l'état (npc_talk.talkGreet) ; gardé pour les anciens appels
const TOOLS = ['hatchet', 'pickaxe', 'sickle'];
const STOCK = { merchant: { bread: 6, bandage: 4, torch: 3, rope: 3, arrow: 20, ale: 4 }, smith: { dagger_iron: 1, helm_cap: 1, arrow: 10, tourniquet: 2, lockpick: 1 },
  farmer: { bread: 4, wheat: 6, milk: 3, honey: 2 }, hunter: { meat: 4, arrow: 15, hide: 2, pelt: 1 }, priest: { bandage: 4, herb: 3, tourniquet: 1 } };
const HIRE = { guard: 40, hunter: 30, scout: 30, wanderer: 20, beggar: 5, farmer: 15 };
const GIFTS = ['honey', 'berries', 'bread', 'ale', 'wine', 'pelt', 'herb', 'mushroom'];
const LOC_FR = { tavern: 'la taverne', tavern_port: 'la taverne du port', smithy: 'la forge', mill: 'le moulin', market: 'le marché', temple: 'le temple',
  barracks: 'la caserne', prison: 'la prison', bathhouse: 'les bains', herbalist: 'l\'herboriste', stable: 'l\'écurie', black_market: 'le marché noir', cemetery: 'le cimetière' };
const DIRS = ['à l\'est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l\'ouest', 'au nord-ouest', 'au nord', 'au nord-est'];

const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
export const nameOf = (n, e) => shortName(n, e); // prénom unique dans son bourg, titre compris (Frère, Maître) : npc_names.js
const roleOf = (s, i) => npcRole(getNpc(s, i, N), s.ext[i]);
const value = (k) => barterTrade.valueOf ? barterTrade.valueOf(k) : 3;
const buyPrice = (s, i, k, v = value(k)) => Math.max(1, Math.ceil(marketValue(s, i, k, v) * socialChoose.price(s, i) * priceMood(s, i) * lookPrice(s, i) * haggle(s, s.playerIdx, i) * Math.min(1.35, memoPrice(s, i)))); // prix du lieu (economy.js) x accueil du bourg (repute.js) x client couvert de sang (wound_seen.js) x marchandage (knack_jobs.js)
const sellPrice = (s, i, k, v = value(k)) => Math.max(1, Math.floor(marketValue(s, i, k, v) * 0.6 / haggle(s, i, s.playerIdx))); // prix du lieu : la rareté paie (economy.js) ; le meilleur marchandeur tire le prix (knack_jobs.js)
export const followers = (s) => mates.men(s).length; // les gens de la troupe (mates.MAX au plus, squad.js)

function shop(s, i) { // stock du métier : l'étal se garnit chaque matin dans les réserves du bourg, rien ne sort de nulle part
  const e = ext(s, i), r = roleOf(s, i);
  if (e.shopDay !== s.day && STOCK[r] && !socialChoose.dry(s, r)) { e.shopDay = s.day; stockShop(s, i, shelfOf(r, e.town === undefined ? 0 : zoneOfTown(e.town), STOCK[r])); } // l'étal se garnit dans le stock du bourg, sauf si plus personne n'y vient vendre (ashes.js)
  return e.inv;
}

// Sujets proposés selon le mode : root | trade | quest
export function npcChoices(s, i, mode = 'root') {
  const bd = bandChoices(s, i, mode), gd = guildChoices(s, i, mode); if (bd.only) return bd.list; if (gd.only) return gd.list; // un brigand calmé : qui commande, pourquoi cette vie, en être (band_talk.js) ; un voleur en son repaire (guild_talk.js)
  const so = socialChoices(s, i, mode); if (so.only) return so.list; // interpellation, foyer (interact_social.js)
  const wr = writeChoices(s, i, mode); if (wr.only) return wr.list; // écrits, lettres, cartes (interact_write.js)
  const cj = cartChoices(s, i, mode); if (cj.only) return cj.list; // roulier : pousser, chargement, braquer ; nouvelle d'un attelage en peine (cart_jobs.js)
  const nw = newsChoices(s, i, mode); if (nw.only) return nw.list; // nouvelles : en apporter, raconter ses hauts faits, ce qu'on dit de soi (interact_news.js)
  const mo = memoChoices(s, i, mode); if (mo.only) return mo.list; // réponses à sa question en tête ; souvenirs, savoir, héros du pays (interact_memo.js)
  const vw = viewChoices(s, i, mode); if (vw.only) return vw.list; // « Que penses-tu de… ? », « Où habites-tu ? » (views_talk.js)
  const bo = bossChoices(s, i, mode); if (bo.only) return bo.list; // place pour travailler, contrat, faire route ensemble (boss_talk.js)
  const pf = pilferChoices(s, i, mode); // le voleur pris sur le fait, la victime qu'on prévient, le garde à qui on le montre (pilfer_talk.js)
  const bt = barterChoices(s, i, mode); if (bt.only) return bt.list; // troquer, prêter, demander un tuyau (barter_talk.js)
  const tx = textileChoices(s, i, mode); if (tx.only) return tx.list; // tailleur, tisserand, teinturier : habits, commandes, teinture (textile_talk.js)
  const n = getNpc(s, i, N), r = roleOf(s, i), p = getNpc(s, s.playerIdx, P), e = ext(s, i), out = [], me = ext(s, s.playerIdx);
  if (mode === 'trade') {
    const inv = shop(s, i);
    const W = npcChoose.wares && npcChoose.wares(s, i), most = W ? 8 : 4; // à son étal, tout ce qui est sur le comptoir (stall_hero.js)
    (W || Object.keys(inv).filter((k) => inv[k] > 0).slice(0, most)).forEach((k) => out.push({ k: 'buy:' + k, label: `Acheter ${itemName(k)} — ${buyPrice(s, i, k)} c`, off: p.copper < buyPrice(s, i, k) }));
    const worn = new Set(Object.values(me.gear || {}));
    Object.keys(me.inv).filter((k) => me.inv[k] > (worn.has(k) ? 1 : 0) && value(k) >= 2).sort((a, b) => value(b) - value(a)).slice(0, most)
      .forEach((k) => out.push({ k: 'sell:' + k, label: `Vendre ${itemName(k)} (${me.inv[k]}) — ${npcChoose.no && npcChoose.no.off(s, i, k) ? 'non merci' : sellPrice(s, i, k) + ' c'}`, off: n.copper < sellPrice(s, i, k) || !!(npcChoose.no && npcChoose.no.off(s, i, k)) }));
    out.push({ k: 'back', label: 'Assez marchandé.' });
    return out;
  }
  if (mode === 'quest') return [{ k: 'accept', label: 'J\'accepte.' }, { k: 'back', label: 'Pas maintenant.' }];
  if (mode === 'rent') return TOOLS.map((t) => (leaseOf(s, s.playerIdx, t) === i ? { k: 'unrent:' + t, label: `Rendre : ${itemName(t)}` } // location d'outils (owner.js)
    : { k: 'rent:' + t, label: `Louer : ${itemName(t)} (${RENT.fee} c par jour)`, off: leaseOf(s, s.playerIdx, t) >= 0 })).concat({ k: 'back', label: 'Rien de plus.' });
  out.push(...replyChoices(s, i), ...pf.list, ...mo.top, ...(mo.top.some((c) => /^mt:/.test(c.k)) ? [] : followChoices(s, i)), ...bo.list, ...rsvChoices(s, i, mode), { k: 'news', label: 'Quelles nouvelles ?' }, ...nw.list, ...moreNpcChoices(s, i, mode), { k: 'who', label: whoLabel(s, i) }, { k: 'why', label: 'Qu\'est-ce qui t\'occupe ?' }, ...vw.list, ...tx.list, ...bt.list, ...lookChoices(s, i, mode), ...cj.list); // après un refus : insister, payer, menacer, « Tu mens »
  if (npcChoose.doing && npcChoose.doing(s, i)) out.push({ k: 'doing', label: 'Que fais-tu en ce moment ?' }); // son geste du moment (mind.js)
  if (r === 'child') return out.concat({ k: 'bye', label: 'Au revoir.' });
  out.push({ k: 'past', label: 'Parle-moi du pays.' });
  const q = questOf(s, n.entityId), qc = q && questCard(s, q); // quêtes : quests.js (chaînes de métier, travaux du jour)
  if (q) out.push({ k: 'turnin', label: qc.ready ? `C'est fait. (${qc.reward})` : `Ta demande : ${qc.goal}${qc.count ? ' (' + qc.count + ')' : ''}`, fam: qc.ready ? 'now' : '' }); // prête : en tête du dialogue (talk_show.js)
  else if (questOffer(s, i)) out.push({ k: 'work', label: (e.qs | 0) > 0 ? 'Tu as encore besoin de moi ?' : 'Tu as du travail ?' });
  if (STOCK[r]) out.push({ k: 'trade', label: 'Commercer' }, { k: 'market', label: 'Comment va le marché ?' });
  if (r === 'merchant' && purseOf(s).c >= COIN.silver + 5) out.push({ k: 'change', label: `Changer ma mitraille (${COIN.fee} %)` });
  const les = lessonOffer(s, i); if (les) out.push({ k: 'lesson', label: les.label, off: les.off }); // maître vivant : palier ou leçon du jour (masters.js)
  const sh = showOffer(s, i); if (sh) out.push({ k: 'show', label: sh.label, off: !!sh.why }); // un doué, un génie montre son geste (knack_trial.js)
  if (r === 'smith') out.push({ k: 'tools', label: 'Louer un outil' });
  if (r === 'priest') out.push({ k: 'heal', label: 'Soigne mes plaies (6 c)', off: p.hp >= p.maxHp });
  if (e.follow) out.push(e.order === 'hold' || e.order === 'goto' ? { k: 'come', label: 'Suis-moi.' } : { k: 'stay', label: 'Attends-moi ici.' }, { k: 'dismiss', label: 'Tu es libre, merci.' });
  else if (e.hired) out.push({ k: 'come', label: 'Reviens avec moi.' });
  else if (HIRE[r]) out.push({ k: 'hire', label: `Rejoins-moi (${HIRE[r]} c)`, off: p.copper < HIRE[r] });
  out.push({ k: 'way', label: 'Où trouver un lieu habité ?' });
  if (GIFTS.some((g) => me.inv[g] > 0)) out.push({ k: 'gift', label: 'Offrir un présent' });
  out.push(...wr.list, ...so.list, ...gd.list); // écrits ; dette envers le bourg, cour et demande en mariage, foyer, rachat d'une affaire, embauche
  out.push(...mo.list, ...realmChoices(s, i), ...lawChoices(s, i)); // souvenirs, savoir, héros ; gagne-pain, le roi, aumône, dénonciation, solde avancée, audience (interact_realm.js)
  out.push(...wardChoices(s, i)); // garde du guet : la veille, un renfort, la permission de monter (interact_ward.js)
  if (!e.follow) out.push({ k: 'rob', label: 'Ta bourse ou ta vie !' });
  out.push({ k: 'bye', label: 'Au revoir.' });
  return out;
}

const hand = (s, i, k, from, to, key, pay) => s.events.push({ t: 'hand', idx: i, from, to, k, key, pay: pay ? 1 : 0, tick: s.tick }); // de la main à la main, avec le héros : les deux corps le jouent (duo_fx.js)
function trade(s, i, k) {
  const [act, key] = k.split(':'), me = ext(s, s.playerIdx), e = ext(s, i), p = getNpc(s, s.playerIdx, P), n = getNpc(s, i, N);
  if (act === 'buy') {
    const c = buyPrice(s, i, key); if (p.copper < c || !(e.inv[key] > 0)) return 'Pas de cuivre, pas d\'affaire.';
    e.inv[key]--; me.inv[key] = (me.inv[key] | 0) + 1; setNpc(s, s.playerIdx, { copper: p.copper - c }); setNpc(s, i, { copper: n.copper + c }); s.events.push({ t: 'coin', idx: i, tick: s.tick }); hand(s, i, 'buy', i, s.playerIdx, key, 1); knackUse(s, s.playerIdx, 'haggle', KN.pts.trade);
    return `Marché conclu : ${itemName(key)} pour ${c} cuivre.`;
  }
  const hot = socialChoose.hot(s, i, key); if (hot) return hot;
  const no = npcChoose.no && me.inv[key] > 0 && npcChoose.no.sell(s, i, key); if (no) return no; // il en a trop, ou n'en a pas l'usage (refuse_life.js)
  const c = sellPrice(s, i, key); if (n.copper < c || !(me.inv[key] > 0)) return 'Je n\'ai plus de quoi te payer.';
  me.inv[key]--; e.inv[key] = (e.inv[key] | 0) + 1; setNpc(s, s.playerIdx, { copper: p.copper + c }); setNpc(s, i, { copper: n.copper - c }); s.events.push({ t: 'coin', idx: i, tick: s.tick }); hand(s, i, 'sell', s.playerIdx, i, key, 1); knackUse(s, s.playerIdx, 'haggle', KN.pts.trade); if (c >= 100) knackFeat(s, s.playerIdx, 'haggle'); // cent cuivres : l'épreuve du marchand
  return `Je t'en donne ${c} cuivre. Affaire faite.`;
}

function nearestPlace(s, n) {
  let best = null, bd = 1e9;
  for (const l of LOCATIONS) { const d = Math.hypot(l.x - n.gridX, l.y - n.gridY); if (d < bd) { bd = d; best = l; } }
  const a = Math.atan2(best.y - n.gridY, best.x - n.gridX), dir = DIRS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
  addMapPin(s, best.x, best.y, 2, LOC_FR[best.key]);
  return `Pour ${LOC_FR[best.key]}, marche ${dir}, à environ ${Math.round(bd * 2 / 10) * 10} mètres. Je te l'ai marqué sur ta carte.`;
}

// Exécute le choix k. Le texte est la réplique du PNJ (ou de la narration), dite de sa voix à lui (voice.js) quand il cause.
const SAID = /^(m_chat|news|who|why|past|doing|market|way|work|accept|turnin|fo:\w+|re:\w+)$/;
export function npcChoose(s, i, k) {
  hail.next(s, i, k); const r = answer(s, i, k); if (r && r.text && SAID.test(k) && !(/^re:/.test(k) && r.text.length < 60)) r.text = voiced(s, i, r.mode ? r.text : echo(s, i, k, r.text), hash2D(i, s.day, k.length * 13));
  if (npcChoose.after) npcChoose.after(s, i, k, r); return r; // l'un des siens s'en mêle (mate_voice.js)
}
function answer(s, i, k) {
  const n = getNpc(s, i, N), r = roleOf(s, i), p = getNpc(s, s.playerIdx, P), e = ext(s, i);
  const bd = bandChoose(s, i, k) || guildChoose(s, i, k); if (bd) return bd;
  const rv = rsvChoose(s, i, k) || replyChoose(s, i, k); if (rv) return rv; // il tait, élude ou ment selon ce qu'il t'accorde (reserve_talk.js)
  const vc = viewChoose(s, i, k); if (vc) return vc; // ses avis, d'où il les tient ; où il habite (views_talk.js)
  const so = socialChoose(s, i, k) || cartChoose(s, i, k); if (so) return so;
  const rl = realmChoose(s, i, k) || lawChoose(s, i, k); if (rl) return rl;
  const wr = writeChoose(s, i, k); if (wr) return wr;
  const wa = wardChoose(s, i, k); if (wa) return wa;
  const nw = newsChoose(s, i, k); if (nw) return nw;
  const mc = memoChoose(s, i, k) || lookChoose(s, i, k); if (mc) return mc; // « Comment me trouves-tu ? », recrue qui te méprise ou te craint (interact_look.js)
  const bc = bossChoose(s, i, k) || pilferChoose(s, i, k) || barterChoose(s, i, k) || textileChoose(s, i, k) || moreNpcChoose(s, i, k); if (bc) return bc;
  if (k === 'bye') return { text: '', close: true };
  if (k === 'back') return { text: 'Autre chose ?', mode: 'root' };
  if (k === 'trade') { shop(s, i); return { text: r === 'smith' ? 'Regarde, c\'est du bon fer.' : 'Voilà ce que j\'ai. Les prix sont honnêtes.', mode: 'trade' }; }
  if (k.startsWith('buy:') || k.startsWith('sell:')) return { text: trade(s, i, k), mode: 'trade' };
  if (k === 'market') return { text: marketReport.say(s, e.town) };
  if (k === 'tools') return { text: 'Un cuivre par jour et par outil, pris à l\'aube. Rends-le quand tu veux. Garde-le sans payer, et tout le bourg saura que tu voles.', mode: 'rent' };
  if (k.startsWith('unrent:')) { const t = k.slice(7), ok = ext(s, s.playerIdx).inv[t] > 0 && giveBack(s, s.playerIdx, t); if (ok) hand(s, i, 'back', s.playerIdx, i, t); return { text: ok ? 'Bien. Il a servi, à ce que je vois.' : 'Tu ne l\'as pas sur toi. Rapporte-le, ou paie.', mode: 'rent' }; }
  if (k.startsWith('rent:')) { const t = k.slice(5), ok = (e.inv[t] > 0 || provide(s, i, t, 1, { keep: 6 })) && rentOut(s, i, s.playerIdx, t); if (ok) hand(s, i, 'lend', i, s.playerIdx, t); // de son râtelier, sinon pris sur les outils du bourg
    return { text: ok ? `Tiens : ${itemName(t)}. Prends-en soin, il est à moi.` : 'Je n\'en ai pas sous la main, et le bourg n\'a plus d\'outils en réserve.', mode: 'rent' }; }
  if (k === 'change') { const c = changeCoins(s, s.playerIdx, (fee) => townPay(s, e.town, fee)); return { text: c.ok ? `Voilà : ${coinText(c.purse.total)}. Ta bourse pèse ${c.saved} g de moins. Le change me fait ${c.fee} c.` : 'Tu n\'as pas de quoi faire une pièce d\'argent.' }; }
  if (k === 'news') { const told = [], text = talkNews(s, i, told); for (const f of told) hear(s, i, f, 'dialog'); noteNews(s, i, told); return { text }; } // ce qu'il sait vraiment : son bourg, son métier, ses deuils, ce qu'on dit du héros (npc_news.js)
  if (k === 'who') return { text: talkWho(s, i) }; // histoire déduite de la graine et de l'état (npc_story.js) ; d'ordinaire l'essentiel seul, par rsvChoose (talk_thread.js)
  if (k === 'why') return { text: talkWhy(s, i) }; // son but du moment (npc_goals.js)
  if (k === 'past') return { text: talkPast(s, i) }; // le passé commun de l'île, vu par lui
  if (k === 'doing') return { text: (npcChoose.doing && npcChoose.doing(s, i)) || 'Je fais ma journée, comme d\'habitude.' };
  if (k === 'lesson') return { text: takeLesson(s, i).text };
  if (k === 'show') return { text: showMe(s, i).text };
  if (k === 'work') { const o = questOffer(s, i); return o ? { text: offerText(o), mode: 'quest' } : { text: 'Rien pour l\'instant. Repasse demain.' }; }
  if (k === 'accept') {
    const q = acceptQuest(s, i, nameOf(n, e));
    return { text: !q ? 'Trop tard, c\'est réglé.' : q.full ? 'Tu as déjà trop d\'engagements. Finis-en d\'abord.' : 'Marché conclu. Je compte sur toi. ' + homeLine.back(s, i), mode: 'root' }; // où le retrouver pour rendre la quête (quest_home.js)
  }
  if (k === 'turnin') return { text: turnInQuest(s, i) };
  if (k === 'heal') {
    if (p.copper < 6) return { text: 'Les bandages coûtent. Six cuivres.' };
    if (!(e.inv.bandage > 0) && !provide(s, i, 'bandage', 1)) return { text: 'Plus un linge propre, ni chez moi ni au bourg. Reviens quand il en sera arrivé.' }; // son linge, sinon celui qu'il achète au bourg
    e.inv.bandage--; setNpc(s, i, { copper: getNpc(s, i, N).copper + 6 }); // les six cuivres sont pour le soigneur
    setNpc(s, s.playerIdx, { copper: p.copper - 6, hp: Math.min(p.maxHp, p.hp + Math.ceil(p.maxHp * jobFx(s, i, 'bandage', 'heal') / 100)), injuryFlags: p.injuryFlags & ~32 }); // la main du guérisseur, de novice à génie (knack_jobs.js)
    for (let z = 0; z < 6 && bandageWound(s, s.playerIdx) >= 0; z++); // chaque plaie ouverte a son bandage (wounds.js)
    hand(s, i, 'heal', i, s.playerIdx, 'bandage', 1); return { text: 'Je nettoie, je recouds, je bande. Ne bouge pas.' };
  }
  if (k === 'hire') {
    if (mates.full(s)) return { text: 'Tu as déjà trop de monde avec toi.' };
    if (p.copper < HIRE[r]) return { text: 'Paie d\'abord, on causera ensuite.' }; const no = npcChoose.no && npcChoose.no.hire(s, i, HIRE[r]); if (no) return { text: no };
    setNpc(s, s.playerIdx, { copper: p.copper - HIRE[r] }); setNpc(s, i, { copper: n.copper + HIRE[r], faction: 0, bitFlags: n.bitFlags & ~FL.CIVIL, loyalty: Math.max(n.loyalty, 150) });
    e.follow = 1; e.hired = s.day; if (s.rt && s.rt[i]) { s.rt[i].gvT = s.tick + 42; s.rt[i].halt = null; } if (!(e.inv.bandage > 0)) provide(s, i, 'bandage', 1); // de quoi panser le héros au combat (fight_ai.js) : acheté au bourg sur sa solde
    hand(s, i, 'hire', s.playerIdx, i, '', 0); return { text: 'Entendu. Je te suis. Montre-moi le chemin.', close: true };
  }
  if (k === 'stay') { e.order = 'hold'; e.ax = n.gridX; e.ay = n.gridY; return { text: 'Je t\'attends ici. Ne tarde pas.', close: true }; }
  if (k === 'come') {
    if (!e.follow && mates.full(s)) return { text: 'Tu as déjà trop de monde avec toi.' };
    e.follow = 1; e.order = 'follow'; setNpc(s, i, { faction: 0, bitFlags: n.bitFlags & ~FL.CIVIL }); return { text: 'J\'arrive.', close: true };
  }
  if (k === 'dismiss') { e.follow = 0; e.hired = 0; e.order = null; setNpc(s, i, { faction: 1, bitFlags: n.bitFlags | FL.CIVIL }); return { text: (handOver.settle(s) ? 'Reprends ce que tu m\'avais prêté. ' : '') + 'Bonne route. Tu sais où me trouver.', close: true }; }
  if (k === 'way') return { text: nearestPlace(s, n) };
  if (k === 'gift') {
    const me = ext(s, s.playerIdx), L = GIFTS.filter((x) => me.inv[x] > 0); if (!L.length) return { text: 'Tes mains sont vides : tu n\'as plus rien à offrir.' }; const pk = npcChoose.no ? npcChoose.no.gift(s, i, L) : { k: L[0] }; if (pk.no) return { text: pk.no }; const g = pk.k, r2 = courtNpc(s, s.playerIdx, i, g);
    if (!r2.ok) return { text: r2.reason === 'married' ? 'C\'est gentil, mais mon cœur est déjà pris.' : 'Merci… mais non.' };
    if (g) hand(s, i, 'gift', s.playerIdx, i, g);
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
npcChoose.roleOf = roleOf; npcChoose.greet = (s, i) => { hail.open(s, i); const e = s.ext[i] || (s.ext[i] = {}); const t = dreamMem.greet(s, i) || faceGreet(s, i) || askGreet(s, i) || socialChoose.greet(s, i) || voiced(s, i, hail(s, i, talkGreet(s, i)), hash2D(i, s.day, 5)); if (e.op === undefined) e.op = 0; return t; }; // celui d'avant le rêve (dream_mem.js), le témoin ou le lecteur de l'avis qui le reconnaît (witness_talk.js), puis renommée, foyer, justice ; sinon ce qu'il voit ou fait. On se parle : on se connaît désormais
npcChoose.questLog = questLog; rsvChoose.run = npcChoose; hail.run = answer; followParts.art = (s, i, look) => knackSay(s, i) + masterLine(s, i) + (npcChoose.whoMore ? npcChoose.whoMore(s, i, look) : ''); // la question reposée quand sa langue se délie ; son art, son don (look : sans rien révéler)
npcChoose.questState = questState; // 0 rien, 1 à prendre, 2 en cours, 3 à rendre (marqueurs, dialogue)
npcChoose.market = { shop, STOCK, sellPrice, buyPrice }; // les mêmes étals et les mêmes prix pour les habitants entre eux (mind_trade.js)
