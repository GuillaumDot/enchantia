// www/src/sense_react.js — Ce que les PNJ font de ce qu'ils entendent (CORE pur, 0 Three/DOM/aléa). npc_sense (moteur v22.2) retient
// pour chacun les bruits perçus : le travail, un cri, un caillou lancé, un feu qui prend. Ici, chaque minute de jeu, celui qui vient
// d'entendre du neuf se tourne vers le bruit (son regard suit : il peut alors voir qui l'a fait) et le dit parfois. Le travail des
// gens du pays est un bruit de tous les jours, on ne se retourne que sur celui d'un inconnu, le héros. Rien de plus ici : fuir,
// donner l'alarme, témoigner restent aux témoins et au guet (witness, ward_watch).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { transientOf } from './climate.js';
import { inBubble } from './mind_go.js';
import { setFacing } from './npc_sense.js';
import { activeWork } from './work_act.js';

export const SREACT = Object.freeze({ fresh: 12, turn: 80, line: 600, voice: 100, say: { work: 3, shout: 2, distract: 1, noise: 2, combat: 2, fire: 1 } });
const LINES = {
  work: ['Ça cogne dur, par là.', 'Quelqu\'un est à l\'ouvrage.', 'Tiens, on travaille, là-bas.'],
  shout: ['Qui crie comme ça ?', 'Tu as entendu ?'],
  distract: ['C\'était quoi, ce bruit ?', 'Hm ? Il y a quelqu\'un ?'],
  noise: ['C\'était quoi, ce bruit ?', 'Tu as entendu ?'],
  combat: ['On se bat, là-bas !', 'Ça ferraille !'],
  fire: ['Au feu !', 'Ça brûle, là-bas !'],
};
const FL = MATH_CAPS.FLAGS, N = {};
const stateOf = (s) => { const wt = transientOf(s); return wt.sreact || (wt.sreact = { at: new Map(), said: new Map(), voice: -1e9 }); };

// Le bruit neuf le plus fort que i vient d'entendre (jamais la vue, jamais le sien, jamais l'ouvrage d'un voisin) : l'entrée, ou null.
export function heardNow(s, i, list, since) {
  let best = null;
  for (const m of list) {
    if (m.kind === 'sight' || m.src === i || m.t <= since || !LINES[m.kind]) continue;
    if (m.kind === 'work' && m.src !== s.playerIdx) continue;
    if (!best || m.sal > best.sal) best = m;
  }
  return best;
}

// Chaque minute de jeu. Retourne le nombre de têtes tournées.
export function stepSenseReact(s, clk) {
  const st = s.wt && s.wt.sense; if (!clk || !st || !st.mem.size || s.playerIdx < 0) return 0;
  const R = stateOf(s), tick = s.tick | 0; let k = 0;
  for (const [i, list] of st.mem) {
    if (i === s.playerIdx || i >= s.npcCount || !list.length) continue;
    const last = R.at.get(i) ?? -1e9; if (tick - last < SREACT.turn) continue;
    const m = heardNow(s, i, list, Math.max(last, tick - SREACT.fresh)); if (!m) continue;
    const n = getNpc(s, i, N), b = n.bitFlags;
    if (!(b & FL.ALIVE) || b & (FL.DEAD | FL.ASLEEP | FL.COMBAT | FL.FLEE) || !inBubble(s, n) || activeWork(s, i)) continue;
    const dx = m.x - n.gridX, dy = m.y - n.gridY; if (!dx && !dy) continue;
    R.at.set(i, tick); setFacing(s, i, dx, dy); k++;
    const h = hash2D(i, tick >> 4, (s.seed | 0) ^ 0x5e45) >>> 0, L = LINES[m.kind];
    const talk = !(b & FL.BEAST) && tick - R.voice >= SREACT.voice && tick - (R.said.get(i) ?? -1e9) >= SREACT.line && h % SREACT.say[m.kind] === 0;
    if (talk) { R.voice = tick; R.said.set(i, tick); }
    s.events.push({ t: 'sense_turn', idx: i, x: m.x, y: m.y, kind: m.kind, text: talk ? L[(h >>> 8) % L.length] : '', tick });
  }
  return k;
}
