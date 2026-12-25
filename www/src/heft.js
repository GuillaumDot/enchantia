// www/src/heft.js — Poids et force (pur, headless, 0 aléa) : la même balance pour le héros, les 500 habitants, les bêtes et les objets.
// Tout pèse : un objet (massOf, en kg), un sac (invKg), un corps (bodyKg), un être chargé (loadedKg = corps + ce qu'il porte, body.loadOf).
// Toute force se mérite : forceOf = le muscle du corps (physique.js : la forme se bâtit à l'effort du jour et fond à l'oisiveté)
// + le métier (la meilleure de Forge, Terre, Mêlée : disciplines.js) + les gestes de force déjà faits (pousser, tirer, porter lourd :
// ext.hf pour le héros et les siens ; pour un habitant sans mémoire propre, la part de son métier et de son rang). Un forgeron, un
// paysan, un vétéran sont forts ; un érudit, un enfant, un affamé ne le sont pas. Pousser = masse x adhérence du sol (gripOf) ;
// à plusieurs les forces s'ajoutent (effort). Lu par : movables.js (pousser, tirer), haul.js (les habitants jugent s'ils peuvent),
// et prévu pour l'escalade (une branche cède sous loadedKg) et les rouliers (charrette embourbée : effort à plusieurs, roues dans la boue).
import { MATH_CAPS } from './data_world.js';
import { getNpc, setNpc } from './state.js';
import { getPhysique } from './ecology.js';
import { discLevel, D } from './disciplines.js';
import { addEffort } from './physique.js';
import { illOf, BODY } from './body.js';
import { itemInfo } from './inventory.js';
import { FAUNA, FAUNA_KINDS } from './fauna.js';

const FL = MATH_CAPS.FLAGS, N = {};
export const HEFT = Object.freeze({
  muscle: 0.4, craft: 0.12, train: 20, trainK: 0.5, // points de force : par point de carrure, par niveau de métier, plafond et pente des gestes de force
  lift: 0.9, team: 0.85, // kg soulevés à bras par point de force ; à plusieurs, chaque aide donne 85 % de sa force (on se gêne)
  easy: 4, hard: 14, // pas de simulation (100 ms) pour déplacer d'une case : objet léger, objet à la limite de ses forces
  mud: 0.15, up: 0.35, down: 0.12, bog: 0.6 // sol détrempé ; une marche à monter, à descendre ; roues prises dans la boue, le labour ou la neige
});
// Adhérence du sol par surface (grid.js) : herbe, terre, route, roche, eau, labour, filon, neige, plancher, dalles.
const GRIP = [0.6, 0.55, 0.45, 0.5, 9, 0.8, 0.5, 0.7, 0.35, 0.35];
// Objet : [nom, kg, ce qui le retient ('' = rien), roule (part de l'adhérence : roues 0,22, tronc 0,5)].
const ART = { f: 'la ', l: 'l\'', p: 'les ' }; // nom|f, nom|l, nom|p : « la caisse », « l'étal », « les chevaux de frise » (le : avec l'article)
const O = (fr, kg, fixed = '', roll = 1) => { const [n, a] = fr.split('|'); return Object.freeze({ fr: n, le: (ART[a] || 'le ') + n.toLowerCase(), kg, fixed, roll }); };
const THINGS = Object.freeze({
  prop_crate: O('Caisse|f', 28), prop_crate_02: O('Grande caisse|f', 65), prop_barrel: O('Tonneau', 95), prop_barrel_02: O('Gros tonneau', 150),
  prop_cart: O('Charrette à bras|f', 240, '', 0.22), prop_cart_02: O('Chariot', 320, '', 0.22), market_stall: O('Étal|l', 130), int_bench: O('Banc', 32),
  prop_lantern: O('Lanterne|f', 6), brazier_ruin: O('Vieux brasero', 55), prop_brazier: O('Brasero', 60), prop_barricade: O('Chevaux de frise|p', 85), prop_dummy: O('Mannequin', 60, 'planté'), prop_target: O('Cible|f', 45, 'planté'),
  log_fallen_01: O('Tronc couché', 190, '', 0.5), int_alchemy_table: O('Table d\'alchimie|f', 48), forge_anvil: O('Enclume|l', 140), boat_row: O('Barque|f', 95),
  prop_loom: O('Métier à tisser', 160), prop_tailor: O('Table de coupe|f', 55), prop_dye_vat: O('Cuve de teinture|f', 400, 'maçonné'),
  boat_barque: O('Grande barque|f', 380), banner_z5: O('Bannière|f', 9), statue_broken: O('Statue brisée|f', 1300), pillar_broken: O('Fût de colonne', 900),
  chest: O('Coffre', 38), table: O('Table|f', 30), bed: O('Lit', 45), chair: O('Chaise|f', 7), rug: O('Tapis', 6), candelabra: O('Chandelier', 12),
  bookshelf: O('Bibliothèque|f', 60), cupboard: O('Buffet', 70), alchemy_table: O('Table d\'alchimie|f', 48),
  prop_well: O('Puits', 2500, 'maçonné'), shrine_z1: O('Oratoire', 900, 'maçonné'), archway_stone: O('Arche', 4000, 'maçonné'), watchtower_z2: O('Tour de guet', 9000, 'maçonné'),
  ruin_wall_01: O('Pan de mur', 3000, 'maçonné'), bldg_dock: O('Ponton', 2000, 'planté'), stilt_hut: O('Hutte', 1500, 'planté'), fence_wood: O('Clôture', 40, 'planté'),
  palisade_burnt: O('Palissade', 120, 'planté'), signpost: O('Poteau', 30, 'planté'), laundry_line: O('Corde à linge', 5, 'planté'), torch_wall: O('Torche', 3, 'scellé'),
  tombstone_01: O('Pierre tombale', 160, 'scellé'), stump_01: O('Souche', 200, 'enraciné'), dead_tree_swamp: O('Arbre mort', 600, 'enraciné'), tree_dead_02: O('Arbre mort', 600, 'enraciné'),
  woodpile: O('Tas de bois', 350, 'tas'), haystack: O('Meule', 420, 'tas'), rubble_pile: O('Gravats', 800, 'tas'), campfire_01: O('Foyer', 40, 'tas'),
  cave_entrance: O('Entrée de grotte', 9000, 'maçonné'), sewer_mouth: O('Bouche d\'égout|f', 1200, 'maçonné'), sewer_shut: O('Bouche d\'égout|f', 1600, 'maçonné'), mushroom_cluster_01: O('Champignons', 1, 'enraciné')
});
const UNKNOWN = O('Objet', 0, 'maçonné'), ORE = O('Filon', 5000, 'enraciné');
const WHY = Object.freeze({ maçonné: 'C\'est maçonné : rien ne le bougera.', planté: 'C\'est planté en terre.', scellé: 'C\'est scellé.', enraciné: 'Ça tient par les racines.', tas: 'Un tas ne se pousse pas : il se charge.' });
// Bêtes : [force, kg] adultes (un petit : 40 %). Le cheval de trait tire, le wyrm déplace ce qu'il veut.
const BEAST = { wolf: [30, 45], boar: [45, 90], bear: [110, 300], stag: [50, 170], chicken: [1, 2], goat: [18, 45], sheep: [16, 60], pig: [30, 110], cow: [90, 550], horse: [140, 650], wyrm: [600, 4000],
  fox: [4, 7], lynx: [16, 22], chamois: [14, 40], roe: [10, 25], ghoul: [45, 45], ...Object.fromEntries(FAUNA_KINDS.filter((k) => FAUNA[k].look).map((k) => [k, FAUNA[k].kg])) }; // faune (fauna.js) : la goule, sèche et nerveuse, a la force d'un homme
const WILD = ['wolf', 'boar', 'bear', 'stag'], AGE = [0.1, 0.35, 0.7, 1, 0.8], GROWN = [0.25, 0.45, 0.8, 1, 0.95];
const JOB_T = [6, 4, 0, 1, 10, 8, 5, 3]; // gestes de force que donne un métier : guerrier, rôdeur, mage, prêtre, forgeron, paysan, chasseur, roublard
export const FORCE_FR = Object.freeze([[78, 'Colosse'], [60, 'Fort'], [45, 'Solide'], [30, 'Ordinaire'], [18, 'Faible'], [0, 'Frêle']]);
const kindOf = (n, e) => (e && e.boss ? 'wyrm' : (e && e.kind) || WILD[n.beastVar & 3]);

// Fiche d'un objet par sa clé de modèle ou de module : { fr, le, kg, fixed, roll }. fixed non vide = inamovible (et pourquoi : WHY).
export function objInfo(k) { return THINGS[k] || (/^ore_/.test(k) ? ORE : UNKNOWN); }
objInfo.why = (o) => WHY[o.fixed] || '';
// Masse en kg : d'un objet du monde (clé de modèle), ou de n exemplaires d'un objet de sac (inventory.itemInfo).
export function massOf(k, n = 1) { const o = THINGS[k]; return o ? o.kg * n : (itemInfo(k).grams | 0) * n / 1000; }
// Ce que pèse un contenu { clé: quantité } (coffre, charrette, tas) ; le cuivre pèse 4 g la pièce (money.js).
export function invKg(inv) { let g = 0; for (const k in inv || {}) g += k === 'copper' ? inv[k] * 4 : (itemInfo(k).grams | 0) * inv[k]; return Math.round(g / 100) / 10; }

// Le corps seul, en kg : la graisse et le muscle pèsent, un enfant pèse la moitié d'un adulte, une bête son espèce.
export function bodyKg(n, e) {
  if (n.bitFlags & FL.BEAST) return Math.round((BEAST[kindOf(n, e)] || BEAST.wolf)[1] * (e && e.cub != null ? 0.4 : 1));
  return Math.round((38 + (n.bodyFat | 0) * 0.2 + (n.bodyFitness | 0) * 0.14) * GROWN[Math.min(4, n.ageLife & 7)]);
}
// L'être i tel qu'il pèse sur une branche, une glace mince ou un pont de singe : son corps + tout ce qu'il porte (kg, au dixième).
export function loadedKg(s, i) { const n = getNpc(s, i, N); return Math.round((bodyKg(n, s.ext[i]) + (n.carryGrams | 0) / 1000) * 10) / 10; }

// Gestes de force acquis (0..HEFT.train points) : vécus (ext.hf, héros et recrues) ou tirés du métier et du rang (les autres).
export function trainOf(s, i) {
  const e = s.ext[i], n = getNpc(s, i, N);
  if (e && e.hf !== undefined) return Math.min(HEFT.train, Math.floor(Math.sqrt(e.hf) * HEFT.trainK));
  return Math.min(HEFT.train, Math.floor(JOB_T[((e && e.cls) ?? n.primaryDisc) & 7] + (n.level | 0) * 0.6));
}

// La force de l'être i, en points (1 point = 1 kg de poussée tenue) : muscle + métier + gestes de force, puis ce que le corps permet
// aujourd'hui (âge, bras perdu, épuisement, faim, maladie). ~15 un enfant, ~35 un vagabond, ~55 un paysan, ~70 un forgeron, 110 un ours.
export function forceOf(s, i) {
  const n = getNpc(s, i, N), e = s.ext[i], f = n.bitFlags;
  if (!(f & FL.ALIVE) || f & FL.DEAD) return 0;
  if (f & FL.BEAST) { const k = kindOf(n, e); if (k === 'horse' && e && e.lv) return 110 + e.lv * 15; return Math.round((BEAST[k] || BEAST.wolf)[0] * (e && e.cub != null ? 0.4 : 1)); } // cheval : son niveau (cart_make.js), rosse 125 … percheron 185
  const craft = Math.max(discLevel(s, i, D.FORGE), discLevel(s, i, D.TERRE), discLevel(s, i, D.MELEE));
  let v = getPhysique(n).strength * HEFT.muscle + craft * HEFT.craft + trainOf(s, i);
  v *= AGE[Math.min(4, n.ageLife & 7)];
  const arms = (n.injuryFlags & 1) + ((n.injuryFlags >> 1) & 1); if (arms) v *= arms > 1 ? 0.3 : 0.65; // un bras en moins, on pousse de l'épaule
  if (n.fatigue >= BODY.harm) v *= 0.6; else if (n.fatigue > BODY.bad) v *= 0.8;
  if (n.hunger >= BODY.harm) v *= 0.8; if (illOf(n).sev >= 4) v *= 0.8;
  return Math.max(1, Math.round(v));
}
export const forceWord = (f) => FORCE_FR.find((t) => f >= t[0])[1];
// Ce que l'être i pousse seul sur un sol d'adhérence mu (terre battue par défaut), et ce qu'il soulève à bras, en kg.
export const pushKg = (s, i, mu = 0.55) => Math.floor(forceOf(s, i) / mu);
export const liftKg = (s, i) => Math.round(forceOf(s, i) * HEFT.lift);

// Adhérence pour passer de la case v0 à la case v1 (valeurs de grille) : surface d'arrivée, boue, marche à monter ou à descendre.
// roll < 1 : l'objet roule (charrette, tronc) — sauf dans la boue, le labour et la neige, où les roues s'enfoncent.
// rise (facultatif) : dénivelé réel en mètres entre les deux cases (relief), à la place des paliers de la grille ; 1 m = une marche.
export function gripOf(v0, v1, roll = 1, rise) {
  const surf = v1 & 15, wet = ((v1 >> 7) & 7) >= 6 && (surf === 0 || surf === 1 || surf === 5), soft = wet || surf === 5 || surf === 7;
  let mu = GRIP[surf] ?? 0.55; if (wet) mu += HEFT.mud;
  if (roll < 1) mu *= soft ? HEFT.bog : roll;
  const dh = rise === undefined ? ((v1 >> 12) & 3) - ((v0 >> 12) & 3) : rise; if (dh > 0) mu += HEFT.up * dh; else if (dh < 0) mu = Math.max(0.1, mu + HEFT.down * dh);
  return Math.round(mu * 100) / 100;
}

// Peut-on déplacer kg sur un sol d'adhérence mu ? who = un être ou plusieurs (le premier mène, les autres aident à 85 %).
// { ok, need (points de force qu'il faut), have, ratio, ticks (pas de 100 ms par case), short (points qui manquent) }.
export function effort(s, who, kg, mu = 0.55) {
  const list = typeof who === 'number' ? [who] : who; let have = 0;
  for (let k = 0; k < list.length; k++) have += forceOf(s, list[k]) * (k ? HEFT.team : 1);
  have = Math.round(have);
  const need = Math.max(1, Math.round(kg * mu)), ratio = need / Math.max(1, have), ok = have >= need;
  return { ok, need, have, ratio, ticks: Math.round(HEFT.easy + (HEFT.hard - HEFT.easy) * Math.min(1, ratio) ** 2), short: ok ? 0 : need - have };
}

// L'effort laisse sa trace : fatigue, effort du jour (le muscle : physique.js) et gestes de force (héros et recrues : ext.hf).
// ratio = effort.ratio (0 = une plume, 1 = à la limite). Retourne la force gagnée (0 le plus souvent) ; événement force_up.
export function strain(s, i, ratio) {
  const n = getNpc(s, i, N), e = s.ext[i], r = Math.max(0, Math.min(1, ratio));
  if (!(n.bitFlags & FL.BEAST)) setNpc(s, i, { fatigue: Math.min(255, n.fatigue + (r > 0.75 ? 2 : r > 0.35 ? 1 : (s.tick + i) & 1)) });
  if (!e || !(i === s.playerIdx || e.follow) || n.bitFlags & FL.BEAST) return 0;
  const was = forceOf(s, i);
  if (e.hf === undefined) e.hf = Math.round((trainOf(s, i) / HEFT.trainK) ** 2); // ce que le métier avait déjà donné
  e.hf = Math.min(9999, e.hf + 1 + Math.round(3 * r)); addEffort(s, i, r > 0.5 ? 2 : 1);
  const up = forceOf(s, i) - was;
  if (up > 0) s.events.push({ t: 'force_up', idx: i, f: was + up, tick: s.tick });
  return Math.max(0, up);
}
