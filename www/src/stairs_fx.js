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
import { wardStair, bumpWard } from './stair_ward.js';
import './stair_folk.js'; // les habitants dans l'escalier


const MS = 260, N = {};
const say = (app, m) => { const t = app.hud && app.hud.toast; if (!t || !m) return; t.textContent = m; t.classList.add('on'); clearTimeout(app.stairTT); app.stairTT = setTimeout(() => t.classList.remove('on'), 2400); };
const tread = (r) => { const k = /temple|chapel|castle|keep|barracks|prison/.test(r.type) || r.lv < 0 ? 'step_stone' : 'step_wood'; return () => resolveSoundAsset(k)(); };
const storey = (r, lo) => (lo < 0 ? (r.levels.get(lo).h || 2.4) + 0.3 : levelRise(r, lo + 1) - levelRise(r, lo)); // m du plancher lo à celui du dessus

// it : le geste de findStair ; opt : stup | stdn au menu. Un seul escalier à la fois : un second appui pendant qu'il monte ne compte pas.
export function stairFx(app, it, opt, push) {
  const s = app.state, r = roomById(it.rid), o = opt || it.sub, go = (way = o) => { app.stairOn = 0; const q = useRoom(s, s.playerIdx, it, way); if (q.ok) { app.move = null; if (app.ctx) stepInteriorFx(app, 0); } say(app, q.text); return q; };
  if (stairWalk.busy(app)) stairWalk.go(app); if (!r || app.stairOn || stairWalk.busy(app)) return ''; // arrêté sur une marche : le bouton l'emmène au bout
  if (typeof document === 'undefined') return go().text;
  const up = o === findStair.UP, k = r.lv + (up ? 1 : -1), m = app.ctx && app.ctx.entityMeshes.get(getNpc(s, s.playerIdx, N).entityId), W = m && (up || o === findStair.DOWN) && roomAt.level(r, k) ? findStair.way(r, Math.min(k, r.lv), up) : null;
  if (!W) { app.stairOn = 1; app.move = null; for (let i = 0, f = tread(r); i < 4; i++) setTimeout(f, 260 + i * 230); fadeTransition(() => { if (go().ok && app.ctx && app.ctx.cam) app.ctx.cam.tx = undefined; }, '#000', MS); return ''; }
  for (const q of new Set(r.levels.get(k).items.map((i) => i.k))) loadAsset(q); // les meubles de l'autre niveau se chargent pendant la montée : ils sont là quand il arrive
  const lo = Math.min(k, r.lv); W.up = up; W.flat = lo < 0; W.H = storey(r, lo); W.snd = tread(r); W.push = push; W.back = () => go(up ? findStair.DOWN : findStair.UP); const c = findStair.round(r, m.position.x, m.position.z); if (c) W.pts.unshift([c[0], c[1], up ? 0 : 1]); stairWalk(app, m, W, () => go()); return '';
}
const aim = (app, J, dx, dy) => { const c = app.ctx, v = J.raw; if (!v || !c || c.rotA === undefined) return [dx, dy]; const k = Math.cos(c.rotA), q = Math.sin(c.rotA); return [v.x * k + v.y * q, v.y * k - v.x * q]; }; // la vraie direction du pouce, pas la huitième de tour la plus proche : un peu à gauche, il descend
// input_move.js : le stick pousse vers (dx, dy), ok : le pas s'est fait. Contre la volée, on la prend ; arrivé en haut, on ne repart qu'après avoir relâché ou bougé.
stairFx.push = (app, J, ok, dx, dy) => {
  if (ok) { J.st = 0; return false; } if (J.st) return false;
  const s = app.state, b = bumpStair(s, s.playerIdx, ...aim(app, J, dx, dy)), w = b ? null : bumpWard(s, s.playerIdx, dx, dy); if (!b && !w) return false; J.st = 1; J.acc = 0; J.path = null;
  if (b) stairFx(app, b.it, b.opt, [dx, dy]); else say(app, wardStair(app, w.it, w.opt, say, [dx, dy])); return true;
};
stairFx.ward = (app, it) => (it.sub === 'up' || it.opt === 'w_down' ? wardStair(app, it, it.opt, say) : null); // le bouton, au pied d'un rempart ou d'une tour, et « Descendre » d'en haut
stairFx.aim = (J, s, x, y) => (J.st ? null : bumpStair.aim(s, s.playerIdx, x, y)); // de biais devant l'escalier (input_move.js) ; J.st : il en sort
stairWalk.folk.take.storey = storey;
