// www/src/wr_links.js — Ce que les écrits lisent chez les fils voisins (pur, 0 DOM/Three/aléa). Même principe que talk_links.js
// (fil « parole des PNJ ») : chaque module voisin est chargé s'il existe (import dynamique, une fois), chaque appel passe par ask(),
// qui rend null quand le module manque, que la fonction n'existe pas ou qu'elle lève. Ainsi les écrits marchent seuls sur main, et se
// nourrissent d'eux-mêmes de ce que les autres fils exposent dès leur fusion : noms complets et histoire de l'auteur, roi et trésor,
// métiers, unités payées, raisons d'être des meutes et des bandes, propriété. À la fusion d'harmonisation, ces imports dynamiques
// pourront devenir statiques : les noms ci-dessous font foi.
const WANT = Object.freeze({
  npc_names: ['personOf', 'shortName'], npc_story: ['storyOf'], // noms complets, histoire (fil « parole des PNJ »)
  crown: ['kingOf', 'realmOf', 'crownLine'], realm: ['civicOf'], livelihood: ['tradeOf', 'tradeName'], army: ['unitOf', 'unitName'], // royaume vivant
  unrest: ['unrestOf'], causes: ['causesOf', 'causeOf'], owner: ['ownerOf'], // colère des bourgs, raisons d'être, propriété
  ruin_past: ['ruinsNear', 'pastLine'], // passé des ruines proches, que la chronique rapporte (fil « ruines et fantômes »)
  interact_npc: ['nameOf'] // le nom de toujours (lié ici pour ne pas boucler les imports : interact_npc -> interact_write -> écrits)
});
export const LINKS = {}; // nom de fonction -> fonction trouvée
const SEEN = {};

// Branche les fonctions d'un module déjà chargé (tests, fusion) : linkModule('crown', await import('./crown.js')).
export function linkModule(name, mod) {
  SEEN[name] = !!mod;
  for (const f of WANT[name] || Object.keys(mod || {})) if (mod && typeof mod[f] === 'function') LINKS[f] = mod[f];
  return SEEN[name];
}
// Charge une fois les modules voisins présents ; les absents restent absents (aucune erreur remontée).
export function loadLinks(base = './') {
  if (loadLinks.p) return loadLinks.p;
  return (loadLinks.p = Promise.all(Object.keys(WANT).map((m) => import(base + m + '.js').then((mod) => linkModule(m, mod), () => linkModule(m, null)))).then(() => SEEN));
}
loadLinks.seen = SEEN;

// Appel isolé : null si absent ou en erreur. ask('kingOf', s)
export function ask(f, ...a) {
  const fn = LINKS[f]; if (!fn) return null;
  try { const v = fn(...a); return v === undefined ? null : v; } catch (err) { return null; }
}
export const has = (f) => !!LINKS[f];

loadLinks();
