// www/src/zone_loop.js — La boucle vivante d'une zone : ses foyers (repaires, tanières, ruines hantées), ce que valent ses quatre sous-zones, son
// état (Sauvage, Occupé, Corrompu, Pacifié). Pur ; appelé par zone_tick.js, jamais ailleurs. Écrit Z.z, Z.n et Z.f (forme : zone_state.js).
//   stepZoneLoop(s, G, Z, beat, t)   G : zoneGraph.of(s) ; Z : s.w.zn ; beat : BEAT (MIN chaque minute, HOUR, DAY) ; t : { h, d, hour, live }, l'heure
//                                    qu'on joue (live 0 : une heure sautée qu'on rattrape, le héros dormait : rien ne se montre)
//   stepZoneLoop.install(s, G, Z)    un monde neuf reçoit ses foyers ; un monde repris les garde. Sans effet la deuxième fois
//   stepZoneLoop.check(s, G, Z)      '' ou le premier défaut (sim_check.worldCheck)
import { townOf } from './economy.js';
import { SUB } from './zone_canon.js';
import { zoneGraph } from './zone_graph.js';
import { ZI, NI, FOYER, BEAT } from './zone_state.js';

const FMAX = 40; // foyers au plus dans la sauvegarde

export function stepZoneLoop(s, G, Z, beat, t) {
  if (beat === BEAT.DAY) for (const r of Z.z) r[ZI.DAYS]++;
  if (beat === BEAT.HOUR && t.live) stocks(s, G, Z);
}

// La réserve du Troc est celle, réelle, des bourgs de la zone (s.w.eco) : rien d'inventé.
function stocks(s, G, Z) {
  for (const q of G.zones) { let v = 0; for (const id of q.towns) { const T = townOf(s, id); if (T) for (const g of T.g) v += g; } Z.n[zoneGraph.node(q.z, SUB.TROC)][NI.STOCK] = Math.round(v); }
}

stepZoneLoop.install = (s, G, Z) => {
  if (Z.f.length) return;
  for (const q of G.zones) for (const l of q.lairs) Z.f.push([q.z, l.kind, FOYER.LIVE, 0, s.day, -1, 0, 0, 0, l.x, l.y]);
  stocks(s, G, Z);
};

stepZoneLoop.check = (s, G, Z) => {
  if (Z.f.length > FMAX) return `${Z.f.length} foyers`;
  for (const f of Z.f) if (!(f[0] >= 1 && f[0] <= 5) || !(f[2] >= 0 && f[2] <= 3)) return `foyer ${f.join()}`;
  return '';
};
