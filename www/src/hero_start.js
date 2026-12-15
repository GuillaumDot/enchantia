// www/src/hero_start.js — Début d'une vie (pur, headless) : héros créé par le joueur (nom, corps, teint, pilosité), statut de vagabond,
// strict minimum dans le sac, et lieu de départ tiré par la graine en zone 1 : au bord d'une route ou en lisière d'un bourg, jamais
// dans une maison, dans l'eau, ni à portée d'un repaire. Même graine + même héros -> même départ (PRNG dédié, aucun autre aléa).
import { MATH_CAPS } from './data_world.js';
import { dispatchIntent, getNpc, setNpc, createPrng, nextItemUid } from './state.js';
import { getCell, checkClearance } from './grid.js';
import { zoneAt } from './biome.js';
import { featAt } from './biome_feat.js';
import { SETTLEMENTS, ROADS, townCell } from './settlement.js';
import { SITES } from './settle_sites.js';
import { generateUniqueNpcProfile } from './progression.js';

export const HERO_OPTS = Object.freeze({
  body: ['Homme', 'Femme'],
  skin: [0xe3c0a0, 0xd2a27e, 0xb98660, 0x9a6a48, 0x7a4e32, 0x5a3824],
  hair: [['short', 'Courts'], ['long', 'Longs'], ['pony', 'Queue'], ['bun', 'Chignon'], ['topknot', 'Nœud'], ['wild', 'Hirsutes'], ['bald', 'Chauve']],
  hairCol: [0x1c140e, 0x3a2616, 0x5a3a20, 0x7a5a32, 0x9a7a4a, 0x6a2a14, 0x2a2a2a, 0x8a8580, 0xb0aca6],
  beard: [['none', 'Rasé'], ['short', 'Courte'], ['full', 'Fournie'], ['mustache', 'Moustache'], ['goatee', 'Bouc']]
});
export const STATUS_FR = Object.freeze({ vagabond: 'Vagabond' });
export const VAGRANT_KIT = Object.freeze({ dagger_bronze: 1, bread: 2, bandage: 1 }); // un couteau, deux quignons, un linge : rien d'autre
const NAMES = [['Aldric', 'Bertil', 'Corwin', 'Doran', 'Edric', 'Garin', 'Hakon', 'Josse', 'Lothar', 'Renaud', 'Tibald', 'Ysgar'],
  ['Aelis', 'Brunhild', 'Clervie', 'Dalia', 'Edda', 'Gisla', 'Hermine', 'Isaure', 'Maëlle', 'Odile', 'Sibille', 'Ysolde']];
const DIRS = ['au nord', 'au nord-est', 'à l\'est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l\'ouest', 'au nord-ouest'];
const TOWNS = SETTLEMENTS.filter((t) => t.r > 0 && t.zone === 1), FL = MATH_CAPS.FLAGS, HOSTILE = /bandit|ruin/, N = {};
const at = (list, i) => list[Math.max(0, Math.min(list.length - 1, i | 0))];
const key = (list, k) => (list.some((o) => o[0] === k) ? k : list[0][0]);

export const randomName = (sex, n) => NAMES[sex & 1][((n >>> 0) * 2654435761 >>> 8) % 12];

// Choix du joueur -> fiche propre (bornes, clés connues, nom nettoyé : 16 signes, lettres / espaces / tirets / apostrophes).
export function cleanHero(h, salt = 0) {
  h = h || {};
  const sex = h.sex & 1, name = String(h.name || '').replace(/[^\p{L}\p{N} '’-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16).trim();
  const hair = key(HERO_OPTS.hair, h.hair);
  return { name: name || randomName(sex, salt), sex, skin: Math.max(0, Math.min(5, h.skin | 0)), hair, hairCol: Math.max(0, Math.min(8, h.hairCol | 0)), beard: sex ? 'none' : key(HERO_OPTS.beard, h.beard) };
}

// Fiche -> champs ext du héros (lus par npc_look : look.skin / hair / hc / beard ; ext.sex décide du corps).
export function heroExt(h) {
  const c = cleanHero(h);
  return { name: c.name, sex: c.sex, status: 'vagabond', look: { skin: at(HERO_OPTS.skin, c.skin), hair: c.hair, hc: at(HERO_OPTS.hairCol, c.hairCol), beard: c.beard } };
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
  for (const t of SETTLEMENTS) { const d = Math.hypot(t.x - x, t.y - y) - t.r; if (t.r > 0 && d < (t.zone > 1 ? 30 : 4)) return 0; if (t.r > 0 && d < 20) edge = 1; } // jamais aux abords d'un bourg des zones 2 à 4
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
    if (k > 1) return { x, y, kind: k };
    if (k && !soft) soft = { x, y, kind: 1 };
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
export function startLife(s, hero, salt = 0) {
  const sp = pickStart(s, salt), fiche = heroExt(cleanHero(hero, s.seed + salt));
  const p = dispatchIntent(s, { type: 'spawn', npc: { gridX: sp.x, gridY: sp.y, faction: 0, bitFlags: FL.PLAYER, copper: 5, zone: 1 } });
  generateUniqueNpcProfile(s, p); // classe et attributs tirés par la graine : le talent est là, pas encore le métier
  const n = getNpc(s, p, N), hp = Math.max(MATH_CAPS.HP_HUMAN[0], n.maxHp - (n.level - 1) * 6);
  setNpc(s, p, { level: 1, maxHp: hp, hp, bodyFat: 88, bodyFitness: 104, hunger: 96, esteem: 20 }); // maigre, le ventre déjà creux, inconnu de tous
  const e = s.ext[p];
  Object.assign(e, fiche, { age: 22, kit: 2, spells: {}, inv: { ...VAGRANT_KIT }, gear: { weapon: 'dagger_bronze', armor: null, off: null, head: null }, belt: ['bread', 'bandage'] });
  if (p < 0) return p; // monde plein
  if (!s.structures.some((m) => m.seed)) s.structures.push({ uid: nextItemUid(s), kind: 'marker', x: sp.x, y: sp.y, seed: 1, broken: true }); // pas de coffre ni de butin de départ (interact.seedStarterLoot)
  const t = nearestTown(sp.x, sp.y), where = sp.kind === 3 ? 'aux portes d\'un bourg' : sp.kind === 2 ? 'au bord d\'un chemin' : 'en pleine campagne';
  s.settings.hint = `Vous vous éveillez ${where}, sans toit ni sou.` + (t ? ` ${t.name} est ${t.dir}.` : '');
  s.start = sp;
  return p;
}
