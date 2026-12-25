// www/src/use_fx.js — Ce qu'un usage d'objet ouvre à l'écran (obj_use.useObj, par le bouton Action ou le bouton du contexte) : la
// fenêtre de fouille d'une caisse, d'un tonneau, d'un étal, d'une charrette (prendre y retire du stock du bourg : obj_use.feedUse) ;
// la page de l'Atelier pour l'enclume ou la table d'alchimie ; le geste du héros ; le fondu au noir d'une nuit passée sur un banc.
import { getNpc } from './state.js';
import { objInfo } from './heft.js';
import { openLootWindow } from './ui_loot.js';
import { openWindow } from './ui_menus.js';
import { playAction } from './anim3d.js';
import { fadeTransition } from './gfx_camera.js'; import { openDialog } from './ui_dialog.js';

const N = {};
// r : le bilan de useObj ; t0 : la minute du jeu avant l'usage (une nuit passée : fondu). Retourne la phrase du bandeau ('' si une fenêtre s'ouvre).
export function showUse(app, r, t0) {
  if (!r) return ''; const s = app.state; if (typeof document === 'undefined' || !s) return r.text || '';
  const p = getNpc(s, s.playerIdx, N), pm = app.ctx && app.ctx.entityMeshes && app.ctx.entityMeshes.get(p.entityId);
  if (pm && r.clip && r.clip !== 'wake') playAction(pm, r.clip);
  if (r.box) { openLootWindow(app, { title: r.box.title || objInfo(r.box.k).fr, ref: r.box, x: r.box.x, y: r.box.y }); return ''; }
  if (r.talk !== undefined) { openDialog(app, r.talk); if (r.pick && app.talkIdx === r.talk) { app.dlg.direct = true; openDialog.pick(app, r.pick); } return ''; } // le marchand derrière son étal (stall_hero.js)
  if (r.win) openWindow(app, r.win);
  if (r.sleep && t0 !== undefined && s.day * 1440 + s.minute !== t0) fadeTransition(() => { app.ctx.needsResync = true; }, '#000', 900); // nuit sur le banc : fondu au noir
  return r.text || '';
}
