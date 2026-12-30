// www/src/sf_ground.js — Le Souffle, 15 : le héros à terre (pur, 0 DOM/Three ; s.rng seulement). Tomber n'est plus mourir : tant qu'un des
// siens tient debout, on peut le relever ; seul, il lui reste deux souffles pour jouer son sort. Quatre réponses, au ras du sol :
//   gfeign  Faire le mort : l'ours et le sanglier s'en vont, l'homme ne prend que la bourse ; la meute et la goule, elles, sentent la vie
//   gcrawl  Ramper : une case de plus loin d'eux à chaque souffle ; hors de vue, on l'oublie
//   gbeg    Implorer : pèse sur la grâce (surrender.mercyOf), use la fierté
//   gkick   Ruer : une fois par combat, tout ce qui reste ; réussi il se relève, manqué c'est fini
// État : cb.hf = { n souffles à terre, feign, beg, crawl, kick } (lu par defeat.js) ; cb.hfo : son sort est joué, le combat peut finir.
//   heroDown(s)   groundPlay(s, i, a) (sf_core.advance)   groundClose(s) (sf_core.closeBreath)   groundMind(s) (combats joués d'un trait)
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { isDown, fall, stun } from './combat_body.js';
import { foes, stillFighting } from './relations.js';
import { occupied } from './npc_path.js';
import { faunaOf } from './fauna.js';
import { elanOf, addElan } from './sf_mods.js';

const FL = MATH_CAPS.FLAGS, A = {}, B = {}, D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
export const GROUND = Object.freeze({ gfeign: 1, gcrawl: 1, gbeg: 1, gkick: 1 });
export const GR = Object.freeze({ breaths: 2, lost: 5, over: 0.9, up: 0.16, kick: 0.34, fit: 0.24, elan: 0.05, beat: 0.55, buy: { man: 0.55, bear: 0.85, boar: 0.8, wolf: 0.3, ghoul: 0, stag: 0.9 } }); // souffles seul à terre ; cases où l'on perd sa trace ; coup qui ne pardonne pas (part des PV) ; PV en se relevant ; ruer : chance, part du corps, par cran d'élan ; qui se laisse prendre au mort
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
export const heroDown = (s) => s.playerIdx >= 0 && isDown(s, s.playerIdx) && !(s.combat.hfo);
const stateOf = (cb) => cb.hf || (cb.hf = { n: 0, feign: 0, beg: 0, crawl: 0, kick: 0 });

// Ceux d'en face encore debout et conscients, le plus proche d'abord : [indice, cases].
export function victors(s, cb = s.combat) {
  const me = s.playerIdx, p = Object.assign({}, getNpc(s, me, A)), L = []; if (!cb) return L;
  for (let k = 0; k < cb.n; k++) { const i = cb.slots[k], n = getNpc(s, i, B); if (i !== me && n.bitFlags & FL.ALIVE && !(n.bitFlags & FL.FLEE) && foes(s, me, i) && !stillFighting.quit(cb, i)) L.push([i, cheb(n, p)]); }
  return L.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}
export const kindOfFoe = (s, i) => { const n = getNpc(s, i, B), f = n.bitFlags & FL.BEAST ? faunaOf(s.ext[i]) : null, k = f && s.ext[i].kind; return !(n.bitFlags & FL.BEAST) ? 'man' : k === 'ghoul' || k === 'vampire' ? 'ghoul' : ['wolf', 'boar', 'bear', 'stag'][n.beastVar & 3]; };

export function groundPlay(s, i, a) {
  const cb = s.combat, H = stateOf(cb), V = victors(s, cb), k = a.k; let ok = 0; a.did = 1;
  if (k === 'gfeign') { const w = V.length ? GR.buy[kindOfFoe(s, V[0][0])] ?? 0.4 : 1; ok = s.rng() < w + (s.minute < 330 || s.minute >= 1260 ? 0.15 : 0) - (H.feign < 0 ? 0.4 : 0) ? 1 : 0; H.feign = ok || -1; }
  else if (k === 'gcrawl') {
    const p = Object.assign({}, getNpc(s, i, A)); let best = null, bd = 0;
    for (const [dx, dy] of D8) { const x = p.gridX + dx, y = p.gridY + dy; if ((s.blocked && s.blocked(x, y, i)) || occupied(s, x, y, i)) continue; let d = 0; for (const [j, dj] of V) { const n = getNpc(s, j, B); d += (Math.max(Math.abs(n.gridX - x), Math.abs(n.gridY - y)) - dj) / (1 + dj) + Math.hypot(n.gridX - x, n.gridY - y) * 0.02; } if (!best || d > bd) { bd = d; best = [x, y]; } }
    if (best) { setNpc(s, i, { gridX: best[0], gridY: best[1] }); H.crawl++; ok = 1; }
  } else if (k === 'gbeg') { H.beg++; ok = 1; if (V.length) addElan(s, V[0][0], 1, 'supplique'); }
  else if (k === 'gkick' && !H.kick) {
    const n = getNpc(s, i, A), p = GR.kick + (n.bodyFitness | 0) / 255 * GR.fit + elanOf(s, i) * GR.elan - (n.injuryFlags & 32 ? 0.08 : 0); H.kick = 1; ok = s.rng() < p ? 1 : 0;
    if (ok) { delete cb.down[i]; fall.rise(s, i, GR.up, i); if (V.length && V[0][1] <= 1) stun(s, V[0][0], 3); addElan(s, i, 2, 'relevé'); H.n = 0; } else H.done = 1;
  }
  s.events.push({ t: 'sf_ground', idx: i, k, ok, by: V.length ? V[0][0] : -1, tick: s.tick }); return ok;
}

// Fin d'un souffle : son sort est-il joué ? (seul à terre, deux souffles passés ; hors de vue ; rué en vain). true : le combat s'arrête là.
export function groundClose(s) {
  const cb = s.combat; if (!cb || !heroDown(s)) return false; const H = stateOf(cb), V = victors(s, cb), alone = !fall.mate(s, cb, s.playerIdx); H.n++;
  if (!alone && cb.down[s.playerIdx] < 2) cb.down[s.playerIdx] = 2; // un des siens se bat encore : il tient bon jusqu'au bout
  if (!V.length || (alone && (H.n > GR.breaths || H.done || (H.crawl && V[0][1] >= GR.lost)))) { cb.hfo = 1; return true; } if (alone) cb.down[s.playerIdx] = 3; return false;
}
export function groundMind(s) { // ce qu'il ferait de lui-même
  const cb = s.combat, H = stateOf(cb), V = victors(s, cb), k = V.length ? kindOfFoe(s, V[0][0]) : 'man', t = V.length ? V[0][0] : -1;
  return { k: !H.kick && (k === 'ghoul' || k === 'wolf' || elanOf(s, s.playerIdx) > 1) ? 'gkick' : !H.feign && GR.buy[k] > 0.5 ? 'gfeign' : H.beg < 1 && k === 'man' ? 'gbeg' : 'gcrawl', t, via: '' };
}

stillFighting.lain = (s, cb) => !!(cb.br && cb.down && cb.down[s.playerIdx] > 0 && !cb.hfo); // à terre, il se bat encore (relations.js)
fall.hero = (s, by, t, dmg) => { const cb = s.combat; return !!(s.settings && s.settings.souffle && cb && cb.br && !cb.hfo && dmg < getNpc(s, t, A).maxHp * GR.over); }; // combat_body.fall : il tombe, il ne meurt pas encore
