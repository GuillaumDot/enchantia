// www/src/wr_tale.js — Les écrits qui racontent (pur, 0 DOM/Three/aléa) : chronique, journal de route ou de chasse, grimoire, recette
// d'herboriste, abécédaire, légende d'une carte. Tout ce qui est dit a eu lieu ou existe : crises du journal du monde (life.js), morts
// de la lignée du héros (dynasty.js), tanières et camps vus de ses yeux par l'auteur, cercle que le mage pratique, préparation que
// l'herboriste distille. Faits (r.f) : chro [tome, (jour, crise) x6, (jour, rang dans la lignée) x3 après un -1] ; jrn [0 chasse /
// 1 route, bourg, (jour, code, lieu ou bête, x, y, nombre) x8] ; grim [élément, palier] ; rec [préparation] ; map [lieux vus (bits),
// (x, y, sorte) x6 dangers]. r.v : nom d'un roi ou d'un chef, figé le jour de l'écriture.
import { EVENTS, LOCATIONS } from './data_world.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { CIRCLES } from './circle.js';
import { PLANTS, MINERALS, ORGANS, prepName } from './alchemy.js';
import { placeName } from './repute.js';
import { docOf } from './wr_store.js';
import { ask } from './wr_links.js';

const CRISIS = { drought: 'la sécheresse grille les champs', flood: 'la crue noie les berges', plague: 'la peste emporte des familles', bandits: 'des brigands pillent la route',
  wolves: 'les loups descendent jusqu\'aux bergeries', fire: 'un incendie ravage des maisons', famine: 'la disette vide les greniers', feud: 'deux familles se déchirent',
  riot: 'le peuple se soulève', heresy: 'on brûle un hérétique', debt: 'les dettes ruinent des foyers', theft: 'un vol fait grand bruit', murder: 'un meurtre glace le bourg',
  desertion: 'des soldats désertent', hailstorm: 'la grêle hache les blés', cave_in: 'la mine s\'effondre', gas_blast: 'le grisou souffle une galerie', poisoned_well: 'un puits est empoisonné',
  fever: 'une fièvre court les rues', lost_child: 'un enfant se perd dans les bois', duel: 'un duel finit dans le sang', witch_hunt: 'on chasse une sorcière', tax_revolt: 'on refuse la dîme',
  smuggling: 'des contrebandiers sont pris', ash_king_tithe: 'le Roi des Cendres lève sa dîme', stampede: 'un troupeau s\'emballe', frost: 'le gel tue les jeunes pousses',
  rats: 'les rats envahissent les greniers', blight: 'la rouille gâte le grain', mutiny: 'la troupe se mutine', arson: 'un incendiaire frappe', kidnap: 'un enlèvement sème la peur',
  counterfeit: 'de la fausse monnaie circule', brawl: 'une rixe éclate à la taverne', storm: 'la tempête arrache les toits', locusts: 'les criquets rasent les champs',
  collapse: 'un pont s\'écroule', ghost_rumor: 'on parle d\'un revenant', strike: 'les ouvriers cessent le travail', scandal: 'un scandale éclabousse les notables',
  pilgrims: 'des pèlerins affluent', wedding_feud: 'une noce tourne à la querelle' };
export const BEAST_FR = [['loup', 'loups', 'Une meute'], ['sanglier', 'sangliers', 'Une compagnie'], ['ours', 'ours', 'Un'], ['cerf', 'cerfs', 'Une harde']];
const DIRS = ['à l\'est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l\'ouest', 'au nord-ouest', 'au nord', 'au nord-est'];
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
export const MAP_IDS = Object.freeze([...SETTLEMENTS.map((t) => t.id), ...SITES.filter((t) => t.kind !== 'hut').map((t) => t.id)].slice(0, 32)); // bit b d'une carte = lieu MAP_IDS[b] ; masque de 32 bits : bourgs, lieux, points remarquables (les cabanes des bois ne sont sur aucune carte : on les trouve à leur fumée)
export const place = (id) => (id == null || id < 0 ? 'la campagne' : placeName(id));
export const deP = (id) => (id == null || id < 0 ? 'de la campagne' : placeName.of(id));
export const aP = (id) => { const n = place(id); return n.startsWith('Les ') ? 'aux ' + n.slice(4) : n.startsWith('Le ') ? 'au ' + n.slice(3) : 'à ' + n; };
const town = (x, y) => { let b = SETTLEMENTS[0], bd = 1e9; for (const t of SETTLEMENTS) { const d = Math.hypot(t.x - x, t.y - y); if (d < bd) { bd = d; b = t; } } return [b, bd]; };
// « à 300 m au nord-est de Brumeval » : un lieu se dit par rapport au bourg connu le plus proche.
export function whereFr(x, y) {
  const [t, d] = town(x, y); if (d < (t.r || 4) + 4) return 'aux portes ' + placeName.of(t.id);
  const a = Math.atan2(y - t.y, x - t.x), dir = DIRS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
  return `à ${Math.round(d * 2 / 50) * 50} m ${dir} ${placeName.of(t.id)}`;
}
const crisisLine = (day, id) => { const c = EVENTS.crises[id % EVENTS.crises.length], l = LOCATIONS[(id / EVENTS.crises.length) | 0] || LOCATIONS[0], [t] = town(l.x, l.y); return `Jour ${day}, ${aP(t.id)} : ${CRISIS[c] || c.replace(/_/g, ' ')}.`; };

function chro(s, r) {
  const f = r.f, lines = [], line = (s.settings && s.settings.line) || []; let j = 1;
  lines.push(r.t >= 0 ? `Ici commence la chronique tenue ${aP(r.t)}.` : 'Ici commence la chronique du pays.');
  if (r.v) lines.push(`Le royaume est tenu par ${r.v}.`);
  for (; j + 1 < f.length && f[j] !== -1; j += 2) lines.push(crisisLine(f[j], f[j + 1]));
  for (j++; j + 1 < f.length; j += 2) { const h = line[f[j + 1]]; if (h) lines.push(`Jour ${h.d} : mourut ${h.n}, ${h.w}, qui marchait sans maître sur les routes.`); }
  if (lines.length < 3) lines.push('Rien de notable : les champs, la pluie, les naissances et les morts ordinaires.');
  const T = SETTLEMENTS.find((q) => q.id === r.t), old = T && ask('ruinsNear', s.seed, T.x, T.y, 160), past = old && old[0] && ask('pastLine', old[0]); // fil « ruines » s'il est là
  if (past) lines.push('Des anciens temps : ' + past);
  return { title: `Chronique, tome ${ROMAN[f[0]] || f[0]}`, lines, sign: r.n + (r.r ? ', ' + r.r : '') };
}

function jrn(s, r) {
  const f = r.f, hunt = !f[0], lines = [];
  for (let j = 2; j + 6 <= f.length; j += 6) {
    const [d, c, p, x, y, n] = f.slice(j, j + 6), B = BEAST_FR[p] || BEAST_FR[0];
    if (c === 0) lines.push(`J${d} — Arrivé ${aP(p)}.`);
    else if (c === 1) lines.push(`J${d} — ${B[2]} de ${n > 1 ? n + ' ' + B[1] : B[0]} gîte ${whereFr(x, y)}. ${p === 0 || p === 2 ? 'À éviter seul.' : 'Bon gibier.'}`);
    else if (c === 2) lines.push(`J${d} — Camp de brigands ${whereFr(x, y)} : ${n} hommes au moins. Je ne m'en suis pas approché.`);
    else if (c === 3) lines.push(`J${d} — Chasseurs campés ${whereFr(x, y)}, braves gens.`);
    else if (c === 4) lines.push(`J${d} — Visité ${placeName(p)}. ${p === 106 ? 'Des pierres mortes et un silence qui pèse.' : 'Rien à craindre de jour.'}`);
    else if (c === 6 && map.find) { const w = map.find(s, p); if (w) lines.push(`J${d} — ${n ? 'Découvert' : 'Vu'} ${w.said}.${n ? ` Sur ma carte : ${w.name}.` : ` Les gens disent ${w.name}.`}`); }
    else if (c === 7) lines.push(`J${d} — Parti ${p >= 0 ? 'pour ' + placeName(p) : 'vers un blanc de la carte, ' + whereFr(x, y)}.`);
    else if (c === 5) lines.push(`J${d} — De retour ${aP(p)}. Les jambes en bois, la tête pleine.`);
  }
  if (!lines.length) lines.push('Les pages sont blanches : le voyage commence à peine.');
  return { title: hunt ? 'Journal de chasse' : 'Journal de route', lines, sign: r.n + (r.r ? ', ' + r.r : '') };
}

const REAG = { ore_coal: 'charbon', ore_copper: 'minerai de cuivre', ore_silver: 'minerai d\'argent', ember_root: 'racine-de-braise', moss: 'mousse', nightshade: 'belladone', gall: 'fiel', saffron: 'safran', feather: 'plume', bones: 'os', meat: 'viande', salt: 'sel' };
function grim(s, r) {
  const el = Object.keys(CIRCLES)[r.f[0] | 0] || 'fire', c = CIRCLES[el], need = Object.keys(c.need).map((k) => `${c.need[k]} ${REAG[k] || k.replace(/_/g, ' ')}`);
  return { title: `Grimoire : ${c.fr}`, sign: r.n + (r.r ? ', ' + r.r : ''),
    lines: [`${c.does}.`, `On trace au sol, là où l'on se tient, avec ${need.join(' et ')}.`, `Qu'on ne l'ose pas avant d'avoir le Cercle au rang ${c.lvl}.`,
      'Le cercle se retourne contre la main qui tremble : on le rode avant de le tracer devant l\'ennemi.', r.f[1] >= 2 ? 'Je l\'ai tracé assez souvent pour qu\'il m\'obéisse ; il m\'a coûté du sang.' : 'Je le connais mal encore. Prudence.'] };
}

function rec(s, r) {
  const id = r.f[0] | 0, p = (id / 60) | 0, m = ((id % 60) / 10) | 0, o = id % 10, P = PLANTS[p] || PLANTS[0], M = MINERALS[m] || MINERALS[0], O = ORGANS[o] || ORGANS[0];
  return { title: `Recette : ${prepName(p % PLANTS.length, m % MINERALS.length, o % ORGANS.length)}`, sign: r.n + (r.r ? ', ' + r.r : ''),
    lines: [`Prends de la ${P.fr.toLowerCase()}, ${M.fr.toLowerCase()} et ${O.fr.toLowerCase()}.`, `Distille à l'alambic, sans hâte.`, `Elle ${P.does} ; le ${M.fr.toLowerCase()} : ${M.does} ; ${O.fr.toLowerCase()} : ${O.does}.`, P.tox >= 18 ? 'Poison en grande dose : jamais à jeun.' : 'Sans danger à petite dose.'] };
}

const abc = (s, r) => ({ title: 'Abécédaire', sign: r.n + (r.r ? ', ' + r.r : ''), lines: ['A B C D E F G H I J K L M', 'N O P Q R S T U V X Y Z', 'Le grain se compte, la parole se pèse, l\'écrit reste.',
  'Qui sait lire ne se fait pas voler au marché.', 'Recopie chaque ligne trois fois, puis lis-la à voix haute.'] });

function map(s, r) {
  const names = [], f = r.f, W = map.wild ? map.wild(s, r) : []; for (let b = 0; b < MAP_IDS.length; b++) if ((f[0] >>> b) & 1) names.push(placeName(MAP_IDS[b]));
  const dangers = (f.length - 1) / 3 | 0, q = r.q | 0, V = W.slice(-8), wild = [...V.filter((w) => !w.anon).map((w) => w.bare), ...new Set(V.filter((w) => w.anon).map((w) => w.name))]; // les noms d'abord, puis « des ruines », une fois
  return { title: r.x ? `${docOf.maps[r.x[2]]}, ${r.x[3] === 1 ? 'première' : r.x[3] + 'ᵉ'} édition` : 'Carte', sign: r.n + (r.r ? ', ' + r.r : ''), lines: [names.length ? `Lieux portés : ${names.join(', ')}.` : 'Une feuille presque blanche.',
    ...(W.length ? [`Terres sauvages : ${wild.join(', ')}${W.length > wild.length ? ` et ${W.length - wild.length} autre${W.length > wild.length + 1 ? 's' : ''}` : ''}.`] : []),
    dangers ? `${dangers} endroit${dangers > 1 ? 's' : ''} marqué${dangers > 1 ? 's' : ''} d'une croix : danger.` : 'Aucune croix de danger.',
    ['Trait hésitant : les distances sont à prendre avec prudence.', 'Trait honnête, à quelques centaines de pas près.', 'Trait sûr, d\'une main qui a mesuré ses pas.', 'Trait de maître : chaque gué est à sa place.'][q] || ''] };
}

map.wild = null; map.find = null; // lieux sauvages d'une carte, d'un journal : atlas.js (posés par tale.link, pour ne pas boucler les imports)
// Récits : texte d'un écrit de sorte chro, jrn, grim, rec, abc, map.
export function tale(s, r) { const fn = { chro, jrn, grim, rec, abc, map }[r.k]; return fn ? fn(s, r) : { title: '', lines: ['Quelques mots effacés.'], sign: r.n || '' }; }
tale.seed = docOf.hash;
tale.link = (wild, find) => { map.wild = wild; map.find = find; };
