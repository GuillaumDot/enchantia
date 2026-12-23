// www/src/realm.js — Le royaume en un pas (pur, 0 DOM/Three/aléa). Orchestration quotidienne, dans cet ordre : métiers et misère
// (livelihood), courses en ville (errand), dîme (crown), solde (army), cour et conseil (crown), colère et complots des bourgs (unrest), complot des Écorcheurs,
// désertions et recrues, garnisons postées face aux menaces (world_quests lit les causes). Rattrape les jours sautés (nuit dormie).
// Les crises tirées au hasard qui relèvent du royaume (émeute, mutinerie, grève, désertion, révolte fiscale, dettes) sont retirées :
// elles ne naissent plus que de leurs causes. Lectures pour les autres domaines : civicOf, realmBrief, realmCheck.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { CROWN, TAX_FR, realmOf, crownKing, levyTithe, stepCrownDay, kingOf, crownLine, crownPay, chronicle, alive } from './crown.js';
import { ARMY, installArmy, rosters, heldTowns, armyCost, payArmy, stepArmyDay, guardFrom, unitOf, unitName } from './army.js';
import { stepUnrestDay, stepPlotDay, unrestOf, plotRole, PLOT_FR, GRIEF_FR } from './unrest.js';
import { stepLivelihoodDay, tradeOf, tradeName, tradeLine, providerOf, lvOf } from './livelihood.js';
import { needsOf } from './world_quests.js';
import { stepErrandsDay } from './errand.js';
import { witnessRealm } from './realm_news.js';
import { stepUprisingDay, ralliedTowns } from './uprising.js';
import { defiantTowns } from './ambition_mayor.js';
import { installKingdom, kingdomDay, kingdomStep } from './kingdom.js';

const FL = MATH_CAPS.FLAGS, N = {}, TOWNS = SETTLEMENTS.filter((t) => t.r > 0);
const MINE = /^(riot|debt|desertion|tax_revolt|mutiny|strike)$/;
export const CHRON_FR = Object.freeze({ reign: 'Le roi règne', crowned: 'Un nouveau roi est couronné', vacant: 'Le trône est vide', tax_up: 'Le conseil relève la dîme',
  tax_down: 'Le conseil allège la dîme', arrears: 'La solde en retard est payée', mutiny: 'La troupe impayée gronde', mutiny_end: 'La troupe est payée et se calme',
  guild: 'Les marchands murmurent contre la dîme', guild_end: 'Les murmures de la guilde retombent', strike: 'Grève de la dîme', crushed: 'Le roi brise la grève, le meneur en geôle',
  conceded: 'Le roi cède et allège la dîme', ec_end: 'Les Écorcheurs n\'ont plus de chef', coup_foiled: 'Coup de main des Écorcheurs repoussé', treasury_robbed: 'Le trésor royal pillé',
  plot_bared: 'Un complot démasqué', debt_paid: 'La couronne rembourse le héros', pretender: 'Un prétendant se lève contre le roi',
  usurped: 'Le prétendant prend le trône', rising_crushed: 'La révolte est brisée, son meneur en geôle', pretender_end: 'Le prétendant renonce',
  heir_crowned: 'L\'héritier ceint la couronne', relief: 'Le roi envoie du ravitaillement', works: 'Le roi paie la réfection des toits', levy: 'Le roi renforce une garnison',
  refused: 'Le roi rejette une requête', feast: 'Fête à la cour', mayor_new: 'Un nouveau maire', aid: 'Aide extraordinaire des bourgs',
  aim_grow: 'Le roi veut agrandir son royaume', aim_closed: 'Le roi ferme le royaume aux étrangers', aim_purge: 'Le roi part en guerre contre les brigands', aim_battue: 'Le roi ordonne des battues',
  aim_selfish: 'Le roi ne pense plus qu\'à lui et aux siens', aim_tyrant: 'Le roi gouverne par la peur', aim_beloved: 'Le roi se fait proche de son peuple', purge: 'La troupe du roi attaque un camp de brigands',
  cull: 'Battue royale contre les loups', grow: 'Le roi paie de quoi bâtir', king_road: 'Le roi fait ouvrir une route', gates: 'Des mendiants reconduits hors de la capitale', selfish: 'La famille royale puise dans le trésor',
  tyrant: 'Un pauvre pendu pour l\'exemple', largesse: 'Aumônes du roi', tribute: 'Un maire paie tribut aux brigands', expel: 'Un maire chasse un habitant', town_grow: 'Un maire fait bâtir',
  loyal_gift: 'Un maire envoie de l\'or au roi', defy: 'Un maire tient tête au roi', peace: 'Le roi impose la trêve à deux bourgs', charter: 'Le roi accorde une charte' });

// Monde neuf ou rechargé : roi, garde royale et garnisons (une seule fois), registre des gages. Après le peuplement.
export function installRealm(s) { const R = realmOf(s); crownKing(s, R); installArmy(s, R); lvOf(s); installKingdom(s, R); return R; } // casernes, famille royale, maires (kingdom.js)

// Un pas de simulation (clk = 0, 1 nouvelle minute, 2 nouveau jour). Retourne le nombre de jours de royaume traités.
export function stepRealm(s, clk) {
  const R = s.w && s.w.rk; if (!R || !clk) return 0;
  kingdomStep(s, clk); // les maires clouent les avis à leur panneau (mayor.js)
  if (clk === 2) { // la crise tirée au hasard ce jour, si elle relève du royaume, n'a pas de cause : elle n'a pas lieu
    const fake = (e) => e.t === 'crisis' && !e.real && MINE.test(e.crisis) && e.tick === s.tick;
    s.events = s.events.filter((e) => !fake(e)); if (s.eventLog) s.eventLog = s.eventLog.filter((e) => !fake(e));
  }
  let k = 0;
  for (let n = Math.min(3, s.day - R.d); n > 0; n--, k++) realmDay(s, R);
  R.d = s.day;
  if (k && s.playerIdx >= 0) { const p = getNpc(s, s.playerIdx, N); witnessRealm(s, p.gridX, p.gridY); } // ce qui arrive sous ses yeux, il le sait
  return k;
}

function realmDay(s, R) {
  const pov = stepLivelihoodDay(s); stepErrandsDay(s); const beg = {}, merch = {}, capBeg = [], threats = {}, unpaid = {};
  for (const id in pov) beg[id] = pov[id][1];
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.town === undefined || e.site !== undefined || !alive(s, i)) continue;
    const n = getNpc(s, i, N); if (n.bitFlags & (FL.HOSTILE | FL.BEAST)) continue; const k = tradeOf(s, i, n, e);
    if (k === 'merchant' || k === 'innkeeper') merch[e.town] = (merch[e.town] | 0) + 1;
    if (e.town === CROWN.seat && (k === 'beggar' || (e.poor | 0) >= 2) && e.plot === undefined) capBeg.push(i);
  }
  const needs = needsOf(s); for (const d of needs) if (d.k === 'band' || d.k === 'pack') threats[d.town] = (threats[d.town] | 0) + 1;
  let ro = rosters(s, R); const held = heldTowns(R, ro), strike = {};
  for (const id in R.ur) if (R.ur[id][1] === 2 && R.ur[id][2] === 1) strike[id] = 1;
  Object.assign(strike, ralliedTowns(s, R), defiantTowns(s, R)); // bourgs ralliés au prétendant (uprising.js), maire qui tient tête au roi (ambition_mayor.js) : plus de dîme au roi
  R.tt = levyTithe(s, R, held, strike).got;
  R.pd = payArmy(s, R, ro).paid;
  R.u.forEach((u) => { if (u.n && u.t < 100) unpaid[u.t] = Math.max(unpaid[u.t] | 0, u.n); });
  const cost = armyCost(R, ro, s) + CROWN.court, men = ro.reduce((a, l) => a + l.length, 0);
  stepCrownDay(s, R, cost, men, Object.keys(held).length);
  const k = kingOf(s), might = k >= 0 ? getNpc(s, k, N).level : 0;
  stepUnrestDay(s, R, { held, threats, beg, merch, unpaid }, might, ro);
  stepPlotDay(s, R, might, ro, R.ur[CROWN.seat] ? R.ur[CROWN.seat][0] : 0, capBeg);
  stepUprisingDay(s, R, { might, ro, cost }); // un roi impuissant : un prétendant se lève, les bourgs se rallient, le trône change de main
  const recruits = {}, flush = R.c / Math.max(1, cost) > CROWN.flush * 0.6;
  if (flush) R.u.forEach((u, uid) => { if (u.r) return; recruits[uid] = []; for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.town === u.t && e.site === undefined && e.plot === undefined && (e.job === 'beggar' || (e.poor | 0) >= 2) && alive(s, i) && (getNpc(s, i, N).ageLife & 7) >= 3 && providerOf(s, i, getNpc(s, i, N), e) < 0) recruits[uid].push(i); } });
  stepArmyDay(s, R, ro, flush, recruits);
  if (R.dt && R.c > cost * CROWN.reserve * 2) { const back = crownPay(s, R, Math.min(R.dt, Math.floor(R.c - cost * CROWN.reserve * 2))), p = s.playerIdx; if (p >= 0 && back) { setNpc(s, p, { copper: getNpc(s, p, N).copper + back }); R.dt -= back; chronicle(s, R, 'debt_paid', CROWN.seat); } } // la couronne rend ce que le héros a avancé
  ro = rosters(s, R);
  kingdomDay(s, R, { ro, cost, threats, held }); // caserne, famille royale, audience du roi, fête, maires (kingdom.js)
  for (const d of needs) if ((d.k === 'band' || d.k === 'pack') && held[d.town] && d.x !== undefined) { const uid = R.u.findIndex((u) => u.t === d.town && !u.r); if (uid >= 0) guardFrom(s, R, uid, d.x, d.y, ARMY.post, ro); }
}

// Fiche civile de l'habitant i (dialogues, fil « histoire des PNJ ») : métier, unité, misère, foyer, complot, ce qu'il en dit.
export function civicOf(s, i) {
  const n = getNpc(s, i, N), e = s.ext[i] || {}, trade = tradeOf(s, i, n, e), u = unitOf(s, i);
  return { trade, tradeName: u ? (u.captain ? 'capitaine' : 'soldat') : e.job === 'king' ? 'roi' : tradeName(s, i), unit: u, king: kingOf(s) === i, poor: e.poor | 0, homeless: trade === 'beggar' && !e.house,
    provider: (n.ageLife & 7) >= 3 || e.parents ? providerOf(s, i, n, e) : -1, plot: plotRole(s, i), was: e.deposed !== undefined ? 'king' : '', line: tradeLine(s, i) };
}

// L'état du royaume pour la page Royaume et l'almanach.
export function realmBrief(s) {
  const R = s.w && s.w.rk; if (!R) return null;
  const ro = rosters(s, R), k = kingOf(s);
  return { king: k, might: k >= 0 ? getNpc(s, k, N).level : 0, line: crownLine(s, R), treasury: Math.floor(R.c), tax: R.tax, taxFr: TAX_FR[R.tax], tithe: R.tt | 0, pay: R.pd | 0,
    units: R.u.map((u, uid) => ({ name: unitName(R, uid), n: ro[uid].length, owed: u.o, unpaid: u.n, post: !!u.m })).filter((u) => u.n || u.owed),
    towns: TOWNS.map((T) => { const x = unrestOf(s, T.id); return { id: T.id, name: T.name, anger: x.a, why: x.why.slice(0, 3).map((g) => GRIEF_FR[g]), plot: x.st ? PLOT_FR[x.kind] : '', strike: x.st === 2 && x.kind === 1 }; }),
    plot: R.ec[0] | 0, agents: R.ec.length - 1, log: R.log.slice().reverse().map(([d, c, at]) => ({ day: d, text: CHRON_FR[c] || c, at: at >= 0 && SETTLEMENTS[at] ? SETTLEMENTS[at].name : '' })) };
}
// Une ligne pour les journaux de simulation (soak).
export function realmLine(s) {
  const R = s.w && s.w.rk; if (!R) return '';
  const ro = rosters(s, R), men = ro.reduce((a, l) => a + l.length, 0), plots = Object.keys(R.ur).filter((id) => R.ur[id][1]).map((id) => SETTLEMENTS[id].key + ':' + R.ur[id][2] + '/' + R.ur[id][1]);
  return `roi ${kingOf(s) >= 0 ? 'niv ' + getNpc(s, kingOf(s), N).level : 'aucun'} soldats ${men} dîme+${R.tt | 0} solde-${R.pd | 0} dû ${R.u.reduce((a, u) => a + u.o, 0)} Écorcheurs ${R.ec[0]}/${R.ec.length - 1}${plots.length ? ' complots ' + plots.join(',') : ''}${R.pr ? ' prétendant ' + R.pr[2] + '/100' : ''}${R.log.some((l) => l[1] === 'usurped') ? ' (roi usurpateur)' : ''}`;
}
// Invariants du royaume (tests, soak) : '' si tout va bien, sinon le premier défaut.
export function realmCheck(s) {
  const R = s.w && s.w.rk; if (!R) return 'royaume absent';
  if (!Number.isFinite(R.c) || R.c < 0) return 'trésor ' + R.c;
  if (!(R.tax >= 0 && R.tax < 5)) return 'dîme ' + R.tax;
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.unit !== undefined && !R.u[e.unit]) return 'unité inconnue ' + e.unit + ' (PNJ ' + i + ')'; }
  const size = JSON.stringify(R).length + JSON.stringify(lvOf(s)).length; if (size > 4000) return 'royaume trop lourd : ' + size + ' octets';
  return '';
}
