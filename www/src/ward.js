// www/src/ward.js — Le guet (pur, 0 DOM/Three/aléa) : chaque lieu habité veille la nuit selon ce qu'il est. Hameau : un veilleur
// tiré au tour de rôle parmi les habitants, au feu, la corne à la ceinture. Village : un guetteur à l'entrée. Ville close, fort et cité :
// deux ou trois quarts (première et seconde veille qui se chevauchent d'une heure à la relève, garde de jour), portes closes au
// couvre-feu, rondes sur le chemin de ronde, guetteurs en haut des tours. Relais, péage, mine, camp de rouliers : un guetteur à tour de
// rôle. Repaires de brigands : leurs sentinelles. Le guet se renforce avec la vigilance (alertes récentes) et les renforts payés.
// Sauvegardé : s.w.wd = { lieu: [vigilance 0..100, renfort 0..3, jour de la dernière alerte] }, ext.qt (quart), ext.wp (rang du poste).
// Transitoire : s.wd (sur le mur, alertes, herses ouvertes, assoupis, ralliements ; ward_wall.js, ward_watch.js, ward_gate.js).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc, hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { stepAdaptDay } from './ward_adapt.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {};
export const WARD = Object.freeze({
  see: 6, wall: 3, tower: 5, light: 2, day: 4, fog: 2, // vue d'un guetteur (cases) : lanterne au poing la nuit ; + chemin de ronde, + tour, + braseros
  curfew: 21, dawn: 6, // portes des villes closes : de 21 h à l'aube
  alarmT: 600, barT: 900, wakeR: 30, // pas de simulation (100 ms ; 1 min de jeu = 10 pas) : alerte une heure, herse baissée une heure et demie
  shot: 9, shotT: 25, hit: 55, dmg: 7, // arc depuis le mur : portée (cases), cadence (pas), chance de toucher (%), dégâts moyens
  doze: Object.freeze({ hamlet: 16, village: 8, fort: 3, town: 4, city: 2, cross: 10, site: 8, camp: 22 }), // % de chances par heure de piquer du nez
  vigil: 12, forget: 6, fund: Object.freeze([0, 40, 90, 160]) // vigilance par alerte, oubli par jour ; prix des renforts (cuivres)
});
// Profil d'un type de lieu : niveau de départ, quarts, herse au couvre-feu.
export const PROFILE = Object.freeze({ hamlet: [1, 1, 0], village: [2, 2, 0], fort: [3, 3, 1], town: [3, 3, 1], city: [4, 3, 1], cross: [1, 2, 0], site: [2, 2, 0], camp: [2, 2, 0] });
export const LEVEL_FR = Object.freeze(['aucun guet', 'un veilleur', 'un guet léger', 'un guet sérieux', 'un guet serré', 'un guet de place forte']);
export const UPGRADE_FR = Object.freeze(['', 'des torches et des braseros', 'des chiens au guet', 'un cor d\'alarme et des arbalètes']); // vue la nuit ; plus personne ne pique du nez ; portée et justesse du tir
// Emplois du temps du guet (heure de début, activité), lus par npc_routine : w0 première veille (20 h -> 1 h 30), w1 seconde veille
// (0 h 30 -> 8 h), w2 garde de jour ; s0 / s1 sentinelles des brigands ; v veilleur du hameau (le reste du temps, sa vie de paysan) ; 'drill' : exercice dans la cour (drill.js).
export const WATCH_SCHED = Object.freeze({
  w0: [[0, 'watch'], [1.5, 'sleep'], [9.5, 'wake'], [10, 'drill'], [11.5, 'patrol'], [12.5, 'eat'], [13.5, 'patrol'], [18, 'social'], [20, 'watch']],
  w1: [[0, 'sleep'], [0.5, 'watch'], [8, 'eat'], [9, 'sleep'], [16, 'wake'], [16.5, 'drill'], [18, 'patrol'], [19.5, 'social'], [21, 'sleep']],
  w2: [[0, 'sleep'], [5.5, 'wake'], [6, 'drill'], [7.5, 'watch'], [12, 'eat'], [12.5, 'watch'], [20.5, 'social'], [22.5, 'sleep']],
  s0: [[0, 'watch'], [2, 'sleep'], [10, 'wake'], [10.5, 'wander'], [12, 'social'], [14, 'patrol'], [19, 'social'], [21, 'watch']],
  s1: [[0, 'sleep'], [1.5, 'watch'], [8, 'social'], [9, 'sleep'], [15, 'wake'], [15.5, 'patrol'], [19, 'social'], [23, 'sleep']],
  v: [[0, 'watch'], [1.5, 'sleep'], [7, 'wake'], [8, 'work'], [12, 'eat'], [13.5, 'work'], [18.5, 'social'], [21, 'watch']]
});
export const isGuardKind = (k) => k === 'guard' || k === 'v' || (k && k[0] === 'w');
export const isSentryKind = (k) => k === 's0' || k === 's1';

// Activité d'un emploi du temps à la minute donnée, avec le décalage propre au PNJ (±20 min : pas de départs synchronisés).
export function schedAt(sh, minute, idx = 0, seed = 0) {
  const m = (minute + ((hash2D(idx, 91, seed) >>> 0) % 41) - 20 + 1440) % 1440, hr = m / 60;
  let act = sh[0][1];
  for (const [t, a] of sh) if (hr >= t) act = a;
  return act;
}

export const wd = (s) => s.wd || (s.wd = { up: {}, n: 0, al: {}, bar: {}, open: {}, doze: {}, rally: {}, sus: {}, shot: {}, vl: null, P: {} });
export const placeById = (id) => (id >= 100 ? SITES[id - 100] : SETTLEMENTS[id]) || null;
export function placeKind(id) {
  const t = placeById(id); if (!t) return '';
  if (id >= 100) return t.kind === 'bandit' || t.kind === 'ruin' ? 'camp' : 'site';
  return t.kind === 'hamlet' && t.walls.length ? 'fort' : t.kind;
}
const state = (s, id) => { const w = s.w || (s.w = {}), m = w.wd || (w.wd = {}); return m[id] || (m[id] = [0, 0, 0]); };
export const wardState = (s, id) => { const m = s.w && s.w.wd && s.w.wd[id]; return m ? { v: m[0], u: m[1], d: m[2] } : { v: 0, u: 0, d: 0 }; };

// Le guet d'un lieu : { kind, lvl 0..5, q (quarts), bar (herse au couvre-feu), u (renforts), v (vigilance) }.
export function wardOf(s, id) {
  const kind = placeKind(id), P = PROFILE[kind]; if (!P) return { kind, lvl: 0, q: 0, bar: 0, u: 0, v: 0 };
  const { v, u } = wardState(s, id);
  return { kind, lvl: Math.min(5, P[0] + (u >= 2 ? 1 : 0) + (v >= 40 ? 1 : 0)), q: P[1], bar: P[2], u, v };
}

const adult = (n) => (n.ageLife & 7) >= 3, QW = [2, 2, 1];
const guardLike = (n, e) => !!e && ((e.cls | 0) & 7) === 0 && n.faction === 1 && !(n.bitFlags & (FL.HOSTILE | FL.BEAST | FL.PLAYER)) && adult(n) && !e.follow && !e.hos && e.job !== 'king';

// Répartit le guet : chaque garde d'un lieu reçoit son quart (ext.qt) et son rang de poste (ext.wp) ; dans un repaire, deux brigands
// (jamais le chef) deviennent sentinelles. Sans effet sur qui a déjà un quart (une recrue arrivée plus tard reçoit le sien).
export function assignWatch(s) {
  const by = {}, camp = {};
  for (let i = 0; i < s.npcCount; i++) {
    const n = getNpc(s, i, N), e = s.ext[i]; if (!(n.bitFlags & FL.ALIVE) || !e || e.town === undefined || i === s.playerIdx) continue;
    if (guardLike(n, e)) (by[e.town] || (by[e.town] = [])).push(i);
    else if (n.bitFlags & FL.HOSTILE && !(n.bitFlags & FL.BEAST) && adult(n) && placeKind(e.town) === 'camp' && n.level < 9) (camp[e.town] || (camp[e.town] = [])).push(i);
  }
  let k = 0;
  for (const id in by) {
    const q = wardOf(s, +id).q || 2, list = by[id], used = {};
    for (const i of list) { const e = s.ext[i]; if (e.qt !== undefined) used[e.qt] = (used[e.qt] | 0) + 1; }
    for (const i of list) {
      const e = s.ext[i]; if (e.qt !== undefined) continue;
      let qt = 0; for (let j = 1; j < q; j++) if ((used[j] | 0) * QW[qt] < (used[qt] | 0) * QW[j]) qt = j; // les deux veilles de nuit pèsent double
      e.qt = qt; e.wp = used[qt] | 0; used[qt] = (used[qt] | 0) + 1; k++;
    }
  }
  for (const id in camp) {
    const list = camp[id]; if (list.some((i) => s.ext[i].qt !== undefined)) continue;
    list.slice(0, 2).forEach((i, j) => { s.ext[i].qt = j; s.ext[i].wp = j; k++; });
  }
  return k;
}

// Veilleur du hameau cette nuit : un adulte du lieu, à tour de rôle (la nuit commence à 18 h : celui du soir garde jusqu'à l'aube).
export function veilleur(s, id) {
  const W = wd(s), night = s.day - (s.minute < 18 * 60 ? 1 : 0);
  if (!W.vl || W.vl.d !== night) W.vl = { d: night, m: {} };
  if (W.vl.m[id] !== undefined) return W.vl.m[id];
  const c = [];
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (!e || e.town !== id || e.qt !== undefined || i === s.playerIdx) continue; const n = getNpc(s, i, N); if (n.bitFlags & FL.ALIVE && adult(n) && n.faction === 1 && !(n.bitFlags & (FL.HOSTILE | FL.BEAST))) c.push(i); }
  return (W.vl.m[id] = c.length ? c[(night * 7 + id) % c.length] : -1);
}

// Genre d'emploi du temps du PNJ i (npc_routine) : quart du guet, sentinelle, veilleur de la nuit, sinon celui de son rôle ; wardKind.off (moot_go.js) :
// on l'attend ailleurs, il est relevé.
export function wardKind(s, i, n, kind) {
  const e = s.ext && s.ext[i]; if (!e || e.follow || e.tamed) return kind; if ((wardKind.off && wardKind.off(s, i)) || (e.ost !== undefined && e.go)) return 'civil'; // parti avec l'ost
  if (e.pik) return 'w2'; if (e.qt !== undefined) return (n.bitFlags & FL.HOSTILE ? 's' : 'w') + e.qt;
  if (kind === 'civil' && e.town !== undefined && e.town < 100 && placeKind(e.town) === 'hamlet' && veilleur(s, e.town) === i) return 'v';
  return kind;
}
// Ce PNJ est-il de garde en ce moment (activité 'watch' de son quart) ?
export function onWatch(s, i, n = getNpc(s, i, O)) {
  const k = wardKind(s, i, n, 'civil'), sh = WATCH_SCHED[k];
  return !!sh && !(n.bitFlags & (FL.DEAD | FL.PRISON)) && !!(n.bitFlags & FL.ALIVE) && schedAt(sh, s.minute, i, s.seed | 0) === 'watch';
}
export const dozing = (s, i) => !!(s.wd && s.wd.doze[i] > s.tick);
export const night = (s) => s.minute >= 20 * 60 || s.minute < WARD.dawn * 60;

// Vigilance : une alerte la fait monter, les jours calmes l'usent. Retourne la nouvelle valeur.
export function raiseWard(s, id, dv = WARD.vigil) {
  const m = state(s, id); m[0] = Math.max(0, Math.min(100, m[0] + dv)); if (dv > 0) m[2] = s.day;
  return m[0];
}

// Le héros paie un renfort au guet (sergent, capitaine) : torches et braseros, un guetteur de plus, cor et chiens.
export function fundWard(s, id, payer = s.playerIdx) {
  const m = state(s, id), u = m[1]; if (u >= 3) return { ok: false, text: 'Le guet ne saurait être mieux tenu.' };
  const cost = WARD.fund[u + 1], p = getNpc(s, payer, N); if (p.copper < cost) return { ok: false, text: `Il faudrait ${cost} cuivres pour ${UPGRADE_FR[u + 1]}.` };
  setNpc(s, payer, { copper: p.copper - cost }); m[1] = u + 1;
  s.events.push({ t: 'ward', k: 'fund', p: id, u: m[1], tick: s.tick });
  return { ok: true, text: `Le guet aura ${UPGRADE_FR[m[1]]}.`, cost };
}

// Force du guet d'un lieu (pour les fils voisins : raids, bandes, sièges) : gardes vivants pondérés par le niveau et l'enceinte.
// wardStrength.more (merc_tick.installMercs) : les épées louées par ce bourg veillent avec le guet.
export function wardStrength(s, id) {
  const w = wardOf(s, id); let g = 0;
  for (let i = 0; i < s.npcCount; i++) { const e = s.ext[i]; if (e && e.town === id && e.qt !== undefined) { const n = getNpc(s, i, N); if (n.bitFlags & FL.ALIVE && !(n.bitFlags & FL.HOSTILE)) g++; } }
  const t = placeById(id);
  return Math.round((g + (wardStrength.more ? wardStrength.more(s, id) : 0)) * (1 + w.lvl / 2) + (t && t.walls && t.walls.length ? 6 : 0) + w.u * 2);
}

// Une fois par jour : la vigilance retombe, les nouveaux gardes reçoivent leur quart, un bourg souvent alerté se paie des braseros.
export function stepWardDay(s) {
  const m = (s.w && s.w.wd) || {};
  for (const id in m) {
    const r = m[id]; if (s.day - r[2] > 1) r[0] = Math.max(0, r[0] - WARD.forget);
    if (r[0] >= 60 && r[1] < 1 && +id < 100) { r[1] = 1; s.events.push({ t: 'ward', k: 'fund', p: +id, u: 1, town: 1, tick: s.tick }); }
    if (!r[0] && !r[1] && !r[3] && !r[4]) delete m[id]; // [3] [4] : ce que le guet a appris (ward_adapt.js)
  }
  stepAdaptDay(s); assignWatch(s);
  if (s.wd) { s.wd.doze = {}; s.wd.sus = {}; }
}
