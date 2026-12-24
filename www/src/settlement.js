// www/src/settlement.js — Villes, villages et hameaux (pur, imports purs seulement : data_world en dépend). Chaque bourg garde son
// nom, son rôle et sa région, mais son site et son plan naissent de la graine du monde (settle_grid hf.seed) : il se fonde là où
// le pays de CETTE partie l'accueille (settle_pick.js : sol plat et sec, eau, forêt, roche selon ce que son nom promet), pousse
// à sa façon (settle_village.js : étoile, village-rue, village-rond, berge ; settle_plan.js : ville close, cité) et pose ses
// motifs là où le terrain les veut (settle_farm.js, settle_feat.js, settle_kits.js). Routes sinueuses entre les lieux (settle_road.js).
// Le monde entier est habité : Z1 vallées (Brumeval), Z2 forêts (Sylve-Haute, Les Ruchers), Z3 marais et marches (Tourbe-Noire,
// Havre-Gris, Bois-Joli, Fort Gardebrume), Z4 montagne (Rochefer, Les Étançons), Z5 frontière (Fort Basalte). style = architecture, shops = échoppes, feat = settle_feat.js.
import { TC as T0, hf, at, cellAt, disk } from './settle_grid.js';
import { dressTown } from './settle_dress.js';
import { farms } from './settle_farm.js';
import { layoutSites, SITES } from './settle_sites.js';
import { layoutFeats, townWet } from './settle_feat.js';
import { fitFences } from './fence_line.js';
import { useLots } from './town_use.js';
import { planTown, posterns } from './settle_plan.js';
import { urbanDress } from './settle_urban.js';
import { villagePlan } from './settle_village.js';
import { fitWall } from './settle_wall.js';
import { pickSite } from './settle_pick.js';
import { layRoad } from './settle_road.js';
import { layoutKits } from './settle_kits.js';
import { layoutCorons } from './settle_coron.js';
import { probe, toward, wetAt } from './settle_land.js';
import { layHalls } from './settle_halls.js';
import { growCastle } from './settle_castle.js';
import { gardens } from './settle_garden.js';
import { fillGardens } from './garden_fill.js';
import { groves } from './settle_grove.js';
import { pathFrom } from './settle_path.js';
import { trail } from './settle_trail.js';
import { widenRoads } from './road_width.js';
import { straitOf } from './strait.js';
import { layStrait } from './settle_strait.js';
import { layMaster } from './settle_master.js';
import { layRoyal } from './settle_royal.js';
import { variantOf } from './zone_canon.js';
export const TC = T0;
const DEFS = [ // x, y : emplacement de principe (le site réel est cherché autour) ; r en cases (1 case = 2 m) ; need : ce que le lieu attend du pays ; o = écarts au gabarit KIND
  { key: 'brumeval', name: 'Brumeval', kind: 'city', x: 58, y: 50, r: 24, ring: [1, 1.65], need: { river: 1, meadow: 1 }, locs: ['market', 'temple', 'tavern', 'smithy', 'barracks', 'prison', 'bathhouse'], feat: ['orchard', 'pasture', 'pond'] },
  { key: 'moulin', name: 'Gué-du-Moulin', kind: 'village', x: 24, y: 100, r: 11, need: { river: 2.5 }, locs: ['mill', 'herbalist', 'stable'], feat: ['pond', 'orchard'] },
  { key: 'saules', name: 'Port-aux-Saules', kind: 'town', x: 126, y: 78, r: 16, style: 'wood', need: { lake: 2.5 }, locs: ['tavern_port', 'black_market'], feat: ['harbor', 'pasture'] },
  { key: 'cendres', name: 'Les Cendres', kind: 'hamlet', x: 108, y: 18, r: 6, need: { hill: 0.6 }, locs: ['cemetery'], feat: ['pasture'] },
  { key: 'carrefour', name: 'Carrefour des Pendus', kind: 'cross', x: 16, y: 22, r: 0, need: { hill: 0.4 }, locs: [] },
  { key: 'sylve', name: 'Sylve-Haute', kind: 'village', x: -62, y: -58, r: 11, zone: 2, style: 'wood', need: { forest: 2, hill: 0.5 }, shops: ['tavern', 'stable'], feat: ['lumber', 'watch', 'pond'], o: { farms: 1 } },
  { key: 'tourbe', name: 'Tourbe-Noire', kind: 'hamlet', x: -150, y: 104, r: 7, zone: 3, style: 'stilt', need: { bog: 3 }, shops: ['herbalist'], feat: ['stilts', 'dock'], o: { farms: 1, streets: 4 } },
  { key: 'rochefer', name: 'Rochefer', kind: 'town', x: -208, y: -200, r: 16, zone: 4, style: 'stone', need: { rock: 3 }, shops: ['smithy', 'barracks', 'tavern', 'temple'], feat: ['mine', 'watch'], o: { farms: 1 } },
  { key: 'gardebrume', name: 'Fort Gardebrume', kind: 'hamlet', x: 70, y: -170, r: 7, zone: 3, style: 'stone', need: { hill: 2.5 }, shops: ['barracks', 'smithy'], feat: ['watch', 'pasture'], o: { farms: 1, wall: 1, streets: 4 } },
  { key: 'havre', name: 'Havre-Gris', kind: 'town', x: 30, y: 196, r: 16, zone: 3, style: 'wood', need: { lake: 2.5 }, shops: ['tavern', 'temple', 'smithy'], feat: ['harbor', 'dock', 'orchard'], o: { farms: 2 } },
  { key: 'ruchers', name: 'Les Ruchers', kind: 'hamlet', x: -118, y: -8, r: 6, zone: 2, need: { meadow: 2 }, shops: ['herbalist'], feat: ['orchard', 'pasture', 'pond'], o: { farms: 2 } },
  { key: 'croix', name: 'Croix-des-Vents', kind: 'cross', x: -44, y: 30, r: 0, zone: 2, need: { hill: 1.5 }, locs: [] },
  { key: 'boisjoli', name: 'Bois-Joli', kind: 'hamlet', x: 178, y: 160, r: 6, zone: 3, style: 'wood', need: { forest: 2 }, shops: ['stable'], feat: ['lumber', 'pond'], o: { farms: 1 } },
  // Ajoutés en fin de table (l'indice est l'identifiant du bourg) et posés en dernier : les treize d'avant ne bougent pas. Leur ancre vient du détroit (strait.js) : le fort tient le Grand Pont, le bourg de mineurs est sur sa route.
  { key: 'etancons', name: 'Les Étançons', kind: 'village', r: 11, zone: 4, style: 'stone', at: 'z4', ring: [3.5, 4.45], need: { rock: 2, meadow: 0.5 }, shops: ['smithy', 'tavern', 'stable'], feat: ['mine', 'pasture', 'lumber'], o: { farms: 3 } },
  { key: 'basalte', name: 'Fort Basalte', kind: 'town', r: 16, zone: 5, style: 'stone', at: 'fort', shops: ['barracks', 'smithy', 'tavern', 'temple', 'stable'], feat: ['watch'], o: { farms: 1 } }
];
const LINKS = [[4, 0], [4, 1], [0, 2], [0, 3], [2, 3], [1, 0], [4, 11], [11, 5], [11, 10], [10, 6], [5, 7], [3, 8], [1, 9], [2, 12], [6, 9]];
const ST = straitOf(hf.seed), SIDE3 = ST.sy > 0 ? 9 : 8; LINKS.push([SIDE3, 13], [13, 14]); // vers le Grand Pont, du côté où il est : par Havre-Gris au sud, par Fort Gardebrume au nord
const ROYAL = new Set((ST.sy > 0 ? [[1, 0], [1, 9]] : [[0, 3], [3, 8]]).concat([[SIDE3, 13], [13, 14]]).map((l) => l + '')); // la Route Royale : Brumeval (Z1), un bourg de Z2, un de Z3, Les Étançons (Z4), le fort (Z5) ; trois cases partout (ROADS : royal = 1)
const KINDS = { // pr place, nb de rues, rangées de maisons, pas entre maisons, fermes, remparts ; plan : tracé en damier (settle_plan.js)
  city: { pr: 4, farms: 6, wall: 1, plan: 1 }, town: { pr: 3, farms: 3, wall: 1, plan: 1 },
  village: { pr: 3.2, streets: 4, rows: 1, step: 4, farms: 4, wall: 0, fence: 1 },
  hamlet: { pr: 2.4, streets: 3, rows: 1, step: 4.6, farms: 2, wall: 0 },
  cross: { pr: 1.5, streets: 0, rows: 0, step: 9, farms: 0, wall: 0 }
};
const KIND = {}; for (const d of DEFS) KIND[d.key] = d.o ? { ...KINDS[d.kind], ...d.o } : KINDS[d.kind];
// Quartiers : [rue (1 route principale, 2 autre route, 3 ruelle, 0 indifférent), distance relative visée au centre]
const ROLE = { temple: [3, 0.2], bathhouse: [0, 0.3], tavern: [1, 0.45], smithy: [1, 0.9], barracks: [2, 0.9], prison: [2, 0.8],
  mill: [3, 0.95], herbalist: [0, 0.7], stable: [1, 0.9], tavern_port: [2, 0.4], black_market: [3, 0.9], cemetery: [3, 0.5] };
const DRAW = { mill: 'wet', tavern_port: 'wet', smithy: 'rock', herbalist: 'forest', stable: 'meadow' }; // ce vers quoi le métier tire sa maison

export function townCell(x, y) { return cellAt(x, y); }
townCell.seed = hf.seed; // graine du monde dont ces bourgs sont nés : main.js crée la partie avec elle (boot.js l'a posée avant l'import)
townCell.base = cellAt.base; // la case avant les derniers sentiers (settle_grid.js) : la porte d'une maison ne change jamais de colonne
townCell.lane = (x, y) => cellAt(x, y) === TC.STREET && !SETTLEMENTS.some((t) => t.plan && Math.hypot(t.x - x, t.y - y) < t.r + 2); // sentier ou rue de village en terre battue ; routes, places et rues des villes à plan restent pavées (rendu : render3d)

const grow = (d, i) => (d.kind === 'village' || d.kind === 'hamlet' ? Math.round((hf(i, 0x77, 5) - 0.5) * 2.4) : 0); // un bourg plus ou moins gros d'une partie à l'autre
const seats = () => DEFS.map((d, i) => ({ ...d, r: d.r + grow(d, i), locs: d.locs || [], id: i, zone: d.zone || 1, lots: [], walls: [], props: [], farms: [], gates: [], flats: [] }));
export const SETTLEMENTS = pickSite.land(seats(), hf.seed);
export const ROADS = [];
if (variantOf(hf.seed, 4) === 0) Object.assign(SETTLEMENTS[13], { style: 'stilt', feat: ['mine', 'stilts', 'dock'] }); // Citadelle Engloutie : la Z4 est sous l'eau, les mineurs logent sur pilotis
function found(T, st) { const done = []; for (const t of [...T].sort((a, b) => !!a.at - !!b.at || b.r - a.r)) { // les plus gros d'abord, puis les deux du détroit ; at0 : emplacement de principe
  if (t.at) { t.x = st[t.at].x; t.y = st[t.at].y; } t.at0 = [t.x, t.y]; const p = t.at === 'fort' ? t : pickSite(t, done); t.x = p.x; t.y = p.y; done.push(t);
  t.zone = probe.zone(t.x, t.y, t.zone); } return T; } // la vraie zone du site, lue comme celle du héros (biome.zoneAt) : sa région promise ne vaut que dans la bande où deux zones se touchent
found(SETTLEMENTS, ST);
townCell.sites = (seed) => { const old = probe.use(seed); hf.use(seed); try { return found(pickSite.land(seats(), seed), straitOf(seed)); } finally { probe.use(old); hf.use(hf.seed); } }; // où sont les bourgs d'une autre graine (essais, outils) : mêmes règles, même endroit que dans son monde
const ang = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);

function doors(t) { // porte = case de rue la plus proche devant la façade (ancre PNJ, position des LOCATIONS)
  for (const l of t.lots) {
    const px = l.x + Math.sin(l.rot) * 2, py = l.y + Math.cos(l.rot) * 2; let bd = 1e9;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const x = Math.round(px) + dx, y = Math.round(py) + dy, d = (x - px) ** 2 + (y - py) ** 2; if (at(x, y) >= TC.ROAD && d < bd) { bd = d; l.door = [x, y]; } }
  }
}

function layout(t) {
  const k = KIND[t.key], roads = LINKS.filter(([a, b]) => a === t.id || b === t.id).map(([a, b]) => ({ a: ang(t, SETTLEMENTS[a === t.id ? b : a]), to: a === t.id ? b : a, royal: ROYAL.has([a, b] + '') }));
  if (t.at === 'fort') roads.push({ a: ST.sy * Math.PI / 2, to: -1, royal: 1 }); // sa porte du pont : aucun bourg derrière
  disk(t.x, t.y, t.r + 1.5, TC.TOWN);
  if (k.plan) { // ville close ou cité : tracé en damier, quartiers, mobilier urbain
    let sp = planTown(t, roads); if (t.at === 'fort') { layStrait.fort(t); sp = sp.filter((q) => q.g.to[0] !== -1); } // ni faubourg ni champ sur la chaussée du pont
    doors(t); dressTown(t, sp.sort((p, q) => p.a - q.a), k); urbanDress(t); return;
  }
  const st = villagePlan(t, k, roads); // étoile, village-rue, village-rond, berge, fort (settle_village.js)
  doors(t); assign(t);
  dressTown(t, st, k); // statut social, arrière-cours, fermes + chemins, mobilier, éclairage (settle_dress.js)
}

function assign(t) { // fonction des bâtiments par quartier : temple au coeur, taverne sur la grand-rue, caserne à la porte… et selon le pays
  const dir = {}, pull = (key, l) => { // le moulin vers l'eau, la forge vers la roche, l'herboriste vers le bois, l'écurie vers les prés
    const w = DRAW[key]; if (!w) return 0;
    if (dir[w] === undefined) dir[w] = toward(t.x, t.y, t.r, t.r + 12, w);
    return dir[w] === null ? 0 : (1 - Math.cos(Math.atan2(l.y - t.y, l.x - t.x) - dir[w])) * 0.35;
  };
  const pick = (key, f, near) => {
    const [rank, dd] = ROLE[key] || [0, 0.5]; let best = null, bs = 1e9;
    for (const l of t.lots) {
      if (l.loc || l.shop) continue;
      const sc = near ? Math.hypot(l.x - near.x, l.y - near.y) : Math.abs(l.d - dd) + (rank && l.rank !== rank ? 0.6 : 0) + l.row * 0.3 + pull(key, l);
      if (sc < bs) { bs = sc; best = l; }
    }
    if (best) best[f] = key;
  };
  for (const key of t.locs) {
    if (key === 'market') { t.market = [t.x, t.y]; continue; } // marché = étals sur la place
    pick(key, 'loc', key === 'prison' ? t.lots.find((l) => l.loc === 'barracks') : null);
  }
  for (const key of t.shops || []) pick(key, 'shop'); // échoppes des bourgs lointains : même logique de quartier, sans LOCATIONS (lot.shop)
}

for (const t of SETTLEMENTS) layout(t);
for (const l of LINKS) { const [a, b] = l, royal = ROYAL.has(l + ''); layRoad(ROADS, SETTLEMENTS[a], SETTLEMENTS[b], royal || KIND[SETTLEMENTS[a].key].plan || KIND[SETTLEMENTS[b].key].plan); if (royal) ROADS[ROADS.length - 1].royal = 1; }
layRoyal([0, ST.sy > 0 ? 1 : 3, SIDE3, 13, 14].map((i) => SETTLEMENTS[i]), ROADS.filter((r) => r.royal), [ST.x, SETTLEMENTS[14].y + ST.sy * (SETTLEMENTS[14].plan.W + 3)]); // elle traverse les bourgs sur trois cases, de la place de Brumeval à la chaussée du pont (settle_royal.js)
farms.mend(SETTLEMENTS); // une ferme dont une route a pris le champ se refait à côté (settle_farm.js)
layoutSites(SETTLEMENTS, ROADS); // auberge-relais, camps, autel, repaire (settle_sites.js)
layoutFeats(SETTLEMENTS, KIND); // mares, port, vergers, pâtures, chantier de coupe, mine, tour de guet (settle_feat.js)
layoutKits(SETTLEMENTS, KIND); // motifs selon le pays : bûcheron, bergerie, chapelle et cimetière, moulin, rucher, donjon (settle_kits.js)
layoutCorons(SETTLEMENTS, SITES); // une mine, un coron : les maisonnettes des mineurs près du carreau (settle_coron.js)
trail.all(SITES, layoutSites.fork, townWet); // sentiers des lieux-dits qui trempaient : leur vrai tracé, autour de tout ce qui est posé (settle_trail.js)
pathFrom.all(SETTLEMENTS, ROADS, townWet); // tout est posé : les sentiers des bourgs, d'un seul réseau avec la place (settle_path.js)
for (const t of SETTLEMENTS) if (!t.plan) villagePlan.wear(t); // place au contour irrégulier, grand-rue élargie par tronçons, croisements usés (settle_village.js)
layRoad.mend(ROADS); // jonctions des sentiers sur les routes : chaussée sans trou, même sur l'eau
for (const t of SETTLEMENTS) if (t.plan) posterns(t); // sentier qui traverse l'enceinte : poterne (settle_plan.js)
useLots(SETTLEMENTS); // aucun bâtiment vide : logis des foyers, et pour les autres grenier, entrepôts, ateliers, granges (town_use.js)
layHalls.castle = growCastle;
layHalls(SETTLEMENTS, SITES, (x, y) => townWet(x, y) === 1 || (cellAt(x, y) <= T0.CLEAR && probe(x, y).wet > 0)); // les grandes salles : taverne, temple, chapelle, donjon, auberge-relais (settle_halls.js)
useLots.cloth(SETTLEMENTS); // tailleur, tisserand, teinturier : les premiers ateliers que les salles ont laissés
gardens(SETTLEMENTS); // jardins clos des maisons : enclos, portillon, sentier jusqu'à la rue (settle_garden.js), tracés avant l'ajustement des clôtures
fitFences([...SETTLEMENTS, ...SITES], townWet); // clôtures et murets ajustés : poteaux sur chaque coin, ouverts où passe un chemin, jamais dans l'eau (fence_line.js)
groves(SETTLEMENTS); // bosquets et arbres de village, une fois chemins et clôtures posés (settle_grove.js)
fillGardens(SETTLEMENTS); // contenu des cours et jardins selon l'usage du bâtiment (garden_fill.js)
for (const t of SETTLEMENTS) if (t.walls.length) fitWall(t); // la muraille ferme les cases où on la voit, et elles seules (settle_wall.js)
widenRoads(ROADS, SETTLEMENTS, SITES, townWet); // routes et sentiers à la largeur des attelages, là où rien n'est posé (road_width.js)
layRoad.close(ROADS, wetAt); // aucun trou dans la chaussée d'une route : les charrettes ne coupent plus à travers champs (settle_road.js)
layRoyal.clear([...SETTLEMENTS, ...SITES], ROADS); // ni étal sur l'axe de la Route Royale, ni objet dans le lit du Fleuve (settle_royal.js)
layStrait(SETTLEMENTS[14]); // chaussée du Grand Pont, parvis, chemins de l'île PvP, citadelle (settle_strait.js)
layMaster(SETTLEMENTS, SITES, ROADS); // cols des frontières, porte runique, monuments des pays de Z4 et Z5 (settle_master.js)

export const LOC_POS = {}; // clé de lieu -> case devant la porte (accessible), lue par data_world LOCATIONS
for (const t of SETTLEMENTS) {
  if (t.market) LOC_POS.market = [Math.round(t.market[0]) + 1, Math.round(t.market[1])];
  for (const l of t.lots) if (l.loc) LOC_POS[l.loc] = l.door;
  for (const k of t.locs) if (!LOC_POS[k]) LOC_POS[k] = [Math.round(t.x) + 1, Math.round(t.y)]; // bourg trop petit pour ce lieu : il se tient sur la place
}
probe.done(); // les sondes du terrain ne servent qu'au tracé
