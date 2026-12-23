// www/src/sneak_life.js — Se baisser, s'infiltrer, éclairer, dérober : branché sur le monde (pur, 0 DOM ni aléa). Une ligne à la création
// (crochets des modules voisins), une à chaque pas de simulation. Appelé par sneak_tick.js.
import { stepReactions } from './npc_react.js';
import { runStep } from './mind_verbs.js';
import { driveNpc, mindLine } from './mind.js';
import { stepBurglary } from './burglary.js';
import { heroSees } from './stealth.js';
import { stepStance, stoopWhy } from './stance.js';
import { stepCreeps } from './infiltrate.js';
import { duckFrom, stalkPrey } from './stoop_life.js';
import { stepSeek, seekDrive } from './hide_seek.js';
import { stepCarry, kindle } from './carry_light.js';
import { stepRuns, runDrive } from './pilfer_run.js';
import { installPilfer, nightThieves } from './pilfer_goals.js';

const drive = (s, i, n, r, act) => runDrive(s, i) || seekDrive(s, i, n, r, act);
export function installSneaks(s) { // idempotent ; une approche coupée par une sauvegarde ne reprend pas : l'être retourne à sa vie
  const W = s.wt || {}; s.ext.forEach((e, i) => { if (e && e.go && e.sneak !== undefined && !e.jl && !(W.crp && W.crp.has(i)) && !(W.ah && W.ah.c[0] === i)) { delete e.go; delete e.sneak; } });
  heroSees.open = stoopWhy.open; stepReactions.hide = duckFrom; runStep.stalk = stalkPrey; driveNpc.more = drive;
  kindle.back(s); stepBurglary.local = nightThieves; installPilfer(mindLine);
  return s;
}
export function stepSneaks(s) { stepSeek(s); stepCreeps(s); stepRuns(s); stepCarry(s); return stepStance(s); }
