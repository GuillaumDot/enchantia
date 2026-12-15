// www/src/weapon_life.js — La vie d'une arme (pur, headless). Avant : evolveWeapon existait mais personne ne l'appelait, et l'arme
// du héros n'était qu'une pile anonyme dans le sac. Ici : l'arme qu'on porte devient un objet unique dès son premier vrai coup
// (« la tienne »), elle se rode combat après combat (au plus 5 coups comptés par combat, jamais contre plus faible que soi), compte
// ses morts, et au stade Éprouvée elle reçoit un NOM tiré de ce qu'elle a vraiment tué. Le poinçon dit qui l'a forgée et quel jour.
// Champs ajoutés à un objet de s.items : p = pièces de forge (forge_parts.js), nm = nom, k = morts, nb = victime la plus marquante.
import { MATH_CAPS } from './data_world.js';
import { WEAPON_MATRIX } from './data_gear.js';
import { getNpc, nextItemUid, hash2D } from './state.js';
import { evolveWeapon } from './progression.js';

const FL = MATH_CAPS.FLAGS, V = {};
export const W_STAGE = Object.freeze(['Neuve', 'Rodée', 'Aguerrie', 'Éprouvée', 'Légendaire']);
export const NAME_STAGE = 3;
// Victime la plus marquante (du gibier au wyrm) -> famille de noms. 6 = un habitant : l'arme d'un meurtrier porte un nom sombre.
export const VICTIM = Object.freeze({ NONE: 0, GAME: 1, WOLF: 2, BOAR: 3, OUTLAW: 4, BEAR: 5, CIVIL: 6, WYRM: 7 });
const NAMES = [['Vieille Amie', 'La Fidèle', 'Sans-Repos', 'Compagne de Route'], ['Pourvoyeuse', 'Garde-Manger', 'Brise-Ramure', 'La Patiente'],
  ['Mord-Loup', 'Dent-de-Meute', 'Fin-des-Hurlements', 'Louvière'], ['Saigne-Hure', 'Crève-Boutoir', 'Soie-Rouge', 'Fend-Hallier'],
  ['Pend-Brigand', 'Justice-des-Routes', 'Veuve des Écorcheurs', 'Paie-Rançon'], ['Tombe-l\'Ours', 'Griffe-Rendue', 'Reine des Antres', 'Coupe-Grogne'],
  ['Parjure', 'Larmes du Bourg', 'La Sans-Pardon', 'Cendre-Froide'], ['Fléau du Wyrm', 'Écaille-Fendue', 'Dernière Aube', 'Perce-Légende']];
const mine = (s, i) => i === s.playerIdx || !!(s.ext[i] && s.ext[i].follow);

// L'objet unique que i tient en main (le plus éprouvé, puis le mieux forgé) ; null si poings nus ou simple pile du sac.
export function wielded(s, i, key) {
  const e = s.ext[i]; key = key || (e && e.gear && e.gear.weapon);
  if (!key || key === 'fists') return null;
  let best = null;
  for (const it of s.items) if (it.owner === i && it.key === key && (!best || it.stage > best.stage || (it.stage === best.stage && it.q > best.q))) best = it;
  return best;
}

// L'arme anonyme du sac devient un objet unique (héros et recrues seulement : 256 objets suivis au plus dans le monde).
export function adopt(s, i) {
  const e = s.ext[i], key = e && e.gear && e.gear.weapon;
  if (!key || key === 'fists' || !WEAPON_MATRIX[key] || !mine(s, i)) return null;
  if ((e.inv[key] | 0) > 0) { e.inv[key]--; if (!e.inv[key]) delete e.inv[key]; } else if (i === s.playerIdx) return null; // l'arme d'une recrue n'est pas dans son sac
  const uid = nextItemUid(s), it = { uid, key, q: 34 + (hash2D(uid, i, s.seed) >>> 0) % 18, stage: 0, xp: 0, patina: 40, mark: 0, owner: i }; // facture ordinaire, déjà patinée, sans poinçon
  if (s.items.length >= MATH_CAPS.FORGED_CAP) { const k = s.items.findIndex((x) => !mine(s, x.owner)); s.items.splice(k < 0 ? 0 : k, 1); }
  s.items.push(it);
  return it;
}

export function victimKind(s, t) {
  const n = getNpc(s, t, V), e = s.ext[t] || {};
  if (n.bitFlags & FL.BEAST) return e.boss || e.kind === 'wyrm' ? VICTIM.WYRM : e.kind ? VICTIM.GAME : [VICTIM.WOLF, VICTIM.BOAR, VICTIM.BEAR, VICTIM.GAME][n.beastVar & 3];
  return n.bitFlags & FL.HOSTILE || n.faction >= 2 ? VICTIM.OUTLAW : VICTIM.CIVIL;
}

export const weaponName = (it) => (it && it.nm ? NAMES[((it.nm - 1) >> 2) % NAMES.length][(it.nm - 1) & 3] : '');

function christen(s, it, i) { // le nom vient de la victime la plus marquante ; la variante, de l'objet lui-même
  if (it.nm || it.stage < NAME_STAGE) return false;
  it.nm = 1 + ((it.nb | 0) << 2) + ((hash2D(it.uid, it.mark | 0, s.seed) >>> 0) & 3);
  s.events.push({ t: 'weapon_named', idx: i, uid: it.uid, name: weaponName(it), tick: s.tick });
  return true;
}

// Un coup réel porté par a sur t avec l'arme qu'il tient : elle se rode (evolveWeapon). Le nom vient à la mise à mort ou en fin de combat.
export function useWeapon(s, a, t) {
  const it = wielded(s, a) || adopt(s, a); if (!it) return null;
  const pat = it.patina;
  if (evolveWeapon(s, it, a, t) && ((it.p | 0) >> 4) === 1) it.patina = Math.min(255, pat + 1); // enduit huilé : elle se patine trois fois moins vite
  return it;
}

// a vient de tuer t avec l'arme qu'il tient : elle s'en souvient.
export function weaponKill(s, a, t) {
  const it = wielded(s, a); if (!it) return null;
  it.k = Math.min(255, (it.k | 0) + 1);
  it.nb = Math.max(it.nb | 0, victimKind(s, t));
  christen(s, it, a);
  return it;
}

// Fin de combat : toute arme des siens arrivée au stade Éprouvée sans nom le reçoit maintenant.
export function nameDue(s) { let k = 0; for (const it of s.items) if (!it.nm && it.stage >= NAME_STAGE && mine(s, it.owner) && christen(s, it, it.owner)) k++; return k; }

// Tout ce que la fiche d'un objet raconte : { name, stage, stageFr, kills, maker (entityId ou 0), day, q }.
export function weaponLore(it) {
  if (!it) return null;
  return { name: weaponName(it), stage: it.stage | 0, stageFr: W_STAGE[Math.min(4, it.stage | 0)], kills: it.k | 0, maker: it.mark & 0xffff, day: (it.mark >>> 16) & 0xff, q: it.q | 0, parts: it.p | 0 };
}

// Bonus de l'arme elle-même en combat : sa facture (qualité de forge) et son vécu (stade).
export function weaponBonus(it) {
  if (!it) return { acc: 0, dmg: 0, crit: 0 };
  return { acc: (it.stage | 0) * 2, dmg: Math.round(((it.q | 0) - 50) / 20) + (it.stage | 0), crit: it.stage >= 4 ? 0.05 : 0 };
}

// L'héritier reprend les armes du défunt : une lame nommée traverse les générations.
export function inherit(s, from, to) { let k = 0; for (const it of s.items) if (it.owner === from) { it.owner = to; k++; } return k; }

// Sauvegarde : 4 octets par objet (pièces, nom, morts, victime) dans un bloc à part ; une sauvegarde sans ce bloc se relit sans.
export function packItems(items) {
  const u = new Uint8Array(items.length * 4);
  items.forEach((it, i) => { u[i * 4] = it.p | 0; u[i * 4 + 1] = it.nm | 0; u[i * 4 + 2] = Math.min(255, it.k | 0); u[i * 4 + 3] = it.nb | 0; });
  return u;
}
export function unpackItems(items, u) {
  if (!u) return items;
  items.forEach((it, i) => { if (i * 4 + 3 < u.length) { if (u[i * 4]) it.p = u[i * 4]; if (u[i * 4 + 1]) it.nm = u[i * 4 + 1]; if (u[i * 4 + 2]) it.k = u[i * 4 + 2]; if (u[i * 4 + 3]) it.nb = u[i * 4 + 3]; } });
  return items;
}
