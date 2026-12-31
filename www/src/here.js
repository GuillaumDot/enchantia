// www/src/here.js — Où est le héros, dit en un nom (pur, 0 DOM/Three/aléa) : le bourg, le lieu-dit ou le pays où il se trouve, seulement s'il le
// connaît. Lu par l'horloge du haut de l'écran (ui_hud.js), à droite de l'heure : un mot, pas une annonce.
//   hereOf(s) -> { name, kind, icon } | null
// Du plus précis au plus large : un bourg, un relais ou un fort dont il a vu le cœur (la carte le nomme alors aussi : map_data.knownPlaces) ou
// qui est le sien (maison, patron, domaine : stake.town) ; un lieu sauvage qu'il a trouvé lui-même (atlas.js) ; sinon le pays qu'il foule
// (zone_words.landName : l'annonce d'entrée le lui a dit). Sous terre, ou dans un bourg dont il ne sait rien : rien.
import { getNpc } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { OUTER } from './settle_strait.js';
import { revealFog } from './explore.js';
import { stake } from './stake.js';
import { atlasOf, foundIx, findOf } from './atlas.js';
import { spotNear } from './wild_spots.js';
import { landName } from './zone_words.js';

const HERE = Object.freeze({ edge: 2, site: 4, spot: 2, icon: Object.freeze({ city: '♜', town: '♜', village: '⌂', hamlet: '⌂', cross: '✚' }) }); // cases au-delà du rayon d'un bourg, autour d'un relais, d'un lieu sauvage
const N = {}, far = (x, y, t) => Math.max(Math.abs(t.x - x), Math.abs(t.y - y));

export function hereOf(s) {
  const i = s.playerIdx; if (!(i >= 0) || !s.dv) return null;
  if (s.dv.getInt16(i * 64 + 4, true) < -1024) return null; // sous terre : ni bourg ni pays
  const n = getNpc(s, i, N), x = n.gridX, y = n.gridY;
  for (let k = 0; k < SETTLEMENTS.length; k++) { const T = SETTLEMENTS[k]; if (far(x, y, T) > (T.r || HERE.site - HERE.edge) + HERE.edge) continue; return revealFog.isRevealed(s, T.x, T.y) || stake.town(s, T.id ?? k) ? { name: T.name, kind: T.kind, icon: HERE.icon[T.kind] || '' } : null; } // un bourg inconnu ne se devine pas, et il n'est pas « le pays »
  for (const T of SITES) if (T.name && far(x, y, T) <= HERE.site) { if (revealFog.isRevealed(s, T.x, T.y)) return { name: T.name, kind: T.kind, icon: '' }; break; }
  for (const T of OUTER.places) if (T.name && far(x, y, T) <= (T.r || HERE.site) && revealFog.isRevealed(s, T.x, T.y)) return { name: T.name, kind: T.kind, icon: '' };
  const A = s.w && s.w.at ? atlasOf(s) : null, p = A && A.h.length ? spotNear(s, x, y, HERE.spot, (q) => A.h.includes(foundIx(s, q.id))) : null, f = p && findOf(s, foundIx(s, p.id));
  if (f) return { name: f.bare, kind: 'spot', icon: '' };
  const c = s.dv.getUint16(i * 64 + 8, true), z = c & 255; return z ? { name: landName(s, z, c >> 15), kind: 'land', icon: '' } : null;
}
hereOf.HERE = HERE;
