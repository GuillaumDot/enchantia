// www/src/stakeout.js — Épier pour apprendre les habitudes de quelqu'un (pur, 0 DOM/Three/aléa). Qui reste caché à regarder un autre
// apprend, heure par heure, ce qu'il fait vraiment (s.rt, la routine vécue) : il dort chez lui, travaille, mange, boit à la taverne, fait
// sa ronde, monte la garde, pique du nez au guet, court ses affaires ; s'il est seul, s'il est loin de sa femme (ou de son mari). Six
// minutes d'une même heure suffisent à la noter. Le héros tient son carnet (s.w.so) ; un assassin tient le sien sur sa cible (assassins.js) :
// même règle (tally). Qui voit l'espion se sent épié : sur ses gardes le reste du jour (stealth.wary), il le dit. Savoir les habitudes de
// quelqu'un aide à passer près de lui à une heure connue (+1 de discrétion : perceive noticeR.know).
// Sauvé : s.w.so { entité: [heures vues, seul, loin du conjoint, actes (24 lettres), jour, fois repéré] }, 16 fiches au plus.
// Transitoire : s.wt.sk { entité: [heure, minutes, seul, loin, lettre] }.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { worldOf } from './climate.js';
import { hiding, noticed, sightOf } from './perceive.js';
import { heroSees, wary } from './stealth.js';
import { dozing } from './ward.js';
import { inParty } from './relations.js';
import { deriveNpcLook } from './npc_look.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, Q = {};
// learn : minutes pour noter une heure ; max : fiches du carnet ; who : cibles suivies à la fois ; alone : rayon « seul » ; apart : loin du conjoint
export const STAKE = Object.freeze({ learn: 6, max: 16, who: 3, alone: 4, apart: 7, spot: 8 });
export const ACT_FR = Object.freeze({ z: 'dort chez lui', h: 'chez lui', m: 'à table', w: 'au travail', s: 'à la veillée', b: 'boit à la taverne', r: 'fait sa ronde',
  g: 'monte la garde', d: 'pique du nez au guet', p: 'se promène', o: 'court ses affaires', a: 'rejoint les siens', v: 'veille un mort' });
const CODE = { sleep: 'z', wake: 'h', shelter: 'h', eat: 'm', work: 'w', haul: 'w', social: 's', drink: 'b', patrol: 'r', watch: 'g', wander: 'p', play: 'p', rally: 'a', mourn: 'v' };
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));
export const bookOf = (s) => { const W = worldOf(s); return W.so || (W.so = {}); };
const blank = () => [0, 0, 0, '........................', 0, 0];

// Ce que fait i en ce moment, en une lettre (ou '' si on ne peut pas le dire : hors de la bulle, en combat).
export function actCode(s, i) {
  const r = s.rt && s.rt[i]; if (!r || s.tick - (r.seen | 0) > 30) return '';
  if (r.in === 2) return 'b';
  if (r.act === 'watch' && dozing(s, i)) return 'd';
  if (r.dv) return 'o';
  return CODE[r.act] || '';
}
// i est-il seul (personne d'éveillé à STAKE.alone cases, l'espion à part) ? loin de son conjoint ?
export function aloneOf(s, i, spy = -1) {
  const n = getNpc(s, i, Q);
  for (let j = 0; j < s.npcCount; j++) {
    if (j === i || j === spy) continue;
    const q = getNpc(s, j, N); if ((q.bitFlags & (FL.ALIVE | FL.ASLEEP | FL.BEAST)) !== FL.ALIVE || (q.ageLife & 7) < 2) continue;
    if (cheb(n, q) <= STAKE.alone) return false;
  }
  return true;
}
export function apartOf(s, i) {
  const e = s.ext[i], j = e && e.spouse; if (!(j >= 0) || j >= s.npcCount) return false;
  const q = getNpc(s, j, N); if (!(q.bitFlags & FL.ALIVE)) return false;
  return cheb(getNpc(s, i, Q), q) > STAKE.apart;
}

// Une minute d'observation de i, notée dans la fiche K (tableau du carnet). Retourne la lettre apprise (heure nouvelle) ou ''.
export function tally(s, K, i, spy = -1) {
  const c = actCode(s, i); if (!c) return '';
  const W = s.wt || (s.wt = {}), S = W.sk || (W.sk = {}), id = getNpc(s, i, Q).entityId, hr = Math.floor(s.minute / 60);
  let t = S[id]; if (!t || t[0] !== hr) t = S[id] = [hr, 0, 0, 0, c];
  t[1]++; t[4] = c; if (aloneOf(s, i, spy)) t[2]++; if (apartOf(s, i)) t[3]++;
  K[4] = s.day | 0;
  if (t[1] !== STAKE.learn) return '';
  const b = 1 << hr, was = K[3][hr];
  K[0] |= b; K[1] = t[2] * 3 >= t[1] * 2 ? K[1] | b : K[1] & ~b; K[2] = t[3] * 3 >= t[1] * 2 ? K[2] | b : K[2] & ~b;
  K[3] = K[3].slice(0, hr) + c + K[3].slice(hr + 1);
  return was === c ? '' : c;
}

// Fiche du carnet du héros pour i (créée au besoin ; la plus ancienne s'efface au-delà de STAKE.max).
export function entryOf(s, i, make = false) {
  const B = bookOf(s), id = getNpc(s, i, Q).entityId; if (B[id] || !make) return B[id] || null;
  const ks = Object.keys(B); if (ks.length >= STAKE.max) { ks.sort((a, b) => B[a][4] - B[b][4]); delete B[ks[0]]; }
  return (B[id] = blank());
}

// Chaque minute : le héros caché regarde ceux qu'il voit (les STAKE.who plus proches, ceux du carnet d'abord) et apprend ; si l'un d'eux le
// voit, il se sent épié. Retourne le nombre de personnes observées.
export function stepStakeout(s) {
  const h = s.playerIdx; if (h < 0 || s.combat) return 0;
  const p = getNpc(s, h, P); if (!(p.bitFlags & FL.ALIVE) || p.bitFlags & FL.ASLEEP || !hiding(s, h, p)) return 0;
  const R = sightOf(s, h), B = bookOf(s), pick = [];
  for (let i = 0; i < s.npcCount; i++) {
    if (i === h || inParty(s, i)) continue;
    const n = getNpc(s, i, N), d = cheb(n, p); if ((n.bitFlags & (FL.ALIVE | FL.BEAST)) !== FL.ALIVE || (n.ageLife & 7) < 2 || d > R || !s.ext[i]) continue;
    if (!actCode(s, i) || (s.rt[i].in === 1) || !heroSees(s, i) || !noticed(s, h, i)) continue;
    pick.push([d - (B[n.entityId] ? 100 : 0), i]);
  }
  pick.sort((a, b) => a[0] - b[0]);
  for (let k = 0; k < Math.min(STAKE.who, pick.length); k++) {
    const i = pick[k][1], K = entryOf(s, i, true), c = tally(s, K, i, h);
    if (c) s.events.push({ t: 'learned', idx: i, h: Math.floor(s.minute / 60), c, tick: s.tick });
    if (cheb(getNpc(s, i, N), p) <= STAKE.spot && noticed(s, i, h) && wary(s, i, h)) { K[5] = (K[5] | 0) + 1; s.events.push({ t: 'spied', idx: i, tick: s.tick }); }
  }
  return pick.length;
}

// Crochet perceive noticeR.know : le héros connaît l'heure de o (+1 de discrétion face à lui) ; un assassin, celle de sa cible.
export function knows(s, o, i) {
  if (i === s.playerIdx) { const K = bookOf(s)[getNpc(s, o, Q).entityId]; return K && (K[0] >> Math.floor(s.minute / 60)) & 1 ? 1 : 0; }
  return knows.npc ? knows.npc(s, o, i) : 0;
}

// Le carnet en mots pour i : heures groupées par acte (« de 7 h à 12 h : au travail »), seul, loin du conjoint, combien de fois il t'a repéré.
export function bookLines(s, i, K = entryOf(s, i)) {
  if (!K || !K[0]) return [];
  const out = [], fem = deriveNpcLook.sexOf(getNpc(s, i, Q), s.ext[i]) === 1, run = (mask, f) => { for (let a = 0; a < 24; a++) { if (!((mask >> a) & 1) || ((mask >> ((a + 23) % 24)) & 1 && a)) continue; let b = a; while (b < 23 && (mask >> (b + 1)) & 1) b++; f(a, b); } };
  const span = (a, b) => (a === b ? `vers ${a} h` : `de ${a} h à ${b + 1} h`);
  for (const c of Object.keys(ACT_FR)) { let m = 0; for (let k = 0; k < 24; k++) if (K[3][k] === c) m |= 1 << k; if (m) run(m, (a, b) => out.push(`${span(a, b)} : ${fem ? ACT_FR[c].replace(/\blui\b/, 'elle') : ACT_FR[c]}`)); }
  out.sort((x, y) => parseInt(x.replace(/\D+/, ''), 10) - parseInt(y.replace(/\D+/, ''), 10));
  run(K[1] & K[0], (a, b) => out.push(`seul${fem ? 'e' : ''} ${span(a, b)}`));
  if (s.ext[i] && s.ext[i].spouse >= 0) run(K[2] & K[0], (a, b) => out.push(`loin ${fem ? 'de son mari' : 'de sa femme'} ${span(a, b)}`));
  if (K[5]) out.push(K[5] > 1 ? `t'a repéré ${K[5]} fois` : 't\'a repéré une fois');
  return out;
}
