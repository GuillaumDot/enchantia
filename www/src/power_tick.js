// www/src/power_tick.js — Les puissances branchées sur le cœur (pur, 0 DOM/Three/aléa). Un point d'entrée par temps : installPowers
// (sim_core.installSim, après l'entente entre bourgs dont il chaîne les crochets), powersDay (kingdom.kingdomDay, après amityDay ; daté, il ne
// tourne qu'une fois par jour même quand le royaume rattrape des nuits). Ordre d'un jour : courants, camps, puis ce que chaque chef décide.
import { stepCarts } from './caravan.js';
import { haltAt } from './cart_halt.js';
import { mineDeal } from './mine_trade.js';
import { stepMinesDay } from './mine.js';
import { stepHaul } from './farm_haul.js';
import { factLine } from './tid_say.js';
import { pwOf } from './power.js';
import { carted, flowed, flowDay } from './power_flow.js';
import { installCamps, campDay, swear } from './power_camp.js';
import { powerFact } from './power_lines.js';
import { boardOf } from './boards.js';
import { wishOf } from './amity_rule.js';
import { grudgeDay } from './amity_cause.js';
import { close } from './amity_envoy.js';
import { addOpinion } from './npc_bonds.js';
import { installClans, clansDay } from './clans.js';
import { installDecrees, decreeDay } from './decree.js';
import { installEcon, econDay, econMove, embargo, blockade, corner, stepBlockades } from './econ_war.js';
import { installBands, bandDay } from './power_band.js';
import { blockOf } from './power_need.js';
import { installTreaties, treatyDay, swearTreaty, bound, perjure } from './treaty.js';
import { wrong, atWar, foesOf, claimsDay, warsOf, quarrelOf, joinWars, declare, CAS } from './war.js';
import { installWarDay, leviesDay, warsDay } from './war_day.js';
import { installPeace, peaceDay, kingRules, allianceDay } from './war_peace.js';
import { hostageDay, reckon, hostagesOf } from './hostage.js';
import { spyDay, unmask, spiesOf } from './spy.js';
import { powerBoard } from './power_say.js';
import { powerChoices, powerChoose } from './power_talk.js';
import { heroDay, esteem, dealt } from './power_hero.js';
import { strike } from './trade_deal.js';
import { installVoice } from './power_voice.js';
import { realmChoices, realmChoose } from './interact_realm.js';

// Pose les crochets, une fois par monde (sans effet la deuxième fois).
export function installPowers(s) {
  stepCarts.flow = carted; haltAt.flow = carted; mineDeal.flow = carted; stepMinesDay.flow = flowed; stepHaul.flow = flowed;
  installCamps(s); installClans(); installDecrees(); installEcon(); installTreaties(); installWarDay(); installPeace(); installVoice(); installBands();
  econMove.bound = bound; econMove.atWar = atWar; econMove.foes = foesOf; wishOf.war = (s2, a, b) => atWar(s2, a, b) || (quarrelOf(s2, a) || []).slice(0, 2).includes(b); if (!blockOf.more.includes(atArms)) blockOf.more.push(atArms);
  swear.on = (s2, id, a, b) => wrong(s2, a, b, 22, CAS.camp, id); perjure.on = (s2, who, to) => wrong(s2, to, who, 30, CAS.oath); econDay.forged = (s2, b, a) => wrong(s2, b, a, 22, CAS.forged);
  corner.on = (s2, a, b) => wrong(s2, b, a, 12, CAS.corner); embargo.on = (s2, a, b) => wrong(s2, b, a, 8, CAS.embargo); blockade.on = (s2, a, b) => wrong(s2, b, a, 14, CAS.block); grudgeDay.on = (s2, v, who, d) => wrong(s2, v, who, Math.max(2, -d), CAS.crime);
  swearTreaty.on = joinWars; swearTreaty.taken = (s2, old, now) => wrong(s2, old, now, 26, CAS.vassal); treatyDay.unpaid = (s2, a, b) => wrong(s2, a, b, 20, CAS.unpaid);
  dealt.foes = foesOf; strike.on = dealt; unmask.wrong = (s2, p) => wrong(s2, p[2], p[1], 20, CAS.spy); declare.on = (s2, a, b) => { reckon(s2, a, b); reckon(s2, b, a); };
  if (!(reckon.slain || {}).war) { const f0 = reckon.slain, f = (s2, h) => { f0(s2, h); wrong(s2, h[1], h[2], 45, CAS.hostage); }; f.war = 1; reckon.slain = f; }
  if (!(boardOf.extra || {}).power) { const b0 = boardOf.extra, f = (s2, id) => (b0 ? b0(s2, id) : []).concat(powerBoard(s2, id)); f.power = 1; boardOf.extra = f; }
  const prev = factLine.more; if (!prev || !prev.power) { const f = (s2, t, p) => (prev && prev(s2, t, p)) || powerFact(s2, t, p); f.power = 1; if (prev && prev.amity) f.amity = 1; factLine.more = f; }
  if (!(realmChoices.more || {}).power) { const c0 = realmChoices.more, k0 = realmChoose.more, f = (s2, i, king) => (c0 ? c0(s2, i, king) : []).concat(powerChoices(s2, i, king)), g = (s2, i, k) => powerChoose(s2, i, k) || served(s2, i, k, k0); f.power = 1; realmChoices.more = f; realmChoose.more = g; }
  return s;
}
function served(s, i, k, k0) { // un message porté jusqu'au bout compte pour le maire ; un mensonge appris avant son retour (v[9] = 2) aussi
  const v = k === 'r_report' && s.w.dpl ? s.w.dpl.m.find((x) => x[0] === s.playerIdx && x[6]) : null, id = v ? v[2] : -1, lied = v ? v[9] | 0 : 0;
  if (lied === 2 && s.ext[i].town === id) { close(s, v, s.playerIdx); addOpinion(s, i, -20); esteem(s, id, -40); s.events.push({ t: 'lord', k: 'lie', town: id, tick: s.tick }); return { text: 'Leur maire m\'a écrit. Je sais ce que tu lui as dit en mon nom. Sors d\'ici, menteur.' }; }
  const r = k0 ? k0(s, i, k) : null; if (v && r && !lied && !/Voleur/.test(r.text)) esteem(s, id, 7); return r;
}
// Un jour. R = s.w.rk, ctx = { held, … } (realm.js). -> bilan du jour, ou null si déjà fait.
export function powersDay(s, R, ctx) {
  if (!s.w || !s.w.eco) return null; const P = pwOf(s); if (P.d === s.day) return null; P.d = s.day;
  const out = { flows: flowDay(s), camps: campDay(s), clans: clansDay(s), decrees: decreeDay(s) }; leviesDay(s);
  treatyDay(s); out.king = kingRules(s, R); out.peace = peaceDay(s); out.claims = claimsDay(s); out.wars = warsDay(s); // la paix passe avant les coups
  out.econ = econDay(s); out.bands = bandDay(s); out.spies = spyDay(s, foesOf); hostageDay(s, atWar); heroDay(s); out.allies = allianceDay(s); return out;
}
// Chaque minute (sim_core, après stepAmity) : les barrages.
export const stepPowers = (s, clk) => (clk && s.w && s.w.pw && s.w.pw.b ? stepBlockades(s) : 0);
const atArms = (s, a, b) => (a < 100 && b < 100 && atWar(s, a, b) ? ['war', a] : null);
// Ligne de suivi (soak, outil).
export function powerLine(s) { const P = s.w && s.w.pw; if (!P) return ''; const C = Object.values(P.cm || {}); return `courants ${Object.keys(P.f).length} camps qui grognent ${C.filter((m) => m[1] >= 30).length} grèves ${C.filter((m) => m[2] >= s.day).length} décrets ${Object.keys(P.dc || {}).length} embargos ${(P.e || []).length} barrages ${(P.b || []).length} rafles ${(P.h || []).length} querelles ${(P.wr || []).length} guerres ${warsOf(s).length} traités ${(P.tr || []).length} otages ${hostagesOf(s).length} espions ${spiesOf(s).length}`; }
