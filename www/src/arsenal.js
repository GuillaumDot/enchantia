// www/src/arsenal.js — Qui porte quelle arme, quelle armure, quelle coiffe, et pourquoi (pur, 0 DOM/Three ; aléa = graine).
// Rien au hasard : le métier dit l'outil ou l'arme, le rang dit la qualité, le bourg dit le métal (fer s'il forge ou mine, acier à
// Rochefer qui a les deux, bronze ailleurs) et la façon de se battre de son pays : hallebardes et écus de la capitale, arbalètes du
// Fort Gardebrume, marteaux et écailles des mineurs de Rochefer, sabres et bocles des ports, arcs longs des forêts, foènes du marais.
// Les brigands se battent avec ce qu'ils ont pris : gourdins et fourches d'abord, fer volé ensuite. Le roi porte l'acier.
// kitOf (outfit.js) appelle armsKit ; la tenue est déduite à chaque chargement, jamais écrite (save.js) : tout ici doit rester
// une fonction de l'entityId, de la graine, du rang, du bourg et de l'unité.
import { WEAPON_MATRIX, ARMOR_MATRIX } from './data_gear.js';
import { hash2D } from './state.js';
import { SETTLEMENTS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { MJ_TOOL } from './mine_jobs.js';

const TOWNS = new Map(SETTLEMENTS.map((t) => [t.id, t])), SITE = new Map(SITES.map((t) => [t.key, t]));
const ORDER = ['steel', 'iron', 'bronze', 'wood', 'silver', 'starsteel'];
// Clé qui existe : la matière voulue, sinon la plus proche qu'on sait faire pour cette forme (une hallebarde n'est jamais de bronze).
export function gearKey(base, mat) {
  const M = WEAPON_MATRIX[base + '_' + mat] ? WEAPON_MATRIX : ARMOR_MATRIX; if (M[base + '_' + mat]) return base + '_' + mat;
  const from = Math.max(0, ORDER.indexOf(mat));
  for (let d = 1; d < ORDER.length; d++) for (const j of [from + d, from - d]) { const k = base + '_' + ORDER[j]; if (j >= 0 && j < ORDER.length && (WEAPON_MATRIX[k] || ARMOR_MATRIX[k])) return k; }
  return null;
}
// Forge du lieu : 0 sans forge (bronze, bois), 1 forge ou mine (fer), 2 forge et mine (acier pour qui a du rang).
export function forgeOf(town) {
  const t = TOWNS.get(town); if (!t) return 0;
  const smith = (t.lots || []).some((l) => l.loc === 'smithy') || (t.shops || []).includes('smithy') || (t.locs || []).includes('smithy'), mine = !!(t.spots && t.spots.mine);
  return smith && mine ? 2 : smith || mine ? 1 : 0;
}
// Façon de se battre d'un pays (clé du bourg) : garde [recrue, vétéran, chef], chasse, gens du peuple.
// Une entrée de garde = [arme, main gauche, armure, coiffe] ; « * » = métal du lieu.
const P = (guard, hunt, folk, cold = 0) => ({ guard, hunt, folk, cold });
const CULTURE = {
  brumeval: P([[['spear', 'shield', 'gambeson', 'cap'], ['spear', 'shield', 'gambeson', 'kettle']], [['halberd', null, 'mail', 'kettle'], ['spear', 'kite', 'mail', 'nasal'], ['crossbow', null, 'gambeson', 'kettle']], [['longsword', 'kite', 'brigandine', 'bascinet']]], ['bow'], ['knife', 'staff']),
  gardebrume: P([[['crossbow', null, 'gambeson', 'kettle'], ['bill', null, 'gambeson', 'cap']], [['crossbow', null, 'brigandine', 'kettle'], ['halberd', null, 'mail', 'kettle'], ['spear', 'kite', 'mail', 'nasal']], [['longsword', 'kite', 'mail', 'bascinet']]], ['crossbow'], ['knife', 'bill'], 1),
  rochefer: P([[['axe', 'shield', 'gambeson', 'skullcap'], ['warhammer', 'shield', 'leather', 'skullcap']], [['warhammer', 'shield', 'scale', 'nasal'], ['warpick', 'shield', 'scale', 'nasal'], ['greataxe', null, 'mail', 'nasal']], [['greataxe', null, 'scale', 'bascinet']]], ['crossbow'], ['knife', 'warpick'], 2),
  saules: P([[['spear', 'buckler', 'gambeson', 'cap'], ['sabre', 'buckler', 'leather', 'cap']], [['sabre', 'buckler', 'leather', 'coif'], ['spear', 'shield', 'mail', 'nasal']], [['sabre', 'buckler', 'brigandine', 'coif']]], ['bow'], ['knife', 'trident']),
  havre: P([[['spear', 'buckler', 'gambeson', 'cap'], ['trident', null, 'gambeson', 'cap']], [['sabre', 'buckler', 'mail', 'coif'], ['halberd', null, 'mail', 'kettle']], [['sabre', 'kite', 'brigandine', 'coif']]], ['bow', 'javelin'], ['knife', 'trident'], 1),
  sylve: P([[['spear', 'shield', 'leather', 'hood'], ['longbow', null, 'leather', 'hood']], [['axe', 'shield', 'leather', 'cap'], ['longbow', null, 'mail', 'cap']], [['sword', 'shield', 'mail', 'nasal']]], ['longbow'], ['knife', 'staff'], 1),
  basalte: P([[['spear', 'kite', 'gambeson', 'kettle'], ['crossbow', null, 'gambeson', 'kettle']], [['halberd', null, 'mail', 'kettle'], ['crossbow', null, 'brigandine', 'kettle'], ['warhammer', 'kite', 'mail', 'nasal']], [['greataxe', null, 'brigandine', 'bascinet']]], ['crossbow'], ['knife', 'warpick'], 1), // la garnison du Grand Pont
  tourbe: P([[['trident', null, 'gambeson', 'cap'], ['spear', null, 'hide', 'cap']], [['spear', 'shield', 'leather', 'cap']], [['spear', 'shield', 'mail', 'nasal']]], ['javelin', 'bow'], ['knife', 'trident'], 1)
};
const SAME = { moulin: 'brumeval', cendres: 'brumeval', carrefour: 'brumeval', ruchers: 'sylve', croix: 'sylve', boisjoli: 'sylve', etancons: 'rochefer' };
const cultOf = (town) => { const t = TOWNS.get(town), k = t && t.key; return CULTURE[k] || CULTURE[SAME[k]] || CULTURE.brumeval; };
const pick = (a, h) => a[h % a.length];

// Tenue et sac de métier d'un PNJ : { weapon, armor, off?, head?, inv, tool? }. n = PNJ (getNpc), e = ext, role = npcRole.
export function armsKit(s, i, n, e, role, lvl) {
  const h = hash2D(n.entityId, 0x0F17, s.seed) >>> 0, h2 = hash2D(n.entityId, 0x0A75, s.seed) >>> 0, F = forgeOf(e.town), C = cultOf(e.town);
  const m = F ? 'iron' : 'bronze', good = F >= 2 && lvl >= 9 ? 'steel' : m, vet = lvl >= 9, K = (b, mt = m) => gearKey(b, mt);
  const k = { weapon: 'fists', armor: null, inv: {} };
  const wear = (t, mt) => { if (!t) return; k.weapon = K(t[0], mt) || 'fists'; if (t[1]) k.off = K(t[1], t[1] === 'pavise' ? 'wood' : mt === 'steel' ? 'steel' : 'wood'); if (t[2]) k.armor = K(t[2], /^(gambeson|leather|hide)$/.test(t[2]) ? 'wood' : mt); if (t[3]) k.head = 'helm_' + t[3]; };
  if (role === 'guard') { // recrue, vétéran, chef d'unité ; la Garde royale (army.js, unité 0) porte l'acier du roi
    const royal = e.unit === 0, tier = lvl >= 12 ? 2 : vet ? 1 : 0, T = royal ? CULTURE.brumeval.guard : C.guard;
    wear(pick(T[tier], h), royal ? 'steel' : tier === 2 ? good : m);
    if (/^crossbow/.test(k.weapon)) k.inv.bolt = 10;
    if (/bow/.test(k.weapon) && !/cross/.test(k.weapon)) k.inv.arrow = 10;
    if (/bow/.test(k.weapon)) k.inv[K(tier ? 'sword' : 'axe')] = 1; else if (k.off && h2 % 4 === 0) { k.inv.bow_wood = 1; k.inv.arrow = 6; } // au corps à corps, l'archer tire une lame ; un piquier sur quatre a un arc au dos
  } else if (role === 'merc') { // rien d'assorti : chacun l'arme qu'il a gagnée, l'armure qu'il a pu payer (merc.js)
    k.weapon = pick(lvl >= 9 ? ['longsword_steel', 'greataxe_iron', 'halberd_iron', 'sword_steel', 'warhammer_iron'] : lvl >= 6 ? ['sword_iron', 'falchion_iron', 'axe_iron', 'spear_iron', 'mace_iron', 'bill_iron'] : ['spear_iron', 'axe_iron', 'seax_iron', 'falchion_iron'], h);
    k.armor = pick(lvl >= 9 ? ['mail_iron', 'brigandine_iron', 'scale_iron'] : lvl >= 6 ? ['mail_iron', 'gambeson_wood', 'brigandine_iron', 'leather_wood'] : ['gambeson_wood', 'leather_wood'], h2);
    if (!/^(longsword|greataxe|halberd|spear|bill|warhammer)/.test(k.weapon)) k.off = h2 & 4 ? 'buckler_wood' : 'shield_wood'; if (h2 % 3) k.head = pick(['helm_kettle', 'helm_nasal', 'helm_skullcap'], h2 >>> 4); k.inv.bandage = 1;
    if (h2 % 3 === 1) { k.inv.bow_wood = 1; k.inv.arrow = 8; } else if (h2 % 3 === 2 && !k.off) k.inv.seax_iron = 1; // de quoi changer d'arme (gear_sets.js)
  } else if (role === 'king') { k.weapon = 'longsword_steel'; k.armor = 'plate_steel'; } // le roi (crown.js)
  else if (role === 'prince') { k.weapon = K('sword', 'steel'); k.armor = K('mail', 'steel'); } // l'héritier s'exerce avec la Garde (royals.js)
  else if (role === 'consort' || role === 'dowager' || role === 'mayor') k.weapon = K('dagger', role === 'mayor' ? m : 'steel'); // la dague de qui a rang (royals.js, mayor.js)
  else if (role === 'scout' || role === 'hunter') { // l'arc du pays ; au froid, des peaux ; le couteau à dépecer du chasseur
    const b = pick(C.hunt, h2); k.weapon = K(b, b === 'longbow' || b === 'bow' ? 'wood' : m); k.armor = C.cold && role === 'hunter' ? 'hide_wood' : 'leather_wood';
    if (b === 'crossbow') k.inv.bolt = 8; else if (b !== 'javelin') k.inv.arrow = 8;
    k.inv[K(role === 'hunter' ? 'knife' : 'seax')] = 1; if (role !== 'hunter' && C.cold > 1) k.head = 'helm_fur';
  } else if (role === 'priest') { k.weapon = 'staff_wood'; k.inv.bandage = 2; } // bâton de marche, linge propre
  else if (role === 'scholar') { k.inv.paper = 2; k.inv.relic = 1; if (h2 % 3 === 0) k.weapon = 'staff_wood'; } // ses notes, la pierre qu'il étudie
  else if (role === 'smith') { k.weapon = F ? K('warhammer') : 'mace_bronze'; k.armor = 'leather_wood'; } // marteau et tablier de cuir
  else if (role === 'merchant') k.weapon = vet && F && TOWNS.get(e.town)?.kind === 'city' ? 'rapier_steel' : K(h2 & 1 ? 'knife' : 'dagger'); // le bourgeois de la cité porte la rapière
  else if (role === 'carter') { k.weapon = h & 1 ? 'whip_wood' : 'club_wood'; k.armor = 'gambeson_wood'; } // le fouet du roulier, le gourdin sous le siège (carter.js)
  else if (role === 'farmer' && e.mp) k.weapon = 'staff_wood'; // le cartographe : le bâton de qui arpente (mapper.js)
  else if (role === 'farmer') { // faucille aux champs, cognée au camp des bûcherons ; rien pour qui tient la maison, le moulin ou un atelier d'étoffe
    const st = e.site !== undefined ? SITE.get(e.site) : null, indoor = e.tx || e.house && e.wf && Math.round(e.wf[0]) === e.house[0] && Math.round(e.wf[1]) === e.house[1];
    k.tool = e.mj ? MJ_TOOL[e.mj] || '' : st ? (st.kind === 'lumber' || st.kind === 'hut' ? 'hatchet' : '') : indoor || !e.wf ? '' : 'sickle'; // au coron : le pic du piqueur, la hache du boiseur (mine_jobs.js)
    if (k.tool) k.inv[k.tool] = 1; else delete k.tool;
    const f = h2 % 6; if (!indoor && f < 3) k.weapon = f === 0 ? K('pitchfork') : f === 1 ? K(pick(C.folk, h2 >> 3)) : K('knife'); // fourche, outil du pays, couteau
  } else if (role === 'beggar') { if (h2 % 3) k.weapon = 'staff_wood'; } // le bâton du chemin
  else if (role === 'bandit') { // armes de rapine : gourdin et fourche d'abord, fer pris sur la route ensuite
    const lo = ['club_wood', 'staff_wood', 'pitchfork_bronze', 'knife_bronze', 'axe_bronze', 'spear_wood', 'francisca_bronze'], mid = ['falchion_iron', 'seax_iron', 'mace_iron', 'axe_iron', 'spear_iron', 'bill_iron'];
    const hi = ['falchion_iron', 'axe_iron', 'sword_iron', 'morningstar_iron', 'flail_iron', 'mace_iron', 'greataxe_iron'];
    k.weapon = pick(lvl >= 6 ? hi : lvl >= 4 ? mid : lo, h);
    k.armor = lvl >= 6 ? pick(['leather_wood', 'hide_wood', 'gambeson_wood', 'brigandine_iron', 'leather_wood'], h2) : h & 8 ? 'gambeson_wood' : null;
    if (lvl >= 4 && !/^(greataxe|spear|bill|staff|pitchfork)/.test(k.weapon) && h2 % 3 === 0) k.off = h2 & 8 ? 'buckler_wood' : 'shield_wood';
    if (lvl >= 6 && h2 % 3 === 1) k.head = 'helm_skullcap'; if (lvl >= 4 && h2 % 5 === 0) { k.inv.bow_wood = 1; k.inv.arrow = 5; }
  } else if (role === 'raider_bow') { const sl = lvl < 4 && h & 1; k.weapon = sl ? 'sling_wood' : 'bow_wood'; k.armor = lvl >= 6 ? 'leather_wood' : null; if (sl) k.inv.stone = 10; else k.inv.arrow = 6; k.inv[lvl >= 4 ? 'seax_iron' : 'knife_bronze'] = 1; }
  else if (role === 'cultist') k.weapon = h2 & 1 ? 'dagger_iron' : 'knife_bronze';
  else if (role === 'warlord') {
    const two = h2 & 1; k.weapon = lvl >= 11 ? (two ? 'greataxe_steel' : 'axe_steel') : two ? 'greataxe_iron' : 'axe_iron';
    k.armor = pick(['mail_iron', 'scale_iron', 'brigandine_iron'], h2 >> 2); if (!two) k.off = 'shield_wood'; k.head = pick(['helm_horned', 'helm_horned', 'helm_nasal', 'helm_bascinet'], h2 >> 5);
  }
  return k;
}
armsKit.cult = (town) => cultOf(town); // pour les tests et les autres fils : façon de se battre d'un bourg
