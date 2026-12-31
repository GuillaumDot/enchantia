// www/src/chores.js — Les corvées de la vie de tous les jours, branchées sur le cœur (pur, 0 DOM/Three/aléa). Un seul point d'entrée
// pour sim_core : l'eau (puits qui se vident et se remplissent, cruche du foyer, soif, abreuvoir), le marché (garde-manger du foyer
// rempli à l'étal), la taverne (repas des gens seuls) et l'auberge (la nuit de qui est loin de chez lui), les égouts (qui y dort, y travaille, s'y cache). Chaque morceau vit dans son module ;
// ici on ne fait que poser les crochets, une fois, et faire tourner l'heure des puits.
import { stepBody } from './body.js';
import { stepNeeds } from './needs.js';
import { stepEconomyDay } from './economy.js';
import { stepCarter } from './carter.js';
import { stepWellsHour, feedWells } from './wells.js';
import { quench, cook } from './water_home.js';
import { installWaterGoals, herd } from './water_goals.js';
import { installMarket, table, fedToday } from './market_trip.js';
import { installDine } from './tavern_meal.js'; import { installHalls, stepHalls } from './hall_life.js';
import { innStay, stepInns, bookBeds } from './inn_stay.js'; import { stepLift } from './cart_lift.js'; import { installInns } from './inn_night.js'; import { installDen, stepDen } from './guild_night.js'; import { installDrains, stepDrains } from './drain_crew.js';
import { linkSewer } from './guild_drain.js'; import * as drainMap from './drain_map.js'; import * as drainWalk from './drain_walk.js';
import { stepDrainWater } from './drain_water.js'; import { installDrainFolk, stepDrainFolk } from './drain_folk.js'; import { installFinds, stepFinds } from './drain_finds.js'; import { installHide, stepHide } from './drain_hide.js'; import { stepBand } from './drain_band.js'; // l'eau des égouts ; qui y vit ; ce qu'on y trouve

// À appeler une fois (sim_core.installSim), après installMind et installUse : sans effet la deuxième fois.
export function installChores(s) {
  stepBody.quench = quench; stepNeeds.cook = cook; stepNeeds.herd = herd; stepNeeds.table = table; stepEconomyDay.fed = fedToday;
  installWaterGoals(s); installMarket(s); installDine(s); installHalls(s);
  stepCarter.inn = innStay; stepLift.lodge = bookBeds.join; installInns(s); installDen(s); installDrains(s); installDrainFolk(s); linkSewer(drainMap, drainWalk); installFinds(s); installHide(s); // le repaire des voleurs donne sur l'égout du bourg
  if (s.taps && !s.taps.includes(feedWells)) s.taps.push(feedWells); // un puits empoisonné (crise du jour) est condamné
  return s;
}
// Un pas du cœur : chaque minute, les grandes salles se peuplent (hall_life.js) ; la nappe rend l'eau des puits à chaque heure pleine.
export function stepChores(s, clk) { if (clk) { stepHalls(s); stepInns(s); stepDen(s); stepDrainWater(s); stepDrainFolk(s); stepDrains(s); stepFinds(s); stepHide(s); stepBand(s); } return clk && s.minute % 60 === 0 ? stepWellsHour(s) : 0; }
