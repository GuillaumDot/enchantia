// www/src/npc_look.js — Apparence déterministe des PNJ (rôle, morphologie, tenue, coiffe, équipement, comportement visible).
// Pur rendu : ne lit que les champs NpcHotState + ext (classe, équipement). Même entityId -> même apparence (hash, jamais d'aléa).
import { armOf } from './arms.js';
import { garbLook } from './garb.js';
import { groomLook } from './groom.js';
import { wearLook } from './wear.js';
import { signLook } from './signs.js';
import { harmonyLook } from './harmony.js';
import { grimeOf } from './grime.js';
const FL = { PLAYER: 2, BEAST: 256, CIVIL: 512, HOSTILE: 4096 };
const CLS = ['warrior', 'ranger', 'mage', 'priest', 'smith', 'farmer', 'hunter', 'rogue'];

// Teintes de peau (pâle -> sombre), cheveux, tissus terreux façon Gothic / Kenshi (désaturés, usés).
const SKIN = [0xe3c0a0, 0xd2a27e, 0xb98660, 0x9a6a48, 0x7a4e32, 0x5a3824];
const HAIR = [0x1c140e, 0x3a2616, 0x5a3a20, 0x7a5a32, 0x9a7a4a, 0x2a2a2a, 0x6a2a14];
const GREY = [0x8a8580, 0xb0aca6];
// coupes selon le sexe, l'âge et la peau (cheveux crépus des peaux sombres) ; un vieux se dégarnit, un garçon n'est ni chauve ni noué
const CUTS = { m: ['short', 'short', 'crop', 'wild', 'curly', 'topknot', 'long', 'short', 'bald', 'crop'], dark: ['crop', 'curly', 'curly', 'short', 'bald', 'topknot', 'crop', 'wild'], elder: ['thin', 'thin', 'bald', 'short', 'thin', 'long', 'crop'], boy: ['short', 'crop', 'wild', 'curly', 'short'], f: ['long', 'bob', 'pony', 'bun', 'braid', 'long', 'curly', 'braid'], dame: ['bun', 'braid', 'bun', 'bob', 'long'] };
const EARTH = [0x5a4632, 0x6a5a40, 0x4a3a2a, 0x3e4a32, 0x4a5058, 0x6a4a3a, 0x7a6a50, 0x52463e, 0x3a3a46];
const DYE = [0x6a2a24, 0x2e3e5a, 0x3a5a3a, 0x6a5a2a, 0x4a2e4a, 0x7a4a24, 0x35555a, 0x5a2a36, 0x6a6248, 0x2e4034, 0x7a6a50, 0x44485c]; // garance, guède, gaude, lie-de-vin, laine écrue…
const TRIM = [0xb0a890, 0x9a7a3a, 0x5a1c1c, 0x24304a, 0x2a2420, 0x8a8468]; // galons
const LIVERY = [[0x6a1c1c, 0xb0a890], [0x24365a, 0x9a7a3a], [0x2e4a30, 0xb0a890], [0x5a4a1e, 0x1e1e22], [0x3a2a4a, 0x9a7a3a], [0x1e1e22, 0x6a1c1c]]; // livrée des gardes d'un même bourg : [champ, galon]
const HEM = { tunic: 0.65, robe: 0.03, tabard: 0.49, rags: 0.67, vest: 0.92, apron: 0.55 }; // bas de la surcouche (m, pose de repos) : place du galon d'ourlet
const DIRT = { beggar: 0.9, bandit: 0.7, raider_bow: 0.7, smith: 0.5, farmer: 0.45, hunter: 0.45, wanderer: 0.35, child: 0.35, warlord: 0.3, scout: 0.3, guard: 0.2, merc: 0.4 }; // crasse des habits (défaut 0,12)
const GEAR_TINT = { bronze: 0x9a6a38, iron: 0x7a7e84, steel: 0x9aa0a8, silver: 0xb8bcc4, starsteel: 0x8aa4c8 }; // métal de l'armure portée
const LEATHER = [0x4a3020, 0x3a2618, 0x5a3e26, 0x2e2018];
const IRON = 0x7a7e84, STEEL = 0x9aa0a8, RUST = 0x6a5040, GOLD = 0x9a7a3a;

function hs(a, b) { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; }
const pick = (arr, h) => arr[h % arr.length];

// Rôle visible (Kenshi : silhouettes lisibles par métier ; BG/Gothic : factions par couleurs et coiffes).
export function npcRole(npc, ext) {
  const f = npc.bitFlags | 0, fac = npc.faction | 0, lvl = npc.level | 0, cls = CLS[(ext && ext.cls) ?? (npc.primaryDisc | 0)] || 'warrior';
  if (f & FL.BEAST) return 'beast';
  if (fac === 0 || f & FL.PLAYER) return 'wanderer';
  if (((npc.ageLife ?? 3) & 7) < 3) return 'child';
  if (fac >= 2 || (f & FL.HOSTILE && !(ext && ext.asnOut))) return lvl >= 9 ? 'warlord' : cls === 'ranger' || cls === 'hunter' ? 'raider_bow' : cls === 'mage' || cls === 'priest' ? 'cultist' : 'bandit';
  if (ext && ext.job && ROLES[ext.job]) return ext.job; // métier fixé par le foyer (town_life : marchand d'étal, aubergiste)
  const h = hs(npc.entityId | 0, 77);
  return { warrior: 'guard', ranger: 'scout', mage: 'scholar', priest: 'priest', smith: 'smith', farmer: 'farmer', hunter: 'hunter', rogue: h & 1 ? 'merchant' : 'beggar' }[cls];
}

// Archétypes : coiffe, surcouche, armure (0 tissu, 1 matelassé/cuir, 2 maille, 3 plaques), dos, arme, outil, idle.
const ROLES = {
  wanderer: { head: ['none', 'hood'], over: 'vest', armor: 1, cloak: 1, back: 'pack', weapon: 'wpn_sword', idle: 'idle_breath' },
  child: { head: ['none', 'none', 'cap'], over: 'none', armor: 0, cloak: 0, back: 'none', weapon: null, idle: 'idle_breath' },
  guard: { head: ['kettle', 'nasal'], over: 'tabard', armor: 2, cloak: 0.4, back: 'none', weapon: 'wpn_spear', off: 'wpn_shield', idle: 'guard' },
  scout: { head: ['hood', 'hood', 'cap'], over: 'vest', armor: 1, cloak: 1, back: 'quiver', weapon: 'wpn_bow', idle: 'idle_breath' },
  scholar: { head: ['none', 'cowl', 'circlet'], over: 'robe', armor: 0, cloak: 0.3, back: 'satchel', tool: 'staff', idle: 'idle_breath' },
  priest: { head: ['hood', 'none'], over: 'robe', armor: 0, cloak: 0, back: 'none', tool: 'staff', idle: 'idle_breath' },
  smith: { head: ['none', 'skullcap'], over: 'apron', armor: 0, cloak: 0, back: 'none', tool: 'hammer', bare: 1, idle: 'forge_hammer' },
  farmer: { head: ['straw', 'none', 'cap'], over: 'none', armor: 0, cloak: 0, back: 'basket', tool: 'hoe', rolled: 1, idle: 'work_homemaker' },
  hunter: { head: ['fur', 'hood', 'none'], over: 'vest', armor: 1, cloak: 0.7, fur: 1, back: 'quiver', weapon: 'wpn_bow', idle: 'idle_breath' },
  merchant: { head: ['cap', 'straw', 'none'], over: 'vest', armor: 0, cloak: 0.3, back: 'bigpack', tool: 'lantern', idle: 'idle_breath' },
  carter: { head: ['cap', 'straw', 'hood'], over: 'vest', armor: 0, cloak: 0.5, back: 'none', tool: 'stick', rolled: 1, idle: 'idle_breath' },
  beggar: { head: ['none', 'hood'], over: 'rags', armor: 0, cloak: 0.6, back: 'bedroll', tool: 'stick', idle: 'idle_breath', dirt: 1 },
  bandit: { head: ['bandana', 'skullcap', 'none', 'hood'], over: 'rags', armor: 1, cloak: 0.3, back: 'none', weapon: 'wpn_axe', idle: 'guard', paint: 0.6, dirt: 1 },
  raider_bow: { head: ['hood', 'bandana'], over: 'rags', armor: 1, cloak: 0.5, back: 'quiver', weapon: 'wpn_bow', idle: 'idle_breath', paint: 0.5, dirt: 1 },
  cultist: { head: ['cowl'], over: 'robe', armor: 0, cloak: 0, back: 'none', tool: 'dagger', idle: 'idle_breath', paint: 1 },
  king: { head: ['circlet'], over: 'tabard', armor: 3, cloak: 1, fur: 1, back: 'none', weapon: 'wpn_sword', idle: 'guard' }, // le roi (crown.js) : cercle d'or, manteau fourré, plates d'acier
  merc: { head: ['kettle', 'nasal', 'skullcap', 'hood', 'none'], over: 'tabard', armor: 2, cloak: 0.6, back: 'bedroll', weapon: 'wpn_sword', off: 'wpn_shield', idle: 'guard' }, // mercenaire (merc.js) : la cotte de sa compagnie sur des pièces dépareillées, sa couche sur le dos
  mayor: { head: ['cap', 'none'], over: 'robe', armor: 0, cloak: 0.8, fur: 1, back: 'satchel', idle: 'idle_breath' }, // le maire (mayor.js) : robe et col fourré
  consort: { head: ['circlet'], over: 'robe', armor: 0, cloak: 1, fur: 1, back: 'none', idle: 'idle_breath' }, // la famille royale (royals.js)
  prince: { head: ['circlet', 'none'], over: 'tabard', armor: 2, cloak: 0.7, fur: 1, back: 'none', weapon: 'wpn_sword', idle: 'guard' },
  dowager: { head: ['circlet', 'cowl'], over: 'robe', armor: 0, cloak: 1, fur: 1, back: 'none', tool: 'staff', idle: 'idle_breath' },
  warlord: { head: ['horned', 'nasal'], over: 'tabard', armor: 3, cloak: 1, fur: 1, back: 'none', weapon: 'wpn_axe', off: 'wpn_shield', idle: 'guard', paint: 0.5 }
};
const ROYAL = new Set(['consort', 'prince', 'dowager']);
const ARMOR_TIER = { tunic: 0, robe: 0, gambeson: 1, leather: 1, padded: 1, mail: 2, chain: 2, scale: 2, plate: 3 };

export function deriveNpcLook(npc, ext, day = 0, s = null) { // day : jour du monde (pousse, groom.js) ; s : état du monde, pour le métier et l'unité (signs.js)
  const id = npc.entityId | 0, h = (k) => hs(id, k), role = npcRole(npc, ext), R = ROLES[role] || ROLES.wanderer;
  const kin = ext && ext.kin != null ? (ext.kin | 0) + 1 : id, hk = (k) => hs(kin, k); // enfant : peau et cheveux du parent (town_life)
  const old = ext && ext.age > 46, sex = role === 'warlord' ? 0 : deriveNpcLook.sexOf(npc, ext); // 1 = femme
  const fat = npc.bodyFat ?? 100, fit = npc.bodyFitness ?? 100, poor = R.dirt ? 1 : 0;
  const L = {
    role, sex, idle: R.idle, poor, fat, fit, old: old ? 1 : 0, // fat/fit/old : morphs des humains riggés (human_rig.js)
    build: { sh: (sex ? 0.88 : 1) * (0.92 + Math.min(fit, 200) / 1250), belly: Math.max(0, (fat - 110) / 120), hip: sex ? 1.12 : 1, thick: 0.9 + Math.min(fat + fit, 360) / 1800 },
    skin: pick(SKIN, hk(2)), eye: 0x1a1410,
    hair: { style: pick(CUTS[sex ? (old ? 'dame' : 'f') : role === 'child' ? 'boy' : old ? 'elder' : (hk(2) % SKIN.length) > 3 ? 'dark' : 'm'], h(3)), color: old ? pick(GREY, h(4)) : pick(HAIR, hk(4)) },
    beard: sex || role === 'child' ? 'none' : pick(['full', 'short', 'none', 'mustache', 'goatee', 'full'], h(5)),
    head: pick(R.head, h(6)),
    shirt: pick(EARTH, h(7)), pants: pick(EARTH, h(8) + 3), boots: pick(LEATHER, h(9)), belt: pick(LEATHER, h(10) + 1),
    over: R.over, overCol: role === 'guard' || role === 'warlord' ? (role === 'guard' ? 0x6a1c1c : 0x1a1a1e) : role === 'king' || ROYAL.has(role) ? 0x1c2a5a : role === 'mayor' ? 0x3a2a4a : role === 'cultist' ? 0x2a1a2e : role === 'priest' ? 0xb0a890 : pick(DYE, h(11)),
    armor: R.armor, metal: role === 'warlord' || role === 'king' ? STEEL : poor ? RUST : IRON, trim: role === 'warlord' || role === 'priest' || role === 'king' || ROYAL.has(role) || role === 'mayor' ? GOLD : 0,
    cloak: (h(12) % 100) / 100 < R.cloak ? (R.fur ? 0x4a3a2c : pick([0x3a3430, 0x2e3a2e, 0x4a3426, 0x2a2e3a, 0x5a2a22], h(13))) : 0, fur: R.fur ? 1 : 0,
    back: R.back, weapon: R.weapon || null, off: R.off || null, tool: R.tool || null,
    bare: R.bare ? 1 : 0, rolled: R.rolled || (h(14) & 3) === 0 ? 1 : 0, gloves: R.armor >= 2 || role === 'hunter' ? 1 : 0,
    paint: R.paint && (h(15) % 100) / 100 < R.paint ? pick([0x6a1010, 0x101010, 0x2a3a6a], h(16)) : 0,
    scar: (h(17) & 7) === 0 || role === 'warlord' ? 1 : 0, height: 0.96 + (h(18) % 9) / 100 - (sex ? 0.04 : 0)
  };
  const g = ext && ext.gear, me = npc.bitFlags & FL.PLAYER && g; // joueur : l'équipement (inventory.js) décide seul de la silhouette
  if (me) { L.weapon = L.tool = null; L.off = String(g.off || '').startsWith('shield') ? 'wpn_shield' : null; L.head = g.head ? String(g.head).slice(5) : 'none'; L.armor = 0; L.gloves = 0; }
  const k = ext && ext.look; // héros créé par le joueur (hero_start.js) : teint et pilosité choisis ; sans armure il porte ses hardes et son baluchon
  if (k) { L.skin = k.skin; L.hair = { style: k.hair, color: k.hc }; L.beard = k.beard; L.old = 0; if (k.tall >= 0) L.height = 0.96 + k.tall * 0.04 - (sex ? 0.04 : 0); if (me && !g.armor) { L.over = 'rags'; L.overCol = 0x5a4c3a; L.back = 'bedroll'; L.cloak = 0; L.poor = 1; } }
  if (L.head === 'bandana' || L.head === 'cowl' || L.head === 'hood') L.headCol = L.head === 'cowl' ? L.overCol : L.cloak || pick(DYE, h(19));
  if (g && g.weapon && role !== 'child' && !R.tool) { const a = armOf(g.weapon); if (a && a.look) { L.weapon = a.look; if (a.fam === 'bow' || a.fam === 'xbow') L.back = 'quiver'; } } // modèle de repli : arms.js
  if (L.weapon && !L.weapon.startsWith('wpn_')) { L.tool = L.weapon; L.weapon = null; } // dague, masse, marteau, bâton, fouet : pièce hm_tool_*
  if (L.weapon === 'wpn_bow' || L.weapon === 'wpn_spear') L.off = null;
  if (g && g.armor && (me || role === 'wanderer' || role === 'guard' || role === 'bandit')) { const [b, m] = String(g.armor).split('_'), t = (armOf(g.armor) || {}).look ?? ARMOR_TIER[b]; if (t !== undefined) { if (t >= L.armor || me) L.armK = b; L.armor = Math.max(L.armor, t); L.gloves = L.gloves || +(t >= 2); if (t >= 2 && GEAR_TINT[m]) L.metal = GEAR_TINT[m]; } }
  if (role === 'child') { L.build.sh *= 0.9; L.weapon = L.off = L.tool = null; L.beard = 'none'; }
  // Étoffes (gfx_cloth.js) : livrée du bourg, galon, motif de la surcouche (1 rayures, 2 carreaux, 3 mi-parti, 4 + ourlet/2 galon d'ourlet, 5 pièces) et de la chemise, crasse, graine
  if (role === 'guard') { const lv = LIVERY[hs(ext && ext.town != null ? +ext.town || 0 : id, 21) % LIVERY.length]; L.overCol = lv[0]; L.trim = lv[1]; } else if (!L.trim) L.trim = pick(TRIM, h(22));
  const hem = 4 + (HEM[L.over] ?? 0.6) / 2, v = h(23) % 10, robed = L.over === 'robe';
  L.pat = role === 'guard' ? (v < 5 ? 3 : hem) : L.poor ? (v < 7 ? 5 : 0) : robed ? hem : role === 'merchant' ? [1, 2, hem][v % 3] : role === 'farmer' || role === 'child' ? (v < 2 ? 2 : 0) : v < 3 ? hem : v < 4 ? 1 : 0;
  L.pat1 = (role === 'farmer' || role === 'merchant' || role === 'wanderer' || role === 'smith') && h(24) % 5 === 0 ? 1 + ((h(24) >> 4) & 1) : 0;
  L.dirt = L.poor ? Math.max(0.6, DIRT[role] ?? 0) : DIRT[role] ?? 0.12; L.seed = h(25) % 997;
  const gm = grimeOf(npc, ext, day); if (gm >= 0) L.dirt = Math.round(gm * 10) / 10; // le héros (et qui s'est lavé avec lui) : la crasse des jours sans eau (grime.js)
  groomLook(L, npc, ext, day); // cheveux et barbe qui repoussent depuis le dernier passage de lame
  garbLook(L, npc, ext); // variété des étoffes et coiffes selon le pays, la richesse et le rang ; l'équipement porté se voit (garb.js)
  signLook(L, npc, ext, s); // ce que l'habit dit : métier, bannière, grade, richesse, réputation (signs.js -> gfx_signs.js)
  wearLook(L); // couches sans conflit : l'armure, puis ce qui peut aller dessus ; le corps rentre sous l'étoffe
  return harmonyLook(L, npc, ext); // accord des couleurs : une couleur forte, des neutres étagés, un seul cuir, l'ensemble du corps ou de la bande
}

// Sexe (1 = femme) : fixé par le foyer (ext.sex, town_life / family) sinon tiré de l'entityId. Utilisé aussi pour les prénoms.
deriveNpcLook.sexOf = (npc, ext) => ext && ext.sex != null ? ext.sex & 1 : hs(npc.entityId | 0, 1) % 100 < 42 ? 1 : 0;
