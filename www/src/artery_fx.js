// www/src/artery_fx.js — Les artères à l'écran, côté gestes (rendu) : le chantier d'un pont. Les pièces d'un chantier vont droit dans la
// bourse et la phrase au bandeau, sans fenêtre de butin (interact_fx.js) ; tant que le héros reste sur place, un tour de main suit l'autre, jusqu'au
// bout, jusqu'à ce qu'il manque de quoi, ou jusqu'à son premier pas. La règle (matériaux, fatigue, paie) reste à bridge_works.js.
// Descendre dans un égout, passer par une galerie : sewer_fx.js.
//   arteryRun(app, it, o, pm, x, y, z) -> phrase, ou null si ce n'est pas un chantier          stepArteryFx(app, dt), à chaque image
//   arteryRun.mute(o) : ce geste ne donne pas de butin
import { useEnv } from './interact_env.js';
import { getNpc } from './state.js';
import { playGesture } from './anim_live.js';
import { sewerRun } from './sewer_fx.js';

const P = {}, EVERY = 1.5; // secondes d'un tour de main à l'autre
const NOLOOT = /^(bridge|boat|ug)_/;

function toast(app, text) {
  const t = app.hud && app.hud.toast; if (!t || !text) return; t.textContent = text; t.classList.add('on');
  const C = app.arteryC; clearTimeout(C.tt); C.tt = setTimeout(() => t.classList.remove('on'), 3600);
}
function turn(app, C) { // un tour de main ; faux : c'est fini, ou il manque de quoi
  const s = app.state, r = useEnv(s, s.playerIdx, C.it, 'bridge_fix'), pm = app.ctx.entityMeshes.get(getNpc(s, s.playerIdx, P).entityId); C.text = r.text; if (!r.ok) return false;
  if (app.onInteract) app.onInteract('bridge_fix', C.it); if (pm) playGesture(app, pm, C.it, 'bridge_fix', 'forge_hammer', C.at[0], C.at[1], C.at[2], null);
  return !r.up;
}
export function arteryRun(app, it, o, pm, x, y, z) {
  if (o === 'ug_go' || o === 'ug_in') return sewerRun(app, it, pm, o); if (o !== 'bridge_fix' || app.state.combat) return null;
  const p = getNpc(app.state, app.state.playerIdx, P), C = app.arteryC = { tt: app.arteryC ? app.arteryC.tt : 0, it: { ...it, opt: o }, at: [x, y, z], x: p.gridX, y: p.gridY, t: EVERY, on: true };
  C.on = turn(app, C); return C.text;
}
arteryRun.mute = (o) => NOLOOT.test(o);
export function stepArteryFx(app, dt) {
  sewerRun.step(app, dt); const C = app.arteryC, s = app.state; if (!C || !C.on || !s) return; const p = getNpc(s, s.playerIdx, P);
  if (s.combat || app.move || p.gridX !== C.x || p.gridY !== C.y || (app.dlg && app.dlg.src)) { C.on = false; return; } // il s'en va, on l'attaque, on lui parle
  if ((C.t -= dt) > 0) return; C.t = EVERY; C.on = turn(app, C); toast(app, C.text);
}
