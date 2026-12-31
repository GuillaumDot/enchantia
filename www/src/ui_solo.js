// www/src/ui_solo.js — Une seule fenêtre flottante à la fois : le dialogue (ou le menu d'un objet), le butin, les ordres à l'escouade ne se posent
// jamais l'un sur l'autre. La dernière ouverte reste, les autres se ferment d'elles-mêmes. Les fenêtres plein écran (Grimoire, lecture, serrure)
// couvrent tout et ne sont pas concernées. Appelé une fois par image (interact_fx.js) : trois drapeaux lus, rien d'autre tant que rien ne change.
import { closeDialog } from './ui_dialog.js';
import { closeLootWindow } from './ui_loot.js';
import { openSquad } from './ui_squad.js';

const PANES = [ // [nom, ouverte ?, fermer]
  ['dlg', (app) => !!(app.dlg && app.dlg.src), (app) => closeDialog(app)],
  ['loot', (app) => !!(app.lootUi && app.lootUi.box), (app) => closeLootWindow(app)],
  ['squad', (app) => !!(app.squadUi && app.squadUi.panel && !app.squadUi.panel.hidden), (app) => openSquad(app, false)],
];

export function stepSolo(app, panes = PANES) {
  const S = app.solo || (app.solo = { at: {}, n: 0 }); let last = null, open = 0;
  for (const P of panes) { const on = P[1](app); if (!on) S.at[P[0]] = 0; else { open++; if (!S.at[P[0]]) S.at[P[0]] = ++S.n; if (!last || S.at[P[0]] > S.at[last[0]]) last = P; } }
  if (open < 2) return last ? last[0] : '';
  for (const P of panes) if (P !== last && S.at[P[0]]) { P[2](app); S.at[P[0]] = 0; }
  return last[0];
}
stepSolo.PANES = PANES;
