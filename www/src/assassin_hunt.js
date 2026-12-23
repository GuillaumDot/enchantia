// www/src/assassin_hunt.js — L'assassin passe à l'acte (pur, 0 DOM/Three/aléa). À l'heure choisie dans son carnet (assassins.js), près
// du héros il le fait pour de vrai : il approche à pas de loup (perceive.sneak, à sa vitesse discrète), et à chaque pas la même
// comparaison des forces se joue — la cible, et contre le héros ses compagnons de veille, peuvent le remarquer. Vu de sa cible, il
// renonce (elle reste sur ses gardes : stealth.wary) ; vu du héros de près, il frappe à découvert. Tout contre une cible qui ne l'a pas
// vu, sans témoin (ou passé le temps d'attendre qu'il s'éloigne), le coup silencieux (takedown.js : égorger, ou assommer puis étouffer).
// Contre le héros, la nuit, il ouvre le combat par surprise (initiative.opener) et se révèle hors-la-loi. Loin du héros, la même
// comparaison se joue en un calcul (rang, heure choisie, méfiance de la cible). Transitoire : s.wt.ah ; le contrat est déjà sauvé.
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { asnOf, ASN, chance } from './assassins.js';
import { sneak, noticed, speedOf } from './perceive.js'; // il marche à son pas discret, par le même chemin que les routines
import { occupied, stepPath } from './npc_path.js';
import { takedown } from './takedown.js';
import { eyesOn, wary, isWary } from './stealth.js';
import { inParty } from './relations.js';
import { opener } from './initiative.js';
import { enterCombat } from './combat.js';
import { koNow } from './afflict.js';
import { wakeUp } from './rest.js'; import { eyesAround, shadePath } from './cover.js'; import { stoop, rise } from './stance.js';

const FL = MATH_CAPS.FLAGS, N = {}, T = {}, P = {}, Q = {};
// near : cases autour du héros où tout se joue pour de vrai ; ring : distance d'où part l'approche ; wait : minutes à attendre qu'un
// témoin s'éloigne ; time : minutes de chasse au plus ; stuck : secondes sans avancer (porte close) ; lag : jours avant de venir pour le
// héros ; tries : échecs avant de rendre le contrat ; night : heures où il vient pour le héros ; open : de si près, vu, il frappe quand même
export const AH = Object.freeze({ near: 24, ring: 10, wait: 20, time: 90, stuck: 30, lag: 2, tries: 3, night: [23, 4], open: 3, low: 9 });
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
const live = (s, i, eid) => i >= 0 && i < s.npcCount && !!(getNpc(s, i, Q).bitFlags & FL.ALIVE) && Q.entityId === eid;
const free = (s, x, y, i) => !(s.blocked && s.blocked(x, y, i)) && !occupied(s, x, y, i);
const night = (h) => h >= AH.night[0] || h < AH.night[1];

// Chaque minute : le contrat dont l'heure est venue. Près du héros, la chasse commence ; loin de lui, tout se joue en un calcul.
export function stepAssassins(s) {
  const A = asnOf(s), h = Math.floor(s.minute / 60), H = s.playerIdx; if ((s.wt && s.wt.ah) || !A.c.length) return 0;
  for (const c of A.c) {
    if (c[4] !== 1 || !live(s, c[0], c[9]) || !live(s, c[1], c[10]) || ((s.ext[c[0]] || {}).asl | 0) > (s.day | 0) || (c[11] | 0) === (s.day | 0)) continue;
    const hero = c[1] === H;
    if (hero ? s.combat || (s.day | 0) - c[3] < AH.lag || !night(h) : h !== c[8]) continue;
    c[11] = s.day | 0;
    const t = getNpc(s, c[1], T), near = H >= 0 && cheb(getNpc(s, H, P), t) <= AH.near;
    if (hero || (near && !s.combat)) { if (begin(s, c)) return 1; continue; }
    resolve(s, c, h); return 1;
  }
  return 0;
}

function begin(s, c) { // il l'a suivie : il arrive par l'ombre, à AH.ring cases, et ne suit plus sa routine
  const a = c[0], e = s.ext[a]; if (!e || e.go || e.follow) return false;
  const n = getNpc(s, a, N), t = getNpc(s, c[1], T);
  if (cheb(n, t) > AH.near) { const at = ringCell(s, a, t, c[9]); if (!at) return false; setNpc(s, a, { gridX: at[0], gridY: at[1] }); }
  if (n.bitFlags & FL.ASLEEP) setNpc(s, a, { bitFlags: n.bitFlags & ~FL.ASLEEP });
  e.go = 1; sneak(s, a, AH.time * 10 + 100); if (s.rt) delete s.rt[a];
  (s.wt || (s.wt = {})).ah = { c, end: s.tick + AH.time * 10, nx: s.tick, w0: -1, mv: s.tick };
  s.events.push({ t: 'asn_hunt', a, tg: c[1], tick: s.tick });
  return true;
}
function ringCell(s, a, t, eid) {
  const h0 = hash2D(eid | 0, s.day | 0, 0xA4) >>> 0;
  for (let k = 0; k < 16; k++) {
    const ang = ((h0 + k * 5) % 16) * Math.PI / 8, x = t.gridX + Math.round(Math.cos(ang) * AH.ring), y = t.gridY + Math.round(Math.sin(ang) * AH.ring);
    if (free(s, x, y, a)) return [x, y];
  }
  return null;
}

// Un pas d'ombre en ombre vers sa cible (cover.js) ; faux si la voie est prise : il passe alors par les rues.
function shade(s, a, h, tg) {
  const n = getNpc(s, a, Q), x0 = n.gridX, y0 = n.gridY;
  if (!h.P || h.pi >= h.P.length || s.tick - h.pt > 40) { h.P = shadePath(s, a, x0, y0, tg.gridX, tg.gridY, eyesAround(s, a, 12, h.c[1]).concat({ x: tg.gridX, y: tg.gridY, R: 5 })); h.pi = 0; h.pt = s.tick; }
  const x = h.P[h.pi], y = h.P[h.pi + 1]; if (x === undefined || cheb(n, { gridX: x, gridY: y }) > 1 || !free(s, x, y, a)) { h.P = null; return false; }
  setNpc(s, a, { gridX: x, gridY: y }); h.pi += 2; return true;
}

// Chaque pas de 100 ms, pendant la chasse : approcher, se faire voir ou non, attendre le témoin, frapper.
export function stepHunt(s) {
  const h = s.wt && s.wt.ah; if (!h) return 0;
  const c = h.c, a = c[0], t = c[1], hero = t === s.playerIdx;
  if (!asnOf(s).c.includes(c) || !live(s, a, c[9]) || !live(s, t, c[10]) || s.tick > h.end || koNow(s, a)) return stop(s, h);
  const n = getNpc(s, a, N); if (n.bitFlags & FL.COMBAT) return stop(s, h);
  if (s.combat || s.tick < h.nx) return 1;
  h.nx = s.tick + Math.max(2, Math.round(10 / speedOf(s, a, 'sneak')));
  const tg = getNpc(s, t, T), d = cheb(n, tg), out = !!(tg.bitFlags & FL.ASLEEP) || koNow(s, t);
  if (!out && noticed(s, t, a)) { // la cible l'a vu
    if (hero && d <= AH.open) return strikeHero(s, h, false);
    wary(s, t, a); return fail(s, h, 'seen');
  }
  if (hero) for (let i = 0; i < s.npcCount; i++) { // la veille des compagnons : celui qui le voit crie, le héros n'est plus surpris
    if (i === t || !inParty(s, i)) continue; const m = getNpc(s, i, P);
    if ((m.bitFlags & (FL.ALIVE | FL.ASLEEP)) === FL.ALIVE && cheb(m, n) <= 12 && (cheb(m, n) <= 2 || noticed(s, i, a))) { s.events.push({ t: 'alarm', idx: i, by: a, kind: 'asn', tick: s.tick }); wakeUp(s); return strikeHero(s, h, false); } // son cri réveille le camp
  }
  if (d > 1) {
    const r = h.r || (h.r = {}); r.tx = tg.gridX; r.ty = tg.gridY; // par les rues, autour des maisons (le chemin des routines)
    if (d <= AH.low) stoop(s, a, 1, 60, 'kill'); // tout près, il se fait petit
    if (shade(s, a, h, tg) || stepPath(s, a, getNpc(s, a, N), r, s.playerIdx >= 0 ? getNpc(s, s.playerIdx, P) : n)) h.mv = s.tick;
    else if (s.tick - h.mv > AH.stuck * 10) { stop(s, h); if (!hero) resolve(s, c, Math.floor(s.minute / 60)); } // derrière une porte close : la chose se joue derrière les murs
    return 1;
  }
  if (hero) return strikeHero(s, h, true);
  const seen = eyesOn(s, a, t);
  if (seen.length) { if (h.w0 < 0) h.w0 = s.tick; if (s.tick - h.w0 < AH.wait * 10) return 1; } // quelqu'un regarde : il attend qu'il passe
  const r = takedown(s, a, t, 'kill');
  if (!r.ok && r.why === 'blade') { takedown(s, a, t, 'ko'); return 1; } // pas de lame : il l'assomme, puis l'étouffe au pas suivant
  if (!r.ok) { wary(s, t, a); return fail(s, h, r.why); }
  stop(s, h); return done(s, c, 1);
}

function strikeHero(s, h, sur) { // il frappe le héros : surpris s'il ne l'a pas vu venir ; démasqué, il est hors-la-loi (la garde s'en mêle)
  const a = h.c[0], e = s.ext[a], n = getNpc(s, a, N); stop(s, h);
  e.feud = s.day | 0; e.asnOut = 1; setNpc(s, a, { bitFlags: n.bitFlags | FL.HOSTILE }); // hors-la-loi, mais il garde la tenue de son métier de jour (npc_look)
  opener(s, a, s.playerIdx, sur ? [s.playerIdx] : []);
  enterCombat(s, s.playerIdx);
  s.events.push({ t: 'asn_strike', a, sur: sur ? 1 : 0, tick: s.tick }, { t: 'haptic', style: 'heavy' }, { t: 'shake', k: sur ? 0.4 : 0.25 });
  return 1;
}

// Loin du héros : la même chose en un calcul. Chance : l'heure choisie (0 à 3), son rang, moins la méfiance de la cible et l'œil d'un garde.
export function resolve(s, c, h) {
  const a = c[0], t = c[1], r = (s.ext[a] || {}).asn | 0, tg = getNpc(s, t, T), guard = (((s.ext[t] || {}).cls ?? tg.primaryDisc) & 7) === 0;
  const m = chance(c[5], h) + r - 1 - (isWary(s, t) ? 2 : 0) - (guard ? 1 : 0), p = Math.max(80, Math.min(900, 300 + 150 * m));
  if ((hash2D(c[9] | 0, (s.day | 0) * 24 + h, 0xA77) >>> 0) % 1000 >= p) { wary(s, t, a); return fail(s, { c }, 'seen', true); }
  setNpc(s, t, { hp: 0, bitFlags: (tg.bitFlags & ~(FL.ALIVE | FL.COMBAT | FL.FLEE | FL.ASLEEP)) | FL.DEAD, actionAnim: 4, stateTimer: 0 });
  if (s.react) delete s.react[t];
  s.events.push({ t: 'death', idx: t, by: a, cause: 'murder', wit: [], tick: s.tick }); // « on ne sait par qui » (tid_born) ; peut revenir hanter (ghosts.js)
  return done(s, c, 0);
}

function done(s, c, how) { // payé du reste par le client s'il vit encore, au vert quelques jours
  const A = asnOf(s), a = c[0], cl = getNpc(s, c[2], P), rest = c[6] - (c[6] >> 1);
  if (cl.bitFlags & FL.ALIVE && c[2] !== a) { const p = Math.min(rest, cl.copper | 0), me = getNpc(s, a, N).copper | 0; setNpc(s, c[2], { copper: (cl.copper | 0) - p }); setNpc(s, a, { copper: me + p }); }
  A.k = (A.k | 0) + 1; s.ext[a].asl = (s.day | 0) + ASN.lie; A.c.splice(A.c.indexOf(c), 1);
  s.events.push({ t: 'asn_done', a, tg: c[1], why: c[7], live: how, tick: s.tick });
  return 1;
}
function fail(s, h, why, off = false) { // raté : la cible se méfie ; il étudie de nouveau, et rend le contrat au troisième échec (il garde l'avance)
  const A = asnOf(s), c = h.c; if (!off) stop(s, h);
  A.f = (A.f | 0) + 1; c[12] = (c[12] | 0) + 1; c[4] = c[1] === s.playerIdx ? 1 : 0; c[5][0] = 0;
  if (c[12] >= AH.tries) A.c.splice(A.c.indexOf(c), 1);
  s.events.push({ t: 'asn_fail', a: c[0], tg: c[1], why, tick: s.tick });
  return 0;
}
function stop(s, h) { const e = s.ext[h.c[0]]; if (e) { delete e.go; delete e.sneak; } rise(s, h.c[0]); if (s.wt) delete s.wt.ah; return 0; }
