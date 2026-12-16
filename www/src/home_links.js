// www/src/home_links.js — Ce que les maisons (effraction, crédules) lisent chez les fils voisins (pur, 0 DOM/Three/aléa). Lecture isolée
// sur le modèle de judge_links.js : import dynamique une fois, ask() rend null si le module ou la fonction manque, ou s'il lève.
// intrude.js marche donc seul sur main ; il se nourrit de ce que les autres fils exposent dès leur fusion (les noms font foi).
const WANT = Object.freeze({
  npc_patience: ['patienceOf', 'patienceLeft'] // fil patience (PR 117) : { max 1..12, why } et 0 s'il boude le héros : le crédule écoute 1 à 3 excuses
});
export const HLINKS = {}; // nom de fonction -> fonction trouvée
const SEEN = {}; // module -> true (chargé), false (absent)

// Branche les fonctions d'un module déjà chargé (tests, fusion) : linkHome('denounce', await import('./denounce.js')) ; null le débranche.
export function linkHome(name, mod) {
  SEEN[name] = !!mod;
  for (const f of WANT[name] || Object.keys(mod || {})) { if (mod && typeof mod[f] === 'function') HLINKS[f] = mod[f]; else delete HLINKS[f]; }
  return SEEN[name];
}

// Charge une fois les modules voisins présents ; les absents restent absents (aucune erreur remontée).
export function loadHomeLinks(base = './') {
  if (loadHomeLinks.p) return loadHomeLinks.p;
  let p; try { p = Promise.all(Object.keys(WANT).map((m) => import(base + m + '.js').then((mod) => linkHome(m, mod), () => linkHome(m, null)))); } catch (err) { p = Promise.resolve([]); }
  return (loadHomeLinks.p = p.then(() => SEEN));
}
loadHomeLinks.seen = SEEN;

// Appel isolé : null si absent ou en erreur. ask('patienceOf', s, i)
export function ask(f, ...a) {
  const fn = HLINKS[f]; if (!fn) return null;
  try { const v = fn(...a); return v === undefined ? null : v; } catch (err) { return null; }
}
