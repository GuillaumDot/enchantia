// www/src/rampart_fx.js — Le corps de qui se tient sur le rempart (rendu). La simulation (ward_wall.js) dit sur quelle place il est ; ici il y
// va vraiment : il monte les marches une à une, marche au milieu du dallage à la hauteur de la pierre dessinée (qui suit la pente du
// terrain : found.fitOf), traverse les tours, prend l'échelle jusqu'à la plate-forme ou pour passer au-dessus d'un portail, redescend au
// pied du mur. Le héros suit le même chemin. Un guetteur tué là-haut bascule du côté de la ville. La cible du corps passe par u.off (loco.js),
// sa hauteur par u.lift. Rien n'est écrit dans la partie. Appelé par ward_fx.stepWardFx ; lit rampart (parcours), ward_wall (qui, où).
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { groundSmooth, stepLocomotion } from './loco.js';
import { fitOf } from './found.js';
import { footOf } from './gfx_found.js';
import { playAction } from './anim3d.js';
import { placeById } from './ward.js';
import { postsOf, LIFT } from './ward_posts.js';
import { placeAt, routeTo, rampartOf, DECK } from './rampart.js';
import { stairWalk } from './stair_walk.js';
import './climb_fx.js'; // les gestes de grimpe (LIB), pour les échelles

const C = MATH_CAPS.CELL_M, ALIVE = MATH_CAPS.FLAGS.ALIVE, N = {}, R2 = Math.hypot;
const V = Object.freeze({ ladder: 0.9, min: 0.7, walk: 1.7, step: 1.3, run: 3.4, hero: 5, near: 0.45, ease: 10, g: 9.81, far: 7 }); // m/s ; near : m, passage d'un point au suivant sans s'arrêter ; far : m, au-delà le corps est posé d'un coup
const FP0 = Object.freeze({ x0: -1.95, x1: 1.95, z0: -0.8, z1: 0.8 });

// Altitude du pied de la pièce p sous le point du monde (x, z) en mètres ; hors de la pièce : celle de son bout.
function baseAt(grid, p, x, z) {
  let F = p.fit; const fp = F && F.fp ? F.fp : footOf.known(p.key);
  if (!F || (!F.fp && fp)) { F = p.fit = fitOf(grid, p.key, p.x, p.y, p.rot, fp || FP0, p.sx || 1, 1, {}); F.fp = fp; }
  const lx = (x - p.x * C) * Math.cos(p.rot) - (z - p.y * C) * Math.sin(p.rot);
  return F.y + F.k * Math.max(-p.hl, Math.min(p.hl, lx));
}
const inside = (p, x, z) => Math.abs((x - p.x * C) * Math.cos(p.rot) - (z - p.y * C) * Math.sin(p.rot)) <= p.hl + 0.02;

// Altitude à la part h (0 au sol, 1 en haut) d'une montée de H mètres, n marches, contre la pièce p : le sol au pied, puis la pierre, qui suit la pente.
function deck(ctx, p, H, n, x, z, h) { const g = groundSmooth(ctx.hmap, x, z), w = Math.min(1, h * n); return w <= 0 ? g : g * (1 - w) + (baseAt(ctx.grid, p, x, z) + h * H) * w; }
deck.on = (ps, x, z) => ps.find((p) => inside(p, x, z)) || ps[0];
// Dans l'accès A : la rampe que suit le corps (soft), ou la marche sous un pied.
function flight(ctx, A, x, z, soft) { const T = rampartOf.steps(A), h = stairWalk.rise(T, x, z, soft); return deck(ctx, A.p, A.h, T.n, x, z, h === null ? Math.round(stairWalk.rise(T, x, z, true)) : h); }

// Points du chemin { x, z (m), h (m sur la pièce p, ou sur le sol), p, up (échelle ou marches), st (l'accès dont il prend les marches) } ajoutés à la file de f.
const add = (f, at, h, p, up = false, st = null) => { f.q.push({ x: at[0] * C, z: at[1] * C, h, p, up, st }); };
function between(f, a, b, hiA, hiB) { // de la place a à la place b du parcours (rampart.routeTo)
  const T = a.p.k === 'tower' && (hiA || b.p.k === 'gate') ? a.p : b.p.k === 'tower' ? b.p : a.p, r = routeTo(a, b, hiA, hiB);
  r.forEach((w, i) => add(f, w, w[2], i === r.length - 1 && !(a === b && hiB) && !hiB ? b.p : r.length > 1 ? T : b.p, w[3] === 'climb'));
}
// La tour de guet seule (village, repaire) : la pièce posée sur cette case.
const TOWERS = new Map();
function towerOf(id, x, y) {
  const k = id + ':' + x + ',' + y; if (TOWERS.has(k)) return TOWERS.get(k);
  const t = placeById(id), q = t && (t.props || []).find((p) => p.k === 'watchtower_z2' && Math.round(p.x) === x && Math.round(p.y) === y), T = q ? { k: 'tower', key: q.k, x: q.x, y: q.y, rot: q.rot || 0, sx: 1, hl: DECK.through } : null;
  TOWERS.set(k, T); return T;
}
const accOf = (P, u) => { const q = P.ups.find((o) => o.k === 'ronde' && o.x === u.bx && o.y === u.by); return q ? q.acc : null; };
function climb(f, P, u) { // du pied de l'accès jusqu'à sa place
  if (u.k < 0) { const T = f.T; add(f, placeAt(T, 0, DECK.ladder + 0.5), 0, null); add(f, placeAt(T, 0, DECK.ladder), 0, null); add(f, placeAt(T, 0, DECK.ladder), LIFT.tower, T, true); add(f, placeAt(T, 0, 0), LIFT.tower, T); return; }
  const A = accOf(P, u), o = P.M.pos[u.k]; if (!A) return add(f, [o.x, o.y], o.h, o.p);
  add(f, A.foot, 0, null); add(f, A.land, A.h, A.p, true, A); add(f, [o.x, o.y], o.h, o.p);
}
function leave(f, P, u) { // de sa place jusqu'au sol
  if (f.k < 0) { const T = f.T; if (!T) return; add(f, placeAt(T, 0, DECK.ladder), LIFT.tower, T); add(f, placeAt(T, 0, DECK.ladder), 0, null, true); }
  else { const A = accOf(P, u); if (!A) return; if (f.hi) between(f, P.M.pos[f.k], P.M.pos[f.k], 1, 0); add(f, A.land, A.h, A.p); add(f, A.foot, 0, null, true, A); }
  add(f, [u.bx, u.by], 0, null);
}

// Hauteur du corps le long du trajet vers w, au point (x, z) : sur la pièce où il est, ou au prorata des marches.
function altitude(ctx, f, w, x, z) {
  if (w.st) return flight(ctx, w.st, x, z, true);
  const to = w.p ? baseAt(ctx.grid, w.p, x, z) + w.h : groundSmooth(ctx.hmap, x, z) + w.h;
  if (w.up) { const t = f.len > 0.35 ? Math.max(0, Math.min(1, 1 - R2(w.x - x, w.z - z) / f.len)) : 1; return f.y0 + (to - f.y0) * t; }
  const a = f.last; return a && a.p && w.p !== a.p && !(w.p && inside(w.p, x, z)) ? baseAt(ctx.grid, a.p, x, z) + a.h : to;
}

// Une image pour un corps en haut (u : son état, ou null s'il est redescendu et finit son chemin). Rend faux quand il a fini.
function step(app, m, n, u, f, dt, hero) {
  const ctx = app.ctx, U = m.userData, mv = stepLocomotion.mv(m), p = m.position; let w = f.q[0];
  if (!w) { if (!u) return false; w = f.last; if (!w) return false; }
  if (f.w !== w) { f.w = w; f.len = R2(w.x - p.x, w.z - p.z); f.y0 = f.y; }
  const lad = w.up && f.len <= 0.35, d = R2(w.x - p.x, w.z - p.z); let y = altitude(ctx, f, w, p.x, p.z), done = d < 0.06;
  if (lad) { const v = V.ladder * (f.q.length > 5 ? 2 : 1) * dt, e = y - f.y; f.y += Math.max(-v, Math.min(v, e)); done = Math.abs(e) <= v; }
  else { f.y += (y - f.y) * Math.min(1, dt * V.ease * (w.up ? 2 : 1)); if (!w.up && f.q[1] && !(f.q[1].up && R2(f.q[1].x - w.x, f.q[1].z - w.z) < 0.35)) done = d < V.near; }
  if (lad !== f.lad) { f.lad = lad; const R = U.rig && U.rig.flow ? U.rig : null; U.auto = lad ? false : f.auto; U.faceLock = lad; if (lad && R && R.has('climb_up')) { R.play(m, 'climb_up'); U.anim = U.actOn = 'climb_up'; } else if (!lad && R) playAction(m, 'idle'); }
  if (lad && f.ry !== undefined) mv.yaw = f.ry; // face à l'échelle
  if (w.st) { const T = f.tr || (f.tr = { g: 0, at: null }); if (T.A !== w.st) { T.A = w.st; T.at = (x, z) => flight(ctx, T.A, x, z); } T.g = w.p ? 0.6 : -0.6; U.tread = T; } else if (U.tread) U.tread = null; // chaque pied sur sa marche (foot_plant.js)
  let L = d; for (let k = 1; k < f.q.length; k++) L += R2(f.q[k].x - f.q[k - 1].x, f.q[k].z - f.q[k - 1].z);
  U.vmax = w.st && !f.run ? V.step : hero ? Math.min(V.hero, Math.max(1.6, L / 0.4)) : Math.max(V.min, Math.min(f.run ? V.run : V.walk + Math.max(0, L - 5), L / (0.3 + (u ? u.w : 0) * 0.1)));
  if (!U.off || U.off.talk) U.off = [0, 0]; U.off[0] = w.x - n.gridX * C; U.off[1] = w.z - n.gridY * C;
  U.lift = mv.lift = f.y - groundSmooth(ctx.hmap, p.x, p.z);
  if (done && f.q.length) { f.last = f.q.shift(); const q = f.q[0]; if (q && q.up && q.p && R2(q.x - w.x, q.z - w.z) < 0.35) f.ry = q.p.rot + (f.last.p ? 0 : Math.PI); else if (q && q.up && f.last.p) f.ry = f.last.p.rot + Math.PI; }
  return true;
}

function fall(m, n, f, dt) { // il bascule : une parabole jusqu'à la case où il gît
  const U = m.userData, p = m.position; if (!f.ft) { f.ft = 0.01; f.x0 = p.x; f.z0 = p.z; f.h0 = Math.max(0.1, (U.mv && U.mv.lift) || 0); }
  f.ft += dt; const T = Math.sqrt(2 * f.h0 / V.g), k = Math.min(1, f.ft / T); U.faceLock = true; U.vmax = 12;
  U.off = [(f.x0 - n.gridX * C) * (1 - k), (f.z0 - n.gridY * C) * (1 - k)]; U.lift = f.h0 * (1 - k * k); if (U.mv) U.mv.lift = U.lift;
  return k < 1;
}
function free(m, f) { const U = m.userData; U.off = null; U.tread = null; U.lift = 0; if (U.mv) U.mv.lift = 0; U.faceLock = false; U.auto = f.auto; U.vmax = f.vmax; if (f.lad && U.rig && U.rig.flow) playAction(m, 'idle'); }

// Il sort de l'escalier ou de l'échelle (stair_ward.js), déjà à hauteur : il n'a plus qu'à gagner sa place.
function landed(ctx, f, P, u, m) {
  const p = m.position, A = u.k >= 0 ? accOf(P, u) : null, q = A ? A.land : f.T ? [f.T.x, f.T.y] : null, w = q && { x: q[0] * C, z: q[1] * C, h: A ? A.h : LIFT.tower, p: A ? A.p : f.T, up: false, st: null };
  if (!w || !m.visible || R2(p.x - w.x, p.z - w.z) > 0.6 || Math.abs(p.y - baseAt(ctx.grid, w.p, p.x, p.z) - w.h) > 0.5) return false;
  const o = A && P.M.pos[u.k]; f.last = f.w = w; f.y = f.y0 = p.y; m.userData.lift = stepLocomotion.mv(m).lift; if (o) add(f, [o.x, o.y], o.h, o.p); return true;
}
// Chaque image : tous les corps du rempart. Rend la hauteur du héros au-dessus du sol (la caméra suit), 0 s'il est en bas.
export function stepRampartFx(app, dt) {
  const s = app.state, ctx = app.ctx, F = app.rpfx || (app.rpfx = { on: new Map(), n: 0 }), up = s.wd ? s.wd.up : null; let hy = 0; F.n++;
  const S = app.stairV && app.stairV.W.ward ? app.stairV : null; if (S) hy = (S.mesh.userData.mv || {}).lift || 0; // le héros dans l'escalier : stair_ward.js tient son corps
  if (up && ctx.hmap) for (const key in up) {
    const i = +key, u = up[key], n = getNpc(s, i, N), m = ctx.entityMeshes.get(n.entityId); if (!m || (S && S.mesh === m)) continue;
    const P = postsOf(s, u.p), o = u.k >= 0 && P.M ? P.M.pos[u.k] : null, U = m.userData; let f = F.on.get(m);
    if (f && f.id !== u.p) { free(m, f); F.on.delete(m); f = null; }
    if (!f) {
      f = { i, id: u.p, q: [], last: null, w: null, k: u.k, hi: 0, y: 0, y0: 0, len: 0, lad: false, ry: undefined, auto: U.auto, vmax: U.vmax, out: 0, T: u.k < 0 ? towerOf(u.p, n.gridX, n.gridY) : null }; if (!o && !f.T) continue;
      F.on.set(m, f); const top = landed(ctx, f, P, u, m), walk = !top && u.w > 0 && u.bx !== undefined && m.visible && R2(m.position.x - u.bx * C, m.position.z - u.by * C) < V.far; const high = !top && m.visible && U.mv && U.mv.lift > 0.5; if (!top) f.y = high ? m.position.y : groundSmooth(ctx.hmap, m.position.x, m.position.z); // high : il a fait demi-tour sur le dallage
      if (top) f.k = u.k; else if (walk && !high) climb(f, P, u); else { if (o) add(f, [o.x, o.y], o.h, o.p); else add(f, placeAt(f.T, 0, 0), LIFT.tower, f.T); }
    }
    f.n = F.n; f.u = u; f.run = s.wd.al[u.p] > s.tick; const hero = i === s.playerIdx;
    if (o && (f.k !== u.k || f.hi !== u.hi) && !f.out) { const a = P.M.pos[f.k]; if (hero && a && !f.lad && f.q.length && !f.q.some((w) => w.up)) f.q.length = 0; if (a) between(f, a, o, f.hi, u.hi); f.k = u.k; f.hi = u.hi; }
    if (u.out && !f.out) { f.out = 1; leave(f, P, u); }
    const w = f.q[f.q.length - 1] || f.last; // apparu au loin, ou trop en retard : posé d'un coup à sa place
    if (w && (!m.visible || R2(m.position.x - w.x, m.position.z - w.z) > V.far * 2)) { m.position.x = w.x; m.position.z = w.z; f.q.length = 0; f.last = f.w = w; f.len = 0; f.y = f.y0 = (w.p ? baseAt(ctx.grid, w.p, w.x, w.z) : groundSmooth(ctx.hmap, w.x, w.z)) + w.h; if (f.lad) { f.lad = false; U.auto = f.auto; U.faceLock = false; } }
    step(app, m, n, u, f, dt, hero); if (hero) hy = U.lift;
  }
  for (const [m, f] of F.on) {
    if (f.n === F.n) continue;
    const n = getNpc(s, f.i, N), P = postsOf(s, f.id), hero = f.i === s.playerIdx;
    let on = m.parent !== null && m.visible && R2(m.position.x - n.gridX * C, m.position.z - n.gridY * C) < V.far * 1.6;
    if (on && !(n.bitFlags & ALIVE)) on = fall(m, n, f, dt);
    else if (on) { if (!f.out) { f.out = 1; if (hero) f.q.length = 0; leave(f, P, f.u); } on = step(app, m, n, null, f, dt, hero); }
    if (on) { if (hero) hy = m.userData.lift; } else { free(m, f); F.on.delete(m); }
  }
  return hy;
}
stepRampartFx.baseAt = baseAt; stepRampartFx.deck = deck; stepRampartFx.towerOf = towerOf;
stepRampartFx.drop = (app, m) => { const f = app.rpfx && app.rpfx.on.get(m), mv = m.userData.mv, y = mv ? mv.lift : 0; if (!f) return; free(m, f); app.rpfx.on.delete(m); if (mv) mv.lift = y; }; // l'escalier reprend le corps
