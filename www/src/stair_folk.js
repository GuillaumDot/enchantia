// www/src/stair_folk.js — Les habitants dans l'escalier de la maison ouverte. La simulation fait passer un être d'un niveau à l'autre d'un seul pas
// (room_walk.takeStair : sa case se replie, fold.js) ; ici son corps fait le chemin, comme le héros (stair_walk.js) : celui qui part gravit la volée ou
// s'enfonce dans la trémie avant de disparaître, celui qui arrive en descend ou en sort. Le changement se voit à sa cible, qui saute d'un repère à
// l'autre (crochet loco.stepLocomotion.band). Quand c'est le héros qui change de niveau, tout le monde change de repère : personne ne marche.
// u.vlt.folk : il reste dessiné le temps de la montée (npc_life.js). Rien n'est écrit dans la partie.
import { stepLocomotion } from './loco.js';
import './gfx_twin.js';
import { getNpc } from './state.js';
import { MATH_CAPS } from './data_world.js';
import { levelOf, realX } from './fold.js';
import { roomAt } from './interiors.js';
import { findStair } from './stairs.js';
import { stairWalk } from './stair_walk.js';

const FL = MATH_CAPS.FLAGS, N = {}, F = { app: null, key: '', hold: 0, on: new Set() }, HOLD = 0.5, CUT = 0.9; // s après un changement de niveau du héros ; part de la montée où celui qui part n'est plus dans la pièce
const shown = (app) => (app.rooms && app.rooms.A && app.rooms.A.r) || null, keyOf = (r) => (r ? r.id + ':' + (r.lv | 0) : '');

// À chaque image, avant le rendu (stairWalk.step) : le niveau montré a-t-il changé, qui doit être lâché ?
stairWalk.folk = (app, dt) => {
  F.app = app; const r = shown(app), k = keyOf(r); F.hold = Math.max(0, F.hold - dt); if (k !== F.key) { F.key = k; F.hold = HOLD; }
  for (const V of F.on) {
    const u = V.mesh.userData, s = app.state, n = V.s === s ? getNpc(s, V.n, N) : null; V.t += dt;
    if (n) V.no = !!V.W.from === (levelOf(n.gridX) !== null); // il a changé d'avis en chemin : il rebrousse chemin
    if (V.end || V.t > 1 || V.key !== k || u.vlt !== V || !n || n.entityId !== V.id || !(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.COMBAT || (V.W.from ? false : Math.abs(V.h - (V.W.up ? 0 : 1)) > CUT)) stairWalk.leave(V);
  }
};

// Le corps m, à p, a pour cible tx (m) : sa case vient de se replier (il part) ou de se déplier (il arrive). true : il prend l'escalier.
function take(m, tx) {
  const app = F.app, r = app && shown(app), u = m.userData; if (!r || !r.stair || F.hold > 0 || u.vlt || u.beast || u.seat) return false;
  const s = app.state, i = (u.entityId | 0) - 1, n = i >= 0 && i < s.npcCount && i !== s.playerIdx ? getNpc(s, i, N) : null; if (!n || n.entityId !== u.entityId || !(n.bitFlags & FL.ALIVE) || n.bitFlags & FL.COMBAT || roomAt(n.gridX, n.gridY) !== r) return false;
  const c = r.stair, p = m.position, to = levelOf(n.gridX), was = levelOf(Math.round(p.x / 2)), out = to !== null, k = out ? to : was, x = realX(n.gridX); if (k === null || (out && was !== null) || Math.abs(k - (r.lv | 0)) !== 1) return false;
  if (Math.max(Math.abs(x - c.x), Math.abs(n.gridY - c.y)) > 2 || (out ? Math.hypot(p.x - c.x * 2, p.z - c.y * 2) > 4 || roomAt(Math.round(p.x / 2), Math.round(p.z / 2)) !== r || !m.visible : false)) return false; // il part d'où on le voit, dans la pièce
  const lo = Math.min(k, r.lv | 0), up = out ? k > r.lv : k < r.lv, W = roomAt.level(r, lo) && findStair.way(r, lo, up); if (!W) return false;
  u.hide = false; W.up = up; W.H = take.storey(r, lo); W.folk = 1; W.hi = up !== out; W.from = !out; W.after = (V) => { F.on.delete(V); if (Math.abs(V.mesh.position.x - V.mesh.userData.mv.tx) > 2048) { V.mesh.position.x = V.mesh.userData.mv.tx; V.mesh.visible = false; } }; // hi : le sol dessiné est celui du haut
  if (!out) { const o = W.pts[0]; p.x = o[0]; p.z = o[1]; m.rotation.y = Math.atan2(W.pts[1][0] - o[0], W.pts[1][1] - o[1]); u.off = null; u.lift = 0; }
  const V = stairWalk(app, m, W, null); V.auto = true; V.n = i; V.id = n.entityId; V.key = F.key; F.on.add(V); return true;
}
take.storey = () => 3; // posé par stairs_fx.js : la hauteur de l'étage

// Un obstacle enjambé à l'étage, hors de vue, n'a pas été joué : ce geste perdu se clôt (vault_fx.js), sinon il ne reprend pas l'escalier.
const twin = stepLocomotion.band;
stepLocomotion.band = (m, mv, tx, h) => { const V = m.userData.vlt; if (V && V.W && V.W.folk) return 0; if (V && !V.W && V.step) V.step(m, tx, m.position.z, 1 / 60, h); if (take(m, tx)) return 0; return twin ? twin(m, mv, tx, h) : 0; };
stairWalk.folk.take = take;
