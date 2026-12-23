// www/src/life_tick.js — Le vécu branché sur le cœur (pur, 0 DOM/Three/aléa) : ce que les souvenirs font faire aux gens (scars.js),
// les expéditions des héros du pays, les lieux baptisés, les histoires qui grossissent, les apprentissages. memo_tick l'appelle
// (installMemory, stepMemory, stepMemoryDay) : sim_core n'a qu'une entrée pour toute la mémoire du monde.
import { remember } from './memo.js';
import { memLine } from './memo_say.js';
import { chatMem } from './memo_talk.js';
import { memoChoices } from './interact_memo.js';
import { mercyOf } from './surrender.js'; import { scarsOf, daresMem, shyOf, lockMem, debtJoin, vendettaGoal, preyOfStep, avengeAfter } from './scars.js';
import { stepExpeditionDay, stepExpeditionCall, stepExpedition, expeditionGoal, expeditionPrey, inRaid, raidShare, countKill, expChoices, expChoose, expLine } from './expedition.js';
import { topoAfter, topoPlace, topoPlaces, stepTopo } from './toponym.js';
import { taleLine, taleFix } from './tales.js';
import { stepApprenticeDay, apprentGoal, apChat, apLine } from './apprentice.js';
import { apChoices, apChoose, feedApprentice } from './apprentice_hero.js';
import { personOf } from './npc_names.js';
import { dares, odds } from './mind_will.js';
import { runStep } from './mind_verbs.js';
import { chooseGoal } from './mind_goals.js';
import { mindLine } from './mind.js';
import { stepReactions } from './npc_react.js';
import { doorLock } from './locks.js';
import { knownPlaces } from './map_data.js';
import { trailPlaces, glimpse } from './lgd_trail.js';
import { talkTap, stepLgdTalk, heardLgd, lgdChoices, lgdChoose, lgdNeeds } from './lgd_talk.js';
import { installLgdHunt } from './lgd_hunt.js';
import { joins } from './relations.js';
import { heroHears } from './tidings.js';
import { registerNeedSource } from './world_quests.js';

export const LIFE = Object.freeze({ topo: 5, exp: 20, call: 19 }); // minutes entre deux regards : lieux nommés, expéditions finies ; heure des appels
const add = (L, f) => { if (!L.includes(f)) L.push(f); };
// Écoute du cœur : au début d'un combat du héros, ceux qui lui doivent la vie accourent ; l'épreuve d'apprentissage remise ; les bêtes
// abattues par une expédition.
function lifeTap(s, ev) { let k = feedApprentice(s, ev); for (const e of ev) k += e.t === 'combat_start' ? debtJoin(s) : countKill(s, e); return k; }
const goals = [(s, i, act, W) => vendettaGoal(s, i, W), (s, i) => expeditionGoal(s, i, chooseGoal.mem(s, i)), (s, i, act) => apprentGoal(s, i, act)];
function lineOf(s, i, m) {
  if (m.k === 'raid') return expLine(s, i);
  if (m.k === 'apprent') return apLine(s, i);
  if (m.k === 'avenge') { const j = m.S[0] && m.S[0].j; return j >= 0 ? `${personOf(s, j).first} a du sang des miens sur les mains. Je vais le trouver.` : ''; }
  return '';
}
const expChat = (s, a, b) => { const t = expLine(s, a); return t ? [[t, 'Que les dieux vous gardent.']] : []; };

const places = (s, out) => { topoPlaces(s, out); trailPlaces(s, out); return out; }; // lieux nommés, zones de traque

export function installLife(s, chat = []) {
  for (const f of [avengeAfter, topoAfter]) add(remember.after, f);
  if (!s.taps.includes(lifeTap)) s.taps.push(lifeTap);
  dares.mem = daresMem; daresMem.party = inRaid; odds.share = raidShare; stepReactions.shy = shyOf; mercyOf.blood = (s, by, who) => scarsOf(s, by).feud.some((f) => f[0] === who); doorLock.mem = lockMem; runStep.prey = preyOfStep; preyOfStep.more = expeditionPrey;
  for (const f of goals) add(chooseGoal.more, f);
  add(memoChoices.more, expChoices); add(memoChoices.more, apChoices); add(memoChoices.more.choose, expChoose); add(memoChoices.more.choose, apChoose);
  memLine.place = topoPlace; memLine.tale = taleLine; chatMem.fix = taleFix; knownPlaces.more = places; let ml = mindLine.more; while (ml && ml !== lineOf) ml = ml.prev; if (!ml) mindLine.more = lineOf; // au monde suivant, garder les phrases posées par-dessus (troc, patron, marché, eau, textile)
  if (!s.taps.includes(talkTap)) s.taps.push(talkTap); // bêtes légendaires : nouvelles, traque, renseignements payés, primes
  heroHears.more = heardLgd; add(memoChoices.more, lgdChoices); add(memoChoices.more.choose, lgdChoose); registerNeedSource(lgdNeeds); installLgdHunt(); joins.raid = inRaid;
  add(chat, apChat); add(chat, expChat);
  return s;
}
// Chaque minute de jeu (stepMemory) : de temps en temps, les lieux nommés que le héros approche, les expéditions finies.
export function stepLife(s) {
  glimpse(s); let k = 0;
  if (s.minute % LIFE.topo === 0) k += stepTopo(s);
  if (s.minute % LIFE.exp === 0) k += stepExpedition(s);
  if (s.minute === LIFE.call * 60) k += stepExpeditionCall(s);
  return k;
}
// Chaque nuit (stepMemoryDay) : départs et fins d'expédition, apprentis qui avancent ou sont reçus.
export function stepLifeDay(s) { return stepExpeditionDay(s) + stepApprenticeDay(s) + stepLgdTalk(s); }
