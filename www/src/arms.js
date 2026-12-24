// www/src/arms.js — Ce qu'est chaque arme, armure, bouclier et coiffe hors de ses chiffres (pur, aucun import) : nom français, genre,
// famille, façon de blesser, à une ou deux mains, allonge, où on la porte quand elle ne sert pas, fourreau, geste d'attaque, modèle
// de repli, pièce de forge, coût hors lingots. Les chiffres (dégâts, poids, matières) restent dans data_gear.js.
// Lu par le sac, le combat, les blessures, la forge, l'apparence des PNJ, les icônes et les formes 3D ; le fil « équipement porté »
// lit carry / len / sheath / grip pour placer l'arme sur le corps (convention d'armMesh : origine = prise de la main, +Y vers la pointe).
// carry : hip (fourreau, hanche gauche) · belt (boucle, hanche droite) · back (en travers du dos) · shoulder (hampe sur l'épaule) ·
//         bowback (arc en bandoulière) · small (ceinture avant : couteau, fronde).
// cut : cut (taille) · pierce (estoc, perce) · blunt (choc). anim : geste d'attaque existant (sword, axe, spear, bow).
// look : pièce de rechange tant qu'il n'y a pas de modèle propre (wpn_* en main, sinon outil hm_tool_*).

const W = (fr, f, fam, cut, two, carry, len, sheath, anim, look, part, o = {}) => Object.freeze({ fr, f, fam, cut, two, carry, len, sheath, anim, look, part, reach: 1, grip: 0, ...o });
export const ARMS = Object.freeze({
  // Armes d'avant (data_gear.js) : mêmes noms, rien ne change pour elles.
  dagger: W('Dague', 1, 'blade', 'pierce', 0, 'small', 0.4, 1, 'sword', 'dagger', 'blade'),
  sword: W('Épée', 1, 'blade', 'cut', 0, 'hip', 0.95, 1, 'sword', 'wpn_sword', 'blade'),
  axe: W('Hache', 1, 'axe', 'cut', 0, 'belt', 0.8, 0, 'axe', 'wpn_axe', 'blade'),
  mace: W('Masse', 1, 'blunt', 'blunt', 0, 'belt', 0.7, 0, 'axe', 'mace', 'head'),
  spear: W('Lance', 1, 'pole', 'pierce', 0, 'shoulder', 2.1, 0, 'spear', 'wpn_spear', 'blade', { grip: 0.7 }), // d'une main, l'écu dans l'autre (mur de boucliers)
  greatsword: W('Espadon', 0, 'blade', 'cut', 1, 'back', 1.5, 1, 'sword', 'wpn_sword', 'blade'),
  bow: W('Arc', 0, 'bow', 'pierce', 1, 'bowback', 1.2, 0, 'bow', 'wpn_bow', 'limb'),
  crossbow: W('Arbalète', 1, 'xbow', 'pierce', 1, 'back', 0.85, 0, 'bow', 'wpn_bow', 'limb'),
  sling: W('Fronde', 1, 'sling', 'blunt', 0, 'small', 0.7, 0, 'bow', null, 'limb'),
  fists: W('Poings', 0, 'fist', 'blunt', 0, null, 0, 0, 'sword', null, null),
  // Lames courtes : l'outil de tous, l'arme de qui n'en a pas d'autre.
  knife: W('Couteau', 0, 'blade', 'cut', 0, 'small', 0.28, 1, 'sword', 'dagger', 'blade'),
  seax: W('Scramasaxe', 0, 'blade', 'cut', 0, 'small', 0.55, 1, 'sword', 'dagger', 'blade'),
  // Lames
  shortsword: W('Épée courte', 1, 'blade', 'pierce', 0, 'hip', 0.7, 1, 'sword', 'wpn_sword', 'blade'),
  falchion: W('Fauchon', 0, 'blade', 'cut', 0, 'hip', 0.85, 1, 'sword', 'wpn_sword', 'blade'),
  sabre: W('Sabre', 0, 'blade', 'cut', 0, 'hip', 0.9, 1, 'sword', 'wpn_sword', 'blade'),
  longsword: W('Épée longue', 1, 'blade', 'cut', 1, 'hip', 1.15, 1, 'sword', 'wpn_sword', 'blade'),
  rapier: W('Rapière', 1, 'blade', 'pierce', 0, 'hip', 1.05, 1, 'sword', 'wpn_sword', 'blade'),
  // Haches et armes de choc
  greataxe: W('Grande hache', 1, 'axe', 'cut', 1, 'back', 1.5, 0, 'axe', 'wpn_axe', 'blade', { grip: 0.15 }),
  francisca: W('Francisque', 1, 'throw', 'cut', 0, 'belt', 0.45, 0, 'axe', 'wpn_axe', 'blade'),
  club: W('Gourdin', 0, 'blunt', 'blunt', 0, 'belt', 0.75, 0, 'axe', 'mace', 'head', { nomat: 1, cost: { log: 1 } }),
  staff: W('Bâton', 0, 'blunt', 'blunt', 1, 'shoulder', 1.8, 0, 'spear', 'staff', 'head', { nomat: 1, grip: 0.6, cost: { log: 1 } }),
  morningstar: W('Morgenstern', 1, 'blunt', 'blunt', 0, 'belt', 0.8, 0, 'axe', 'mace', 'head'),
  flail: W('Fléau d\'armes', 0, 'blunt', 'blunt', 0, 'belt', 0.9, 0, 'axe', 'mace', 'head'),
  warhammer: W('Marteau de guerre', 0, 'blunt', 'blunt', 0, 'belt', 0.75, 0, 'axe', 'hammer', 'head'),
  maul: W('Maillet de guerre', 0, 'blunt', 'blunt', 1, 'back', 1.2, 0, 'axe', 'hammer', 'head', { grip: 0.1 }),
  warpick: W('Bec de corbin', 0, 'blunt', 'pierce', 0, 'belt', 0.8, 0, 'axe', 'hammer', 'head'),
  // Hampes : armes des gardes, outils des champs et de la pêche
  pike: W('Pique', 1, 'pole', 'pierce', 1, 'shoulder', 3.6, 0, 'spear', 'wpn_spear', 'blade', { reach: 2, grip: 1.2 }),
  halberd: W('Hallebarde', 1, 'pole', 'cut', 1, 'shoulder', 2.1, 0, 'spear', 'wpn_spear', 'blade', { grip: 0.6 }),
  bill: W('Vouge', 0, 'pole', 'cut', 1, 'shoulder', 2, 0, 'spear', 'wpn_spear', 'blade', { grip: 0.6 }),
  pitchfork: W('Fourche', 1, 'pole', 'pierce', 1, 'shoulder', 1.7, 0, 'spear', 'wpn_spear', 'blade', { grip: 0.5 }),
  scythe: W('Faux', 1, 'pole', 'cut', 1, 'shoulder', 1.7, 0, 'axe', 'wpn_spear', 'blade', { grip: 0.5 }),
  trident: W('Foène', 1, 'pole', 'pierce', 1, 'shoulder', 1.8, 0, 'spear', 'wpn_spear', 'blade', { grip: 0.6 }),
  javelin: W('Javelot', 0, 'throw', 'pierce', 0, 'back', 1.4, 0, 'spear', 'wpn_spear', 'blade', { grip: 0.5 }),
  // Tir, fouet, poing
  longbow: W('Arc long', 0, 'bow', 'pierce', 1, 'bowback', 1.8, 0, 'bow', 'wpn_bow', 'limb', { nomat: 1 }),
  whip: W('Fouet', 0, 'whip', 'cut', 0, 'belt', 0.5, 0, 'axe', 'stick', null, { nomat: 1, reach: 2, cost: { leather: 2 } }),
  knuckles: W('Coup-de-poing', 0, 'fist', 'blunt', 0, 'small', 0.12, 0, 'sword', null, 'head')
});

// Armures (base de ARMOR_MATRIX) : look = rang de silhouette de npc_look (1 matelassé/cuir, 2 maille, 3 plaques). Boucliers :
// base 'shield' pour tout le jeu (main gauche, parade) ; la forme dit lequel (rond, bocle, écu, pavois).
const A = (fr, f, look, o = {}) => Object.freeze({ fr, f, look, ...o });
export const ARMOR_INFO = Object.freeze({
  gambeson: A('Gambison', 0, 1), leather: A('Armure de cuir', 1, 1), mail: A('Cotte de mailles', 1, 2), plate: A('Harnois', 0, 3),
  hide: A('Armure de peaux', 1, 1, { nomat: 1, fur: 1, cost: { pelt: 2, leather: 1 } }), scale: A('Armure d\'écailles', 1, 2), brigandine: A('Brigandine', 1, 2),
  shield: A('Bouclier', 0, 0, { carry: 'back', len: 0.76 }), buckler: A('Bocle', 1, 0, { carry: 'belt', len: 0.36 }),
  kite: A('Écu', 0, 0, { carry: 'back', len: 1.05 }), pavise: A('Pavois', 0, 0, { carry: 'back', len: 1.35, nomat: 1 })
});

// Coiffes : [seuil, réduction, grammes], nom, modèle porté (pièce hm_*), métal (teinte du modèle).
const H = (dt, dr, g, fr, f, look, metal = 0) => Object.freeze({ dt, dr, g, fr, f, look, metal });
export const HELMS = Object.freeze({
  hood: H(1, 0.02, 400, 'Capuche', 1, 'hood'), cap: H(1, 0.03, 500, 'Bonnet de cuir', 0, 'cap'), skullcap: H(3, 0.05, 1200, 'Calotte de fer', 1, 'skullcap', 1),
  nasal: H(4, 0.08, 1800, 'Casque à nasal', 0, 'nasal', 1), kettle: H(5, 0.1, 2200, 'Chapel de fer', 0, 'kettle', 1), horned: H(6, 0.12, 2600, 'Casque à cornes', 0, 'horned', 1),
  straw: H(0, 0, 150, 'Chapeau de paille', 0, 'straw'), fur: H(1, 0.02, 350, 'Bonnet de fourrure', 0, 'fur'), coif: H(3, 0.06, 2500, 'Camail', 0, 'coif', 1),
  bascinet: H(6, 0.11, 2400, 'Bassinet', 0, 'bascinet', 1), greathelm: H(8, 0.15, 3600, 'Heaume', 0, 'greathelm', 1)
});

const baseOf = (k) => { const i = k.lastIndexOf('_'); return i < 0 ? k : k.slice(0, i); };
const MEMO = new Map();
// Fiche d'un objet de combat : clé complète (falchion_iron, buckler_wood, helm_coif) ou base seule. null si ce n'en est pas un.
// -> { key, base, kind: weapon|armor|shield|helm, mat, ...fiche } (objet partagé, ne pas modifier).
export function armOf(key) {
  key = String(key || ''); if (MEMO.has(key)) return MEMO.get(key);
  let r = null;
  if (key.startsWith('helm_') && HELMS[key.slice(5)]) r = { key, base: key.slice(5), kind: 'helm', mat: HELMS[key.slice(5)].metal ? 'iron' : 'wood', ...HELMS[key.slice(5)] };
  else {
    const b = ARMS[key] ? key : baseOf(key), mat = b === key ? '' : key.slice(b.length + 1);
    if (ARMS[b]) r = { key, base: b, kind: 'weapon', mat, ...ARMS[b] };
    else if (ARMOR_INFO[b]) r = { key, base: b, kind: ARMOR_INFO[b].carry ? 'shield' : 'armor', mat, ...ARMOR_INFO[b] };
  }
  if (r) Object.freeze(r); if (MEMO.size < 4096) MEMO.set(key, r);
  return r;
}
// Nom affiché : « Fauchon de fer », « Gourdin », « Armure de peaux ». mat = '' ou 'flesh' : le nom seul.
const M_FR = { wood: 'bois', bronze: 'bronze', iron: 'fer', steel: 'acier', silver: 'argent', starsteel: 'astracier' };
armOf.label = (key) => { const a = armOf(key); if (!a) return ''; return a.nomat || !M_FR[a.mat] || (a.kind === 'armor' && a.mat === 'wood') ? a.fr : a.fr + (/^[aeiou]/.test(M_FR[a.mat]) ? ' d\'' : ' de ') + M_FR[a.mat]; }; // armure de bois = cuir ou toile seuls
// Ce que l'objet coûte hors lingots (bois, cuir, peaux) ; null = prix ordinaire de la forge (crafting.js).
armOf.cost = (key) => { const a = armOf(key); return a && a.cost ? { ...a.cost } : null; };
