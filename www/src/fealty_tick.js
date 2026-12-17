// www/src/fealty_tick.js — La fidélité branchée sur le cœur (pur, 0 DOM/Three/aléa). Un seul endroit pose les écoutes et les crochets
// (chaque module hôte lit une propriété de fonction : pas d'import circulaire) et cadence les pas. sim_core appelle installFealty à
// l'installation, stepFealty à chaque pas (une décision par heure de jeu), stepFealtyDay une fois par jour.
//   écoutes : s.taps (combats, coups, soins, gamelle, morts : fealty_feed.feedEvents ; suzerain tombé : fealty_acts.orphan),
//             memo.remember.after (ce que le suzerain fait aux siens et sous leurs yeux : fealty_feed.feedMemo) ;
//   crochets : relations.joins.hook (qui se dérobe, qui se bat pour toi), relations.provoke.more (qui défend celui que tu frappes),
//              interact_memo.memoChoices.more (« Es-tu toujours avec moi ? », « Que penses-tu de ton chef ? », « Suis-moi »).
import { remember } from './memo.js';
import { joins, provoke } from './relations.js';
import { memoChoices } from './interact_memo.js';
import { feedEvents, feedMemo, stepFealtyDay as dayFeed } from './fealty_feed.js';
import { stepFealtyHour, joinsHook, rally, orphan } from './fealty_acts.js';
import { fealtyChoices, fealtyChoose } from './fealty_talk.js';
import { loadFealtyLinks } from './fealty_links.js';
import { fyOf } from './fealty.js';

// Écoute des événements : la fidélité bouge, et les servants d'un suzerain tombé le pleurent ou jurent vengeance.
export function fealtyTap(s, ev) {
  if (!ev.length) return 0;
  let k = feedEvents(s, ev);
  for (const e of ev) if (e.t === 'death' && e.idx >= 0) k += orphan(s, e.idx, e.by ?? -1);
  return k;
}

// Sans danger une seconde fois (vieille sauvegarde, monde rechargé) : les crochets sont globaux, les écoutes propres à chaque monde.
export function installFealty(s) {
  if (!s.taps) s.taps = [];
  if (!s.taps.includes(fealtyTap)) s.taps.push(fealtyTap);
  if (!remember.after.includes(feedMemo)) remember.after.push(feedMemo);
  joins.hook = joinsHook; provoke.more = rally;
  if (!memoChoices.more.includes(fealtyChoices)) memoChoices.more.push(fealtyChoices);
  if (!memoChoices.more.choose.includes(fealtyChoose)) memoChoices.more.choose.push(fealtyChoose);
  fyOf(s); loadFealtyLinks(); // les voisins pas encore fusionnés (fealty_links.js) : chargés s'ils sont là
  return s;
}

// Chaque pas : à la 7e minute de chaque heure, ceux qui sont à bout décident (fealty_acts). -> nombre d'actes.
export function stepFealty(s, clk) { return clk && s.minute % 60 === 7 && !s.combat ? stepFealtyHour(s) : 0; }

// Chaque jour (simDay) : condition, temps, retour au naturel ; nouveau suzerain repéré (fealty_feed).
export function stepFealtyDay(s) { return dayFeed(s); }
