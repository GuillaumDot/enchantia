// www/src/rest_open.js — Reprendre une partie (pur, headless). Pas de menu figé : la partie s'ouvre sur l'endroit même où on l'a quittée,
// le héros et les siens, gens et bêtes, endormis sur place (lit, feu, auberge, cellule, fossé). L'heure ne tourne pas tant qu'on n'a pas
// repris (intro.stepIntro.tick), le reste du monde vit. Quittée en plein combat : la même bulle, au même tour, figée (fight_keep.js).
//   openRest(s, away)  après le chargement ; away = secondes d'absence (camp monté au-delà de CAMPSET.resume) -> 'fight' | 'rest' | 'dead' ;
//   riseUp(s)          « Reprendre » : tout le monde se relève, 3 s sans qu'aucune menace n'engage (rest.wakeUp).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { getCell } from './grid.js';
import { dozeOff, wakeUp, party } from './rest.js';
import { campResume } from './camp_set.js';
import { resumeFight } from './fight_keep.js';
import { wadeAt } from './elem_water.js'; import { occupantAt } from './collide.js';

const N = {}, WET = 0.2, roof = (s, x, y) => (getCell(s.grid, x, y) >>> 23) & 1; // WET : m d'eau où l'on ne dort pas
const dry = (s, x, y) => { const v = getCell(s.grid, x, y); return (v & 15) !== 4 || ((v >> 10) & 3) === 3; }; // ni eau ni glace, ou un pont

// Muré (décor bâti ou tombé là depuis) ou dans l'eau (quitté au milieu d'un gué : on n'y dort pas) : la case libre, et sèche, la plus proche,
// sous le même toit d'abord ; [x, y], ou null si rien à faire (en barque, on dort à bord).
export function safeSpot(s, i = s.playerIdx) {
  if (!s.blocked || (s.ext[i] && s.ext[i].afloat)) return null;
  const n = getNpc(s, i, N), x = n.gridX, y = n.gridY, wet = wadeAt(s, i) > WET, open = (a, b) => !s.blocked(a, b) && (!wet || (dry(s, a, b) && !s.blocked(a, b, i)));
  if (!wet) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (open(x + dx, y + dy)) return null; // il en sort tout seul
  const in0 = roof(s, x, y); let far = null;
  for (let r = wet ? 1 : 2; r < 24; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !open(x + dx, y + dy) || occupantAt(s, x + dx, y + dy, i) >= 0) continue; // ni sur un compagnon déjà couché là
    if (roof(s, x + dx, y + dy) === in0) return [x + dx, y + dy]; far = far || [x + dx, y + dy];
  }
  return far;
}

export function openRest(s, away = 0) {
  if (!s || s.playerIdx < 0) return '';
  if (openRest.fallen) openRest.fallen(s, 0, true); // quittée à terre, son sort déjà joué : il rouvre les yeux là où on l'a mis (defeat.js)
  if (!(getNpc(s, s.playerIdx, N).bitFlags & MATH_CAPS.FLAGS.ALIVE) && !(s.settings.fight && s.settings.fight.x && s.settings.fight.x.down && s.settings.fight.x.down[s.playerIdx] > 0)) { wakeUp(s); return 'dead'; } // quittée devant l'écran de succession
  if (resumeFight(s)) return 'fight'; if (!(getNpc(s, s.playerIdx, N).bitFlags & MATH_CAPS.FLAGS.ALIVE)) { wakeUp(s); return 'dead'; }
  for (const i of party(s)) { const at = safeSpot(s, i); if (at) setNpc(s, i, { gridX: at[0], gridY: at[1] }); }
  delete s.settings.nap; wakeUp(s); campResume(s, away); dozeOff(s); // debout le temps de monter le camp (camp_set refuse un héros endormi), puis chacun se recouche
  return 'rest';
}

export function riseUp(s) { return s.combat ? false : wakeUp(s); }
