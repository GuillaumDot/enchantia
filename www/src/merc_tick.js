// www/src/merc_tick.js — Les compagnies branchées sur le cœur (pur, 0 DOM/Three/aléa). installMercs (sim_core.installSim, après l'entente des
// bourgs : il chaîne des crochets qu'elle pose), stepMercs à chaque pas (une lecture d'heure, le reste une fois par heure et par jour).
//   L'heure : trajets et arrivées, repas. L'aube : solde et contrats, marché du jour, vie de la compagnie. Le jour est daté (s.w.mc.d).
//   mercCheck(s) '' ou ce qui cloche (soak, tests)      mercLine(s) une ligne de suivi
import { armyAt } from './army.js'; import { wardStrength } from './ward.js'; import { SETTLEMENTS } from './settlement.js';
import { stepUprisingDay } from './uprising.js';
import { stepRaids } from './zone_raid.js';
import { walkOf, walkLine } from './zone_walk.js';
import { factLine } from './tid_say.js';
import { boardOf } from './boards.js';
import { heardBrief } from './realm_news.js';
import { realmChoices, realmChoose } from './interact_realm.js';
import { recOf } from './causes.js';
import { solidAt } from './collide.js';
import { mercAt, crewOf, bandName, campSpot, MERC } from './merc.js';
import { auction } from './merc_bid.js';
import { sign, workHour, workDay, guardsAt, swordsOf, escortMan, purseOf, mercWalk } from './merc_work.js';
import { seedMercs, mealsHour, lifeDay } from './merc_life.js';
import { mercNews, newsLine, boardMercs, heardMercs, travelLine } from './merc_lines.js';
import { mercChoices, mercChoose, heroDay } from './merc_talk.js';

const DAWN = 5;
// Pose un crochet par-dessus celui des autres, une fois : f(prev) rend la fonction neuve, marquée pour qu'un deuxième monde ne l'empile pas.
function chain(o, k, f) { const prev = o[k]; for (let q = prev; q; q = q.mercPrev) if (q.merc) return; const g = f(prev); g.merc = 1; g.mercPrev = prev; o[k] = g; }

export function installMercs(s) {
  wardStrength.more = (s2, id) => { const T = SETTLEMENTS[id]; return T ? guardsAt(s2, T.x, T.y, 0) : 0; }; // voleurs et cambrioleurs comptent aussi avec les épées louées
  armyAt.more = guardsAt; stepUprisingDay.swords = swordsOf; stepRaids.swords = escortMan; stepRaids.purse = purseOf; purseOf.hero = heroDay.part; walkOf.more = mercWalk;
  chain(factLine, 'more', (prev) => (s2, t, p) => (t.k === 'merc' ? newsLine(s2, t, p) : prev ? prev(s2, t, p) : ''));
  chain(boardOf, 'extra', (prev) => (s2, place) => (prev ? prev(s2, place) || [] : []).concat(boardMercs(s2, place)));
  chain(heardBrief, 'more', (prev) => (s2) => (prev ? prev(s2) || [] : []).concat(heardMercs(s2)));
  chain(realmChoices, 'more', (prev) => (s2, i, king) => (prev ? prev(s2, i, king) || [] : []).concat(mercChoices(s2, i, king)));
  chain(realmChoose, 'more', (prev) => (s2, i, k) => mercChoose(s2, i, k) || (prev ? prev(s2, i, k) : null));
  walkLine.more = travelLine; if (!(s.taps || (s.taps = [])).includes(mercNews)) s.taps.push(mercNews);
  campSpot.moved(s); solidAt.fire = campSpot.burns; // on ne marche pas dans leur feu
  if (s.w && s.w.cz && s.w.eco && !mercAt(s)) seedMercs(s); // monde neuf, ou partie d'avant les compagnies
  return s;
}

export function stepMercs(s, clk) {
  const M = clk && mercAt(s); if (!M) return 0; const hour = Math.floor(s.minute / 60), h = s.day * 24 + hour; if (M.h === h) return 0; M.h = h;
  let n = workHour(s, h) + mealsHour(s, hour);
  if (hour >= DAWN && M.d !== s.day) { M.d = s.day; workDay(s); lifeDay(s); for (const m of auction(s)) if (sign(s, m.gid, m.D, m.p)) n++; heroDay(s); }
  return n;
}

export function mercCheck(s) {
  const M = mercAt(s); if (!M) return ''; const L = Object.keys(M.g); if (L.length > MERC.max) return `${L.length} compagnies`;
  for (const g of L) {
    const C = M.g[g], r = recOf(s, g); if (!r || r.k !== 'merc') return `compagnie ${g} sans fiche`; if (!(r.c >= 0) || !(r.f >= 0)) return `${bandName(C)} : bourse ${r.c}, vivres ${r.f}`;
    if (C.k && !(C.k.pd <= C.k.p + 1)) return `${bandName(C)} : versé ${C.k.pd} pour ${C.k.p}`; if (crewOf(s, g).some((i) => s.ext[i].town !== undefined || s.ext[i].job !== 'merc')) return `${bandName(C)} : un homme a gardé son bourg`;
  }
  return '';
}
export function mercLine(s) {
  const M = mercAt(s); if (!M) return '';
  return Object.entries(M.g).map(([g, C]) => `${bandName(C)} ${crewOf(s, g).length}h ${Math.round((recOf(s, g) || {}).c || 0)}c renom ${C.rp}${C.k ? ` ${C.k.t}@${C.k.at} ${C.k.pd}/${C.k.p}` : C.w ? ' en route' : ' libre'}`).join(' | ');
}
