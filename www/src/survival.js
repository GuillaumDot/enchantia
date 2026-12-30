// www/src/survival.js — La survie, branchée sur le cœur (pur, 0 DOM/Three/aléa). Un seul point d'entrée pour sim_core : la gourde de
// route des habitants (thirst_road.js), l'eau vive sous la main (water_hero.js ; le puits du héros : well_use.js), les tendons du dépeçage
// (sewing.js), et les étals qui vendent fil, aiguilles, gourdes, tendons. Chaque morceau vit dans son module ; ici on pose les
// crochets, une fois par monde (les modules qui posent les leurs avant nous peuvent les reposer : on se rebranche par-dessus).
import { stepBody } from './body.js';
import { butcherCarcass } from './combat.js';
import { useEnv } from './interact_env.js';
import { carryOf } from './carry.js';
import { stripCorpse } from './ground.js';
import { chooseGoal } from './mind_goals.js';
import { runStep } from './mind_verbs.js';
import { mindLine } from './mind.js';
import { npcChoose } from './interact_npc.js';
import { quenchRoad, trekGoal, wellFill, trekLine, stepRoadWater, corpseSkin, beltSkin } from './thirst_road.js';
import { waterMenu, waterAct } from './water_hero.js'; import { digMenu, digAct } from './mine_dig.js'; import { canCut } from './mine_map.js';
import { sinewYield, stepStitch } from './sewing.js';
import { stepPocket } from './pocket.js'; import { clayMenu, clayDig } from './zone_craft.js';
import { lgdYield, installLgdFight } from './lgd_fight.js';

// Ce que les étals tiennent en plus (pris au stock d'étoffes et d'outils du bourg, economy.stockShop).
export const SHOP = Object.freeze({ merchant: Object.freeze({ thread: 6, needle: 2, waterskin: 2, satchel: 1, pack: 1 }), hunter: Object.freeze({ sinew: 3, waterskin: 1, hidebag: 1 }) });
function line(s, i, m) { return trekLine(m) || (line.prev ? line.prev(s, i, m) : ''); }
function keys(s, i) { return Object.assign(keys.prev ? keys.prev(s, i) : {}, corpseSkin(s, i)); }

// À appeler une fois par monde (sim_core.installSim), après installChores et installHomes.
export function installSurvival(s) {
  installLgdFight(); // le coup et le venin des bêtes légendaires
  if (stepBody.quench !== quenchRoad) { quenchRoad.prev = stepBody.quench; stepBody.quench = quenchRoad; } // par-dessus la cruche du foyer
  if (runStep.more.well && runStep.more.well !== wellFill) { wellFill.prev = runStep.more.well; runStep.more.well = wellFill; } // qui puise remplit sa gourde
  if (!chooseGoal.more.includes(trekGoal)) chooseGoal.more.push(trekGoal);
  mindLine.chain(line);
  if (stripCorpse.keys !== keys) { keys.prev = stripCorpse.keys; stripCorpse.keys = keys; } // ses clés (homes.js), sa gourde
  butcherCarcass.more = (...a) => sinewYield(...a) + lgdYield(...a); useEnv.menu = (st, i, k, m, x, y) => { waterMenu(st, i, k, m); digMenu(st, i, k, m, x, y); clayMenu(st, i, k, m, x, y); if (useEnv.artery) useEnv.artery(st, i, k, m, x, y); }; useEnv.nom = digMenu.nom; useEnv.bar = (st, x, y) => x < -1024 && !canCut(st, x, y); useEnv.more = (st, i, it, o) => digAct(st, i, it, o) || clayDig(st, i, it, o) || waterAct(st, i, it, o) || (useEnv.arteryAct ? useEnv.arteryAct(st, i, it, o) : null); carryOf.more = beltSkin;
  const M = npcChoose.market && npcChoose.market.STOCK;
  if (M) for (const r in SHOP) if (M[r]) for (const k in SHOP[r]) if (M[r][k] === undefined) M[r][k] = SHOP[r][k];
  return s;
}
// Un pas du cœur : à chaque heure pleine, les compagnons boivent à la gourde (thirst_road.stepRoadWater) et recousent les plaies. Chaque minute, le
// héros sans sac lâche ce que ses mains ne tiennent plus ; chaque heure, l'habitant sans sac qui a deux peaux s'en fait un (pocket.js).
export function stepSurvival(s, clk) { if (clk) stepPocket.all(s); return clk && s.minute % 60 === 0 ? stepRoadWater(s) + stepStitch(s) + stepPocket.sew(s) : 0; }
