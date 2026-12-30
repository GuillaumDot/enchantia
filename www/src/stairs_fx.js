// www/src/stairs_fx.js — Monter et descendre à l'écran, à pied : le héros va au bas de la volée, la monte, et le niveau d'à côté est là quand il est à
// mi-hauteur (stair_walk.js), son nom au bandeau, des pas sur les marches. Le changement lui-même est fait par la simulation (stairs.useStair,
// levels.js). On le prend par le bouton, ou en poussant contre la volée quand on est au pied (stairFx.push). Du repaire vers l'égout : un fondu.
import { fadeTransition } from './gfx_camera.js';
import { useRoom } from './room_use.js';
import { resolveSoundAsset } from './native_bridge.js';
import { roomById, roomAt } from './interiors.js';
import { getNpc } from './state.js';
import { findStair, bumpStair } from './stairs.js';
import { levelRise } from './gfx_level.js';
import { stepInteriorFx } from './gfx_interior.js';
import { stairWalk } from './stair_walk.js';
import { loadAsset } from './asset_manifest.js';

const MS = 260, N = {};
const say = (app, m) => { const t = app.hud && app.hud.toast; if (!t || !m) return; t.textContent = m; t.classList.add('on'); clearTimeout(app.stairTT); app.stairTT = setTimeout(() => t.classList.remove('on'), 2400); };
const steps = (r, n) => { const k = /temple|chapel|castle|keep|barracks|prison/.test(r.type) || r.lv < 0 ? 'step_stone' : 'step_wood', f = resolveSoundAsset(k); for (let i = 0; i < n; i++) setTimeout(() => f(), 260 + i * 230); };

// it : le geste de findStair ; opt : stup | stdn au menu. Un seul escalier à la fois : un second appui pendant qu'il monte ne compte pas.
export function stairFx(app, it, opt) {
  const s = app.state, r = roomById(it.rid), o = opt || it.sub, go = () => { app.stairOn = 0; const q = useRoom(s, s.playerIdx, it, o); if (q.ok) { app.move = null; if (app.ctx) stepInteriorFx(app, 0); } say(app, q.text); return q; };
  if (!r || app.stairOn || stairWalk.busy(app)) return ''; if (typeof document === 'undefined') return go().text;
  const up = o === findStair.UP, k = r.lv + (up ? 1 : -1), m = app.ctx && app.ctx.entityMeshes.get(getNpc(s, s.playerIdx, N).entityId), W = m && (up || o === findStair.DOWN) && roomAt.level(r, k) ? findStair.way(r, Math.min(k, r.lv), up) : null;
  if (!W) { app.stairOn = 1; app.move = null; steps(r, 4); fadeTransition(() => { if (go().ok && app.ctx && app.ctx.cam) app.ctx.cam.tx = undefined; }, '#000', MS); return ''; }
  for (const q of new Set(r.levels.get(k).items.map((i) => i.k))) loadAsset(q); // les meubles de l'autre niveau se chargent pendant la montée : ils sont là quand il arrive
  const lo = Math.min(k, r.lv); W.up = up; W.flat = lo < 0; W.H = lo < 0 ? (r.levels.get(lo).h || 2.4) + 0.3 : levelRise(r, lo + 1) - levelRise(r, lo); steps(r, W.yaw === undefined ? 6 : 5); stairWalk(app, m, W, go); return '';
}
// input_move.js : le stick pousse vers (dx, dy), ok : le pas s'est fait. Contre la volée, on la prend ; arrivé en haut, on ne repart qu'après avoir relâché ou bougé.
stairFx.push = (app, J, ok, dx, dy) => {
  if (ok) { J.st = 0; return false; } if (J.st) return false;
  const b = bumpStair(app.state, app.state.playerIdx, dx, dy); if (!b) return false; J.st = 1; J.acc = 0; J.path = null; stairFx(app, b.it, b.opt); return true;
};
