// www/src/mate_watch.js — La veille (pur, 0 DOM/Three/aléa). Au camp, la nuit se partage en tours de garde (relève toutes les 2 h
// à partir de 19 h, le plus aguerri et armé d'abord) : le guetteur dort aussi, à son tour, et passe la main d'un mot (camp_shift).
// Quand le héros dort (rest.sleepFor), un compagnon reste éveillé pour lui : seul, il veille les trois premières heures ; à plusieurs,
// ils se relaient toute la nuit. Il voit venir l'hostile à 8 cases (11 dans le cercle d'un mage) et réveille tout le monde ; au matin,
// il dit comment s'est passée la nuit. Branché par installWatch (sim_core.installSim) dans s.handlers.ward, que rest.js lit sans import.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { mates } from './squad.js';
import { koNow } from './afflict.js';
import { lineOf } from './mate_lines.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, O = {};
export const WATCH = Object.freeze({ shift: 120, start: 19 * 60, alone: 180, see: 8, ward: 3, spent: 190 }); // minutes ; minutes ; minutes ; cases ; cases de plus ; fatigue de qui ne tiendrait pas la veille
const armed = (s, i) => { const g = s.ext[i] && s.ext[i].gear; return !!(g && g.weapon && g.weapon !== 'fists'); };
const sinceDusk = (m) => (((m - WATCH.start) % 1440) + 1440) % 1440;

// Ceux qui peuvent veiller (humains, debout), du plus sûr au moins sûr : rang, arme.
export function watchers(s, who) {
  const L = who.filter((i) => { const n = getNpc(s, i, N); return n.bitFlags & FL.ALIVE && !(n.bitFlags & FL.BEAST) && !koNow(s, i); });
  const f = s.wt && s.wt.wait && s.wt.wait.first, z = s.wt && s.wt.mate && s.wt.mate.nap, v = (i) => (i === f ? 1e4 : 0) - (z && z[i] ? 1e3 : 0) - (getNpc(s, i, N).fatigue >= WATCH.spent ? 60 : 0) + getNpc(s, i, N).level * 4 + (armed(s, i) ? 8 : 0) - i * 1e-3; // « je prends le premier tour » (mate_serve.js) ; celui qu'on a envoyé dormir (mate_bed.js), puis les épuisés, passent en dernier
  return L.sort((a, b) => v(b) - v(a));
}

// Qui veille t minutes après le début de la veille (au camp : depuis 19 h) : les tours se suivent dans l'ordre des veilleurs ;
// seul, il ne tient que WATCH.alone minutes. -1 : personne.
export function shiftOf(s, who, t = sinceDusk(s.minute)) {
  const L = watchers(s, who); if (!L.length || (L.length === 1 && t >= WATCH.alone)) return -1;
  return L[Math.floor(t / WATCH.shift) % L.length];
}
shiftOf.since = sinceDusk;

// Un hostile éveillé à r cases de (x, y) : son indice, ou -1.
export function foeNear(s, x, y, r) {
  for (let i = 0; i < s.npcCount; i++) {
    const o = getNpc(s, i, O); if ((o.bitFlags & (FL.ALIVE | FL.HOSTILE | FL.ASLEEP)) !== (FL.ALIVE | FL.HOSTILE)) continue;
    if (Math.max(Math.abs(o.gridX - x), Math.abs(o.gridY - y)) <= r) return i;
  }
  return -1;
}

// La relève au camp (npc_camp.stepCamp, quand les rôles sont revus) : l'ancien guetteur passe la main et va dormir.
export function noteShift(s, w, g) {
  const was = w.g === undefined ? -1 : w.g; w.g = g;
  if (was < 0 || g < 0 || was === g) return false;
  if (w.slept) delete w.slept[g];
  s.events.push({ t: 'camp_shift', idx: was, to: g, text: lineOf(s, was, 'shift'), tick: s.tick });
  return true;
}

// Le sommeil du héros (rest.sleepFor) : qui dort, qui veille, ce qui réveille, et le mot du matin.
const W = { on: -1, foe: -1, see: WATCH.see, t0: 0 };
const clock = (s) => (s.day | 0) * 1440 + (s.minute | 0);
function flag(s, i, on) { if (i < 0) return; const f = getNpc(s, i, N).bitFlags; if (f & FL.ALIVE) setNpc(s, i, { bitFlags: on ? f | FL.ASLEEP : f & ~FL.ASLEEP }); }
export const WARD = {
  tuck: null, // posé par mate_order : ceux qui saignent sont pansés avant de fermer l'œil (mate_heal.dress.all)
  who(s, list) { // la liste des dormeurs, sans le veilleur de cette heure
    if (WARD.tuck) WARD.tuck(s, list);
    const m = mates(s); W.t0 = clock(s); W.on = shiftOf(s, m, 0); W.foe = -1; W.see = WATCH.see + (s.wt && s.wt.wait && s.wt.wait.ward ? WATCH.ward : 0);
    if (W.on >= 0) s.events.push({ t: 'mate_say', idx: W.on, k: 'watch', text: lineOf(s, W.on, 'watch'), tick: s.tick });
    return list.filter((i) => i !== W.on);
  },
  wake(s) { // chaque heure du sommeil : la relève, puis le guet
    const on = shiftOf(s, mates(s), clock(s) - W.t0); if (on !== W.on) { flag(s, W.on, true); flag(s, on, false); W.on = on; }
    if (W.on < 0) return '';
    const p = getNpc(s, s.playerIdx, P), f = foeNear(s, p.gridX, p.gridY, W.see); if (f < 0) return '';
    W.foe = f; return 'alert';
  },
  done(s, r) { // au réveil : tout le monde debout, et le veilleur raconte
    for (const i of mates(s)) flag(s, i, false);
    const g = W.on >= 0 ? W.on : -1; if (g < 0) return;
    if (r.woke === 'alert') s.events.push({ t: 'wait_alert', idx: g, foe: W.foe, line: 0, tick: s.tick });
    s.events.push({ t: 'mate_say', idx: g, k: r.woke === 'alert' ? 'night_alert' : 'night_calm', text: lineOf(s, g, r.woke === 'alert' ? 'night_alert' : 'night_calm'), tick: s.tick });
    W.on = -1;
  }
};
export function installWatch(s) { if (s.handlers) s.handlers.ward = WARD; return s; }
