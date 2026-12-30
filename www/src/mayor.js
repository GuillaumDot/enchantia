// www/src/mayor.js — Un maire par bourg (pur, 0 DOM/Three/aléa). Dans chaque village, ville et cité, un habitant lettré et aisé tient la
// mairie : il répond de la sécurité du bourg, de sa garnison et de ses habitants, et son seigneur est le roi. Il passe ses journées près
// du panneau d'affichage de la place : c'est lui qui y cloue les avis (primes, avis de recherche, proclamations du roi, nouvelles) quand il
// y vient le matin et l'après-midi ; un avis arrivé entre-temps attend son passage, et un bourg sans maire voit son panneau vieillir.
// Il engage des miliciens parmi les pauvres quand une bande menace (la caisse du bourg paie leur équipement), adresse au roi les requêtes
// du bourg (crown_rule.js : grain, bois, planches, soldats) et fait l'aumône aux plus pauvres. Il donne les primes payées par le bourg
// (world_quests.js). Mort, en geôle ou parti, il est remplacé le lendemain, et la nouvelle court.
// Sauvegardé : s.w.my { bourg: [index, entityId, jour] } ; ext.job 'mayor' ; ext.mlh (jour d'engagement d'un milicien du maire).
// Transitoire : s.myb { bourg: Set des avis cloués } (sans cliché, le panneau montre tout, comme avant).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { worldOf } from './climate.js';
import { CROWN, alive, chronicle } from './crown.js';
import { townOf, townWage } from './economy.js';
import { tradeOf } from './livelihood.js';
import { boardAt } from './board_spot.js';
import { boardOf } from './boards.js';
import { literacy } from './letters.js';
import { outfitNpc } from './outfit.js';
import { petition } from './crown_rule.js';
import { wearOf, lotKey, ENTROPY } from './entropy.js';
import { isRoyal } from './royals.js';

const FL = MATH_CAPS.FLAGS, N = {}, K = {};
// hire : prix de l'équipement d'un milicien (caisse) ; extra : miliciens que le maire peut engager ; alms / almsMax : aumône et pauvres
// secourus par jour ; near : distance au panneau pour y clouer ; keep : réserve de la caisse par habitant qu'il ne dépense jamais ;
// rounds : heures où il passe au panneau quand on ne le voit pas.
export const MAYOR = Object.freeze({ hire: 15, extra: 2, alms: 1, almsMax: 4, near: 2, keep: 8, rounds: [9, 15] });
const OK = /^(peasant|farmer|merchant|mage|mason|fisher|logger|miner|home)$/; // métiers qu'on peut quitter pour la mairie
const BUSY = FL.DEAD | FL.PRISON | FL.HOSTILE | FL.CARCASS | FL.GHOST | FL.EMPLOYEE | FL.PLAYER;
const free = (s, i) => alive(s, i) && !(getNpc(s, i, K).bitFlags & BUSY) && !(s.ext[i] && (s.ext[i].follow || s.ext[i].hos || s.ext[i].spy)); // un otage, un espion ne gouvernent pas qui les loge
const myOf = (s) => { const W = worldOf(s); return W.my || (W.my = {}); };
const towns = () => SETTLEMENTS.filter((T) => T.r > 0 && T.kind !== 'cross' && boardAt(T.id));

// Le maire du bourg id (index), −1 s'il n'y en a pas.
export function mayorOf(s, id) {
  const m = s.w && s.w.my && s.w.my[id]; return m && free(s, m[0]) && getNpc(s, m[0], N).entityId === m[1] && s.ext[m[0]].job === 'mayor' ? m[0] : -1;
}

// La case où il se tient : à côté du panneau, du côté de la place.
function postOf(s, b) {
  for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1]]) if (!(s.blocked && s.blocked(b.x + dx, b.y + dy))) return [b.x + dx, b.y + dy];
  return [b.x, b.y + 1];
}

// Choisit le maire de T : un adulte du bourg, libre, lettré et aisé, ni soldat, ni milicien, ni prêtre, ni forgeron, ni aubergiste.
function appoint(s, T) {
  let best = -1, bs = -1;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.town !== T.id || e.site !== undefined || e.unit !== undefined || e.guet || e.plot !== undefined || e.job === 'mayor' || isRoyal(s, i) || !free(s, i)) continue;
    const n = getNpc(s, i, N); if ((n.ageLife & 7) < 3 || n.faction !== 1 || !OK.test(tradeOf(s, i, n, e))) continue;
    const sc = literacy(s, i) * 40 + Math.min(200, n.copper) + n.level * 8 + ((e.age | 0) > 38 ? 30 : 0);
    if (sc > bs) { bs = sc; best = i; }
  }
  if (best < 0) return -1;
  const e = s.ext[best], b = boardAt(T.id);
  e.job = 'mayor'; e.work = postOf(s, b); e.wf = [b.x, b.y]; delete e.atel; delete e.craft;
  outfitNpc(s, best); if (s.rt) s.rt[best] = null;
  myOf(s)[T.id] = [best, getNpc(s, best, N).entityId, s.day];
  s.events.push({ t: 'mayor', idx: best, town: T.id, tick: s.tick });
  return best;
}

// Monde neuf ou vieille sauvegarde : un maire par bourg (sans chronique : ils étaient déjà là). Branche le panneau sur ses passages.
export function installMayors(s) {
  boardOf.posted = (s2, place) => (s2.myb && s2.myb[place]) || null;
  const M = myOf(s); let n = 0;
  for (const T of towns()) if (!M[T.id] && appoint(s, T) >= 0) n++;
  return n;
}

// Miliciens que ce maire a engagés (vivants).
const hired = (s, id) => { let c = 0; for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.mlh !== undefined && e.guet && e.town === id && alive(s, i)) c++; } return c; };
function hire(s, T, t) {
  let pick = -1, bl = -1;
  for (let i = 0; i < s.npcCount; i++) {
    const e = s.ext[i]; if (!e || e.town !== T.id || e.site !== undefined || e.unit !== undefined || e.guet || e.plot !== undefined || e.job === 'mayor' || isRoyal(s, i) || !free(s, i)) continue;
    const n = getNpc(s, i, N); if ((n.ageLife & 7) < 3 || n.faction !== 1 || !(tradeOf(s, i, n, e) === 'beggar' || (e.poor | 0) >= 2)) continue;
    if (n.level > bl) { bl = n.level; pick = i; }
  }
  if (pick < 0 || townWage(s, T.id, MAYOR.hire) < MAYOR.hire) return -1;
  const e = s.ext[pick], bar = T.lots.find((q) => q.loc === 'barracks') || T.lots.find((q) => q.loc === 'prison');
  delete e.job; delete e.poor; Object.assign(e, { guet: 1, mlh: s.day, cls: 0, work: [Math.round(T.x), Math.round(T.y) + 1] }); // la place : le guet lui donne ses postes (ward.js)
  if (bar) { e.house = [Math.round(bar.x), Math.round(bar.y)]; e.home = bar.door; }
  setNpc(s, pick, { primaryDisc: 0, level: Math.max(getNpc(s, pick, N).level, 3) }); outfitNpc(s, pick); if (s.rt) s.rt[pick] = null;
  s.events.push({ t: 'hired', idx: pick, town: T.id, tick: s.tick });
  return pick;
}

// Le jour des maires (kingdom.js, après l'armée) : remplacer les manquants, la garde, les requêtes au roi, l'aumône.
// ctx = { threats: { bourg: n }, held: { bourg: n } }. -> { named, hired, asked, alms }.
export function mayorsDay(s, R, ctx) {
  const M = myOf(s), out = { named: 0, hired: 0, asked: 0, alms: 0 };
  for (const T of towns()) {
    let m = mayorOf(s, T.id);
    if (m < 0) { const was = !!M[T.id]; m = appoint(s, T); if (m < 0) { delete M[T.id]; continue; } out.named++; if (was) chronicle(s, R, 'mayor_new', T.id); }
    const t = townOf(s, T.id); if (!t) continue;
    const threat = (ctx.threats[T.id] | 0) > 0;
    if (threat && !ctx.held[T.id] && petition(s, R, T.id, 3, m)) out.asked++;
    if (threat && hired(s, T.id) < MAYOR.extra && t.c > MAYOR.keep * t.pop + MAYOR.hire && hire(s, T, t) >= 0) out.hired++;
    if (t.want >= 2 && petition(s, R, T.id, 0, m)) out.asked++;
    if (t.cold >= 2 && petition(s, R, T.id, 1, m)) out.asked++;
    if (t.g[6] < 1 && roofs(s, T.id) && petition(s, R, T.id, 2, m)) out.asked++;
    let k = 0;
    for (let i = 0; i < s.npcCount && k < MAYOR.almsMax && t.c > MAYOR.keep * t.pop; i++) {
      const e = s.ext[i]; if (!e || e.town !== T.id || e.site !== undefined || e.plot !== undefined || !free(s, i) || !(tradeOf(s, i) === 'beggar' && (e.poor | 0) >= 1)) continue;
      const p = townWage(s, T.id, MAYOR.alms); if (!p) break; setNpc(s, i, { copper: getNpc(s, i, N).copper + p }); out.alms += p; k++;
    }
  }
  return out;
}
// Une maison du bourg prend-elle l'eau (entropy.js) et peut-on encore la sauver ?
function roofs(s, id) { for (const l of SETTLEMENTS[id].lots || []) { const w = wearOf(s, lotKey(l)); if (w >= ENTROPY.worn && w < ENTROPY.ruin) return true; } return false; }

// Chaque heure (kingdom.js) : le maire qui travaille près du panneau y cloue ce qui est arrivé. Loin du héros (sa routine ne tourne pas,
// npc_routine.js), il y passe à ses heures (MAYOR.rounds). -> avis cloués de neuf.
export function postStep(s) {
  const B = s.myb || (s.myb = {}), hr = (s.minute / 60) | 0; let n = 0;
  for (const T of towns()) {
    const m = mayorOf(s, T.id), b = boardAt(T.id); if (m < 0) continue;
    const p = getNpc(s, m, N), r = s.rt && s.rt[m], live = r && s.tick - r.seen < 20;
    if (live ? Math.max(Math.abs(p.gridX - b.x), Math.abs(p.gridY - b.y)) > MAYOR.near || r.act !== 'work' : !MAYOR.rounds.includes(hr)) continue;
    const keys = boardKeys(boardOf(s, T.id, true)), old = B[T.id];
    let fresh = 0; for (const k of keys) if (!old || !old.has(k)) fresh++;
    B[T.id] = keys;
    if (fresh && old) { n += fresh; s.events.push({ t: 'posted', idx: m, town: T.id, n: fresh, tick: s.tick }); }
  }
  return n;
}
// Les clés des avis d'un panneau (boards.boardOf) : b: prime, w: recherché, d: proclamation, t: nouvelle, g: gazette.
export function boardKeys(B) {
  const k = new Set();
  for (const x of B.bounties) k.add('b:' + x.id); for (const x of B.wanted) k.add('w:' + x.id); for (const x of B.decrees) k.add('d:' + x.id); for (const x of B.tales) k.add('t:' + x.id);
  if (B.gazette) k.add('g:' + B.gazette.no);
  return k;
}

// Ce que dit le maire de sa charge.
export function mayorLine(s, i, nameOf) {
  const e = s.ext[i] || {}, T = SETTLEMENTS[e.town], R = s.w && s.w.rk; if (!T) return '';
  const k = R && R.k >= 0 && alive(s, R.k) ? nameOf(R.k) : '', P = R && R.pt ? R.pt.filter((p) => p[0] === T.id).length : 0;
  return `Je tiens la mairie ${T.name.startsWith('Les ') ? 'des ' + T.name.slice(4) : 'de ' + T.name} : la garde, les avis du panneau, les pauvres. Je ne réponds qu'au roi${k ? ', ' + k : ''}.` +
    (P ? ` J'attends sa réponse à ${P > 1 ? P + ' requêtes' : 'ma requête'}.` : '');
}
