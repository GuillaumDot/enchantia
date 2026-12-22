// www/src/settle_huts.js — Cabanes des bois (pur, settle_grid / settle_land / fence_line) : des gens qui vivent en autarcie au fond
// des forêts, loin des routes et des bourgs (rien ni personne là par hasard : chacun vit de la forêt qui l'entoure). Charbonnier et sa
// meule qui fume, trappeur et ses peaux qui sèchent, cueilleuse de simples, sabotier à son établi, résinier et ses tonneaux de poix.
// Chaque cabane : un feu (la fumée se voit de loin), une cabane (pièce visitable : interiors 'cabin'), un potager clos, le bois de
// l'hiver, un sentier étroit vers la route seulement si elle n'est pas trop loin, et deux habitants (town_life : un couple, ou le
// maître et son aide). Placées par settle_sites.place (WANT.hut : forêt profonde ; pickCamp.ok 'hut' ; loin des routes, HIDDEN).
import { TC, hf, disk, fillRect } from './settle_grid.js';
import { trail } from './settle_trail.js';
import { around } from './settle_land.js';
import { fenceRun } from './fence_line.js';

// by : entre ces bourgs (la graine et le pays fixent la place) ; trade : ce dont on vit ; disc : métier du maître (town_life)
export const HUTS = [
  { key: 'charbon', name: 'Charbonnière', kind: 'hut', trade: 'coal', disc: 5, by: ['sylve', 'rochefer'], out: 40, r: 5, zone: 2, amb: 'lumber' },
  { key: 'trappe', name: 'Cabane du trappeur', kind: 'hut', trade: 'trap', disc: 6, by: ['brumeval', 'sylve', 'ruchers'], out: 30, r: 5, zone: 2, amb: 'lumber' },
  { key: 'simples', name: 'Hutte de la cueilleuse', kind: 'hut', trade: 'herb', disc: 3, by: ['moulin', 'havre'], out: 34, r: 5, zone: 2, amb: 'lumber' },
  { key: 'sabots', name: 'Cabane du sabotier', kind: 'hut', trade: 'clog', disc: 5, by: ['saules', 'boisjoli', 'cendres'], out: 30, r: 5, zone: 2, amb: 'lumber' },
  { key: 'resine', name: 'Cabane du résinier', kind: 'hut', trade: 'resin', disc: 5, by: ['tourbe', 'ruchers'], out: 30, r: 5, zone: 2, amb: 'lumber' }
];
const WHERE = ['de la Combe', 'du Fond-Noir', 'de la Ravine', 'du Bois-Clos', 'de la Sapinière', 'du Vieux-Chêne', 'de Font-Froide', 'des Mousses', 'du Val-Sombre', 'des Grands-Fûts'];
const PATH = 44; // au-delà, pas de sentier : on ne trouve la cabane qu'à sa fumée

// h = outils de settle_sites (P décor, A ancre, lot, nearestRoad)
export const HUT_BUILD = {
  hut(t, roads, h) {
    const k = HUTS.findIndex((d) => d.key === t.key), w = (Math.floor(hf(0, 0x4c7, 2) * WHERE.length) + k * 3) % WHERE.length; // 3k mod 10 : cinq lieux-dits distincts
    t.name = t.name + ' ' + WHERE[w]; // chaque partie a ses lieux-dits
    const g = h.nearestRoad(roads, t.x, t.y), a = g ? Math.atan2(g[1] - t.y, g[0] - t.x) : hf(t.id, 0x4c8) * 6.2832, cx = Math.cos(a), cy = Math.sin(a);
    if (g && g.d < PATH) { t.path = trail(roads, t.x + cx * 2, t.y + cy * 2, g[0], g[1], t.id, 0); h.fork(t); } // sentier d'une case, un poteau à l'embranchement
    const P = (k2, u, v, rot = a, sx = 1) => h.P(t, k2, t.x + cx * u - cy * v, t.y + cy * u + cx * v, rot, sx); // u : vers le sentier, v : à gauche
    disk(t.x, t.y, 1.4, TC.PLAZA); P('campfire_01', 0, 0); t.camp = [t.x, t.y];
    const o = around(t.x, t.y, 2, t.r + 4, {}, 2, 12), wet = (o.bog + o.wet) / o.n > 0.15; // les pieds dans la mousse : cabane sur pilotis
    h.lot(t, t.x - cx * 3.6, t.y - cy * 3.6, Math.atan2(cx, cy), wet ? 'stilt_hut' : 'house_z1_03', wet ? 0.8 : 0.78);
    P('woodpile', -3.4, 2.8, a + 1.57, 0.9); P('stump_01', -1.2, 2.6, a); // le bois de l'hiver, le billot
    const sd = hf(t.id, 0x4c9) < 0.5 ? 1 : -1, gx = t.x - cy * sd * 3.9 + cx * 0.6, gy = t.y + cx * sd * 3.9 + cy * 0.6; // potager sur le côté
    fillRect(Math.round(gx), Math.round(gy), 1, TC.FARM);
    fenceRun.rect(t, { x: gx, y: gy, dx: -cy * sd, dy: cx * sd }, 1.7, 1.7, 1);
    TRADE[t.trade](P, sd, t);
    h.A(t, t.x + cx * 1.4 + cy * sd * 1.2, t.y + cy * 1.4 - cx * sd * 1.2, t.disc); // le maître, à son ouvrage
    h.A(t, t.x - cy * sd * 0.8 + cx * 2.3, t.y + cx * sd * 0.8 + cy * 2.3, 5); // l'autre : potager, bois, eau (hors de la clôture du potager)
  }
};

// Ce qu'on voit du métier (u vers le sentier, v à gauche ; sd côté du potager : le métier est de l'autre côté)
const TRADE = {
  coal(P, sd) { // la meule de charbon couverte de terre, qui couve ; sacs de charbon, charrette à bras
    P('rubble_pile', 0.6, -sd * 3.6, 0, 1.3); P('campfire_01', 0.6, -sd * 3.6, 0, 0.6); P('woodpile', -1.4, -sd * 4, 0.6, 1.1); P('ore_coal', 1.8, -sd * 2.6, 0.3); P('prop_cart_02', 2.6, -sd * 1.2, 0.9);
  },
  trap(P, sd) { // peaux tendues qui sèchent, tonneau de saumure, collets pendus
    P('laundry_line', 0.4, -sd * 2.8, 0); P('laundry_line', -1.6, -sd * 3.4, 0.5); P('prop_barrel', 1.9, -sd * 2.2); P('log_fallen_01', 2.8, -sd * 3.6, 1.2);
  },
  herb(P, sd) { // simples qui sèchent, table à onguents, cercle de champignons
    P('int_alchemy_table', 0.8, -sd * 2.4, Math.PI); P('laundry_line', -1.2, -sd * 3.2, 0.3); for (let i = 0; i < 4; i++) P('mushroom_cluster_01', 2.6 - i * 0.9, -sd * (3.8 + (i & 1) * 0.6), i, 1.3);
  },
  clog(P, sd) { // établi dehors, billots, copeaux et bûches de hêtre
    P('int_table_wood', 0.8, -sd * 2.4, 0); P('stump_01', 1.8, -sd * 3.2); P('stump_01', -0.4, -sd * 3.4); P('prop_crate', 2.4, -sd * 1.6, 0.4); P('log_fallen_01', -1.8, -sd * 4, 0.2);
  },
  resin(P, sd) { // tonneaux de poix, chaudron sur le feu, troncs entaillés
    P('prop_barrel', 0.6, -sd * 2.6); P('prop_barrel_02', 1.4, -sd * 3); P('prop_barrel', -0.4, -sd * 3.2); P('campfire_01', 2.4, -sd * 2.2, 0, 0.6); P('log_fallen_01', -2, -sd * 3.8, 1.1);
  }
};
