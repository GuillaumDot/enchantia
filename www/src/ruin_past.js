// www/src/ruin_past.js — Passé des ruines (pur) : qui vivait là, ce que le lieu faisait, quand et comment il est tombé, qui en est
// coupable, ce qu'il en reste et quels morts y errent encore. Tout dérive de la graine : deux parties sur la même graine racontent
// la même histoire. Lu par ghosts.js (morts à réveiller), par les dialogues et les rumeurs (pastLine, pastTale, rumorOf).
import { hash2D } from './state.js';
import { featsIn, FEAT } from './biome_feat.js';
import { RUIN, FALL, VIOLENT, ruinKind, ruinFall, ruinSpots } from './ruin_plan.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { OUTER } from './settle_strait.js';
import { moodOf, ruinTemper, MOOD } from './ghost_mind.js';

export const GHOST_KIND = Object.freeze({ LOST: 0, REVENANT: 1, WAILING: 2, WARDEN: 3 }); // âme en peine, revenant, pleureuse, gardien
export const NEED = Object.freeze({ BURY: 0, PRAY: 1, AVENGE: 2, ATONE: 3 }); // ce qui l'apaise : sépulture, prière, vengeance, prix du sang
export const GHOST_FR = Object.freeze(['Âme en peine', 'Revenant', 'Pleureuse', 'Gardien']);
const GM = ['Aubry', 'Baudouin', 'Clovis', 'Eudes', 'Foulques', 'Gautier', 'Herbert', 'Josselin', 'Lambert', 'Odon', 'Pépin', 'Raoul', 'Sigebert', 'Thierry', 'Ulric', 'Yves', 'Garin', 'Renaud'];
const GF = ['Adélaïde', 'Bathilde', 'Cunégonde', 'Douce', 'Emma', 'Gisèle', 'Hildegarde', 'Jehanne', 'Oda', 'Pétronille', 'Radegonde', 'Sancie', 'Ursule', 'Yseult', 'Béatrix', 'Alix', 'Ide', 'Mélisende'];
const FAM = ['Fauvel', 'Brisepierre', 'Lenoir', 'Chauvin', 'Roussel', 'Garnier', 'Pelletier', 'Massé', 'Boucher', 'Vilain', 'Coustel', 'Hardouin', 'Tranchant', 'Malet',
  'Corbin', 'Aubert', 'Grimaud', 'Lebrun', 'Morin', 'Paumier', 'Rigaud', 'Thibault', 'Vautrin', 'Bastard'];
const EXTRA = [' le Haut', ' le Bas', ' des Bois', ' du Val', ' la Vieille', ' des Combes']; // deux ruines du même nom : on les distingue
const DOM = ['Montfroid', 'Aigremont', 'Clairval', 'Hautbois', 'Vaux-Sombre', 'Pierrelaye', 'Combe-Noire', 'Valfeuille'];
const VEIN = ['la Veine-Grise', 'Puits-Noir', 'Roche-Fendue', 'la Taupe', 'Creux-Saint-Éloi'];
const EPI = ['le Borgne', 'Main-Rouge', 'le Roux', 'Sans-Terre', 'Brise-Fer', 'la Balafre'];
const ROLES = [ // [métier, sexe] par type de lieu
  [['laboureur', 0], ['fileuse', 1], ['bûcheron', 0], ['meunière', 1], ['berger', 0], ['vieille', 1], ['charron', 0]],
  [['fermier', 0], ['fermière', 1], ['valet', 0], ['fille de ferme', 1]],
  [['chapelain', 0], ['sacristain', 0], ['pèlerine', 1], ['sonneur', 0]],
  [['capitaine', 0], ['sergent', 0], ['archer', 0], ['guetteur', 0], ['cantinière', 1]],
  [['seigneur', 0], ['dame', 1], ['intendant', 0], ['écuyer', 0], ['servante', 1]],
  [['maître mineur', 0], ['piqueur', 0], ['porteuse', 1], ['galibot', 0], ['forgeron', 0]],
  [['capitaine', 0], ['sergent', 0], ['arbalétrier', 0], ['piquier', 0], ['cantinière', 1]],
  [['chevalier', 0], ['piquier', 0], ['archer', 0], ['porte-bannière', 0]]];
const WAS = ['un hameau de {n} feux', 'une ferme isolée', 'une chapelle de pèlerins', 'une tour de guet sur l\'ancienne route', 'le domaine d\'un petit seigneur', 'une mine de fer', 'un fort de la marche', 'un champ de bataille'];
const HOW = ['fut pillé par {c}', 'tomba devant {c}', 'fut ravagé par {c}', 'partit en fumée ({c})', 'fut vidé par {c}', 'fut abandonné pendant {c}', 'fut enseveli par {c}'];
const TRACE = ['une barricade de fortune devant la porte, des os au seuil', 'une bannière en lambeaux, des morts jamais relevés', 'des os rongés devant la porte, des murs griffés',
  'des poutres noircies, des souches calcinées', 'une rangée de tombes creusées à la hâte', 'des tonneaux vides, des greniers raclés', 'la galerie effondrée, des outils sous les pierres'];
const GHN = [2, 3, 1, 2, 1, 0, 2]; // la famine tue au lit : ses morts ont eu leur tombe // morts qui errent encore, au plus, selon la chute
const DIRS = ['à l\'est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l\'ouest', 'au nord-ouest', 'au nord', 'au nord-est'];
const hu = (a, b, k) => (hash2D(a, b, k) >>> 0) / 4294967296;
const pick = (L, a, b, k) => L[(hash2D(a, b, k) >>> 0) % L.length];
const cache = new Map();
let cseed = -1, all = null;

export const dirWord = (dx, dy) => DIRS[((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8];
export function nearTown(x, y) { // bourg le plus proche : { name, d, dir } (pour les rumeurs et le récit)
  let best = null, bd = 1e9;
  for (const t of SETTLEMENTS) { if (t.r <= 0) continue; const d = Math.hypot(t.x - x, t.y - y); if (d < bd) { bd = d; best = t; } }
  return best ? { name: best.name, id: best.id, d: Math.round(bd), dir: dirWord(x - best.x, y - best.y) } : null;
}

function culpritOf(kind, fall, z, bio, x, y, ago, h) {
  if (fall === FALL.RAID) {
    const band = SITES.find((t) => (t.kind === 'ruin' || t.kind === 'bandit') && Math.hypot(t.x - x, t.y - y) < 240);
    return band && ago <= 30 ? { c: 'les pillards de ' + band.name.replace(/^(Ruines de |Camp des )/, ''), site: band.key } : { c: 'la bande à ' + pick(GM, h, 1, 31) + ' ' + pick(EPI, h, 2, 37) };
  }
  if (fall === FALL.WAR) return { c: z >= 5 ? 'l\'ost du Roi des Cendres' : kind === RUIN.FIELD ? 'la guerre des barons' : 'les reîtres de ' + pick(FAM, h, 3, 41) };
  if (fall === FALL.BEAST) return { c: z >= 4 ? 'le wyrm des cimes' : hu(h, 4, 43) < 0.5 ? 'une meute affamée' : 'un ours monté des combes' };
  if (fall === FALL.FIRE) return { c: hu(h, 5, 47) < 0.5 ? 'un feu parti de l\'âtre' : 'la foudre, en pleine sécheresse' };
  if (fall === FALL.PLAGUE) return { c: bio === 3 || bio === 7 ? 'la fièvre des marais' : 'la suette' };
  if (fall === FALL.FAMINE) return { c: 'l\'hiver de la grande faim' };
  return { c: 'l\'éboulement de la galerie' };
}

// Histoire complète d'une ruine. f : curiosité FEAT.RUIN, ou lieu nommé { x, y, kind, fall, name, key, z }.
export function pastOf(seed, f) {
  const id = f.key ? 's' + f.key : 'f' + f.id; ruinList(seed); return cache.get(id) || make(seed, f, id);
}
function make(seed, f, id, taken) {
  let p;
  const h = (f.h >>> 0) || (hash2D(f.x, f.y, seed ^ 0x5e1) >>> 0), z = f.z | 0, kind = f.key ? f.kind : ruinKind(f), fall = f.key ? f.fall : ruinFall(f);
  const ago = fall === FALL.WAR && z >= 5 ? 8 + (h >>> 3) % 23 : fall === FALL.BEAST && z >= 4 ? 2 + (h >>> 3) % 14 : 6 + (h >>> 3) % 130;
  const R = ROLES[kind], nf = kind === RUIN.HAMLET ? 5 + (h >>> 7) % 3 : kind === RUIN.FARM ? 3 + (h >>> 7) % 2 : kind === RUIN.CHAPEL ? 2 + (h >>> 7) % 2 : 4 + (h >>> 7) % 3;
  const fam = pick(FAM, h, 9, 53), folk = [];
  for (let i = 0; i < nf; i++) {
    const r = R[i % R.length], sx = r[1], u = hu(h, i, 59);
    const fate = VIOLENT[fall] ? (u < 0.72 ? 1 : u < 0.9 ? 0 : 3) : fall === FALL.COLLAPSE ? (r[1] === 0 && u < 0.7 ? 1 : 0) : u < 0.6 ? 2 : 0;
    let fn = '';
    for (let k = 0; k < 8 && (!fn || folk.some((q) => q.n.startsWith(fn + ' ') || q.n === fn)); k++) fn = sx ? pick(GF, h, i + k * 17, 61) : pick(GM, h, i + k * 17, 67); // deux voisins ne portent pas le même prénom
    folk.push({ n: fn + (kind <= RUIN.FARM ? ' ' + fam : ''), sx, role: r[0], age: 14 + ((h >>> i) + i * 13) % 50, fate });
  }
  const cul = culpritOf(kind, fall, z, f.bio | 0, f.x, f.y, ago, h), sp = f.key ? { door: [f.x, f.y + 2], heart: [f.x, f.y], cache: [f.x + 1, f.y], remains: [f.x - 1, f.y + 2] } : ruinSpots(f);
  let name = f.name || [() => 'Hameau des ' + fam, () => 'Ferme ' + fam, () => 'Chapelle Saint-' + pick(GM, h, 7, 71), () => 'Tour de ' + pick(GM, h, 8, 73),
    () => 'Domaine de ' + pick(DOM, h, 9, 79), () => 'Mine de ' + pick(VEIN, h, 10, 83), () => 'Fort', () => 'Champ'][kind]();
  for (let j = 0; taken && taken.has(name) && j < EXTRA.length; j++) if (!taken.has(name + EXTRA[(h + j) % EXTRA.length])) name += EXTRA[(h + j) % EXTRA.length];
  if (taken) taken.add(name);
  const dead = folk.filter((q) => q.fate === 1 || q.fate === 2), ghosts = [], gk = kind === RUIN.FIELD || ((kind === RUIN.TOWER || kind === RUIN.MANOR || kind === RUIN.FORT) && fall === FALL.WAR) ? GHOST_KIND.WARDEN
    : fall === FALL.PLAGUE ? GHOST_KIND.WAILING : VIOLENT[fall] && fall !== FALL.BEAST ? GHOST_KIND.REVENANT : GHOST_KIND.LOST;
  const nG = Math.min(dead.length, (ago > 90 ? (gk === GHOST_KIND.WARDEN ? 1 : 0) : GHN[fall]) + moodOf.more(z));
  for (let i = 0; i < nG; i++) {
    const q = dead[i], a = (h >>> (i * 3)) % 8;
    const tmp = ruinTemper(h, i, q.role);
    ghosts.push({ n: q.n, sx: q.sx, role: q.role, kind: gk, need: gk === GHOST_KIND.WAILING || fall === FALL.FAMINE ? NEED.PRAY : NEED.BURY,
      at: [Math.round(sp.heart[0] + Math.cos(a) * 1.5), Math.round(sp.heart[1] + Math.sin(a) * 1.5)], tmp, mood: moodOf.zone(z, moodOf(tmp, false)), vic: 0 });
  }
  const chief = /^la bande à /.test(cul.c) ? cul.c.slice(11) : pick(GM, h, 12, 97) + ' ' + pick(EPI, h, 13, 101);
  if (fall === FALL.RAID && ago <= 90 && hu(h, 14, 103) < 0.6) { // un pillard est tombé sous les coups des derniers défenseurs ; il tue encore
    const tmp = ruinTemper(h, 9, 'pillard');
    ghosts.push({ n: chief, sx: 0, role: 'pillard', kind: GHOST_KIND.REVENANT, need: NEED.BURY, at: [sp.door[0], sp.door[1]], tmp, mood: moodOf.zone(z, moodOf(tmp, true)), vic: 1 + (h >>> 5) % 4 });
  }
  const loot = [{ copper: 60 }, { copper: 40, wheat: 6 }, { copper: 40, relic: 1, dagger_silver: 1 }, { copper: 50, arrow: 20 }, { copper: 260, relic: 1 }, { copper: 30, ore_silver: 3 }, { copper: 120, sword_iron: 1 }, { copper: 30, relic: 1 }][kind];
  const items = {}; for (const k in loot) if (loot[k] > 0) items[k] = Math.max(1, Math.round(loot[k] * (k === 'copper' ? 0.6 + hu(h, 11, 89) * 0.8 : 1)));
  p = Object.freeze({ id, x: f.x, y: f.y, r: f.r || 6, z, kind, fall, name, ago, folk, dead: dead.length, culprit: cul.c, site: cul.site || null,
    was: WAS[kind].replace('{n}', String(Math.max(2, nf - 2))), how: HOW[fall].replace('{c}', cul.c), trace: TRACE[fall], ghosts, near: nearTown(f.x, f.y),
    door: sp.door, heart: sp.heart, remains: sp.remains, cache: { x: Math.round(sp.cache[0]), y: Math.round(sp.cache[1]), items } });
  cache.set(id, p); return p;
}

const OLD = { burnt: [RUIN.FARM, FALL.FIRE], sunken: [RUIN.FORT, FALL.WAR], crypts: [RUIN.CHAPEL, FALL.PLAGUE], caldera: [RUIN.FORT, FALL.FIRE], glacier: [RUIN.CHAPEL, FALL.FAMINE] }; // monuments de Z4 et Z5 (settle_master.js)
const NAMED = { vieuxguet: [RUIN.FORT, FALL.WAR], steles: [RUIN.FIELD, FALL.WAR] }; // lieux nommés du grand monde (settle_camps.js)
// Toutes les ruines de l'île : curiosités FEAT.RUIN + forts et champs de bataille nommés. Calculé une fois par graine.
export function ruinList(seed) {
  if (seed !== cseed) { cache.clear(); cseed = seed; all = null; }
  if (all) return all;
  const taken = new Set(SITES.map((t) => t.name)), L = [];
  for (const f of featsIn(seed, -720, -720, 720, 720, [])) if (f.k === FEAT.RUIN) L.push(make(seed, f, 'f' + f.id, taken));
  for (const t of SITES) if (NAMED[t.key]) L.push(make(seed, { key: t.key, x: t.x, y: t.y, r: t.r, z: t.zone | 0, kind: NAMED[t.key][0], fall: NAMED[t.key][1], name: t.name }, 's' + t.key));
  for (const t of OUTER.places) if (OLD[t.key]) L.push(make(seed, { key: t.key, x: t.x, y: t.y, r: t.r, z: t.zone | 0, kind: OLD[t.key][0], fall: OLD[t.key][1], name: t.name }, 's' + t.key));
  return (all = L);
}
export const ruinById = (seed, id) => ruinList(seed).find((p) => p.id === id) || null;
export function ruinAt(seed, x, y) { // ruine qui couvre la case (x, y), ou null
  for (const p of ruinList(seed)) if (Math.hypot(p.x - x, p.y - y) <= p.r + 1) return p;
  return null;
}
export function ruinsNear(seed, x, y, R) {
  return ruinList(seed).filter((p) => Math.hypot(p.x - x, p.y - y) <= R).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
}
export const ruinDiscs = (seed) => ruinList(seed).map((p) => ({ x: p.x, y: p.y, r: p.r + 1, id: p.id })); // pour aplanir le relief sous les murs

// Textes pour les dialogues, le Livre Ancien et les rumeurs : courts, sans rien inventer de plus que pastOf.
export const atName = (p) => (/^(Hameau|Domaine|Champ)/.test(p.name) ? 'au ' : /^Ruines/.test(p.name) ? 'aux ' : 'à la ') + p.name; // « à la Tour de Raoul »
export const pastLine = (p) => `${p.name} : ${p.was}. Le lieu ${p.how}, il y a ${p.ago} ans.`;
export function pastTale(p) {
  const who = p.folk.slice(0, 3).map((q) => `${q.n}, ${q.role}`).join(' ; '), lost = p.dead ? `${p.dead} n'en sont pas revenus.` : 'Tous en sont partis vivants.';
  const lines = [`${p.name} était ${p.was}.`, `${p.kind === RUIN.FIELD ? 'Y combattaient' : 'On y comptait'} ${who}.`, `Le lieu ${p.how}, il y a ${p.ago} ans. ${lost}`, `Il en reste ${p.trace}.`];
  if (p.ghosts.length) lines.push(p.ghosts.length > 1 ? `Les nuits, ${p.ghosts.length} morts y errent encore.` : `Les nuits, ${p.ghosts[0].n} y erre encore.`);
  const k = p.ghosts.find((g) => g.mood === MOOD.MURDER); if (k) lines.push(`${k.n}, un des pillards, y est tombé. Depuis, ${k.vic} voyageur${k.vic > 1 ? 's' : ''} y ${k.vic > 1 ? 'ont' : 'a'} péri la nuit.`);
  return lines;
}
export function rumorOf(p, from) { // ce qu'on raconte à la taverne d'un bourg (from : { x, y } du bourg) ; vide si rien ne hante
  if (!p.ghosts.length) return '';
  const d = from ? dirWord(p.x - from.x, p.y - from.y) : p.near ? p.near.dir : '', k = p.ghosts.find((q) => q.mood === MOOD.MURDER), g = k || p.ghosts[0];
  const what = k ? `le spectre ${/^[AEIOUYÉÈH]/i.test(k.n) ? 'd\'' : 'de '}${k.n} égorge qui s'y arrête` : g.kind === GHOST_KIND.WARDEN ? 'les morts de la garnison montent encore la garde' : g.kind === GHOST_KIND.WAILING ? (g.sx ? 'une femme' : 'un homme') + ' pleure entre les tombes' : g.kind === GHOST_KIND.REVENANT ? 'un mort sans sépulture rôde, la rage au ventre' : 'une âme en peine cherche sa tombe';
  return `On dit qu'${d ? d + ', ' : ''}${atName(p)}, quand vient la nuit, ${what}.`;
}
// Pour la parole des PNJ (talk_links.js) : la ruine la plus proche du bourg town (60 cases), telle qu'on la raconte là-bas :
// la rumeur de ses morts s'ils errent encore, sinon son passé. '' s'il n'y en a pas.
export function ruinLine(s, town) {
  const T = SETTLEMENTS.find((x) => x.id === town); if (!T) return '';
  const p = ruinsNear((s.grid ? s.grid.seed : s.seed) >>> 0, T.x, T.y, 60)[0]; if (!p) return '';
  return rumorOf(p, T) || pastLine(p);
}
