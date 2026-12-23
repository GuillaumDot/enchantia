// www/src/vault_fx.js — Franchir, à l'écran. La simulation a déjà mis l'être derrière l'obstacle (vault.js, s.up.vq) ; ici son corps y va, sans
// s'arrêter : il cale sa foulée sur l'appui, quitte le sol à sa vitesse, passe au-dessus du VRAI relief (vault_prof.js : entre les poteaux, à la
// hauteur de la lisse), retombe et repart, ou amortit, roule, trébuche. Tant que u.vlt existe, lui seul place le corps (loco.stepLocomotion lui
// passe la main) ; vault_ik.js pose les mains et les pieds. À la fin tout est rendu à loco : vitesse, cap, but.
import { MATH_CAPS } from './data_world.js';
import { LIB } from './anim_lib.js';
import { groundSmooth } from './loco.js';
import { playAction } from './anim3d.js';
import { spawnParticles } from './vfx3d.js';
import { playAt } from './audio.js';
import { VAULTC } from './clips_vault.js';
import { HIP, vaultPath, vaultAt, runUp } from './vault_path.js';
import { vaultProf, profLane } from './vault_prof.js';
import './vault_ik.js';

Object.assign(LIB, VAULTC);
const CM = MATH_CAPS.CELL_M, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), sm = (x) => x * x * (3 - 2 * x), lim = (v, a, b) => (v < a ? a : v > b ? b : v);
// prof : le vrai relief est relevé jusqu'à cette distance du héros (m) ; far : un corps en retard sur sa case court jusqu'à l'appui d'aussi loin (m), au-delà il est replacé (loco) ; in, walk : vitesse au départ du vol, en courant et au pas ; turn : vitesse du demi-tour du corps.
export const VFX = Object.freeze({ prof: 26, run: 3.9, walk: 1.35, turn: 11, cad: 1.36, lost: 14, far: 11 });
// Réceptions : [clip, secondes, vitesse au toucher, vitesse quand il repart (m/s)]
const LAND = { soft: ['land_soft', 0.3, 0.9, 0.5], roll: ['land_roll', 0.82, 3, 3.2], stum: ['stumble', 0.8, 2, 0.8] };
const wood = (m) => !/stone|rock|ruin|well|altar|pillar|statue|brick|wall/.test(m);

// Le geste que le vrai modèle demande : la simulation compte en cases, l'œil voit un poteau, une lisse basse.
export function vaultFit(mv, H, d, run) {
  if (H < 0.5) return 'step'; if (mv === 'strad') return H < 0.75 ? 'safety' : mv;
  if (mv === 'over') { if (H > 1.3) return mv; mv = run ? 'speed' : 'safety'; } else if (!run && H > 1.22) return 'over'; // un mur en ruine : la brèche est plus basse que lui ; une lisse plus haute que prévu ne s'enjambe plus
  if (mv === 'step') return H <= 0.72 ? 'step' : run ? 'hurdle' : 'safety';
  if (H > 1.62) return 'over';
  if (mv === 'hurdle') return H > 0.98 || d > 0.7 ? (d > 0.8 ? 'kong' : 'speed') : mv;
  return mv === 'speed' && d > 1 ? 'kong' : mv;
}

function begin(app, m, e) { // l'événement reçu : la route, le relief, le geste
  const ctx = app.ctx, u = m.userData, R = u.rig && u.rig.flow ? u.rig : null, ex = e.to[0] - e.from[0], ey = e.to[1] - e.from[1], L = Math.hypot(ex, ey) || 1, ux = ex / L, uz = ey / L, h = u.gh || ctx.hmap; if (!h) return;
  const O = { x: e.from[0] * CM + ux * e.a, z: e.from[1] * CM + uz * e.a }, y0 = groundSmooth(h, O.x, O.z), hero = ctx.entityMeshes.get(app.state.playerIdx + 1);
  const V = { e, O, ux, uz, nx: -uz, nz: ux, c: 0, d: Math.max(0.06, e.b - e.a), H: e.h, y0, mv: e.m, run: e.run, land: e.land, ph: -1, t: 0, x: 0, o: {}, P: null, G: null, off: 0, R, fx: ctx.vfx, h, step, auto: u.vlt ? u.vlt.auto : u.auto, len: L * CM - e.a, yaw: Math.atan2(ux, uz), near: !!R && u.lodNear !== false && !!hero && Math.hypot(hero.position.x - O.x, hero.position.z - O.z) < VFX.prof };
  if (V.near) {
    const G = vaultProf(ctx, O, ux, uz, V.d, V.H, y0), k = G.n ? profLane(G, e.side || 0) : null;
    if (k) { V.G = G; V.off = k.a; V.c = k.c; V.d = k.d; V.H = k.H; O.x += ux * k.a; O.z += uz * k.a; V.len -= k.a; V.y0 = groundSmooth(h, O.x, O.z); G.dy = V.y0 - y0; V.H -= G.dy; }
  }
  V.mv = vaultFit(V.mv, V.H, V.d, V.run); if (e.m === 'over' && V.mv !== 'over' && e.fall < 1.3) V.land = 'run'; u.vlt = V; u.off = [0, 0]; u.spot = null; u.auto = false; // u.off : ni pieds plantés ni bosses, ni pas de côté pendant ce temps
}

const gy = (V, s) => groundSmooth(V.h, V.O.x + V.ux * s + V.nx * V.c, V.O.z + V.uz * s + V.nz * V.c) - V.y0; // le sol à s, depuis celui du pied de l'obstacle

function start(V, m, mv) { // première image : d'où il part, à quelle vitesse, sur quel pied
  const u = m.userData, p = m.position, s = (p.x - V.O.x) * V.ux + (p.z - V.O.z) * V.uz, c = (p.x - V.O.x) * V.nx + (p.z - V.O.z) * V.nz, v0 = Math.hypot(mv.vx, mv.vz) || 0; if (Math.abs(c) > 4 || s < -VFX.far || s > V.d + 1) return false;
  const k = V.R ? V.R.flow.rest.k || 1 : 1, hip = HIP * k * ((u.look && u.look.height) || 1), vin = V.run ? lim(v0, 3.2, 4.6) : V.e.quiet ? 0.9 : VFX.walk, out = LAND[V.land], vout = out ? out[2] : vin;
  V.P = vaultPath(V.mv, V.d, V.H, V.run, vin, vout, { hip, s0: s, s1: V.len + 0.25, g: (x) => gy(V, x) });
  V.K = V.P.k[0][1]; V.lat = c - V.c; const kx = V.O.x + V.ux * V.K + V.nx * V.c, kz = V.O.z + V.uz * V.K + V.nz * V.c, D = V.K - s > 0.05 ? Math.hypot(kx - p.x, kz - p.z) : 0;
  V.A = { x: p.x, z: p.z, kx, kz, D, v0, v1: vin, T: runUp(D, v0, vin), dx: v0 > 0.4 ? mv.vx / v0 : (kx - p.x) / (D || 1), dz: v0 > 0.4 ? mv.vz / v0 : (kz - p.z) / (D || 1) };
  if (V.A.dx * (kx - p.x) + V.A.dz * (kz - p.z) < 0) { V.A.dx = (kx - p.x) / (D || 1); V.A.dz = (kz - p.z) / (D || 1); } if (D) V.lat = 0;
  const lc = V.R && V.R.flow.lc, end = lc ? lc.ph + V.A.T * VFX.cad * (V.run ? 1 : 0.7) : 0.3, a = wrap((0.3 - end) * 2 * Math.PI) / 2 / Math.PI, b = wrap((0.8 - end) * 2 * Math.PI) / 2 / Math.PI; // l'appui : pied gauche (0,3 : il quitte le sol) ou droit
  V.mir = Math.abs(b) < Math.abs(a); V.dph = V.A.T > 0.12 ? (V.mir ? b : a) : 0; V.ph = 0; V.t = 0; return true;
}

function clip(V, m, name, d) { // joué sur la durée voulue (d s), quelle que soit la maîtrise
  const R = V.R; if (!R || !R.has(name)) return null; const u = m.userData, e = R.play(m, name), A = R.flow.act; u.anim = name; u.actOn = name; u.t = 0;
  if (A && A.D.name === name) { A.rate = d > 0 ? A.D.d / d : 0; return A; } return e && e.D ? e : null;
}

function touch(V, m) { // le pied retrouve le sol
  const p = m.position, q = V.e.quiet ? 0.35 : 1, f = V.e.fall || 0; if (!V.near) return;
  if (V.run && V.H > 0.55 && V.fx) spawnParticles(V.fx, 'dust', p.x, p.y + 0.12, p.z, 5, 0.5, 0.7, { size: 0.4 });
  if (V.H > 0.55) playAt('syn_surf_soft', p.x, p.y, p.z, Math.min(0.6, 0.2 + f * 0.14) * q, 0.9);
}

function done(V, m, mv, tx, tz, v) { // loco reprend le corps dans son élan
  const u = m.userData, g = groundSmooth(V.h, m.position.x, m.position.z); u.vlt = null; u.off = null; u.auto = V.auto; mv.lift = Math.max(0, m.position.y - g); if (mv.lift < 0.03) mv.lift = 0; mv.bl = 0; mv.bm = 0; mv.jm = 0;
  mv.hd = mv.yaw = V.yaw; mv.vx = V.ux * v; mv.vz = V.uz * v; mv.tx = undefined; mv.lt = 0; u.spd = v;
  if (v > 0.35) { u.anim = 'walk'; u.actOn = null; } else if (V.R) playAction(m, 'idle');
}

// Une image du corps (loco.stepLocomotion) : vrai tant qu'il tient le corps.
function step(m, tx, tz, dt, hmap) {
  const u = m.userData, V = u.vlt, mv = u.mv, p = m.position; if (hmap) V.h = hmap; if (!(dt > 0) || !(dt < 1)) return true;
  if (u.seat || Math.hypot(tx - p.x, tz - p.z) > VFX.lost || (V.ph < 0 && !start(V, m, mv))) { done(V, m, mv, tx, tz, 0); return false; }
  const A = V.A, x0 = p.x, z0 = p.z, lc = V.R && V.R.flow.lc; let want = V.yaw; V.t += dt;
  if (V.ph === 0 && V.t < A.T) { // l'élan : une courbe jusqu'à l'appui, la foulée calée dessus
    const f = lim((A.v0 * V.t + ((A.v1 - A.v0) * V.t * V.t) / (2 * A.T)) / (((A.v0 + A.v1) / 2) * A.T || 1), 0, 1), f2 = f * f, f3 = f2 * f, a = 2 * f3 - 3 * f2 + 1, b = f3 - 2 * f2 + f, c = 3 * f2 - 2 * f3, d = f3 - f2;
    p.x = a * A.x + b * A.D * A.dx + c * A.kx + d * A.D * V.ux; p.z = a * A.z + b * A.D * A.dz + c * A.kz + d * A.D * V.uz; p.y = groundSmooth(V.h, p.x, p.z);
    if (lc) lc.ph = (lc.ph + (V.dph * dt) / A.T + 1) % 1; const dx = p.x - x0, dz = p.z - z0; if (dx * dx + dz * dz > 1e-6 && f < 0.8) want = Math.atan2(dx, dz);
    if (!V.C && A.T - V.t < 0.12) { V.C = clip(V, m, 'vt_' + V.mv + (V.mir ? '@l' : ''), 0) || 1; V.air = 1; } // la pose de l'appui se prend sur le dernier pas
  } else if (V.ph < 2) { // en l'air
    if (V.ph === 0) { V.ph = 1; V.air = 1; V.t = Math.max(dt * 0.5, V.t - A.T); if (!V.C) V.C = clip(V, m, 'vt_' + V.mv + (V.mir ? '@l' : ''), 0) || 1; if (V.C.D) V.C.rate = V.C.D.d / V.P.T; }
    const x = Math.min(1, V.t / V.P.T), o = vaultAt(V.P, x, V.o), c = V.c + V.lat * (1 - sm(Math.min(1, x * 2)));
    p.x = V.O.x + V.ux * o.s + V.nx * c; p.z = V.O.z + V.uz * o.s + V.nz * c; p.y = V.y0 + o.y - V.P.hip; V.x = o.q; if (V.C.D) V.C.t = Math.max(0, o.q * V.C.D.d - dt * V.C.rate); if (lc && x > 0.35) lc.ph = V.mir === /^(safety|strad)$/.test(V.mv) ? 0.485 : 0.985; // le premier pas sonne quand le pied touche : le droit (0,5) après un saut, le gauche (0) après avoir enjambé
    if (!V.hit && V.P.hands.length && V.x >= V.P.hands[0][3]) { V.hit = 1; if (V.near) playAt(wood(V.e.md) ? 'syn_surf_wood' : 'syn_surf_hard', V.O.x, V.y0 + V.H, V.O.z, V.e.quiet ? 0.1 : 0.32); }
    if (x >= 1) { touch(V, m); const E = LAND[V.land]; if (!E || (V.land === 'soft' && V.e.fall < 0.9 && !V.run)) { done(V, m, mv, tx, tz, V.P.v1); return true; } V.ph = 2; V.t = 0; V.E = E; V.air = 0; u.off = null; clip(V, m, E[0] + (V.mir && V.R && V.R.has(E[0] + '@l') ? '@l' : ''), E[1]); }
  } else { // au sol : il amortit, il roule, il se rattrape, vers là où il va
    const E = V.E, f = Math.min(1, V.t / E[1]), v = E[2] + (E[3] - E[2]) * f, dx = tx - p.x, dz = tz - p.z, D = Math.hypot(dx, dz), go = Math.min(v, Math.sqrt(10 * D)); if (D > 0.5) V.yaw += lim(wrap(Math.atan2(dx, dz) - V.yaw), -dt * 2.5, dt * 2.5);
    V.ux = Math.sin(V.yaw); V.uz = Math.cos(V.yaw); if (D > 0.3 && V.ux * dx + V.uz * dz > 0) { p.x += V.ux * go * dt; p.z += V.uz * go * dt; } p.y = groundSmooth(V.h, p.x, p.z); want = V.yaw;
    if (f >= 1) { done(V, m, mv, tx, tz, D > 0.4 ? E[3] : 0); return true; }
  }
  const sp = Math.hypot(p.x - x0, p.z - z0) / dt; u.spd = (u.spd || 0) + (sp - (u.spd || 0)) * Math.min(1, dt * 20); mv.vx = V.ux * u.spd; mv.vz = V.uz * u.spd; mv.yaw = mv.hd = want;
  m.rotation.y = wrap(m.rotation.y + wrap(want - m.rotation.y) * Math.min(1, dt * VFX.turn)); const k = Math.exp(-dt * 8); m.rotation.x *= V.ph ? k : 1; m.rotation.z *= k; mv.lift = 0; return true;
}

// Chaque image (ui_climb.stepClimbUi) : les franchissements que la simulation vient de décider partent.
export function stepVaultFx(app) {
  const s = app.state, ctx = app.ctx, q = s && s.up && s.up.vq; if (!q || !q.length || !ctx || !ctx.entityMeshes) return 0; let n = 0;
  for (const e of q.splice(0)) { const m = ctx.entityMeshes.get(e.idx + 1); if (m && !m.userData.beast && !m.userData.seat && m.userData.mv) { begin(app, m, e); n++; } }
  return n;
}
