// www/src/spells.js — La magie, 1 : les huit sorts, qui peut les lancer et avec quoi (pur, 0 DOM/Three/aléa). Rare et crainte, à la manière de
// Gothic : on n'apprend pas un sort, on porte la pierre qui le tient. Une RUNE dure toute la vie, mais ne s'ouvre qu'à qui a prêté serment à
// son ordre et gravi le cercle qu'elle demande ; un PARCHEMIN s'ouvre à tout le monde, une fois. Trois ordres rivaux, un seul serment :
//   la Braise 'f' (érudits, maires savants)   la Source 'e' (prêtres, gens d'eau)   la Nuit 'n' (cénacle des ruines, sorciers cachés)
// Chaque sort sert autant dehors que dans la mêlée (spell_cast.js : au combat ; spell_out.js : dans le monde). Les PNJ mages suivent les mêmes
// règles : leur ordre et leur cercle viennent de ce qu'ils sont, rien de plus dans la sauvegarde. Les six cercles tracés (circle.js) restent les rites.
//   SPELLS[k] : fr, ord ('' : tous), rank (cercle 1 à 3), r (portée, cases), pow, fat (fatigue), tell (ce que le corps montre), does, out
//   spellsOf(s, i) -> [{ k, src: 'rune' | 'scroll' }]    circleOf(s, i) -> 0..3    orderOf(s, i) -> '' | 'f' | 'e' | 'n'    hiddenMage(s, i)
//   spellPower(s, i, k, held)    runeKey(k) 'rn_ice'    scrollKey(k) 'sc_ice'    spellInfo(clé) -> fiche du sac (inventory.itemInfo)
import { MATH_CAPS } from './data_world.js';
import { getNpc, hash2D } from './state.js';
import { D, discLevel, gateOpen } from './disciplines.js';
import { traitsOf } from './hero_traits.js';
import { npcRole } from './npc_look.js';

const FL = MATH_CAPS.FLAGS, N = {}, NONE = Object.freeze([]);
const S = (fr, ord, rank, r, pow, fat, elem, tell, does, out) => Object.freeze({ fr, ord, rank, r, pow, fat, elem, tell, does, out });
export const SPELLS = Object.freeze({
  spark: S('Braise', 'f', 1, 7, 25, 14, 'fire', 'Ses paumes rougeoient.', 'Un trait de feu. L\'herbe et l\'huile prennent, la pluie l\'étouffe.', 'allume un feu, une torche, l\'herbe sèche'),
  ice: S('Gel', 'e', 1, 6, 16, 12, 'frost', 'Du givre lui court sur les manches.', 'Transit et ralentit. Bien plus fort dans l\'eau ou sous la pluie.', 'fige l\'eau devant vous, éteint un feu'),
  glow: S('Lueur', '', 1, 4, 0, 8, 'light', 'Un point blanc naît entre ses doigts.', 'Éblouit tout un camp ; vous lisez les corps comme en plein jour.', 'une heure de clarté, sans torche'),
  gust: S('Bourrasque', '', 1, 4, 3, 12, 'storm', 'Ses manches claquent, sans un souffle de vent.', 'Repousse de deux pas : le vide, le feu, un mur font le reste.', 'souffle les torches, pousse ce qui roule'),
  sleep: S('Sommeil', 'e', 2, 6, 0, 18, 'frost', 'Sa voix descend, on dirait une berceuse.', 'Endort qui n\'a pas la tête solide. Un coup le réveille.', 'endort un garde, un chien'),
  bolt: S('Foudre', 'f', 3, 8, 42, 26, 'storm', 'Ses cheveux se dressent.', 'Le ciel répond. Cherche le fer et l\'eau.', 'met le feu où elle tombe, s\'entend à une lieue'),
  dead: S('Voix des morts', 'n', 1, 6, 0, 16, 'shadow', 'Ses yeux se vident, une autre voix monte.', 'Glace le sang. Un mort tout près, et la peur double.', 'un mort dit qui l\'a tué'),
  leech: S('Saignée', 'n', 2, 5, 20, 16, 'blood', 'Les veines de son cou noircissent.', 'Prend la vie d\'en face pour nourrir la vôtre.', 'boit la vie d\'une bête ou d\'un dormeur')
});
export const SPELL_KEYS = Object.freeze(Object.keys(SPELLS));
export const ORDERS = Object.freeze({ f: { fr: 'la Braise', de: 'de la Braise', foe: 'e' }, e: { fr: 'la Source', de: 'de la Source', foe: 'f' }, n: { fr: 'la Nuit', de: 'de la Nuit', foe: 'f' } });
export const CIRCLE_FR = Object.freeze(['profane', 'premier cercle', 'deuxième cercle', 'troisième cercle']);
// niveau de Cercle des PNJ pour chaque cercle ; sorcier caché : un adulte sur… ; niveau du héros au troisième ; force gagnée par niveau, par souffle retenu, souffles au plus ; prix (cuivres) d'une rune et d'un parchemin par cercle ; marque de la Nuit au plus
export const MAGE = Object.freeze({ npc: [8, 30, 60], hid: 40, third: 50, lvl: 0.01, hold: 0.6, most: 2, rune: [0, 60, 140, 320], scroll: [0, 14, 30, 70], mark: 9, dark: 0.06, rows: 3, tired: 225 });

const extOf = (s, i) => (s.ext && s.ext[i]) || null;
// Un sorcier caché : rien ne le dit, sauf ce qu'il fait quand il est acculé.
export function hiddenMage(s, i) {
  const n = getNpc(s, i, N); if (i === s.playerIdx || n.bitFlags & (FL.BEAST | FL.HOSTILE | FL.PLAYER) || n.faction !== 1 || (n.ageLife & 7) < 3) return false;
  return (hash2D(i, 0x5ec, s.seed) >>> 0) % MAGE.hid === 0;
}
export function orderOf(s, i) {
  const e = extOf(s, i); if (!e) return ''; if (i === s.playerIdx || e.ord) return e.ord || ''; const n = getNpc(s, i, N); if (n.bitFlags & FL.BEAST || (n.ageLife & 7) < 3) return '';
  const role = npcRole(n, e); if (role === 'cultist') return 'n'; if (n.bitFlags & FL.HOSTILE || n.faction >= 2) return ''; if (hiddenMage(s, i)) return 'n';
  if (role === 'priest') return discLevel(s, i, D.CERCLE) >= MAGE.npc[0] ? 'e' : ''; if (role !== 'scholar' && discLevel(s, i, D.CERCLE) < 40) return '';
  return traitsOf(s, i).temper.k === 'pious' ? 'e' : 'f';
}
export function circleOf(s, i) {
  const o = orderOf(s, i); if (!o) return 0; const l = discLevel(s, i, D.CERCLE);
  if (i === s.playerIdx) return 1 + (gateOpen(s, i, D.CERCLE, 0) ? 1 + (gateOpen(s, i, D.CERCLE, 1) && l >= MAGE.third ? 1 : 0) : 0);
  if (hiddenMage(s, i)) return Math.max(1, Math.min(2, 1 + ((hash2D(i, 0x5ed, s.seed) >>> 0) & 1))); return l >= MAGE.npc[2] ? 3 : l >= MAGE.npc[1] ? 2 : l >= MAGE.npc[0] ? 1 : 0;
}
// Un érudit sans cercle qui aime l'argent : ses parchemins ne tiennent pas toujours ce qu'ils promettent (mage_order.js).
export const charlatan = (s, i) => i !== s.playerIdx && !orderOf.real(s, i) && npcRole(getNpc(s, i, N), extOf(s, i) || {}) === 'scholar' && /^(sly|greedy|jovial)$/.test(traitsOf(s, i).temper.k);
orderOf.real = (s, i) => circleOf(s, i) > 0;

export const runeKey = (k) => 'rn_' + k, scrollKey = (k) => 'sc_' + k;
export const spellOfKey = (key) => (/^(rn|sc)_/.test(key) && SPELLS[key.slice(3)] ? key.slice(3) : '');
// La rune k s'ouvre-t-elle à i ? '' oui, 'order' pas la sienne, 'circle' trop haute pour lui.
export function runeWhy(s, i, k) { const o = orderOf(s, i), c = SPELLS[k]; return !o || (c.ord && c.ord !== o) ? 'order' : circleOf(s, i) < c.rank ? 'circle' : ''; }
// Ce que i peut lancer maintenant : ses runes d'abord, puis ses parchemins. Un PNJ mage porte celles de son ordre (deux ou trois), sans rien écrire.
export function spellsOf(s, i) {
  const e = extOf(s, i), inv = e && e.inv, me = i === s.playerIdx, L = []; if (!e) return NONE;
  const c = me ? 0 : circleOf(s, i), o = c ? orderOf(s, i) : ''; let q = 0;
  for (let j = SPELL_KEYS.length - 1; j >= 0; j--) { const k = SPELL_KEYS[j], sp = SPELLS[k]; // les plus hauts d'abord
    if (inv && inv['rn_' + k] > 0 ? !runeWhy(s, i, k) : c >= sp.rank && q < MAGE.rows && (sp.ord === o || (!sp.ord && (hash2D(i, j, s.seed) >>> 0) & 1))) { L.push({ k, src: 'rune' }); q++; } else if (inv && inv['sc_' + k] > 0) L.push({ k, src: 'scroll' }); }
  return L;
}
export const markOf = (s, i) => { const e = extOf(s, i); return (e && e.mrq) | 0; };
// Force d'un sort : le métier, le souffle retenu, le temps qu'il fait ; la Nuit paie mieux qui la sert depuis longtemps. Un parchemin vaut le geste d'un premier cercle.
export function spellPower(s, i, k, held = 0, src = 'rune') {
  const c = SPELLS[k], wet = s.weather === 2 || s.weather === 3; let v = src === 'scroll' ? 1 : 1 + discLevel(s, i, D.CERCLE) * MAGE.lvl; v *= 1 + Math.min(MAGE.most, held) * MAGE.hold; if (c.ord === 'n') v *= 1 + markOf(s, i) * MAGE.dark;
  return wet ? v * (c.elem === 'fire' ? 0.5 : c.elem === 'frost' || c.elem === 'storm' ? 1.3 : 1) : v;
}
export const spellCost = (s, i, k, src) => (src === 'scroll' ? 4 : Math.round(SPELLS[k].fat * (1 - discLevel(s, i, D.CERCLE) / 200)));

export function spellInfo(key) { // fiche du sac
  const k = spellOfKey(key); if (!k) return null; const c = SPELLS[k], rune = key[0] === 'r';
  return { key, kind: 'tool', label: `${rune ? 'Rune' : 'Parchemin'} : ${c.fr}`, icon: rune ? 'ore:crystal' : 'book', grams: rune ? 180 : 20, use: 'Lancer',
    stats: { Usage: `${c.does} Hors combat : ${c.out}`, ...(rune ? { Ordre: c.ord ? ORDERS[c.ord].fr : 'tous', Cercle: c.rank } : { Durée: 'un seul usage, pour tous' }) } };
}
