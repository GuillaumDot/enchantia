// www/src/mind_will.js — Ce qui fait qu'un habitant veut, peut et aime (pur, 0 DOM/Three/aléa, rien de sauvegardé hors du carnet
// des services rendus). Volonté = tempérament (hero_traits, même table que le héros) + métier + rang + bourse : le téméraire prend la
// traque, l'économe compte, le pieux va prier, le curieux part apprendre, le riche ne court pas après dix cuivres. Capacités = ce
// qu'il porte (outils, arme, de quoi soigner), son niveau, ses PV : on ne part pas chasser l'ours avec un couteau. Affinités = liens
// du sang et du foyer, voisinage, métier, caractère, et services rendus (carnet s.w.af, 64 lignes au plus, s'efface avec le temps).
import { MATH_CAPS } from './data_world.js';
import { WEAPON_MATRIX, BEAST_TRAITS } from './data_gear.js';
import { getNpc, hash2D } from './state.js';
import { npcRole } from './npc_look.js';
import { traitsOf } from './hero_traits.js';
import { beastKind } from './herd.js'; import { FAUNA, faunaTraits } from './fauna.js';
import { useEnv } from './interact_env.js';
import { mask } from './mind_links.js';
import { LGD, lgdSheet } from './lgd_data.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {};
export const WILL = Object.freeze({ rich: 90, poor: 8, ledger: 48, fade: 0.96, foes: ['wolf', 'boar', 'bear', 'stag', 'bandit'] });
// Tempérament -> [courage, appât du gain, paresse, bonté, piété, curiosité] (0..1). Absent = 0,45 0,4 0,35 0,4 0,2 0,3.
const TEMPER = {
  stoic: [0.6, 0.4, 0.25, 0.4, 0.4, 0.2], hot: [0.8, 0.45, 0.3, 0.3, 0.15, 0.3], wary: [0.2, 0.45, 0.35, 0.35, 0.2, 0.3], bold: [0.9, 0.45, 0.3, 0.4, 0.15, 0.4],
  gentle: [0.25, 0.2, 0.35, 0.9, 0.4, 0.35], proud: [0.7, 0.55, 0.3, 0.3, 0.2, 0.3], sly: [0.45, 0.9, 0.35, 0.2, 0.1, 0.35], dreamy: [0.3, 0.3, 0.7, 0.5, 0.3, 0.7],
  thrifty: [0.35, 0.75, 0.25, 0.35, 0.25, 0.2], hardy: [0.6, 0.4, 0.1, 0.4, 0.2, 0.3], jovial: [0.5, 0.35, 0.5, 0.7, 0.25, 0.4], grim: [0.6, 0.4, 0.2, 0.3, 0.2, 0.1],
  pious: [0.4, 0.2, 0.3, 0.8, 1, 0.3], curious: [0.45, 0.35, 0.3, 0.45, 0.2, 1], greedy: [0.45, 0.6, 0.5, 0.35, 0.2, 0.3], loyal: [0.6, 0.3, 0.25, 0.7, 0.3, 0.25]
};
// Métier -> retouches (courage, gain, paresse, bonté, piété, curiosité).
const ROLE = { hunter: [0.25, 0, -0.1, 0, 0, 0.1], scout: [0.2, 0, -0.1, 0, 0, 0.2], guard: [0.25, 0, 0, 0.05, 0, 0], merc: [0.25, 0.2, 0, -0.1, 0, 0], priest: [0, -0.2, 0, 0.25, 0.5, 0.1],
  merchant: [-0.1, 0.25, 0, 0, 0, 0.1], scholar: [-0.1, 0, 0, 0, 0, 0.4], farmer: [0, 0, -0.05, 0.05, 0.1, -0.1], smith: [0.05, 0.1, -0.1, 0, 0, 0] };
const SPECIES = { wolf: 1, boar: 1.2, bear: 2.2, stag: 0.5, bandit: 1 }; // ce que pèse une proie face à un homme de même niveau
const cl = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// Volonté de l'habitant i : { brave, greed, sloth, kind, pious, curious, role, rich, poor } (0..1, plus la bourse).
export function willOf(s, i) {
  const n = getNpc(s, i, N), e = s.ext[i] || {}, role = npcRole(n, e), t = TEMPER[traitsOf(s, i).temper.k] || [0.45, 0.4, 0.35, 0.4, 0.2, 0.3], r = ROLE[role] || [0, 0, 0, 0, 0, 0];
  const lv = Math.min(0.2, (n.level | 0) / 60), c = n.copper | 0;
  return { brave: cl(t[0] + r[0] + lv), greed: cl(t[1] + r[1] - (c > WILL.rich ? 0.2 : 0)), sloth: cl(t[2] + r[2] + (c > WILL.rich ? 0.15 : 0)), kind: cl(t[3] + r[3]),
    pious: cl(t[4] + r[4]), curious: cl(t[5] + r[5]), role, rich: c > WILL.rich, poor: c < WILL.poor };
}

// Arme portée : { key, dmg, acc, range }.
function weapon(s, i) {
  const e = s.ext[i] || {}, k = (!e.bare && e.gear && e.gear.weapon) || 'fists', w = WEAPON_MATRIX[k] || WEAPON_MATRIX.fists;
  return { key: k, dmg: w.dmg, acc: w.acc | 0, range: w.range | 0 };
}

// Capacités de l'habitant i : outils des gestes de récolte (mêmes règles que le héros : interact_env), arme, niveau, PV, soins.
export function capOf(s, i) {
  const n = getNpc(s, i, N), e = s.ext[i] || {}, w = weapon(s, i), t = {};
  for (const k of ['chop', 'gather', 'mine', 'fish', 'skin']) t[k] = useEnv.toolFor(s, i, k) !== null;
  const force = mask('forceOf', s, i); // poids et force (fil voisin) : un costaud frappe plus fort
  return { tools: t, w, lvl: n.level | 0, hp: n.hp, maxHp: n.maxHp, care: (e.inv && (e.inv.bandage | 0)) || 0, dmg: Math.round(w.dmg * (1 + (n.level | 0) / 20) * (force > 0 ? Math.min(1.3, 0.8 + force / 200) : 1)) };
}

// Ce que vaut une proie (bête ou brigand) : { hp, dmg, flee, k }.
export function preyOf(s, j) {
  const n = getNpc(s, j, O);
  if (!(n.bitFlags & FL.BEAST)) { const w = weapon(s, j); return { hp: n.hp, dmg: Math.round(w.dmg * (1 + (n.level | 0) / 20)), flee: false, k: 'bandit' }; }
  const k = beastKind(n, s.ext[j]), T = faunaTraits(s.ext[j]) || BEAST_TRAITS[k]; // les espèces de fauna.js ont leurs propres crocs
  const T2 = lgdSheet(n, s.ext[j]), d = T ? T.dmg[Math.min(2, n.stage | 0)] : 6; if (T2) return { hp: n.hp, dmg: Math.round(d * LGD.dmg), flee: !T2.war, k, lgd: LGD.duel }; // une bête légendaire : ses crocs, et son sang-froid
  return { hp: n.hp, dmg: d, flee: !!(T && T.flee), k };
}

// Issue prévue d'une traque de i contre j (sans rien écrire) : { win, cost } — coups à donner, PV qu'il en coûtera.
export function odds(s, i, j) {
  const c = capOf(s, i), p = preyOf(s, j), acc = 0.55 + Math.min(0.3, c.lvl * 0.02) + (c.w.acc / 100) + (odds.know ? odds.know(s, i, p.k) : 0), hits = Math.ceil(p.hp / Math.max(1, c.dmg * acc));
  const free = c.w.range > 1 ? 2 : 0, back = p.flee ? 0.25 : 0.6, cost = Math.max(0, hits - free) * p.dmg * back * (SPECIES[p.k] || (FAUNA[p.k] ? 0.35 + FAUNA[p.k].wit.worth / 16 : 1)) / (odds.share ? odds.share(s, i) : 1); // odds.share : en troupe (expedition.js)
  return { win: cost < c.hp - 10, cost: Math.round(cost), hits };
}

// Le risque est-il acceptable pour lui ? (le téméraire risque la moitié de ses PV, le craintif un cinquième)
export function dares(s, i, j, w = willOf(s, i)) {
  const o = odds(s, i, j), c = capOf(s, i);
  return o.win && o.cost <= c.hp * (0.18 + w.brave * 0.45) * (dares.mem ? dares.mem(s, i, j) : 1); // dares.mem : le vécu (scars.js)
}

const pair = (a, b) => (a < b ? a * 4096 + b : b * 4096 + a);
const book = (s) => { const w = s.w || (s.w = {}); return w.af || (w.af = []); }; // [id a, id b, valeur, jour] : a doit (ou en veut) à b (entityId : un index se recycle)
const idOf = (s, i) => getNpc(s, i, O).entityId | 0;

// Affinité de a pour b (-100..100) : sang, foyer, voisinage, métier, caractère, services rendus.
export function affOf(s, a, b) {
  if (a === b) return 100;
  const ea = s.ext[a] || {}, eb = s.ext[b] || {};
  let v = 0;
  if (ea.spouse === b) v += 70;
  if ((ea.children || []).includes(b) || (ea.parents || []).includes(b) || ea.kin === b || eb.kin === a) v += 55;
  if (ea.house && eb.house && ea.house[0] === eb.house[0] && ea.house[1] === eb.house[1]) v += 20;
  if (ea.town !== undefined && ea.town === eb.town) v += 10;
  if (ea.job && ea.job === eb.job) v += 6;
  v += ((hash2D(pair(a, b), 0x6af, s.seed | 0) >>> 0) % 31) - 15; // caractères qui s'accordent, ou pas
  v += ((ea.affection || {})[b] | 0) >> 1;
  if (s.w && s.w.af && s.w.af.length) { const A = idOf(s, a), Bi = idOf(s, b); for (const r of s.w.af) if (r[0] === A && r[1] === Bi) v += r[2] * Math.pow(WILL.fade, Math.max(0, s.day - r[3])); }
  if (affOf.mem) v += affOf.mem(s, a, b) * 0.6; // ce que a retient des actes de b : meurtre, vol, vie sauvée (memo.feelOf)
  if (affOf.look) v += affOf.look(s, a, b); // ce que a voit de b : sa mise, sa crasse, son arme, son rang, son cran (impress.js)
  return Math.max(-100, Math.min(100, Math.round(v)));
}

// Note au carnet : a doit dv à b (service rendu > 0, tort < 0). Le carnet garde les 64 dettes les plus fortes.
export function favor(s, a, b, dv) {
  const B = book(s), A = idOf(s, a), Bi = idOf(s, b); let r = B.find((x) => x[0] === A && x[1] === Bi);
  if (r) { r[2] = Math.round(r[2] * Math.pow(WILL.fade, Math.max(0, s.day - r[3])) + dv); r[3] = s.day; }
  else B.push(r = [A, Bi, Math.round(dv), s.day]);
  if (B.length > WILL.ledger) { B.sort((x, y) => Math.abs(y[2]) * Math.pow(WILL.fade, s.day - y[3]) - Math.abs(x[2]) * Math.pow(WILL.fade, s.day - x[3])); B.length = WILL.ledger; }
  return r[2];
}

// Rôle des vivants, refait à chaque heure de jeu (un seul parcours de l'île) : { h, role: { merchant: [idx…] }, kind: { wolf: [idx…], bandit: [idx…] } }.
// Les recherches d'étal, de prêtre, de maître ou de proie ne parcourent plus que leur liste (et vérifient que l'être vit encore).
export function rollOf(s) {
  const h = s.day * 24 + (s.minute / 60 | 0); if (s.mroll && s.mroll.h === h && s.mroll.n === s.npcCount) return s.mroll;
  const R = { h, n: s.npcCount, role: {}, kind: {} }, put = (o, k, j) => (o[k] || (o[k] = [])).push(j);
  for (let j = 0; j < s.npcCount; j++) {
    const n = getNpc(s, j, N), f = n.bitFlags, e = s.ext[j]; if (!(f & FL.ALIVE) || f & FL.PLAYER) continue;
    if (f & FL.BEAST) { if (!(e && (e.follow || e.tamed || e.farm !== undefined || e.boss || e.lgd))) put(R.kind, beastKind(n, e), j); continue; }
    if (f & FL.HOSTILE) { put(R.kind, 'bandit', j); continue; }
    if (e && !e.follow) put(R.role, npcRole(n, e), j);
  }
  return (s.mroll = R);
}
