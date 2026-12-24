// www/src/ghost_mind.js — L'âme d'un fantôme (pur, headless). Son humeur suit le caractère du vivant (hero_traits) : un doux reste
// bienveillant, un taciturne insensible, un sanguin malveillant ; un brigand mort garde le sang sur les mains et monte d'un cran,
// jusqu'au meurtre. Il reste lié à ses os : un périmètre qu'il ne quitte pas. Il se tient coi, sauf s'il veut nuire ; seul un être
// doué pour le Cercle ou très croyant le discerne alors (sightOf). Rien de sauvegardé ici : l'humeur est rangée dans la fiche.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { traitsOf, TEMPERS } from './hero_traits.js';
import { discLevel, D } from './disciplines.js';

const FL = MATH_CAPS.FLAGS, N = {};
export const MOOD = Object.freeze({ KIND: 0, COLD: 1, MEAN: 2, MURDER: 3 });
export const MOOD_FR = Object.freeze(['bienveillant', 'insensible', 'malveillant', 'meurtrier']);
export const moodWord = (m, fem) => (fem ? ['bienveillante', 'insensible', 'malveillante', 'meurtrière'] : MOOD_FR)[m];
export const REACH = Object.freeze([4, 3, 8, 10]); // périmètre autour de ses os, en cases, selon l'humeur
export const SIGHT = Object.freeze({ SENSE: 10, SEE: 25 }); // sentir une présence ; voir celui qui se tient coi
const BASE = { gentle: 0, jovial: 0, loyal: 0, pious: 0, dreamy: 0, curious: 0, stoic: 1, grim: 1, thrifty: 1, wary: 1, hardy: 1, greedy: 1, hot: 2, proud: 2, sly: 2, bold: 2 };
const ROLE_TMP = { chapelain: 'pious', sacristain: 'pious', 'pèlerine': 'pious', sonneur: 'pious', pillard: 'hot', capitaine: 'proud', chevalier: 'proud', vieille: 'grim' };
const CRUEL = ['hot', 'proud', 'sly', 'bold'];

// Humeur d'un mort : tmp = clé de tempérament du vivant ; outlaw = il tuait de son vivant (brigand, pillard).
export function moodOf(tmp, outlaw) {
  const m = BASE[tmp] ?? MOOD.COLD;
  return outlaw ? Math.min(MOOD.MURDER, m + 1) : m;
}
// La zone où il est tombé pèse sur lui : au Foyer (Z1), les morts ne sont que tristes ; dans les Ruines et au-delà (Z4, Z5), aucun ne pardonne.
moodOf.zone = (z, m) => (z >= 4 ? Math.max(MOOD.MEAN, m) : z <= 1 ? Math.min(MOOD.COLD, m) : m);
moodOf.more = (z) => (z === 4 ? 1 : 0); // Z4, le pays des Esprits : un mort de plus se relève par ruine
// Tempérament d'un mort des ruines (sans fiche de PNJ) : son métier d'abord pour quelques-uns, sinon la graine du lieu.
export function ruinTemper(h, k, role) {
  if (role === 'pillard') return CRUEL[(hash2D(h, k, 0x7e1) >>> 0) % CRUEL.length];
  const u = (hash2D(h, k, 0x7e3) >>> 0) % 100;
  return ROLE_TMP[role] && u < 60 ? ROLE_TMP[role] : TEMPERS[(hash2D(h, k, 0x7e5) >>> 0) % TEMPERS.length].k;
}
// Humeur d'un PNJ mort pendant la partie (lu à sa mort, puis gardé dans la fiche).
export const npcMood = (s, i) => moodOf(traitsOf(s, i).temper.k, !!(getNpc(s, i, N).bitFlags & FL.HOSTILE));

// Regard sur l'invisible, 0 à 100 : le Cercle (discipline de magie), ou la foi (Pieux, novice, pèlerin, prières dites aux morts,
// relique au sac). Ce qui se gagne : ext.spi monte à chaque prière ou sépulture donnée à un mort (ghost_talk).
export function sightOf(s, i) {
  if (i < 0) return 0;
  const e = s.ext[i] || {}, t = traitsOf(s, i), inv = e.inv || {};
  const faith = (t.temper.k === 'pious' ? 30 : 0) + (t.origin.k === 'novice' || t.origin.k === 'pilgrim' ? 15 : 0) + Math.min(30, e.spi | 0) + ((inv.relic | 0) > 0 ? 10 : 0);
  return Math.max(discLevel(s, i, D.CERCLE), faith);
}
export const faithGain = (s, i, k = 3) => { const e = s.ext[i] || (s.ext[i] = {}); e.spi = Math.min(30, (e.spi | 0) + k); return e.spi; };

// Se montre-t-il au héros ? Hostile ou venu nuire (malveillant dans son périmètre) : à tous. Sinon : aux seuls doués.
export function shows(mood, hot, inReach, sight) {
  if (hot || (mood >= MOOD.MEAN && inReach)) return 2; // il se manifeste
  return sight >= SIGHT.SEE ? 1 : 0; // discerné malgré lui
}
// Ramène (x, y) dans le périmètre de rayon r autour de (ax, ay) : il ne s'éloigne pas de ses os.
export function leash(ax, ay, r, x, y) {
  const dx = x - ax, dy = y - ay, d = Math.hypot(dx, dy);
  if (d <= r) return [x, y];
  return [Math.round(ax + dx * r / d), Math.round(ay + dy * r / d)];
}
