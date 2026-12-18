// www/src/cling_fx.js — Accroché au cou de la wyrm, vu (rendu, LOD0 ; règle dans cling.js). Le corps n'est pas rattaché à la bête dans
// la scène : chaque image on lit où est son cou (les sommets du modèle dont _seg va de 0,08 à 0,14, juste sous la tête, relevés une
// fois) et l'on y pose le grimpeur par u.seat (loco.js), 0,5 m derrière, la poitrine contre l'écaille, les mains au cou. Un ressort
// (raideur 55, amorti 5) que secoue l'accélération du cou le balance ; les jambes ballantes traînent derrière. Saut d'accroche 0,5 s
// (cling_jump) puis la tenue (cling_hold par u.tote, comme gfx_contact) ; un coup porté d'un bras garde les jambes de la tenue ; une
// secousse : la bête tressaille (hit) et le ressort reçoit un coup de côté ; jeté : 0,6 s en l'air (fall_air) jusqu'à sa case, puis
// land_hard ; lâcher : 0,35 s, land_soft. Importe brag_fx.js (ses crochets d'abord : on s'y enchaîne).
import './brag_fx.js';
import { MATH_CAPS } from './data_world.js';
import { ANIM_HOOKS } from './anim_blend.js';
import { addOf, addAxes, addTurn, addUndo } from './rig_add.js';
import { getNpc, hash2D } from './state.js';

const CM = MATH_CAPS.CELL_M, N = {}, ON = new Set();
export const CLINGFX = Object.freeze({ seg: [0.08, 0.14], back: 0.5, drop: 1.3, jump: 0.5, out: 0.6, let: 0.35, arc: 0.7, K: 55, D: 5, G: 0.6, aMax: 40, oMax: 0.3, kick: 1.6, trail: 0.4, legMax: 0.35, clip: 'cling_hold' });
const LEGS = ['UpperLeg_L', 'LowerLeg_L', 'Foot_L', 'UpperLeg_R', 'LowerLeg_R', 'Foot_R'], F = CLINGFX;
const sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)), cl = (v, m) => (v > m ? m : v < -m ? -m : v);
const play = (m, n) => { const R = m.userData.rig; if (R && (!R.has || R.has(n))) R.play(m, n); };

// Le cou dans le modèle (repère de la pièce qui le porte), relevé une fois : { o, x, y, z } ou null (modèle sans _seg).
function anchor(W) {
  const u = W.userData; if (u.clgA !== undefined) return u.clgA; let A = null, best = 0;
  W.traverse((o) => {
    const g = o.isMesh && o.geometry, sg = g && (g.getAttribute('_seg') || g.getAttribute('_SEG')), p = g && g.getAttribute('position'); if (!sg || !p) return;
    let n = 0, x = 0, y = 0, z = 0; for (let k = 0; k < sg.count; k++) { const v = sg.getX(k); if (v < F.seg[0] || v > F.seg[1]) continue; x += p.getX(k); y += p.getY(k); z += p.getZ(k); n++; }
    if (n > best) { best = n; A = { o, x: x / n, y: y / n, z: z / n }; }
  });
  return (u.clgA = A);
}

// Où poser le grimpeur (monde) : out = [x, y, z, cap], derrière le cou, face à lui, jamais sous le sol de la bête.
export function clingSeat(W, out) {
  const A = anchor(W), o = A ? A.o : W; o.updateWorldMatrix(true, false); const e = o.matrixWorld.elements, x = A ? A.x : 0, y = A ? A.y : 1.6, z = A ? A.z : 0.2;
  const px = e[0] * x + e[4] * y + e[8] * z + e[12], py = e[1] * x + e[5] * y + e[9] * z + e[13], pz = e[2] * x + e[6] * y + e[10] * z + e[14];
  const w = W.matrixWorld.elements, l = Math.hypot(w[8], w[10]) || 1, fx = w[8] / l, fz = w[10] / l;
  out[0] = px - fx * F.back; out[1] = Math.max(W.position.y + 0.02, py - F.drop); out[2] = pz - fz * F.back; out[3] = Math.atan2(fx, fz); return out;
}

function spring(S, P, dt) { // le corps pend sous les mains : l'accélération du cou le balance
  if (!(dt > 1e-4)) return; if (!(S.px === S.px)) { S.px = P[0]; S.pz = P[2]; S.ux = S.uz = 0; return; }
  const vx = (P[0] - S.px) / dt, vz = (P[2] - S.pz) / dt; let ax = (vx - S.ux) / dt, az = (vz - S.uz) / dt; S.px = P[0]; S.pz = P[2]; S.ux = vx; S.uz = vz;
  const a = Math.hypot(ax, az); if (a > F.aMax) { ax *= F.aMax / a; az *= F.aMax / a; }
  S.vx += (-F.K * S.ox - F.D * S.vx - ax * F.G) * dt; S.vz += (-F.K * S.oz - F.D * S.vz - az * F.G) * dt; S.ox = cl(S.ox + S.vx * dt, F.oMax); S.oz = cl(S.oz + S.vz * dt, F.oMax);
}

function start(m, b, ok) {
  const u = m.userData, p = m.position; if (!u.rig) return;
  const S = u.clgS = { b, ph: ok ? 'in' : 'miss', t: 0, T: F.jump, fx: p.x, fy: p.y, fz: p.z, ox: 0, oz: 0, vx: 0, vz: 0, px: NaN, pz: NaN, ux: 0, uz: 0, P: [0, 0, 0, 0], seat: { x: p.x, y: p.y, z: p.z, yaw: m.rotation.y }, lq: null };
  play(m, 'cling_jump'); ON.add(m); return S;
}
function release(m) { const u = m.userData, S = u.clgS; if (S && u.seat === S.seat) u.seat = null; if (u.tote === F.clip) u.tote = null; u.clgS = null; ON.delete(m); }

// Événements du cœur (anim_sim.feedSimAnim) : cling, cling_shake, cling_off.
export function feedCling(app, ev) {
  const M = app.ctx && app.ctx.entityMeshes; if (!M) return;
  for (const e of ev) {
    if (e.t !== 'cling' && e.t !== 'cling_shake' && e.t !== 'cling_off') continue; const m = M.get(e.a + 1); if (!m) continue; const u = m.userData;
    if (e.t === 'cling') { if (u.clgS) release(m); start(m, e.d, !!e.ok); continue; }
    const S = u.clgS; if (!S || S.ph === 'miss') continue;
    if (e.t === 'cling_shake') { const W = M.get(e.d + 1), sd = (hash2D(e.a, e.n | 0, 0xC11) >>> 0) & 1 ? 1 : -1, y = S.P[3]; S.vx += Math.cos(y) * sd * F.kick; S.vz -= Math.sin(y) * sd * F.kick; if (W) play(W, 'hit'); continue; }
    S.ph = 'out'; S.t = 0; S.T = /^(thrown|spent)$/.test(e.why) ? F.out : F.let; S.hard = S.T === F.out; S.fx = S.seat.x; S.fy = S.seat.y; S.fz = S.seat.z; if (S.hard) play(m, 'fall_air');
  }
}

// Chaque image (anim_sim.stepSimAnim) : les accrochés suivent le cou ; s.combat peut déjà être fini.
export function stepClingFx(ctx, s, dt) {
  const M = ctx && ctx.entityMeshes; if (!M || !ON.size) return;
  for (const m of ON) {
    const u = m.userData, S = u.clgS, W = S && M.get(S.b + 1); if (!S || !m.parent || (!W && S.ph !== 'out')) { release(m); continue; }
    S.t += dt || 0; if (S.ph === 'miss') { if (S.t >= F.jump - 0.05) { play(m, 'land_soft'); release(m); } continue; }
    const st = S.seat; if (u.seat && u.seat !== st) { release(m); continue; } // assis ailleurs (charrette) : on lâche la main
    if (S.ph === 'out') {
      const n = getNpc(s, (u.entityId | 0) - 1, N), k = Math.min(1, S.t / S.T), e = sm(k), tx = n.gridX * CM, tz = n.gridY * CM, ty = W ? W.position.y : S.fy;
      st.x = S.fx + (tx - S.fx) * e; st.z = S.fz + (tz - S.fz) * e; st.y = S.fy + (ty - S.fy) * e + Math.sin(k * Math.PI) * (S.hard ? F.arc : 0.1); u.seat = st;
      if (k >= 1) { play(m, S.hard ? 'land_hard' : 'land_soft'); release(m); }
      continue;
    }
    const P = clingSeat(W, S.P); spring(S, P, dt);
    const x = P[0] + S.ox, z = P[2] + S.oz, y = P[1];
    if (S.ph === 'in') { const k = Math.min(1, S.t / S.T), e = sm(k); st.x = S.fx + (x - S.fx) * e; st.y = S.fy + (y - S.fy) * e + Math.sin(k * Math.PI) * 0.35; st.z = S.fz + (z - S.fz) * e; if (k >= 1) S.ph = 'on'; }
    else { st.x = x; st.y = y; st.z = z; if (!u.tote) u.tote = F.clip; }
    st.yaw = P[3]; u.seat = st;
  }
}

// Après la pose : les jambes de la tenue gardées sous un coup porté, et qui traînent derrière le balancement.
function post(R, L, u, dt, mesh) {
  const S = u.clgS; if (!S || S.ph === 'miss' || S.ph === 'out' || !L.root) return; const T = addAxes(addOf(L, 'clgT', LEGS), mesh), a = R.flow && R.flow.act, nm = (a && a.D && a.D.name) || '';
  if (nm === F.clip) { const q = S.lq || (S.lq = new Float32Array(24)); LEGS.forEach((n, k) => { const b = T.b[n]; if (b) b.quaternion.toArray(q, k * 4); }); S.lqOk = 1; }
  else if (S.ph === 'on' && S.lqOk && !/^cling_/.test(nm)) LEGS.forEach((n, k) => { const b = T.b[n]; if (b) b.quaternion.fromArray(S.lq, k * 4); }); // coup porté d'un bras : les jambes pendent toujours
  const y = S.P[3], fo = S.vx * Math.sin(y) + S.vz * Math.cos(y), so = S.vx * Math.cos(y) - S.vz * Math.sin(y), f = cl(fo * F.trail, F.legMax), sd = cl(so * F.trail, F.legMax);
  for (const n of ['UpperLeg_L', 'UpperLeg_R']) { addTurn(T, n, T.ax, f); addTurn(T, n, T.az, sd); }
}
export const clingPost = post; // pour la suite de tests

const pre = ANIM_HOOKS.rigPre, last = ANIM_HOOKS.rigPost;
ANIM_HOOKS.rigPre = (R, L) => { addUndo(L.clgT); if (pre) pre(R, L); };
ANIM_HOOKS.rigPost = (R, L, u, dt, mesh) => { if (last) last(R, L, u, dt, mesh); post(R, L, u, dt, mesh); };
