// www/src/beast_fear.js — Une bête à crocs parmi les gens (pur, 0 DOM/Three/aléa) : le loup qui suit son maître fait reculer les
// habitants, met les enfants et les craintifs à l'abri, et le guet interpelle le maître. Vaut pour la bête du héros comme pour celle
// d'un PNJ (e.mst). Le lieu n'en pense quelque chose que si un témoin l'a vue (repute.witnesses) : un peu moins d'Estime, un peu plus
// de Crainte, une fois par jour et jusqu'à l'habitude. Répliques et gestes par le journal des regards (s.rgs, regards_fx.js).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { witnesses, placeAt, addRepute, reputeOf } from './repute.js';
import { presenceOf } from './presence.js';
import { mettleOf } from './mettle.js';
import { speciesOf } from './taming.js';
import { REACT } from './npc_react.js';

const FL = MATH_CAPS.FLAGS, P = {}, B = {}, W = {};
// near : cases du héros où l'on cherche la bête ; see : portée du regard ; cool : pas avant qu'un même témoin y revienne (une journée) ;
// e, c : jusqu'où un lieu s'en méfie (Estime, Crainte) ; toll : cuivres de plus à une porte gardée
export const FANG = Object.freeze({ near: 9, see: 6, cool: 14400, e: -8, c: 12, toll: 2, max: 2 });
const SCARY = new Set(['wolf', 'bear', 'lynx', 'ghoul', 'troll', 'golem', 'vampire']);
const SAY = { wolf: 'loup', bear: 'ours', lynx: 'lynx', ghoul: 'goule', troll: 'troll', golem: 'golem', vampire: 'vampire' };
const GUARD = ['Tiens ton {b} au pied. Un croc de travers et je l\'abats.', 'Un {b} en ville ? Je t\'ai à l\'œil.', 'Garde ta bête près de toi, ou reste dehors.'];
const FOLK = ['Retiens ta bête !', 'Un {b} ! Ne l\'approche pas de moi.', 'Il mord, ton {b} ?'], CHILD = ['Maman, un {b} !', 'Il va me manger !'];

// La bête i, dressée ou menée par quelqu'un, est-elle de celles qui font peur ?
export function scaryBeast(s, i) {
  const e = s.ext[i]; if (!e || !(e.follow || e.tamed || e.mst !== undefined)) return false;
  const n = getNpc(s, i, B); return !!(n.bitFlags & FL.BEAST && n.bitFlags & FL.ALIVE) && SCARY.has(speciesOf(n, e));
}
// Le héros a-t-il une telle bête à ses côtés ? Index, ou -1 (la porte gardée la compte : ward_gate.js).
scaryBeast.by = (s, x, y, r = 4) => {
  for (let k = 0; k < s.ext.length; k++) { const e = s.ext[k]; if (!e || !(e.follow || e.tamed) || !scaryBeast(s, k)) continue; if (Math.max(Math.abs(B.gridX - x), Math.abs(B.gridY - y)) <= r) return k; }
  return -1;
};

// Une fois par minute (sim_core), hors combat : rend le nombre de réactions.
export function stepBeastFear(s, clk) {
  if (!clk || s.combat || s.playerIdx < 0) return 0;
  const p = getNpc(s, s.playerIdx, P); if (!(p.bitFlags & FL.ALIVE)) return 0;
  const S = s.rgs || (s.rgs = { cd: new Map(), log: [] }), px = p.gridX, py = p.gridY; let made = 0;
  for (let i = 0; i < s.ext.length; i++) {
    if (!scaryBeast(s, i) || Math.max(Math.abs(B.gridX - px), Math.abs(B.gridY - py)) > FANG.near) continue;
    const x = B.gridX, y = B.gridY, pl = placeAt(x, y); if (pl < 0) continue; // en pleine campagne, personne ne s'en étonne
    const e = s.ext[i], mine = e.mst === undefined, ot = mine ? -1 : (s.ext[e.mst] || {}).town, fr = SAY[speciesOf(B, e)];
    const other = (w) => w !== e.mst && (ot === undefined || ot < 0 || (s.ext[w] || {}).town !== ot), wit = witnesses(s, x, y, i, FANG.see).filter(other); // chez son maître, on la connaît
    if (mine && wit.length && (S.fd || {})[pl] !== s.day && witnesses(s, x, y, i).some((w) => other(w) && Math.max(Math.abs(getNpc(s, w, W).gridX - x), Math.abs(W.gridY - y)) <= FANG.see)) judge(s, S, pl); // l'estime ne bouge que si quelqu'un l'a vraiment vue : même règle que tout méfait (repute.js : lumière, posture)
    for (const w of wit) {
      if (made >= FANG.max) return made;
      const ck = 16777216 + w * 8192 + i; if ((S.cd.get(ck) || 0) > s.tick) continue;
      S.cd.set(ck, s.tick + FANG.cool); made++;
      const n = getNpc(s, w, W), guard = /guard|captain/.test((presenceOf(s, w) || {}).role || ''), kid = (n.ageLife & 7) < 3, h = hash2D(w, i, s.day | 0) >>> 0;
      const L = guard ? GUARD : kid ? CHILD : FOLK;
      S.log.push([s.tick, w, i, guard ? 'warn' : 'cower', 'fang', L[h % L.length].replace('{b}', fr)]);
      if (!guard && (kid || mettleOf(s, w).fear > 0.45)) { const R = s.react || (s.react = {}); if (!R[w] || R[w].act !== 'engage') R[w] = { act: 'shelter', t: s.tick + REACT.shelterT }; }
      if (!guard) setNpc(s, w, { moral: Math.max(0, (n.moral | 0) - 3) });
    }
  }
  return made;
}
// Ce que le lieu en retient : une fois par jour, seulement si on l'a vue, et jusqu'à ce qu'on s'y fasse.
function judge(s, S, pl) {
  const D = S.fd || (S.fd = {}); if (D[pl] === s.day) return; D[pl] = s.day;
  const r = reputeOf(s, pl); addRepute(s, pl, r.e > FANG.e ? -1 : 0, r.c < FANG.c ? 1 : 0);
}
