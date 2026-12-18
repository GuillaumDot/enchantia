// www/src/grime.js — La crasse qui s'accumule sur qui vit au-dehors (pur, 0 DOM/Three/aléa). Le héros part vagabond, déjà poussiéreux ;
// chaque jour sans se laver salit peau et habits, jusqu'à sentir l'écurie à dix pas. À genoux au bord de l'eau (« Se laver »,
// interact_env.js), tout repart. Les habitants ont la propreté de leur métier (npc_look.DIRT, signs.js) ; une recrue qui se lave avec
// le héros entre dans la même règle (ext.wd posé). Seul ext.wd (jour du dernier lavage) est sauvegardé. La crasse se voit (L.dirt,
// npc_look -> shader des habits) et se juge (presence.js : propreté).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';

const FL = MATH_CAPS.FLAGS, N = {};
// start : le vagabond du premier jour ; day : crasse gagnée par jour ; wash : seuil où l'eau vaut le détour ; WORD : du propre au crasseux
export const GRIME = Object.freeze({ start: 0.4, day: 0.08, wash: 0.45 });
export const GRIME_FR = Object.freeze([[0.8, 'crasseux', 'crasseuse'], [0.55, 'sale', 'sale'], [0.3, 'poussiéreux', 'poussiéreuse'], [0.12, 'propre', 'propre'], [0, 'propre comme un sou neuf', 'propre comme un sou neuf']]);

// Crasse de l'être (0..1) d'après le jour du monde, ou -1 si elle suit son métier (habitant qui ne s'est jamais lavé avec le héros).
export function grimeOf(npc, ext, day) {
  const wd = ext && ext.wd, me = npc && npc.bitFlags & FL.PLAYER;
  if (wd === undefined && !me) return -1;
  const v = wd === undefined ? GRIME.start + Math.max(0, (day | 0) - 1) * GRIME.day : Math.max(0, (day | 0) - wd) * GRIME.day;
  return Math.max(0, Math.min(1, v));
}
// La même chose depuis l'état, et le mot qui la dit (« sale », « propre »…).
export const grimeAt = (s, i) => grimeOf(getNpc(s, i, N), s.ext[i], s.day);
export const grimeWord = (g, fem = false) => (GRIME_FR.find((t) => g >= t[0]) || GRIME_FR[GRIME_FR.length - 1])[fem ? 2 : 1];

// Se laver : la crasse repart (le sang, lui, se lave par wounds.washMarks). Rend la crasse qu'on avait.
export function washBody(s, i) {
  const g = Math.max(0, grimeAt(s, i)), e = s.ext[i] || (s.ext[i] = {});
  e.wd = s.day | 0;
  return g;
}
