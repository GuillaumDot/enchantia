// www/src/initiative.js — Initiative propre à chaque être (pur, 0 DOM/Three/aléa). Le plus vif agit le premier : l'ordre des tours
// du combat tactique n'est plus l'ordre des index (le héros jouait presque toujours d'abord) mais celui des réflexes. Celui qui choisit
// d'attaquer prend un temps d'avance (INIT.open) ; un plus vif que lui le voit venir et frappe quand même avant. Celui qui ne l'a pas vu
// venir (endormi, pris sur le vif, embuscade) joue après tous les autres, sans parade jusqu'à son tour et avec la moitié de ses PA.
// Même règle pour tous : héros, habitants, brigands, bêtes. État transitoire : s.pre (qui ouvre, ~3 s), cb.pre, cb.sur ; rien n'est sauvegardé.
import { MATH_CAPS } from './data_world.js';
import { WEAPON_MATRIX, ARMOR_MATRIX } from './data_gear.js';
import { getNpc, hash2D } from './state.js';
import { discLevel, D } from './disciplines.js';
import { hiding, noticed } from './perceive.js';
import { faunaOf } from './fauna.js';
import { lgdSheet } from './lgd_data.js';

const FL = MATH_CAPS.FLAGS, N = {}, O = {};
// base humaine, bêtes [loup, sanglier, ours, cerf], bétail, chef ; avance de l'agresseur ; PA du surpris ; mots de la fiche
export const INIT = Object.freeze({ human: 10, beast: [14, 12, 9, 15], kind: 6, boss: 3, cub: -3, open: 4, keep: 30, surAp: 0.5,
  words: [[20, 'fulgurant'], [15, 'vif'], [10, 'prompt'], [6, 'posé'], [0, 'lent']] });
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));

// Initiative de l'être i (1 à ~30) : espèce ou réflexes appris (Mêlée, Tir, Traque), rang, corps (forme, graisse, âge), ce qu'il porte
// (lame lourde, armure, charge), puis ce que le corps permet aujourd'hui (jambe blessée, sang perdu, épuisement, ivresse).
export function initOf(s, i) {
  const n = getNpc(s, i, N), e = s.ext[i] || {}, f = n.bitFlags; if (!(f & FL.ALIVE)) return 0;
  let v;
  if (f & FL.BEAST) v = (faunaOf(e) ? faunaOf(e).wit.init : e.kind ? INIT.kind : INIT.beast[n.beastVar & 3]) + Math.min(6, (n.level | 0) >> 1) + (e.boss ? INIT.boss : e.lgd ? lgdSheet(n, e).init : 0) + ((n.stage | 0) ? 0 : INIT.cub);
  else {
    const g = e.gear || {}, w = WEAPON_MATRIX[g.weapon], a = ARMOR_MATRIX[g.armor];
    v = INIT.human + Math.max(discLevel(s, i, D.MELEE), discLevel(s, i, D.TIR), discLevel(s, i, D.TRAQUE)) / 10 + Math.min(5, (n.level | 0) / 3)
      + ((n.bodyFitness | 0) - 100) / 25 - Math.max(0, (n.bodyFat | 0) - 140) / 30;
    if (w) v -= Math.max(0, w.grams - 1500) / 1000; // une grande lame se lève moins vite qu'une dague
    if (a) v -= a.grams / 8000; // la plate pèse sur chaque geste, le gambison presque pas
    v -= Math.min(4, (n.carryGrams | 0) / 10000); // le sac sur le dos
    const age = n.ageLife & 7; if (age >= 4) v -= 3; else if (age < 3) v -= 2;
  }
  if (n.injuryFlags & 12) v -= 4; // une jambe en moins ou brisée
  if (n.injuryFlags & 32) v -= 2; // il saigne
  if (n.hp < n.maxHp * 0.35) v -= 3;
  if (n.fatigue > 190) v -= 3; else if (n.fatigue > 128) v -= 1;
  if ((n.intox | 0) > 100) v -= 3;
  return Math.max(1, Math.round(v * 10) / 10);
}
export const initWord = (v) => INIT.words.find((w) => v >= w[0])[1];
// a agit-il avant b ? bonus : avance de a (il a choisi le moment). À égalité, a.
export const quicker = (s, a, b, bonus = 0) => initOf(s, a) + bonus >= initOf(s, b);

// i sait-il que j est là, prêt à se battre ? Endormi : non. Le héros, d'après la perception de l'être (threat.js, s.th) et ce qu'il a
// repéré lui-même (see) ; entre habitants, une réaction en cours (alarme, chasse, fuite) ou j tout contre lui et pas dans son dos.
export function awareOf(s, i, j) {
  if (i < 0 || j < 0) return true;
  const n = getNpc(s, i, N); if (n.bitFlags & FL.ASLEEP) return false;
  if (n.bitFlags & FL.COMBAT || ((s.ext[i] || {}).prov | 0) > s.tick) return true;
  if (j === s.playerIdx) { const t = s.th && s.th[i]; return !!t && (t.sus >= 1 || t.st >= 2 || !!t.m); }
  if (i === s.playerIdx) { const t = s.th && s.th[j]; return !t || t.see >= 1 || (t.st >= 2 && t.m !== 'stalk'); }
  const r = s.react && s.react[i], o = s.eco && s.eco[i];
  if ((r && r.t > s.tick && (r.tg === j || r.act === 'shelter')) || (o && (o.tg === j || o.st === 'flee'))) return true;
  if (hiding(s, j)) return noticed(s, i, j); // qui se glisse sans bruit : seul le remarque plus fort que lui en détection (perceive.js)
  return cheb(n, getNpc(s, j, O)) <= 1 || (hash2D(i, j, s.tick >> 6) >>> 0) % 3 > 0; // deux fois sur trois on entend venir l'autre
}

// Qui ouvre le combat (avant enterCombat) : by attaque on ; sur = ceux qu'il prend au dépourvu (calculé tant que le sommeil se voit).
export function opener(s, by, on, sur) { s.pre = { by, on, tick: s.tick, sur: sur || (on >= 0 && !awareOf(s, on, by) ? [on] : []) }; return s.pre; }

// Avant que la bulle ne réveille tout le monde : les dormeurs et les pris au dépourvu (lus dans s.pre s'il est frais).
export function preCombat(s, inn) {
  const P = s.pre && s.tick - s.pre.tick <= INIT.keep ? s.pre : null, sur = {};
  for (const i of inn) if (getNpc(s, i, N).bitFlags & FL.ASLEEP) sur[i] = 1;
  if (P) for (const i of P.sur || []) sur[i] = 1;
  s.pre = null; return { by: P ? P.by : -1, on: P ? P.on : -1, sur };
}

// Range la bulle par initiative (la plus haute d'abord ; l'agresseur prend INIT.open ; les surpris à la fin). cb.pre = { by, on, sur, first }.
export function seize(s, cb, pre) {
  const P = pre || { by: -1, on: -1, sur: {} }, sc = {}, rx = cb.rx || (cb.rx = { face: {}, used: {}, watch: {} });
  cb.sur = {};
  for (let k = 0; k < cb.n; k++) {
    const i = cb.slots[k], late = !!P.sur[i] && i !== P.by;
    sc[i] = initOf(s, i) + (i === P.by ? INIT.open : 0) + ((hash2D(i, s.tick, s.seed) >>> 0) % 3) * 0.3 - (late ? 100 : 0);
    if (late) { cb.sur[i] = 1; rx.used[i] = 1; } // pris au dépourvu : pas de parade, de riposte ni de vigilance avant son premier tour
  }
  const order = Array.from(cb.slots.subarray(0, cb.n)).sort((a, b) => sc[b] - sc[a] || a - b);
  for (let k = 0; k < cb.n; k++) cb.slots[k] = order[k];
  cb.turn = 0; turnSurprise(s, cb);
  cb.pre = { by: P.by, on: P.on, sur: Object.keys(cb.sur).map(Number), first: cb.n ? cb.slots[0] : -1 };
  return cb.pre;
}

// Début du tour de cb.turn (combat.endTurn) : le surpris n'a que la moitié de ses PA à son premier tour.
export function turnSurprise(s, cb) {
  const i = cb.slots[cb.turn]; if (!cb.sur || !cb.sur[i]) return false;
  cb.ap[cb.turn] = Math.ceil(MATH_CAPS.AP_TURN * INIT.surAp); delete cb.sur[i]; return true;
}
