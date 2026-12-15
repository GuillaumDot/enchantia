// www/src/judge_links.js — Ce que le jugement d'avant-combat lit chez les fils voisins (pur, 0 DOM/Three/aléa). Chaque lecture est isolée :
// le module voisin est chargé s'il existe (import dynamique, une fois, au premier jugement), et chaque appel passe par ask(), qui rend null
// quand le module manque, que la fonction n'existe pas ou qu'elle lève. judge.js marche donc seul sur main et se nourrit tout seul de
// ce que les autres fils exposent dès leur fusion. À la fusion d'harmonisation, ces imports pourront devenir statiques : les noms font foi.
const WANT = Object.freeze({
  wound_seen: ['seenOn'], // ce qui se voit sur un être (blessures, sang, boiterie) : la proie affaiblie se remarque (fil Blessures)
  wounds: ['bloodScent'], // l'odeur du sang rend les bêtes hardies (fil Blessures)
  heft: ['forceOf'], // la force en points, 1 = 1 kg de poussée (interface partagée poids et force)
  causes: ['causeOf'] // la raison d'être d'une bande ou d'une meute : une bande qui rançonne a plus envie de ta bourse (fil Monde)
});
export const JLINKS = {}; // nom de fonction -> fonction trouvée
const SEEN = {}; // module -> true (chargé), false (absent)

// Branche les fonctions d'un module déjà chargé (tests, fusion) : linkJudge('heft', await import('./heft.js')).
export function linkJudge(name, mod) {
  SEEN[name] = !!mod;
  for (const f of WANT[name] || Object.keys(mod || {})) if (mod && typeof mod[f] === 'function') JLINKS[f] = mod[f];
  return SEEN[name];
}

// Charge une fois les modules voisins présents ; les absents restent absents (aucune erreur remontée). Sans import() (vieux moteur) : rien.
export function loadJudgeLinks(base = './') {
  if (loadJudgeLinks.p) return loadJudgeLinks.p;
  let p; try { p = Promise.all(Object.keys(WANT).map((m) => import(base + m + '.js').then((mod) => linkJudge(m, mod), () => linkJudge(m, null)))); } catch (err) { p = Promise.resolve([]); }
  return (loadJudgeLinks.p = p.then(() => SEEN));
}
loadJudgeLinks.seen = SEEN;

// Appel isolé : null si absent ou en erreur. ask('forceOf', s, i)
export function ask(f, ...a) {
  const fn = JLINKS[f]; if (!fn) return null;
  try { const v = fn(...a); return v === undefined ? null : v; } catch (err) { return null; }
}
