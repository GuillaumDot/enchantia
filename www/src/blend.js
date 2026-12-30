// www/src/blend.js — Se fondre dans la foule (pur : ni rendu, ni aléa). Au milieu des gens, debout, au pas, les mains vides, on ne remarque
// personne : la foule vaut un couvert, pour le héros comme pour le voleur ou l'assassin. Courir, tirer une lame, s'accroupir en pleine rue
// ou porter le sang d'un autre l'annule ; qui agace tout le monde n'en a que la moitié. Se branche sur perceive.stealthOf (blendOf ajouté à la discrétion).
//   blendOf(s, i) → 0 .. 2.5     blendOf.crowd(s, i) → combien l'entourent
// Événement : { t: 'blend', idx: héros, on } quand le héros recherché ou suivi disparaît parmi les gens, ou en ressort. Transitoire : s.wt.bln.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { transientOf } from './climate.js';
import { stealthOf } from './perceive.js';
import { roomAt } from './interiors.js';
import { wieldWhy } from './wield.js';
import { annoyedAt } from './jostle.js';
import { looksOf } from './wound_seen.js';

const FL = MATH_CAPS.FLAGS, N = {}, B = {}, V = {}, OUT = FL.BEAST | FL.HOSTILE | FL.FLEE | FL.COMBAT | FL.PRISON | FL.GHOST;
export const BLEND = Object.freeze({ r: 2, few: 3, some: 5, many: 8, keep: 8, dash: 6 });
const st = (s) => { const w = transientOf(s); return w.bln || (w.bln = { at: new Map(), on: 0, x: 0, y: 0, t: 0, gap: 99 }); };

function crowdOf(s, i, x, y) {
  let k = 0; const out = !roomAt(x, y); for (let j = 0; j < s.npcCount; j++) { if (j === i) continue; const q = getNpc(s, j, B); if (Math.abs(q.gridX - x) > BLEND.r || Math.abs(q.gridY - y) > BLEND.r || !(q.bitFlags & FL.ALIVE) || q.bitFlags & OUT) continue; const e = s.ext[j], r = s.rt && s.rt[j]; if (out && r && r.in) continue; if (e && e.follow && i === s.playerIdx) continue; k++; }
  return k;
}
export function blendOf(s, i) {
  if (s.combat) return 0; const T = st(s), c = T.at.get(i), n = getNpc(s, i, N), x = n.gridX, y = n.gridY; if (c && s.tick - c.t < BLEND.keep && c.x === x && c.y === y) return c.v;
  let v = 0; const f = n.bitFlags, k = f & (FL.BEAST | FL.GHOST) || !(f & FL.ALIVE) ? 0 : crowdOf(s, i, x, y);
  if (k >= BLEND.few) {
    const w = wieldWhy(s, i), L = looksOf(s, i, n, V), run = f & FL.FLEE || (i === s.playerIdx && T.gap <= BLEND.dash && s.tick - T.t < 10), q = annoyedAt(s, i); v = k >= BLEND.many ? 2.5 : k >= BLEND.some ? 2 : 1;
    if (w === 'own' || w === 'threat' || run || L.other || (n.posture | 0) % 3 > 0) v = 0; // qui s'accroupit se cache autrement : la foule ne l'aide pas
    if (q && v > 0) v *= 0.5;
  }
  T.at.set(i, { v, t: s.tick, x, y }); if (T.at.size > 400) T.at.clear(); return v;
}
blendOf.crowd = (s, i) => { const n = getNpc(s, i, N); return crowdOf(s, i, n.gridX, n.gridY); };
stealthOf.press = blendOf;

// Chaque seconde : le héros que l'on cherche apprend qu'il s'est perdu dans la foule, ou qu'il en ressort.
export function stepBlend(s) {
  const T = st(s), n = getNpc(s, s.playerIdx, N); if (n.gridX !== T.x || n.gridY !== T.y) { T.gap = s.tick - T.t; T.x = n.gridX; T.y = n.gridY; T.t = s.tick; }
  if (s.tick % 10 || s.combat) return 0; const sought = n.bountyOrDebt > 0 || Object.keys(s.th || {}).some((k) => s.th[k] && s.th[k].st > 0), on = sought && blendOf(s, s.playerIdx) >= 1 ? 1 : 0;
  if (on !== T.on) { T.on = on; if (sought || !on) s.events.push({ t: 'blend', idx: s.playerIdx, on, tick: s.tick }); }
  return on;
}
