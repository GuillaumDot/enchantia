// www/src/regards.js — Les regards qu'on porte dans la rue (pur, 0 DOM/Three/aléa). Toutes les deux minutes de jeu, hors combat, autour
// du héros : sur lui et sur les passants qui frappent l'œil (le maire, un capitaine, un brigand peint, un riche en velours, un gueux
// crasseux, quelqu'un qui tremble de peur ou qui va lame au clair), chaque témoin éveillé qui les voit réagit selon son premier regard
// (impress.js) : il s'incline devant le rang, salue d'un signe de tête le cran ou la belle mise, sourit à qui lui plaît, plaint le maigre,
// mendie au riche, recule devant la menace, toise l'envié, plisse le nez devant la crasse, se moque du dépareillé ou du peureux, crache
// devant qui il méprise. Le fier qu'on méprise réplique. Le passant admiré se redresse (moral), le méprisé se rembrunit ; celui qui a très
// peur cherche un abri. Journal transitoire s.rgs.log [tick, témoin, sujet, réaction, raison, réplique] lu par regards_fx.js.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { witnesses } from './repute.js';
import { traitsOf } from './hero_traits.js';
import { presenceOf } from './presence.js';
import { impressOf, IMP } from './impress.js';
import { remarkOf } from './impress_say.js';
import { mettleOf, METTLE } from './mettle.js';
import { REACT } from './npc_react.js';

const FL = MATH_CAPS.FLAGS, PL = {}, O = {}, W = {};
// near : cases autour du héros où l'on cherche des passants marquants ; see : portée du regard ; cool : ticks avant qu'un même témoin
// réagisse au même sujet (3 h) ; max : réactions par passage ; subj : passants marquants suivis ; panic : peur qui fait chercher un abri
export const REGARD = Object.freeze({ near: 9, see: 7, cool: 1800, max: 1, subj: 3, panic: 0.75, every: 3 });
const PITY = /^(poor|rags|thin|hurt|afraid)$/, CLOSE = /^(kin|warm|ours|town|suit)$/, RANK = /^(status|livery|fame)$/;
const RETORT = ['Tu me cherches ?', 'Un problème, peut-être ?', 'Regarde-toi avant de juger.', 'Garde tes airs pour toi.'];
const SHELTER = ['Au secours…', 'Il faut que je m\'en aille d\'ici.', 'Je ne reste pas là.'];
const S0 = (s) => s.rgs || (s.rgs = { cd: new Map(), log: [] });
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));

// Ce que fait le témoin w devant i, d'après son regard I.
export function reactKind(s, w, i, I) {
  const top = (I.why.find((r) => r[1] === I.k) || [''])[0], T = traitsOf(s, w).temper.k, P = presenceOf(s, i) || {}, role = (presenceOf(s, w) || {}).role || '';
  if (I.k === 'resp') return P.status >= 0.7 || RANK.test(top) ? 'bow' : 'nod';
  if (I.k === 'like') return role === 'beggar' && top === 'rich' ? 'beg' : PITY.test(top) ? 'pity' : CLOSE.test(top) ? 'wave' : 'admire';
  if (I.k === 'fear') return 'back';
  if (I.k === 'envy') return 'envy';
  if (top === 'dirt' || top === 'drunk') return 'sniff';
  if (T === 'jovial' || top === 'clash' || top === 'afraid') return 'mock';
  return T === 'hot' || T === 'grim' || /bandit|raider|warlord/.test(role) ? 'spit' : 'scorn';
}

// Un passage (sim_core, chaque minute ; agit toutes les REGARD.every minutes). Rend le nombre de réactions.
export function stepRegards(s, clk) {
  if (!clk || s.combat || s.playerIdx < 0 || (s.minute | 0) % REGARD.every) return 0;
  const S = S0(s), p = getNpc(s, s.playerIdx, PL); if (!(p.bitFlags & FL.ALIVE)) return 0;
  if (S.log.length > 24) S.log.splice(0, S.log.length - 24);
  if (S.cd.size > 2048) for (const [k, t] of S.cd) if (t <= s.tick) S.cd.delete(k);
  let made = panic(s, S, p);
  for (const i of [s.playerIdx, ...notable(s, p)]) {
    const n = i === s.playerIdx ? p : getNpc(s, i, O), wit = witnesses(s, n.gridX, n.gridY, i, REGARD.see, i).filter((w) => w !== s.playerIdx);
    wit.sort((a, b) => cheb(getNpc(s, a, W), n) - cheb(getNpc(s, b, W), n) || a - b);
    for (const w of wit) {
      if (made >= REGARD.max) return made;
      const ck = w * 8192 + i; if ((S.cd.get(ck) || 0) > s.tick) continue;
      const q = getNpc(s, w, W); if (!(q.bitFlags & FL.ALIVE) || q.bitFlags & (FL.ASLEEP | FL.COMBAT | FL.BEAST) || (s.ext[w] && s.ext[w].follow)) continue;
      const I = impressOf(s, w, i); S.cd.set(ck, s.tick + (I && I.k ? REGARD.cool : REGARD.cool >> 1));
      const top = I && I.k ? (I.why.find((r) => r[1] === I.k) || [''])[0] : '';
      if (!top || (top === 'kin' && i !== s.playerIdx)) continue; // deux voisins qui se connaissent se saluent déjà (npc_life) : ici, ce qui frappe l'œil
      const k = reactKind(s, w, i, I), near = i === s.playerIdx || cheb(n, p) <= 4, loud = near && k !== 'back' && I[I.k] >= IMP.strong; // un mot seulement quand ça frappe fort
      S.log.push([s.tick, w, i, k, top, loud ? remarkOf(s, w, i, I) : '']);
      effect(s, S, w, i, k); made++;
    }
  }
  return made;
}

// Les passants qui frappent l'œil près du héros (les plus proches d'abord).
function notable(s, p) {
  const out = [];
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx) continue;
    const n = getNpc(s, i, O); if (!(n.bitFlags & FL.ALIVE) || n.bitFlags & (FL.BEAST | FL.ASLEEP) || cheb(n, p) > REGARD.near) continue;
    const P = presenceOf(s, i); if (!P) continue;
    const m = mettleOf(s, i, P.role);
    if (P.status >= 0.7 || P.dread >= 0.6 || P.dirt >= 0.8 || P.arm === 3 || P.w >= 0.85 || P.might >= 0.75 || P.charm >= 0.78 || m.k === 'afraid') out.push([cheb(n, p), i]);
  }
  return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, REGARD.subj).map((x) => x[1]);
}

// Ce que la réaction change : le moral du passant jugé ; le fier méprisé réplique.
function effect(s, S, w, i, k) {
  if (i === s.playerIdx) return;
  const n = getNpc(s, i, O), up = k === 'bow' || k === 'nod' || k === 'admire' || k === 'wave', down = k === 'spit' || k === 'scorn' || k === 'mock' || k === 'sniff';
  if (up || down) setNpc(s, i, { moral: Math.max(0, Math.min(255, (n.moral | 0) + (up ? 2 : -2))) });
  if (down && mettleOf(s, i).pride >= METTLE.pride && !(n.bitFlags & FL.ASLEEP)) S.log.push([s.tick, i, w, 'retort', 'proud', RETORT[(hash2D(i, w, s.day | 0) >>> 0) % RETORT.length]]);
}

// Qui a très peur, près du héros, cherche un abri (une fois, puis le refroidissement) : la peur se voit et se fuit.
function panic(s, S, p) {
  let k = 0;
  for (const i of witnesses(s, p.gridX, p.gridY, s.playerIdx, REGARD.see)) {
    const n = getNpc(s, i, O); if (n.bitFlags & (FL.HOSTILE | FL.BEAST | FL.COMBAT) || (s.ext[i] && s.ext[i].follow)) continue;
    const m = mettleOf(s, i); if (m.fear < REGARD.panic || m.danger < 0) continue;
    const ck = i * 8192 + 8191; if ((S.cd.get(ck) || 0) > s.tick) continue;
    S.cd.set(ck, s.tick + REGARD.cool);
    const R = s.react || (s.react = {}); if (!R[i] || R[i].act !== 'engage') R[i] = { act: 'shelter', t: s.tick + REACT.shelterT };
    S.log.push([s.tick, i, m.danger, 'cower', 'afraid', SHELTER[(hash2D(i, s.day | 0, 3) >>> 0) % SHELTER.length]]);
    if (++k >= 1) break;
  }
  return k;
}
