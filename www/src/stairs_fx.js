// www/src/stairs_fx.js — Monter et descendre à l'écran : le héros se tourne vers l'escalier et s'y engage, fondu au noir, et le niveau d'à côté est là,
// son nom au bandeau. Le changement lui-même est fait par la simulation (stairs.useStair, levels.js) au plus noir du fondu. Des pas sur les marches.
import { fadeTransition } from './gfx_camera.js';
import { useRoom } from './room_use.js';
import { resolveSoundAsset } from './native_bridge.js';
import { roomById } from './interiors.js';

const MS = 260;
const say = (app, m) => { const t = app.hud && app.hud.toast; if (!t || !m) return; t.textContent = m; t.classList.add('on'); clearTimeout(app.stairTT); app.stairTT = setTimeout(() => t.classList.remove('on'), 2400); };
const steps = (r, n) => { const k = /temple|chapel|castle|keep|barracks|prison/.test(r.type) || r.lv < 0 ? 'step_stone' : 'step_wood', f = resolveSoundAsset(k); for (let i = 0; i < n; i++) setTimeout(() => f(), 60 + i * 170); };

// it : le geste de findStair ; opt : stup | stdn au menu. Un seul escalier à la fois : un second appui pendant le fondu ne compte pas.
export function stairFx(app, it, opt) {
  const s = app.state, r = roomById(it.rid), go = () => { app.stairOn = 0; const q = useRoom(s, s.playerIdx, it, opt || it.sub); if (q.ok) { if (app.ctx && app.ctx.cam) app.ctx.cam.tx = undefined; app.move = null; } say(app, q.text); return q; }; // cam.tx : la caméra se pose d'un coup sur le nouveau plancher
  if (!r || app.stairOn) return ''; const dom = typeof document !== 'undefined'; if (!dom) return go().text;
  app.stairOn = 1; app.move = null; steps(r, 4); fadeTransition(go, '#000', MS); return '';
}
