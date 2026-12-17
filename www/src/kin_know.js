// www/src/kin_know.js — Ce que le héros sait des habitants (pur, 0 DOM/Three/aléa). On ne connaît personne d'avance : le nom vient
// en parlant (l'ami ou le bavard se présente, l'inconnu répond à « Qui es-tu ? »), sa vie (métier, bourg, famille) vient avec les
// causeries de jours différents ou l'affection (ext.op), son âme (tempérament, passé, force) avec une vraie amitié ou une longue
// histoire commune (nemesis.js : un ennemi juré, on finit par tout savoir de lui). ext.kw = niveau (0-3) + 4 × jours de causerie,
// ext.kt = dernier jour de causerie. Les siens (recrues, bêtes apprivoisées, conjoint, enfants) sont connus d'emblée. Pas ext.kn : ce sont
// les points de maîtrise (knack.js) ; les deux s'y écrasaient et un compagnon connu de nom plantait au premier coup (save.js reprend).
import { opinionOf } from './npc_bonds.js';
import { traitsOf } from './hero_traits.js';

export const KNOW = Object.freeze({ name: 1, life: 2, soul: 3, intro: 10, warm: 30, dear: 60, talks: 3 });
export const KNOW_FR = Object.freeze(['Inconnu', 'Son nom', 'Sa vie', 'Son âme']);
const CHATTY = new Set(['jovial', 'gentle', 'curious', 'dreamy']); // ceux-là se présentent d'eux-mêmes, même à un inconnu
const E0 = {};
const ext = (s, i) => s.ext[i] || (s.ext[i] = { perks: [], traits: [], inv: {}, gear: { weapon: 'fists', armor: null }, spells: {}, points: 0 });
const stored = (e) => (e ? (e.kw | 0) & 3 : 0);
const talks = (e) => (e ? (e.kw | 0) >> 2 : 0);

// Les siens : recrue, bête apprivoisée, conjoint ou enfant du héros.
function kin(s, i) {
  const e = s.ext[i] || E0, me = s.ext[s.playerIdx] || E0;
  return !!(e.follow || e.tamed || me.spouse === i || (me.children || []).includes(i));
}

// Niveau de connaissance du PNJ i (0 inconnu, 1 son nom, 2 sa vie, 3 son âme). Le nom une fois su, l'affection et l'histoire commune
// font le reste ; tant qu'on ne s'est pas parlé, la rumeur ne suffit pas (un bourg qui t'aime ne te dit pas qui est qui).
export function knowOf(s, i) {
  if (i < 0 || i === s.playerIdx) return KNOW.soul;
  if (kin(s, i)) return KNOW.soul;
  const e = s.ext[i], k = stored(e);
  if (!k) return 0;
  const op = opinionOf(s, i), nm = e && e.nm;
  let lv = k;
  if (op >= KNOW.warm || talks(e) >= KNOW.talks || (nm && (nm[6] | 0) >= 2)) lv = Math.max(lv, KNOW.life);
  if (op >= KNOW.dear || (nm && ((nm[1] | 0) >= 2 || (nm[6] | 0) >= 4))) lv = KNOW.soul;
  return lv;
}

// Apprendre au moins le niveau lv sur i. Retourne true si c'est du neuf (l'interface l'annonce).
export function learn(s, i, lv = KNOW.name) {
  if (i < 0 || i === s.playerIdx) return false;
  const before = knowOf(s, i), e = ext(s, i);
  if (stored(e) < lv) e.kw = (talks(e) << 2) | lv;
  return knowOf(s, i) > before;
}

// Ouverture d'une conversation : un jour de causerie de plus, et le PNJ se présente s'il t'apprécie ou s'il est d'un naturel bavard.
// Retourne 'intro' (il vient de dire son nom), 'more' (tu en sais davantage) ou ''.
export function meet(s, i) {
  if (i < 0 || i === s.playerIdx) return '';
  const e = ext(s, i), before = knowOf(s, i);
  if (e.kt !== s.day) { e.kt = s.day; e.kw = ((Math.min(15, talks(e) + 1)) << 2) | stored(e); } // les jours de causerie comptent même sans le nom : la confiance vient avec (reserve.js)
  const op = opinionOf(s, i), chatty = CHATTY.has(traitsOf(s, i).temper.k);
  if (!stored(e) && (op >= KNOW.intro || (chatty && op >= 0)) && !(noteTalk.keep && noteTalk.keep(s, i))) { e.kw = (Math.max(1, talks(e)) << 2) | KNOW.name; return 'intro'; } // qui cache son nom ne se présente pas (reserve_talk.js)
  return knowOf(s, i) > before ? 'more' : '';
}

// Ce qu'une réplique du dialogue apprend : « Qui es-tu ? » donne le nom (et compte comme une causerie), sauf à qui le tait ou ment
// (noteTalk.keep) ; un nom lâché après coup (insistance, pièce, menace : noteTalk.told) le donne aussi. Crochets : reserve_talk.js.
export function noteTalk(s, i, k) {
  const told = k === 'who' ? !(noteTalk.keep && noteTalk.keep(s, i)) : !!(noteTalk.told && noteTalk.told(s, i, k));
  if (told) { const e = ext(s, i), had = stored(e); if (!had) e.kw = (Math.max(1, talks(e)) << 2) | KNOW.name; return !had; }
  return false;
}

// Faits révélés pour la fiche du PNJ, selon le niveau : liste de clés (l'interface les met en mots). Rien d'inventé : tout est lu
// dans l'état (métier, bourg, famille, tempérament, origine, arme, force).
export function factsOf(s, i) {
  const lv = knowOf(s, i), out = [];
  if (lv >= KNOW.name) out.push('name');
  if (lv >= KNOW.life) out.push('role', 'town', 'family');
  if (lv >= KNOW.soul) out.push('temper', 'origin', 'weapon', 'level');
  return out;
}
knowOf.kin = kin;
