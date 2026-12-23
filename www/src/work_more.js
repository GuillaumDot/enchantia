// www/src/work_more.js — L'ouvrage qui avance (rendu, retouche après le mixer, près de la caméra). Au champ, le paysan fait un vrai pas
// toutes les 2 à 3 frappes (0,5 m le long du sillon : en arrière à la houe et à la bêche, en avant à la semaille et à la moisson ; au bout
// d'un mètre il revient à son départ) : le corps se déplace (u.lng) et l'allure joue (u.spdX), rien ne glisse. Le piqueur tousse toutes
// les 30 à 60 s. Au puits (npc_act crank/well) : un pas vers la margelle (à 1,35 m du centre), la main droite suit la manivelle posée sur la
// margelle, un cercle de 0,22 m, trois tours de 0,9 s, le buste
// vrille à chaque tour, puis la main gauche attrape le seau et le pose (set_down). À la taverne, quand un repas est servi (évènement
// tavern/meal), le tavernier se tourne vers le client, verse (pour_ale) puis tend (give) s'il est à portée de main, sinon il lui fait un
// signe ; le client le regarde et hoche la tête.
import './idle_mood.js'; // ses crochets d'abord : on s'y enchaîne
import { ANIM_HOOKS } from './anim_blend.js';
import { addOf, addAxes, addTurn, addUndo } from './rig_add.js';
import { reachFor } from './anim_touch.js';
import { holdLook } from './body_focus.js';
import { faceToward } from './loco.js';
import { hash2D } from './state.js';
import { MATH_CAPS } from './data_world.js';

export const WMORE = Object.freeze({ field: { every: [2, 3], step: 0.5, max: 0.9, v: 0.8, min: 0.6, idle: 2 }, cough: [30, 60],
  well: { grasp: 0.4, turn: 0.9, n: 3, r: 0.22, rim: 0.9, stand: 1.35, go: 0.8, wait: 2.5, side: 0.12, h: 1.0, twist: 0.1, catch: 0.5, set: 0.4 }, serve: { pour: 2.1, near: 10, hand: 1.6 } });
const FIELD = { hoe: -1, dig: -1, harvest: 1, sow: 1 }, HIT = /^(impact|cut|cast)$/, MINE = /^(mine|pick_low)$/, TAU = Math.PI * 2, CM = MATH_CAPS.CELL_M;
const base = (n) => { const i = n.indexOf('@'); return i > 0 ? n.slice(0, i) : n; }, sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const pick = (u, k, a, b) => a + ((hash2D(u.entityId | 0, k, 0x3A7) >>> 0) % 1000) / 1000 * (b - a);
const stOf = (u) => u.wmS || (u.wmS = { n: 0, at: 2 + (hash2D(u.entityId | 0, 1, 0x3A8) >>> 0) % 2, o: 0, fr: 0, t: 1, d: 0, fx: 0, fz: 0, lg: [0, 0], off: 0, cg: pick(u, 0, WMORE.cough[0], WMORE.cough[1]), k: 0 });

function hit(name, e, mesh) { // une frappe au champ : tous les 2 à 3 coups, un pas
  const u = mesh.userData, dir = HIT.test(name) && e && e.D ? FIELD[base(e.D.name)] : 0; if (!dir || !u.rig || u.lodNear === false) return;
  const S = stOf(u), W = WMORE.field; if (++S.n < S.at) return;
  S.n = 0; S.k++; S.at = W.every[0] + ((hash2D(u.entityId | 0, S.k, 0x3A9) >>> 0) % (W.every[1] - W.every[0] + 1));
  const cur = S.fr + (S.o - S.fr) * sm(S.d ? S.t / S.d : 1); S.fr = cur; S.o = Math.abs(cur + dir * W.step) > W.max ? 0 : cur + dir * W.step; // au bout : retour au départ
  S.t = 0; S.d = Math.max(W.min, Math.abs(S.o - cur) / W.v); if (!S.off) { S.fx = Math.sin(mesh.rotation.y); S.fz = Math.cos(mesh.rotation.y); }
}

function field(S, u, R, dt) {
  const A = R.flow.stance || R.flow.act, inField = A && FIELD[base(A.D.name)] !== undefined, W = WMORE.field;
  if (!inField && S.off && S.t >= S.d) { S.idle = (S.idle || 0) + dt; if (S.idle > W.idle && S.o) { S.fr = S.o; S.o = 0; S.t = 0; S.d = Math.max(W.min, Math.abs(S.fr) / W.v); } } else S.idle = 0; // il quitte le champ : retour sur sa case
  if (!S.off && !S.o && S.t >= S.d) { if (S.sx) u.spdX = S.sx = 0; return; }
  S.t = Math.min(S.d, S.t + dt); const k = S.d ? S.t / S.d : 1, off = S.fr + (S.o - S.fr) * sm(k);
  if (u.lng && u.lng !== S.lg) { if (S.sx) u.spdX = S.sx = 0; return; } // un autre geste tient le corps
  u.spdX = S.sx = S.t < S.d ? Math.abs(S.o - S.fr) / S.d * Math.sin(Math.PI * k) * 1.5 : 0; // l'allure du pas
  S.lg[0] = S.fx * off; S.lg[1] = S.fz * off; S.off = Math.abs(off) > 1e-3 ? 1 : 0; u.lng = S.off ? S.lg : null;
}

function well(u, R, dt, mesh, L) { // la manivelle, puis le seau
  const Q = u.wlS, W = WMORE.well, p = mesh.position, turns = W.grasp + W.turn * W.n, end = turns + W.catch + W.set + 0.5;
  const mv = u.mv || {}, bx = p.x - (mv.lx || 0), bz = p.z - (mv.lz || 0), so = u.spot; // sa place sans la fente
  if (!Q.t) {
    faceToward(mesh, Q.x, Q.z); Q.w = (Q.w || 0) + dt;
    if (Q.w < W.wait && (u.spd > 0.2 || (so && Math.hypot(so.x + (mv.cx || 0) - bx, so.z + (mv.cz || 0) - bz) > 0.12))) return; // il finit d'abord le pas déjà commencé (npc_life.workSpot)
    const dx = Q.x - bx, dz = Q.z - bz, d = Math.hypot(dx, dz) || 1; Q.ux = dx / d; Q.uz = dz / d;
  }
  Q.go = Math.min(W.go, Math.max(0, (Q.x - bx) * Q.ux + (Q.z - bz) * Q.uz - W.stand)); // un seul pas vers la margelle : ce qui manque, jamais en plus de l'autre
  Q.t += dt; const kin = sm(Q.t / W.grasp) * (1 - sm((Q.t - end + 0.5) / 0.5));
  if (Q.go && (!u.lng || u.lng === Q.lg)) { Q.lg[0] = Q.ux * Q.go * kin; Q.lg[1] = Q.uz * Q.go * kin; u.lng = Q.lg; }
  if (Q.t < turns) {
    const th = Q.t < W.grasp ? 0 : TAU * (Q.t - W.grasp) / W.turn, cx = Q.x - Q.ux * W.rim - Q.uz * W.side, cz = Q.z - Q.uz * W.rim + Q.ux * W.side; // la manivelle : sur la margelle, à droite
    const c = Math.cos(th) * W.r, y = p.y + W.h + Math.sin(th) * W.r, x = cx + Q.ux * c, z = cz + Q.uz * c;
    if (!Q.r) { Q.r = reachFor(mesh, x, y, z, { hand: 'R', in: W.grasp, hold: turns - W.grasp, out: 0.3 }); } else if (u.reach === Q.r) Q.r.p.set(x, y, z);
    if (Q.t > W.grasp) { const T = addAxes(addOf(L, 'wmT', ['Spine', 'Chest']), mesh); addTurn(T, 'Spine', addAxes.UP, W.twist * Math.sin(th)); }
  } else if (!Q.c) { Q.c = 1; reachFor(mesh, Q.x, p.y + 0.9, Q.z, { hand: 'L', in: W.catch, hold: 0.15, out: 0.3 }); holdLook(mesh, { x: Q.x, z: Q.z, h: 0.9, sec: 1.2, pri: 1 }); }
  else if (!Q.s && Q.t > turns + W.catch) { Q.s = 1; if (R.has('set_down')) R.play(mesh, 'set_down'); }
  else if (Q.t > end) { if (u.lng === Q.lg) u.lng = null; u.wlS = null; }
}

function serve(u, R, dt, mesh) { // verser, puis tendre la chope
  const Q = u.svS, c = Q.c; Q.t += dt; if (!c || !c.parent) { u.svS = null; return; }
  if (!Q.p) { Q.p = 1; faceToward(mesh, c.position.x, c.position.z); if (R.has('pour_ale')) R.play(mesh, 'pour_ale'); }
  else if (!Q.g && Q.t > WMORE.serve.pour) {
    Q.g = 1; faceToward(mesh, c.position.x, c.position.z); const hand = Math.hypot(c.position.x - mesh.position.x, c.position.z - mesh.position.z) <= WMORE.serve.hand, g = hand ? 'give' : 'wave_low'; if (R.has(g)) R.play(mesh, g);
    const mx = (mesh.position.x + c.position.x) / 2, mz = (mesh.position.z + c.position.z) / 2; if (hand) reachFor(mesh, mx, mesh.position.y + 1.0, mz, { hand: 'R', in: 0.5, hold: 0.3, out: 0.4 });
    holdLook(c, { m: mesh, sec: 2, pri: 2, nod: 1, nodAt: 0.6 }); // le client le regarde et remercie d'un signe de tête
  } else if (Q.t > WMORE.serve.pour + 2) u.svS = null;
}

function post(R, L, u, dt, mesh) {
  if (!R.flow || u.beast || !(dt > 0)) return;
  const S = stOf(u); field(S, u, R, dt);
  const A = R.flow.stance || R.flow.act; if (A && MINE.test(base(A.D.name)) && (S.cg -= dt) <= 0) { S.k++; S.cg = pick(u, S.k, WMORE.cough[0], WMORE.cough[1]); if (R.has('cough')) R.play(mesh, 'cough'); }
  if (u.wlS) well(u, R, dt, mesh, L);
  if (u.svS) serve(u, R, dt, mesh);
}

feedWork.serve = serve;
// Évènements du cœur : la manivelle du puits (water_goals : npc_act crank/well), un repas servi à la taverne (tavern_meal : tavern/meal).
export function feedWork(app, ev) {
  const M = app.ctx && app.ctx.entityMeshes; if (!M) return;
  for (const e of ev) {
    if (e.t === 'npc_act' && e.o === 'crank' && e.sub === 'well') { const m = M.get(e.idx + 1); if (m && m.userData.rig && !m.userData.wlS) m.userData.wlS = { t: 0, x: e.x * CM, z: e.y * CM, r: null, c: 0, s: 0, lg: [0, 0] }; }
    else if (e.t === 'tavern' && e.k === 'meal') {
      const c = M.get(e.idx + 1); if (!c) continue; let best = null, bd = WMORE.serve.near * WMORE.serve.near;
      for (const m of M.values()) { const u = m.userData; if (u.role !== 'innkeeper' || !u.rig || u.svS) continue; const d = (m.position.x - c.position.x) ** 2 + (m.position.z - c.position.z) ** 2; if (d < bd) { bd = d; best = m; } }
      if (best) best.userData.svS = { t: 0, c, p: 0, g: 0 };
    }
  }
}

const pre = ANIM_HOOKS.rigPre, last = ANIM_HOOKS.rigPost, ev0 = ANIM_HOOKS.clipEvent;
ANIM_HOOKS.rigPre = (R, L) => { addUndo(L.wmT); if (pre) pre(R, L); };
ANIM_HOOKS.rigPost = (R, L, u, dt, mesh) => { if (last) last(R, L, u, dt, mesh); post(R, L, u, dt, mesh); };
ANIM_HOOKS.clipEvent = (name, e, mesh) => { if (ev0) ev0(name, e, mesh); hit(name, e, mesh); };
