// www/src/mettle.js — Peur, fierté et courage de chaque être (pur, 0 DOM/Three/aléa), lus dans son état, jamais tirés au sort.
// Courage : le cran de judge.nerveOf (tempérament, métier d'armes, moral), plus le vécu (niveau, vieilles cicatrices) ; l'enfant et le
// vieillard en ont moins. Fierté : le tempérament (le fier, le sanguin, le téméraire), l'estime qu'on lui porte, son rang, sa bourse ;
// l'abattement la rabat. Peur du moment : l'effroi qu'il garde (npc.dread), le danger qu'il voit (un hostile plus fort à moins de 8 cases,
// le combat, ses blessures, la nuit pour les frêles), d'autant moins que le courage est grand. Tout se voit : le corps (bearing.js : il se
// recroqueville, lève le menton, bombe le torse), le regard des autres (impress.js : le brigand flaire la peur, le fier méprise le lâche,
// le soldat respecte le cran, l'enfant admire), la fiche du regard (ui_ken) et celle du héros (ui_sheet). Les bêtes aussi : la proie craint
// le prédateur, la bête sauvage l'homme, trois loups plus qu'un ; leur fierté et leur affection viennent de beast_heart.js. Transitoire : s._mtl (5 min).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { traitsOf } from './hero_traits.js';
import { nerveOf, mightOf } from './judge.js';
import { pastScars } from './wounds.js';
import { isPredator, packSize } from './beast_mood.js';
import { tameKind } from './fauna.js';
import { beastPride, beastLove, HEART } from './beast_heart.js';

const FL = MATH_CAPS.FLAGS, N = {}, Q = {};
// near : cases où un danger se voit ; seuils où la peur, la fierté, le courage se lisent ; every : minutes de jeu entre deux lectures
export const METTLE = Object.freeze({ near: 8, fear: 0.5, pride: 0.65, grit: 0.68, every: 5 });
const PRIDE = { proud: 0.8, hot: 0.55, bold: 0.55, loyal: 0.5, stoic: 0.45, grim: 0.45, jovial: 0.4, hardy: 0.4, sly: 0.35, greedy: 0.35, thrifty: 0.35, curious: 0.35, wary: 0.3, dreamy: 0.3, pious: 0.25, gentle: 0.2 };
const HIGH = /^(king|prince|consort|dowager|mayor|warlord)$/;
const cl = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const bits = (v) => { let k = 0; for (; v; v &= v - 1) k++; return k; };

// { fear, pride, grit } 0..1, k : ce qui se lit le plus ('afraid' | 'proud' | 'brave' | ''), danger : ce qui fait peur (index ou -1).
export function mettleOf(s, i, role = '') {
  const M = s._mtl || (s._mtl = new Map()), st = (s.day | 0) * 288 + (((s.minute | 0) / METTLE.every) | 0), c = M.get(i);
  if (c && c.st === st) return c.v;
  const v = read(s, i, role);
  if (M.size > 4096) M.clear();
  M.set(i, { st, v });
  return v;
}
// Lecture sans regarder autour (pour judge, appelé souvent) : la lecture complète des 5 dernières minutes, sinon l'effroi gardé, les
// blessures et la fuite seulement.
mettleOf.calm = (s, i) => { const c = s._mtl && s._mtl.get(i); return c && c.st === (s.day | 0) * 288 + (((s.minute | 0) / METTLE.every) | 0) ? c.v : read(s, i, '', false); };

function read(s, i, role, look = true) {
  const n = getNpc(s, i, N), e = s.ext[i] || {}, f = n.bitFlags, age = n.ageLife & 7, beast = !!(f & FL.BEAST), T = beast ? '' : traitsOf(s, i).temper.k;
  if (!(f & FL.ALIVE)) return { fear: 0, pride: 0, grit: 0, love: 0, of: -1, k: '', danger: -1 };
  let grit = ((beast ? 0.85 + (e.boss || e.lgd ? 0.5 : 0) : nerveOf(s, i)) - 0.3) / 1.3 + // la bête : pas nerveOf (il lit beastTemper, qui lit ce cœur-ci)
    Math.min(0.15, (n.level | 0) / 80) + (beast ? 0 : Math.min(0.1, bits(pastScars(n, e) | 0) * 0.03));
  if (age < 3) grit -= 0.15; else if (age >= 4) grit -= 0.08;
  grit = cl(grit);
  let pride = beast ? beastPride(s, i, n, e) : (PRIDE[T] ?? 0.35) + ((n.esteem | 0) - 60) / 400 + ((n.copper | 0) > 600 ? 0.08 : 0) + (e.rank ? 0.15 : e.sgt ? 0.08 : 0) + (HIGH.test(role) ? 0.15 : role === 'beggar' ? -0.2 : 0);
  if ((n.moral | 0) < 60) pride -= 0.15; if (age < 3) pride -= 0.1;
  pride = cl(pride);
  const [danger, who] = look ? threat(s, i, n, e, beast) : [0, -1];
  let fear = ((n.dread | 0) / 255) * 0.7 + danger * (1.15 - grit) + (n.hp < n.maxHp * 0.35 ? 0.25 * (1 - grit) : 0) + (f & FL.FLEE ? 0.3 : 0);
  if ((age < 3 || age >= 4) && (s.minute < 360 || s.minute >= 1260) && danger > 0) fear += 0.1;
  if (beast && danger > 0 && e.grp !== undefined) fear -= Math.min(0.3, (packSize(s, i) - 1) * 0.1); // la meute rassure
  fear = cl(fear - grit * 0.1);
  const [love, of] = beast ? beastLove(s, i, n, e) : [0, -1]; // l'affection des bêtes (beast_heart.js) ; celle des gens : npc_bonds, affOf
  const k = fear >= METTLE.fear ? 'afraid' : beast && love >= HEART.love ? 'fond' : pride >= METTLE.pride && pride >= grit ? 'proud' : grit >= METTLE.grit ? 'brave' : pride >= METTLE.pride ? 'proud' : '';
  return { fear: +fear.toFixed(2), pride: +pride.toFixed(2), grit: +grit.toFixed(2), love: +love.toFixed(2), of, k, danger: who };
}

// Le danger que i voit : [0..1, celui qui le cause]. Un hostile (ou, pour une bête, un chasseur) plus fort que lui, à portée de vue ;
// le combat en cours. Les siens à côté rassurent (judge.bandOf n'est pas rappelé ici : une lecture par être et par 5 minutes suffit).
function threat(s, i, n, e, beast) {
  const x = n.gridX, y = n.gridY, me = n.bitFlags, mine = mightOf(s, i), side = me & FL.HOSTILE; let d = me & FL.COMBAT ? 0.35 : 0, who = -1, k = 0;
  const wild = beast && !(e.tamed || e.follow || e.farm !== undefined || tameKind(e) || e.boss), pred = beast && isPredator(n, e); // bête sauvage : l'homme ; proie : le prédateur
  for (let j = 0; j < s.npcCount; j++) {
    if (j === i || Math.abs(s.dv.getInt16(j * 64 + 4, true) - x) > METTLE.near || Math.abs(s.dv.getInt16(j * 64 + 6, true) - y) > METTLE.near) continue; // la portée d'abord, l'être entier ensuite
    const q = getNpc(s, j, Q), f = q.bitFlags;
    if (!(f & FL.ALIVE) || f & FL.ASLEEP) continue;
    const foe = beast ? (f & FL.BEAST ? !pred && isPredator(q, s.ext[j]) : wild ? (q.ageLife & 7) >= 3 && !(f & FL.GHOST) : !!(f & FL.HOSTILE)) : side ? (f & FL.PLAYER || (!(f & FL.HOSTILE) && !(f & FL.BEAST) && (q.ageLife & 7) >= 3 && (q.level | 0) >= 4)) : f & FL.HOSTILE;
    if (!foe) continue;
    const odds = mine / Math.max(0.5, mightOf(s, j)), v = cl(1.2 - odds) * (1 - Math.max(Math.abs(q.gridX - x), Math.abs(q.gridY - y)) / (METTLE.near + 2));
    if (v > 0.1) k++;
    if (v > d) { d = v; who = j; }
  }
  return [cl(d + 0.1 * Math.max(0, k - 1)), who]; // trois loups font plus peur qu'un
}

// Le mot qui se lit, accordé : « a peur », « fier », « du cran ».
export const METTLE_FR = Object.freeze({ afraid: ['a peur', 'a peur'], proud: ['fier', 'fière'], brave: ['n\'a peur de rien', 'n\'a peur de rien'] });
// Ce qu'un regard en lit, en une phrase (fiche du regard) : '' si rien ne se voit. you : le héros parle de lui-même.
export function mettleLine(m, fem, you = false) {
  if (!m) return '';
  const S = you ? 'Tu' : fem ? 'Elle' : 'Il', e = fem ? 'e' : '';
  if (m.k === 'afraid') return you ? 'Tu as peur, et ça se voit' : m.fear >= 0.8 ? `${S} tremble de peur` : `${S} a peur, ça se voit`;
  const out = [];
  if (m.pride >= METTLE.pride) out.push(you ? `tu portes haut la tête, fier${e}` : `porte haut la tête, fier${e}`);
  if (m.grit >= METTLE.grit) out.push(you ? 'tu ne cilles pas devant le danger' : 'ne cille pas devant le danger');
  else if (m.grit <= 0.2) out.push(you ? 'tu as l\'air peu sûr de toi' : `a l'air peu sûr${e} de ${fem ? 'elle' : 'lui'}`);
  if (!out.length) return '';
  return you ? out.join(', ').replace(/^t/, 'T') : `${S} ${out.join(', et ')}`;
}
