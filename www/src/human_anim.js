// www/src/human_anim.js — Humain riggé en jeu : remplace le procédural. L'animation elle-même (allures mélangées, tenues, gestes,
// fondus, passages d'une posture à l'autre) est dans anim_flow.js ; ici le montage du modèle, les deux LOD (LOD1 au-delà de 15 m),
// les armes qui suivent le LOD affiché, le balancement de l'os Cape et le gore par os.
import * as THREE from '../vendor/three.module.min.js';
import { buildRiggedHuman, humanClips } from './human_rig.js';
import { ANIM_HOOKS } from './anim_blend.js';
import { postPose, loopPhase } from './human_pose.js';
import { createFlow, flowPlay, flowStep, flowDrop } from './anim_flow.js';
import { ageScale, mountInfant, shrinkProcedural } from './rig_child.js';
import { fuseBody } from './rig_fuse.js'; import { unfitRig } from './gfx_layers.js';

const LIMBS = ['ArmL', 'ArmR', 'LegL', 'LegR'], LIMB_BONE = { ArmL: 'UpperArm_L', ArmR: 'UpperArm_R', LegL: 'UpperLeg_L', LegR: 'UpperLeg_R' };
const LOOP = /^(guard|prone|sleep_curled|flee_cower|hold_lantern|forge_hammer|sit_tavern|sit_ground|carry_wounded|work_homemaker|crouch|talk)$/;
const FOLD = ['UpperArm_L', 'UpperArm_R', 'UpperLeg_L', 'UpperLeg_R', 'Head'];
const SOCKETS = ['Socket_HandR', 'Socket_HandL', 'Socket_Back', 'Socket_Head', 'Socket_Lantern'];

function makeLod(root, clips) {
  const mixer = new THREE.AnimationMixer(root), sock = {};
  for (const n of SOCKETS) sock[n] = root.getObjectByName(n);
  for (const n of FOLD) { const b = root.getObjectByName(n); if (b) b.userData.rs = b.scale.clone(); } // échelle de repos (os enfant ≠ 1)
  return { root, mixer, clips, rec: new Map(), recs: [], sock, injury: -1, cape: root.userData.cape };
}

function play(mesh, name, dir, opt) { // enchaînements, fondus et étages : anim_flow.js
  const R = mesh.userData.rig; return R ? flowPlay(R.flow, mesh.userData, name, dir, opt) : null;
}

function injure(L, flags) { // membre perdu : os à l'échelle 0 + moignon ; prothèse : mesh prothèse
  if (L.injury === flags) return; L.injury = flags;
  const pros = (flags >> 6) & 3, r = L.root;
  LIMBS.forEach((l, i) => {
    const lost = (flags >> i) & 1, show = (n, v) => { const o = r.getObjectByName(n); if (o) o.visible = v; }, pi = flags & 0x1000 ? (flags >> (8 + i)) & 1 : pros; // bit 12 : prothèse par membre (combat_fx.bodyLook)
    show('Mesh_' + l, !lost); show('Mesh_Stump_' + l, !!lost && !pi); show('Mesh_Prosthetic_' + l, !!lost && pi > 0);
    const b = r.getObjectByName(LIMB_BONE[l]); if (b) b.userData.lost = lost && !pi;
  });
  fuseBody.split(r, flags & 15); // entier : un seul dessin (rig_fuse.js)
  const h = r.getObjectByName('Head'); if (h) h.userData.lost = (flags >> 4) & 1;
}

function collapse(L) { // après le mixer (qui n'anime que les rotations) : membres perdus repliés
  for (const n of FOLD) { const b = L.root.getObjectByName(n); if (!b) continue; if (b.userData.lost) b.scale.setScalar(1e-4); else if (b.userData.rs) b.scale.copy(b.userData.rs); }
}

// Cape : collée au dos (balancement ≤ 0,2 rad) en chute, relevé et grimpe ; buste plié en avant, elle se raccourcit au lieu de
// pointer derrière comme une planche (le tissu retombe sur les reins).
const CAPE_FIX = /^(knock_|topple_|lie_|get_up|hands_knees|stagger_|climb|mantle|hang|ledge|wall_|fall|down)/, CAPE = { fix: 0.2, bend: 0.3, k: 0.75, min: 0.55 };
const vC = new THREE.Vector3(), vN = new THREE.Vector3(), vF = new THREE.Vector3(), qR = new THREE.Quaternion();
function capeBend(L, mesh) { // inclinaison avant du buste (rad, monde)
  const c = L.cape.parent, n = L.neckB || (L.neckB = L.root.getObjectByName('Neck')); if (!c || !n || !mesh) return 0;
  n.updateWorldMatrix(true, false); c.getWorldPosition(vC); n.getWorldPosition(vN); vN.sub(vC); if (vN.lengthSq() < 1e-6) return 0;
  mesh.getWorldQuaternion(qR); vF.set(0, 0, 1).applyQuaternion(qR); return Math.asin(Math.max(-1, Math.min(1, vN.normalize().dot(vF))));
}
function capeSway(R, L, u, dt, mesh) {
  if (!L.cape) return;
  const room = u.capeMax ?? 9, fix = CAPE_FIX.test(R.fu || '') || CAPE_FIX.test(R.lo || '');
  let free = /^sit_/.test(R.fu || '') ? 0.35 : u.spd > 3.2 ? 0.55 : u.spd > 0.5 ? 0.32 : 0.05; if (fix) free = Math.min(free, CAPE.fix);
  const target = Math.min(room, u.capeHold ? Math.min(free, 0.08) : free); // sous un sac ou un bouclier, la cape ne balance pas ; room : la place derrière le dos (body_clear.js)
  R.capeA += (target - R.capeA) * Math.min(1, dt * (R.capeA > room || fix ? 12 : 4)); R.capeT += dt;
  L.cape.rotation.x = L.cape.userData.rest + R.capeA + Math.sin(R.capeT * 2.1) * 0.02 * (fix ? 0.3 : 1);
  L.cape.rotation.z = Math.sin(R.capeT * 1.3) * 0.03 * (0.5 + R.capeA);
  const b = u.lodNear !== false ? capeBend(L, mesh) : 0, sy = b > CAPE.bend ? Math.max(CAPE.min, 1 - CAPE.k * (b - CAPE.bend)) : 1;
  R.capeY = (R.capeY || 1) + (sy - (R.capeY || 1)) * Math.min(1, dt * 10); L.cape.scale.y = (L.cape.userData.sy || (L.cape.userData.sy = L.cape.scale.y)) * R.capeY;
}

function moveSockets(from, to) { // armes / boucliers suivent le LOD affiché
  for (const n of SOCKETS) {
    const a = from.sock[n], b = to.sock[n]; if (!a || !b) continue;
    while (a.children.length) b.add(a.children[0]);
    a.name = 'Off_' + n; b.name = n;
  }
}

function switchLod(mesh, R, k) {
  const A = R.lods[R.cur], B = R.lods[k];
  flowDrop(A); moveSockets(A, B); A.root.visible = false; B.root.visible = true; R.cur = k; // le LOD suivant reprend poids et temps à l'image d'après
  injure(B, mesh.userData.injury | 0);
}

function update(dt, mesh) {
  const u = mesh.userData, R = u.rig, F = R.flow, want = u.lodNear === false ? 1 : 0;
  R.far = want === R.cur ? 0 : R.far + dt;
  if (R.far > 0.5) { if (R.lods[want]) switchLod(mesh, R, want); else if (!R.loading) loadLod(mesh, R, want); }
  const L = R.lods[R.cur];
  flowStep(F, L, u, dt, mesh); R.fu = F.fu; R.lo = F.lo; R.strideK = F.strideK; R.busy = F.busy;
  injure(L, u.injury | 0); L.mixer.update(dt); if (ANIM_HOOKS.lookPre) ANIM_HOOKS.lookPre(R, L); if (ANIM_HOOKS.rigFirst) ANIM_HOOKS.rigFirst(R, L); collapse(L); if (ANIM_HOOKS.clearPre) ANIM_HOOKS.clearPre(R, L); if (ANIM_HOOKS.climbPre) ANIM_HOOKS.climbPre(R, L); if (ANIM_HOOKS.feetPre) ANIM_HOOKS.feetPre(R, L); if (ANIM_HOOKS.rigPre) ANIM_HOOKS.rigPre(R, L); if (ANIM_HOOKS.physPre) ANIM_HOOKS.physPre(R, L); // retouches de l'image d'avant défaites, dans l'ordre inverse : regard (npc_life.js, posé le dernier), puis anim_inert.js, anim_touch.js
  if (u.lodNear !== false) { postPose(R, L, u, dt); if (ANIM_HOOKS.physPost) ANIM_HOOKS.physPost(R, L, u, dt, mesh); if (ANIM_HOOKS.rigPost) ANIM_HOOKS.rigPost(R, L, u, dt, mesh); if (ANIM_HOOKS.feetPost) ANIM_HOOKS.feetPost(R, L, u, dt, mesh); if (ANIM_HOOKS.climbPost) ANIM_HOOKS.climbPost(R, L, u, dt, mesh); if (ANIM_HOOKS.clearPost) ANIM_HOOKS.clearPost(R, L, u, dt, mesh); } capeSway(R, L, u, dt, mesh); // le corps physique d'abord (phys_rig.js), les retouches des animations par-dessus ; pieds sur le sol réel : foot_plant.js ; mains et pieds sur les prises : climb_ik.js ; rien ne traverse le décor : body_clear.js
  if (ANIM_HOOKS.rigLast) ANIM_HOOKS.rigLast(R, L, u, dt, mesh); // rattrapage des sauts de pose et élan, en dernier
}

function loadLod(mesh, R, k) {
  R.loading = true;
  buildRiggedHuman(mesh.userData.look, k).then((root) => {
    R.loading = false; if (root && mesh.userData.gone) { unfitRig(root); return; } if (!root) { R.far = -1e9; return; } // LOD1 absent : on garde le LOD0
    root.visible = false; R.holder.add(root); R.lods[k] = makeLod(root, R.clips); refreshParts(mesh);
  });
}

function refreshParts(mesh) { // calques X-Ray (render3d) : liste des meshes à jour
  const u = mesh.userData, parts = u.parts; if (!parts) return;
  parts.length = 0; mesh.traverse((o) => { if (o.isMesh) parts.push(o); }); u.mask = -1;
}

export function upgradeHuman(mesh) { // Promise<boolean> : .glb à la place du procédural (procédural gardé si le corps manque)
  const u = mesh.userData; if (!u.look || u.rig) return Promise.resolve(false);
  u.look.age = u.age ?? 3; shrinkProcedural(mesh);
  if (u.look.age === 0) return buildRiggedHuman.infant(u.look).then((m) => { if (!m) return false; mountInfant(mesh, m); refreshParts(mesh); return true; });
  return Promise.all([buildRiggedHuman(u.look, 0), humanClips(u.look)]).then(([root, clips]) => {
    const body = mesh.getObjectByName('Body'); if (!root || !body || u.rig || u.gone) { if (root) unfitRig(root); return false; } // retiré du monde pendant le montage (body_reap.js)
    const holder = new THREE.Group(); holder.name = 'RigHolder'; holder.scale.setScalar((u.look.height || 1) * ageScale(u.look)); holder.add(root); mesh.add(holder);
    const L0 = makeLod(root, clips);
    body.traverse((o) => { if (/^(Socket_|Mesh_|Pivot_)/.test(o.name)) { if (L0.sock[o.name]) while (o.children.length) { const c = o.children[0]; if (c.name === 'Tool') o.remove(c); else L0.sock[o.name].add(c); } o.name = 'Proc' + o.name; } });
    body.visible = false; body.clear(); // le corps simple ne sert plus : rendu
    for (const n of ['Socket_HandR', 'Socket_HandL']) for (const c of L0.sock[n] ? L0.sock[n].children : []) c.rotation.set(0, 0, 0); // main riggée : lame dans l'axe de l'os
    const F = createFlow(root, clips, loopPhase(u)), R = { lods: [L0, null], cur: 0, far: 0, holder, clips, flow: F, lo: 'idle', fu: null, strideK: 1, busy: 0, ph0: F.ph0, capeA: 0.05, capeT: 0, has: F.has, update, play };
    F.onEvent = (name, e, m) => { if (ANIM_HOOKS.clipEvent) ANIM_HOOKS.clipEvent(name, e, m); };
    u.rig = R; injure(L0, u.injury | 0); refreshParts(mesh);
    if (u.anim && u.anim !== 'idle' && LOOP.test(u.anim) || /^(walk|limp)/.test(u.anim || '')) play(mesh, u.anim); // action posée avant l'arrivée du .glb
    return true;
  });
}
