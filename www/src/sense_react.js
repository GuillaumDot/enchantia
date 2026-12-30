// www/src/sense_react.js — Ce que les PNJ disent de ce qu'ils entendent (CORE pur, 0 Three/DOM/aléa). npc_sense.emitSound retient pour
// chacun le dernier bruit entendu et lui tourne la tête ; ici, chaque minute de jeu, celui qui vient d'entendre du neuf s'arrête dessus
// et le dit parfois. Le travail des gens du pays est un bruit de tous les jours, on ne s'étonne que de celui d'un inconnu, le héros.
// Rien de plus ici : fuir, donner l'alarme, témoigner restent aux témoins et au guet (witness, ward_watch).
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { transientOf } from './climate.js';
import { inBubble } from './mind_go.js';
import { heardAt } from './npc_sense.js';
import { activeWork } from './work_act.js';

export const SREACT = Object.freeze({ turn: 80, line: 600, voice: 100, say: { work: 3, shout: 2, distract: 1, noise: 2, fight: 3 } });
const LINES = {
  work: ['Ça cogne dur, par là.', 'Quelqu\'un est à l\'ouvrage.', 'Tiens, on travaille, là-bas.'],
  shout: ['Qui crie comme ça ?', 'Tu as entendu ?'],
  distract: ['C\'était quoi, ce bruit ?', 'Hm ? Il y a quelqu\'un ?'],
  fight: ['On se bat, par là !', 'Tu entends ? Des lames.', 'Ça cogne. Restons ici.'],
  noise: ['C\'était quoi, ce bruit ?', 'Tu as entendu ?'],
};
const FL = MATH_CAPS.FLAGS, N = {};
const stateOf = (s) => { const wt = transientOf(s); return wt.sreact || (wt.sreact = { at: new Map(), said: new Map(), voice: -1e9 }); };

// Le bruit neuf que i vient d'entendre (ni le sien, ni l'ouvrage d'un voisin, ni celui déjà relevé), ou null.
export function heardNow(s, i, since = -1e9) {
  const q = heardAt(s, i); return q && q.src !== i && q.t > since && LINES[q.kind] && (q.kind !== 'work' || q.src === s.playerIdx) ? q : null;
}

// Chaque minute de jeu. Retourne le nombre de têtes tournées.
export function stepSenseReact(s, clk) {
  const E = s.wt && s.wt.ears; if (!clk || !E || !E.size || s.playerIdx < 0) return 0;
  const R = stateOf(s), tick = s.tick | 0; let k = 0;
  for (const i of E.keys()) {
    if (i === s.playerIdx || i >= s.npcCount) continue;
    const last = R.at.get(i) ?? -1e9; if (tick - last < SREACT.turn) continue;
    const m = heardNow(s, i, last); if (!m) continue;
    const n = getNpc(s, i, N), b = n.bitFlags;
    if (!(b & FL.ALIVE) || b & (FL.DEAD | FL.ASLEEP | FL.COMBAT | FL.FLEE) || !inBubble(s, n) || activeWork(s, i)) continue;
    if (m.x === n.gridX && m.y === n.gridY) continue;
    R.at.set(i, tick); k++;
    const h = hash2D(i, tick >> 4, (s.seed | 0) ^ 0x5e45) >>> 0, L = LINES[m.kind];
    const talk = !(b & FL.BEAST) && tick - R.voice >= SREACT.voice && tick - (R.said.get(i) ?? -1e9) >= SREACT.line && h % SREACT.say[m.kind] === 0;
    if (talk) { R.voice = tick; R.said.set(i, tick); }
    s.events.push({ t: 'sense_turn', idx: i, x: m.x, y: m.y, kind: m.kind, text: talk ? L[(h >>> 8) % L.length] : '', tick });
  }
  return k;
}
