// www/src/zone_words.js — Les mots des zones pour le joueur (pur, 0 DOM) : jamais « Z3 » ni « Mobs », mais « Marais Brumeux », « Terres hostiles ».
// Lu par l'annonce d'entrée (zone_fx.js), la carte (map_zones.js), la fiche (zone_sheet.js) et ceux qui racontent (tid_say.factLine).
//   landName(s, z, pv)      nom du pays : la variante de la zone tirée de la graine (« Gorges Venteuses »), l'anneau sur l'île d'en face
//   enterLine(s, e, pole)   annonce d'un passage { z, sub, pv, big } : [grand, petit] ; big : on change de zone, sinon de sous-zone seulement
//   zoneFact(s, t)          la nouvelle t (sorte 'zfact', a = [zone, quoi (ZW), valeur, clé de la case, genre]) telle qu'un habitant la dit, '' si rien à dire
//   changeLine(s, e)        un changement dont le héros est témoin (événement { t: 'zone', k: 'turn' } de zone_ken.js), '' sinon
//   lairName(z, x, y, kind) le nom d'un foyer : celui de son lieu sur le tracé
import { SUB, ZONES, ZSTATE_NAME, variantOf, profileAt } from './zone_canon.js';
import { zoneGraph } from './zone_graph.js';
import { zoneState } from './zone_state.js';

export const SUB_FR = Object.freeze(['', 'Terres de labeur', 'Pays du marché', 'Lieux à fouiller', 'Terres hostiles']);
export const SUB_DO = Object.freeze(['', 'Champs, coupes et mines : ce que vend le marché vient d\'ici.', 'On y vend ce que donne le pays.', 'Ruines et caches : ce qu\'on y a laissé, ce qu\'on y a volé.', 'Repaires et tanières : c\'est d\'ici que partent les attaques.']);
export const SUB_ICON = Object.freeze(['', '✣', '⚖', '▣', '☠']);
export const LAIR_FR = Object.freeze(['', 'Camp de brigands', 'Tanière', 'Lieu hanté', 'Cimetière', 'Marécage']);
export const LAIR_ICON = Object.freeze(['', '⚔', '◓', '☗', '✟', '≈']);
export const FOYER_FR = Object.freeze(['détruit', 'affaibli', 'actif', 'en reconstruction']);
export const STATE_SAY = Object.freeze(['Les bêtes y font la loi, personne ne tient le pays.', 'Des hommes en armes taxent les champs et détournent le marché.', 'Le mal a pris la terre et l\'eau : les morts s\'y plaisent.', 'Les bêtes reculent, les charrettes passent.']);
export const RES_FR = Object.freeze({ wood: 'bois', clay: 'argile', flax: 'lin', limestone: 'calcaire', copper: 'cuivre', coal: 'charbon', stone: 'pierre', herb: 'plantes rares', iron: 'fer', flint: 'silex', sulfur: 'soufre',
  coke: 'coke', silver: 'argent', gold: 'or', crystal: 'cristaux', basalt: 'basalte', starsteel: 'astracier' });
export const ZW = Object.freeze({ STATE: 0, FOYER: 1, BRIDGE: 2 }); // de quoi parle une nouvelle de zone

export const landName = (s, z, pv = 0) => (pv ? profileAt.rings[z - 1].name : variantOf.of((s.grid ? s.grid.seed : s.seed) >>> 0, z).name);
export const ringLine = 'Au-delà du Grand Pont, personne ne vit.';

// pole : le lieu qui tient cette sous-zone, si le héros l'a déjà vu (son nom ne se devine pas).
export function enterLine(s, e, pole = null) {
  const k = e.sub & 7, land = landName(s, e.z, e.pv), st = e.pv ? '' : ZSTATE_NAME[zoneState(s, e.z)], what = pole && pole.name ? `${SUB_FR[k]}, ${pole.name}` : SUB_FR[k];
  return e.big ? [land, [e.pv ? ringLine : ZONES[e.z - 1].name, st].filter(Boolean).join(' · ')] : [what, [land, st].filter(Boolean).join(' · ')];
}

const IN = { hill: 'au', port: 'au', valley: 'dans la', pines: 'dans la', bocage: 'dans les', slopes: 'dans les', marsh: 'dans le', gorges: 'dans les', oldwood: 'dans la', sunken: 'à la', mines: 'aux', crypts: 'aux', caldera: 'à la', glacier: 'dans les', blasted: 'sur les' };
export const inLand = (s, z) => { const v = variantOf.of((s.grid ? s.grid.seed : s.seed) >>> 0, z); return `${IN[v.key] || 'à'} ${v.name}`; };
const TURN = ['Plus personne ne tient le pays : les bêtes y font la loi', 'Des hommes en armes tiennent le pays et prennent leur part de tout', 'Le mal gagne la terre et l\'eau', 'Le pays respire : les bêtes reculent, les routes sont sûres'];
const cap = (t) => t[0].toUpperCase() + t.slice(1), IS = ['il n\'en reste rien', 'on lui a fait mal, il se terre', 'c\'est de là que viennent les coups', 'on y remue de nouveau'];

// Le nom d'un foyer : celui de son lieu sur le tracé (« Tour de Herbert »), sinon son genre (« Tanière »).
export function lairName(z, x, y, kind = 0) { const G = zoneGraph(), Z = G.zones[z - 1], q = Z && (Z.lairs.find((l) => l.x === x && l.y === y) || Z.poles.find((l) => l.x === x && l.y === y && l.k === SUB.MOBS)); return (q && q.name) || LAIR_FR[kind] || 'Repaire'; }
const lairAt = (z, k, kind) => { const x = Math.round(k / 4096); return lairName(z, x, k - x * 4096, kind); };

export function zoneFact(s, t) {
  const [z, w, v, k, kind] = t.a; if (!ZONES[z - 1]) return ''; const at = inLand(s, z);
  if (w === ZW.STATE) return `${TURN[v] || TURN[0]}, ${at}.`;
  if (w === ZW.FOYER) return `${lairAt(z, k, kind)}, ${at} : ${IS[v] || IS[2]}.`;
  return w === ZW.BRIDGE ? (v > 0 ? `Le pont est refait, ${at} : on passe.` : `Un pont est rompu, ${at} : les charrettes n'y passent plus.`) : '';
}

export function changeLine(s, e) {
  if (e.w === ZW.STATE) return `${landName(s, e.z)} : ${ZSTATE_NAME[e.st].toLowerCase()}. ${STATE_SAY[e.st]}`;
  if (e.w === ZW.FOYER) return cap(`${lairName(e.z, e.x, e.y, e.kind)} : ${IS[e.st] || ''}.`);
  return e.w === ZW.BRIDGE ? (e.st > 0 ? 'Le pont est refait : on passe.' : 'Le pont est rompu.') : '';
}
