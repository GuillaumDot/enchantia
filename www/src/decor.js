// www/src/decor.js — Chaque foyer arrange sa maison à son idée (pur, 0 DOM/Three/aléa). Le décor n'est jamais stocké : il se lit dans
// ce que le foyer possède (armes et armures de rechange, livres, minerai, peaux, herbes, provisions), dans ce qu'il fait (métier),
// dans ce qu'il aime (tempérament de chacun) et dans ce qu'il peut s'offrir (bourse, rang de la maison). Le fier pend sa lame et
// sa bannière, le pieux dresse un autel, le rêveur met des plantes, le jovial roule des tonneaux et ajoute des chaises, le méfiant
// barricade sa porte (et tout le monde après un cambriolage), le pauvre n'a qu'une paillasse. Même règle chez le héros.
// decorOf(s, r) -> [{ k, x, y, h, rot, sc, tilt, tint, why }] : modèle, case (flottante), hauteur au-dessus du sol (m), angle du rendu (rotation.y),
// échelle, inclinaison dans le plan du mur, teinte (0xRRGGBB ou null), raison (« la lame de Jehan »). gfx_interior.js le pose.
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { roomSpots } from './interiors.js';
import { hallDecor } from './hall_deco.js'; import { levelDecor } from './level_deco.js';
import { residents } from './owner.js';
import { mine } from './locks.js';
import { traitsOf } from './hero_traits.js';
import { npcRole } from './npc_look.js';
import { personOf } from './npc_names.js';
import { WEAPON_MATRIX, ARMOR_MATRIX } from './data_gear.js';

const FL = MATH_CAPS.FLAGS, N = {};
// rich / poor : bourse du foyer (c) ; burgled : jours pendant lesquels on reste barricadé ; max : objets par maison (draw calls).
export const DECOR = Object.freeze({ rich: 150, poor: 15, burgled: 10, max: 9, maxRich: 12 });
const WPN = { sword: 'wpn_sword', dagger: 'wpn_sword', knife: 'wpn_sword', seax: 'wpn_sword', shortsword: 'wpn_sword', falchion: 'wpn_sword', sabre: 'wpn_sword', longsword: 'wpn_sword',
  rapier: 'wpn_sword', greatsword: 'wpn_sword', axe: 'wpn_axe', greataxe: 'wpn_axe', francisca: 'wpn_axe', spear: 'wpn_spear', pike: 'wpn_spear', halberd: 'wpn_spear', bill: 'wpn_spear',
  trident: 'wpn_spear', javelin: 'wpn_spear', pitchfork: 'wpn_spear', bow: 'wpn_bow', longbow: 'wpn_bow', crossbow: 'wpn_bow', mace: 'hm_tool_mace', morningstar: 'hm_tool_mace',
  warhammer: 'hm_tool_hammer', maul: 'hm_tool_hammer', club: 'hm_tool_stick', staff: 'hm_tool_staff' };
const ARM = { mail: 'armor_mail', scale: 'armor_mail', brigandine: 'armor_mail', plate: 'armor_plate', gambeson: 'armor_gambeson', leather: 'armor_tunic', hide: 'armor_tunic' };
// Ce qui a son modèle propre (gear_pack.js) est montré tel quel, centré : hauteur du milieu au mur ; au sol, posé. `g` = l'objet, `k` garde la
// silhouette de l'ancien modèle (emprise au sol, repli tant que le fichier n'est pas là).
const OWN = { hm_tool_hoe: 'hoe', hm_basket: 'basket', hm_bedroll: 'roll', hm_quiver: 'quiver', hm_tool_hammer: 'hammer' }, MIDH = { wpn_spear: 1.95, wpn_shield: 1.6, hm_tool_staff: 1.5, hm_quiver: 1.5 };
// Pose des modèles (mesurés) : place, hauteur de l'origine, échelle, inclinaison.
const FIT = { wpn_sword: ['wall', 1.2, 1, 0.5], wpn_axe: ['wall', 1.25, 1, -0.45], wpn_spear: ['wall', 1.95, 0.8, 1.5708], wpn_bow: ['wall', 1.55, 1, 0.3], wpn_shield: ['wall', 1.6, 0.8, 0],
  hm_tool_mace: ['wall', 1.75, 1.2, 0.4], hm_tool_hammer: ['wall', 1.75, 1.3, 0.3], hm_tool_stick: ['wall', 1.7, 1, 0.3], hm_tool_staff: ['wall', 0.9, 1, 0.12], hm_tool_hoe: ['floor', 0.8, 1, 0.18],
  armor_mail: ['wall', 1.35, 0.9, 0], armor_plate: ['wall', 1.35, 0.85, 0], armor_gambeson: ['wall', 1.35, 0.9, 0], armor_tunic: ['wall', 1.35, 0.9, 0], hm_cloak_fur: ['wall', 0.15, 1, 0],
  hm_quiver: ['wall', 0.05, 1, 0.2], torch_wall: ['wall', 1.45, 1, 0], banner_z5: ['floor', 0, 0.68, 0], int_bookshelf: ['side', 0, 0.95, 0], int_candelabra: ['floor', 0, 1, 0],
  shrine_z1: ['floor', 0, 0.42, 0], statue_broken: ['floor', 0, 0.34, 0], throne_z5: ['floor', 0, 0.55, 0], fern_01: ['floor', 0, 0.42, 0], bush_03: ['floor', 0, 0.36, 0],
  mushroom_cluster_01: ['table', 0, 0.7, 0], prop_lantern: ['table', 0, 0.62, 0], hm_kettle: ['table', -0.66, 1, 0], ore_iron: ['table', 0, 0.16, 0], ore_gold: ['table', 0, 0.14, 0],
  ore_copper: ['table', 0, 0.16, 0], ore_silver: ['table', 0, 0.14, 0], prop_barrel: ['floor', 0, 0.8, 0], prop_barrel_02: ['floor', 0, 0.8, 0], prop_crate: ['floor', 0, 0.7, 0],
  prop_crate_02: ['floor', 0, 0.62, 0], hm_basket: ['floor', -1.0, 1, 0], hm_bedroll: ['floor', -0.97, 1, 0], woodpile: ['hearth', 0, 0.42, 0], prop_barricade: ['door', 0, 0.5, 0],
  int_chair_wood: ['floor', 0, 1, 0], int_rug: ['rug', 0.005, 1, 0] };
// Teinte du tapis selon le goût : [riche, modeste].
const RUG = { pious: [0xfff2d8, 0xd8c8a8], gentle: [0x9fd080, 0x86a86c], dreamy: [0xb890e0, 0x9478b0], proud: [0xe04a3a, 0xb06048], jovial: [0xf0b850, 0xc89850], loyal: [0x5080e0, 0x6884b0],
  grim: [0x6a6660, 0x5a5650], curious: [0x48c0c0, 0x60a098] };
const LOOK = { wpn_sword: 'lame', wpn_axe: 'hache', wpn_spear: 'lance', wpn_bow: 'arc', wpn_shield: 'bouclier', hm_tool_mace: 'masse', hm_tool_hammer: 'marteau', hm_tool_stick: 'gourdin', hm_tool_staff: 'bâton' };

// Le foyer de la pièce : ses habitants (et le héros chez lui). Les morts et les enfants en bas âge ne décorent pas.
export function householdOf(s, r) {
  const L = residents(s, r.id).slice(); if (s.playerIdx >= 0 && mine(s, r)) L.unshift(s.playerIdx);
  return L;
}

// Ce que le foyer a, fait, aime et peut s'offrir.
export function tasteOf(s, r) {
  const P = { L: householdOf(s, r), tmp: {}, roles: {}, purse: 0, wpn: [], arm: [], shield: 0, books: 0, ore: {}, pelt: 0, herb: 0, food: 0, tier: r.tier | 0, burgled: false, who: {} };
  for (const i of P.L) {
    const n = getNpc(s, i, N), e = s.ext[i] || {}, role = i === s.playerIdx ? 'hero' : npcRole(n, e), t = traitsOf(s, i).temper.k, name = personOf(s, i).first || '';
    if (((n.ageLife ?? 3) & 7) < 2) continue;
    P.tmp[t] = (P.tmp[t] | 0) + 1; P.roles[role] = (P.roles[role] | 0) + 1; P.purse += n.copper | 0;
    const g = e.gear || {}, inv = e.inv || {}, spare = (k) => (inv[k] | 0) > 0;
    for (const k of [g.weapon, ...Object.keys(inv)]) { const w = k && WEAPON_MATRIX[k], m = w && WPN[w.base]; if (m && !P.wpn.some((q) => q[0] === m)) { P.wpn.push([m, i, k]); P.who[m] = name; } }
    for (const k of Object.keys(inv)) {
      const a = ARMOR_MATRIX[k]; if (a && spare(k)) { if (a.base === 'shield') P.shield = k; else if (ARM[a.base] && !P.arm.includes(ARM[a.base])) P.arm.push(ARM[a.base]); }
      if (k.startsWith('wr_') || k === 'book') P.books += inv[k] | 0;
      else if (k.startsWith('ore_')) P.ore[k] = (P.ore[k] | 0) + inv[k];
      else if (/^(pelt|hide|fur)$/.test(k)) P.pelt += inv[k] | 0;
      else if (/herb|mushroom|sage|yarrow|moss|mandrake|nightshade/.test(k)) P.herb += inv[k] | 0;
      else if (/^(bread|meat|jerky|fish|wheat|cheese|ale|wine|honey|apple|turnip)$/.test(k)) P.food += inv[k] | 0;
    }
    if (g.off && ARMOR_MATRIX[g.off] && ARMOR_MATRIX[g.off].base === 'shield') P.shield = g.off;
  }
  const b = s.w && s.w.bg && s.w.bg[r.town]; P.burgled = !!(b && b[1] === r.id && !b[2] && s.day - b[0] <= DECOR.burgled); // [jour, pièce, pris] (burglary.js)
  P.rich = P.purse + P.tier * 60 >= DECOR.rich; P.poor = P.purse + P.tier * 60 < DECOR.poor && !P.L.includes(s.playerIdx);
  return P;
}

// Ce que le foyer veut montrer, par ordre d'envie : [modèle, envie, raison, teinte].
function wants(s, r, P) {
  const W = [], T = (k) => P.tmp[k] | 0, R = (k) => P.roles[k] | 0, has = (k) => r.items.some((it) => it.k === k), add = (k, w, why, tint = null, g = OWN[k] || '') => { if (w > 0) W.push([k, w, why, tint, 0, g]); };
  for (const [m, i, k] of P.wpn) add(m, 3 + 2 * (T('proud') + T('bold') + T('hot')) + R('guard') + R('hunter') + (i === s.playerIdx ? 2 : 0), `${P.who[m] ? 'la ' + (LOOK[m] || 'arme') + ' de ' + P.who[m] : 'une arme'}, au mur`, null, k);
  if (P.shield || R('guard')) add('wpn_shield', 3 + R('guard') + T('loyal'), 'un bouclier aux couleurs du bourg', 0x6a2a24 + ((r.town * 0x1f3d) & 0x3f3f3f), P.shield || 'shield_wood');
  for (const a of P.arm) add(a, 4, 'une armure de rechange, pendue à sa patère');
  if (R('hunter') || P.pelt) add('hm_cloak_fur', 3 + R('hunter') + Math.min(3, P.pelt), 'une peau tendue au mur'), add('hm_quiver', R('hunter') * 2, 'le carquois');
  if (R('smith')) add('hm_tool_hammer', 5, 'le marteau du forgeron'), add('ore_iron', 3, 'un morceau de minerai qu\'on garde');
  for (const k in P.ore) add(k, 2 + Math.min(3, P.ore[k]) + T('curious') * 2, 'une pierre de la mine, pour la montrer');
  if (R('farmer')) add('hm_tool_hoe', 3, 'la houe contre le mur'), add('hm_basket', 3, 'un panier de récolte');
  if (P.books >= 2 || R('scholar') || (T('curious') && P.rich)) { if (!has('int_bookshelf')) add('int_bookshelf', 3 + P.books + R('scholar') * 3, 'des livres sur l\'étagère'); add('prop_lantern', 2 + R('scholar'), 'une lampe pour lire'); }
  if (T('pious') || R('priest')) add('shrine_z1', 4 + 2 * T('pious') + R('priest') * 2, 'un petit autel'), add('int_candelabra', 2 + T('pious'), 'des cierges');
  if (T('dreamy') || T('gentle') || P.herb >= 2) add('fern_01', 2 + T('dreamy') + T('gentle') + (P.herb >> 1), 'des plantes'), add('bush_03', 1 + T('dreamy'), 'des fleurs');
  if (P.herb >= 2 || R('scholar')) add('mushroom_cluster_01', 1 + (P.herb >> 1), 'des herbes qui sèchent');
  if (T('jovial')) add('prop_barrel_02', 3 + T('jovial'), 'un tonneau pour les amis'), add('int_chair_wood', 2 + T('jovial'), 'une chaise de plus pour les visites');
  if (T('greedy') || P.food >= 4) add('prop_barrel', 2 + T('greedy') * 2 + (P.food >> 2), 'des provisions'), add('hm_basket', 1 + T('greedy'), 'un panier de vivres');
  if (T('thrifty') || T('sly') || R('merchant') || R('carter')) add('prop_crate', 2 + T('thrifty') + R('merchant') * 2 + R('carter'), 'des caisses de réserve');
  if (R('merchant') && P.rich) add('ore_gold', 2, 'une pépite sur la table');
  if (T('hardy') || R('farmer') || r.type === 'cabin' || r.type === 'farm') add('woodpile', 2 + T('hardy'), 'du bois pour l\'hiver');
  if (T('wary') || P.burgled) add('prop_barricade', 3 + T('wary') * 2 + (P.burgled ? 6 : 0), P.burgled ? 'la porte barricadée depuis le cambriolage' : 'de quoi bloquer la porte'), add('torch_wall', 2 + (P.burgled ? 2 : 0), 'une torche, pour y voir la nuit');
  if (T('proud') || T('loyal') || R('king')) add('banner_z5', (T('proud') + T('loyal')) * 2 + (P.rich ? 2 : 0) + R('king') * 6, 'la bannière', 0x6a2a24 + ((r.town * 0x1f3d) & 0x3f3f3f));
  if (R('king') || (P.rich && r.type === 'manor' && T('proud'))) add('throne_z5', 5 + R('king') * 5, 'le fauteuil du maître');
  if (P.rich) add('int_candelabra', 2, 'un chandelier'), add('statue_broken', T('curious') * 3 + T('proud'), 'une statue rapportée de loin');
  if (R('guard')) add('hm_kettle', 2, 'le casque posé sur la table');
  if (!has('int_rug') && !P.poor) { const k = Object.keys(RUG).sort((a, b) => T(b) - T(a))[0], c = RUG[k] && T(k) ? RUG[k][P.rich ? 0 : 1] : P.rich ? 0xe04a3a : 0xc8a070; add('int_rug', 2 + (P.rich ? 3 : 0) + T(k), 'un tapis', c); }
  if (P.poor) add('hm_bedroll', 5, 'une paillasse de plus');
  return W;
}

// Places du décor dans le repère de la pièce (cases ; murs à ±1,5 ; lz = +1 côté porte) et normale vers la pièce.
const WALLS = [[-0.62, -1.43, 0, 1], [0.62, -1.43, 0, 1], [-1.43, -0.5, 1, 0], [1.43, -0.5, -1, 0], [-1.43, 0.55, 1, 0], [1.43, 0.55, -1, 0], [-1.1, -1.43, 0, 1], [1.1, -1.43, 0, 1], [-0.95, 1.43, 0, -1], [0.95, 1.43, 0, -1]];
const FLOOR = [[-1.2, -1.2], [1.2, -1.2], [-1.25, 1.2], [1.25, 1.2], [-1.25, -0.4], [1.25, -0.4], [-1.25, 0.55], [1.25, 0.55], [-0.55, -1.25], [0.55, -1.25]];
const SIDE = [[-1.3, -0.25, 1, 0], [1.3, -0.25, -1, 0], [-1.3, 0.55, 1, 0], [1.3, 0.55, -1, 0]];
const TALL = /stair_|ladder|bookshelf|cupboard|hearth|candelabra|shrine|forge|mill|haystack|portcullis|well/;
const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// Places des listes ci-dessus (pièce de 3x3) rendues dans une pièce de r.w x r.dp (room_fit.js) : ce qui touche un mur suit le mur repoussé, le reste s'étire.
const span = (v, n) => (Math.abs(v) >= 1.25 ? v + Math.sign(v) * n : v * (1 + n / 1.5));
const loc = (r, lx, lz, nx, nz) => { const hw = ((r.w || 3) - 1) >> 1, dz = (r.dp || 3) - 3; return roomSpots.local(r, span(lx, hw - 1), lz >= 1.25 ? lz : lz <= -1.25 ? lz - dz : lz - (dz * (1.25 - lz)) / 2.5, nx, nz); };
const HOMES = /^(house|cottage|manor|farm|cabin|shack|smithy|mill|herbalist)$/; // on décore chez soi, pas la geôle, le temple ni la caserne

// Le décor de la pièce r, choisi par son foyer (vide pour une pièce sans habitant ni maître : bâtiment public, maison abandonnée).
export function decorOf(s, r) {
  if (!r || !r.in) return []; if (r.lv) return levelDecor(r); const hall = hallDecor(r); // taverne, église, château, logis du roi : l'habillage de la salle d'abord
  if (!HOMES.test(r.type)) return hall;
  const P = tasteOf(s, r); if (!P.L.length) return hall;
  const W = wants(s, r, P), seed = (s.seed ^ 0x6dec) | 0, door = { x: r.in[0], y: r.in[1] }, out = hall, used = hall.slice();
  for (const w of W) w[4] = w[1] + ((hash2D(r.id, w[0].length * 31 + w[0].charCodeAt(4), seed) >>> 0) % 5) * 0.3; // goût de chacun : à envie égale, pas le même choix
  W.sort((a, b) => b[4] - a[4]);
  const n0 = hall.length, cap = P.poor ? 3 : P.rich ? DECOR.maxRich : DECOR.max, rot0 = (hash2D(r.id, 3, seed) >>> 0) % 4;
  const hw = ((r.w || 3) - 1) >> 1, z0 = 2 - (r.dp || 3), inside = (p) => { const lz = (p.x - r.x) * r.d[0] + (p.y - r.y) * r.d[1]; return lz <= 1.35 && lz >= z0 - 1.35 && Math.abs((p.x - r.x) * r.d[1] - (p.y - r.y) * r.d[0]) <= hw + 0.35; };
  const free = (p, rad, tall) => inside(p) && d2(p, door) > (tall ? 1.1 : 0.85) && !used.some((q) => !q.wall && !q.top && d2(q, p) < rad) && !r.items.some((it) => it.k !== 'int_rug' && d2(it, p) < (TALL.test(it.k) || tall ? 0.8 : 0.65));
  const wallFree = (p) => d2(p, door) > 0.8 && !used.some((q) => q.wall && d2(q, p) < 0.5) && !r.items.some((it) => TALL.test(it.k) && d2(it, p) < 0.7);
  const table = r.items.find((it) => it.k === 'int_table_wood' && (it.use === 'seat' || it.use === 'bar')), tops = table ? [[0, 0], [0.22, 0.12], [-0.22, -0.1]] : [];
  const hearth = r.items.find((it) => it.use === 'hearth');
  const seen = (L, k0) => L.map(([lx, lz, nx, nz], j) => ({ ...loc(r, lx, lz, nx, nz), j: (j + L.length - k0 % L.length) % L.length })).sort((a, b) => (Math.sin(b.rot) + Math.cos(b.rot) > 0) - (Math.sin(a.rot) + Math.cos(a.rot) > 0) || a.j - b.j);
  const walls = seen(WALLS, rot0), sides = seen(SIDE, 0); // d'abord les murs qu'on voit en entrant (la vue regarde le nord-ouest), puis les autres
  for (const [k, , why, tint, , g] of W) {
    if (out.length >= cap + n0 || out.some((d) => d.k === k)) continue;
    const [where, h, sc, tilt] = FIT[k] || ['floor', 0, 1, 0]; let at = null, wall = false;
    if (where === 'wall') { for (const p of walls) if (!at && wallFree(p)) { at = p; wall = true; } }
    else if (where === 'side') { for (const p of sides) if (!at && free(p, 0.9, true)) at = p; }
    else if (where === 'table') { const t = tops[out.filter((d) => d.top).length]; if (t && table) at = { x: table.x + t[0], y: table.y + t[1], rot: table.rot, top: (table.sc || 1) * 0.95 }; }
    else if (where === 'hearth') { if (hearth) for (const sd of [0.95, -0.95]) { const p = { x: hearth.x + Math.cos(hearth.rot) * sd, y: hearth.y - Math.sin(hearth.rot) * sd, rot: hearth.rot }; if (!at && free(p, 0.6, false)) at = p; } }
    else if (where === 'door') { for (const sd of [1, -1]) { const p = { x: r.in[0] + r.d[1] * sd * 0.8 - r.d[0] * 0.35, y: r.in[1] - r.d[0] * sd * 0.8 - r.d[1] * 0.35, rot: Math.atan2(r.d[0], r.d[1]) }; if (!at && inside(p) && !used.some((q) => !q.wall && d2(q, p) < 0.5) && !r.items.some((it) => it.k !== 'int_rug' && d2(it, p) < 0.6)) at = p; } }
    else if (where === 'rug') at = { ...loc(r, 0, 0.1), rot: loc(r, 0, 0).rot + (P.rich ? 0 : 1.5708) };
    else for (let j = 0; j < FLOOR.length && !at; j++) { const [lx, lz] = FLOOR[(j + rot0) % FLOOR.length], p = loc(r, lx, lz, -lx, -lz); if (free(p, 0.7, TALL.test(k) || k === 'banner_z5' || k === 'throne_z5')) at = p; }
    if (!at) continue;
    const d = { k, x: at.x, y: at.y, h: (at.top || 0) + h, rot: at.rot, sc, tilt: wall ? tilt : where === 'floor' && k === 'hm_tool_hoe' ? tilt : 0, tint: tint ?? null, why };
    if (at.top) d.top = 1; if (wall) d.wall = 1; if (g) { d.g = g; d.gh = wall ? MIDH[k] || 1.65 : 0; }
    out.push(d); used.push(d);
  }
  return out;
}
