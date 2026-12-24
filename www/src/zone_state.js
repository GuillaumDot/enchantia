// www/src/zone_state.js — L'état des zones (pur) : la forme de s.w.zn, sauvegardée avec le monde, et les lecteurs que tout le monde appelle.
// Un seul objet, du JSON nu (ni Map, ni Set, ni tableau typé), créé par zone_tick.installZones. Qui remplit une partie en dit le détail en
// tête de son module ; les rangs ci-dessous (ZI, NI, FI) sont figés, on n'ajoute qu'au bout.
//   s.w.zn = { d, h,             dernier jour et dernière heure absolue (jour * 24 + heure) déjà joués (zone_tick.js)
//     z: [5 × [état ZSTATE, jours dans l'état, équilibre trophique 0..100, contrôle humain 0..100, corruption 0..100, empreinte du héros]]
//     n: [20 × [stock, pression 0..100, pertes, jour d'échéance]]   rang : zoneGraph.node(z, k), soit (z - 1) * 4 + k - 1
//     f: [foyers × [zone, genre LAIR, état FOYER, jour d'échéance, jour de naissance, groupe de s.w.cz ou -1, bourse, vivres, biens, x, y]]
//     a: { br: { clé: [état 0 rompu … 100 neuf, jour où l'ouvrage sera refait] }, rv: [9 biefs, souillure 0..100], ug: [état, échéance] du
//          souterrain, ws: [5 zones, cendres et fumée 0..100] }                                                            (zone_arteries.js)
//     p: { r: [5 anneaux × [têtes des bêtes, des morts, des monstres, groupes, restes]], ap: [l'apex], c: [la Citadelle] } }   (pvp_isle.js)
// Lecteurs : purs, sans effet, justes même avant installZones (pays sauvage, ponts debout, eau claire).
//   zoneState(s, z) -> 0..3 (ZSTATE)            zoneInfo(s, z) -> { z, v, name, land, st, state, days, troph, ctrl, rot, mark, stock [4], press [4] }
//   foyersOf(s, z) -> [{ i, z, kind, st, due, born, grp, purse, food, goods, x, y }] (z 0 : tous ; détruits compris)
//   bridgeOk(s, b) -> on passe ? b : l'ouvrage de bridge_plan (null, comme bridgeAt hors d'un pont : on passe), ou sa clé ; bridgeOk.key(b) : sa plus petite case (x * 4096 + y, entier)
//   reachOf(s, k) -> { k, z, foul } : bief 0 (source) à 8 (estuaire), sa zone, sa souillure
//   znOf(s) -> l'état, créé au besoin (écrivains seulement) ; znOf.tell(s, k, z, o) : événement { t: 'zone', k, z, …, tick }
import { worldOf } from './climate.js';
import { fleuveAt } from './fleuve.js';
import { variantOf, ZONES, ZSTATE_NAME } from './zone_canon.js';

export const ZI = Object.freeze({ ST: 0, DAYS: 1, TROPH: 2, CTRL: 3, ROT: 4, MARK: 5 });
export const NI = Object.freeze({ STOCK: 0, PRESS: 1, LOSS: 2, DUE: 3 });
export const FI = Object.freeze({ Z: 0, KIND: 1, ST: 2, DUE: 3, BORN: 4, GRP: 5, PURSE: 6, FOOD: 7, GOODS: 8, X: 9, Y: 10 });
export const FOYER = Object.freeze({ GONE: 0, WEAK: 1, LIVE: 2, REBUILD: 3 });
export const BEAT = Object.freeze({ MIN: 0, HOUR: 1, DAY: 2 }); // les trois temps de la simulation macro (zone_tick.js)
const Z0 = [0, 0, 50, 50, 0, 0], N0 = [0, 0, 0, 0], at = (s) => (s.w && s.w.zn) || null;

export function znOf(s) {
  const W = worldOf(s), h = s.day * 24 + Math.floor(s.minute / 60);
  return W.zn || (W.zn = { d: s.day, h, z: ZONES.map(() => Z0.slice()), n: Array.from({ length: 20 }, () => N0.slice()), f: [], a: { br: {}, rv: new Array(9).fill(0), ug: [100, 0], ws: [0, 0, 0, 0, 0] }, p: { r: ZONES.map(() => [0, 0, 0]), ap: [], c: [] } });
}
znOf.tell = (s, k, z, o) => { s.events.push({ t: 'zone', k, z, ...o, tick: s.tick }); };

export function zoneState(s, z) { const Z = at(s), r = Z && Z.z[z - 1]; return r ? r[0] : 0; }

export function zoneInfo(s, z) {
  const Z = at(s), c = ZONES[z - 1]; if (!c) return null;
  const r = Z ? Z.z[z - 1] : Z0, n = [0, 1, 2, 3].map((k) => (Z ? Z.n[(z - 1) * 4 + k] : N0)), seed = (s.grid ? s.grid.seed : s.seed) >>> 0;
  return { z, v: variantOf(seed, z), name: c.name, land: variantOf.of(seed, z).name, st: r[0], state: ZSTATE_NAME[r[0]], days: r[1], troph: r[2], ctrl: r[3], rot: r[4], mark: r[5], stock: n.map((q) => q[0]), press: n.map((q) => q[1]) };
}

export function foyersOf(s, z = 0) {
  const Z = at(s), out = []; if (Z) Z.f.forEach((f, i) => { if (!z || f[0] === z) out.push({ i, z: f[0], kind: f[1], st: f[2], due: f[3], born: f[4], grp: f[5], purse: f[6], food: f[7], goods: f[8], x: f[9], y: f[10] }); });
  return out;
}

const KEY = new WeakMap();
export function bridgeOk(s, b) { if (b === null || b === undefined) return true; const Z = at(s), r = Z && Z.a.br[typeof b === 'object' ? bridgeOk.key(b) : b]; return !r || r[0] > 0; }
bridgeOk.key = (b) => { let k = KEY.get(b); if (k === undefined) { k = 1e12; for (let i = 0; i < b.cells.length; i += 2) k = Math.min(k, b.cells[i] * 4096 + b.cells[i + 1]); KEY.set(b, k); } return k; }; // le numéro d'un ouvrage change avec l'ordre où on les découvre, pas ses cases

export function reachOf(s, k) { const Z = at(s); return { k, z: fleuveAt.zone[k], foul: Z ? Z.a.rv[k] : 0 }; }
