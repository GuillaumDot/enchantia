// www/src/stair_ward.js — Le héros dans les escaliers des remparts, les gradins des palissades et l'échelle des tours : le même corps qui monte pour de bon
// que dans une maison (stair_walk.js), pris par le bouton ou en poussant vers les marches (stairFx.push) ; d'en haut, pousser vers la ville au droit de
// l'escalier le redescend. La simulation (ward_wall.goUp, goDown) change sa place à mi-hauteur ; en haut, rampart_fx.js reprend le corps là où il est.
// Le guet arrête toujours qui n'a pas la permission, avant la première marche. Pose aussi le geste de grimpe des échelles (stairWalk.ladder).
import { getNpc } from './state.js';
import { stairWalk } from './stair_walk.js';
import { stepRampartFx } from './rampart_fx.js';
import { useWard, findWardAction } from './interact_ward.js';
import { goDown, goUp, upOf } from './ward_wall.js';
import { postsOf, LIFT } from './ward_posts.js';
import { rampartOf, placeAt, outward, DECK } from './rampart.js';
import { resolveSoundAsset } from './native_bridge.js';
import { playAction } from './anim3d.js';

const C = 2, NEAR = 1.7, AIM = 0.6, N = {}, m2 = ([x, y], h) => [x * C, y * C, h];
const stone = (P) => (P.kind === 'city' || P.kind === 'fort' ? 'step_stone' : 'step_wood');

// Les places du parcours entre celle où il est et celle de l'escalier q (quatre au plus) : il suit le dallage, il ne coupe pas par le vide.
function along(P, k, q) {
  for (const nx of [P.M.nx, P.M.pv]) { const L = []; for (let j = k, n = 0; n < 5 && j >= 0; n++, j = nx[j]) { if (n) L.push(P.M.pos[j]); if (j === q.a) return L; } }
  return [P.M.pos[q.a]];
}
// Le chemin du corps par l'accès q du lieu P, dans le sens up, depuis la place k quand il descend (W de stairWalk).
function wayBy(app, P, id, q, up, k) {
  const ctx = app.ctx, snd = () => resolveSoundAsset(stone(P))(), D = stepRampartFx.deck, out = m2([q.x, q.y], 0);
  if (q.k === 'tower') {
    const T = stepRampartFx.towerOf(id, q.top[0], q.top[1]); if (!T) return null; const at = (z, h) => m2(placeAt(T, 0, z), h), L = [out, at(DECK.ladder + 0.5, 0), at(DECK.ladder, 0), at(DECK.ladder, 1), at(0, 1)];
    return { pts: up ? L.slice(1) : L.slice(0, 4).reverse(), H: LIFT.tower, up, yaw: T.rot + Math.PI, y: (x, z, h) => D(ctx, T, LIFT.tower, 9, x, z, h), snd: null, ward: 1 };
  }
  const A = q.acc, T = rampartOf.steps(A), [r0, r1] = stairWalk.ramp(T), L = [out, m2(A.foot, 0), r0, r1, m2(A.land, 1)], on = up ? [] : along(P, k, q), ps = up ? [A.p] : [A.p, P.M.pos[k].p, ...on.map((o) => o.p)];
  return { pts: up ? L.slice(1) : [...on.slice(0, -1).map((o) => m2([o.x, o.y], 1)), ...L.reverse()], H: A.h, up, steps: T, y: (x, z, h) => { const p = h < 1 ? A.p : D.on(ps, x, z); return D(ctx, p, p.h || A.h, T.n, x, z, h); }, snd, ward: 1 };
}

// it : le geste de findWardAction ('up', ou 'top' avec opt 'w_down'). Rend ce qu'il y a à dire tout de suite ; '' : il est en route. push : pris en poussant.
export function wardStair(app, it, opt, say, push) {
  const s = app.state, i = s.playerIdx, up = it.sub === 'up', go = () => useWard(s, i, it, opt), m = app.ctx && app.ctx.entityMeshes.get(getNpc(s, i, N).entityId);
  if (stairWalk.busy(app)) { stairWalk.go(app); return ''; } if (!m || s.net || typeof document === 'undefined') return go().text; // invité : l'hôte le met en haut tout de suite, le corps suit
  const no = up ? useWard.halt(s, i, it) : ''; if (no) return no;
  const u = upOf(s, i), id = it.p, P = postsOf(s, id), q = up ? it.post : exitOf(s, P, u), W = q && wayBy(app, P, id, q, up, u ? u.k : -1); if (!W) return go().text;
  W.push = push; W.back = () => ({ ok: up ? goDown(s, i) : goUp(s, i, id, q) }); if (!up) stepRampartFx.drop(app, m);
  stairWalk(app, m, W, () => { const r = go(); if (say) say(app, r.text); return r; }); return '';
}
// L'accès par où l'on descend d'ici : celui de la tour, ou le plus proche sur le parcours (ward_wall.goDown prend le même).
function exitOf(s, P, u) {
  if (!u) return null; if (u.k < 0) return P.ups.find((o) => o.k === 'tower' && o.x === u.bx && o.y === u.by) || null;
  const q = goDown.near(s, u) && goDown.exit(P, u.k); return q || null;
}
// Le stick pousse vers (dx, dy) sans pouvoir avancer : vers les marches depuis leur pied, vers la ville depuis le haut. { it, opt } ou null.
export function bumpWard(s, i, dx, dy) {
  if (!s.wd || s.combat || s.net) return null; const p = getNpc(s, i, N), x = p.gridX, y = p.gridY, u = upOf(s, i), l = Math.hypot(dx, dy) || 1, aim = (a, b) => (dx * a + dy * b) / l / (Math.hypot(a, b) || 1) > AIM;
  if (!u) { const it = findWardAction(s, p); if (!it || it.sub !== 'up') return null; const q = it.post, t = q.k === 'tower' ? q.top : q.acc.foot, w = q.acc ? outward(q.acc) : null; return aim(t[0] - x, t[1] - y) || (w && aim(w[0], w[1])) ? { it, opt: '' } : null; } // vers le pied des marches, ou droit contre le mur qui les porte
  const P = postsOf(s, u.p), q = exitOf(s, P, u), it = { kind: 'ward', sub: 'top', p: u.p, x, y }; if (!q) return null;
  if (q.k === 'tower') return aim(q.x - x, q.y - y) ? { it, opt: 'w_down' } : null;
  const o = P.M.pos[u.k], a = P.M.pos[q.a], [nx, ny] = outward(o); return Math.hypot(a.x - o.x, a.y - o.y) <= NEAR && aim(-nx, -ny) ? { it, opt: 'w_down' } : null;
}

// À l'échelle : le geste de grimpe, figé quand il s'arrête sur un barreau.
stairWalk.ladder = (mesh, V, on) => {
  const u = mesh.userData, R = u.rig && u.rig.flow ? u.rig : null; if (!R || !R.has('climb_up')) return;
  if (on) { V.auto0 = u.auto; u.auto = false; R.play(mesh, 'climb_up'); u.anim = u.actOn = 'climb_up'; } else { u.auto = V.auto0; playAction(mesh, 'idle'); }
};
stairWalk.ladder.hold = (mesh, still) => { const F = mesh.userData.rig && mesh.userData.rig.flow; if (F && still) { F.hs = Math.max(F.hs || 0, 0.05); F.hsK = 0.001; } };
wardStair.way = wayBy;
