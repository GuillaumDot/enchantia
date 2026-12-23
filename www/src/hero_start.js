// www/src/hero_start.js — Début d'une vie (pur, headless) : héros créé par le joueur (nom, corps, teint, pilosité), statut de vagabond,
// strict minimum dans les mains, et départ tiré par la graine parmi les cinq de start_sites.js (bas-fonds, village, loup, ermite, convoi
// pillé), toujours en zone 1. Même graine + même héros -> même départ (PRNG dédié, aucun autre aléa). Toujours à moins de 25 m d'un
// repère : landmark() pour les routes et les murs, start_sites.markNear pour les bourgs. Origine et tempérament : hero_traits.js,
// appliqués par dressHero (rejouable tant que la création est ouverte). Ce que le départ pose dans le monde : start_scene.js.
import { MATH_CAPS } from './data_world.js';
import { dispatchIntent, getNpc, setNpc, nextItemUid } from './state.js';
import { checkClearance } from './grid.js';
import { zoneAt } from './biome.js'; import { zoneRaw } from './land.js';
import { featAt } from './biome_feat.js';
import { SETTLEMENTS, ROADS, townCell } from './settlement.js';
import { SITES } from './settle_sites.js';
import { generateUniqueNpcProfile } from './progression.js';
import { ROAD_MARKS } from './road_marks.js';
import { traitFx } from './hero_traits.js';
import { pickScene } from './start_sites.js'; // cycle voulu : chacun n'appelle l'autre qu'à l'usage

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
export function startKind(s, x, y, zmax = 1) { // zmax : plus haute zone admise
  if (startKind.zone(s, x, y) > zmax) return 0;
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
startKind.zone = (s, x, y) => { const z = zoneAt(s.seed, x, y); return zoneRaw.last() ? 9 : z; }; // zone de la graine ; 9 sur l'île PvP, dont le rivage est une autre zone 1 : personne n'y commence sa vie

export function pickStart(s, salt = 0) { // le départ tiré par la graine (start_sites.js) ; salt : génération (un successeur ne débarque pas là où le premier est arrivé)
  const sc = pickScene(s, salt); if (sc) return sc;
  for (let r = 0; r < 60; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { // dernier recours : première case libre autour du carrefour
    if (Math.max(Math.abs(dx), Math.abs(dy)) === r && !townCell(8 + dx, 8 + dy) && checkClearance(s.grid, 8 + dx, 8 + dy, MATH_CAPS.CLEARANCE) && !(s.blocked && s.blocked(8 + dx, 8 + dy))) return { x: 8 + dx, y: 8 + dy, k: 1, kind: 'comer', mark: null, yaw: 0, from: null };
  }
  return { x: 8, y: 8, k: 1, kind: 'comer', mark: null, yaw: 0, from: null };
}

export function nearestTown(x, y) { // bourg du pays de départ le plus proche : { name, d (cases), dir }
  let best = null, bd = 1e9;
  for (const t of TOWNS) { const d = Math.hypot(t.x - x, t.y - y); if (d < bd) { bd = d; best = t; } } // la capitale et ses trois bourgs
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
  s.start = Object.assign(sp, { hp, moral: n.moral, inv: sp.kind === 'hermit' ? { herb: 3 } : null }); // base tirée par la graine : dressHero repart d'elle ; l'ermite a cueilli quelques simples
  dressHero(s, hero, salt);
  return p;
}

// Habille le héros d'après sa fiche (apparence, origine, tempérament). Rejouable : repart toujours de la base du départ, si bien
// que la création peut changer d'avis dix fois sans rien cumuler. Sans origine ni tempérament : le strict minimum, tel quel.
export function dressHero(s, hero, salt = 0) {
  const p = s.playerIdx, e = s.ext[p], b = s.start || {}, c = cleanHero(hero, s.seed + salt), q = traitFx(c.origin, c.temper);
  delete e.ori; delete e.tmp; Object.assign(e, heroExt(c), { inv: { ...VAGRANT_KIT } });
  for (const I of [q.inv, b.inv]) for (const k in I) e.inv[k] = (e.inv[k] || 0) + I[k];
  const cl = (v, a, z) => Math.max(a, Math.min(z, v | 0)), hp = Math.max(MATH_CAPS.HP_HUMAN[0], (b.hp || getNpc(s, p, N).maxHp) + q.maxHp);
  setNpc(s, p, { maxHp: hp, hp, bodyFat: cl(88 + q.fat, 40, 200), bodyFitness: cl(104 + q.fit, 40, 200), esteem: cl(20 + q.esteem, 0, 127), moral: cl((b.moral || 120) + q.moral, 0, 255), copper: 5 + q.copper }); // maigre, inconnu de tous
  return e;
}
