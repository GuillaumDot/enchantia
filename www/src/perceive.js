// www/src/perceive.js — Les sens de chaque être et qui voit qui le premier (pur, 0 DOM/Three/aléa). Même règle pour tous, héros compris.
// Chacun a ses yeux (jour, nuit) et ses oreilles, selon son espèce (le loup voit la nuit et entend loin, le sanglier voit mal, le cerf
// entend tout), son corps (âge, ivresse, épuisement), son passé et son tempérament (le braconnier a l'œil, le berger voit de nuit, le
// déserteur dort l'oreille tendue, le rêveur n'entend rien), ce qu'il a appris (Traque) et ce qui l'aide : collyre de safran (buf eye),
// sens du Cercle (on « sent » une présence à travers bois et nuit). En face, chacun fait plus ou moins de bruit (course, armure, charge,
// bourse qui tinte ; neige et pluie étouffent) et se cache plus ou moins (posture, couvert, Traque, pas de loup). Un être qui veut passer
// inaperçu (assassin, voleur, comploteur : sneak) avance plus lentement mais se voit et s'entend à peine. Rien n'est sauvegardé ;
// ext.sneak (jusqu'à quel tick) peut être posé par n'importe quel fil (royaume, causes, quêtes).
import { MATH_CAPS } from './data_world.js';
import { ARMOR_MATRIX } from './data_gear.js';
import { getNpc, hash2D } from './state.js';
import { getCell } from './grid.js';
import { discLevel, D } from './disciplines.js';
import { traitsOf } from './hero_traits.js';
import { ask } from './judge_links.js';

const FL = MATH_CAPS.FLAGS, Q = {}, V = {}, OUT = { eye: 0, ear: 0, magic: 0 };
// [yeux de jour, yeux de nuit, oreilles] en cases ; bêtes : loup, sanglier, ours, cerf ; bétail
export const SENSE = Object.freeze({ human: [5, 4, 3], beast: [[6, 6, 6], [3, 3, 5], [4, 3, 5], [7, 5, 8]], kind: [4, 2, 4] });
// vitesses (cases/s) : marche, course ; bêtes dans le même ordre ; pas de loup = marche x sneak
export const PACE = Object.freeze({ human: [1, 2], beast: [[1.2, 2.6], [1, 2.4], [1, 2], [1.2, 3.2]], kind: [0.8, 1.4], sneak: 0.6 });
export const EYES = Object.freeze({ rate: 1.5, still: 0.6, moving: 1.3, traque: 25, fade: 0.2, gift: 16 });
const ORI = { poacher: [1, 0, 0, 0.5], shepherd: [0, 1, 0, 0], sailor: [1, 0, 0, 0], miner: [0, 1, 0, 0], deserter: [0, 0, 1, 0], orphan: [0, 0, 0, 0.5] }; // œil, œil de nuit, oreille, discrétion
const TMP = { wary: [0, 0, 1], dreamy: [-1, -1, -1], curious: [0.5, 0, 0] };
export const isNight = (s) => s.minute < 360 || s.minute >= 1260;
const cheb = (a, b) => Math.max(Math.abs(a.gridX - b.gridX), Math.abs(a.gridY - b.gridY));

// La case (x, y) cache-t-elle celui qui s'y tient ? Broussailles, roseaux (couvert 1) sous lui, ou arbre, mur (couvert 2-3) tout contre.
export function inCover(s, x, y) {
  if (!s.grid) return false;
  if (((getCell(s.grid, x, y) >> 10) & 3) === 1) return true;
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if ((dx || dy) && ((getCell(s.grid, x + dx, y + dy) >> 10) & 3) >= 2) return true;
  return false;
}

// Les sens de l'être i : { eye, ear, magic } en cases (objet réutilisé). magic : présence sentie à travers couvert, nuit et discrétion.
export function sensesOf(s, i) {
  const n = getNpc(s, i, Q), e = s.ext[i] || {}, f = n.bitFlags, night = isNight(s), o = OUT;
  const b = f & FL.BEAST ? (e.kind ? SENSE.kind : SENSE.beast[n.beastVar & 3]) : SENSE.human;
  o.eye = night ? b[1] : b[0]; o.ear = b[2]; o.magic = 0;
  if (!(f & FL.BEAST)) {
    const tr = traitsOf(s, i), a = ORI[tr.origin.k], t = TMP[tr.temper.k], h = (hash2D(n.entityId | 0, 0x5E5E, 0) >>> 0) % EYES.gift;
    if (a) { o.eye += a[0] + (night ? a[1] : 0); o.ear += a[2]; }
    if (t) { o.eye += t[0]; o.ear += t[2]; }
    if (h === 0) o.eye += 2; else if (h === 1) o.ear += 2; // œil de faucon, oreille fine : un sur seize
    if ((((e.cls ?? n.primaryDisc) | 0) & 7) === 1) o.eye += 1; // éclaireur
    o.eye += Math.floor(discLevel(s, i, D.TRAQUE) / EYES.traque);
    const c = discLevel(s, i, D.CERCLE); if (c >= 25) o.magic = 2 + Math.floor(c / 20); // sens du Cercle
    if ((n.ageLife & 7) >= 4) { o.eye -= 1; o.ear -= 1; }
  } else if (e.boss) { o.eye += 2; o.ear += 2; }
  const buf = e.buf && e.buf.eye; if (buf && buf[1] > s.tick) o.eye += Math.min(4, 1 + (buf[0] >> 1)); // collyre de safran : la vue porte plus loin
  if ((n.intox | 0) > 100) { o.eye -= 2; o.ear -= 1; }
  if (n.fatigue > 190) o.eye -= 1;
  if (s.weather === 2 || s.weather === 3) { o.ear -= s.weather - 1; o.eye -= s.weather === 3 ? 1 : 0; } // la pluie couvre les pas, l'orage la vue
  if (f & FL.ASLEEP) { o.eye = 0; o.ear = Math.max(0, o.ear - (traitsOf(s, i).temper.k === 'wary' ? 1 : 3)); } // endormi : seul un bruit fort le réveille
  o.eye = Math.max(1, o.eye); o.ear = Math.max(0, o.ear); return o;
}

// Veut-il passer inaperçu ? Pas de loup posé par un fil (ext.sneak : assassin, voleur, comploteur) ou embuscade en cours (threat.js).
export const sneaking = (s, i) => ((s.ext[i] || {}).sneak | 0) > s.tick || !!(s.th && s.th[i] && s.th[i].m === 'stalk');
export function sneak(s, i, ticks = 600) { const e = s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 }); e.sneak = s.tick + ticks; return e.sneak; }

// Bruit que fait i (cases d'oreille en plus) : course, armure, charge, bourse ; moins accroupi, couché, à pas de loup, dans la neige.
export function noiseOf(s, i, sprint = false) {
  const n = getNpc(s, i, V), e = s.ext[i] || {}, a = ARMOR_MATRIX[(e.gear || {}).armor], me = i === s.playerIdx;
  let v = (sprint ? 4 : 0) - ((n.posture | 0) % 3) - (sneaking(s, i) ? 2 : 0) + (a ? (a.base === 'plate' ? 2 : a.base === 'mail' ? 1 : 0) : 0) + ((n.carryGrams | 0) > 25000 ? 1 : 0);
  if (me ? s.wt && s.wt.jingle : (n.copper | 0) > 200) v += 1; // une bourse lourde tinte
  if (me && s.wt && s.wt.hush && !sprint) v -= 1; // la neige étouffe les pas (tracks.js)
  return v;
}

// Discrétion de i à l'œil : 0 très voyant, ~1 caché, 2 et plus quasi invisible. stalk : il avance à pas de loup.
export function stealthOf(s, i, n = getNpc(s, i, V), stalk = false) {
  let v = (inCover(s, n.gridX, n.gridY) ? 1 : 0) + [0, 2, 3][(n.posture | 0) % 3];
  if (n.bitFlags & FL.BEAST) v += (n.beastVar & 3) === 2 ? -0.5 : (n.beastVar & 3) === 0 ? 0.5 : 0; // l'ours se voit de loin, le loup se fond dans le sous-bois
  else { const a = ORI[traitsOf(s, i).origin.k]; v += discLevel(s, i, D.TRAQUE) / 40 + (a ? a[3] : 0); }
  return v + (stalk || sneaking(s, i) ? 1 : 0);
}

// À quelle distance l'observateur o remarque-t-il i ? Ce qu'il voit, ce qu'il entend, ce qu'il sent (Cercle, sang pour une bête).
export function noticeR(s, o, i, sprint = false) {
  const S = sensesOf(s, o), eye = S.eye, ear = S.ear, mag = S.magic, nose = getNpc(s, o, V).bitFlags & FL.BEAST ? 2 * (ask('bloodScent', s, i) | 0) : 0;
  return Math.max(0, Math.round(Math.max(eye - stealthOf(s, i), ear + nose + noiseOf(s, i, sprint), mag)));
}
// Portée des yeux de l'être i (le héros en général), en cases, sans tenir compte de celui qu'il regarde.
export function sightOf(s, i) { return Math.max(sensesOf(s, i).eye, OUT.magic); }

// Vitesse de i en cases par seconde : 'walk', 'run' ou 'sneak'. Espèce, forme, charge, armure, jambe blessée, sang perdu, épuisement.
export function speedOf(s, i, k = 'run') {
  const n = getNpc(s, i, V), e = s.ext[i] || {}, f = n.bitFlags, b = f & FL.BEAST ? (e.kind ? PACE.kind : PACE.beast[n.beastVar & 3]) : PACE.human;
  let v = k === 'run' ? b[1] : b[0] * (k === 'sneak' ? PACE.sneak : 1);
  if (!(f & FL.BEAST)) { const a = ARMOR_MATRIX[(e.gear || {}).armor]; v *= 1 + ((n.bodyFitness | 0) - 100) / 600 - (a ? a.grams / 80000 : 0) - Math.min(0.3, (n.carryGrams | 0) / 100000); }
  if (n.injuryFlags & 12) v *= 0.55; if (n.hp < n.maxHp * 0.35) v *= 0.8; if (n.fatigue > 190) v *= 0.75;
  return Math.max(0.3, Math.round(v * 100) / 100);
}

// Un pas de repérage de i par l'observateur o (t = sa fiche dans s.th, d = distance). true quand o vient de le repérer.
export function spot(s, o, i, n, t, d, dt, moving) {
  if (t.see >= 1) return false;
  const shown = t.st >= 2 && t.m !== 'stalk', r = shown ? sightOf(s, o) + 2 : noticeR(s, o, i, false); // celui qui se montre se voit de loin
  if (d > Math.max(1, r)) { t.see = Math.max(0, t.see - dt * EYES.fade); return false; }
  const k = (1 + discLevel(s, o, D.TRAQUE) / 50) * (moving ? EYES.moving : EYES.still) * (shown ? 3 : 1);
  t.see = d <= 1 ? 1 : Math.min(1, t.see + dt * EYES.rate * k / d);
  return t.see >= 1;
}

// L'être i peut-il approcher sans être vu de l'observateur o (pas encore repéré, et discret là où il est) ?
export const canHide = (s, o, i, n, t) => t.see < 0.5 && noticeR(s, o, i, false) < cheb(n, getNpc(s, o, V)) + 1 && stealthOf(s, i, n, true) >= 1;
// i vient-il de bouger depuis le dernier regard (t.x, t.y) ? Met la position à jour.
export function moved(t, n) { const m = t.x !== n.gridX || t.y !== n.gridY; t.x = n.gridX; t.y = n.gridY; return m; }
