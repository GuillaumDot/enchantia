// www/src/causes.js — Registre des raisons d'être (pur, 0 DOM/Three/aléa). Plus rien de sauvage n'est là « parce que » : chaque harde,
// meute, ours, monstre, bande de brigands, camp de chasseurs ou ermite est un groupe (ext.grp) qui a une fiche sauvegardée dans
// s.w.cz.g[grp] : k nature · st ce qu'il fait · d depuis quel jour · f jours de famine (bêtes) ou vivres en réserve (humains) ·
// t cible ['g' harde | 't' bourg | 'r' route, id] · o origine d'une bande [raison, bourg] · c bourse · a méfaits récents [jour, nombre]
// · q jours de calme (ermite). Les règles (food_chain, wild_fate, outlaws, retreats) font vivre ces fiches ; ici on les LIT :
//   causesOf(s) -> fiches lisibles · causeOf(s, idx) -> celle d'un être · townPlight(s, bourg) / roadPeril(s, route) -> ce qui pèse
//   sur un lieu · causeLine(c) -> la phrase. Tout changement notable émet { t: 'cause', k, g, kind, ... } (note()) : c'est de ces
// faits que naissent les quêtes, qui deviennent des aides à ce qui se passe vraiment dans le monde.
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { SETTLEMENTS, ROADS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { worldOf } from './climate.js';
import { tameKind, FAUNA } from './fauna.js';
import { surfX } from './under.js';

const FL = MATH_CAPS.FLAGS, N = {}, P = {}, NEAR = MATH_CAPS.NEAR_M / MATH_CAPS.CELL_M + 6, WILD = ['wolf', 'boar', 'bear', 'stag'];
export const CAUSE = Object.freeze({ window: 7, serious: 3, grave: 5, base: 1000, site: 900 }); // fenêtre des méfaits (jours), seuils de gravité, premiers numéros de groupe
export const CAUSE_KINDS = Object.freeze(['herd', 'pack', 'bear', 'apex', 'band', 'hold', 'gang', 'camp', 'hermit', 'fox', 'lynx', 'ghoul', 'golem', 'vampire', 'nomad', 'circle', 'merc', 'pit']);
const TOWNS = SETTLEMENTS.filter((t) => t.r > 0), BY_KEY = Object.fromEntries(SETTLEMENTS.map((t) => [t.key, t]));
const PLACES = [...TOWNS, ...SITES];

// Le monde raisonne-t-il par causes ? (monde neuf ou repris passé par installCauses ; faux dans les mondes d'essai nus)
export const causesOn = (s) => !!(s.w && s.w.cz);
export function registry(s) { const W = worldOf(s); return W.cz || (W.cz = { n: CAUSE.base, h: s.day * 24 + Math.floor(s.minute / 60), d: s.day, g: {} }); }
export const recOf = (s, gid) => (s.w && s.w.cz && s.w.cz.g[gid]) || null;

// Index vivant des groupes (transitoire, refait une fois par heure de jeu, ou tout de suite si fresh) :
// G : grp -> { id, ids, n têtes, ad adultes, lead, x, y (tanière ou camp), hun faim moyenne, sp espèce, near (dans la bulle du héros),
// farm (bourg du troupeau), host, hum } ; stock : bourg -> têtes de bétail vivantes.
export function groupsOf(s, fresh = false) {
  const at = s.day * 24 + Math.floor(s.minute / 60); let I = s.czi;
  if (I && I.at === at && !fresh) return I;
  I = s.czi = { at, G: new Map(), stock: {} };
  const p = s.playerIdx >= 0 ? getNpc(s, s.playerIdx, P) : null, d = s.dv;
  for (let i = 0, b = 0; i < s.npcCount; i++, b += 64) { // champs lus bruts (state.js : gridX +4, gridY +6, faim +20, taille +26, bitFlags +32, âge +63) : le recensement se refait plusieurs fois par heure
    const f = d.getUint32(b + 32, true); if (!(f & FL.ALIVE)) continue;
    const e = s.ext[i]; if (!e || e.grp === undefined || e.tamed || e.follow) continue;
    let g = I.G.get(e.grp);
    if (!g) I.G.set(e.grp, g = { id: e.grp, ids: [], n: 0, ad: 0, lead: -1, x: 0, y: 0, hun: 0, sp: '', near: false, farm: e.farm, host: false, hum: !(f & FL.BEAST) });
    g.ids.push(i); g.n++; g.hun += d.getUint8(b + 20);
    if (f & FL.BEAST ? d.getUint8(b + 26) >= 1 || tameKind(e) : (d.getUint8(b + 63) & 7) >= 3) g.ad++; // bétail et monstres : adultes ; renardeau, chamois d'un an : petits
    if (g.lead < 0 || (!(e.lead >= 0) && s.ext[g.lead].lead >= 0)) g.lead = i; // le chef : celui qui ne suit personne
    if (f & FL.HOSTILE) g.host = true;
    if (e.lgd) g.lgd = true; // mené par une bête légendaire : on n'en dit le gîte à personne (causesOf)
    if (p && !g.near && Math.abs(d.getInt16(b + 4, true) - p.gridX) <= NEAR && Math.abs(d.getInt16(b + 6, true) - p.gridY) <= NEAR) g.near = true;
  }
  for (const g of I.G.values()) {
    const e = s.ext[g.lead], n = getNpc(s, g.lead, N), c = e.den || e.home || [n.gridX, n.gridY];
    g.x = c[0]; g.y = c[1]; g.hun = Math.round(g.hun / g.n);
    g.sp = g.hum ? (g.host ? 'bandit' : e.hermit ? 'mage' : 'folk') : e.kind || WILD[n.beastVar & 3];
    if (g.farm !== undefined) I.stock[g.farm] = (I.stock[g.farm] | 0) + g.n;
  }
  return I;
}

// Un fait du monde sauvage (k : kill, raid, starve, move, born, split, merge, gone, rob, racket, join, quit, den, wake, fence, chief).
// harm : il compte comme méfait dans la fenêtre de CAUSE.window jours (gravité lue par townPlight / roadPeril).
export function note(s, k, gid, o = {}, harm = 0) {
  const r = harm ? tally(s, gid, harm) : recOf(s, gid);
  const ev = { t: 'cause', k, g: gid, kind: r ? r.k : '', day: s.day, tick: s.tick, ...o };
  s.events.push(ev); return ev;
}
// Compte n méfaits (ou pertes, pour une harde) au groupe gid : un compte qui s'efface de 15 % par jour, soit à peu près les CAUSE.window
// derniers jours (un méfait par jour tient le compte vers 7). r.a = [jour du dernier, compte à ce jour-là].
export function tally(s, gid, n = 1) {
  const r = recOf(s, gid); if (r) r.a = [s.day, Math.round((tally.of(s, r) + n) * 10) / 10];
  return r;
}
tally.of = (s, r) => (r && r.a ? r.a[1] * Math.pow(0.85, s.day - r.a[0]) : 0);
// Change ce que fait le groupe (st) et, s'il y a lieu, sa cible ; la date ne bouge que si l'état change.
export function setState(s, gid, st, t) {
  const r = recOf(s, gid); if (!r) return null;
  if (r.st !== st) { r.st = st; r.d = s.day; }
  if (t !== undefined) { if (t) r.t = t; else delete r.t; }
  return r;
}

// « de Brumeval », « des Cendres », « du Repaire des Écorcheurs » ; « à », « aux », « au » de même.
const ART = [[/^Les /, 'des ', 'aux ', 4], [/^Le /, 'du ', 'au ', 3], [/^(Carrefour|Fort|Repaire|Camp|Relais|Cercle|Pavillon|Champ|Coron|Hameau|Domaine)\b/, 'du ', 'au ', 0],
  [/^(Autel|Ermitage)\b/, 'de l\'', 'à l\'', 0], [/^(Mine|Tour)\b/, 'de la ', 'à la ', 0], [/^(Cabanes|Ruines)\b/, 'des ', 'aux ', 0]];
const art = (name, k) => { for (const a of ART) if (a[0].test(name)) return a[k] + name.slice(a[3]); return (k === 1 ? 'de ' : 'à ') + name; };
export const placeOf = (name) => art(name, 1);
export const placeTo = (name) => art(name, 2);
const DIR = ['à l\'est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l\'ouest', 'au nord-ouest', 'au nord', 'au nord-est']; // nord = -y, comme la boussole
// Où est-ce, dit pour un joueur : « au nord de Brumeval », « aux abords des Cendres », « au Repaire des Écorcheurs ».
export function whereIs(x, y) {
  let T = null, bd = 1e9;
  for (const t of PLACES) { const d = Math.hypot(t.x - x, t.y - y) - t.r * (t.id >= 100 ? 1 : 0.5); if (d < bd) { bd = d; T = t; } }
  if (!T) return { id: -1, text: 'dans la campagne' };
  const d = Math.hypot(T.x - x, T.y - y);
  if (d <= T.r + 2 && T.id >= 100) return { id: T.id, text: placeTo(T.name) };
  if (d <= T.r + 14) return { id: T.id, text: 'aux abords ' + placeOf(T.name) };
  return { id: T.id, text: DIR[((Math.round(Math.atan2(y - T.y, x - T.x) / (Math.PI / 4)) % 8) + 8) % 8] + ' ' + placeOf(T.name) };
}
export const roadName = (r) => { const R = ROADS[r]; return R ? `la route ${placeOf(BY_KEY[R.a].name)} ${placeTo(BY_KEY[R.b].name)}` : 'la route'; };
const townName = (id) => (SETTLEMENTS[id] || SITES[id - 100] || { name: 'le bourg' }).name;

const WHO = { // [un seul, plusieurs (n)]
  stag: ['Un cerf isolé', (n) => `Une harde de ${n} cerfs`], boar: ['Un sanglier solitaire', (n) => `Une compagnie de ${n} sangliers`], wolf: ['Un loup solitaire', (n) => `Une meute de ${n} loups`],
  bear: ['Un ours', (n) => `${n} ours`], wyrm: ['Le wyrm', () => 'Le wyrm'], eel: ['Le serpent géant', () => 'Le serpent géant'], bandit: ['Un brigand isolé', (n) => `Une bande de ${n} brigands`],
  folk: ['Un chasseur', (n) => `${n} chasseurs`], mage: ['Un mage ermite', (n) => `${n} ermites`], thief: ['Un voleur', (n) => `Une faction de ${n} voleurs`],
  nomad: ['Un nomade', (n) => `Un clan de ${n} nomades`], adept: ['Un adepte du Cercle', (n) => `Un cénacle de ${n} adeptes du Cercle`],
  digger: ['Un mineur sans maître', (n) => `${n} mineurs sans maître`], merc: ['Un mercenaire', (n) => `Une compagnie de ${n} mercenaires`], outlaw: ['Un banni retranché', (n) => `${n} hors-la-loi retranchés`],
  fox: ['Un renard', (n) => (n === 2 ? 'Un couple de renards' : `Une famille de ${n} renards`)], lynx: ['Un lynx', (n) => `Une mère lynx et ${n === 2 ? 'son petit' : `ses ${n - 1} petits`}`], chamois: ['Un chamois isolé', (n) => `Une harde de ${n} chamois`], roe: ['Un chevreuil seul', (n) => `Une harde de ${n} chevreuils`], ghoul: ['Une goule', (n) => `Un nid de ${n} goules`] };
const PREY = { stag: 'les cerfs', boar: 'les sangliers', wolf: 'les loups', ...Object.fromEntries(Object.keys(FAUNA).map((k) => [k, 'les ' + FAUNA[k].frs])) };
const whoOf = (sp) => WHO[sp] || (FAUNA[sp] && FAUNA[sp].who && [FAUNA[sp].who[0], (n) => FAUNA[sp].who[1].replace('%', n)]) || WHO.folk; // la faune récente : sa fiche
const ORIGIN = { ruin: (t) => `des paysans ${placeOf(t)} ruinés par la disette`, desert: (t) => `des déserteurs de la garde ${placeOf(t)}`, banned: (t) => `des bannis ${placeOf(t)}`, hunger: (t) => `des affamés ${placeOf(t)}`, purse: (t) => `des gens ${placeOf(t)} que l'argent du bourg a tentés`, merc: () => 'd\'anciens mercenaires que plus personne ne payait' };
const many = (n, one, more) => `${n} ${n > 1 ? more : one}`, v = (c, one, more) => (c.n > 1 ? more : one);
const DOING = {
  herd: { graze: (c) => (c.sp === 'roe' ? 'broute ronces, pousses et glands sous le couvert des bois' : 'pâture là où l\'herbe et l\'eau la retiennent'), roam: () => 'a fui ses prédateurs et cherche une autre pâture', starve: () => 'maigrit sous la neige',
    water: () => 'a quitté un pays sans eau pour une pâture mieux arrosée', fresh: () => 'a laissé un pré rongé jusqu\'à la terre pour une herbe neuve', low: () => 'est descendue des hauteurs enneigées à l\'abri des bois', up: () => 'est remontée à son pâturage d\'été', smoke: () => 'a fui la fumée d\'un incendie' },
  pack: { hunt: (c) => `chasse ${PREY[c.preySp] || 'le gibier'} de son territoire`, raid: (c) => `affamée, s'en prend au bétail ${placeOf(townName(c.town))}${c.toll ? ` : ${many(c.toll, 'bête prise', 'bêtes prises')} en ${CAUSE.window} jours` : ''}`,
    starve: () => 'meurt de faim : plus de gibier à sa portée', roam: () => 'a changé de territoire pour suivre le gibier', water: () => 'a changé de territoire pour trouver de l\'eau', smoke: () => 'a fui la fumée d\'un incendie', '': () => 'tient son territoire' },
  bear: { roam: () => 'a quitté son territoire pour trouver à manger', water: () => 'a quitté son territoire pour trouver de l\'eau', smoke: () => 'a fui la fumée d\'un incendie', forage: () => 'vit de baies, de racines et de poisson', den: () => 'hiberne dans son antre', raid: (c) => `affamé, descend sur les ruchers et le bétail ${placeOf(townName(c.town))}`, hunt: () => 'chasse les jeunes sangliers', starve: () => 'ne trouve plus de quoi vivre' },
  apex: { den: () => 'digère dans son antre', raid: (c) => `se nourrit du bétail ${placeOf(townName(c.town))}${c.toll ? ` : ${many(c.toll, 'bête enlevée', 'bêtes enlevées')} en ${CAUSE.window} jours` : ''}`, hunt: () => 'se nourrit du gros gibier', starve: () => 'ne trouve plus de proie : il changera de terrain de chasse', roam: () => 'a changé de terrain de chasse' },
  band: { ambush: (c) => `rançonne ${roadName(c.road)}${c.toll ? ` : ${many(c.toll, 'attelage dépouillé', 'attelages dépouillés')} en ${CAUSE.window} jours` : ''}`, racket: (c) => `vit sur le dos ${placeOf(townName(c.town))}${c.toll ? ` : ${many(c.toll, 'rapine', 'rapines')} en ${CAUSE.window} jours` : ''}`,
    hide: () => 'se terre, le ventre vide : plus rien à prendre à sa portée', roam: () => 'a levé le camp pour une route plus passante' },
  hold: { plot: (c) => `${v(c, 'tient son', 'tiennent leur')} repaire au fond des bois et ${v(c, 'complote', 'complotent')} contre le roi${c.purse ? ` : un trésor de ${c.purse} pièces` : ''}` },
  gang: { theft: (c) => `vole la nuit le grenier et les bourses ${placeOf(townName(c.town))}${c.toll ? ` : ${many(c.toll, 'vol', 'vols')} en ${CAUSE.window} jours` : ''}`, idle: () => 'attend son heure, cachée parmi les honnêtes gens', lay: () => 'se terre : le guet cherche son repaire' },
  camp: { hunt: (c) => `${v(c, 'campe', 'campent')} là où passe le gibier`, starve: (c) => `${v(c, "n'a plus de gibier : il lèvera", "n'ont plus de gibier : ils lèveront")} le camp`, roam: (c) => `${v(c, 'a', 'ont')} suivi le gibier` },
  fox: { hunt: () => 'chasse les lièvres et les mulots de la lisière', raid: (c) => `affamé, vient la nuit prendre les poules ${placeOf(townName(c.town))}${c.toll ? ` : ${many(c.toll, 'poule prise', 'poules prises')} en ${CAUSE.window} jours` : ''}`,
    starve: () => 'maigrit : plus un lièvre à prendre', roam: () => 'a changé de lisière', water: () => 'a gagné une lisière près de l\'eau' },
  lynx: { hunt: (c) => `chasse sans bruit ${PREY[c.preySp] || 'les chamois et les lièvres'} de son territoire`, raid: (c) => `affamé, prend les chèvres ${placeOf(townName(c.town))}`, starve: () => 'ne trouve plus de gibier', roam: () => 'a cherché un territoire plus giboyeux', water: () => 'a gagné un territoire où boire' },
  ghoul: { den: (c) => `${v(c, 'dort', 'dorment')} le jour sous les pierres et ${v(c, 'sort', 'sortent')} la nuit`, feed: (c) => `${v(c, 'dévore', 'dévorent')} les morts laissés sans sépulture`, dig: (c) => `${v(c, 'fouille', 'fouillent')} les tombes la nuit`,
    raid: (c) => `affamées, s'en prennent la nuit au bétail ${placeOf(townName(c.town))}`, starve: (c) => `${v(c, 'dépérit', 'dépérissent')} : plus un mort à ronger` },
  nomad: { trade: (c) => `${v(c, 'campe', 'campent')} le temps de cueillir, puis ${v(c, 'troque', 'troquent')} herbes rares, soufre et silex, sans demander d'où vient ce qu'on ${v(c, 'lui', 'leur')} vend`, roam: (c) => `${v(c, 'a', 'ont')} levé le camp pour le suivant`, starve: (c) => `${v(c, 'n\'a', 'n\'ont')} plus de pain : bientôt, il faudra le prendre` },
  circle: { dig: (c) => `${v(c, 'tire', 'tirent')} des cristaux de la roche pour ${v(c, 'ses', 'leurs')} rites`, rite: (c) => `${v(c, 'vient', 'viennent')} de dresser un golem` },
  merc: { camp: (c) => `${v(c, 'campe et attend', 'campent et attendent')} qu'on ${v(c, 'le', 'les')} paie`, guard: (c) => `${v(c, 'garde', 'gardent')} ${townName(c.town)} contre une solde`, hunt: () => 'est en chasse pour une prime', crown: () => 'se bat pour le roi, tant qu\'il paie', rebel: () => 'se bat pour le prétendant, tant qu\'il paie', truce: () => 'regarde ailleurs, et ce n\'est pas gratuit', hero: () => 'sert qui l\'a payée' },
  pit: { glean: (c) => `${v(c, 'gratte', 'grattent')} les derniers piliers d'une veine tarie et ${v(c, 'vend', 'vendent')} ce qui en tombe`, poach: (c) => `${v(c, 'pioche', 'piochent')} sans permis le minerai que l'ancienne équipe n'a jamais remonté` },
  hermit: { vexed: (c) => `${v(c, 'est trop souvent dérangé', 'sont trop souvent dérangés')} pour trouver la paix`, train: (c) => `${v(c, 'vit', 'vivent')} à l'écart de tout pour s'exercer en paix${c.quiet ? ` : ${many(c.quiet, 'jour', 'jours')} de calme` : ''}`, roam: () => 'a été dérangé : il a cherché un coin plus tranquille', trade: (c) => `${v(c, 'est descendu troquer ses', 'sont descendus troquer leurs')} simples contre du pain` }
};

// La phrase d'une fiche : qui, où, ce qu'il fait et pourquoi. C'est elle qu'un crieur, un villageois ou le Livre peut dire telle quelle.
export function causeLine(c) {
  const w = whoOf(c.sp), who = (c.n > 1 ? w[1](c.n) : w[0]) + (c.alf ? (c.n > 1 ? ', derrière leur alpha' : ', un alpha') : ''), D = DOING[c.kind] || {}, f = D[c.doing] || D[''] || (() => ''), own = FAUNA[c.sp] && FAUNA[c.sp].say && FAUNA[c.sp].say[c.doing];
  const what = own ? own.replace('{town}', placeOf(townName(c.town))) : f(c), from = c.origin && ORIGIN[c.origin.why] ? ` Ce sont ${ORIGIN[c.origin.why](townName(c.origin.town))}.` : '';
  return `${who}, ${c.where}${what ? ', ' + what : ''}.${from}`;
}

const WHY = { herd: 'graze', pack: 'prey', bear: 'forage', apex: 'feed', band: 'loot', hold: 'plot', gang: 'need', camp: 'game', hermit: 'quiet', fox: 'prey', lynx: 'prey', ghoul: 'dead', golem: 'ward', vampire: 'blood', nomad: 'trade', circle: 'rite', merc: 'pay', pit: 'ore' };
const SP = { hold: 'outlaw', gang: 'thief', hermit: 'mage', nomad: 'nomad', circle: 'adept', merc: 'merc', pit: 'digger' }, FED = { merc: 1, band: 1, hold: 1, camp: 1, hermit: 1, nomad: 1, circle: 1 };
function sheet(s, g, r, I) {
  if (!g.wh || g.wh.x !== g.x || g.wh.y !== g.y) { g.wh = whereIs(surfX(g.x), g.y); if (g.x < -1024) g.wh.text = 'sous terre, ' + g.wh.text; g.wh.x = g.x; g.wh.y = g.y; } // le lieu d'une tanière ne se recherche qu'une fois (60 lieux à passer en revue)
  const w = g.wh, t = r.t, toll = Math.round(tally.of(s, r));
  const c = { id: g.id, kind: r.k, sp: SP[r.k] || g.sp, n: g.n, x: g.x, y: g.y, near: w.id, where: w.text, since: r.d | 0, why: WHY[r.k], doing: r.st || '', town: -1, road: -1, prey: -1, preySp: '',
    toll, harm: 0, quiet: r.q | 0, food: FED[r.k] ? Math.round(r.f || 0) : -1, purse: Math.round(r.c || 0), famine: FED[r.k] ? r.h | 0 : r.f | 0 };
  if (t) { if (t[0] === 't') c.town = t[1]; else if (t[0] === 'r') c.road = t[1]; else { c.prey = t[1]; const q = I.G.get(t[1]); c.preySp = q ? q.sp : ''; } }
  c.harm = c.toll >= CAUSE.grave ? 3 : c.toll >= CAUSE.serious ? 2 : c.toll > 0 ? 1 : 0;
  if (s.ext[g.lead].alf) c.alf = 1; // mené par un alpha de la Z5 (zone_threats.js)
  if (r.o) c.origin = { why: r.o[0], town: r.o[1] };
  if (r.pl) c.plot = r.pl; // contre qui complote le repaire retranché ('king') : le fil « royaume vivant » en tire le complot
  c.line = causeLine(c);
  return c;
}

// Toutes les raisons d'être du monde, lisibles : [{ id (ext.grp), kind, sp, n, x, y, near (lieu le plus proche), where, since (jour),
// why, doing, town / road / prey (cible, -1 sinon), toll (méfaits en 7 jours), harm 0..3, origin, food, purse, famine, quiet, line }].
export function causesOf(s, kind) {
  if (!causesOn(s)) return [];
  const I = groupsOf(s), R = s.w.cz.g, M = s.czm; let out;
  if (M && M.I === I && M.t === s.tick && M.e === s.events.length && M.R === R) out = M.out; // même pas, rien de noté depuis : les fiches déjà écrites (la parole les demande à chaque passant)
  else {
    out = []; for (const g of I.G.values()) { const r = R[g.id]; if (r && !g.lgd) out.push(sheet(s, g, r, I)); }
    out.sort((a, b) => b.harm - a.harm || a.id - b.id); s.czm = { I, t: s.tick, e: s.events.length, R, out };
  }
  return kind ? out.filter((c) => c.kind === kind) : out.slice();
}
// Les mêmes fiches, seulement celles dont la tanière est à moins de r pas (|dx| + |dy|) : les passants se le demandent sans cesse, et écrire
// les 60 fiches du pays pour en garder deux faisait des pas de simulation de 40 ms (npc_cross).
causesOf.near = (s, x, y, r) => {
  if (!causesOn(s)) return [];
  const I = groupsOf(s), R = s.w.cz.g, out = [];
  for (const g of I.G.values()) if (Math.abs(g.x - x) + Math.abs(g.y - y) <= r && R[g.id] && !g.lgd) out.push(sheet(s, g, R[g.id], I));
  return out.sort((a, b) => b.harm - a.harm || a.id - b.id);
};
// La raison d'être de l'être idx (sa meute, sa bande…), ou null (habitant d'un bourg, bétail, bête apprivoisée).
export function causeOf(s, idx) {
  const e = s.ext[idx]; if (!e || e.grp === undefined || !causesOn(s)) return null;
  const I = groupsOf(s), g = I.G.get(e.grp), r = s.w.cz.g[e.grp];
  return g && r ? sheet(s, g, r, I) : null;
}
// Les fiches des seuls groupes qui s'en prennent à la cible id (w : 't' bourg, 'r' route) : le registre le dit avant d'écrire la moindre ligne.
function about(s, w, id) {
  if (!causesOn(s)) return [];
  const I = groupsOf(s), R = s.w.cz.g, out = []; for (const g of I.G.values()) { const r = R[g.id]; if (r && r.t && r.t[0] === w && r.t[1] === id && !g.lgd) out.push(sheet(s, g, r, I)); }
  return out.sort((a, b) => b.harm - a.harm || a.id - b.id);
}
// Ce qui pèse sur le bourg id, du plus grave au moins grave : meute qui décime le bétail, monstre, bande qui vit sur son dos.
export const townPlight = (s, id) => about(s, 't', id).filter((c) => c.harm > 0 || c.doing === 'raid' || c.doing === 'racket' || c.doing === 'theft');
// Ce qui menace la route r (index de ROADS) : les bandes qui la rançonnent.
export const roadPeril = (s, r) => about(s, 'r', r).filter((c) => c.kind === 'band');
// Ce qu'on en dit au bourg : une phrase par menace ('' si tout va bien).
townPlight.say = (s, id) => townPlight(s, id).map((c) => c.line).join(' ');
