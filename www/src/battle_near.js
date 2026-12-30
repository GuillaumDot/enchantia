// www/src/battle_near.js — La bataille sous les yeux du héros (pur) : chacun va à un ennemi et se bat pour de bon (npc_react.fight), huit duels à la fois, les
// autres serrent les rangs derrière. Un ennemi peut venir sur le héros s'il porte les armes d'un camp : le Souffle s'ouvre alors, et la mêlée autour attend.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { stepReactions } from './npc_react.js';
import { solidAt } from './collide.js';
import { mightOf, living } from './zone_ledger.js';
import { menOf, able, heroIn, banners } from './ost.js';
import { stride, wtO } from './ost_march.js';
import { battle, hurt } from './battle.js';

const FL = MATH_CAPS.FLAGS, A = {}, B = {}, P = {};
export const DUEL = Object.freeze({ max: 8, two: 2, hero: 9, wait: 60, t: 300, round: 60 }); // duels à la fois ; assaillants par homme ; cases où un ennemi remarque le héros ; pas de répit entre deux ; pas pour contourner un mur
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));

// D'une minute à l'autre, l'homme i ne s'est pas rapproché de celui qu'il veut : un mur, une haie les sépare.
function walled(s, i, o) { const d = cheb(getNpc(s, i, A), getNpc(s, o.tg, B)), was = o.wd; o.wd = d; return d > 1 && was !== undefined && d >= was; }
export function pairUp(s, a, b) {
  const R = s.react || (s.react = {}), LA = menOf(s, a), LB = menOf(s, b), on = new Map(), W = wtO(s), way = W.way || (W.way = new Map()); let k = 0; if (s.combat) return 0;
  for (const i of [...LA, ...LB]) { const o = R[i]; if (o && o.act === 'engage' && o.war && walled(s, i, o)) { delete R[i]; way.set(i, s.tick + DUEL.round); } if (R[i] && o.act === 'engage' && o.war) { k++; on.set(o.tg, (on.get(o.tg) | 0) + 1); on.set(i, (on.get(i) | 0) + 1); } else if (R[i] && o.act !== 'engage') delete R[i]; }
  const h = s.playerIdx, side = heroIn(s, a) ? LB : heroIn(s, b) ? LA : null;
  if (side && getNpc(s, h, P).bitFlags & 1 && !(s.wt.ost.hq > s.tick)) { let best = -1, bd = DUEL.hero + 1; for (const j of side) { const d = cheb(getNpc(s, j, A), P); if (d < bd && !on.get(j)) { bd = d; best = j; } } if (best >= 0) { R[best] = { act: 'engage', tg: h, war: 1, hunt: 1, nq: 1, t: s.tick + DUEL.t }; on.set(best, 1); s.wt.ost.hq = s.tick + DUEL.wait; k++; } }
  const go = (L, F) => { for (const i of L) { if (on.get(i)) continue; const n = getNpc(s, i, A); let best = -1, bd = 1e9; for (const j of F) { const c = on.get(j) | 0; if (c >= DUEL.two) continue; const d = cheb(getNpc(s, j, B), n) + c * 4; if (d < bd) { bd = d; best = j; } }
    if (best >= 0 && way.get(i) > s.tick) { const q = getNpc(s, best, B); stride(s, i, q.gridX, q.gridY); continue; } // un mur entre eux : il fait le tour par la brèche
    if (best >= 0 && k < DUEL.max && bd < 24) { R[i] = { act: 'engage', tg: best, war: 1, hunt: 1, nq: 1, t: s.tick + DUEL.t }; on.set(i, 1); on.set(best, (on.get(best) | 0) + 1); k++; }
    else if (best >= 0 && bd > 4) { const q = getNpc(s, best, B), x = Math.round((n.gridX + q.gridX) / 2), y = Math.round((n.gridY + q.gridY) / 2); if (!solidAt(s, x, y)) stride(s, i, x, y); } } };
  if (s.minute & 1) { go(LA, LB); go(LB, LA); } else { go(LB, LA); go(LA, LB); } return k;
}
// Un coup de guerre : l'arme, l'armure et le métier comptent ; sous le tiers de sa vie, l'homme tombe (battle.fell) au lieu de demander grâce.
export function blow(s, a, d, dmg) {
  if (!able(s, d)) return true; const k = Math.max(0.6, Math.min(1.6, mightOf(s, a) / Math.max(8, mightOf(s, d)))); return hurt(s, d, Math.max(1, Math.round(dmg * k + (hash2D(a, s.tick, s.seed) >>> 0) % 3)), a);
}
export function installDuels() { battle.duel = pairUp; stepReactions.blow = blow; }
// Ceux que le héros ou les siens ont mis à terre dans le Souffle (battle.fell ne les a pas comptés) pèsent sur le moral de leur ost.
export function heroBlows(s, o) {
  const W = wtO(s), was = W.up.get(o.id); if (!o.bt && !was && !heroSide(s)) return 0; let k = 0; if (was) for (const i of was) if (!able(s, i)) { k++; o.mo = Math.max(0, Math.round((o.mo - 45 / Math.max(3, o.n)) * 10) / 10); if (s.ext[i] && !living(s, i)) o.ld = (o.ld | 0) + 1; }
  if (heroSide(s)) W.up.set(o.id, new Set(menOf(s, o))); else W.up.delete(o.id); return k;
}
const heroSide = (s) => s.playerIdx >= 0 && !!s.ext[s.playerIdx] && s.ext[s.playerIdx].ost !== undefined;
// Hors bataille : l'homme d'ost qui voit passer l'ennemi armé qu'est devenu le héros court sur lui.
export function spot(s, o) {
  const h = s.playerIdx; if (!heroSide(s) || s.combat || W0(s) > s.tick || o.rt || banners(s, h, o.m[0] ?? -1) <= 0) return false; const p = getNpc(s, h, P); if (!(p.bitFlags & 1)) return false; let best = -1, bd = DUEL.hero + 1;
  for (const i of menOf(s, o)) { const n = getNpc(s, i, A), d = cheb(n, p); if (d < bd && !(n.bitFlags & FL.ASLEEP)) { bd = d; best = i; } } if (best < 0) return false; const R = s.react || (s.react = {}); R[best] = { act: 'engage', tg: h, war: 1, hunt: 1, nq: 1, t: s.tick + DUEL.t }; wtO(s).hq = s.tick + DUEL.wait; return true;
}
const W0 = (s) => wtO(s).hq || 0;
