// www/src/mate_eye.js — Ce que les compagnons remarquent en route et ce qu'ils se racontent au camp (pur, 0 DOM/Three/aléa).
// Comme les pions de Dragon's Dogma : celui qui voit prévient (le danger tout de suite, le reste de loin en loin), dit ce qu'il sait
// de la bête (« ça chasse en meute »), montre le gibier, ce qui traîne par terre, la ruine et ce qu'on en raconte, le bourg où l'on
// entre ; il voit aussi le héros (tu saignes, tu grelottes, tu tiens à peine debout) et propose de camper quand le soleil baisse
// (Final Fantasy XV). Au camp, les éveillés causent deux par deux (Baldur's Gate 3). Chacun parle à son tour ; une même chose
// n'est redite qu'au bout de 4 h. Événements mate_eye { idx, k, text, o, x, y } et mate_say ; état transitoire mateState(s).eye.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { mates } from './squad.js';
import { mateState, goOf } from './mate_go.js';
import { kitOf } from './mate_care.js';
import { lineOf } from './mate_lines.js';
import { groundOf } from './ground.js';
import { isPredator } from './beast_mood.js';
import { faunaOf, tameKind } from './fauna.js';
import { ruinsNear } from './ruin_past.js';
import { SETTLEMENTS } from './settlement.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, O = {};
export const EYE = Object.freeze({ gap: 50, foe: 12, game: 10, ground: 5, ruin: 14, again: 240, banter: 30, settle: 10, dusk: 19 * 60 }); // minutes ; cases
const cheb = (a, x, y) => Math.max(Math.abs(a.gridX - x), Math.abs(a.gridY - y));
const clock = (s) => (s.day | 0) * 1440 + (s.minute | 0);

function fresh(M, key, now) { // pas redit avant EYE.again minutes
  const E = M.eye; if (E[key] !== undefined && now - E[key] < EYE.again) return false;
  if (Object.keys(E).length > 64) M.eye = {}; M.eye[key] = now; return true;
}

function foeOf(s, p, r, game) { // le plus proche : ce qui menace (bête qui chasse ou qui charge, brigand) ou, si game, gibier paisible ; -1 sinon
  let best = -1, bd = r + 1;
  for (let i = 0; i < s.npcCount; i++) {
    if (i === s.playerIdx) continue;
    const o = getNpc(s, i, O), f = o.bitFlags, e = s.ext[i], d = cheb(o, p.gridX, p.gridY); if (d >= bd || !(f & FL.ALIVE) || f & FL.CARCASS || (e && (e.follow || e.tamed || e.mst !== undefined || tameKind(e)))) continue;
    const F0 = faunaOf(e), bad = f & FL.BEAST ? !!(f & FL.HOSTILE) || isPredator(o, e) || !!(F0 && F0.cry) : o.faction === 2; // une bête sauvage ne porte pas HOSTILE : son espèce dit si elle menace
    if (game ? !bad && f & FL.BEAST && (o.beastVar & 3) === 3 : bad) { bd = d; best = i; }
  }
  return best;
}

function spot(s, M, i, k, key, now, o = {}) { // la remarque, si elle est neuve
  if (!fresh(M, key, now)) return false;
  s.events.push({ t: 'mate_eye', idx: i, k, text: lineOf(s, i, k, o), o: o.o === undefined ? -1 : o.o, x: o.x, y: o.y, tick: s.tick });
  return true;
}

function hero(s, M, i, p, now, list) { // ce qu'il voit sur toi
  if (p.injuryFlags & 32 && !list.some((j) => kitOf(s, j))) return spot(s, M, i, 'hero_bleed', 'hb', now);
  if (p.cold > 150) return spot(s, M, i, 'hero_cold', 'hc', now);
  if (p.fatigue > 200) return spot(s, M, i, 'hero_tired', 'ht', now);
  return p.hunger > 190 && spot(s, M, i, 'hero_hungry', 'hh', now);
}

function around(s, M, i, p, now, moving) { // ce qu'il voit autour
  const w = s.weather | 0, wet = w === 2 || w === 3; if (wet && !M.wet) { M.wet = 1; return spot(s, M, i, 'rain', 'rain' + now, now); } if (!wet) M.wet = 0;
  if (moving && s.minute >= EYE.dusk && s.minute < EYE.dusk + 40 && spot(s, M, i, 'dusk', 'dusk' + s.day, now)) return true;
  const t = SETTLEMENTS.find((q) => Math.hypot(q.x - p.gridX, q.y - p.gridY) <= q.r), id = t ? t.id : -1;
  if (id !== M.town) { const was = M.town; M.town = id; if (t && was !== undefined) return spot(s, M, i, 'town', 't' + id, now, { n: t.name, x: t.x, y: t.y }); }
  const r = ruinsNear(s.seed | 0, p.gridX, p.gridY, EYE.ruin)[0]; if (r && spot(s, M, i, 'ruin', 'r' + r.id, now, { n: r.name, w: r.was.charAt(0).toLowerCase() + r.was.slice(1) + '.', x: r.x, y: r.y })) return true;
  const g = foeOf(s, p, EYE.game, true); if (g >= 0) { const o = getNpc(s, g, O); if (spot(s, M, i, 'game', 'g' + g, now, { b: 3, sp: (s.ext[g] || {}).kind, o: g, x: o.gridX, y: o.gridY })) return true; }
  for (const q of groundOf(s).values()) if (!q.taken && cheb(p, q.x, q.y) <= EYE.ground && spot(s, M, i, 'ground', 'p' + q.x + ',' + q.y, now, { x: q.x, y: q.y })) return true;
  return false;
}

function banter(s, M, list, now) { // au camp, deux éveillés causent
  const w = s.wt && s.wt.wait; if (!w || w.m < 20 || list.length < 2 || now - (M.chat || -1e9) < EYE.banter || (w.camp && s.tick - w.camp.t < EYE.settle * 10)) return false; // le camp à peine monté : on s'installe d'abord
  M.chat = now; const a = list[now % list.length], b = list[(now + 1) % list.length], L = lineOf.banter(s, a + now);
  s.events.push({ t: 'mate_say', idx: a, to: b, k: 'banter', text: L[0], tick: s.tick }, { t: 'mate_say', idx: b, to: a, k: 'banter', text: L[1], late: 2.6, tick: s.tick });
  return true;
}

// Une minute de jeu (sim_core.simTick, clk). Rend vrai si quelqu'un a parlé.
export function stepMateEye(s, clk) {
  if (!clk || s.combat || s.playerIdx < 0) return false;
  const list = mates(s).filter((i) => !(getNpc(s, i, N).bitFlags & (FL.ASLEEP | FL.BEAST)) && !goOf(s, i)); if (!list.length) return false;
  const M = mateState(s), now = clock(s), p = getNpc(s, s.playerIdx, P), i = list[now % list.length], w = s.wt && s.wt.wait, moving = !w || w.m < 8;
  const f = foeOf(s, p, EYE.foe, false); // le danger : tout de suite
  if (f >= 0) { const o = getNpc(s, f, O), e = s.ext[f], key = e && e.grp !== undefined ? 'h' + e.grp : 'f' + f; if (spot(s, M, i, o.bitFlags & FL.BEAST ? 'beast' : 'bandit', key, now, { b: e && e.boss ? 4 : o.beastVar & 3, sp: e && e.kind, o: f, x: o.gridX, y: o.gridY })) return true; }
  if (now < (M.eyeT | 0)) return banter(s, M, list, now);
  if (hero(s, M, i, p, now, list) || around(s, M, i, p, now, moving)) { M.eyeT = now + EYE.gap; return true; }
  return banter(s, M, list, now);
}
