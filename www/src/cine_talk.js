// www/src/cine_talk.js — Découpage d'un dialogue avec un PNJ (pur) : quel cadrage pour quelle réplique, et quand passer sur le héros.
// Le ton décide : il gronde ou menace, on le prend d'en dessous, horizon penché ; une confidence, on se penche tout près ; sinon champ,
// plan à deux et gros plan alternent. Le contre-champ (par-dessus son épaule, le héros) vient quand il pose une question et attend, au
// milieu d'une longue tirade, ou quand le joueur prend son temps pour répondre. gfx_talk_shots.js joue ce découpage.
import { TALK_SHOTS } from './cine_shots.js';

export const TALK = Object.freeze({ LONG: 150, MID: 0.45, HOLD: 3.2, ASK: 1.1, WAIT: 6.5, BACK: 2.8, SHOW: 7 }); // lettres d'une tirade ; part dite avant la réaction ; tenue mini d'un plan, attente après une question, sans question, durée de la réaction, du contre-champ (s)
const HOT = /(d[ée]gage|recule|va-t'en|hors d'ici|t'ouvre|cr[èe]ve|tuer|sang|voleur|assassin|gare |menace|un pas de plus|tais-toi|halte)/i;
const LOW = /(entre nous|tout bas|chut|secret|ne le r[ée]p[èe]te|murmur|approche,|on dit que|jure-moi|n'en parle)/i;

// Ton d'une réplique : 'hot' (menace, colère), 'low' (confidence), 'ask' (question), '' ; hostile : il en veut au héros.
export function toneOf(text, hostile = false) {
  const t = String(text || '').replace(/’/g, '\'');
  if (LOW.test(t)) return 'low';
  if (/!/.test(t) && (hostile || HOT.test(t))) return 'hot';
  return /\?["»\s]*$/.test(t) ? 'ask' : '';
}

// Plans possibles pour cette réplique, dans l'ordre (le premier dégagé est pris) ; ord = numéro de la réplique, 0 = ouverture.
export function talkPlan(text, ord, hostile = false) {
  const tone = toneOf(text, hostile), rot = TALK_SHOTS.map((_, i) => TALK_SHOTS[(ord + i) % TALK_SHOTS.length]);
  const list = !ord ? rot : tone === 'hot' ? ['menace', ...rot] : tone === 'low' ? ['aparte', 'proche', ...rot] : rot;
  return { list, tone, imp: !ord ? 1.1 : tone === 'hot' ? 1.6 : tone === 'low' ? 0.3 : /!/.test(text) ? 1 : 0.4 };
}

// Faut-il changer de plan en cours de réplique ? o = { n lettres, shown dites, t âge du plan (s), said temps depuis la fin (s), stage, ask }.
// stage : 0 sur le PNJ, 1 réaction du héros pendant la tirade, 2 contre-champ d'attente, 3 plan final. Rend le nouveau stade ou -1.
export function talkTurnCam(o) {
  if (o.stage === 0 && o.n > TALK.LONG && o.shown > o.n * TALK.MID && o.shown < o.n * 0.8 && o.t > TALK.HOLD) return 1;
  if (o.stage === 1 && o.t > TALK.BACK) return 0.5; // retour sur celui qui parle ; 0.5 : plus d'autre réaction pour cette tirade
  if ((o.stage === 0 || o.stage === 0.5) && o.shown >= o.n && o.t > TALK.HOLD && o.said > (o.ask ? TALK.ASK : TALK.WAIT)) return 2;
  if (o.stage === 2 && o.t > TALK.SHOW) return 3;
  return -1;
}
