// www/src/spat_fx.js — Mise en scène des prises de bec (npc_spat.js, spat_hero.js). Entre deux habitants, les répliques passent en
// bulles (s._mt.q, npc_life.js) ; quand le héros est le collant, la caméra se tourne vers celui qui s'énerve et une feuille propose les
// réponses (reculer, riposter, le toiser) ; s'éloigner la referme. Une bousculade se voit (geste) et se dit. Aucun état de jeu.
import { getNpc } from './state.js';
import { openDialog } from './ui_dialog.js';
import { plateOf } from './ui_plate.js';
import { focusOn } from './gfx_shots.js';
import { faceToward } from './loco.js';
import { joltBody } from './anim_touch.js';
import { spatChoices, spatChoose } from './spat_hero.js';

const N = {};
const meshOf = (app, s, i) => (i >= 0 && i < s.npcCount ? app.ctx.entityMeshes.get(getNpc(s, i, N).entityId) : null);
const GEST = { threat: 'point', jab: 'taunt', last: 'arms_crossed', shove: 'push', yield: 'shrug', back: 'step_back' };

// Il se tourne vers l'autre et pose le geste par-dessus ce que fait le corps (anim_flow.js) ; bousculé, l'autre encaisse.
function play(app, s, e) {
  const m = meshOf(app, s, e.a), o = meshOf(app, s, e.b), g = GEST[e.k], R = m && m.visible && m.userData.rig && m.userData.rig.flow ? m.userData.rig : null;
  if (!R || !g) return;
  if (o) faceToward(m, o.position.x, o.position.z);
  try { R.play(m, g); } catch (err) { return; } // geste absent du modèle : la réplique suffit
  if (e.k === 'shove' && o && o.visible) { const a = Math.atan2(m.position.x - o.position.x, m.position.z - o.position.z) - o.rotation.y; joltBody(o, Math.atan2(Math.sin(a), Math.cos(a)), 0.8); }
}

// Événements du cœur (main.js) : { t: 'spat', a, b, k, line, hero? }.
export function feedSpatFx(app, ev) {
  const s = app.state; if (!s || !app.ctx || typeof document === 'undefined') return;
  const me = s.playerIdx;
  for (const e of ev) {
    if (e.t !== 'spat') continue;
    play(app, s, e);
    if (!e.hero || e.b !== me || e.k !== 'threat') continue;
    const menu = spatChoices(s); if (!menu) continue;
    const n = getNpc(s, e.a, N), pl = plateOf(s, e.a); focusOn(app, e.a, 3, 2.4, { up: 0.4 });
    openDialog.sheet(app, { title: pl && pl.known ? pl.name : openDialog.roleFr(s, e.a), sub: 'te prend à partie', text: e.line, x: n.gridX, y: n.gridY, menu, bye: '',
      onPick: (k) => spatChoose(s, k).text });
  }
}
