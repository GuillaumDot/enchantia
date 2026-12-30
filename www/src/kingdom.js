// www/src/kingdom.js — Ce qui fait tenir le royaume au-dessous et autour du roi (pur, 0 DOM/Three/aléa) : la vie des casernes (barracks.js,
// drill.js), la famille royale (royals.js), l'humeur et les décisions du roi (crown_rule.js), les maires des bourgs (mayor.js). Branché par
// realm.js : installKingdom à l'installation, kingdomDay une fois par jour de royaume (après l'armée), kingdomStep à chaque minute.
// Lecture pour la page Royaume et les dialogues : kingdomBrief, chainLine (à qui répond chacun).
import { SETTLEMENTS } from './settlement.js';
import { stepNpcRoutines } from './npc_routine.js';
import { CROWN, stepCrownDay, kingOf } from './crown.js';
import { drillPlan } from './drill.js';
import { stepBarracksDay, gradeName, chainOf } from './barracks.js';
import { installRoyals, syncRoyals, royalsDay, heirOf, familyOf, royalName } from './royals.js';
import { installRule, hearPetitions, feastDay, aidDay, ledger, temperOf, TEMPER_FR, PET_FR, accountsOf } from './crown_rule.js';
import { installMayors, mayorsDay, mayorOf, postStep } from './mayor.js';
import { kingAimDay } from './ambition_king.js';
import { mayorAimsDay } from './ambition_mayor.js';
import { amityDay } from './amity_tick.js';
import { powersDay } from './power_tick.js';

// Après le roi et l'armée (realm.installRealm) ; sans danger une seconde fois (vieille sauvegarde : la famille et les maires arrivent).
export function installKingdom(s, R) {
  stepNpcRoutines.drill = drillPlan; // l'exercice dans la cour (npc_routine.js)
  stepCrownDay.heir = heirOf; stepCrownDay.purse = royalsDay.purse; installRule(); // la couronne va au sang ; l'humeur du roi règle son conseil et sa cour (crown.js)
  installRoyals(s, R); installMayors(s);
  return R;
}

// Un jour de royaume (realm.realmDay, après l'armée). ctx = { ro, cost, threats, held }. -> bilan du jour (tests, soak).
export function kingdomDay(s, R, ctx) {
  const bar = stepBarracksDay(s, R, ctx.ro), sync = syncRoyals(s, R), fam = royalsDay(s, R, ctx.cost);
  ledger(s, R, 1, R.tt | 0); ledger(s, R, 2, R.pd | 0); if (kingOf(s) >= 0) ledger(s, R, 3, stepCrownDay.court(s, R) - fam.purse);
  ledger(s, R, 5, fam.alms); ledger(s, R, 7, fam.purse);
  const aid = aidDay(s, R, ctx.cost, ctx.held), heard = hearPetitions(s, R, ctx.cost, ctx.ro), feast = feastDay(s, R, ctx.cost), my = mayorsDay(s, R, ctx);
  const aim = kingAimDay(s, R, ctx), maim = mayorAimsDay(s, R, ctx); // le dessein du roi et celui de chaque maire (ambition_king.js, ambition_mayor.js)
  const am = amityDay(s, R, ctx); // commerce, pactes et querelles entre bourgs, arrêts du roi (amity_tick.js)
  const pw = powersDay(s, R, ctx); // d'où vient quoi, camps, clans, guerres d'argent et de politique (power_tick.js)
  return { bar, sync, fam, aid, heard, feast, my, aim, maim, am, pw };
}

// Chaque minute de jeu (realm.stepRealm) : à l'heure ronde, les maires présents au panneau y clouent les avis arrivés.
export function kingdomStep(s, clk) { return clk && s.minute % 60 === 0 && s.w && s.w.my ? postStep(s) : 0; }

// La page Royaume : humeur du roi, famille, requêtes en attente, comptes, maires.
export function kingdomBrief(s, nameOf = (i) => '#' + i) {
  const R = s.w && s.w.rk; if (!R) return null;
  const k = kingOf(s), F = [...familyOf(s, k)].map(([i]) => ({ idx: i, name: nameOf(i), title: royalName(s, i) }));
  return { temper: k >= 0 ? TEMPER_FR[temperOf(s, R)] : '', family: F, accounts: accountsOf(R),
    petitions: (R.pt || []).map(([id, kind, d]) => ({ town: SETTLEMENTS[id] ? SETTLEMENTS[id].name : '', what: PET_FR[kind], day: d })),
    mayors: Object.keys((s.w && s.w.my) || {}).map(Number).map((id) => ({ town: SETTLEMENTS[id].name, idx: mayorOf(s, id), name: mayorOf(s, id) >= 0 ? nameOf(mayorOf(s, id)) : '' })) };
}

// À qui répond i : soldat -> sergent -> capitaine -> maire du bourg -> roi ; maire -> roi. -> [{ idx, what }] du plus proche au plus haut.
export function chainUp(s, i) {
  const e = s.ext[i] || {}, out = [], c = chainOf(s, i), k = kingOf(s);
  if (c.grade >= 0) { if (c.sgt >= 0) out.push({ idx: c.sgt, what: gradeName(s, c.sgt) }); if (c.cap >= 0) out.push({ idx: c.cap, what: gradeName(s, c.cap) }); }
  if (e.unit !== 0 && e.job !== 'mayor' && !royalName(s, i) && e.town !== undefined) { const m = mayorOf(s, e.town); if (m >= 0 && m !== i) out.push({ idx: m, what: 'maire' }); } // la Garde royale ne répond qu'au roi
  if (k >= 0 && k !== i) out.push({ idx: k, what: royalName(s, k) || 'roi' });
  return out;
}
