// www/src/settle_camps.js — Lieux de regroupement du grand monde (pur, ZÉRO import hors settle_grid / settle_feat) : mine, cabanes
// de pêcheurs, fort en ruine tenu par des pillards, tour de péage, ermitage, camp de rouliers, cercle de druides, pavillon de
// chasse, vieux cimetière, second repaire. Chaque lieu a une raison d'être là (route, eau, forêt, roche), ses occupants
// (ancres -> town_life) et son ambiance (amb -> audio_loc). Construits par settle_sites.layoutSites avec ses outils (h).
import { TC, hf, put, at, disk, fillRect } from './settle_grid.js';
import { trail } from './settle_trail.js';
import { pondAt } from './settle_feat.js';
import { toward } from './settle_land.js';
import { fenceRun } from './fence_line.js';

export const CAMPS = [ // road + u : le long de cette route, en retrait de `off` cases (côté side) ; by : entre ces bourgs, à l'écart (repaires cachés) ; la graine et le pays fixent la place (settle_sites.place)
  { key: 'corbeau', name: 'Mine du Corbeau', of: 'du Corbeau', ore: 'iron', kind: 'mine', road: ['sylve', 'rochefer'], u: 0.72, off: 20, r: 6, zone: 3, amb: 0 },
  { key: 'lac', name: 'Cabanes du Lac', kind: 'fisher', road: ['saules', 'boisjoli'], u: 0.45, off: 18, side: 1, r: 7, zone: 2, amb: 'port' },
  { key: 'vieuxguet', name: 'Ruines de Vieux-Guet', kind: 'ruin', by: ['cendres', 'gardebrume'], out: 44, r: 7, zone: 3, amb: 'bandit', danger: 1 },
  { key: 'peage', name: 'Tour du Péage', kind: 'tower', road: ['sylve', 'rochefer'], u: 0.4, r: 5, zone: 3, amb: 'barracks' },
  { key: 'ermitage', name: 'Ermitage du Vieux Saule', kind: 'hermit', road: ['ruchers', 'tourbe'], u: 0.78, off: 22, r: 5, zone: 3, amb: 'shrine' },
  { key: 'rouliers', name: 'Camp des Rouliers', kind: 'nomad', road: ['ruchers', 'tourbe'], u: 0.45, r: 6, zone: 2, amb: 'market' },
  { key: 'anciens', name: 'Cercle des Anciens', kind: 'stones', road: ['cendres', 'gardebrume'], u: 0.5, off: 18, r: 6, zone: 2, amb: 'shrine' },
  { key: 'loupsgris', name: 'Camp des Loups-Gris', kind: 'bandit', by: ['tourbe', 'havre'], out: 30, r: 7, zone: 3 },
  { key: 'pavillon', name: 'Pavillon de chasse', kind: 'hunt', road: ['saules', 'boisjoli'], u: 0.8, off: 20, side: -1, r: 5, zone: 3, amb: 'lumber' },
  { key: 'steles', name: 'Champ des Stèles', kind: 'graves', road: ['moulin', 'havre'], u: 0.55, off: 14, r: 6, zone: 2, amb: 'cemetery' }
];

// h = { P (décor), A (ancre d'habitant : x, y, métier, hostile, niveau), ring, fork (poteau d'embranchement), lot, nearestRoad }
export const CAMP_BUILD = {
  mine(t, roads, h) { // galerie face au sentier, filons affleurants, wagonnet, baraque des mineurs, feu
    const a = way(t, roads, h, 2.5), cx = Math.cos(a), cy = Math.sin(a);
    disk(t.x, t.y, 3.2, TC.YARD); disk(t.x, t.y, 1.2, TC.PLAZA); h.P(t, 'campfire_01', t.x, t.y); t.camp = [t.x, t.y];
    h.P(t, 'cave_entrance', t.x - cx * 4.4, t.y - cy * 4.4, Math.atan2(cx, cy)); t.cave = [Math.round(t.x - cx * 4.4), Math.round(t.y - cy * 4.4)]; // la bouche de la galerie (mine.js)
    h.ring(t, 5, 3.9, a + 1.9, (x, y, b, i) => h.P(t, ['ore_iron', 'ore_coal', 'ore_copper', 'rubble_pile', 'ore_silver'][i], x, y, b));
    h.lot(t, t.x + cy * 4.6 + cx * 1.5, t.y - cx * 4.6 + cy * 1.5, Math.atan2(-cy, cx), 'house_z1_03', 0.8);
    h.P(t, 'prop_cart_02', t.x + cx * 2.2 - cy * 1.6, t.y + cy * 2.2 + cx * 1.6, a); h.P(t, 'prop_crate_02', t.x - cx * 1.4 - cy * 2.4, t.y - cy * 1.4 + cx * 2.4);
    for (const sd of [-1, 1]) h.P(t, 'prop_lantern', t.x - cx * 2.6 - cy * sd * 2.2, t.y - cy * 2.6 + cx * sd * 2.2);
    h.A(t, t.x - cx * 2.4, t.y - cy * 2.4, 4); h.A(t, t.x + 1.6, t.y + 1.4, 5); h.A(t, t.x + cx * 2.6 + cy, t.y + cy * 2.6 - cx, 0, 0, 7);
  },
  fisher(t, roads, h) { // étang poissonneux, deux cabanes sur pilotis, ponton, barques, filets, tonneaux de salaison
    const ar = way(t, roads, h, 3), wa = toward(t.x, t.y, 4, t.r + 10, 'wet'), a = wa === null ? ar : wa + Math.PI; // ponton et bassin du côté du lac
    const cx = Math.cos(a), cy = Math.sin(a), wx = Math.round(t.x - cx * 4), wy = Math.round(t.y - cy * 4);
    pondAt(wx, wy, 3.4, t.id); disk(t.x + cx * 2, t.y + cy * 2, 1.4, TC.PLAZA); h.P(t, 'campfire_01', t.x + cx * 2, t.y + cy * 2); t.camp = [Math.round(t.x + cx * 2), Math.round(t.y + cy * 2)];
    for (const sd of [-1, 1]) { h.lot(t, t.x + cy * sd * 5 - cx * 0.5, t.y - cx * sd * 5 - cy * 0.5, Math.atan2(-cy * sd, cx * sd), 'stilt_hut', 0.86); h.P(t, 'laundry_line', t.x + cy * sd * 2.6 - cx * 0.6, t.y - cx * sd * 2.6 - cy * 0.6, a); }
    h.P(t, 'bldg_dock', t.x - cx * 0.9, t.y - cy * 0.9, Math.atan2(-cx, -cy)); h.P(t, 'boat_row', wx + cy * 1.6, wy - cx * 1.6, a + 0.7); h.P(t, 'boat_barque', wx - cy * 1.4 - cx, wy + cx * 1.4 - cy, a - 0.4);
    h.P(t, 'prop_barrel_02', t.x + cx * 1.2 + cy * 2.2, t.y + cy * 1.2 - cx * 2.2); h.P(t, 'prop_barrel', t.x + cx * 0.4 + cy * 2.6, t.y + cy * 0.4 - cx * 2.6); h.P(t, 'prop_crate', t.x + cx * 1.4 - cy * 2.4, t.y + cy * 1.4 + cx * 2.4, 0.4);
    h.A(t, t.x + cx * 0.4 + cy, t.y + cy * 0.4 - cx, 6); h.A(t, t.x + cx * 3.4, t.y + cy * 3.4, 7); h.A(t, t.x + cy * 3 + cx, t.y - cx * 3 + cy, 6);
  },
  ruin(t) { // fort éventré : enceinte en ruine percée de brèches, tour encore debout, pillards autour du feu, butin entassé
    const a = hf(t.id, 9) * 6.28, R = t.r - 1, n = Math.round(Math.PI * R);
    const gap = (b) => [0, 2.3, 4.1].some((o) => Math.abs(((b - a - o + Math.PI * 7) % (Math.PI * 2)) - Math.PI) < 1.7 / R);
    for (let i = 0; i < n * 3; i++) { const b = (i / (n * 3)) * 6.2832; if (!gap(b)) put(t.x + Math.cos(b) * R, t.y + Math.sin(b) * R, TC.WALL); }
    for (let i = 0; i < n; i++) { const b = (i / n) * 6.2832; if (!gap(b)) h0(t, 'ruin_wall_01', t.x + Math.cos(b) * R, t.y + Math.sin(b) * R, -b - Math.PI / 2, 1.75); else if (i % 2) h0(t, 'rubble_pile', t.x + Math.cos(b) * (R + 0.8), t.y + Math.sin(b) * (R + 0.8), b, 0.7); }
    for (let u = R - 1; u <= R + 1; u += 0.5) put(t.x + Math.cos(a) * u, t.y + Math.sin(a) * u, TC.STREET);
    disk(t.x, t.y, 1.6, TC.PLAZA); h0(t, 'campfire_01', t.x, t.y); t.camp = [t.x, t.y];
    h0(t, 'archway_stone', t.x + Math.cos(a) * R, t.y + Math.sin(a) * R, Math.atan2(Math.cos(a), Math.sin(a)));
    h0(t, 'watchtower_z2', t.x + Math.cos(a + 2.9) * (R - 2.2), t.y + Math.sin(a + 2.9) * (R - 2.2), -a); h0(t, 'statue_broken', t.x + Math.cos(a + 1.3) * 3, t.y + Math.sin(a + 1.3) * 3, a);
    h0(t, 'banner_z5', t.x - Math.cos(a) * 2.6, t.y - Math.sin(a) * 2.6, Math.atan2(Math.cos(a), Math.sin(a)));
    for (let i = 0; i < 4; i++) { const b = a - 1.2 - i * 0.5; h0(t, ['prop_crate_02', 'prop_barrel_02', 'prop_crate', 'pillar_broken'][i], t.x + Math.cos(b) * 3.6, t.y + Math.sin(b) * 3.6, b); }
    const H = (x, y, d, lvl = 0) => t.anchors.push({ x: Math.round(x), y: Math.round(y), disc: d, host: 1, lvl });
    H(t.x + 1.5, t.y + 1, 7); H(t.x - 1.5, t.y + 1, 0); H(t.x, t.y - 2, 6); H(t.x + Math.cos(a) * (R - 2), t.y + Math.sin(a) * (R - 2), 0, 8); H(t.x - Math.cos(a) * 3.4, t.y - Math.sin(a) * 3.4, 0, 13); // chef
  },
  tower(t, roads, h) { // péage : tour de guet au bord de la route, barricades, brasero, bannière, gardes
    const fx = Math.sin(t.face), fy = Math.cos(t.face), sx = fy, sy = -fx;
    disk(t.x + fx * 2.5, t.y + fy * 2.5, 2, TC.PLAZA); t.path = trail(roads, t.x + fx * 2.5, t.y + fy * 2.5, t.rx, t.ry, t.id, 1); t.camp = [Math.round(t.x + fx * 2.5), Math.round(t.y + fy * 2.5)];
    h.P(t, 'watchtower_z2', t.x, t.y, t.face); h.P(t, 'brazier_ruin', t.x + fx * 2.5 + sx * 1.8, t.y + fy * 2.5 + sy * 1.8); h.P(t, 'banner_z5', t.x + fx * 1.2 - sx * 1.8, t.y + fy * 1.2 - sy * 1.8, t.face);
    h.P(t, 'signpost', t.rx + sx * 2.2 - fx * 1.6, t.ry + sy * 2.2 - fy * 1.6, t.face); for (const sd of [-1, 1]) h.P(t, 'prop_barricade', t.rx + sx * sd * 3 - fx * 2.4, t.ry + sy * sd * 3 - fy * 2.4, t.face + Math.PI / 2);
    h.P(t, 'prop_crate', t.x - sx * 2, t.y - sy * 2); h.P(t, 'prop_barrel', t.x - sx * 2.2 + fx, t.y - sy * 2.2 + fy);
    h.A(t, t.x + fx * 3.6, t.y + fy * 3.6, 0, 0, 9); h.A(t, t.x + fx * 2 - sx * 1.2, t.y + fy * 2 - sy * 1.2, 0, 0, 7); h.A(t, t.x + fx * 1.4 + sx * 2.6, t.y + fy * 1.4 + sy * 2.6, 7);
  },
  hermit(t, roads, h) { // cabane sur pilotis, table d'alchimie dehors, champignons en cercle, petit autel : on vient y chercher des remèdes
    const a = way(t, roads, h, 2.5), cx = Math.cos(a), cy = Math.sin(a);
    disk(t.x, t.y, 1.5, TC.PLAZA); h.P(t, 'campfire_01', t.x, t.y); t.camp = [t.x, t.y];
    h.lot(t, t.x - cx * 3.6, t.y - cy * 3.6, Math.atan2(cx, cy), 'stilt_hut', 0.84);
    h.P(t, 'int_alchemy_table', t.x - cx * 1.2 + cy * 2.2, t.y - cy * 1.2 - cx * 2.2, Math.atan2(-cy, cx)); h.P(t, 'shrine_z1', t.x - cy * 3, t.y + cx * 3, Math.atan2(cy, -cx)); h.P(t, 'woodpile', t.x - cx * 3.4 - cy * 2.6, t.y - cy * 3.4 + cx * 2.6, a);
    h.ring(t, 6, 4.4, a + 0.5, (x, y, b) => h.P(t, 'mushroom_cluster_01', x, y, b, 1.5)); h.P(t, 'log_fallen_01', t.x + cx * 1.6 - cy * 1.8, t.y + cy * 1.6 + cx * 1.8, a + 1.5);
    h.A(t, t.x - cx * 0.6 + cy * 1.2, t.y - cy * 0.6 - cx * 1.2, 3, 0, 9); h.A(t, t.x + cy * 1.6 + cx, t.y - cx * 1.6 + cy, 2);
  },
  nomad(t, roads, h) { // halte de rouliers : chariots en cercle autour du feu, étal, bancs, ballots
    const fx = Math.sin(t.face), fy = Math.cos(t.face), a0 = Math.atan2(fy, fx);
    disk(t.x, t.y, 2, TC.PLAZA); t.path = trail(roads, t.x + fx * 2, t.y + fy * 2, t.rx, t.ry, t.id, 1); h.P(t, 'campfire_01', t.x, t.y); t.camp = [t.x, t.y];
    h.ring(t, 4, 4, a0 + 1.2, (x, y, b, i) => h.P(t, i & 1 ? 'prop_cart_02' : 'prop_cart', x, y, -b)); h.ring(t, 3, 2.9, a0 + 2.4, (x, y, b, i) => h.P(t, ['prop_crate', 'prop_barrel_02', 'prop_crate_02'][i], x, y, b));
    h.P(t, 'market_stall', t.x + fx * 3.4 + fy * 2.4, t.y + fy * 3.4 - fx * 2.4, t.face); h.P(t, 'int_bench', t.x - fy * 1.7, t.y + fx * 1.7, t.face + Math.PI / 2); h.P(t, 'signpost', t.rx + fy * 1.8 - fx * 1.4, t.ry - fx * 1.8 - fy * 1.4, t.face);
    h.A(t, t.x + fx * 1.4, t.y + fy * 1.4, 7); h.A(t, t.x + fx * 2.4 + fy * 1.6, t.y + fy * 2.4 - fx * 1.6, 7); h.A(t, t.x - fx * 1.5 + fy, t.y - fy * 1.5 - fx, 0, 0, 6);
  },
  stones(t, roads, h) { // neuf pierres levées, autel au centre, deux braseros : les druides y veillent
    const a = way(t, roads, h, 2.6);
    disk(t.x, t.y, 2.6, TC.PLAZA); h.ring(t, 9, 4.2, a + 0.35, (x, y, b) => h.P(t, 'pillar_broken', x, y, -b, 1.7));
    h.P(t, 'shrine_z1', t.x, t.y, Math.atan2(Math.cos(a), Math.sin(a))); for (const sd of [-1, 1]) h.P(t, 'brazier_ruin', t.x + Math.cos(a) * 2 - Math.sin(a) * sd * 1.6, t.y + Math.sin(a) * 2 + Math.cos(a) * sd * 1.6);
    t.camp = [Math.round(t.x + Math.cos(a) * 2), Math.round(t.y + Math.sin(a) * 2)];
    h.A(t, t.x + Math.cos(a) * 1.4, t.y + Math.sin(a) * 1.4, 3, 0, 8); h.A(t, t.x - Math.sin(a) * 1.8, t.y + Math.cos(a) * 1.8, 3); h.A(t, t.x + Math.sin(a) * 2, t.y - Math.cos(a) * 2, 2);
  },
  hunt(t, roads, h) { // pavillon : cabane, peaux qui sèchent, billot, réserve de bois
    const a = way(t, roads, h, 2.5), cx = Math.cos(a), cy = Math.sin(a);
    disk(t.x, t.y, 1.5, TC.PLAZA); h.P(t, 'campfire_01', t.x, t.y); t.camp = [t.x, t.y];
    h.lot(t, t.x - cx * 3.6, t.y - cy * 3.6, Math.atan2(cx, cy), 'house_z1_03', 0.9);
    for (const sd of [-1, 1]) h.P(t, 'laundry_line', t.x + cy * sd * 3 + cx * 0.4, t.y - cx * sd * 3 + cy * 0.4, a + Math.PI / 2);
    h.P(t, 'woodpile', t.x - cx * 3.2 + cy * 2.6, t.y - cy * 3.2 - cx * 2.6, a); h.P(t, 'stump_01', t.x + cx * 1.4 + cy * 1.6, t.y + cy * 1.4 - cx * 1.6); h.P(t, 'log_fallen_01', t.x + cx * 1.2 - cy * 2, t.y + cy * 1.2 + cx * 2, a + 1.4); h.P(t, 'prop_barrel', t.x - cx * 2 - cy * 2.4, t.y - cy * 2 + cx * 2.4);
    h.A(t, t.x + cy * 1.4, t.y - cx * 1.4, 6, 0, 7); h.A(t, t.x + cx * 2.4, t.y + cy * 2.4, 6);
  },
  graves(t, roads, h) { // vieux champ de bataille : rangées de stèles, statue du vainqueur oublié, arche, arbres morts
    const a = way(t, roads, h, 2), cx = Math.cos(a), cy = Math.sin(a);
    disk(t.x, t.y, 1.2, TC.PLAZA); h.P(t, 'statue_broken', t.x - cx * 0.4, t.y - cy * 0.4, Math.atan2(cx, cy)); t.camp = [Math.round(t.x + cx * 1.6), Math.round(t.y + cy * 1.6)];
    for (let v = -1; v <= 1; v++) for (const u of [-3.4, -2, 2, 3.4]) if (hf(t.id, v * 7 + u * 3, 5) > 0.12) h.P(t, 'tombstone_01', t.x - cx * (v * 1.8 + 0.4) - cy * u, t.y - cy * (v * 1.8 + 0.4) + cx * u, Math.atan2(cx, cy) + (hf(v, u * 10, 3) - 0.5) * 0.5);
    h.P(t, 'archway_stone', t.x + cx * 4.4, t.y + cy * 4.4, Math.atan2(cx, cy)); h.P(t, 'shrine_z1', t.x - cx * 3.8, t.y - cy * 3.8, Math.atan2(cx, cy));
    for (const sd of [-1, 1]) { h.P(t, 'tree_dead_02', t.x - cx * 3 - cy * sd * 4.6, t.y - cy * 3 + cx * sd * 4.6, sd); fenceRun.piece(t, t.x + cx * 4.4 - cy * sd * 2.6, t.y + cy * 4.4 + cx * sd * 2.6, Math.atan2(cx, cy), 1.9); } // vieille clôture de part et d'autre de l'arche
    h.A(t, t.x + cx * 1.6 + cy, t.y + cy * 1.6 - cx, 3, 0, 6); h.A(t, t.x + cx * 3 - cy * 1.4, t.y + cy * 3 + cx * 1.4, 5);
  }
};
const h0 = (t, k, x, y, rot = 0, sx = 1) => t.props.push({ k, x, y, rot, sx });
function way(t, roads, h, d) { // sentier vers la route la plus proche + poteau à l'embranchement ; renvoie la direction de la route
  const g = h.nearestRoad(roads, t.x, t.y), a = g ? Math.atan2(g[1] - t.y, g[0] - t.x) : 0;
  if (g) { t.path = trail(roads, t.x + Math.cos(a) * d, t.y + Math.sin(a) * d, g[0], g[1], t.id, 1); h.fork(t); }
  return a;
}
