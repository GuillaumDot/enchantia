// www/src/stair_walk.js — Le corps dans l'escalier ou à l'échelle : il fait vraiment le chemin, marche après marche, sans écran noir. On lui donne une
// ligne de points (au pied, en haut, à la sortie), la hauteur entre les deux sols, et ce qui change de niveau (swap) : cela se fait à mi-hauteur, quand il
// est entre les deux (dans une maison, W.at : tout en haut, l'étage n'apparaît que lorsqu'il y arrive, et on le voit toujours), et la caméra le suit de son ressort. Tant qu'il y est, lui seul place le corps (u.vlt, comme au-dessus d'une barrière :
// loco.stepLocomotion). Pris par le bouton, il va au bout tout seul ; pris en poussant, c'est le stick qui le mène : il avance, s'arrête sur la marche où l'on
// lâche, fait demi-tour. Les pieds se posent sur les marches dessinées (u.tread, lu par foot_plant.js et gait_env.js). Pris dans un combat ou perdu de vue, il
// est posé où la simulation le dit. Escaliers : stairs_fx.js ; remparts et tours : stair_ward.js ; habitants : stair_folk.js ; mines : mine_fx.js.
import { groundSmooth, stepLocomotion } from './loco.js';
import { getNpc } from './state.js';

const PACE = 1.75, RUN = 2.7, RUNG = 1.5, VERT = 3, STEEP = 0.25, SWAP = 0.5, BACK = 0.15, LATE = 1.5, N = {}, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // m/s le long de la volée, en courant, à l'échelle, de haut en bas ; montée d'un tronçon qui en fait une volée ; part de la montée où l'on change de niveau (sauf W.at), m de recul avant de le défaire ; s sans être dessiné
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// Une volée T : { a, b: [x, z] du nez de la première marche au bout de la dernière, n marches, w demi-largeur }. Part de la montée (0 à 1) au point (x, z) :
// la marche elle-même, ou (soft) la rampe qui passe par le milieu de chaque marche, celle que suit le corps. null : à côté de la volée. Volée tournante :
// { n, len (m, sur la ligne de foulée), s(x, z) -> m depuis le nez de la première marche, ou null } (stairs.js).
function rise(T, x, z, soft) {
  if (T.s) { const m = T.s(x, z, soft); return m === null ? null : soft ? clamp((m / T.len) * T.n + 0.5, 0, T.n) / T.n : clamp(Math.floor((m / T.len) * T.n + 1e-6) + 1, 0, T.n) / T.n; }
  const dx = T.b[0] - T.a[0], dz = T.b[1] - T.a[1], l2 = dx * dx + dz * dz, k = ((x - T.a[0]) * dx + (z - T.a[1]) * dz) / l2 * T.n; if (soft) return clamp(k + 0.5, 0, T.n) / T.n;
  return Math.abs((x - T.a[0]) * dz - (z - T.a[1]) * dx) > T.w * Math.sqrt(l2) ? null : clamp(Math.floor(k + 1e-6) + 1, 0, T.n) / T.n;
}
const slant = (W, a, b) => W.yaw === undefined && (W.turn ? !!(a[3] && b[3]) : Math.abs(b[2] - a[2]) > STEEP); // ce tronçon est la volée (à l'échelle : non)

// W : { pts: [[x, z, montée 0 à 1]], H, up, yaw (face à l'échelle, sinon il regarde où il va), flat (cave : les deux sols sont dessinés à la même hauteur),
// steps (la volée T), turn (volée tournante : pts [x, z, montée, 1] sur les marches), at (part de la montée où l'on change de niveau), y(x, z, h) (altitude, quand il ne change pas de repère : rempart), push ([dx, dy] : pris en poussant), back (défaire le changement
// de niveau), snd (le pas sur une marche), folk (un habitant : la simulation a déjà fait le changement ; hi : le sol dessiné est celui du haut ; from : il arrive) }
export function stairWalk(app, mesh, W, swap) {
  const u = mesh.userData, p = mesh.position, P = W.from ? W.pts : [[p.x, p.z, W.up ? 0 : 1], ...W.pts], cum = [0]; let sw = 0, fl = 0, f0 = -1;
  for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1], (b[2] - a[2]) * W.H); if (W.turn ? slant(W, a, b) : Math.abs(a[2] - b[2]) > STEEP) { const q = W.at || SWAP; if ((a[2] - q) * (b[2] - q) <= 0) sw = cum[i - 1] + (l * (q - a[2])) / (b[2] - a[2]); fl = i - 1; if (f0 < 0) f0 = fl; } cum.push(cum[i - 1] + l); }
  const V = { app, s: app.state, mesh, W, P, cum, sw, swap, d: 0, v: Math.min(PACE, u.spd || 0), t: 0, i: 0, fl, f0, w: 1, let: false, ox: 0, new: true, h: P[0][2], hi: !W.up, auto: !W.push, st: W.push ? { dx: W.push[0], dy: W.push[1] } : null, run: false, no: false, want: false, rest: NaN, done: !!W.folk, end: false, air: false, ph: -1, tn: -1, ts: 0, step: body };
  if (W.folk) V.hi = W.hi; V.tr = { g: 0, at: (x, z) => under(V, x, z) }; stepLocomotion.mv(mesh); u.vlt = V; u.spot = null; V.at = cell(app.state); if (!W.folk) { app.stairV = V; app.move = null; } return V; // st : la poussée qui l'a pris vaut dès la première image, dessinée avant que le stick soit relu
}
const cell = (s) => (s && s.dv && s.playerIdx >= 0 ? getNpc(s, s.playerIdx, N).gridX * 16384 + N.gridY : 0);
// Dans l'escalier ? Le stick y pousse vers d : c'est lui qui mène (input_move.js) ; run : en courant.
stairWalk.busy = (app, d, run) => { const V = app.stairV; if (V && d) { V.st = d; V.run = !!run; } return !!V; };
stairWalk.go = (app) => { if (app.stairV) app.stairV.auto = true; }; // le bouton, arrêté sur une marche : il va au bout
stairWalk.rise = rise;
stairWalk.ramp = (T) => { const dx = (T.b[0] - T.a[0]) / T.n / 2, dz = (T.b[1] - T.a[1]) / T.n / 2; return [[T.a[0] - dx, T.a[1] - dz, 0], [T.b[0] - dx, T.b[1] - dz, 1]]; }; // les deux bouts de la rampe

// Altitude au point (x, z) pour la part h de la montée. Rempart : la pierre, qui suit la pente (rampart_fx.js) ; ailleurs : au-dessus du sol d'en bas.
function high(V, x, z, h) {
  return V.W.y ? V.W.y(x, z, h) : groundSmooth(V.hm, x, z) + (V.hi ? h - 1 : h) * V.W.H;
}
function under(V, x, z) { const h = rise(V.W.steps, x, z); return high(V, x, z, h === null ? (V.h > 0.5 ? 1 : 0) : h); } // la marche sous un pied

// Escalier ou échelle d'une maison : le stick le prend, puis le suit ; tenu dans le sens où on l'a poussé, il va au bout ; relâché puis repris, il va du côté poussé. De côté, il
// continue. Au bout des marches, ou lâché presque en haut, il finit de sortir : personne ne reste la tête à travers le plancher.
function homeOf(V) {
  const q = V.st, W = V.W, P = V.P, a = P[V.i], b = P[V.i + 1]; if (V.i > V.fl) return (V.w = 1); if (!q) { V.let = true; return V.auto ? 1 : V.h > W.at ? (W.up ? 1 : -1) : 0; }
  const n = Math.hypot(q.dx, q.dy) || 1, dot = (x, z) => { const l = Math.hypot(x, z); return l > 0.02 ? (q.dx * x + q.dy * z) / l / n : 0; }, t = dot(b[0] - a[0], b[1] - a[1]), r = W.push && !V.let ? dot(W.push[0], W.push[1]) : 0;
  V.w = Math.max(t, r) > 0.3 ? 1 : t < -0.5 ? -1 : V.w; if (V.w < 0) V.auto = false; return V.w;
}
function wayOf(V) { // 1 : il avance, -1 : il rebrousse chemin, 0 : il s'arrête ; sorti de la volée, il finit d'aller à sa place
  const q = V.st, P = V.P, out = V.i > V.fl; if (V.no) return -1; if (V.W.at) return homeOf(V); if (!q) return V.auto || out ? 1 : 0;
  const n = Math.hypot(q.dx, q.dy) || 1, dot = (x, z) => { const l = Math.hypot(x, z); return l > 0.05 ? (q.dx * x + q.dy * z) / l / n : 0; }, seg = (i) => dot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]);
  const t = seg(V.i), r = V.W.push ? dot(V.W.push[0], V.W.push[1]) : 0, f = seg(V.fl), w = Math.max(t, r) > 0.3 ? 1 : Math.min(t, r, out ? f : 0) < -0.3 ? -1 : out ? 1 : 0; if (w < 0) V.auto = false; return w; // dans le sens où il l'a prise, ou celui de la volée
}

function body(mesh, tx, tz, dt, hmap) { // à la place de la marche (loco.js), this = V
  const V = this, { W, P, cum } = V, u = mesh.userData, mv = u.mv, p = mesh.position, L = cum[cum.length - 1]; if (!(dt > 0) || !(dt < 1) || !hmap) return true; V.hm = hmap; V.t = 0; u.gh = hmap;
  let w = wayOf(V); const off = V.i < V.f0 && w < 1 && !V.auto && !V.done; if (off && V.i) w = -1; // au pied, lâché : il ressort de la cage à pied, on ne le lâche pas dedans
  const y0 = p.y, a0 = P[V.i], b0 = P[V.i + 1], rung = W.yaw !== undefined && a0[2] !== b0[2], T = W.steps; let to = w * (rung ? RUNG : V.run ? RUN : PACE), n;
  if (!w && T && slant(W, a0, b0)) { const q = rise(T, p.x - V.ox, p.z, true) * T.n - 0.5, m = b0[2] > a0[2] ? 1 : -1, l = (cum[V.i + 1] - cum[V.i]) / Math.abs(b0[2] - a0[2]) / T.n; if (V.rest !== V.rest) V.rest = clamp(Math.floor(q + V.v * m * 0.2 / l) + 0.5, -0.5, T.n - 0.5); to = clamp((V.rest - q) * m * l * 5, -PACE, PACE); } else V.rest = NaN; // lâché : il finit la marche entamée, les deux pieds dessus
  V.v += (to - V.v) * Math.min(1, dt * (w ? 7 : 16)); V.d += V.v * dt;
  if (!V.done && V.d >= V.sw) { V.d = V.sw; V.want = !V.no; } else if (V.done && !W.folk && V.d <= V.sw - BACK) { if (W.back) V.want = true; else V.d = V.sw - BACK; }
  if (V.d >= L) { V.d = L; V.end = true; } else if (V.d <= 0 && V.v < 0) { V.d = 0; V.end = !V.done || !!W.folk; }
  if (off && !V.i) V.end = true; // lâché ou reparti avant la première marche : il n'a rien pris
  while (V.i < P.length - 2 && V.d > cum[V.i + 1]) V.i++; while (V.i > 0 && V.d < cum[V.i]) V.i--;
  const a = P[V.i], b = P[V.i + 1], k = Math.min(1, (V.d - cum[V.i]) / Math.max(1e-3, cum[V.i + 1] - cum[V.i])), h = (V.h = a[2] + (b[2] - a[2]) * k), dx = b[0] - a[0], dz = b[1] - a[1], x = a[0] + dx * k + V.ox, z = a[1] + dz * k, g = groundSmooth(hmap, x, z), y1 = high(V, x, z, h), y = V.new && W.from ? y1 : y0 + clamp(y1 - y0, -VERT * dt, VERT * dt), lh = Math.hypot(dx, dz), sg = V.v < -0.05 ? -1 : 1;
  V.new = false; mv.lift = y - g; mv.bl = 0; p.set(x, y, z); // y0 : un seuil plus haut que la marche se franchit sans saut
  const yaw = rung ? W.yaw : lh > 0.05 && (V.v > 0.05 || sg < 0) ? Math.atan2(dx * sg, dz * sg) : mesh.rotation.y; mesh.rotation.y = wrap(mesh.rotation.y + wrap(yaw - mesh.rotation.y) * Math.min(1, dt * 10)); mesh.rotation.x *= 0.8; mesh.rotation.z *= 0.8;
  mv.yaw = mv.hd = mesh.rotation.y; mv.vx = mv.vz = 0; mv.tx = tx; mv.tz = tz; mv.lt = 0; mv.tw = 0; u.spd = Math.abs(V.v) * (rung ? 0.75 : lh / Math.max(1e-3, cum[V.i + 1] - cum[V.i])); u.rate = 0.95;
  const st = T && slant(W, a, b); V.tr.g = st ? sg * Math.sign(b[2] - a[2]) * 0.7 * Math.min(1, Math.abs(V.v)) : 0; u.tread = T ? V.tr : null; if (rung !== V.lad) { V.lad = rung; if (stairWalk.ladder) stairWalk.ladder(mesh, V, rung); }
  if (V.lad && stairWalk.ladder) stairWalk.ladder.hold(mesh, Math.abs(V.v) < 0.1);
  if (W.snd && (st || rung) && (V.ts -= dt) <= 0 && (n = Math.floor(h * (T ? T.n : 9))) !== V.tn) { V.tn = n; V.ts = 0.27; W.snd(); }
  return true;
}

function leave(V) { const u = V.mesh.userData, r = V.mesh.rotation.y; const v = Math.abs(V.v) * 0.6; if (v > 0.2 && u.mv && !V.lad) { u.mv.vx = Math.sin(r) * v; u.mv.vz = Math.cos(r) * v; } // il garde son élan
  if (V.lad && stairWalk.ladder) stairWalk.ladder(V.mesh, V, false); if (u.vlt === V) u.vlt = null; u.tread = null; if (V.app.stairV === V) V.app.stairV = null; if (V.W.after) V.W.after(V); }
stairWalk.leave = leave; stairWalk.ladder = null; // ladder : le geste de grimpe (stair_ward.js)
// À chaque image (input_move.js, avant que la pièce et la galerie se redessinent) : change de niveau au bon moment, rend la main à l'arrivée.
stairWalk.step = (app, dt) => {
  if (stairWalk.folk) stairWalk.folk(app, dt); // les habitants dans les escaliers (stair_folk.js)
  const V = app.stairV; if (!V) return; V.t += dt; V.st = null; if (V.mesh.userData.vlt !== V || V.s !== app.state || V.at !== cell(app.state)) { if (V.mesh.userData.vlt === V) leave(V); app.stairV = null; return; } // déplacé par autre chose, autre partie
  const s = app.state, late = V.t > LATE, stop = !!s.combat || app.dead; if (stop) { leave(V); return; }
  if (V.want || (late && !V.done)) {
    V.want = false; const x0 = V.mesh.position.x, q = V.done ? V.W.back() : V.swap(); V.at = cell(s);
    if (q && q.ok) { V.done = !V.done; V.hi = !V.hi; V.ox += V.mesh.position.x - x0; const dn = V.done ? V.W.up : !V.W.up; if (V.W.flat) { const dy = dn ? -V.W.H : V.W.H; V.mesh.position.y += dy; stairWalk.shift(app.ctx, dy); } }
    else if (V.done) V.d = V.sw; else V.no = true; // refusé en chemin : il redescend sur son sol
  }
  if (V.end || late) leave(V);
};
stairWalk.shift = (ctx, dy) => { const c = ctx && ctx.cam; if (!c || c.tx === undefined) return; c.fy += dy; c.gy += dy; ctx.focus.y += dy; }; // la caméra change de repère avec lui
