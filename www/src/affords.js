// www/src/affords.js — Ce que chaque chose permet à la main (pur : ni rendu, ni aléa libre). Un mur soutient, un foin se caresse, un brasero
// brûle, une palissade écorche, une lanterne se manie avec soin : la main, avant de toucher, sait ce qu'elle touche.
//   affordOf(clé)          → { firm: soutient un corps, soft: se caresse, hot: brûle, rough: écorche, frail: casse, h: hauteur de la main (m) }
//   touchAt(s, x, y)       → la fiche de ce qui tient la case, avec k (sa clé, 'wall' pour un mur) ; null : rien, ou de l'eau
//   handPlan(qui, chose, h)→ ce que fait la main de qui passe à côté : '' | lean (elle soutient) | feel (à tâtons, la nuit) | trail (elle
//                            traîne dessus, pour rien) | warm (au-dessus du feu) | burn (elle s'y brûle)
//   walkerOf(s, i)         → qui : âge, fatigue, verre, jambe, nuit, caractère
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { BODY } from './body.js';
import { traitsOf } from './hero_traits.js';
import { lightAt, isDark, litOf } from './light.js';
import { objAt } from './movables.js';
import { getCell } from './grid.js';
import { trailWant } from './hands_calm.js';

const FL = MATH_CAPS.FLAGS, N = {};
const HOT = /brazier|campfire|forge(?!_anvil)|hearth|oven|kiln|torch|candelabra|cauldron/, SOFT = /hay|rug|\bbed|laundry|banner|sheaf|wool/, ROUGH = /barricade|palisade|dead_tree|thorn|rubble|ruin|ore_/, FRAIL = /lantern|candelabra|alchemy|stall|loom/;
const LOW = /crate(?!_02)|bench|chest|table|cart|anvil|stump|log_|tombstone|woodpile|bed|rug|boat/, MID = /barrel|crate_02|fence|rail|well|stall|brazier|campfire|haystack|counter|bar\b/;
const MEMO = new Map(), WALL = Object.freeze({ k: 'wall', firm: 1, soft: 0, hot: 0, rough: 0, frail: 0, h: 1.12 });

export function affordOf(k) {
  let a = MEMO.get(k); if (a) return a;
  const hot = HOT.test(k) ? 1 : 0, soft = SOFT.test(k) ? 1 : 0, rough = ROUGH.test(k) ? 1 : 0, frail = FRAIL.test(k) ? 1 : 0;
  a = Object.freeze({ k, hot, soft, rough, frail, firm: hot || soft || rough || frail ? 0 : 1, h: LOW.test(k) ? 0.78 : MID.test(k) ? 0.96 : 1.12 }); MEMO.set(k, a); return a;
}

export function touchAt(s, x, y) {
  if (!s.blocked || !s.blocked(x, y) || (getCell(s.grid, x, y) & 15) === 4) return null;
  const o = objAt(s, x, y); return o ? affordOf(o.k) : WALL;
}

export function walkerOf(s, i, o = {}) {
  const n = getNpc(s, i, N), t = traitsOf(s, i).temper.k, a = n.ageLife & 7;
  o.child = a < 3 ? 1 : 0; o.old = a === 4 ? 1 : 0; o.tired = n.fatigue > BODY.bad ? 1 : 0; o.drunk = n.intox > BODY.drunk ? 1 : 0; o.lame = n.injuryFlags & 12 ? 1 : 0; o.hurt = n.hp < n.maxHp * 0.4 ? 1 : 0;
  o.cold = n.cold > 90 ? 1 : 0; o.dark = isDark(s) && !litOf(s, i) && lightAt(s, n.gridX, n.gridY) < 0.3 ? 1 : 0; o.easy = /^(dreamy|curious|jovial|gentle)$/.test(t) ? 1 : 0; o.stiff = /^(proud|wary|grim)$/.test(t) ? 1 : 0;
  o.busy = n.bitFlags & (FL.COMBAT | FL.FLEE | FL.HOSTILE | FL.PRISON | FL.BEAST) || !(n.bitFlags & FL.ALIVE) ? 1 : 0; return o;
}

// h : hasard stable de ce passage, 0..1 (le même mur ne tente pas chacun à chaque fois).
export function handPlan(w, a, h) {
  if (!a || w.busy) return '';
  if (a.hot) return (w.child || w.drunk) && h < 0.12 ? 'burn' : w.cold && h < 0.7 ? 'warm' : '';
  const weak = w.old * 0.35 + w.tired * 0.3 + w.drunk * 0.75 + w.lame * 0.8 + w.hurt * 0.7;
  if (a.firm && h < weak) return 'lean';
  if (w.dark && !a.rough && h < 0.55) return 'feel';
  if (a.rough || a.frail) return '';
  return h < trailWant(w, a) ? 'trail' : ''; // l'adulte garde les mains le long du corps (hands_calm.js)
}
