// www/src/mob_fx.js — Les bêtes qui menacent et se battent, vues de près (rendu, retouche après beast_pounce ; Euler, bornes du rig,
// 0 allocation par image ; chiffres dans mob_pose.js) :
//  - menace (u.mood growl) : dos voûté, bassin bas, genoux raides (0,2 au plus), tête tendue vers lui (±0,9) ; l'ours balance la tête,
//    le cerf, le chamois et la chèvre abaissent les cornes ; queue raide qui tremble : beast_gait (MOODS.growl) ;
//  - fausse charge (« talk » bluff d'une bête, restraint.js) : course vers lui, freinage à 2,5 m antérieurs plantés et l'avant relevé, le
//    tronc qui glisse en avant puis revient, recul lent sur sa case ; les pattes suivent la course (u.spdB, lu par beast_gait) ;
//  - meute : au début du combat, le chef hurle puis regarde celui qu'il appelle ; quand un loup frappe, le suivant s'apprête pendant la
//    récupération du premier (packCue, posé par fight_fx) ;
//  - douleur : coup à une patte (u.hitZone), elle fléchit 0,3 s ; patte blessée (u.limpL, life_anim) : raide, elle ne porte que 30 %, le
//    tronc plonge et roule du côté sain à son appui, la tête pique. De loin (LOD1) : ni boiterie ni fléchissement.
import './beast_pounce.js'; // ses crochets d'abord : on s'y enchaîne
import { ANIM_HOOKS } from './anim_blend.js';
import { MATH_CAPS } from './data_world.js';
import { getNpc } from './state.js';
import { MOBP, bluffAt } from './mob_pose.js';
import { gaitMix, legAt } from './beast_phase.js';
import { srcYaw } from './herd_fx.js';
import { faceToward } from './loco.js';
import { TOUCH } from './anim_touch.js';

const FL = MATH_CAPS.FLAGS, N = {}, BZ = {}, MX = {}, LG = {};
const ZLEG = { arm_l: 0, arm_r: 1, leg_l: 2, leg_r: 3 }; // zone touchée (gesture.hitZone) -> patte : bras = antérieurs, jambes = postérieurs
const bump = (x) => (x > 0 && x < 1 ? Math.sin(x * Math.PI) : 0);
const clamp = (x, m) => (x < -m ? -m : x > m ? m : x);
const yawTo = (mesh, x, z) => { const a = Math.atan2(x - mesh.position.x, z - mesh.position.z) - mesh.rotation.y; return Math.atan2(Math.sin(a), Math.cos(a)); };
const HORNS = /^(stag|chamois|goat|aurochs|elk)$/;

function mobFx(R, dt, mesh) {
  const u = mesh.userData, P = R.P, H = R.info.hipH, sc = mesh.scale.x || 1, sp = P.spine || P.root, hd = P.head, near = u.lodNear !== false;
  if (!sp) return;
  const F = R.mf || (R.mf = { g: 0, off: 0 });
  // menace : posture tenue tant qu'elle gronde
  F.g += ((u.mood === 'growl' && !R.dead && !/^attack/.test(R.act) ? 1 : 0) - F.g) * Math.min(1, dt * 4);
  if (F.g > 0.01) {
    const g = F.g, G = MOBP.growl;
    sp.rotation.x += G.pitch * g; sp.position.y -= G.low * g / sc;
    const gk = Math.min(1, g * 1.1); for (const l of P.legs) if (l.knee) l.knee.rotation.x += (clamp(l.knee.rotation.x, G.knee) - l.knee.rotation.x) * gk;
    if (hd) {
      hd.rotation.y += (clamp(srcYaw(mesh), G.aim) - hd.rotation.y) * g;
      if (u.kind === 'bear') hd.rotation.y += Math.sin(R.t * 2.3) * 0.22 * g; else if (HORNS.test(u.kind)) hd.rotation.x += 0.35 * g;
    }
  }
  // fausse charge
  const B = u.bluffB;
  if (B) {
    B.t += dt; bluffAt(B.t, BZ); const off = BZ.d * B.d, Bf = MOBP.bluff;
    u.spdB = dt > 0 ? (off - F.off) / dt : 0; F.off = off;
    if (!u.lgo) { const o = u.lng || (u.lng = [0, 0]); o[0] = B.x * off; o[1] = B.z * off; }
    const k = BZ.brake;
    if (k > 0) {
      sp.rotation.x += Bf.pitch * k; sp.position.z += Bf.over * k / sc;
      for (let i = 0; i < 2 && i < P.legs.length; i++) { const l = P.legs[i]; if (l.hip) l.hip.rotation.x += (Bf.plant - l.hip.rotation.x) * k; if (l.knee) l.knee.rotation.x *= 1 - k; }
      if (hd) hd.rotation.x += 0.25 * k;
    }
    if (!BZ.on) { u.bluffB = null; u.spdB = 0; F.off = 0; if (!u.lgo && u.lng) { u.lng[0] = 0; u.lng[1] = 0; } }
  }
  // meute : le suivant s'apprête (il se ramasse, tête basse) ; le chef regarde celui qu'il appelle
  if (u.packCue > -MOBP.cue) {
    u.packCue -= dt; const w = u.packCue < 0 ? bump(-u.packCue / MOBP.cue) : 0;
    if (w) { sp.position.y -= 0.12 * w * H; sp.rotation.x += 0.1 * w; if (hd) hd.rotation.x += 0.15 * w; for (const l of P.legs) if (l.knee) l.knee.rotation.x += (l.front ? 0.35 : -0.4) * w; }
  }
  if (u.callT > 0) { u.callT -= dt; const w = u.callT < 1 ? Math.min(1, u.callT / 0.25, (1 - u.callT) / 0.2) : 0; if (w && hd) hd.rotation.y += clamp(yawTo(mesh, u.callX, u.callZ), 0.9) * w; }
  if (!near) return;
  // douleur : la patte touchée fléchit 0,3 s
  const z = ZLEG[u.hitZone], l0 = z !== undefined && /^(hit|flinch)/.test(R.act) && R.actT < 0.3 ? P.legs[z] : null;
  if (l0) { const w = bump(R.actT / 0.3); if (l0.knee) l0.knee.rotation.x += (l0.front ? 0.6 : -0.6) * w; if (l0.hip) l0.hip.rotation.x += (l0.front ? -0.2 : 0.2) * w; sp.position.y -= 0.05 * w * H; }
  else if (u.hitZone === 'head' && /^(hit|flinch)/.test(R.act) && R.actT < 0.3 && hd) hd.rotation.x -= 0.3 * bump(R.actT / 0.3);
  // boiterie : la patte blessée ne porte que 30 %
  const L = u.limpL, lb = L >= 0 ? P.legs[L] : null;
  if (lb && R.amp > 0.05 && !R.dead) {
    const M = MOBP.limp, st = legAt(R.ph, gaitMix(R.gw, L, MX), LG).st * R.amp * (1 - R.lie), side = L % 2 === 0 ? 1 : -1;
    if (lb.knee) lb.knee.rotation.x = clamp(lb.knee.rotation.x, M.knee);
    if (lb.hip) lb.hip.rotation.x *= 1 - 0.45 * st; // appui raccourci
    sp.position.y -= M.drop * (1 - M.load) * st * H; sp.rotation.z += side * M.roll * st;
    if (hd) hd.rotation.x += M.dip * st;
  }
}

// Fausse charge de la bête a vers m (évènement « talk » bluff) : elle court jusqu'à 2,5 m de lui, freine, recule sur sa case.
export function bluff(a, m) {
  if (!a || !m || !a.userData.rig) return;
  const dx = m.position.x - a.position.x, dz = m.position.z - a.position.z, L = Math.hypot(dx, dz) || 1, d = Math.max(0, L - MOBP.bluff.stop);
  faceToward(a, m.position.x, m.position.z); a.userData.bluffB = { t: 0, x: dx / L, z: dz / L, d };
}

// Le loup ia frappe ; le suivant de sa meute, au contact de la même cible, s'apprête dans `t` secondes (fin du temps actif du premier).
export function packCue(app, s, ia, id, t) {
  const cb = s.combat, e = s.ext[ia]; if (!cb || !e || e.grp === undefined) return;
  const k0 = cb.slots.indexOf(ia), d = getNpc(s, id, N), dx0 = d.gridX, dy0 = d.gridY;
  for (let k = 1; k < cb.n; k++) {
    const j = cb.slots[(k0 + k) % cb.n], g = j >= 0 && s.ext[j]; if (!g || g.grp !== e.grp) continue;
    const o = getNpc(s, j, N); if (!(o.bitFlags & FL.ALIVE) || Math.max(Math.abs(o.gridX - dx0), Math.abs(o.gridY - dy0)) > 2) continue;
    const m = app.ctx.entityMeshes.get(j + 1); if (m) m.userData.packCue = t; return;
  }
}

// Début d'un combat : le chef de chaque meute hurle, puis regarde le plus éloigné des siens.
export function packCall(app, s) {
  const cb = s.combat; if (!cb) return;
  for (let k = 0; k < cb.n; k++) {
    const i = cb.slots[k], e = i >= 0 && s.ext[i]; if (!e || e.grp === undefined || e.lead >= 0) continue;
    const n = getNpc(s, i, N); if (!(n.bitFlags & FL.BEAST) || (n.beastVar & 3) !== 0) continue;
    const m = app.ctx.entityMeshes.get(i + 1); if (!m) continue; let far = null, fd = 0;
    for (let q = 0; q < cb.n; q++) { const j = cb.slots[q], g = j >= 0 && j !== i && s.ext[j]; if (!g || g.grp !== e.grp) continue; const o = app.ctx.entityMeshes.get(j + 1), dd = o ? Math.hypot(o.position.x - m.position.x, o.position.z - m.position.z) : 0; if (dd > fd) { fd = dd; far = o; } }
    if (!far) continue;
    const u = m.userData; u.howl = 1.6; u.callT = 2.6; u.callX = far.position.x; u.callZ = far.position.z;
    if (TOUCH.play && u.lodNear !== false) TOUCH.play('amb_wolf_howl', m);
  }
}

// Évènements du cœur (fight_fx.feedFight) : fausse charge d'une bête, appel de la meute.
export function feedMob(app, ev) {
  const s = app.state, M = app.ctx.entityMeshes;
  for (const e of ev) {
    if (e.t === 'talk' && e.k === 'bluff' && e.a >= 0 && getNpc(s, e.a, N).bitFlags & FL.BEAST) bluff(M.get(e.a + 1), M.get(e.d + 1));
    else if (e.t === 'combat_start') packCall(app, s);
  }
}

const last = ANIM_HOOKS.beastPost;
ANIM_HOOKS.beastPost = (R, dt, mesh) => { if (last) last(R, dt, mesh); mobFx(R, dt, mesh); };
