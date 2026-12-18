// www/src/boost_fx.js — La courte échelle vue (rendu ; règle dans climb_boost.js, le grimpeur joue boost_step par climb_fx.js) : le
// porteur vient se placer derrière le grimpeur, face à la paroi (u.lng, 0,55 m dans le dos de celui qui monte ; jamais le héros, qui
// garde ses pas), joue boost_stirrup (étrier, poids reçu, poussée) en le regardant, puis revient à sa place quand la poussée est finie.
// Appelé à chaque image par climb_fx.stepClimbFx. Importe climb_tired.js (pendu au faîte à bout de souffle).
import './climb_tired.js';
import { MATH_CAPS } from './data_world.js';
import { holdLook } from './body_focus.js';
import { getNpc } from './state.js';

const CM = MATH_CAPS.CELL_M, ON = new Map(), N = {};
export const BOOSTFX = Object.freeze({ back: 0.55, max: 2.4, go: 0.4, out: 0.5, clip: 'boost_stirrup' });

// Chaque image : s.up.on (les grimpeurs), M = ctx.entityMeshes.
export function stepBoostFx(s, M, dt) {
  const on = s && s.up && s.up.on; if (!M) return;
  if (on) for (const k in on) {
    const c = on[k]; if (!(c && c.bst > 0 && c.bj >= 0) || ON.has(c)) continue;
    const K = M.get(c.bj + 1), m = M.get(+k + 1); if (!K || !m || !K.userData.rig) continue;
    const u = K.userData, hero = c.bj === s.playerIdx, B = { c, K, m, j: c.bj, t: 0, f: 0, own: !hero, L: u.bsL || (u.bsL = [0, 0]) };
    if (B.own && !u.lgo && (!u.lng || u.lng === u.bsL)) u.lng = u.bsL; else B.own = false;
    if (u.rig.has(BOOSTFX.clip)) u.rig.play(K, BOOSTFX.clip); holdLook(K, { m, sec: c.bst + 0.4, pri: 2, face: true }); ON.set(c, B);
  }
  for (const [c, B] of ON) {
    const u = B.K.userData, live = c.bst > 0 && !!B.K.parent && !!B.m.parent; B.t += dt;
    B.f = live ? Math.min(1, B.f + dt / BOOSTFX.go) : Math.max(0, B.f - dt / BOOSTFX.out);
    if (B.own && u.lng === B.L) {
      const nx = c.x0 - c.x, ny = c.y0 - c.y, d = Math.hypot(nx, ny) || 1, o = getNpc(s, B.j, N); // c.bj tombe à -1 à la fin de la poussée
      const bx = B.m.position.x + (nx / d) * BOOSTFX.back, bz = B.m.position.z + (ny / d) * BOOSTFX.back;
      let ox = bx - o.gridX * CM, oz = bz - o.gridY * CM; const r = Math.hypot(ox, oz); if (r > BOOSTFX.max) { ox *= BOOSTFX.max / r; oz *= BOOSTFX.max / r; }
      const e = B.f * B.f * (3 - 2 * B.f); B.L[0] = ox * e; B.L[1] = oz * e;
    }
    if (!live && B.f <= 0) { if (u.lng === B.L) u.lng = null; B.L[0] = B.L[1] = 0; ON.delete(c); }
  }
}
