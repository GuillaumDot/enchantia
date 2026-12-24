// www/src/pvp_isle.js — L'île d'au-delà du Grand Pont : trois camps ennemis sur ses cinq anneaux, un apex errant, une citadelle et son trésor.
// Personne n'y vit : ni Farm, ni Troc, ni humain. Pur ; appelé par zone_tick.js, jamais ailleurs. Écrit Z.p :
//   Z.p.r[z - 1] = [bêtes, morts, monstres (têtes), groupes, restes]     pvp_camps.js : leur vie hors de la vue ; pvp_fauna.js : qui, où, combien
//   Z.p.ap       = [PV %, x, y, état, jour du retour, proies, sac]       pvp_apex.js
//   Z.p.c        = [trésor, dernier pillage, pillages, coffre, maître, depuis, unités vues]
// Près du héros, pvp_near.js pose les groupes dans la grille et les y mène ; partout ailleurs, l'île tient dans ces nombres.
//   stepPvpIsle(s, G, Z, beat, t)   mêmes arguments que zone_loop.stepZoneLoop ; les pôles des anneaux : G.rings
//   stepPvpIsle.install(s, G, Z)    pose les crochets ; peuple une île neuve ; sans effet sur un monde repris
//   stepPvpIsle.check(s, G, Z)      '' ou le premier défaut ;  stepPvpIsle.count(s) -> { heads, camps [3], apex, out } pour qui l'affiche
import { MATH_CAPS } from './data_world.js';
import { BEAT } from './zone_state.js';
import { foes } from './relations.js';
import { stepEcoHunt } from './eco_hunt.js';
import { PVP, PVP_KINDS } from './pvp_fauna.js';
import { pvpCamps, AWAY, HEAD } from './pvp_camps.js';
import { pvpApex } from './pvp_apex.js';
import { pvpNear } from './pvp_near.js';

const FL = MATH_CAPS.FLAGS;

export function stepPvpIsle(s, G, Z, beat, t) {
  if (beat === BEAT.DAY) { pvpNear.hour(s, G, Z, t.h); pvpCamps.day(s, G, Z, t.d); pvpApex.day(s, G, Z, t.d); } // ce que personne ne voit rentre d'abord dans les nombres : même vie partout
  else if (beat === BEAT.HOUR) { pvpNear.hour(s, G, Z, t.h); pvpApex.lift(s, Z); pvpCamps.hour(s, G, Z, t.h); pvpApex.hour(s, G, Z, t.h, t.hour); }
  else pvpNear.min(s, G, Z);
}

stepPvpIsle.install = (s, G, Z) => {
  foes.wild = pvpNear.wild; stepEcoHunt.rivals = pvpNear.scan;
  if (Z.p.r[0].length < 4) pvpCamps.start(s, G, Z); if (!Z.p.ap.length) pvpApex.start(s, Z);
};

stepPvpIsle.count = (s) => {
  const Z = s.w && s.w.zn, o = { heads: 0, camps: [0, 0, 0], apex: 0, out: 0 }; if (!Z || !Z.p.ap.length) return o;
  for (const q of Z.p.r) for (let c = 0; c < 3; c++) { o.camps[c] += q[c]; o.heads += q[c]; } o.apex = Z.p.ap[0] > 0 ? 1 : 0; o.heads += o.apex;
  for (let i = 0; i < s.npcCount; i++) if (s.ext[i] && s.ext[i].grp >= 1e6 && s.dv.getUint32(i * 64 + 32, true) & FL.ALIVE) o.out++;
  return o;
};

stepPvpIsle.check = (s, G, Z) => {
  const p = Z.p, bad = (m) => 'île PvP : ' + m; if (p.r.length !== 5) return bad('anneaux ' + p.r.length); let n = 0;
  for (const [i, q] of p.r.entries()) {
    if (q.length !== 5 || !Array.isArray(q[3])) return bad(`anneau ${i + 1}`); let k = 0;
    for (const r of q[3]) { if (!(r[0] >= 0 && r[0] < PVP_KINDS.length) || r.length < HEAD || (r[1] & ~(AWAY | 15))) return bad(`groupe ${r.join()}`); for (let m = HEAD; m < r.length; m++) if (!(r[m] >= -s.day - 1 && r[m] <= 100 && r[m] !== 0)) return bad(`tête ${r.join()}`); k += r.length - HEAD; }
    if (k !== q[0] + q[1] + q[2]) return bad(`compte ${i + 1} : ${k}`); n += k; for (const g in q[4]) if (!(q[4][g] > 0)) return bad('reste ' + g);
  }
  if (n > PVP.cap - 1) return bad(`${n} têtes`); if (p.ap.length !== 7 || !(p.ap[0] >= 0 && p.ap[0] <= 100)) return bad('apex ' + p.ap[0]); return p.c.length === 7 ? '' : bad('citadelle');
};
