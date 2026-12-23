// www/src/pvp_isle.js — L'île d'au-delà du Grand Pont : la faune de ses cinq anneaux, les camps de bêtes, les rôdeurs, la citadelle. Personne n'y
// vit : ni Farm, ni Troc. Pur ; appelé par zone_tick.js, jamais ailleurs. Écrit Z.p (forme : zone_state.js).
//   stepPvpIsle(s, G, Z, beat, t)   mêmes arguments que zone_loop.stepZoneLoop ; les pôles des anneaux : G.rings
//   stepPvpIsle.install(s, G, Z)    sans effet sur un monde repris ;  stepPvpIsle.check(s, G, Z) : '' ou le premier défaut
//   Z.p.r[z - 1] : les trois camps de l'anneau z, au moins un nombre chacun (0 : vide)

export function stepPvpIsle() {} // la faune des anneaux vient avec son étape : rien ne bouge encore sur l'île

stepPvpIsle.install = () => {};

stepPvpIsle.check = (s, G, Z) => (Z.p.r.length === 5 && Z.p.r.every((r) => r.length === 3) ? '' : 'anneaux ' + Z.p.r.length);
