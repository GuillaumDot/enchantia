// www/src/hero_start.js — Début d'une vie (pur, headless) : héros rêvé par le joueur (nom, corps, teint, pilosité, passé : ui_dream.js), et
// lieu du réveil : celui du rêve (hero.fate, dream_core.js), sinon tiré par la graine (start_sites.js), toujours en zone 1. LOI DU DÉPART :
// tout le monde commence pareil, vagabond, faible, les poings nus et les poches vides ; ni l'origine, ni le caractère, ni le rêve ne donnent
// quoi que ce soit d'autre qu'une histoire. Même graine + même héros -> même départ (PRNG dédié, aucun autre aléa). Toujours à moins de
// 25 m d'un repère : landmark() pour les routes et les murs, start_sites.markNear pour les bourgs. Ce que le départ pose : start_scene.js.
import { MATH_CAPS } from './data_world.js';
import { dispatchIntent, setNpc, nextItemUid } from './state.js';
import { checkClearance } from './grid.js';
import { zoneAt } from './biome.js'; import { zoneRaw } from './land.js';
import { featAt } from './biome_feat.js';
import { SETTLEMENTS, ROADS, townCell } from './settlement.js';
import { SITES } from './settle_sites.js';
import { generateUniqueNpcProfile } from './progression.js';
import { ROAD_MARKS } from './road_marks.js';
import { cleanFate, lifeOf } from './dream_core.js';
import { pickScene } from './start_sites.js'; // cycle voulu : chacun n'appelle l'autre qu'à l'usage

export const HERO_OPTS = Object.freeze({
  body: ['Homme', 'Femme'],
  skin: [0xe3c0a0, 0xd2a27e, 0xb98660, 0x9a6a48, 0x7a4e32, 0x5a3824],
  hair: [['short', 'Courts'], ['crop', 'Ras'], ['curly', 'Bouclés'], ['wild', 'Hirsutes'], ['bob', 'Au carré'], ['long', 'Longs'], ['braid', 'Tresse'], ['pony', 'Queue'], ['bun', 'Chignon'], ['topknot', 'Nœud'], ['thin', 'Dégarnis'], ['bald', 'Chauve']],
  hairCol: [0x1c140e, 0x3a2616, 0x5a3a20, 0x7a5a32, 0x9a7a4a, 0x6a2a14, 0x2a2a2a, 0x8a8580, 0xb0aca6],
  beard: [['none', 'Rasé'], ['short', 'Courte'], ['full', 'Fournie'], ['mustache', 'Moustache'], ['goatee', 'Bouc']],
  tall: ['Petite taille', 'Taille moyenne', 'Grande taille']
});
export const STATUS_FR = Object.freeze({ vagabond: 'Vagabond' });
export const VAGRANT = Object.freeze({ hp: MATH_CAPS.HP_HUMAN[0], fat: 78, fit: 104, esteem: 12, moral: 96, hunger: 96 }); // le même corps maigre pour tous : rien dans les mains, rien dans les poches, pas une pièce
const NAMES = [['Aldric', 'Bertil', 'Corwin', 'Doran', 'Edric', 'Garin', 'Hakon', 'Josse', 'Lothar', 'Renaud', 'Tibald', 'Ysgar'],
  ['Aelis', 'Brunhild', 'Clervie', 'Dalia', 'Edda', 'Gisla', 'Hermine', 'Isaure', 'Maëlle', 'Odile', 'Sibille', 'Ysolde']];
const DIRS = ['au nord', 'au nord-est', 'à l\'est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l\'ouest', 'au nord-ouest'];
const TOWNS = SETTLEMENTS.filter((t) => t.r > 0 && t.locs.length), FL = MATH_CAPS.FLAGS, HOSTILE = /bandit|ruin/;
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
  const out = { name: name || randomName(sex, salt), sex, skin: Math.max(0, Math.min(5, h.skin | 0)), hair, hairCol: Math.max(0, Math.min(8, h.hairCol | 0)), beard: sex ? 'none' : key(HERO_OPTS.beard, h.beard), origin: trait(h.origin), temper: trait(h.temper) }, fate = cleanFate(h.fate);
  if (h.tall >= 0) out.tall = Math.min(2, h.tall | 0); if (fate) out.fate = fate; return out;
}

// Fiche -> champs ext du héros (lus par npc_look : look.skin / hair / hc / beard ; ext.sex décide du corps).
export function heroExt(h) {
  const c = cleanHero(h);
  const out = { name: c.name, sex: c.sex, status: 'vagabond', look: { skin: at(HERO_OPTS.skin, c.skin), hair: c.hair, hc: at(HERO_OPTS.hairCol, c.hairCol), beard: c.beard } };
  if (c.origin >= 0) out.ori = c.origin; if (c.temper >= 0) out.tmp = c.temper; if (c.tall >= 0) out.look.tall = c.tall; if (c.fate && c.fate.voice >= 0) out.vo = c.fate.voice; // voix : voice_id.js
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

export function pickStart(s, salt = 0, life = '') { // le réveil rêvé (life), sinon celui que tire la graine (start_sites.js) ; salt : génération (un successeur ne débarque pas là où le premier est arrivé)
  const sc = (lifeOf(life) && pickScene(s, salt, life)) || pickScene(s, salt); if (sc) return sc;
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
  const f = hero && cleanFate(hero.fate), sp = pickStart(s, salt, f ? f.life : '');
  const p = dispatchIntent(s, { type: 'spawn', npc: { gridX: sp.x, gridY: sp.y, faction: 0, bitFlags: FL.PLAYER, copper: 0, zone: Math.min(2, zoneAt(s.seed, sp.x, sp.y, 1)) } });
  if (p < 0) return p; // monde plein
  generateUniqueNpcProfile(s, p); // puis la même page blanche pour tous : ni classe, ni talent, aucun savoir-faire
  setNpc(s, p, { level: 1, primaryDisc: 7, secondaryDisc: 7, maxHp: VAGRANT.hp, hp: VAGRANT.hp, hunger: VAGRANT.hunger, bodyFat: VAGRANT.fat, bodyFitness: VAGRANT.fit, esteem: VAGRANT.esteem, moral: VAGRANT.moral }); // le ventre déjà creux, inconnu de tous
  Object.assign(s.ext[p], { cls: 7, dx: [0, 0, 0, 0, 0, 0, 0], age: 22, kit: 2, spells: {}, gear: { weapon: 'fists', armor: null, off: null, head: null }, belt: [], inv: {} });
  if (!s.structures.some((m) => m.seed)) s.structures.push({ uid: nextItemUid(s), kind: 'marker', x: sp.x, y: sp.y, seed: 1, broken: true }); // pas de coffre ni de butin de départ (interact.seedStarterLoot)
  s.start = sp; if (f) sp.fate = f;
  dressHero(s, hero, salt);
  return p;
}

// Donne au héros l'apparence et le passé de sa fiche. Rejouable : rien ne s'y cumule, et rien n'y rend plus riche ni plus fort.
export function dressHero(s, hero, salt = 0) {
  const e = s.ext[s.playerIdx], c = cleanHero(hero, s.seed + salt); delete e.ori; delete e.tmp; return Object.assign(e, heroExt(c));
}
