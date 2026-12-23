// www/src/hero_start.js — Début d'une vie (pur, headless) : héros créé par le joueur (nom, corps, teint, pilosité), statut de vagabond,
// strict minimum dans le sac, et lieu de départ tiré par la graine en zone 1 : au bord d'une route ou en lisière d'un bourg, jamais
// dans une maison, dans l'eau, ni à portée d'un repaire. Même graine + même héros -> même départ (PRNG dédié, aucun autre aléa).
// Toujours à moins de 25 m d'un repère (borne, lanterne, cairn, ou les murs d'un bourg) : landmark(). Origine et tempérament :
// hero_traits.js, appliqués par dressHero (rejouable tant que la création est ouverte). Notes de survie du Livre : startNotes().
import { MATH_CAPS } from './data_world.js';
import { dispatchIntent, getNpc, setNpc, createPrng, nextItemUid } from './state.js';
import { getCell, checkClearance } from './grid.js';
import { zoneAt } from './biome.js';
import { featAt } from './biome_feat.js';
import { SETTLEMENTS, ROADS, townCell } from './settlement.js';
import { SITES } from './settle_sites.js';
import { generateUniqueNpcProfile } from './progression.js';
import { ROAD_MARKS } from './road_marks.js';
import { traitFx } from './hero_traits.js';

export const HERO_OPTS = Object.freeze({
  body: ['Homme', 'Femme'],
  skin: [0xe3c0a0, 0xd2a27e, 0xb98660, 0x9a6a48, 0x7a4e32, 0x5a3824],
  hair: [['short', 'Courts'], ['long', 'Longs'], ['pony', 'Queue'], ['bun', 'Chignon'], ['topknot', 'Nœud'], ['wild', 'Hirsutes'], ['bald', 'Chauve']],
  hairCol: [0x1c140e, 0x3a2616, 0x5a3a20, 0x7a5a32, 0x9a7a4a, 0x6a2a14, 0x2a2a2a, 0x8a8580, 0xb0aca6],
  beard: [['none', 'Rasé'], ['short', 'Courte'], ['full', 'Fournie'], ['mustache', 'Moustache'], ['goatee', 'Bouc']]
});
export const STATUS_FR = Object.freeze({ vagabond: 'Vagabond' });
export const VAGRANT_KIT = Object.freeze({ dagger_bronze: 1, bread: 2, bandage: 1, waterskin_2: 1 }); // un couteau, deux quignons, un linge, une gourde à moitié vide : rien d'autre
const NAMES = [['Aldric', 'Bertil', 'Corwin', 'Doran', 'Edric', 'Garin', 'Hakon', 'Josse', 'Lothar', 'Renaud', 'Tibald', 'Ysgar'],
  ['Aelis', 'Brunhild', 'Clervie', 'Dalia', 'Edda', 'Gisla', 'Hermine', 'Isaure', 'Maëlle', 'Odile', 'Sibille', 'Ysolde']];
const DIRS = ['au nord', 'au nord-est', 'à l\'est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l\'ouest', 'au nord-ouest'];
const TOWNS = SETTLEMENTS.filter((t) => t.r > 0 && t.locs.length), FL = MATH_CAPS.FLAGS, HOSTILE = /bandit|ruin/, N = {};
const MARK_FR = { prop_lantern: 'd\'une lanterne de route', pillar_broken: 'd\'une borne de pierre', rubble_pile: 'd\'un cairn', town: 'des murs' }, MARK_R = 12; // 12 cases = 24 m
const at = (list, i) => list[Math.max(0, Math.min(list.length - 1, i | 0))];
const key = (list, k) => (list.some((o) => o[0] === k) ? k : list[0][0]);

export const randomName = (sex, n) => NAMES[sex & 1][((n >>> 0) * 2654435761 >>> 8) % 12];

// Choix du joueur -> fiche propre (bornes, clés connues, nom nettoyé : 16 signes, lettres / espaces / tirets / apostrophes).
export function cleanHero(h, salt = 0) {
  h = h || {};
  const sex = h.sex & 1, name = String(h.name || '').replace(/[^\p{L}\p{N} '’-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16).trim();
  const hair = key(HERO_OPTS.hair, h.hair);
  const trait = (v) => (v == null || v < 0 ? -1 : Math.min(15, v | 0)); // -1 : sans passé déclaré (aucun effet)
  return { name: name || randomName(sex, salt), sex, skin: Math.max(0, Math.min(5, h.skin | 0)), hair, hairCol: Math.max(0, Math.min(8, h.hairCol | 0)), beard: sex ? 'none' : key(HERO_OPTS.beard, h.beard), origin: trait(h.origin), temper: trait(h.temper) };
}

// Fiche -> champs ext du héros (lus par npc_look : look.skin / hair / hc / beard ; ext.sex décide du corps).
export function heroExt(h) {
  const c = cleanHero(h);
  const out = { name: c.name, sex: c.sex, status: 'vagabond', look: { skin: at(HERO_OPTS.skin, c.skin), hair: c.hair, hc: at(HERO_OPTS.hairCol, c.hairCol), beard: c.beard } };
  if (c.origin >= 0) out.ori = c.origin; if (c.temper >= 0) out.tmp = c.temper;
  return out;
}

// Repère le plus proche à moins de 25 m : jalon de route (borne, lanterne, cairn : road_marks.js) ou murs d'un bourg s'ils sont plus près. null sinon.
export function landmark(x, y, r = MARK_R) {
  let best = null, bd = r + 0.01;
  for (const c of ROAD_MARKS) {
    if (Math.hypot(c.x - x, c.y - y) > c.r + r) continue;
    for (const k in c.batch) for (const m of c.batch[k]) { const d = Math.hypot(m.x - x, m.y - y); if (d < bd) { bd = d; best = { k, x: m.x, y: m.y, d, fr: MARK_FR[k] || 'd\'un jalon' }; } }
  }
  for (const t of SETTLEMENTS) { const d = Math.hypot(t.x - x, t.y - y) - t.r; if (t.r > 0 && d < bd) { bd = d; best = { k: 'town', x: t.x, y: t.y, d, fr: MARK_FR.town + ' de ' + t.name }; } }
  return best;
}

function roadGap(x, y) { // distance (cases) à la route la plus proche, 99 si aucune à moins de 8
  let best = 99;
  for (const r of ROADS) for (let i = 0, c = r.cells; i < c.length; i += 2) { const d = Math.max(Math.abs(c[i] - x), Math.abs(c[i + 1] - y)); if (d < best) best = d; } // cells : x, y à plat
  return best;
}

// 0 = interdit ; 1 = sûr mais perdu en pleine nature ; 2 = bord de route ; 3 = lisière d'un bourg (là où dorment les sans-toit).
export function startKind(s, x, y) {
  if (zoneAt(s.seed, x, y) !== 1) return 0;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (townCell(x + dx, y + dy)) return 0; // ni rue, ni cour, ni maison, ni chaussée
  if (!checkClearance(s.grid, x, y, MATH_CAPS.CLEARANCE) || (s.blocked && s.blocked(x, y))) return 0;
  let edge = 0;
  for (const t of SETTLEMENTS) { const d = Math.hypot(t.x - x, t.y - y) - t.r; if (t.r > 0 && d < (t.locs.length ? 4 : 30)) return 0; if (t.r > 0 && d < 20) edge = 1; } // jamais aux abords d'un bourg du vaste monde (les quatre du pays de départ portent les lieux nommés)
  for (const t of SITES) { const d = Math.hypot(t.x - x, t.y - y) - t.r; if (d < (HOSTILE.test(t.kind) || t.danger ? 34 : 4)) return 0; }
  const f = featAt(s.seed, x, y); if (f) return 0; // étang, tanière, ruine, chaos rocheux : pas un endroit où s'endormir
  for (const [dx, dy] of [[14, 0], [-14, 0], [0, 14], [0, -14]]) { const g = featAt(s.seed, x + dx, y + dy); if (g && g.k === 8) return 0; } // tanière voisine
  const g = roadGap(x, y);
  return g >= 2 && g <= 7 ? 2 : edge ? 3 : 1;
}

export function pickStart(s, salt = 0) { // salt : génération (un nouveau survivant ne débarque pas là où le premier s'est éveillé)
  const rng = createPrng((s.seed ^ 0x7a6ab0d ^ Math.imul(salt | 0, 0x9e3779b1)) >>> 0); let soft = null;
  for (let t = 0; t < 600; t++) {
    const m = t % 3, a = rng() * 6.2832, u = rng(), v = rng(); let x, y; // tour à tour : le long d'une route, autour d'un bourg, n'importe où
    if (m === 0) { const c = ROADS[(u * ROADS.length) | 0].cells, i = ((v * c.length) >> 1) << 1, d = 3 + rng() * 4; x = Math.round(c[i] + Math.cos(a) * d); y = Math.round(c[i + 1] + Math.sin(a) * d); }
    else if (m === 1) { const T = TOWNS[(u * TOWNS.length) | 0], d = T.r + 6 + v * 12; x = Math.round(T.x + Math.cos(a) * d); y = Math.round(T.y + Math.sin(a) * d); }
    else { const d = 8 + u * 96; x = Math.round(Math.cos(a) * d); y = Math.round(Math.sin(a) * d); }
    const k = startKind(s, x, y);
    if (k > 1 && landmark(x, y)) return { x, y, kind: k };
    if (k && (!soft || k > soft.kind)) soft = { x, y, kind: k }; // sans repère en vue : gardé en réserve
  }
  const marks = []; for (const c of ROAD_MARKS) for (const k in c.batch) for (const m of c.batch[k]) marks.push(m); // tirage malchanceux : on part des jalons eux-mêmes
  for (let i = 0, o = (rng() * marks.length) | 0; i < marks.length; i++) {
    const m = marks[(i + o) % marks.length];
    for (const R of [4, 7, 10, 11.4]) for (let a = 0; a < 16; a++) { const x = Math.round(m.x + Math.cos(a * 0.3927) * R), y = Math.round(m.y + Math.sin(a * 0.3927) * R), k = startKind(s, x, y); if (k > 1 && landmark(x, y)) return { x, y, kind: k }; } // au-delà des accotements dégagés
  }
  if (soft) return soft;
  for (let r = 0; r < 60; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { // dernier recours : première case libre autour du carrefour
    if (Math.max(Math.abs(dx), Math.abs(dy)) === r && !townCell(8 + dx, 8 + dy) && checkClearance(s.grid, 8 + dx, 8 + dy, MATH_CAPS.CLEARANCE) && !(s.blocked && s.blocked(8 + dx, 8 + dy))) return { x: 8 + dx, y: 8 + dy, kind: 0 };
  }
  return { x: 8, y: 8, kind: 0 };
}

export function nearestTown(x, y) { // bourg habité de zone 1 le plus proche : { name, d (cases), dir }
  let best = null, bd = 1e9;
  for (const t of TOWNS) { const d = Math.hypot(t.x - x, t.y - y); if (d < bd) { bd = d; best = t; } } // bourgs de zone 1 seulement
  if (!best) return null;
  const b = Math.atan2(best.x - x, -(best.y - y)); // 0 = nord, sens horaire (map_data.js)
  return { name: best.name, d: Math.round(bd), dir: DIRS[((Math.round(b / (Math.PI / 4)) % 8) + 8) % 8] };
}

// Crée le héros dans un monde neuf. À appeler après installCollide (s.blocked) et avant de peupler la nature.
export function startLife(s, hero, salt = 0) { // salt : génération (dynasty.newSurvivor)
  const sp = pickStart(s, salt);
  const p = dispatchIntent(s, { type: 'spawn', npc: { gridX: sp.x, gridY: sp.y, faction: 0, bitFlags: FL.PLAYER, copper: 5, zone: 1 } });
  if (p < 0) return p; // monde plein
  generateUniqueNpcProfile(s, p); // classe et attributs tirés par la graine : le talent est là, pas encore le métier
  const n = getNpc(s, p, N), hp = Math.max(MATH_CAPS.HP_HUMAN[0], n.maxHp - (n.level - 1) * 6);
  setNpc(s, p, { level: 1, maxHp: hp, hp, hunger: 96 }); // le ventre déjà creux
  Object.assign(s.ext[p], { age: 22, kit: 2, spells: {}, gear: { weapon: 'dagger_bronze', armor: null, off: null, head: null }, belt: ['bread', 'bandage'] });
  if (!s.structures.some((m) => m.seed)) s.structures.push({ uid: nextItemUid(s), kind: 'marker', x: sp.x, y: sp.y, seed: 1, broken: true }); // pas de coffre ni de butin de départ (interact.seedStarterLoot)
  const t = nearestTown(sp.x, sp.y), lm = landmark(sp.x, sp.y), where = sp.kind === 3 ? 'aux portes d\'un bourg' : sp.kind === 2 ? 'au bord d\'un chemin' : 'en pleine campagne';
  s.settings.hint = `Vous vous éveillez ${where}, ` + (lm && lm.k !== 'town' ? `à quelques pas ${lm.fr}, ` : '') + 'sans toit ni sou.' + (t ? ` ${t.name} est ${t.dir}.` : '');
  s.start = Object.assign(sp, { hp, moral: n.moral }); // base tirée par la graine : dressHero repart d'elle
  dressHero(s, hero, salt);
  return p;
}

// Habille le héros d'après sa fiche (apparence, origine, tempérament). Rejouable : repart toujours de la base du départ, si bien
// que la création peut changer d'avis dix fois sans rien cumuler. Sans origine ni tempérament : le strict minimum, tel quel.
export function dressHero(s, hero, salt = 0) {
  const p = s.playerIdx, e = s.ext[p], b = s.start || {}, c = cleanHero(hero, s.seed + salt), q = traitFx(c.origin, c.temper);
  delete e.ori; delete e.tmp; Object.assign(e, heroExt(c), { inv: { ...VAGRANT_KIT } });
  for (const k in q.inv) e.inv[k] = (e.inv[k] || 0) + q.inv[k];
  const cl = (v, a, z) => Math.max(a, Math.min(z, v | 0)), hp = Math.max(MATH_CAPS.HP_HUMAN[0], (b.hp || getNpc(s, p, N).maxHp) + q.maxHp);
  setNpc(s, p, { maxHp: hp, hp, bodyFat: cl(88 + q.fat, 40, 200), bodyFitness: cl(104 + q.fit, 40, 200), esteem: cl(20 + q.esteem, 0, 127), moral: cl((b.moral || 120) + q.moral, 0, 255), copper: 5 + q.copper }); // maigre, inconnu de tous
  return e;
}

// Les trois premières lignes du Livre Ancien : des repères concrets, calculés là où se tient le héros (jamais une flèche, des mots).
export function startNotes(s) {
  const n = getNpc(s, s.playerIdx, N), x = n.gridX, y = n.gridY, t = nearestTown(x, y), lm = landmark(x, y, 40);
  let water = null;
  for (let r = 2; r <= 44 && !water; r += 3) for (let a = 0; a < 16 && !water; a++) { // anneaux de plus en plus larges : la première eau trouvée
    const wx = Math.round(x + Math.cos(a * 0.3927) * r), wy = Math.round(y + Math.sin(a * 0.3927) * r);
    if ((getCell(s.grid, wx, wy) & 15) === 4) water = { d: r, dir: DIRS[((Math.round(Math.atan2(wx - x, -(wy - y)) / (Math.PI / 4)) % 8) + 8) % 8] };
  }
  const far = (d) => (d < 30 ? 'tout près' : d < 90 ? 'à une courte marche' : 'à une longue marche');
  return [
    t ? `${t.name} est ${t.dir}, ${far(t.d)}. ` + (lm && lm.k !== 'town' ? 'Les bornes suivent la route, les lanternes annoncent les murs.' : 'Ses murs se voient d\'ici.') : 'Suivez les bornes : toute route mène à un bourg.',
    water ? `De l'eau ${water.dir}, ${far(water.d * 2)}. Boire avant d'avoir soif.` : 'Pas d\'eau en vue : le puits du bourg, ou la première rivière. Boire avant d\'avoir soif.',
    'Deux quignons ne font pas trois jours. Une ferme paie les bras en pain ; la nuit, un feu ou un toit, sinon le froid décide.'
  ];
}
