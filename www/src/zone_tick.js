// www/src/zone_tick.js — La simulation macro des zones (pure, dans le cœur) : elle tient l'heure et passe la main à quatre modules, un par
// domaine : zone_loop.js (foyers, stocks), zone_arteries.js (fleuve, ponts, souterrain, vents), pvp_isle.js (faune des anneaux), zone_mood.js (états).
//   installZones(s)     une fois par partie, neuve ou reprise, après le registre des causes (sim_core.installSim)
//   stepZones(s, clk)   à chaque pas (sim_core.simTick, la minute à son pas à elle : l'heure des bourgs et celle des zones ne tombent pas dans
//                       la même image) ; clk : 0 un pas, 1 une minute, 2 un jour nouveau. Rejoue dans l'ordre les heures
//                       sautées (le héros dormait), trois jours au plus : jour à minuit, puis l'heure ; la minute, une seule fois. L'horloge du
//                       monde (s.day, s.minute) est remise à l'heure qu'on rejoue, puis rendue : le vent, les échéances et les dates sont ceux de cette heure-là
//   stepZones.check(s)  '' ou le premier défaut (sim_check.worldCheck)
// Octets zone et subZone (zone_graph.stamp) : un être sur dix à chaque pas, donc chacun une fois par minute de jeu ; s'il n'a pas changé de case,
// deux lectures et c'est tout. Le héros est suivi de plus près (gameplay.stepAwareness), les êtres portés ailleurs aussi (cause_acts.js).
import { zoneGraph } from './zone_graph.js';
import { znOf, BEAT, ZI } from './zone_state.js';
import { stepZoneLoop } from './zone_loop.js';
import { stepArteries } from './zone_arteries.js';
import { stepPvpIsle } from './pvp_isle.js';
import { stepZoneMood } from './zone_mood.js';

const PARTS = () => [stepZoneLoop, stepArteries, stepPvpIsle, stepZoneMood], MAX = 72, SLICE = 10, T = { h: 0, d: 0, hour: 0, live: 1 }; // heures rattrapées au plus ; pas dans une minute

export function installZones(s) {
  const G = zoneGraph.of(s), Z = znOf(s); for (const f of PARTS()) f.install(s, G, Z);
  for (let i = 0; i < s.npcCount; i++) zoneGraph.stamp(s, i);
  return Z;
}

export function stepZones(s, clk) {
  for (let i = (s.sub | 0) % SLICE; i < s.npcCount; i += SLICE) zoneGraph.stamp(s, i);
  if (!clk || !s.w.zn) return 0;
  const G = zoneGraph.of(s), Z = s.w.zn, now = s.day * 24 + Math.floor(s.minute / 60); let n = 0;
  const beat = (b, h) => { T.h = h; T.d = Math.floor(h / 24); T.hour = h % 24; T.live = h === now ? 1 : 0; stepZoneLoop(s, G, Z, b, T); stepArteries(s, G, Z, b, T); stepPvpIsle(s, G, Z, b, T); stepZoneMood(s, G, Z, b, T); };
  const day = s.day, minute = s.minute;
  for (let h = Math.max(Z.h + 1, now - MAX + 1); h <= now; h++, n++) {
    if (h < now) { s.day = Math.floor(h / 24); s.minute = (h % 24) * 60; } else { s.day = day; s.minute = minute; }
    if (h % 24 === 0) { beat(BEAT.DAY, h); Z.d = h / 24; } beat(BEAT.HOUR, h); Z.h = h;
  }
  beat(BEAT.MIN, now);
  return n;
}

stepZones.check = (s) => {
  const Z = s.w && s.w.zn; if (!Z) return '';
  if (Z.z.length !== 5 || Z.n.length !== 20) return `forme ${Z.z.length} ${Z.n.length}`;
  for (const r of Z.z) if (!(r[ZI.ST] >= 0 && r[ZI.ST] <= 3) || !(r[ZI.TROPH] >= 0 && r[ZI.TROPH] <= 100) || !(r[ZI.CTRL] >= 0 && r[ZI.CTRL] <= 100) || !(r[ZI.ROT] >= 0 && r[ZI.ROT] <= 100)) return `zone ${r.join()}`;
  for (const A of [Z.z, Z.n, Z.f]) for (const r of A) for (const v of r) if (!Number.isFinite(v)) return `nombre ${r.join()}`;
  for (const f of PARTS()) { const e = f.check(s, zoneGraph.of(s), Z); if (e) return e; }
  return '';
};
