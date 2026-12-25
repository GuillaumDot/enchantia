// www/src/memo_tick.js — La mémoire du monde branchée sur le cœur (pur, 0 DOM/Three/aléa). Un seul endroit pose les écoutes et les
// crochets (sans import circulaire : chaque module hôte lit une propriété de fonction) et cadence les pas : chaque heure, les veillées
// (souvenirs et savoirs passent de bouche en bouche, on s'interpelle pour un tort), les recrues qui exercent leur métier ; chaque nuit,
// l'oubli, la gloire qui s'use, les dons qui se révèlent, le regret des recrues. sim_core appelle installMemory, stepMemory, stepMemoryDay.
import { getNpc } from './state.js';
import { installMemo, stepMemoDay } from './memo_feed.js';
import { remember, feelOf } from './memo.js';
import { gossip, chatMem } from './memo_talk.js';
import { ASK_SRC, questionFor } from './asks.js';
import { keepVows, npcAsk } from './asks_do.js';
import { feedRenown, stepRenownDay, renownLine, heroesAt } from './renown.js';
import { stepProdigyDay, giftRank, prodigyLine, giftLine, giftOf, revealed, reveal } from './prodigy.js';
import { loreFromMemo, loreDuel, loreHunt, loreFor, learnLore, loreAsk } from './lore.js';
import { stepMateHour, stepMateDay, mateAsk, say } from './mate_past.js';
import { personOf } from './npc_names.js';
import { duelMods } from './mastery.js';
import { trainedOf } from './knack.js';
import { odds, affOf } from './mind_will.js';
import { factLine } from './tid_say.js';
import { chatOf } from './npc_news.js';
import { npcChoose } from './interact_npc.js';
import { MEET, stepMeet } from './npc_meet.js';
import { installLife, stepLife, stepLifeDay } from './life_tick.js';
import { lgdLine } from './lgd_talk.js';

export const MEMTICK = Object.freeze({ ask: 3, confront: 4, lore: 8 }); // une question vaut qu'on vienne la poser dès ce poids ; 1 veillée sur 4 tourne au reproche, 1 sur 8 apprend un savoir utile
const P = {};
const add = (L, f) => { if (!L.includes(f)) L.push(f); };

// Entre deux habitants qui causent (gossip.after) : un tort pas oublié se dit en face ; un savoir passe.
function evening(s, t, l, h) {
  if ((h >>> 10) % MEMTICK.confront === 0) { let a = l, b = t, r = npcAsk(s, l, t); if (!r) { a = t; b = l; r = npcAsk(s, t, l); } if (r) { say(s, a, r[0]); say(s, b, r[1], MEET.reply); } }
  if ((h >>> 14) % MEMTICK.lore === 0) { const b = loreFor(s, t, l, 1, 2)[0]; if (b !== undefined) learnLore(s, l, b, t); } // seulement ce qui lui sert
}
// Bulles entre voisins (npc_news.chatOf.more) : un souvenir commun ; le héros du pays.
function chatMore(s, a, b, h) {
  const out = [], m = chatMem(s, a, b, h); if (m) out.push(m, m);
  const n = getNpc(s, a, P), H = heroesAt(s, n.gridX, n.gridY, 1)[0];
  if (H && H.i !== a && H.i !== b) out.push([`Tu as entendu parler de ${personOf(s, H.i).first} ${H.ep} ?`, H.dark ? 'Ne prononce pas ce nom ici.' : `Qui n'en a pas entendu parler ? ${H.did[0].toUpperCase() + H.did.slice(1)}, à ce qu'on dit.`]);
  for (const f of chatMore.more) out.push(...f(s, a, b, h));
  return out;
}
chatMore.more = []; // maître et apprenti, expédition (life_tick)
// « Qui es-tu ? » d'un prodige : il le sait, ou le héros le devine le premier en l'écoutant.
function whoMore(s, i, look = false) { const f = giftOf(s, i); if (!f) return ''; const t = giftLine(s, i); if (!look && !revealed(s, i)) reveal(s, i, f, -1); return t; }

// Branche tout (monde neuf ou rechargé) ; sans effet la deuxième fois.
export function installMemory(s) {
  installMemo(s);
  for (const f of [keepVows, feedRenown, loreFromMemo]) add(remember.after, f);
  for (const f of [mateAsk, loreAsk]) add(ASK_SRC, f);
  add(gossip.after, evening);
  duelMods.lore = loreDuel; trainedOf.gift = giftRank; odds.know = loreHunt; affOf.mem = feelOf;
  factLine.more = (s2, t, pl) => renownLine(s2, t) || prodigyLine(s2, t) || lgdLine(s2, t, pl);
  chatOf.more = chatMore; npcChoose.whoMore = whoMore;
  installLife(s, chatMore.more);
  stepMeet.ask = (s2, i) => { const e = s2.ext[i]; if (e && e.follow) return null; const q = questionFor(s2, i); return q && q.w >= MEMTICK.ask ? q : null; }; // il vient poser sa question
  return s;
}
// Chaque minute de jeu : à l'heure pile, veillées et recrues.
export function stepMemory(s, clk) {
  if (!clk) return 0; const k = stepLife(s); // chaque minute : lieux nommés entendus, expéditions finies (life_tick)
  if (s.minute % 60 !== 0) return k;
  return k + gossip(s) + stepMateHour(s);
}
// Chaque nuit (minuit ou nuit dormie) : oubli, gloire, dons, regrets.
export function stepMemoryDay(s) { stepMemoDay(s); stepRenownDay(s); stepProdigyDay(s); stepMateDay(s); stepLifeDay(s); return s.day; }
