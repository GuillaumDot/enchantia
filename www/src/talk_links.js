// www/src/talk_links.js — Ce que la parole des PNJ lit chez les fils voisins (pur, 0 DOM/Three/aléa). Chaque lecture est isolée :
// le module est chargé s'il existe (import dynamique, une fois au démarrage), et chaque appel passe par ask(), qui rend null quand
// le module manque, que la fonction n'existe pas ou qu'elle lève. Ainsi npc_talk.js marche seul sur main, et se nourrit tout seul
// de ce que les autres fils exposent dès leur fusion (causes, propriété, force, royaume, blessures visibles, ruines et fantômes).
// Depuis la fusion 85-96 tous ces modules sont sur main ; l'isolement reste (un voisin qui lève ne fait pas taire un PNJ).
const WANT = Object.freeze({
  causes: ['causeOf', 'causesOf', 'townPlight', 'roadPeril', 'whereIs'], // raisons d'être des meutes, bandes, monstres (fil Monde)
  owner: ['ownerOf'], heft: ['forceOf'], // propriété, poids et force (interfaces partagées)
  realm: ['civicOf'], livelihood: ['tradeLine'], errand: ['whyHere', 'drawsOf'], // royaume vivant : métiers, revenus, raisons d'être ici
  realm_news: ['realmNews', 'hearRealm'], // ce qui court dans le royaume jusqu'à une case, et ce que le héros en a entendu (onglet Royaume)
  unrest: ['unrestOf', 'plotRole'], army: ['unitOf'], crown: ['kingOf'], // complots, unités payées, le roi
  wound_seen: ['seenOn', 'seenText'], // ce qui se voit sur un être, du plus frappant au plus discret (fil Blessures)
  ruin_past: ['ruinLine'], // la ruine voisine du bourg et ses morts, comme on les raconte (fil Ruines)
  writings: ['writingsBy', 'literacy'], // livres et écrits : ce qu'un habitant a écrit, s'il sait lire
  zone_say: ['zoneLine'], // l'état du pays où il vit (zones)
  tid_say: ['heardHere', 'hearTiding'] // nouvelles apportées au lieu par des gens (tidings.js), et ce que le héros en retient
});
export const LINKS = {}; // nom de fonction -> fonction trouvée
const SEEN = {}; // module -> true (chargé), false (absent)

// Branche les fonctions d'un module déjà chargé (tests, fusion) : linkModule('causes', await import('./causes.js')).
export function linkModule(name, mod) {
  SEEN[name] = !!mod;
  for (const f of WANT[name] || Object.keys(mod || {})) if (mod && typeof mod[f] === 'function' && !LINKS[f]) LINKS[f] = mod[f];
  return SEEN[name];
}

// Charge une fois les modules voisins présents ; les absents restent absents (aucune erreur remontée).
export function loadLinks(base = './') {
  if (loadLinks.p) return loadLinks.p;
  return (loadLinks.p = Promise.all(Object.keys(WANT).map((m) => import(base + m + '.js').then((mod) => linkModule(m, mod), () => linkModule(m, null)))).then(() => SEEN));
}
loadLinks.seen = SEEN;

// Appel isolé : null si absent ou en erreur. ask('townPlight', s, 3)
export function ask(f, ...a) {
  const fn = LINKS[f]; if (!fn) return null;
  try { const v = fn(...a); return v === undefined ? null : v; } catch (err) { return null; }
}
// Propriété d'une fonction attachée (townPlight.say) : askAt('townPlight', 'say', s, 3)
export function askAt(f, k, ...a) {
  const fn = LINKS[f] && LINKS[f][k]; if (typeof fn !== 'function') return null;
  try { const v = fn(...a); return v === undefined ? null : v; } catch (err) { return null; }
}
export const has = (f) => !!LINKS[f];

loadLinks();
