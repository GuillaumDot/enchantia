// www/src/news.js — Façade des nouvelles pour le cœur (pur, 0 DOM/Three/aléa) : ce que sim_core appelle, dans l'ordre. Chaque minute :
// les porteurs (une tournée par heure), la Gazette du matin, les signalements du recherché. Chaque heure : le journal des crises. Chaque
// aube : oubli, chronique, disparus. Les gens s'adaptent à ce que sait leur lieu : un roulier qui apprend qu'on détrousse ou qu'on tue sur
// une route ne la prend plus pendant deux jours (cart_road.shutRoad), et le bourg ferme ses portes plus tôt quand une bête tue près de lui.
import { tidOf, learn, stepTidingsDay } from './tidings.js';
import { installTidings, scanLogs, missingDay } from './tid_born.js';
import { stepCarry } from './tid_carry.js';
import { stepGazette, stepChronicle } from './gazette.js';
import { stepWanted } from './wanted.js';
import { PATHS, roadName, shutRoad } from './cart_road.js';
import { SETTLEMENTS } from './settlement.js';
import { stepNpcRoutines } from './npc_routine.js';
import { commit, stepRepute, DEEDS } from './repute.js';
import { sigSeenBy, reportOf, stanceOf, stepWitnessDay, witnessTap, bribeFor } from './witness.js';
import { arrestMenu } from './justice.js';

export const ADAPT = Object.freeze({ road: 3, shut: 2, fresh: 2, fear: 1 }); // cases d'une route ; jours d'évitement ; fraîcheur ; jours de crainte
const KEY_ID = Object.fromEntries(SETTLEMENTS.map((t) => [t.key, t.id])), KEYS = Object.keys(DEEDS);

export function installNews(s) {
  installTidings(s); learn.on(adapt); stepNpcRoutines.dread = dreadOf;
  commit.sig = sigSeenBy; stepRepute.talk = reportOf; arrestMenu.bribe = bribeFor; // ce que les témoins ont vu, ce qu'ils en font, le garde qui se laisse acheter (witness.js)
  stepWanted.quiet = (w, i, t) => /^(keep|fear)$/.test(stanceOf(w, i, { k: KEYS[t.a[0]], d: t.d, vi: -1 })); // il le reconnaît mais se tait ; l'avide parle (la prime)
  if (!s.taps.includes(witnessTap)) s.taps.push(witnessTap);
  return s;
}
export function stepNews(s, clk) {
  if (!clk) return 0;
  if (s.minute % 60 === 0) scanLogs(s);
  stepGazette(s, clk); stepWanted(s, clk);
  return stepCarry(s, clk);
}
export function stepNewsDay(s) { const n = stepTidingsDay(s); stepChronicle(s); missingDay(s); stepWitnessDay(s); return n; }

// La route où (x, y) se trouve (à ADAPT.road cases près), ou -1. Calculé une fois par nouvelle (t.rd).
export function roadAtCell(x, y) {
  for (let r = 0; r < PATHS.length; r++) { const P = PATHS[r]; for (let k = 0; k < P.length; k += 6) if (Math.abs(P[k] - x) <= ADAPT.road && Math.abs(P[k + 1] - y) <= ADAPT.road) return r; }
  return -1;
}
// Un lieu apprend qu'on détrousse ou qu'on tue sur une route qui part de chez lui : ses rouliers l'évitent ; une bête a tué près de lui : il a peur.
function adapt(s, t, place, how) {
  if (s.day - t.d > ADAPT.fresh || place >= 100) return;
  if ((t.k === 'rob' || (t.k === 'death' && t.a[1] === 1)) && t.at < 0) {
    if (t.rd === undefined) t.rd = roadAtCell(t.x, t.y);
    const ends = t.rd >= 0 ? roadName(t.rd).map((k) => KEY_ID[k]) : [];
    if (t.rd >= 0 && ends.includes(place)) { shutRoad(s, t.rd, ADAPT.shut); s.events.push({ t: 'road_fear', road: t.rd, town: place, tick: s.tick }); }
  }
  if (t.k === 'death' && t.a[1] === 0 && (t.at === place || t.a[3] === place)) { const F = tidOf(s).fr || (tidOf(s).fr = {}); F[place] = s.day + ADAPT.fear; } // bourg apeuré : on rentre plus tôt (dreadOf)
}
// Le bourg `place` a-t-il peur des bêtes en ce moment (une bête y a tué un des siens) ? Lu par npc_routine pour rentrer avant le soir.
export const dreadOf = (s, place) => { const F = s.w && s.w.nv && s.w.nv.fr; return !!F && F[place] >= s.day; };
