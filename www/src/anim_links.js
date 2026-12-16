// www/src/anim_links.js — Ce que les gestes et les attentes (npc_wait.js) lisent chez les fils voisins (pur, 0 DOM/Three/aléa). Même forme que judge_links.js (fil
// Avant-combat) : le module voisin est chargé s'il existe (import dynamique, une fois), chaque appel passe par askAnim(), qui rend null
// quand le module manque, que la fonction n'existe pas ou qu'elle lève. Les gestes marchent donc seuls sur main et prennent le rang de
// maîtrise (novice … génie) dès que le fil Rangs est fusionné. À la fusion, l'import pourra devenir statique : les noms font foi.
const WANT = Object.freeze({
  knack: ['rankOf', 'famOf'], // rankOf(s, idx, clé d'outil ou d'arme) -> 0 novice … 4 génie ; famOf(clé) -> famille (fil Rangs)
  light: ['lightTorch'] // lightTorch(s, idx) -> { ok } : allume (ou éteint) la torche du sac ; ceux qui attendent la nuit l'allument (fil Nuit)
});
export const ALINKS = {}; // nom de fonction -> fonction trouvée
const SEEN = {}; // module -> true (chargé), false (absent)

// Branche les fonctions d'un module déjà chargé (tests, fusion) : linkAnim('knack', await import('./knack.js')).
export function linkAnim(name, mod) {
  SEEN[name] = !!mod;
  for (const f of WANT[name] || []) { if (mod && typeof mod[f] === 'function') ALINKS[f] = mod[f]; else delete ALINKS[f]; }
  return SEEN[name];
}

// Charge une fois les modules voisins présents ; les absents restent absents (aucune erreur remontée).
export function loadAnimLinks(base = './') {
  if (loadAnimLinks.p) return loadAnimLinks.p;
  let p; try { p = Promise.all(Object.keys(WANT).map((m) => import(base + m + '.js').then((mod) => linkAnim(m, mod), () => linkAnim(m, null)))); } catch (err) { p = Promise.resolve([]); }
  return (loadAnimLinks.p = p.then(() => SEEN));
}
loadAnimLinks.seen = SEEN;
loadAnimLinks.want = WANT;

// Appel isolé : null si absent ou en erreur. askAnim('rankOf', s, i, 'sword_iron')
export function askAnim(f, ...a) {
  const fn = ALINKS[f]; if (!fn) return null;
  try { const v = fn(...a); return v === undefined ? null : v; } catch (err) { return null; }
}
