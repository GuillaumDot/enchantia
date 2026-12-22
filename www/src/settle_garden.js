// www/src/settle_garden.js — Jardins clos des maisons (pur) : là où la place existe, un enclos fermé appuyé sur un mur de la
// maison, calé sur ses axes, avec portillon côté seuil et sentier jusqu'à la rue ; clôture choisie par le rang et le style du
// bourg (bois, muret, haie). Tracé AVANT fitFences (les tracés passent par fence_line.fenceRun) ; contenu posé APRÈS useLots
// (gardens.fill : ce qu'on voit dans la cour dit qui habite là). Aucun lot ni objet de t.props n'est déplacé ou ajouté.
export function gardens(places) {} // l.garden = { x0, y0, x1, y1, side, veg, kind, gate: [x, y], path: [x, y, …] } pour les lots qui en ont un
gardens.fill = (places) => {}; // t.garden = [{ m, x, y, rot, s }] : objets de cour hors t.props (ids de sauvegarde intacts)
export function gardenAt(x, y) { return null; } // jardin (l.garden) qui couvre la case, ou null : lu par la flore (rangs de potager, fleurs)
