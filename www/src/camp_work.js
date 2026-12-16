// www/src/camp_work.js — Au camp, chacun se sert de ce qu'il sait faire (pur, 0 DOM/Three/aléa), d'après ses disciplines
// (disciplines.discLevel) et ce qu'il porte : le paysan ou le cueilleur part au buisson voisin avec sa serpe ou son couteau, celui
// qui a une canne va pêcher, le guérisseur prépare un remède s'il a les herbes, le mage trace un cercle de garde autour du camp
// (le guetteur y voit 3 cases plus loin : npc_camp.watch). Le jour seulement pour la cueillette et la pêche. Les courses passent par
// mate_go.sendOn (le geste même du héros : interact_env.useEnv) ; le remède par crafting.brewAlchemy, comme à l'établi du héros.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { ALCHEMY_MATRIX } from './data_gear.js';
import { brewAlchemy } from './crafting.js';
import { discLevel, D } from './disciplines.js';
import { useEnv } from './interact_env.js';
import { sendOn, nearKind } from './mate_go.js';
import { lineOf } from './mate_lines.js';

const FL = MATH_CAPS.FLAGS, N = {};
export const WORK = Object.freeze({ lvl: 10, every: 20, bush: 8, keep: 6 }); // niveau de discipline ; minutes entre deux tâches ; cases ; plus de 6 d'une même cueillette : assez
const USEFUL = /^(antiseptic|clot|warm)$/;
const say = (s, i, k) => s.events.push({ t: 'mate_say', idx: i, k, text: lineOf(s, i, k), tick: s.tick });

// Le remède que i peut préparer avec son sac (2 herbes + 1 base, ALCHEMY_MATRIX) et qui sert au camp : clé 'herbe_base' ou ''.
export function brewOf(s, i) {
  const v = (s.ext[i] && s.ext[i].inv) || {};
  for (const k in ALCHEMY_MATRIX) { const r = ALCHEMY_MATRIX[k]; if (USEFUL.test(r.effect) && (v[r.herb] | 0) >= 2 && (v[r.base] | 0) >= 1) return k; }
  return '';
}

// Le travail que i sait faire ici : 'forage' | 'fish' | 'brew' | 'ward' | ''. night : la nuit, on ne court pas les buissons.
export function workOf(s, i, night) {
  const n = getNpc(s, i, N); if (n.bitFlags & FL.BEAST) return '';
  const v = (s.ext[i] && s.ext[i].inv) || {}, full = (v.berries | 0) + (v.mushroom | 0) >= WORK.keep;
  if (!night && !full && (discLevel(s, i, D.TERRE) >= WORK.lvl || discLevel(s, i, D.TRAQUE) >= WORK.lvl) && useEnv.toolFor(s, i, 'gather') !== null && nearKind(s, n.gridX, n.gridY, 'bush', WORK.bush)) return 'forage';
  if (!night && (v.fish | 0) < WORK.keep && useEnv.toolFor(s, i, 'fish') !== null && nearKind(s, n.gridX, n.gridY, 'water', WORK.bush)) return 'fish';
  if (discLevel(s, i, D.REMEDES) >= WORK.lvl && brewOf(s, i)) return 'brew';
  if (discLevel(s, i, D.CERCLE) >= WORK.lvl) return 'ward';
  return '';
}

// Une minute de camp pour celui qui a un travail (npc_camp.stepCamp). w : s.wt.wait. Rend vrai si quelque chose est fait.
export function stepWork(s, w, i, r) {
  if ((w.m + i) % WORK.every) return false;
  const n = getNpc(s, i, N);
  if (r === 'forage') { const b = nearKind(s, n.gridX, n.gridY, 'bush', WORK.bush); return !!b && sendOn(s, i, 'gather', b[0], b[1], { line: lineOf(s, i, 'gather') }); }
  if (r === 'fish') { const q = nearKind(s, n.gridX, n.gridY, 'water', WORK.bush); return !!q && sendOn(s, i, 'fish', q[0], q[1], { line: lineOf(s, i, 'fish'), life: 30 }); }
  if (r === 'brew') {
    const k = brewOf(s, i), x = ALCHEMY_MATRIX[k]; if (!x || !brewAlchemy(s, i, x.herb, x.base).ok) return false;
    s.events.push({ t: 'crafted', idx: i, out: 'potion_' + k, cat: 'potion', n: 1, tick: s.tick }, { t: 'npc_act', idx: i, kind: 'env', o: 'cook_brew', x: n.gridX, y: n.gridY, tick: s.tick });
    say(s, i, 'brew'); return true;
  }
  if (r === 'ward' && w.ward !== i) { w.ward = i; s.events.push({ t: 'npc_act', idx: i, kind: 'grave', o: 'ward', x: w.x, y: w.y, tick: s.tick }); say(s, i, 'ward'); return true; }
  return false;
}
