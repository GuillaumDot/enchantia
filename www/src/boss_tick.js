// www/src/boss_tick.js — Branche le travail chez un patron et la route à deux sur la simulation (pur, 0 DOM/Three/aléa). installBoss
// (sim_core.installSim, après installMind) pose les crochets : but 'seek' et geste 'ask' du cerveau commun, ligne de ce qu'il fait, retard
// du commis et attente du compagnon de route dans la routine. stepBoss (sim_core.simTick) : au nouveau jour la vie des commis
// (boss_npc), chaque minute la journée du héros (boss_day) et ses annonces (work_clock), la route (travel_with) et les retards rabroués.
import { chooseGoal } from './mind_goals.js';
import { runStep } from './mind_verbs.js';
import { mindLine } from './mind.js';
import { stepNpcRoutines } from './npc_routine.js';
import { stepBossDay } from './boss_day.js';
import { bossNpcDay, seekGoal, askVerb, lateAct, stepBossNpc, seekLine } from './boss_npc.js';
import { stepRoad, stepRoadPairs, roadHold, roadChoose } from './travel_with.js';
import { stepWorkBell } from './work_clock.js';

function line(s, i, m) { return seekLine(s, i, m) || (line.prev ? line.prev(s, i, m) : ''); }

// Crochets globaux ; installMind et les autres les reposent pour chaque monde : on les enveloppe de nouveau, sans doublon.
export function installBoss(s) {
  if (!chooseGoal.more.includes(seekGoal)) chooseGoal.more.push(seekGoal);
  runStep.more.ask = askVerb; askVerb.R = runStep; roadChoose.why = mindLine;
  if (mindLine.more !== line && line.prev === undefined) { line.prev = mindLine.more; mindLine.more = line; }
  const D = stepNpcRoutines.drive;
  if (!D || !D.road) { const f = (s2, i, n, r, act) => roadHold(s2, i, n) || (D ? D(s2, i, n, r, act) : null); f.road = 1; stepNpcRoutines.drive = f; }
  const H = stepNpcRoutines.habit;
  if (!H || !H.late) { const f = (s2, i, n, act) => { const a = lateAct(s2, i, act); return a !== act ? a : H ? H(s2, i, n, act) : act; }; f.late = 1; stepNpcRoutines.habit = f; }
  return s;
}

// À chaque pas (sim_core) ; ne travaille qu'au changement de minute.
export function stepBoss(s, clk) {
  if (!clk || s.playerIdx < 0) return;
  if (clk === 2) bossNpcDay(s);
  stepBossDay(s); stepWorkBell(s); stepRoad(s); stepRoadPairs(s); stepBossNpc(s);
}
