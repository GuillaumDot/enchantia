// www/src/zone_arteries.js — Les artères qui relient les zones, un module par artère, menés d'ici (pur ; appelé par zone_tick.js, jamais ailleurs) :
//   le Fleuve commun   artery_river.js (l'eau souillée descend de bief en bief)   river_barge.js (barges des bourgs, barque du héros)
//   la route et ses ponts   bridge_state.js (sain, abîmé, rompu)   bridge_works.js (chantiers payés, réparer, saper)
//   le souterrain   under_road.js (butin et gens entre les bas-fonds de Z1 et les ruines de Z4)
//   le ciel   air_lanes.js (fumée, cendre, odeurs au vent)   air_life.js (bêtes qui fuient, flairent, migrent ; le wyrm)
// Écrit Z.a (zone_state.js). Forme : br { clé: [état, échéance, cause, bois, pierre, journées, bourg, gestes] } (bridge_state.js), rv [9], ws [5],
// ug [état, échéance, 4 bouches] ; et, ajoutés au bout : bg barges (bt : la minute où elles en sont), uq convois sous terre, pf panaches.
//   stepArteries(s, G, Z, beat, t)   mêmes arguments que zone_loop.stepZoneLoop
//   stepArteries.install(s, G, Z)    monde neuf ou repris : ce qui manque est créé, les ponts rompus sont remis dans la grille
//   stepArteries.check(s, G, Z) : '' ou le premier défaut
import { bridgeCuts, layCuts, wearBridges, bridgeOf, BR } from './bridge_state.js';
import { stepBridgeWorks, bridgeMenu, bridgeAct } from './bridge_works.js';
import { stepRiver, riverSoil } from './artery_river.js';
import { stepBarges, boatMenu, boatAct, sailTo } from './river_barge.js';
import { stepUnder, underAct, findUnder } from './under_road.js';
import { findBridge, findBoat } from './artery_use.js';
import { stepAir, airSoil, AIR } from './air_lanes.js';
import { stepAirLife } from './air_life.js';
import { stepEconomyDay } from './economy.js';
import { useEnv } from './interact_env.js';
import { findMine } from './mine_walk.js';
import { BEAT } from './zone_state.js';

export function stepArteries(s, G, Z, beat, t) {
  if (s.playerIdx === undefined || !s.w) return 0;
  wearBridges(s, beat, t); stepBridgeWorks(s, beat, t); if (beat !== BEAT.MIN) stepRiver(s, G, Z, beat, t);
  stepBarges(s, beat, t); stepUnder(s, Z, beat, t); stepAir(s, Z, beat, t); stepAirLife(s, G, Z, beat, t);
  return 1;
}

const soil = (s, T) => riverSoil(s, T) * airSoil(s, T), menu = (s, i, k, m, x, y) => { bridgeMenu(s, i, k, m, x, y); boatMenu(s, i, k, m, x, y); }, act = (s, i, it, o) => bridgeAct(s, i, it, o) || boatAct(s, i, it, o) || underAct(s, i, it, o);
const mouth = (s, p) => findUnder(s, p) || findBridge(s, p) || findBoat(s, p) || (mouth.prev ? mouth.prev(s, p) : null);
stepArteries.install = (s, G, Z) => {
  if (!Z.a.pf) Z.a.pf = []; stepBarges.install(s, Z); stepUnder.install(s, Z); bridgeCuts(s); layCuts(s);
  s.sail = sailTo; stepEconomyDay.soil = soil; useEnv.artery = menu; useEnv.arteryAct = act; if (findMine.open !== mouth) { mouth.prev = findMine.open; findMine.open = mouth; }
};

stepArteries.check = (s, G, Z) => {
  const a = Z.a; if (a.rv.length !== 9 || a.ws.length !== 5 || a.ug.length < 2) return `artères ${a.rv.length} ${a.ws.length} ${a.ug.length}`;
  for (const v of [...a.rv, ...a.ws, a.ug[0], ...a.ug.slice(2)]) if (!(v >= 0 && v <= 100)) return `artère à ${v}`;
  for (const k in a.br) { const q = a.br[k]; if (!bridgeOf(k)) return `pont inconnu ${k}`; if (!(q[BR.ST] >= 0 && q[BR.ST] <= 100) || !Number.isFinite(q[BR.DUE])) return `pont ${k} à ${q[BR.ST]}`; }
  for (const b of a.bg || []) if (!Number.isFinite(b[1]) || !(b[4] >= 0)) return `barge ${b[0]} à ${b[1]}, ${b[4]} c`;
  for (const q of a.uq || []) if (!Number.isFinite(q[4]) || !(q[5] >= 0)) return `convoi ${q[0]} à ${q[4]}`;
  if ((a.pf || []).length > AIR.max) return `${a.pf.length} panaches`; for (const q of a.pf || []) if (!(q[2] >= 0 && q[2] <= 100) || !Number.isFinite(q[0] + q[1])) return `panache à ${q[2]}`;
  return '';
};
