// www/src/sf_parley.js — Le Souffle, 18 : la parole d'un homme acculé (pur, 0 DOM/Three). Les mots du combat existent déjà (raisonner,
// narguer, intimider, céder : combat_talk.js) ; il manquait celui de qui va mourir. Blessé et seul, il jette son arme et demande grâce, une
// fois, selon ce qu'il est ; les sanguins et les sombres vont au bout, les fanatiques aussi. À vous d'épargner : il s'en souviendra.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { traitsOf } from './hero_traits.js';
import { foes, stillFighting } from './relations.js';
import { canPlead } from './surrender.js';

const FL = MATH_CAPS.FLAGS, A = {}, B = {};
export const BEG = Object.freeze({ low: 0.26, near: 6, p: { gentle: 0.9, pious: 0.7, dreamy: 0.8, wary: 0.85, thrifty: 0.8, greedy: 0.8, sly: 0.75, curious: 0.7, jovial: 0.65, loyal: 0.4, proud: 0.25, bold: 0.25, stoic: 0.3, hardy: 0.3, hot: 0.08, grim: 0.05 } });
export function begs(s, i, t) {
  const cb = s.combat, n = getNpc(s, i, A), e = s.ext[i] || {}; if (!cb || n.bitFlags & FL.BEAST || (n.ageLife & 7) < 3 || n.hp > n.maxHp * BEG.low || e.boss || e.sworn || (cb.bgd && cb.bgd[i])) return false;
  for (let k = 0; k < cb.n; k++) { const j = cb.slots[k]; if (j === i || foes(s, i, j)) continue; const q = getNpc(s, j, B); if (q.bitFlags & FL.ALIVE && !stillFighting.quit(cb, j) && Math.max(Math.abs(q.gridX - n.gridX), Math.abs(q.gridY - n.gridY)) <= BEG.near) return false; } // tant qu'un des siens tient, il tient
  (cb.bgd || (cb.bgd = {}))[i] = 1; const p = BEG.p[traitsOf(s, i).temper.k] ?? 0.4; return ((hash2D(i, s.day, (s.seed ^ 0xbe6) >>> 0) >>> 0) % 100) / 100 < p && canPlead(s, i) === '' && t >= 0;
}
