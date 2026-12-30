// www/src/gfx_grip.js — Les prises en main sur l'humain riggé (rendu ; même règle pour le héros et pour chaque habitant). grip.js dit
// comment l'objet se tient ; ici on le pose : l'arme sort du poing côté pouce, à l'angle de sa famille ; les armes et outils à deux mains
// sont posés sur la ligne des deux mains et l'autre main vient serrer le manche à sa place (cinématique inverse à deux os), poing tourné
// autour du manche ; le bouclier est sanglé à l'avant-bras, face au dehors ; l'outil du geste (bêche, pelle, fourche, pioche, faux…)
// paraît en main le temps du geste, l'outil de rôle (ToolMount) s'efface alors. Le rang de maîtrise (knack.rankOf) règle l'écart des
// mains, la pointe qui tombe, le tremblement, le bouclier de travers. Retouches posées en tout dernier (ANIM_HOOKS.rigLast, après le
// rattrapage d'anim_inert : sinon un coup de pioche vif passait pour un saut de pose, les bras traînaient et l'outil partait de travers)
// et défaites les premières à l'image suivante (rigFirst), là où le mixer n'a pas réécrit l'os. État par corps : u.gripS (u.grip est aux
// prises d'escalade, climb_grip.js).
import * as THREE from '../vendor/three.module.min.js';
import { ANIM_HOOKS } from './anim_blend.js';
import './anim_inert.js'; // ses crochets d'abord : on les enchaîne
import { gripOf, kindOf, shieldKind, rankFam, wobble } from './grip.js';
import { toolMesh } from './gfx_grip_tools.js'; import { toolNow, fadeIn, fadeOut, fadeStep } from './tool_hold.js'; // l'outil gardé le temps d'un souffle ou d'une phrase, son fondu
import { heftGrip, heftKit, lagOne, lagAxis, shieldDrop, holdTorch, hang, carryUp } from './gfx_grip_heft.js'; // le poids de l'objet : inertie, pointe qui tombe, torche, lanterne
import { reachKit, reachStep, reachPose } from './gfx_reach.js'; // dégainer, rengainer : la main sur l'objet rangé
import { ask } from './carry_links.js';
import { rankOf } from './knack.js';
import { drawPasses } from './gfx_passes.js';
import { patchDarkDioramaMaterial } from './gfx_materials.js';

const H = Math.PI / 2, SCAN = 0.4, C = { t: 0 };
// Angle de l'objet au-delà de l'axe du pouce, vers les phalanges (rad) ; décalage le long de l'objet (m).
const TH = { blade1: 0.45, haft1: 0.2, pole1: 1.25, bow: 0, cord: 1.1, fist: 0, walk: 0.05, blade2: 0.35, xbow: 1.45, hammer: 0.2, trowel: 0.6, knife: 0.5, tongs: 0.45, pestle: 0,
  beater: 0.3, rod: 0.7, ladle: 0.45, brush: 0.9, sickle: 0.3, hatchet: 0.2, saw: 0.55, shuttle: 0.9 };
const SHIFT = { walk: -0.55, pole1: -0.1 };
const SHD = { hi: [0.04, -0.02, 0.34], l: [0, -0.16, 0.04], r: [0.04, 0.24, 0.02] }, SHD0 = [0, 0, 0]; // bouclier en garde dirigée : devant, en travers, hauteur (m)
const AIM = [0.38, 0.26, 0.14, 0.1, 0.08], GUARD = [[0.24, -0.16, -0.26], [0.28, -0.09, -0.18], [0.32, -0.03, -0.12], [0.34, 0, -0.08], [0.35, 0.02, -0.06]]; // pointe en garde (rad) ; main du bouclier : devant, en travers, hauteur (m)
const NB = ['UpperArm_L', 'LowerArm_L', 'Hand_L', 'UpperArm_R', 'LowerArm_R', 'Hand_R', 'Chest'];
const vP = new THREE.Vector3(), vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), vD = new THREE.Vector3(), vE = new THREE.Vector3(), vS = new THREE.Vector3(), vT = new THREE.Vector3(), vN = new THREE.Vector3();
const qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), qP = new THREE.Quaternion(), mA = new THREE.Matrix4(), mB = new THREE.Matrix4(), eA = new THREE.Euler();
const pA = new THREE.Vector3(), pF = new THREE.Vector3(), fW = new THREE.Vector3(), aX = new THREE.Vector3(), oR = new THREE.Vector3(), qQ = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), WB = [0, 0];

// Ce qu'on tient n'est jamais tramé : les armes (gfx_arms, .glb) ont le matériau du décor, troué en lucarne près de la ligne caméra-héros
// (gfx_materials, « hole ») — la lame du héros et celles qui passent devant lui devenaient des fantômes pointillés. Copie pleine, partagée.
const SOLID = new Map();
function solidMat(m) {
  if (!m || !m.userData || !m.userData.darkDiorama || m.userData.solid) return m;
  let c = SOLID.get(m); if (!c) { c = m.clone(); c.userData = { ...m.userData, solid: 1 }; patchDarkDioramaMaterial(c, { rimLight: true }); SOLID.set(m, c); }
  return c;
}
function solid(o) { if (!o || o.userData.solidGrip) return; o.userData.solidGrip = 1; o.traverse((m) => { if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map(solidMat) : solidMat(m.material); }); }

function bones(L) {
  if (L.gripB) return L.gripB;
  const B = { b: {}, on: [], q0: [], q1: [], n: 0 }; for (const n of NB) B.b[n] = L.root.getObjectByName(n);
  B.tm = L.root.getObjectByName('ToolMount'); return (L.gripB = B);
}
function mark(B, b) { for (let k = 0; k < B.n; k++) if (B.on[k] === b) return b; const i = B.n++; B.on[i] = b; (B.q0[i] || (B.q0[i] = new THREE.Quaternion())).copy(b.quaternion); if (!B.q1[i]) B.q1[i] = new THREE.Quaternion(); return b; }
function turnWorld(B, b, dq) { mark(B, b); b.parent.getWorldQuaternion(qP); qA.copy(qP).invert().multiply(dq).multiply(qP); b.quaternion.premultiply(qA); b.updateWorldMatrix(false, true); }

// Bras `s` ('L' | 'R') : la paume (socket) va sur p (monde). Deux passes : le coude s'ouvre, l'épaule vise, la paume est recalée.
function ik(B, L, s, p, sock, w = 1) {
  const U = B.b['UpperArm_' + s], F = B.b['LowerArm_' + s], Hd = B.b['Hand_' + s]; if (!U || !F || !Hd || w < 0.01) return;
  if (w < 1) p.lerpVectors(sock.getWorldPosition(vC), p, w);
  for (let k = 0; k < 2; k++) {
    sock.getWorldPosition(vC); Hd.getWorldPosition(vB); vT.copy(p).sub(vC.sub(vB)); // le poignet là où la paume ira
    U.getWorldPosition(vS); F.getWorldPosition(vE);
    const l1 = vS.distanceTo(vE), l2 = vE.distanceTo(vB), d = Math.max(Math.abs(l1 - l2) + 0.02, Math.min(l1 + l2 - 0.005, vS.distanceTo(vT)));
    vA.copy(vS).sub(vE).normalize(); vD.copy(vB).sub(vE).normalize();
    const cur = Math.acos(Math.max(-1, Math.min(1, vA.dot(vD)))), want = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2))));
    vN.crossVectors(vA, vD); if (vN.lengthSq() < 1e-6) vN.set(1, 0, 0).applyQuaternion(L.root.getWorldQuaternion(qB)); vN.normalize();
    qB.setFromAxisAngle(vN, want - cur); turnWorld(B, F, qB);
    Hd.getWorldPosition(vB); qB.setFromUnitVectors(vA.copy(vB).sub(vS).normalize(), vD.copy(vT).sub(vS).normalize()); turnWorld(B, U, qB);
  }
}
// Le poing de la main `s` tourné autour du manche d'axe ax (monde) : l'axe du pouce (Z du socket) sur ±ax, le plus proche.
function wrap(B, s, sock, ax, G, w = 1) { // le sens gardé d'une image à l'autre (pas de poignet qui se retourne en plein geste)
  const Hd = B.b['Hand_' + s]; if (!Hd) return;
  vA.copy(Z).applyQuaternion(sock.getWorldQuaternion(qB)); const d = vA.dot(ax), k = 'ws' + s, sg = G[k] && d * G[k] > -0.35 ? G[k] : d < 0 ? -1 : 1; G[k] = sg;
  vD.copy(ax).multiplyScalar(sg); if (w < 1) vD.lerp(vA, 1 - w).normalize(); qB.setFromUnitVectors(vA, vD); turnWorld(B, Hd, qB);
}
// Pose l'objet o (enfant d'un socket) à la position / orientation monde p, q.
function placeWorld(o, p, q) {
  const par = o.parent; par.updateWorldMatrix(true, false); mA.copy(par.matrixWorld).invert();
  mB.compose(p, q, vS.set(1, 1, 1)).premultiply(mA); mB.decompose(vT, qA, vS); o.position.copy(vT); o.quaternion.copy(qA);
}
// Base monde : Y = ax, Z = ref rendu orthogonal.
function basis(ax, ref, q) {
  vD.copy(ref).addScaledVector(ax, -ref.dot(ax)); if (vD.lengthSq() < 1e-4) vD.set(1, 0, 0).addScaledVector(ax, -ax.x); vD.normalize();
  vE.crossVectors(ax, vD); mA.makeBasis(vE, ax, vD); return q.setFromRotationMatrix(mA);
}
heftKit({ ik, placeWorld, basis, wrap }); reachKit({ ik, placeWorld, wrap });

function oneHand(e, G) { // l'objet suit le poing : pouce, angle de sa famille, pointe qui tombe et tremble selon le rang
  const g = e.g, o = e.obj, th = H + (TH[g.kind] ?? 0.3) + (g.one && !/^(bow|fist|walk)$/.test(g.kind) ? g.droop : 0) + (e.hv ? e.hv.droop : 0);
  wobble(g.wob, G.t, G.id, WB); eA.set(th + WB[0], 0, WB[1]); o.quaternion.setFromEuler(eA); lagOne(e.hv, o, G.dt); // le fer lourd traîne derrière la main
  o.position.set(0.012, g.fist ? -g.fist : 0, 0); const sh = (SHIFT[g.kind] || 0) + g.y; if (sh) o.position.add(vA.set(0, sh, 0).applyQuaternion(o.quaternion));
}

function twoHand(e, G, B, L, mesh, wl = 1) { // ligne des deux mains (manches) ou objet rigide (espadon, arbalète) ; l'autre main vient serrer
  const g = e.g, o = e.obj, sa = L.sock.Socket_HandR, sf = L.sock.Socket_HandL;
  oneHand(e, G); if (!sa || !sf) return; const sc = sa.getWorldScale(vS).x;
  if (!g.line) { o.updateWorldMatrix(true, false); ik(B, L, 'L', o.localToWorld(vP.set(0, g.f, 0)), sf); o.getWorldQuaternion(qP); wrap(B, 'L', sf, vA.set(0, 1, 0).applyQuaternion(qP), G); return; }
  const pa = sa.getWorldPosition(pA), pf = sf.getWorldPosition(pF), fw = fW.set(0, 0, 1).applyQuaternion(mesh.getWorldQuaternion(qB));
  const rearA = g.lead === 'swing' || (g.lead === 'down' ? pa.y - pf.y + (G.rear ? 0.06 : -0.06) >= 0 : vA.copy(pa).sub(pf).dot(fw) + (G.rear ? -0.06 : 0.06) <= 0); G.rear = rearA;
  const line = vB.copy(rearA ? pf : pa).sub(rearA ? pa : pf), dl = line.length(); line.normalize();
  o.updateWorldMatrix(true, false); const rig = vD.set(0, 1, 0).applyQuaternion(o.getWorldQuaternion(qP)); if (rig.dot(g.dip ? vA.copy(fw).addScaledVector(UP, -1) : line) < 0) rig.negate(); // mains serrées : le fer vers le sol devant soi
  const w = Math.max(0, Math.min(1, (dl - 0.12) / 0.2)), ax = aX.copy(rig).lerp(line, w).normalize();
  const an = g.len ? Math.asin(Math.max(0.2, Math.min(0.97, ((rearA ? pa : pf).y - mesh.matrixWorld.elements[13]) / ((g.len - g.a) * sc)))) : 0; // l'angle où le fer touche terre
  if (g.dip) ax.lerp(vA.copy(fw).multiplyScalar(Math.cos(an)).addScaledVector(UP, -Math.sin(an)), g.dip).normalize(); // le fer va au sol devant soi
  else if (g.lead === 'swing') { // au bout des bras : poignet armé quand les bras montent, dans l'axe des bras à l'impact (la houe jusqu'en terre)
    B.b.UpperArm_R.getWorldPosition(vA); const el = Math.atan2(pa.y - vA.y, vA.sub(pa).dot(fw) * -1); let be = Math.min(3.25, el + 1.5 * Math.max(0, Math.min(1, (el + 0.5) / 2.2)) - 0.3);
    if (g.len) be += (-an - be) * Math.max(0, Math.min(1, (0.35 - el) / 0.7));
    ax.copy(fw).multiplyScalar(Math.cos(be)).addScaledVector(UP, Math.sin(be)).normalize();
  } else if (g.lead === 'fwd' && G.sw > 0.01) { const pt = AIM[g.r]; ax.lerp(vA.copy(fw).multiplyScalar(Math.cos(pt)).addScaledVector(UP, Math.sin(pt)), 0.7 * G.sw).normalize(); } // en garde : la pointe vers l'adversaire
  wobble(g.wob, G.t, G.id, WB); ax.applyAxisAngle(UP, WB[0]); ax.applyAxisAngle(vE.crossVectors(UP, fw).normalize(), WB[1]); lagAxis(e.hv, o, ax, G.dt);
  const ta = (rearA ? g.a : g.f) * sc, tf = (rearA ? g.f : g.a) * sc;
  wrap(B, 'R', sa, ax, G); sa.getWorldPosition(pa);
  // Le fer du bon côté : la faux couchée vers la gauche, la bêche et la pelle face en avant, tout tranchant du côté où le coup tombe.
  const org = oR.copy(pa).addScaledVector(ax, -ta), ref = g.kind === 'scythe' ? vA.crossVectors(UP, fw) : g.lead === 'down' ? fw : vA.copy(fw).multiplyScalar(ax.y).addScaledVector(UP, -ax.dot(fw));
  placeWorld(o, org, basis(ax, ref, qQ));
  let sep = tf - ta; const dir = sep < 0 ? -1 : 1, U = B.b.UpperArm_L; sep *= dir;
  if (U && B.b.LowerArm_L && B.b.Hand_L) { // l'autre main serre où le bras arrive : jamais tendue dans le vide vers une prise trop loin
    U.getWorldPosition(vS); B.b.LowerArm_L.getWorldPosition(vE); B.b.Hand_L.getWorldPosition(vB);
    const r = (vS.distanceTo(vE) + vE.distanceTo(vB)) * 0.97 + 0.05 * sc, b = vA.copy(pa).sub(vS).dot(ax) * dir, disc = b * b - vA.lengthSq() + r * r;
    sep = Math.max(0.16 * sc, Math.min(sep, disc > 0 ? Math.sqrt(disc) - b : -b));
  }
  ik(B, L, 'L', vP.copy(pa).addScaledVector(ax, dir * sep), sf, wl); wrap(B, 'L', sf, ax, G, wl); // wl : la main qui lâche une hampe qu'on redresse (gfx_grip_heft.carryUp)
}

function strap(e, G, B, L, mesh) { // bouclier sanglé : au milieu de l'avant-bras, face au dehors (loin du buste), haut vers le ciel
  const g = e.g, F = B.b.LowerArm_L, Hd = B.b.Hand_L, ch = B.b.Chest; if (!F || !Hd || !ch) return;
  if (G.sw > 0.01 && L.sock.Socket_HandL) { // en garde : l'avant-bras en travers de la poitrine, le bouclier devant soi (bas et de côté chez le novice)
    const k = GUARD[g.r], o = G.gd || SHD0, fw = vN.set(0, 0, 1).applyQuaternion(mesh.getWorldQuaternion(qB)), sc = ch.getWorldScale(vS).x; // o : le bouclier va vers la menace (clips_guard, fight_read.guardDir)
    ch.getWorldPosition(vP).addScaledVector(fw, (k[0] + o[0]) * sc).addScaledVector(vA.crossVectors(fw, UP), (k[1] + o[1]) * sc).addScaledVector(UP, (k[2] + o[2] - shieldDrop(e.hv)) * sc); ik(B, L, 'L', vP, L.sock.Socket_HandL, G.sw);
  }
  const pe = F.getWorldPosition(pA), pw = Hd.getWorldPosition(pF), f = fW.copy(pw).sub(pe).normalize();
  const c = pe.lerp(pw, 0.55), n = aX.copy(c).sub(ch.getWorldPosition(vA)); n.addScaledVector(f, -n.dot(f)); if (n.lengthSq() < 1e-4) n.set(1, 0, 0); n.normalize();
  n.applyAxisAngle(f, g.tilt * (G.id & 1 ? 1 : -1)); const sc = F.getWorldScale(vS).x;
  vD.copy(UP).addScaledVector(n, -n.y); if (vD.lengthSq() < 1e-3) vD.copy(f); vD.normalize(); vE.crossVectors(vD, n); // haut du bouclier vers le ciel, face = n
  placeWorld(e.obj, c.addScaledVector(n, (0.045 + g.loose) * sc), qQ.setFromRotationMatrix(mA.makeBasis(vE, vD, n)));
}

function rigLast(R, L, u, dt, mesh) {
  const G = u.gripS; if (!G || u.lodNear === false) return;
  G.t += dt; G.dt = dt; work(G, u, R, L); if (u.carryS) for (const o of u.carryS.objs) solid(o); // l'arme au dos ou à la ceinture non plus n'est jamais tramée
  const e1 = G.R && G.R.obj && G.R.obj.parent ? G.R : null, e2 = G.L && G.L.obj && G.L.obj.parent ? G.L : null, B = bones(L);
  const rw = reachStep(u, R, L, B, dt); if (!e1 && !e2) { if (rw) for (let i = 0; i < B.n; i++) B.q1[i].copy(B.on[i].quaternion); return; } // dégainer : la main va d'abord à l'objet rangé (gfx_reach.js)
  const busyL = u.reach && u.reach.hand === 'L', F = R.flow, act = F && F.act && !F.act.out;
  G.sw += ((F && F.lc && F.lc.fight > 0.5 && !act ? 1 : 0) - G.sw) * Math.min(1, dt * 6); if (u.guard !== G.gn) { G.gn = u.guard; const d = /_(hi|l|r)$/.exec(u.guard || ''); G.gd = d ? SHD[d[1]] : null; } // en garde, sans geste en cours ; tournée vers la menace
  if ((e1 && (!e1.g.one || e1.torch)) || (e2 && (e2.g.strap || e2.torch))) L.root.updateWorldMatrix(true, true);
  if (e1) { const hd = e1.work && !!carryUp.tool(e1.g.kind) && !!(G.hld || G.up), up = !e1.torch && (hd || !!carryUp.how(e1.g.kind)); // arme longue : au repos elle se porte d'une main, droite ou sur l'épaule ; le long outil aussi, le temps d'un souffle (tool_hold.js)
    if (e1.torch) holdTorch(e1, G, B, L, mesh, u, dt, act && F.act.D.mask.ar) || oneHand(e1, G); else if (e1.g.hang) hang(e1, G, mesh, dt, u); else if (e1.g.one || busyL || rw & 1 || (up && G.up > 0.99)) oneHand(e1, G); else twoHand(e1, G, B, L, mesh, up ? 1 - (G.up || 0) : 1);
    if (up) carryUp(e1, G, B, mesh, L.sock.Socket_HandR, dt, hd ? !!G.hld && !u.fight : !(rw & 1 || u.fight || (act && F.act.D.mask.ar && !reachStep.tail(u, !e1.g.one))), L); // u.fight, pas le poids de la garde : on part de la garde encore entière
    reachPose(u, 'R', e1.obj, e1.g.one ? false : e1.g, dt, B, L.sock.Socket_HandR, G); } // main gauche prise ailleurs : l'objet reste au poing droit
  if (e2 && !busyL) { if (e2.g.strap) strap(e2, G, B, L, mesh); else if (e2.g.hang) hang(e2, G, mesh, dt, u); else if (!e2.torch || !holdTorch(e2, G, B, L, mesh, u, dt, act && F.act.D.mask.al)) oneHand(e2, G); reachPose(u, 'L', e2.obj, false, dt); }
  for (let i = 0; i < B.n; i++) B.q1[i].copy(B.on[i].quaternion);
}
function rigFirst(R, L) {
  const B = L.gripB; if (!B || !B.n) return;
  for (let i = B.n - 1; i >= 0; i--) { const b = B.on[i]; if (b.quaternion.equals(B.q1[i])) b.quaternion.copy(B.q0[i]); }
  B.n = 0;
}
const first = ANIM_HOOKS.rigFirst, last = ANIM_HOOKS.rigLast;
ANIM_HOOKS.rigFirst = (R, L) => { rigFirst(R, L); if (first) first(R, L); };
ANIM_HOOKS.rigLast = (R, L, u, dt, mesh) => { if (last) last(R, L, u, dt, mesh); rigLast(R, L, u, dt, mesh); };

// L'outil du geste en cours (acte ou tenue d'anim_flow) : monté dans la main droite le temps du geste, l'outil de rôle s'efface. Un
// geste qui ne prend pas le bras droit (hochement, main gauche libre) laisse l'outil de la tenue en main.
function work(G, u, R, L) {
  const k = toolNow(R.flow, u, G), B = bones(L), tool = u.look && u.look.tool, sk = L.sock.Socket_HandR; fadeStep(G, G.dt);
  if (k === G.wk && (!G.wo || G.wo.parent === sk)) { if (!G.wo && !G.wx && !k) toolNow.role(G, B.tm, !G.armed && !!(u.itS && u.itS.o)); return; } // l'outil de rôle revient quand l'autre a fini de s'effacer, et que ses bras sont libres
  const same = k === G.wk; if (G.wo) { if (same || G.armed || !G.dt) G.wo.removeFromParent(); else fadeOut(G, G.wo); G.wo = null; if (G.R && G.R.work) { G.R = null; if (!same) G.up = 0; } }
  if (G.tmHid && (k || G.armed)) { G.tmHid.visible = true; G.tmHid = null; }
  G.wk = k; if (!k) return;
  if (k === tool && B.tm) { G.R = { obj: B.tm.children[0], g: gripOf(k, G.rank), work: 1 }; return; } // le marteau du forgeron, déjà en main
  const o = (G.tools || (G.tools = {}))[k] || (G.tools[k] = toolMesh(k)); if (!o || !sk) return;
  sk.add(o); if (!same) fadeIn(G, o); G.wo = o; G.R = { obj: o, g: gripOf(k, G.rank), work: 1 }; // même outil, autre niveau de détail : sans fondu
  if (B.tm && B.tm.visible) { B.tm.visible = false; G.tmHid = B.tm; }
}

// Ce que chacun a en main et son rang (≈ 2 fois par seconde) ; les corps écrivent le pochoir que les silhouettes X-Ray respectent.
function scan(s, i, mesh, u, G) {
  const S = u.carryS, c = S && S.c, drawn = !!(S && S.shown && c), L = u.rig.lods[u.rig.cur], e = (s.ext && s.ext[i]) || {};
  G.hand = e.hand || ''; G.wa = null; G.armed = drawn && !!(c.wk || c.sh);
  const inHand = (sock) => (S && sock ? S.objs.find((o) => o.parent === sock && o.userData.grip !== 'torch' && o.userData.grip !== 'lantern') : null) || null;
  const T = (S && S.objs.find((o) => o.userData.grip === 'torch' && o.parent)) || null, tor = !T ? '' : T.parent === L.sock.Socket_HandL ? 'L' : 'R'; let rk = 2, R = null, Lh = null; const hv = c && c.wk ? heftGrip(s, i, c.wk, u) : null; if (!T) u.lampAt = null;
  if (drawn && c.wk) {
    const arm = ask('armOf', c.wk) || { fam: c.w === 'bow' ? 'bow' : c.w === 'crossbow' ? 'xbow' : 'blade', base: c.w, two: c.two }, shIn = !!c.sh && !(c.two || c.w === 'bow');
    const k0 = kindOf(arm, shIn || tor === 'L'), k = hv.two && !shIn && !tor ? kindOf.both(k0) : k0; rk = rankOf(s, i, rankFam(k, c.wk));
    const sock = k === 'bow' ? L.sock.Socket_HandL : L.sock.Socket_HandR, ent = { obj: inHand(sock), g: gripOf(k, rk), hv, key: c.wk };
    if (k === 'bow') Lh = ent; else R = ent;
    if (shIn) { const sk = shieldKind(c.sh); Lh = { obj: inHand(L.sock.Socket_HandL), g: gripOf(sk, rankOf(s, i, 'shield')), hv: heftGrip(s, i, c.sh, u) }; }
  } else if (drawn && c.sh) Lh = { obj: inHand(L.sock.Socket_HandL), g: gripOf(shieldKind(c.sh), rk = rankOf(s, i, 'shield')), hv: heftGrip(s, i, c.sh, u) };
  else if (u.look && /^(staff|stick|lantern)$/.test(u.look.tool || '')) { const tm = bones(L).tm, e = tm && tm.visible && tm.children[0] ? { obj: tm.children[0], g: gripOf(u.look.tool === 'lantern' ? 'lantern' : 'walk', 2) } : null; if (e && e.g.hang) Lh = e; else R = e; }
  if (T) { const e = { obj: T, g: gripOf('torch', 2), torch: tor }; if (tor === 'L') Lh = e; else R = e; } // torche allumée : tenue haute (gfx_grip_heft)
  const Ln = S && S.objs.find((o) => o.userData.grip === 'lantern' && o.parent); if (Ln) { const e = { obj: Ln, g: gripOf('lantern', 2) }; if (Ln.parent === L.sock.Socket_HandL) Lh = e; else R = e; } // lanterne allumée : pendue (hang)
  solid(R && R.obj); solid(Lh && Lh.obj); G.rank = rk; u.hvRate = hv ? hv.rate : 1; if (!G.wk) { G.R = R; G.L = Lh; } else G.L = Lh; // u.hvRate : vitesse des coups et du dégainer selon le poids pour ce bras (gfx_grip_heft.heftRate)
  if (G.wk && G.R) G.R.g = gripOf(G.wk, rankOf(s, i, rankFam(G.wk)));
  const np = u.parts ? u.parts.length : 0; if (G.np !== np) { G.np = np; drawPasses.solid(mesh); }
}

export function stepGrip(ctx, s, dt) {
  if (!ctx || !ctx.entityMeshes || !s) return 0;
  C.t += dt; C.s = s; let n = 0;
  for (const [id, mesh] of ctx.seen || ctx.entityMeshes) {
    const u = mesh.userData; if (!u.rig || u.beast || !mesh.visible || u.lodNear === false) continue;
    const G = u.gripS || (u.gripS = { id, t: 0, sw: 0, next: (id % 9) * 0.045, R: null, L: null, rank: 2, wk: '', hand: '' });
    if (C.t < G.next) continue; G.next = C.t + SCAN; scan(s, id - 1, mesh, u, G); n++;
  }
  return n;
}
// Ce que gfx_carry vient de monter (arme tirée, rangée, changée) est pris en main dans l'image même : jamais une image le long du bras.
stepGrip.fresh = (mesh) => { const u = mesh.userData, id = u.entityId | 0; if (!C.s || !u.rig || !id || u.beast) return;
  const G = u.gripS || (u.gripS = { id, t: 0, sw: 0, next: 0, R: null, L: null, rank: 2, wk: '', hand: '' });
  scan(C.s, id - 1, mesh, u, G); if (u.lodNear !== false) rigLast(u.rig, u.rig.lods[u.rig.cur], u, 0, mesh); };
// Planches (tools/pw/grip.mjs) : une relecture sans monde, rang imposé par u.gripRank.
stepGrip.solid = solid; // jamais tramé : aussi ce qu'on porte dans les bras (hand_item.js)
stepGrip.one = (mesh) => { const u = mesh.userData, G = u.gripS || (u.gripS = { id: u.entityId | 0, t: 0, sw: 0, next: 0, R: null, L: null, rank: 2, wk: '', hand: '' });
  const fake = { ext: [], npcCount: 0 }; scan(fake, -1, mesh, u, G); const r = u.gripRank ?? 2; G.rank = r;
  for (const e of [G.R, G.L]) if (e) e.g = gripOf(e.g.kind, r); u.gripKind = [G.R && G.R.g.kind, G.L && G.L.g.kind].filter(Boolean).join('+'); };
