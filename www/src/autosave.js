// www/src/autosave.js — Sauvegarde en cours de partie. Safari tue une page trop lourde sans prévenir (ni pagehide ni visibilitychange) :
// jusqu'ici la partie n'était écrite qu'à minuit et en quittant le jeu, un arrêt brutal pouvait donc coûter 24 minutes. Ici : toutes les
// deux minutes, à un moment calme (héros à l'arrêt, hors combat : l'écriture prend 15 à 30 ms, une image), au plus tard après quatre.
export const AUTOSAVE = { every: 120, most: 240, calm: 1 }; // secondes réelles : au plus tôt ; au plus tard, même en marche ; à l'arrêt depuis

// Par image (p : fiche du héros ; save : écrit la partie). Rend true quand elle part. Jamais pendant la création, un combat ou la succession.
export function stepAutosave(app, dt, p, save) {
  const A = app.auto || (app.auto = { t: 0, still: 0, at: -1 }), at = p.gridX * 65536 + p.gridY; A.t += dt;
  if (at !== A.at) { A.at = at; A.still = 0; } else A.still += dt;
  if (A.t < AUTOSAVE.every || app.creating || app.dead || app.state.combat || (A.still < AUTOSAVE.calm && A.t < AUTOSAVE.most)) return false;
  save(app.state); return true;
}
stepAutosave.done = (app) => { if (app.auto) app.auto.t = 0; }; // la partie vient d'être écrite, ici ou ailleurs (minuit, veille)
