// www/src/trial_src.js — D'où viennent les accusés, hors des délits de rue (pur, 0 DOM/Three/aléa). Un brigand pris vivant sous la muraille qu'il
// venait piller ; un agent des Écorcheurs dans la salle du trésor ; le meneur d'une grève ; le prétendant dont la révolte est brisée ; un mendiant
// que le roi tyran fait juger pour l'exemple. Jusqu'ici ils mouraient ou passaient en cellule loin de tous : ils sont jugés devant le bourg,
// et peuvent s'en sortir. Le jugement impossible (pas de geôle, pas de seigneur) : tout se passe comme avant.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { CROWN } from './crown.js';
import { stepOutlawsHour } from './outlaws.js';
import { stepUnrestDay, stepPlotDay } from './unrest.js';
import { stepUprisingDay } from './uprising.js';
import { kingAimDay } from './ambition_king.js';
import { accuse } from './trial.js';

const FL = MATH_CAPS.FLAGS, N = {};
// Un homme de la bande est pris vivant au bourg tn. Vrai s'il sera jugé.
export function takeAlive(s, i, tn) {
  const e = s.ext[i], n = getNpc(s, i, N), was = n.bitFlags, fac = n.faction; if (!e || !(was & FL.ALIVE)) return false;
  setNpc(s, i, { faction: 1, bitFlags: (was & ~(FL.HOSTILE | FL.COMBAT | FL.FLEE)) | FL.CIVIL });
  if (!accuse(s, i, 'raid', tn, 4)) { setNpc(s, i, { faction: fac, bitFlags: was }); return false; }
  for (const k of ['grp', 'lead', 'site', 'den', 'bj']) delete e[k]; if (e.town === undefined) e.town = tn; return true;
}
const plotter = (s, R, i) => { const e = s.ext[i]; if (!e || e.plot !== 'ec' || !accuse(s, i, 'treason', CROWN.seat, 4)) return false; delete e.plot; const k = R.ec.indexOf(i, 1); if (k > 0) R.ec.splice(k, 1); return true; };

export function installTrialSrc() {
  stepOutlawsHour.take = takeAlive; stepPlotDay.taken = plotter;
  stepUnrestDay.trial = (s, i, tn) => !!accuse(s, i, 'revolt', tn, 2);
  stepUprisingDay.trial = (s, i, tn) => !!accuse(s, i, 'revolt', tn, 4);
  kingAimDay.trial = (s, i, tn) => !!accuse(s, i, 'example', tn, 4);
}
