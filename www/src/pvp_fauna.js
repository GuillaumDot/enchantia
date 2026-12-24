// www/src/pvp_fauna.js — Qui vit sur l'île PvP (pur, données et lieux, rien n'est écrit) : 60 à 80 têtes en tout, apex compris, en trois camps
// ennemis ; du rivage au centre elles sont plus rares et plus fortes. Aucun humain. Chaque groupe a son gîte, tiré de la graine et jamais sauvé.
//   PVP_KINDS   espèces, rang FIGÉ (il est sauvé dans s.w.zn.p) : ajouter à la fin. Une clé de fauna.js suffit : l'esprit y a déjà sa place, et
//               entre dans les anneaux le jour où fauna.js le décrit (kindOk) ; d'ici là, sa doublure du tableau RINGS
//   pvpSheet(k) -> { k, camp, v, hp [petit, adulte], lvl, birth, litter, loot, old (espèce d'avant fauna.js : pas d'ext.kind), day (ses heures, npc_routine) }
//   pvpPlan(seed, rings) -> { slots: [5 × [{ k (rang), min, max, n, x, y }]], posts: [{ x, y }] } : les groupes de chaque anneau, leur nombre au
//               premier jour, leur gîte ; posts 1 à 3 : devant chaque débouché du pont, hors de sa brume ; 4 à 6 : les trois entrées de la citadelle
//   pvpHead(k, z, hp, rank) -> champs de l'état chaud d'une tête ; pvpHead.force : ce qu'elle pèse dans un combat
// Aucun gîte à moins de PVP.clear cases d'un débouché ni du parvis : la brume (STRAIT.FOG) plus le rayon où une bête chasse (11).
import { hash2D } from './state.js';
import { FAUNA } from './fauna.js';
import { BEAST_TRAITS } from './data_gear.js';
import { pvpOf } from './isles.js';
import { straitOf, STRAIT } from './strait.js';
import { zoneAt, sampleBiome } from './biome.js';
import { elev } from './land.js';

export const CAMP = Object.freeze({ BEAST: 0, DEAD: 1, MONSTER: 2 });
export const CAMP_NAME = Object.freeze(['Bêtes', 'Morts', 'Monstres']);
export const PVP = Object.freeze({ cap: 80, clear: STRAIT.FOG + 16, grow: 8, tier: 0.06, elder: 1.4 }); // têtes au plus ; écart aux débouchés ; jours pour grandir ; PV de plus par anneau ; l'aîné d'un groupe des anneaux 4 et 5
export const PVP_KINDS = Object.freeze(['wolf', 'boar', 'bear', 'rat', 'lynx', 'aurochs', 'ghoul', 'basilisk', 'troll', 'golem', 'spirit', 'vampire']);
const F = Object.freeze, CAMPS = { ghoul: 1, spirit: 1, vampire: 1, basilisk: 2, troll: 2, golem: 2 }; // les autres : des bêtes
const BASE = { wolf: { v: 0, hp: [45, 100], lvl: 5, birth: 3, litter: [1, 2] }, boar: { v: 1, hp: [50, 130], lvl: 5, birth: 3, litter: [1, 2] }, bear: { v: 2, hp: [80, 220], lvl: 9, birth: 7, litter: [1, 1] } }; // les espèces d'avant fauna.js
// [espèce (ou la première connue), têtes au moins, au plus] ; les deux premiers groupes tiennent le pôle Mobs et le pôle Loot de l'anneau
const RINGS = F([
  [['rat'], 4, 5, ['boar'], 3, 4, ['wolf'], 4, 4, ['rat'], 4, 5, ['ghoul'], 3, 4, ['basilisk'], 1, 1], // le Rivage des Brumes : la vermine et ceux qui en vivent
  [['wolf'], 4, 5, ['ghoul'], 3, 4, ['aurochs'], 4, 5, ['boar'], 3, 3, ['basilisk'], 2, 2],
  [['bear'], 2, 2, ['ghoul'], 2, 3, ['troll'], 2, 2, ['wolf'], 3, 4, ['spirit', 'ghoul'], 2, 3, ['lynx'], 1, 1],
  [['troll'], 2, 2, ['spirit', 'vampire'], 2, 2, ['bear'], 2, 2, ['golem'], 1, 1], // Golems, Esprits, Vampires : sans fiche d'esprit, deux vampires (la goule est du Rivage et des Marches)
  [['golem'], 2, 2, ['vampire'], 2, 3, ['bear'], 1, 1, ['troll'], 1, 1]]);
const kindOk = (k) => !!(BASE[k] || FAUNA[k]), SHEET = {};

export function pvpSheet(q) {
  const k = typeof q === 'number' ? PVP_KINDS[q] : q; let o = SHEET[k]; if (o) return o; if (!kindOk(k)) return null;
  const S = BASE[k] || FAUNA[k], T = BASE[k] ? BEAST_TRAITS[k] : S.tr;
  return (SHEET[k] = F({ k, camp: CAMPS[k] | 0, v: S.v, hp: S.hp, lvl: S.lvl, birth: S.birth, litter: S.litter, loot: T.loot.filter((g) => g !== 'meat'), old: !!BASE[k], day: S.day || ['wolf', 'boar', 'bear', 'stag'][S.v & 3] }));
}

// Une tête de l'espèce k (rang) dans l'anneau z : hp en % (1 à 100), petit si négatif (jour de sa naissance) ; rank 0 : l'aîné.
export function pvpHead(k, z, hp, rank = 1) {
  const S = pvpSheet(k), cub = hp < 0, old = !cub && !rank && z >= 4, max = Math.round(S.hp[cub ? 0 : 1] * (1 + PVP.tier * z) * (old ? PVP.elder : 1));
  return { faction: 3, bitFlags: 256, beastVar: S.v, stage: cub ? 0 : old ? 2 : 1, maxHp: max, hp: cub ? max : Math.max(1, Math.round(max * hp / 100)), level: cub ? 1 : S.lvl + z + (old ? 2 : 0) };
}
pvpHead.force = (k, z, hp, rank) => { const h = pvpHead(k, z, hp, rank); return (h.level + 4) * h.hp / 100; };

const TAU = Math.PI * 2, B = {}, PLANS = new Map(), D = [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]];
const dry = (seed, x, y) => D.every(([a, b]) => { const g = elev.at(seed, x + a, y + b); return g.e >= 0.21 && !g.rv; }); // le gîte et ses abords au sec
function build(seed, rings) {
  const P = pvpOf(seed), S = straitOf(seed), all = [], c = S.cit, H = (a, b) => hash2D(a, b, seed ^ 0x3f9a7) >>> 0;
  const clear = (x, y) => S.mouths.every((m) => Math.hypot(x - m.x, y - m.y) >= PVP.clear) && Math.hypot(x - S.plaza.x, y - S.plaza.y) >= PVP.clear + 6;
  const at = (z, j, k) => { // le gîte du groupe j : près de son pôle, sinon au large des autres, dans un pays que l'espèce habite
    const o = rings && j < 2 && !(z === 5 && j) ? rings[z - 1].poles[1 - j] : null, bio = FAUNA[k] && FAUNA[k].bio; let best = null, bs = -1, n = 0;
    for (let t = 0; t < 160 && n < 10; t++) {
      const h = H(z * 64 + j, t), a = (h & 1023) / 1024 * TAU, u = ((h >>> 10) & 255) / 256, near = o && t < 80, d = near ? 5 + u * 26 : Math.max(0.15, 5.65 - z - u) * P.ring; // anneau z : coordonnée de bord 5,5 - z à 6,5 - z (isles.ringOf)
      const x = Math.round((near ? o.x : P.cx) + Math.cos(a) * d), y = Math.round((near ? o.y : P.cy) + Math.sin(a) * d);
      if (Math.hypot(x - c.x, y - c.y) < c.r + 7 || !clear(x, y) || zoneAt(seed, x, y) !== z || !zoneAt.pvp(seed, x, y) || !dry(seed, x, y)) continue;
      let far = 60; for (const q of all) far = Math.min(far, Math.hypot(q.x - x, q.y - y)); n++;
      const v = far + (near ? 30 : 0) + (bio && bio.includes(sampleBiome(seed, x, y, B).b) ? 14 : 0) + (h >>> 28); if (v > bs) { bs = v; best = { x, y }; }
    }
    if (!best) best = { x: Math.round(P.cx + Math.cos(j) * Math.max(24, (5.15 - z) * P.ring)), y: Math.round(P.cy + Math.sin(j) * Math.max(24, (5.15 - z) * P.ring)) }; // anneau noyé (jamais vu) : le milieu de l'anneau
    all.push(best); return best;
  };
  const slots = RINGS.map((R, i) => { const out = []; for (let j = 0; j < R.length; j += 3) { const k = R[j].find(kindOk), n = R[j + 1] + H(i * 16 + j, 999) % (R[j + 2] - R[j + 1] + 1); out.push({ k: PVP_KINDS.indexOf(k), min: R[j + 1], max: R[j + 2], n, ...at(i + 1, j / 3, k) }); } return out; });
  const posts = S.mouths.map((m) => { // en vue du chemin, jamais dans la brume : de là, on voit qui sort
    let best = null; for (let d = PVP.clear + 2; d < 72 && !best; d += 3) for (const da of [0, 0.22, -0.22, 0.44, -0.44]) { const x = Math.round(m.x + Math.cos(m.a + da) * d), y = Math.round(m.y + Math.sin(m.a + da) * d); if (!best && clear(x, y) && dry(seed, x, y)) best = { x, y }; }
    return best || { x: slots[0][2].x, y: slots[0][2].y };
  });
  for (const g of [0, -1.95, 1.95]) posts.push({ x: Math.round(c.x + Math.cos(c.a + g) * (c.r + 7)), y: Math.round(c.y + Math.sin(c.a + g) * (c.r + 7)) });
  return { slots, posts };
}
export function pvpPlan(seed, rings = null) {
  const id = (seed >>> 0) + (rings ? 'g' : ''); let p = PLANS.get(id); if (p) return p;
  if (PLANS.size > 24) PLANS.clear(); PLANS.set(id, p = build(seed >>> 0, rings)); return p;
}
