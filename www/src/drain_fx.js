// www/src/drain_fx.js — Descendre dans l'égout et en remonter, à l'écran. Par une bouche de bourg, comme par celles du souterrain : le héros soulève la grille
// et l'écran noircit (sewer_fx.sewerRun) ; en bas, l'échelle le ramène dans la rue, où la grille retombe derrière lui. Le passage est fait par la
// simulation (drain_walk.useDrain) au plus noir du fondu. Quand un autre passe (dormeur, garde, voleur), sa grille bouge et on entend l'échelle.
//   drainFx(app, it, pm) -> ce qui l'empêche, ou ''        feedDrainFx(app, ev) : les événements du cœur (main.onEvents)
import { getNpc } from './state.js';
import { veil } from './gfx_veil.js';
import { playAt } from './audio.js';
import { useDrain, mouthOfAct, under } from './drain_walk.js';
import { drainOf, drainUnit } from './drain_map.js';
import { drainDepth, levelOf } from './drain_water.js'; import { stepElemAudio } from './audio_elem.js';
import { sewerRun } from './sewer_fx.js';
import { playGesture } from './anim_live.js';
import { stepMineGfx } from './gfx_mine.js';
import { stepDrainGfx } from './gfx_drain.js';

const N = {}, MS = 320, NEAR = 22;
stepMineGfx.deep = stepDrainGfx; // sous les mines, c'est l'égout qui se dessine
// Le lieu d'arrivée est prêt : le monde resynchronisé, et l'égout bâti autour du héros s'il est en bas (défait s'il est remonté).
const ready = (app) => () => { const c = app.ctx, s = app.state; if (!c || c.needsResync) return false; const A = app.drainG; return under(getNpc(s, s.playerIdx, N).gridX) ? !!A && !A.todo : !A; };
sewerRun.veil = (app, fn) => veil(fn, ready(app), { ms: 420, text: 'Vous descendez…' });
// Le bruit de l'eau qui court (audio_elem.js) : il porte à quelques pas de la rigole et enfle quand elle monte. FLOW : gain au plus fort.
const FLOW = 0.2, EAR = [-4, -2, 0, 2, 4];
stepElemAudio.sewer = (s, p) => { const U = drainUnit.at(s, p.gridX, p.gridY); if (!U) return 0; let k = 0; for (const a of EAR) for (const b of EAR) if (drainDepth(s, p.gridX + a, p.gridY + b) > 0.03) k = Math.max(k, 1 - Math.max(Math.abs(a), Math.abs(b)) / 6); return k * Math.min(1, 0.3 + levelOf(s, U.id) * 1.1) * FLOW; };

export function drainFx(app, it, pm) {
  if (it.sub === 'in') return sewerRun(app, it, pm, 'ug_in'); const s = app.state; if (app.drainOn) return ''; const no = useDrain.no(s, s.playerIdx, it); if (no) { sewerRun.say(app, no); return ''; }
  const q = it.sub === 'out' ? mouthOfAct(s, it) : null, go = () => { app.drainOn = 0; const r = useDrain(s, s.playerIdx, it); if (r.ok && it.sub !== 'dig' && it.sub !== 'find' && app.ctx) { app.ctx.cam.tx = undefined; app.move = null; app.ctx.needsResync = true; if (q) sewerRun.swing(app, q, 0, -1.6, 0.9); } sewerRun.say(app, r.text); return r; }; // cam.tx : la caméra se pose d'un coup de l'autre côté
  if (typeof document === 'undefined') return go().text; if (it.sub === 'dig' || it.sub === 'find') { if (app.onInteract) app.onInteract('ug_dig', it); if (pm) playGesture(app, pm, it, 'ug_dig', 'loot_chest', it.x * 2, pm.position.y, it.y * 2, null); go(); return ''; } // des pierres ôtées une à une, une fouille (drain_finds.js) : pas de fondu
  app.drainOn = 1; app.move = null; sewerRun.steps(); veil(go, ready(app), { ms: MS, text: it.sub === 'out' ? 'Vous remontez au jour…' : '' }); return '';
}

export function feedDrainFx(app, ev) {
  const s = app.state; let k = 0; if (!app.ctx || !s || s.playerIdx < 0) return 0;
  for (const e of ev) {
    if (e.t !== 'drain_hop') continue; const p = getNpc(s, s.playerIdx, N), low = under(p.gridX), f = drainOf.foot(e), x = low ? f[0] : e.x; if (Math.max(Math.abs(x - p.gridX), Math.abs(e.y - p.gridY)) > NEAR) continue; k++;
    if (!low) sewerRun.swing(app, { sew: true, id: e.q, m: /^m\d$/.test(e.q) ? +e.q[1] : undefined }, 0, -1.6, 0.7); playAt('syn_mat_metal', x * 2, 0.4, e.y * 2, low ? 0.35 : 0.25, 0.8);
  }
  return k;
}
