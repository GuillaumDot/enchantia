// www/src/mob_life_fx.js — Les mobs P2 vus de près (rendu, retouche après beast_groom ; Euler, 0 allocation par image ; règles et
// chiffres dans mob_life.js) :
//  - retraite (évènement rout d'une bête) : 1 s à reculons face à celui qu'elle fuit, tête et dos bas ; puis elle lui tourne le dos et
//    trotte en boitant d'un postérieur (sa vraie patte blessée s'il y en a une : mob_fx), un regard en arrière toutes les 2 s ; 6 s ;
//  - rôde de nuit (maraude loin de sa proie, eco_hunt) : à chaque arrêt, museau au sol, narines à 6 Hz (ni patte levée ni arrêt figé) ;
//  - curée (humeur eat près de la carcasse) : arrache (tête vers elle, prise, tirée en arrière, secousses à 3 Hz, sans secousse de
//    loin), mâche tête haute, regarde autour ; un autre que la curée approche à 3 m : pattes avant sur la carcasse, tête basse vers lui.
// stepMobEnv (anim_sim, deux fois par seconde) : nuit, et qui approche de chaque bête à la curée ; feedMob2 : la bête qui décroche.
import './beast_groom.js'; // ses crochets d'abord : on s'y enchaîne
import { ANIM_HOOKS } from './anim_blend.js';
import { MOB2, feedAt, routFoe, nightOf } from './mob_life.js';
import { MOBP } from './mob_pose.js';
import { gaitMix, legAt } from './beast_phase.js';

const TAU = Math.PI * 2, FD = {}, MX = {}, LG = {}, ENV2 = { g: 0, night: false }, EAT = [];
const cl = (a, m) => (a < -m ? -m : a > m ? m : a), sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const yawTo = (mesh, x, z) => { const a = Math.atan2(x - mesh.position.x, z - mesh.position.z) - mesh.rotation.y; return Math.atan2(Math.sin(a), Math.cos(a)); };
const gone = (m) => { const u = m.userData, R = u.rig; return !m.parent || !!u.hide || (R && R.dead > 0.5) || /^(die|death|still|down)/.test(u.anim || ''); };

// Deux fois par seconde : la nuit, et pour chaque bête à la curée vue de près, le plus proche qui s'en approche (pas un autre mangeur).
export function stepMobEnv(ctx, s, dt) {
  if ((ENV2.g -= dt) > 0 || !ctx || !ctx.entityMeshes) return; ENV2.g = 0.5; ENV2.night = !!s && nightOf(s.minute); EAT.length = 0;
  for (const m of ctx.entityMeshes.values()) { const u = m.userData; if (!u) continue; if (u.beast && u.mood === 'eat' && u.lodNear !== false && m.parent) EAT.push(m); else if (u.fdG) u.fdG = null; }
  const r2 = MOB2.feed.guard ** 2;
  for (const m of EAT) {
    const u = m.userData; let b = null, bd = r2;
    for (const o of ctx.entityMeshes.values()) {
      if (o === m || o.userData.mood === 'eat' || o.userData.entityId - 1 === u.preyI || gone(o)) continue;
      const d = (o.position.x - m.position.x) ** 2 + (o.position.z - m.position.z) ** 2; if (d < bd) { bd = d; b = o; }
    }
    u.fdG = b;
  }
}

// Évènements du cœur (anim_sim.feedSimAnim) : la bête qui décroche (rout) garde l'œil sur celui qu'elle fuit.
export function feedMob2(app, ev) {
  const M = app.ctx && app.ctx.entityMeshes, s = app.state; if (!M || !s) return;
  for (const e of ev) {
    if (e.t !== 'rout' || !(e.idx >= 0)) continue;
    const m = M.get(e.idx + 1), u = m && m.userData; if (!u || !u.beast || !u.rig || u.kind === 'horse') continue; // le cheval attelé garde son cap
    const f = routFoe(s, e.idx), o = f >= 0 ? M.get(f + 1) : null; if (o) u.rtB = { t: 0, o };
  }
}

function retreat(R, dt, mesh, u, P, sp, hd, H) {
  const B = u.rtB, T = MOB2.rout; B.t += dt;
  if (B.t > T.T || R.dead > 0.1 || !B.o.parent) { u.rtB = null; if (!u.bluffB) u.spdB = 0; return; }
  if (B.t < T.back) { // à reculons, face à lui : le cap tenu (loco.js), les pattes à rebours (beast_gait lit u.spd + u.spdB)
    const w = sm(B.t / 0.15) * sm((T.back - B.t) / 0.15), sh = u.shaft || (u.shaft = [0, 0]);
    sh[0] = Math.atan2(B.o.position.x - mesh.position.x, B.o.position.z - mesh.position.z); sh[1] = 2;
    if (!u.bluffB) u.spdB = -2 * (u.spd || 0);
    sp.position.y -= T.low * H * w; sp.rotation.x += 0.08 * w; if (hd) hd.rotation.x += T.head * w;
    return;
  }
  if (!u.bluffB) u.spdB = 0;
  const L = u.limpL >= 0 ? -1 : 2 + ((u.entityId | 0) & 1), lb = L >= 0 ? P.legs[L] : null; // sans blessure à une patte : un postérieur
  if (lb && u.lodNear !== false && R.amp > 0.05) {
    const M = MOBP.limp, st = legAt(R.ph, gaitMix(R.gw, L, MX), LG).st * R.amp;
    if (lb.knee) lb.knee.rotation.x = cl(lb.knee.rotation.x, M.knee); if (lb.hip) lb.hip.rotation.x *= 1 - 0.45 * st;
    sp.position.y -= M.drop * (1 - M.load) * st * H; sp.rotation.z += (L % 2 === 0 ? 1 : -1) * M.roll * st; if (hd) hd.rotation.x += M.dip * st;
  }
  const k = (B.t - T.back + T.look - 1.2) % T.look, lw = k < T.ld ? Math.sin(k / T.ld * Math.PI) : 0; // un regard en arrière, 1,2 s après le demi-tour
  if (lw && hd) { const a = yawTo(mesh, B.o.position.x, B.o.position.z); hd.rotation.y += (cl(a, T.yaw) - hd.rotation.y) * lw; sp.rotation.y += cl(a, 1) * 0.25 * lw; }
}

function feast(R, dt, mesh, u, P, sp, hd, H) {
  const S = R.ml || (R.ml = { e: 0, g: 0 }), on = u.mood === 'eat' && !(u.killT > 0) && !R.dead;
  S.e += ((on ? 1 : 0) - S.e) * Math.min(1, dt * 3); S.g += ((on && u.fdG ? 1 : 0) - S.g) * Math.min(1, dt * 4);
  if (S.e < 0.01) return;
  const F = MOB2.feed, e = S.e * (1 - S.g), t = R.t, near = u.lodNear !== false; feedAt(u.entityId | 0, t, FD);
  const tw = FD.tear * e, pull = tw * sm((FD.x - 0.3) / 0.4), c = FD.chew * e, lk = FD.look * e;
  if (tw > 0) { // arracher : la prise, puis tirer en arrière ; secousses de près
    if (u.srcOn) hd.rotation.y += (cl(yawTo(mesh, u.srcX, u.srcZ), 0.6) - hd.rotation.y) * tw;
    hd.rotation.x += 0.15 * tw; sp.position.z -= F.pull * H * pull; sp.rotation.x -= F.lean * pull;
    if (near) { hd.rotation.y += Math.sin(t * TAU * F.hz) * F.shake * tw; sp.rotation.z += Math.sin(t * TAU * F.hz + 0.6) * 0.05 * tw; }
  }
  if (c > 0) hd.rotation.x += (F.up + Math.sin(t * TAU * 2.2) * 0.05 - hd.rotation.x) * c; // mâcher, tête haute
  if (lk > 0) hd.rotation.y += (F.yaw * FD.sd - hd.rotation.y) * lk; // regarder autour
  if (S.g > 0.01) { // un autre approche : pattes avant sur la carcasse, tête basse vers lui
    const g = S.g, o = u.fdG;
    for (let i = 0; i < 2 && i < P.legs.length; i++) { const l = P.legs[i]; if (l.hip) l.hip.rotation.x += (-F.paw - l.hip.rotation.x) * g; if (l.knee) l.knee.rotation.x += (cl(l.knee.rotation.x, F.knee) - l.knee.rotation.x) * g; }
    sp.position.y -= 0.05 * H * g; sp.rotation.x += 0.1 * g;
    hd.rotation.x += (0.35 - hd.rotation.x) * g; if (o) hd.rotation.y += (cl(yawTo(mesh, o.position.x, o.position.z), 0.9) - hd.rotation.y) * g;
  }
}

function mobLife(R, dt, mesh) {
  const u = mesh.userData, P = R.P, hd = P && P.head, sp = P && (P.spine || P.root); if (!sp) return;
  const H = R.info.hipH;
  if (u.rtB) retreat(R, dt, mesh, u, P, sp, hd, H);
  // rôde de nuit, loin de sa proie : à l'arrêt, il flaire le sol (beast_pounce ne fige pas l'arrêt quand u.prowlS > 0,5)
  const pr = u.mood === 'stalk' && ENV2.night && u.preyI >= 0 && (u.preyD | 0) > MOB2.prowl.near && R.amp < 0.15 && !R.dead ? 1 : 0;
  u.prowlS = (u.prowlS || 0) + (pr - (u.prowlS || 0)) * Math.min(1, dt * 5);
  if (u.prowlS > 0.01 && hd) { const w = u.prowlS, t = R.t; hd.rotation.x += (0.55 + Math.sin(t * TAU * 6) * 0.03 - hd.rotation.x) * w; hd.rotation.y += (Math.sin(t * 0.9 + (u.entityId | 0)) * 0.35 - hd.rotation.y) * w; }
  if (hd) feast(R, dt, mesh, u, P, sp, hd, H);
}

const last = ANIM_HOOKS.beastPost;
ANIM_HOOKS.beastPost = (R, dt, mesh) => { if (last) last(R, dt, mesh); mobLife(R, dt, mesh); };
