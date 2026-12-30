// www/src/law_tick.js — Branche les lois et l'âme sur le cœur (pur, 0 DOM/Three/aléa), appelé par sim_core :
//   installLaws(s)       crochets (repute.known.law, repute.commit.soul, witness.stanceOf.soul, unease.showsOf.law, fealty.tasteOf.soul,
//                        unrest.grievances.laws, soul_feed.feedSoul.law) et écoutes (s.taps) ; le code de chaque bourg, sans proclamation ;
//   stepLaws(s, clk)     chaque minute de jeu : le guet et le héros sous couvre-feu ; chaque heure de nuit : les habitants dehors ;
//                        à l'aube (après le jour du royaume) : édits proclamés, épargnés pour de bon, pendaisons, aveux.
// Ce que chacun fait de la loi dépend de son âme : le témoin au cœur droit ferme les yeux sur un interdit sans mal et parle du sang versé,
// le cruel monnaie son silence ; le compagnon au mauvais cœur ne s'offusque pas de la cruauté, celui au cœur pur s'en offusque davantage.
import { known, commit } from './repute.js';
import { stanceOf } from './witness.js';
import { showsOf } from './unease.js';
import { tasteOf } from './fealty.js';
import { grievances } from './unrest.js';
import { gradeLaw, lawsDay, lawOf, LIGHT, CUSTOM, LAWS } from './laws.js';
import { soulOf, SOUL } from './soul.js';
import { opinionOf } from './npc_bonds.js';
import { feedSoul, heroDeed, stepSoulDay, bloodRight } from './soul_feed.js';
import { justOf } from './blood_who.js';
import { deathCrime, curfewRound, stepLawNpcDay } from './law_npc.js';
import { curfewHero, lawShows } from './law_watch.js';
import { installMoots, stepMootLife } from './moot_tick.js';
import { installPay } from './law_pay.js';
import { installRope } from './law_rope.js';
import { installHunt, stepHunt, stepHuntDay } from './law_hunt.js';
import { installToll, stepToll } from './blood_toll.js';

const GRIEF_W = Object.freeze({ blood: 0, theft: 4, brawl: 1, blade: 1, curfew: 3, stock: 1, magic: 1, faith: 1 }); // ce qui pèse aux gens dans une loi plus dure que la coutume

// Crochet witness.stanceOf.soul : '' (laisser décider le reste) ou 'keep' / 'tell' / 'sell'. g = gravité de l'acte.
export function soulStance(s, i, c, g) {
  const v = soulOf(s, i);
  if (LIGHT[c.k] && v >= (c.w && c.w[0] === i ? SOUL.just : SOUL.good)) return 'keep'; // un interdit sans mal ; le garde qui a sommé, seulement s'il est juste
  if (g >= 3 && v >= SOUL.just && opinionOf(s, i) < 60) return 'tell'; // le sang versé : un cœur droit parle (sauf pour un ami très cher)
  if (v <= SOUL.cruel && g >= 1) return 'sell';
  return '';
}
// Crochet fealty.tasteOf.soul : la cruauté vue (famille 'cruel') pèse selon l'âme de qui la voit.
export function soulTaste(s, i, c, d) {
  if (c !== 'cruel' || d >= 0) return 1;
  const v = soulOf(s, i); return v <= SOUL.bad ? 0 : v >= SOUL.just ? 1.5 : 1;
}
// Crochet unrest.grievances.laws : poids de la colère d'un bourg contre des lois plus dures que la coutume (0..12).
export function lawGrief(s, id) {
  if (!s.w || !s.w.lw || !s.w.lw[id]) return 0;
  let g = 0; for (const key of LAWS) g += Math.max(0, lawOf(s, id, key) - CUSTOM[key]) * GRIEF_W[key];
  return Math.min(12, g);
}

export function installLaws(s) {
  known.law = gradeLaw; commit.soul = heroDeed; stanceOf.soul = soulStance; showsOf.law = lawShows; tasteOf.soul = soulTaste; grievances.laws = lawGrief; feedSoul.law = deathCrime;
  if (!s.taps.includes(feedSoul)) s.taps.push(feedSoul); // le bien et le mal de chacun (soul_feed.js)
  lawsDay.amnesty(s); installPay(); installRope(); // la chasse est libre ; amendes et corvées (law_pay.js) ; la corde, sur la place (law_rope.js)
  installToll(s); installHunt(s); // qui a blessé qui quand on se rend (blood_toll.js) ; les habitants recherchés, les prisonniers (law_hunt.js)
  if (s.w && !s.w.lw) lawsDay(s); // les lois étaient déjà là : rien à proclamer
  justOf.hook = bloodRight; // le sang versé jugé aussi par la morale : cruauté, garde et enfant, scélérat (blood_who.js garde le reste)
  return installMoots(s); // la place publique : discours, jugements, potence (moot_tick.js)
}

// À chaque pas (clk : 0 rien, 1 minute, 2 nouveau jour).
export function stepLaws(s, clk) {
  stepToll(s); stepHunt(s, clk); if (!clk) return 0;
  let k = 0, ed;
  if (clk === 2) { ed = lawsDay(s); k += ed.length; stepSoulDay(s); k += stepLawNpcDay(s) + stepHuntDay(s); }
  if (s.minute % 60 === 0) k += curfewRound(s);
  if (curfewHero(s)) k++;
  k += stepMootLife(s, clk, ed);
  return k;
}
