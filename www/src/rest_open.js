// www/src/rest_open.js — Reprendre une partie (pur, headless). Pas de menu figé : la partie s'ouvre sur l'endroit même où on l'a quittée,
// le héros et les siens, gens et bêtes, endormis sur place (lit, feu, auberge, cellule, fossé). L'heure ne tourne pas tant qu'on n'a pas
// repris (intro.stepIntro.tick), le reste du monde vit. Quittée en plein combat : la même bulle, au même tour, figée (fight_keep.js).
//   openRest(s, away)  après le chargement ; away = secondes d'absence (camp monté au-delà de CAMPSET.resume) -> 'fight' | 'rest' | 'dead' ;
//   riseUp(s)          « Reprendre » : tout le monde se relève, 3 s sans qu'aucune menace n'engage (rest.wakeUp).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { getCell } from './grid.js';
import { dozeOff, wakeUp } from './rest.js';
import { campResume } from './camp_set.js';
import { resumeFight } from './fight_keep.js';

const N = {}, roof = (s, x, y) => (getCell(s.grid, x, y) >>> 23) & 1;

export function safeSpot(s, i = s.playerIdx) { // muré (décor bâti ou tombé là depuis) : la case libre la plus proche, sous le même toit d'abord ; [x, y] ou null si rien à faire
  const n = getNpc(s, i, N), x = n.gridX, y = n.gridY, open = (a, b) => !s.blocked(a, b); if (!s.blocked) return null;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (open(x + dx, y + dy)) return null; // il en sort tout seul
  const in0 = roof(s, x, y); let far = null;
  for (let r = 2; r < 24; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !open(x + dx, y + dy)) continue;
    if (roof(s, x + dx, y + dy) === in0) return [x + dx, y + dy]; far = far || [x + dx, y + dy];
  }
  return far;
}

export function openRest(s, away = 0) {
  if (!s || s.playerIdx < 0) return '';
  if (!(getNpc(s, s.playerIdx, N).bitFlags & MATH_CAPS.FLAGS.ALIVE)) return 'dead'; // quittée devant l'écran de succession
  if (resumeFight(s)) return 'fight';
  const at = safeSpot(s); if (at) setNpc(s, s.playerIdx, { gridX: at[0], gridY: at[1] });
  delete s.settings.nap; wakeUp(s); campResume(s, away); dozeOff(s); // debout le temps de monter le camp (camp_set refuse un héros endormi), puis chacun se recouche
  return 'rest';
}

export function riseUp(s) { return s.combat ? false : wakeUp(s); }
