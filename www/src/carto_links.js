// www/src/carto_links.js — Ce que les cartes offrent aux étals et au troc (pur, 0 DOM/Three/aléa). Le fil des échanges tient quatre listes de
// fonctions : barter_need.wantsOf.more (qui veut quoi), .spareOf.more (qui cède quoi), .wordsOf.more (comment on le dit) et
// refuse.whyNot.more (qui refuse, et pourquoi). Chaque voisin est chargé s'il existe (import dynamique, une fois) et l'on n'y pousse que si
// la liste est là : les cartes se vendent sans eux (map_trade.js), et mieux avec eux.
const WANT = Object.freeze({
  barter_need: ['wantsOf', 'spareOf', 'wordsOf'], refuse: ['whyNot']
});
let BOOT = null;

// Pousse les crochets H { nom: fonction } dans les listes .more du module m. Rend le nombre posé.
export function hookMaps(H, name, mod) {
  let k = 0; for (const f of WANT[name] || []) { const L = mod && mod[f] && mod[f].more; if (Array.isArray(L) && H[f] && !L.includes(H[f])) { L.push(H[f]); k++; } }
  return k;
}
export function loadCartoLinks(H) {
  if (!BOOT) BOOT = Promise.all(Object.keys(WANT).map((m) => import('./' + m + '.js').then((mod) => hookMaps(H, m, mod), () => 0)));
  return BOOT;
}
