// www/src/sneak_tick.js — Branche la discrétion sur la simulation (pur, 0 DOM/Three/aléa). Une ligne dans chacun des trois temps de
// sim_core : installSim (crochets des habitudes, de la taverne, de ce qu'on sait d'une routine ; assassins tirés une fois par monde),
// simTick (chaque seconde ce que le héros ne voit pas, chaque minute le carnet et l'heure des contrats, chaque pas l'assassin en chasse),
// simDay (contrats, étude des cibles, méfiance qui retombe).
import { stepNpcRoutines } from './npc_routine.js';
import { noticeR } from './perceive.js';
import { habitAct, tavernStep } from './habits.js';
import { stepStealth } from './stealth.js';
import { stepStakeout, knows } from './stakeout.js';
import { seedAssassins, stepAssassinsDay, asnKnows } from './assassins.js';
import { stepAssassins, stepHunt } from './assassin_hunt.js';
import { remember } from './memo.js';
import { installSneaks, stepSneaks } from './sneak_life.js'; // postures, infiltration, lumières portées, vols des habitants

export function installShadows(s) {
  stepNpcRoutines.habit = habitAct; stepNpcRoutines.tavern = tavernStep; // boire un verre à ses soirs, à la vraie taverne (habits.js)
  noticeR.know = knows; knows.npc = asnKnows; // qui connaît la routine de l'autre s'en approche mieux (stakeout.js, assassins.js)
  stepAssassinsDay.wrongs = remember.wrongs; // torts graves entre habitants : le meurtre d'un proche, l'incendie, le vol, la parole trahie (memo.js)
  installSneaks(s); return seedAssassins(s);
}
export function stepShadows(s, clk) {
  if (s.tick % 10 === 0) stepStealth(s);
  if (clk) { stepStakeout(s); stepAssassins(s); }
  const h = stepHunt(s); stepSneaks(s); return h;
}
export function stepShadowsDay(s) { stepAssassinsDay(s); stepStealth.day(s); }
