// www/src/zone_arteries.js — Les artères qui relient les zones : le Fleuve commun (ce qu'on y jette descend de bief en bief), les ponts, le
// souterrain (bas-fonds de Z1 et ruines de Z4), les vents (cendres et fumées). Pur ; appelé par zone_tick.js, jamais ailleurs. Écrit Z.a (forme :
// zone_state.js) ; se lit par bridgeOk et reachOf.
//   stepArteries(s, G, Z, beat, t)   mêmes arguments que zone_loop.stepZoneLoop
//   stepArteries.install(s, G, Z)    sans effet sur un monde repris ;  stepArteries.check(s, G, Z) : '' ou le premier défaut
import { BEAT } from './zone_state.js';

const RV = 0.5, WS = 0.7; // ce qui reste, d'un jour à l'autre, d'une eau souillée et d'un ciel de cendres

export function stepArteries(s, G, Z, beat, t) {
  if (beat !== BEAT.DAY) return;
  const a = Z.a; for (let k = 0; k < a.rv.length; k++) a.rv[k] = Math.floor(a.rv[k] * RV);
  for (let z = 0; z < a.ws.length; z++) a.ws[z] = Math.floor(a.ws[z] * WS);
  for (const k in a.br) if (a.br[k][0] <= 0 && t.d >= a.br[k][1]) delete a.br[k]; // l'échéance passée, l'ouvrage est refait
}

stepArteries.install = () => {};

stepArteries.check = (s, G, Z) => {
  const a = Z.a; if (a.rv.length !== 9 || a.ws.length !== 5) return `artères ${a.rv.length} ${a.ws.length}`;
  for (const v of [...a.rv, ...a.ws]) if (!(v >= 0 && v <= 100)) return `artère à ${v}`;
  return '';
};
