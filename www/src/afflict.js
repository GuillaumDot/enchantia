// www/src/afflict.js — Assommé, endormi, empoisonné (pur : ni rendu, ni page, ni aléa). Les mêmes règles pour le héros et pour tous :
//  - assommé (coup contondant à la tête, combat_blow.js) ou endormi (lame enduite de somnifère) : il tombe, ne compte plus dans le
//    combat, son tour passe ; il revient à lui après quelques tours, sinon après la bataille, au bout d'un temps de jeu. Le héros
//    assommé quand les siens ont perdu reprend connaissance plus tard, détroussé si ses vainqueurs étaient des hommes ;
//  - empoisonné (lame enduite de venin, potion de belladone) : le sang charge (la main tremble, combat.js lit intox), une perte de
//    PV régulière, puis le poison s'éteint ; celui qui l'a versé porte la mort s'il tue. Une bile d'ours purge (alchemy.js).
// État durable dans ext : poison (0-200), psb (qui l'a versé), ko (tick du réveil), kk (1 : sommeil de drogue), coat [genre, coups, force].
// En combat : s.combat.ko[idx] = tour du réveil. Lu par combat.endTurn (tour sauté), relations.stillFighting et fight_ai (hors jeu).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { harm } from './combat_body.js';
import { passTime } from './rest.js';
import { ALCHEMY_MATRIX } from './data_gear.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {};
export const AFF = Object.freeze({ koMin: 25, koRounds: 3, sleepMin: 90, sleepRounds: 5, poisonMax: 200, decay: 2, turnDecay: 12, ill: 40, bad: 120, every: 5, sopAt: 100, coatN: 3, near: 4, calm: 3000 });
const xt = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });

// Hors de combat à cet instant (assommé, endormi) ? En combat : jusqu'au tour noté ; ailleurs : jusqu'au tick noté.
export function koNow(s, i) {
  const cb = s.combat; if (cb && cb.ko && cb.ko[i] > cb.round) return true;
  const e = s.ext[i]; return !!(e && e.ko > s.tick);
}

// Il tombe sans connaissance. kind : 0 coup, 1 drogue. by : qui l'a mis là (-1 personne).
export function knockOut(s, t, by = -1, kind = 0) {
  const n = getNpc(s, t, N); if (!(n.bitFlags & FL.ALIVE)) return false;
  const e = xt(s, t), beast = !!(n.bitFlags & FL.BEAST), mins = (kind ? AFF.sleepMin : AFF.koMin) * (beast ? 0.5 : 1);
  e.ko = Math.max(e.ko | 0, s.tick + Math.round(mins * 10)); if (kind) e.kk = 1; else delete e.kk;
  const cb = s.combat; if (cb) (cb.ko || (cb.ko = {}))[t] = cb.round + (kind ? AFF.sleepRounds : AFF.koRounds) + 1;
  setNpc(s, t, { bitFlags: n.bitFlags | FL.ASLEEP, actionAnim: 3 });
  s.events.push({ t: 'ko', idx: t, by, k: kind ? 'sleep' : 'blow', tick: s.tick });
  return true;
}

function wake(s, t, how) {
  const e = s.ext[t], n = getNpc(s, t, N); if (e) { delete e.ko; delete e.kk; }
  if (s.combat && s.combat.ko) delete s.combat.ko[t];
  if (n.bitFlags & FL.ALIVE) { setNpc(s, t, { bitFlags: n.bitFlags & ~FL.ASLEEP }); s.events.push({ t: 'ko_wake', idx: t, how, tick: s.tick }); }
}

// combat.endTurn : son tour passe-t-il ? Revenu à lui (le tour du réveil est atteint) : il se relève et joue.
export function koSkip(s, cb, i) {
  const r = cb.ko && cb.ko[i]; if (!r) return false;
  if (r > cb.round) return true;
  wake(s, i, 'fight'); return false;
}

// Une dose (poison ou somnifère) entre dans le sang de t. pow : force de la préparation.
export function dose(s, t, kind, pow, by = -1) {
  const n = getNpc(s, t, N); if (!(n.bitFlags & FL.ALIVE) || !(pow > 0)) return false;
  const e = xt(s, t);
  if (kind === 'sleep') { e.sop = Math.min(255, (e.sop | 0) + pow * 2); if (e.sop >= AFF.sopAt) { delete e.sop; knockOut(s, t, by, 1); } return true; }
  e.poison = Math.min(AFF.poisonMax, (e.poison | 0) + pow * 4); e.psb = by;
  setNpc(s, t, { intox: Math.min(255, n.intox + (pow >> 1)) });
  s.events.push({ t: 'poisoned', idx: t, by, pow, tick: s.tick });
  return true;
}

// Enduire sa lame d'une potion de belladone (poison) ou de mandragore (somnifère) : trois coups qui saignent la portent.
export function coatWith(s, i, key) {
  const p = ALCHEMY_MATRIX[String(key).slice(7)]; if (!p || (p.effect !== 'poison' && p.effect !== 'sleep')) return { ok: false, reason: 'not_coat' };
  const e = xt(s, i), inv = e.inv || (e.inv = {}); if (!((inv[key] | 0) > 0)) return { ok: false, reason: 'missing' };
  if (!--inv[key]) delete inv[key];
  e.coat = [p.effect === 'poison' ? 1 : 2, AFF.coatN, p.power];
  s.events.push({ t: 'coat', idx: i, k: p.effect, tick: s.tick });
  return { ok: true, key, coat: p.effect };
}
// Avant de frapper (fight_ai.fightPlan) : celui qui porte une fiole de venin ou de somnifère en enduit sa lame, comme le héros.
export function armUp(s, i) {
  const e = s.ext[i]; if (!e || e.coat || !e.inv) return '';
  for (const k in e.inv) if (/^potion_(nightshade|mandrake)_/.test(k) && e.inv[k] > 0) { const r = coatWith(s, i, k); return r.ok ? r.coat : ''; }
  return '';
}
export const coatOf = (s, i) => { const c = s.ext[i] && s.ext[i].coat; return c && c[1] > 0 ? { k: c[0] === 1 ? 'poison' : 'sleep', n: c[1], pow: c[2] } : null; };

// Coup au but qui a fait couler le sang : l'enduit passe dans la plaie (combat_blow.js). Retourne le genre versé, ou ''.
export function coatHit(s, a, t) {
  const e = s.ext[a], c = e && e.coat; if (!c || !(c[1] > 0)) return '';
  if (!--c[1]) delete e.coat;
  const k = c[0] === 1 ? 'poison' : 'sleep'; dose(s, t, k, c[2], a); return k;
}

function poisonTick(s, i, e, per) { // le poison ronge puis s'éteint
  const p = e.poison | 0; e.poison = Math.max(0, p - per); if (!e.poison) { delete e.poison; delete e.psb; }
  if (p >= AFF.ill) harm(s, -1, i, p >= AFF.bad ? 2 : 1, 'poison', e.psb ?? -1);
}

// Début du tour d'un combattant (combat_env.turnEnv) : le poison mord à chaque tour.
export function afflictTurn(s, cb, i) { const e = s.ext[i]; if (e && e.poison > 0) poisonTick(s, i, e, AFF.turnDecay); }

function heroOut(s, i, e) { // le héros assommé après la bataille : le temps passe, ses vainqueurs le détroussent
  const n = getNpc(s, i, N), x = n.gridX, y = n.gridY, mins = Math.max(1, Math.ceil((e.ko - s.tick) / 10));
  let robbed = 0;
  for (let j = 0; j < s.npcCount && !robbed; j++) {
    if (j === i) continue; const m = getNpc(s, j, O), f = m.bitFlags;
    if (!(f & FL.ALIVE) || f & (FL.BEAST | FL.ASLEEP) || !(f & FL.HOSTILE) || Math.max(Math.abs(m.gridX - x), Math.abs(m.gridY - y)) > AFF.near) continue;
    robbed = Math.floor((n.copper | 0) / 2); if (robbed) setNpc(s, j, { copper: (m.copper | 0) + robbed });
    xt(s, j).calm = s.tick + AFF.calm; robbed = robbed || -1; // butin pris, ils s'en vont
  }
  if (robbed > 0) setNpc(s, i, { copper: (n.copper | 0) - robbed });
  const r = passTime(s, mins, { asleep: [i] });
  wake(s, i, 'time'); s.graceT = s.tick + 30;
  s.events.push({ t: 'body', idx: i, k: 'woke', why: 'ko', robbed: Math.max(0, robbed), mins: r.mins, tick: s.tick });
}

// Chaque minute (sim_core.simTick, clk) : poisons, sommeils et évanouissements de tous ceux qui en portent un.
export function stepAfflict(s, clk) {
  if (!clk || !s.ext) return 0;
  let k = 0; const per = s.minute % AFF.every === 0;
  for (let i = 0; i < s.ext.length; i++) {
    const e = s.ext[i]; if (!e || (!e.poison && !e.ko && !e.sop)) continue;
    const n = getNpc(s, i, N); k++;
    if (!(n.bitFlags & FL.ALIVE)) { delete e.poison; delete e.ko; delete e.kk; delete e.sop; continue; }
    if (e.sop && per) { e.sop = Math.max(0, e.sop - 6); if (!e.sop) delete e.sop; }
    if (e.poison && per && !(n.bitFlags & FL.COMBAT)) poisonTick(s, i, e, AFF.decay * AFF.every); // toutes les 5 minutes
    if (!e.ko || (n.bitFlags & FL.COMBAT && s.combat)) continue;
    if (e.ko <= s.tick) wake(s, i, 'time');
    else if (i === s.playerIdx && !s.combat) heroOut(s, i, e);
    else if (!(n.bitFlags & FL.ASLEEP)) setNpc(s, i, { bitFlags: n.bitFlags | FL.ASLEEP }); // rien ne le réveille avant l'heure
  }
  return k;
}
