// www/src/fealty_links.js — Ce que la fidélité lit chez les fils voisins pas encore fusionnés (pur, 0 DOM/Three/aléa). Chaque lecture
// est isolée (modèle : talk_links.js) : le module est chargé s'il existe (import dynamique, une fois), et fy(module, fonction, …) rend
// null quand le module manque, que la fonction n'existe pas ou qu'elle lève. La clé est « module.fonction » (band_rank.rankOf et
// knack.rankOf n'ont rien à voir). Ainsi fealty.js marche seul sur main, et se nourrit de ce que les autres fils exposent dès leur fusion :
// les bêtes des PNJ et les bandes hiérarchisées (fil « êtres autonomes », PR 152), le patron et ses commis (PR 153), la peur, la fierté
// et le courage (PR 154). À l'harmonisation, ces imports peuvent devenir statiques.
const WANT = Object.freeze({
  npc_tame: ['petOwner', 'freePet'], // la bête d'un PNJ suit son maître (ext.mst) ; la rendre au sauvage
  band_rank: ['rankOf', 'bandOf'], // chef 0, lieutenant 1, homme 2, recrue 3 ; la bande d'un gid
  boss: ['handOf'], // contrat du commis : [commis, eid, patron, eid, métier, jour, …]
  mettle: ['mettleOf'] // { fear, pride, grit } 0..1 : qui a peur, qui est fier, qui a du cran
});
export const FYL = {}; // 'module.fonction' -> fonction trouvée
const SEEN = {}; // module -> true (chargé), false (absent)

// Branche un module déjà chargé (tests, fusion) : linkFealty('mettle', await import('./mettle.js')) ; null le débranche.
export function linkFealty(name, mod) {
  SEEN[name] = !!mod;
  for (const f of WANT[name] || []) { if (mod && typeof mod[f] === 'function') FYL[name + '.' + f] = mod[f]; else delete FYL[name + '.' + f]; }
  return SEEN[name];
}

// Charge une fois les modules voisins présents ; les absents restent absents (aucune erreur remontée).
export function loadFealtyLinks(base = './') {
  if (loadFealtyLinks.p) return loadFealtyLinks.p;
  return (loadFealtyLinks.p = Promise.all(Object.keys(WANT).map((m) => import(base + m + '.js').then((mod) => linkFealty(m, mod), () => linkFealty(m, null)))).then(() => SEEN));
}
loadFealtyLinks.seen = SEEN;

// Appel isolé : null si absent ou en erreur. fy('npc_tame', 'petOwner', s, i)
export function fy(mod, f, ...a) {
  const fn = FYL[mod + '.' + f]; if (!fn) return null;
  try { const v = fn(...a); return v === undefined ? null : v; } catch (err) { return null; }
}
export const hasFy = (mod, f) => !!FYL[mod + '.' + f];
