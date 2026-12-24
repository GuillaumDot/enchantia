// www/src/zone_law.js — Ce que l'état d'une zone change dans ses quatre sous-zones : un seul tableau, lu par les modules que cela concerne (pur, sans
// effet). Une ligne par état (zone_canon.ZSTATE), 1 partout sauf ce qui bouge ; un monde sans zones (s.w.zn absent) et l'île PvP lisent la ligne neutre.
//   lawOf(s, i)       la ligne de la zone où se trouve l'être i (octet zone) ; lawOf.at(s, z) : celle de la zone z (1..5)
//   Farm : crop (part de la moisson qui rentre), tithe (part de ce qui rentre que les bandes prélèvent), rot (part du grenier gâtée par jour)   [economy, zone_move]
//   Troc : way (attrait de ses bourgs pour un roulier), carts (attelages de plus sur l'île), raid (garde-manger sous lequel une bande détrousse) [caravan, outlaws]
//   Loot : dusk (heures de plus où les morts marchent, le soir et le matin), ghoul (ardeur des goules)                                             [ghosts, fauna_life]
//   Mobs : game (portées du gibier et des bêtes), bold (audace des prédateurs), leave (jours entre deux groupes qui passent dans la zone voisine),
//          press (ce que ses foyers ajoutent à la menace qui pèse sur les Farms)                                            [wild_fate, food_chain, zone_move, zone_threat]
//   Gens : sick (jours entre deux malades, 0 jamais), flee (jours entre deux foyers qui partent)                                                 [zone_move]
import { ZSTATE } from './zone_canon.js';
import { zoneState } from './zone_state.js';

const row = (o) => Object.freeze({ crop: 1, tithe: 0, rot: 0, way: 1, carts: 0, raid: 1, dusk: 0, ghoul: 1, game: 1, bold: 1, press: 1, leave: 0, sick: 0, flee: 0, ...o });
export const LAW = Object.freeze({
  [ZSTATE.WILD]: row({ way: 0.75, game: 1.4, bold: 1.3 }), // faune dense, prédateurs hardis, peu de voyageurs
  [ZSTATE.HELD]: row({ tithe: 0.2, way: 0.7, raid: 1.8, press: 1.25 }), // les bandits prélèvent la récolte et guettent les convois
  [ZSTATE.CORRUPT]: row({ crop: 0.75, rot: 0.02, way: 0.6, dusk: 2, ghoul: 1.5, game: 0.7, press: 1.15, sick: 2, flee: 4 }), // bêtes et plantes malades, morts qui marchent, gens qui partent
  [ZSTATE.PEACE]: row({ way: 1.4, carts: 1, raid: 0.5, game: 0.8, bold: 0.75, press: 0.5, leave: 2 }), // bandes et meutes s'en vont, les convois reviennent
  none: row({})
});

export function lawOf(s, i) {
  if (!s.w || !s.w.zn || !(i >= 0)) return LAW.none;
  const z = s.dv.getUint8(i * 64 + 8); return z >= 1 && z <= 5 && !(s.dv.getUint8(i * 64 + 9) & 0x80) ? LAW[zoneState(s, z)] : LAW.none;
}
const BOLD = new Map(); // une table de faim (food_chain.HUNGER) réglée pour une audace k : chances plus fortes, fermes visées plus tôt
lawOf.bolder = (H, k) => { if (k === 1) return H; let m = BOLD.get(H); if (!m) BOLD.set(H, m = {}); return m[k] || (m[k] = { ...H, odds: H.odds * k, per: H.per * k, desperate: H.desperate / k }); };
lawOf.birth = (s, i, n) => Math.max(1, Math.round(n / lawOf(s, i).game)); // une portée sur n jours, plus ou moins selon le pays
lawOf.at = (s, z) => (s.w && s.w.zn && z >= 1 && z <= 5 ? LAW[zoneState(s, z)] : LAW.none);
