// www/src/habits.js — Les habitudes de chacun (pur, 0 DOM/Three/aléa) : qui va boire à la taverne de son bourg, quels soirs, de quelle
// heure à quelle heure. Rien n'est tiré au sort : l'entité et son tempérament décident (le sanguin, le taciturne, le jovial y sont presque
// tous les soirs, le pieux et l'économe rarement, la plupart deux ou trois soirs par semaine) ; la bourse aussi (2 c la chope, versés à la
// caisse du bourg comme pour le héros ; la bière sort du stock du bourg). Il rentre gai ou ivre : un homme qu'on peut étudier (stakeout.js)
// et attendre à la sortie. Branché sur npc_routine (crochets habit, tavern) : 'drink' remplace la veillée ces soirs-là ; à la taverne,
// il est dans la pièce (r.in = 2), assis s'il y a une place. Transitoire : s._hb (cache par entité), r.tv ; rien n'est sauvegardé.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { traitsOf } from './hero_traits.js';
import { ROOMS, roomSpots, roomNook } from './interiors.js';
import { occupied } from './npc_path.js';
import { townPay, townTake } from './economy.js';
import { tradeOf } from './livelihood.js';

const FL = MATH_CAPS.FLAGS, N = {};
// cup : prix d'une chope ; ale : part d'une mesure de bière du bourg ; tox : ivresse par chope ; every : minutes entre deux chopes ;
// max : chopes d'un soir (le gros buveur : big) ; start / span : début (h) et durée (h) de la soirée
export const HABIT = Object.freeze({ cup: 2, ale: 0.25, tox: 24, every: 30, max: 3, big: 5, start: [19, 20.5], span: [2, 3.5] });
const NIGHTS = { hot: 6, grim: 6, jovial: 5, bold: 4, sly: 4, dreamy: 3, curious: 2, proud: 2, stoic: 2, wary: 1, loyal: 2, hardy: 3, greedy: 3, thrifty: 1, pious: 0, gentle: 1 };
const OVER = /^(social|eat|sleep|wake)$/; // ce qu'un soir à la taverne remplace (jamais le guet ni la ronde)
let TAV = null;
const tavernOf = (town) => { if (!TAV) { TAV = new Map(); for (const r of ROOMS) if (/^tavern/.test(r.type) && r.in && !TAV.has(r.town)) TAV.set(r.town, r); } return TAV.get(town) || null; };

// Habitude de l'habitant i (ou null) : { tv: pièce de la taverne, nights: masque des 7 jours, h0, h1 (heures), big: gros buveur }.
export function habitOf(s, i) {
  const e = s.ext[i]; if (!e || e.town === undefined || e.follow || e.go) return null;
  const n = getNpc(s, i, N); if (n.bitFlags & (FL.BEAST | FL.HOSTILE) || (n.ageLife & 7) < 3) return null;
  const C = s._hb || (s._hb = new Map()), id = n.entityId | 0; if (C.has(id)) return C.get(id);
  if (tradeOf(s, i, n, e) === 'innkeeper') { C.set(id, null); return null; } // le tavernier sert, il ne s'attable pas
  const tv = tavernOf(e.town), k = traitsOf(s, i).temper.k, h = hash2D(id, 0xD21C, s.seed | 0) >>> 0;
  const want = tv ? Math.max(0, Math.min(7, (NIGHTS[k] ?? 2) + ((h & 3) === 0 ? 1 : (h & 3) === 3 ? -1 : 0))) : 0;
  let nights = 0; for (let d = 0, c = 0; d < 7 && c < want; d++) { const j = (d * 3 + (h >>> 3)) % 7; if (!(nights >> j & 1)) { nights |= 1 << j; c++; } }
  const h0 = HABIT.start[0] + ((h >>> 8) % 7) * (HABIT.start[1] - HABIT.start[0]) / 6, h1 = Math.min(23.9, h0 + HABIT.span[0] + ((h >>> 12) % 7) * (HABIT.span[1] - HABIT.span[0]) / 6);
  const o = want ? { tv, nights, h0, h1, big: want >= 5 } : null; C.set(id, o); return o;
}

// Boit-il ce soir à cette minute ? (le jour s.day, l'heure m) Il faut aussi de quoi payer une chope.
export function drinksAt(s, i, m = s.minute, day = s.day) {
  const o = habitOf(s, i); if (!o || !((o.nights >> ((day | 0) % 7)) & 1)) return false;
  const hr = m / 60; return hr >= o.h0 && hr < o.h1 && (getNpc(s, i, N).copper | 0) >= HABIT.cup;
}

// Crochet npc_routine.habit : 'drink' remplace la veillée, le repas ou le coucher ces soirs-là.
export function habitAct(s, i, n, act) { return OVER.test(act) && drinksAt(s, i) ? 'drink' : act; }

// Crochet npc_routine.tavern : entrer (sur le seuil : une place assise ou près de l'âtre), boire (une chope toutes les HABIT.every minutes,
// payée, tirée du stock), ressortir sur le seuil quand la soirée finit. true : il reste où il est ce pas-ci.
export function tavernStep(s, i, n, r, act) {
  const o = habitOf(s, i), tv = o && o.tv;
  if (r.in === 2) {
    if (act === 'drink' && tv) { drink(s, i, r, o); return true; }
    const q = r.tvo || (tv && tv.out); if (q && !occupied(s, q[0], q[1], i)) { setNpc(s, i, { gridX: q[0], gridY: q[1] }); r.in = 0; r.tvo = null; r.cups = 0; }
    return r.in === 2;
  }
  if (act !== 'drink' || !tv) return false;
  if (Math.max(Math.abs(n.gridX - tv.out[0]), Math.abs(n.gridY - tv.out[1])) > 1) return false; // en chemin
  let c = roomNook(tv); for (const q of roomSpots(tv, 'seat')) if (!occupied(s, q[0], q[1], i)) { c = q; break; }
  setNpc(s, i, { gridX: c[0], gridY: c[1] }); r.in = 2; r.tvo = tv.out; r.cups = 0; r.cupT = s.tick - HABIT.every * 10; s.events.push({ t: 'tavern', idx: i, k: 'in', tick: s.tick });
  return true;
}
tavernStep.plan = (s, i, r) => { const o = habitOf(s, i); if (!o || !o.tv) return false; r.tx = o.tv.out[0]; r.ty = o.tv.out[1]; r.fx = o.tv.in[0]; r.fy = o.tv.in[1]; r.face = 1; return true; };

function drink(s, i, r, o) {
  if (s.tick - (r.cupT | 0) < HABIT.every * 10 || (r.cups | 0) >= (o.big ? HABIT.big : HABIT.max)) return;
  const n = getNpc(s, i, N), e = s.ext[i]; r.cupT = s.tick;
  if ((n.copper | 0) < HABIT.cup || !townTake(s, e.town, 'ale', HABIT.ale)) { r.cups = 99; return; } // plus un sou, ou plus de bière
  townPay(s, e.town, HABIT.cup); r.cups = (r.cups | 0) + 1;
  setNpc(s, i, { copper: n.copper - HABIT.cup, intox: Math.min(255, (n.intox | 0) + HABIT.tox), thirst: Math.max(0, (n.thirst | 0) - 20), moral: Math.min(255, (n.moral | 0) + 3) });
  s.events.push({ t: 'tavern', idx: i, k: 'cup', n: r.cups, tick: s.tick });
}

// Le soir d'un habitant dit en mots (carnet, paroles) : « boit à la taverne vers 20 h, trois soirs par semaine ».
export function habitLine(s, i) {
  const o = habitOf(s, i); if (!o) return '';
  let c = 0; for (let d = 0; d < 7; d++) c += (o.nights >> d) & 1;
  const freq = c >= 6 ? 'presque tous les soirs' : c >= 4 ? 'souvent le soir' : c >= 2 ? `${c} soirs par semaine` : 'de temps en temps';
  return `boit à la taverne ${freq}, vers ${Math.floor(o.h0)} h${o.big ? ', et rentre ivre' : ''}`;
}
