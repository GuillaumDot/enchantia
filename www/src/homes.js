// www/src/homes.js — Branchements des maisons vivantes (pur) : clés (keys.js), effraction (intrude.js), échelle du vol (theft_law.js), toquer (knock.js),
// décor choisi par chaque foyer (decor.js). Pose les crochets une fois (installHomes), fait tourner l'effraction chaque seconde et
// l'échelle chaque aube. Les crochets évitent les cycles : npc_routine, ground, repute, inventory ne connaissent pas ces modules.
import { stepNpcRoutines } from './npc_routine.js';
import { stripCorpse } from './ground.js';
import { mayGoIn, keysOn, keyName } from './keys.js';
import { installTheftLaw, stepTheftLawDay } from './theft_law.js';
import { stepIntrusion, intrudeChoose } from './intrude.js';
import { loadHomeLinks } from './home_links.js';
import { itemInfo } from './inventory.js';
import { GATES } from './interiors.js';
import { gateChoose } from './ward_gate.js';
import { pickFeed } from './pick_job.js';
import { npcKnock, knockGuest, rudeOpen } from './knock.js';
import { bumpDoor } from './doors.js';
import { stepPickJobs, haltChoose } from './pick_halt.js';

// Une fois par monde (sim_core.installSim). raiseAlarm : ward_watch.raiseAlarm (le crédule détrompé appelle la garde).
export function installHomes(s, raiseAlarm) {
  stepNpcRoutines.door = mayGoIn; // un enfant sans clé attend sur le seuil
  stepNpcRoutines.knock = npcKnock; stepIntrusion.guest = knockGuest; bumpDoor.opened = (st, r, idx) => idx === st.playerIdx && rudeOpen(st, idx, r); // toquer chez autrui (knock.js)
  stripCorpse.keys = keysOn; // le mort porte ses clés
  intrudeChoose.alarm = raiseAlarm; haltChoose.alarm = raiseAlarm; keyName.s = s; installTheftLaw(); loadHomeLinks();
  pickFeed.gate = (st, id) => gateChoose.ajar(st, GATES[id - 1]); pickFeed.lift = (st, id) => gateChoose.lift(st, GATES[id - 1]); // mini-jeu gagné : poterne entrouverte, barre levée
  itemInfo.key = (key) => ({ key, kind: 'tool', label: keyName(keyName.s, key), icon: 'key', mat: 'iron', grams: 40, stats: { Usage: key.startsWith('key_g') ? 'ouvre la poterne' : 'ouvre la porte et le coffre' } });
  return true;
}
export const stepHomes = (s, raiseAlarm) => stepIntrusion(s, raiseAlarm) + stepPickJobs(s, raiseAlarm); // une fois par seconde : effraction, puis serrures qu'on travaille sous les yeux des gens
export const stepHomesDay = (s) => stepTheftLawDay(s); // chaque aube : l'échelle s'oublie, les voleurs qui ont purgé sortent (le décor, lui, se lit à chaque visite)
