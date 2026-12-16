// www/src/mind_links.js — Liens isolés du cerveau commun vers les fils voisins (pur, 0 DOM/Three/aléa). Chaque voisin est chargé
// par import dynamique et ne manque jamais : s'il est absent (branche pas encore fusionnée), mlink rend null et le cerveau garde sa
// propre règle. Ajouter un voisin = une ligne dans WANT. Voisins branchés : parole (npc_goals.goalOf : ce qu'un PNJ dit poursuivre
// devient ce qu'il fait), poids et force (heft.forceOf : un costaud frappe plus fort). Le royaume (besoins réels du monde) n'a pas
// besoin de lien : ses demandes passent par questOffer, que les habitants lisent comme le héros.
const WANT = { npc_goals: ['goalOf'], heft: ['forceOf'] };
const REG = {};
let BOOT = null;

// Fonction f d'un voisin chargé, ou null.
export const mlink = (f) => REG[f] || null;

// Appelle f(...args) si le voisin est là ; repli = null (jamais d'exception vers la simulation).
export function mask(f, ...args) {
  const fn = REG[f]; if (!fn) return null;
  try { return fn(...args); } catch (e) { return null; }
}

// Charge les voisins une fois (installMind l'appelle ; les tests peuvent l'attendre). Retourne la liste des fonctions trouvées.
export function loadMindLinks() {
  if (!BOOT) BOOT = Promise.all(Object.keys(WANT).map((m) => import('./' + m + '.js').then((mod) => { for (const f of WANT[m]) if (typeof mod[f] === 'function') REG[f] = mod[f]; }, () => null)))
    .then(() => Object.keys(REG));
  return BOOT;
}
// Pour les tests : brancher une fonction à la main (ou la retirer avec null).
loadMindLinks.set = (f, fn) => { if (fn) REG[f] = fn; else delete REG[f]; };
