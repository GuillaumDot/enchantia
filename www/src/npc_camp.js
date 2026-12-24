// www/src/npc_camp.js — La vie du camp quand le héros s'arrête (pur, headless ; appelé par npc_wait.stepWaiting chaque minute).
// Ceux qui le suivent restent libres : ils ne l'attendent pas en troupeau, chacun prend sa part, comme une vraie compagnie.
//  - le guetteur (le plus aguerri, armé) se poste face au dehors ; il ne dort pas ; la nuit il voit venir les hostiles à 8 cases,
//    réveille tout le monde et prévient (wait_alert) ;
//  - le cuisinier, s'il y a un feu et de quoi faire un plat dans son sac, cuisine (crafting.cookMeal) et le donne au plus affamé ;
//  - le soigneur, s'il a des bandages, panse le blessé (wounds.bandageWound, +12 PV) ; geste de soin (événement care) ;
//  - les autres se reposent : assis le jour (certains aiguisent leur lame), endormis la nuit (le vrai sommeil, ASLEEP : body.js
//    répare la fatigue) ; réveillés quand le héros repart, quand le guetteur crie, quand le combat commence.
// Rôles revus toutes les 10 minutes (s.wt.wait.role, jamais sauvé). Rien au hasard : hash2D sur la graine.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { cookMeal } from './crafting.js';
import { bandageWound } from './wounds.js';
import { koNow } from './afflict.js';
import { shiftOf, noteShift, WATCH } from './mate_watch.js'; // tours de garde la nuit
import { workOf, stepWork } from './camp_work.js'; // cueillette, pêche, remèdes, cercle de garde

const FL = MATH_CAPS.FLAGS, N = {}, T = {};
export const CAMP = { every: 10, cook: 15, mend: 10, sleep: 40, soon: 12, see: 8, alert: 30, hurt: 0.7, hungry: 150, heal: 12 }; // minutes ; cases ; part de PV
export const CAMP_LINES = { alert: ['Debout ! Quelqu\'un approche.', 'Alerte ! On a de la visite.', 'Réveillez-vous, ils arrivent !'],
  cook: ['Ça sent bon, approchez.', 'Mangez tant que c\'est chaud.'], mend: ['Bouge pas, je te panse.', 'Serre les dents.'], guard: ['Je prends le premier tour de garde.', 'Dormez, je veille.'] };
const MEALS = ['roast', 'stew', 'pie', 'fish', 'jerky', 'bread', 'porridge'];
const inv = (s, i) => (s.ext[i] && s.ext[i].inv) || {};
const armed = (s, i) => { const g = s.ext[i] && s.ext[i].gear; return !!(g && g.weapon && g.weapon !== 'fists'); };
const hurt = (n) => n.hp < n.maxHp * CAMP.hurt || (n.injuryFlags & 32) !== 0;
const canCook = (s, i) => { const v = inv(s, i), need = cookMeal.need; return MEALS.find((m) => need[m] && Object.keys(need[m]).every((k) => (v[k] | 0) >= need[m][k])) || null; };

// Qui fait quoi : { i: 'guard' | 'cook' | 'mend' | 'forage' | 'fish' | 'brew' | 'ward' | 'whet' | 'rest' }. night : la nuit ; fire : un feu brûle ;
// t : minutes de veille (depuis 19 h, ou depuis l'arrêt s'il est plus tard : le premier tour revient au meilleur).
export function campRoles(s, who, night, fire, t) {
  const R = {}; if (!who.length) return R;
  if (who.length >= 2) { let g = night ? shiftOf(s, who, t) : -1, best = -1; if (g < 0) for (const i of who) { const v = getNpc(s, i, N).level * 4 + (armed(s, i) ? 8 : 0); if (v > best) { best = v; g = i; } } R[g] = 'guard'; } // la nuit : chacun son tour (mate_watch.js)
  const free = who.filter((i) => !R[i]), sick = who.concat(s.playerIdx).find((i) => hurt(getNpc(s, i, N)));
  const mender = sick === undefined ? undefined : free.find((i) => i !== sick && (inv(s, i).bandage | 0) > 0); if (mender !== undefined) R[mender] = 'mend';
  const ck = fire ? free.find((i) => !R[i] && canCook(s, i)) : undefined; if (ck !== undefined) R[ck] = 'cook';
  for (const i of free) if (!R[i]) R[i] = workOf(s, i, night) || (!night && armed(s, i) && (hash2D(i, s.day | 0, s.seed | 0) >>> 0) % 3 === 0 ? 'whet' : 'rest'); // son métier d'abord (camp_work.js)
  return R;
}

function wake(s, w, why) { // le camp se lève
  if (wake.beds && (why === 'alert' || why === 'fight')) wake.beds(s, why); // ceux que le héros a envoyés dormir ne se lèvent, eux, que pour ça (mate_bed.js)
  for (const k in w.slept) { const i = +k, n = getNpc(s, i, N); if (n.bitFlags & FL.ASLEEP && !koNow(s, i) && !(s.wt.mate && s.wt.mate.nap && s.wt.mate.nap[i])) setNpc(s, i, { bitFlags: n.bitFlags & ~FL.ASLEEP }); }
  if (why && Object.keys(w.slept).length) s.events.push({ t: 'camp_wake', why, tick: s.tick });
  w.slept = {};
}

function watch(s, w, g) { // le guetteur scrute la nuit : un hostile éveillé à CAMP.see cases
  const n = getNpc(s, g, N);
  for (let i = 0; i < s.npcCount; i++) {
    const o = getNpc(s, i, T); if ((o.bitFlags & (FL.ALIVE | FL.HOSTILE | FL.ASLEEP)) !== (FL.ALIVE | FL.HOSTILE)) continue;
    if (Math.max(Math.abs(o.gridX - n.gridX), Math.abs(o.gridY - n.gridY)) > CAMP.see + (w.ward !== undefined ? WATCH.ward : 0)) continue; // le cercle d'un mage porte plus loin
    w.alertAt = s.tick; wake(s, w, 'alert');
    s.events.push({ t: 'wait_alert', idx: g, foe: i, line: (hash2D(g, s.tick, s.seed | 0) >>> 0) % CAMP_LINES.alert.length, tick: s.tick }); return;
  }
}

function cook(s, w, i, who) {
  const meal = canCook(s, i); if (!meal || !cookMeal(s, i, meal).ok) return;
  let to = -1, worst = CAMP.hungry; for (const j of who.concat(s.playerIdx)) { const h = getNpc(s, j, T).hunger; if (j !== i && h > worst) { worst = h; to = j; } }
  if (to >= 0) { const a = inv(s, i), b = s.ext[to] && (s.ext[to].inv || (s.ext[to].inv = {})); if (b) { a[meal]--; if (!a[meal]) delete a[meal]; b[meal] = (b[meal] | 0) + 1; } }
  s.events.push({ t: 'camp_cook', idx: i, meal, to, tick: s.tick });
}

function mend(s, i, who) {
  const t = who.concat(s.playerIdx).find((j) => j !== i && hurt(getNpc(s, j, T))), v = inv(s, i); if (t === undefined || (v.bandage | 0) < 1) return;
  v.bandage--; if (!v.bandage) delete v.bandage; bandageWound(s, t);
  const n = getNpc(s, t, T); setNpc(s, t, { hp: Math.min(n.maxHp, n.hp + CAMP.heal), injuryFlags: n.injuryFlags & ~32 });
  s.events.push({ t: 'care', a: i, d: t, k: 'heal', tick: s.tick });
}

// Le héros l'a mis debout, ou il a encore à faire (parti au bois, le feu à monter, une plaie à panser : mate_go, mate_fire, mate_heal) : il ne s'endort pas.
const kept = (s, i) => { const M = s.wt && s.wt.mate; return !!M && ((M.woke && M.woke[i] > s.tick) || !!(M.go && M.go[i]) || !!(M.fire && M.fire.by === i) || !!(M.heal && M.heal[i])); };

// Une minute de camp (npc_wait.stepWaiting) : w = s.wt.wait, who = ceux qui suivent, à portée, éveillés ou dormant au camp.
export function stepCamp(s, w, who, night, fire) {
  if (!w.slept) w.slept = {};
  if (!w.role || w.m % CAMP.every === 0 || w.rf !== fire) { w.role = campRoles(s, who, night, fire, Math.min(shiftOf.since(s.minute), w.m | 0)); w.rf = fire; let g = -1; for (const k in w.role) if (w.role[k] === 'guard') g = +k; noteShift(s, w, night ? g : -1); } // revus quand le feu prend ; la relève
  for (const i of who) {
    const r = w.role[i], n = getNpc(s, i, N);
    if (r === 'guard') { if (n.bitFlags & FL.ASLEEP && !koNow(s, i)) setNpc(s, i, { bitFlags: n.bitFlags & ~FL.ASLEEP }); if (night && s.tick - (w.alertAt || -1e9) > CAMP.alert * 10) watch(s, w, i); }
    else if (r === 'cook' && w.m % CAMP.cook === 0) cook(s, w, i, who);
    else if (r === 'mend' && w.m % CAMP.mend === 0) mend(s, i, who);
    else if (r === 'forage' || r === 'fish' || r === 'brew' || r === 'ward') stepWork(s, w, i, r);
    else if (r === 'rest' && night && w.m >= (w.ask ? CAMP.soon : CAMP.sleep) && s.tick - (w.alertAt || -1e9) > CAMP.alert * 10 && !(n.bitFlags & FL.ASLEEP) && !koNow(s, i) && !kept(s, i)) { setNpc(s, i, { bitFlags: n.bitFlags | FL.ASLEEP }); w.slept[i] = 1; }
  }
}
stepCamp.wake = wake; // npc_wait : le héros repart, le combat commence
