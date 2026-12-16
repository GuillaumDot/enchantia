// www/src/carry_links.js — Ce que le port des armes et des objets lit chez les fils voisins (pur, 0 DOM/Three/aléa). Lecture isolée :
// le module voisin est chargé s'il existe (import dynamique, une fois), chaque appel passe par ask(), qui rend null quand le module
// manque, que la fonction n'existe pas ou qu'elle lève. carry.js marche donc seul sur main avec son repli (CARRY) et prend le
// catalogue du fil « Varier vêtements, armures et armes » dès sa fusion : armOf(clé ou base) -> { base, two, len, carry, sheath, … }.
const WANT = Object.freeze({
  arms: ['armOf'] // catalogue des armes (fil Variété) : où se range chaque arme (carry), lame à fourreau (sheath), longueur (len)
});
export const CLINKS = {}; // nom de fonction -> fonction trouvée
const SEEN = {}; // module -> true (chargé), false (absent)

// Branche les fonctions d'un module déjà chargé (tests, fusion) : linkCarry('arms', await import('./arms.js')).
export function linkCarry(name, mod) {
  SEEN[name] = !!mod;
  for (const f of WANT[name] || Object.keys(mod || {})) { if (mod && typeof mod[f] === 'function') CLINKS[f] = mod[f]; else delete CLINKS[f]; }
  return SEEN[name];
}

// Charge une fois les modules voisins présents ; les absents restent absents (aucune erreur remontée).
export function loadCarryLinks(base = './') {
  if (loadCarryLinks.p) return loadCarryLinks.p;
  let p; try { p = Promise.all(Object.keys(WANT).map((m) => import(base + m + '.js').then((mod) => linkCarry(m, mod), () => linkCarry(m, null)))); } catch (err) { p = Promise.resolve([]); }
  return (loadCarryLinks.p = p.then(() => SEEN));
}
loadCarryLinks.seen = SEEN;

// Appel isolé : null si absent ou en erreur. ask('armOf', 'sword_iron')
export function ask(f, ...a) {
  const fn = CLINKS[f]; if (!fn) return null;
  try { const v = fn(...a); return v === undefined ? null : v; } catch (err) { return null; }
}
