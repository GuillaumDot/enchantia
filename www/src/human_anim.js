// www/src/human_anim.js — Humain riggé en jeu : remplace le procédural, AnimationMixer par couches (lower/upper/full), fondus 120 ms,
// alias (hit/die/attack/cast…), pas sur le cycle de 1,0 s, balancement de l'os Cape, gore par os, LOD1 au-delà de 15 m.
import * as THREE from '../vendor/three.module.min.js';
import { buildRiggedHuman, humanClips } from './human_rig.js';
import { ANIM_HOOKS } from './anim_blend.js';
import { postPose, loopPhase } from './human_pose.js';
import { ageScale, mountInfant, shrinkProcedural } from './rig_child.js';

const FAST = 0.12, SLOW = /^(sit_|sleep|prone|crouch|flee_cower|wake|loot_chest|work_homemaker)/, LIMBS = ['ArmL', 'ArmR', 'LegL', 'LegR'], LIMB_BONE = { ArmL: 'UpperArm_L', ArmR: 'UpperArm_R', LegL: 'UpperLeg_L', LegR: 'UpperLeg_R' };
const LOWER = /^(idle|idle_breath|walk_cycle|limp_injured)$/;
const FULL = /^(walk|flinch_\w+|death_fall_\d|prone|sleep_curled|flee_cower|loot_chest|sit_tavern|sit_ground|heal_ally|crouch|wake)$/;
const LOOP = /^(idle|idle_breath|walk|walk_cycle|swing|limp_injured|guard|prone|sleep_curled|flee_cower|hold_lantern|forge_hammer|sit_tavern|sit_ground|carry_wounded|work_homemaker|crouch|talk)$/;
const NEXT = { parry: 'guard' }, RATE = ['walk', 'walk_cycle', 'limp_injured', 'swing'], STEP = /^(walk|walk_cycle|limp_injured)$/;
const FOLD = ['UpperArm_L', 'UpperArm_R', 'UpperLeg_L', 'UpperLeg_R', 'Head'];
const SOCKETS = ['Socket_HandR', 'Socket_HandL', 'Socket_Back', 'Socket_Head', 'Socket_Lantern'];

function resolve(name, dir, u, has) { // nom du code -> { lo, up, fu }
  const a = dir === undefined ? 0 : Math.abs(dir);
  if (name === 'hit') name = a < 0.9 ? 'flinch_front' : a > 2.3 ? 'flinch_back' : 'flinch_side';
  else if (name === 'die') name = a < 0.9 ? 'death_fall_1' : a > 2.3 ? 'death_fall_2' : 'death_fall_3';
  else if (name === 'attack') name = has('attack_' + u.weapon) ? 'attack_' + u.weapon : 'attack_sword';
  else if (name === 'cast') name = 'cast_spell'; else if (name === 'drink') name = 'drink_potion'; else if (name === 'sit') name = 'sit_tavern';
  if (name === 'limp') return { lo: 'limp_injured', up: 'swing', fu: null };
  if (!has(name)) return null;
  return { name, layer: FULL.test(name) ? 'fu' : LOWER.test(name) ? 'lo' : 'up' };
}

function makeLod(root, clips) {
  const mixer = new THREE.AnimationMixer(root), sock = {};
  for (const n of SOCKETS) sock[n] = root.getObjectByName(n);
  for (const n of FOLD) { const b = root.getObjectByName(n); if (b) b.userData.rs = b.scale.clone(); } // échelle de repos (os enfant ≠ 1)
  return { root, mixer, clips, act: new Map(), on: new Set(), sock, injury: -1, cape: root.userData.cape };
}

function action(L, name) {
  let a = L.act.get(name);
  if (!a) {
    const c = THREE.AnimationClip.findByName(L.clips, name); if (!c) return null;
    a = L.mixer.clipAction(c); a.setLoop(LOOP.test(name) ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = true; L.act.set(name, a);
  }
  return a;
}

function apply(R, L, restart, sync) { // fondu 120 ms vers l'ensemble d'actions voulu (L.on : actions actives)
  const want = R.fu ? [R.fu] : [R.lo, R.up].filter(Boolean);
  let FADE = FAST; for (const n of L.on) if (SLOW.test(n) && !want.includes(n)) FADE = 0.34; // s'asseoir, se coucher, se relever : fondu long
  if (FADE === FAST && want.some((n) => SLOW.test(n) && !L.on.has(n))) FADE = 0.34;
  for (const n of [...L.on]) if (!want.includes(n)) { L.act.get(n).fadeOut(FADE); L.on.delete(n); }
  for (const n of want) {
    const a = action(L, n); if (!a) continue;
    if (sync) { a.reset(); a.time = sync.get(n) || 0; a.setEffectiveWeight(1); a.play(); }
    else if (!L.on.has(n)) { a.reset().fadeIn(FADE).play(); if (LOOP.test(n) && !STEP.test(n)) a.time = (R.ph0 || 0) * a.getClip().duration; } // idles désynchronisés
    else if (n === restart) { a.reset(); a.setEffectiveWeight(1); a.play(); }
    L.on.add(n);
  }
}

function play(mesh, name, dir) {
  const R = mesh.userData.rig, u = mesh.userData; if (!R) return;
  const r = resolve(name, dir, u, R.has); if (!r) return;
  let restart = null;
  if (r.layer === undefined) { R.lo = r.lo; R.up = r.up; R.fu = null; }
  else if (r.name === 'walk') { R.fu = 'walk'; R.lo = 'walk_cycle'; R.up = null; }
  else if (r.layer === 'fu') { if (R.fu === r.name && LOOP.test(r.name)) return; R.fu = r.name; restart = r.name; }
  else if (r.layer === 'lo') { R.fu = null; R.lo = r.name; if (r.name === 'idle' || r.name === 'idle_breath') R.up = R.up && LOOP.test(R.up) && R.up !== 'swing' ? R.up : null; }
  else { if (R.fu === 'walk') { R.fu = null; R.lo = 'walk_cycle'; } else if (R.fu) R.fu = null; R.up = r.name; restart = LOOP.test(r.name) ? null : r.name; }
  apply(R, R.lods[R.cur], restart);
}

function finish(R, L) { // clips non bouclés terminés : enchaînement (parry -> guard), retour au bas du corps
  const done = (n) => { const a = n && L.act.get(n); return a && !LOOP.test(n) && a.time >= a.getClip().duration - 1e-3; };
  if (R.fu && done(R.fu) && !/^death_fall/.test(R.fu)) { R.fu = R.lo === 'walk_cycle' ? 'walk' : null; apply(R, L); }
  else if (!R.fu && done(R.up)) { R.up = NEXT[R.up] || (R.lo === 'walk_cycle' ? 'swing' : null); apply(R, L); }
}

function injure(L, flags) { // membre perdu : os à l'échelle 0 + moignon ; prothèse : mesh prothèse
  if (L.injury === flags) return; L.injury = flags;
  const pros = (flags >> 6) & 3, r = L.root;
  LIMBS.forEach((l, i) => {
    const lost = (flags >> i) & 1, show = (n, v) => { const o = r.getObjectByName(n); if (o) o.visible = v; }, pi = flags & 0x1000 ? (flags >> (8 + i)) & 1 : pros; // bit 12 : prothèse par membre (combat_fx.bodyLook)
    show('Mesh_' + l, !lost); show('Mesh_Stump_' + l, !!lost && !pi); show('Mesh_Prosthetic_' + l, !!lost && pi > 0);
    const b = r.getObjectByName(LIMB_BONE[l]); if (b) b.userData.lost = lost && !pi;
  });
  const h = r.getObjectByName('Head'); if (h) h.userData.lost = (flags >> 4) & 1;
}

function collapse(L) { // après le mixer (qui n'anime que les rotations) : membres perdus repliés
  for (const n of FOLD) { const b = L.root.getObjectByName(n); if (!b) continue; if (b.userData.lost) b.scale.setScalar(1e-4); else if (b.userData.rs) b.scale.copy(b.userData.rs); }
}

function capeSway(R, L, u, dt) {
  if (!L.cape) return;
  const target = /^sit_/.test(R.fu || '') ? 0.35 : u.spd > 3.2 ? 0.55 : u.spd > 0.5 ? 0.25 : 0.05;
  R.capeA += (target - R.capeA) * Math.min(1, dt * 4); R.capeT += dt;
  L.cape.rotation.x = L.cape.userData.rest + R.capeA + Math.sin(R.capeT * 2.1) * 0.02;
  L.cape.rotation.z = Math.sin(R.capeT * 1.3) * 0.03 * (0.5 + R.capeA);
}

function steps(R, L, mesh, u) { // un pas toutes les 0,5 s du cycle de marche de 1,0 s
  const n = R.fu === 'walk' ? 'walk' : R.lo; if (!STEP.test(n) || R.fu && R.fu !== 'walk') { R.ph = -1; return; }
  const a = L.act.get(n); if (!a) return;
  const ph = Math.floor(a.time / (a.getClip().duration / 2)) & 1;
  if (ph !== R.ph) { R.ph = ph; if (u.lodNear && ANIM_HOOKS.footstep) ANIM_HOOKS.footstep(mesh); }
}

function moveSockets(from, to) { // armes / boucliers suivent le LOD affiché
  for (const n of SOCKETS) {
    const a = from.sock[n], b = to.sock[n]; if (!a || !b) continue;
    while (a.children.length) b.add(a.children[0]);
    a.name = 'Off_' + n; b.name = n;
  }
}

function switchLod(mesh, R, k) {
  const A = R.lods[R.cur], B = R.lods[k], sync = new Map();
  for (const n of A.on) sync.set(n, A.act.get(n).time);
  moveSockets(A, B); A.root.visible = false; B.root.visible = true; R.cur = k;
  apply(R, B, null, sync); injure(B, mesh.userData.injury | 0);
}

function update(dt, mesh) {
  const u = mesh.userData, R = u.rig, want = u.lodNear === false ? 1 : 0;
  R.far = want === R.cur ? 0 : R.far + dt;
  if (R.far > 0.5) { if (R.lods[want]) switchLod(mesh, R, want); else if (!R.loading) loadLod(mesh, R, want); }
  const L = R.lods[R.cur];
  for (const n of RATE) { const a = L.act.get(n); if (a) a.timeScale = u.rate || 1; } // cadence de marche = vitesse réelle (loco.js)
  for (const n of L.on) if (!RATE.includes(n) && LOOP.test(n)) L.act.get(n).timeScale = 0.88 + (R.ph0 || 0) * 0.24; // chacun son tempo
  injure(L, u.injury | 0); L.mixer.update(dt); collapse(L); if (u.lodNear !== false) postPose(R, L, u, dt); finish(R, L); capeSway(R, L, u, dt); steps(R, L, mesh, u);
}

function loadLod(mesh, R, k) {
  R.loading = true;
  buildRiggedHuman(mesh.userData.look, k).then((root) => {
    R.loading = false; if (!root) { R.far = -1e9; return; } // LOD1 absent : on garde le LOD0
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
    const body = mesh.getObjectByName('Body'); if (!root || !body || u.rig) return false;
    const holder = new THREE.Group(); holder.name = 'RigHolder'; holder.scale.setScalar((u.look.height || 1) * ageScale(u.look)); holder.add(root); mesh.add(holder);
    const L0 = makeLod(root, clips), names = new Set(clips.map((c) => c.name));
    body.traverse((o) => { if (/^(Socket_|Mesh_|Pivot_)/.test(o.name)) { if (L0.sock[o.name]) while (o.children.length) { const c = o.children[0]; if (c.name === 'Tool') o.remove(c); else L0.sock[o.name].add(c); } o.name = 'Proc' + o.name; } });
    body.visible = false;
    for (const n of ['Socket_HandR', 'Socket_HandL']) for (const c of L0.sock[n] ? L0.sock[n].children : []) c.rotation.set(0, 0, 0); // main riggée : lame dans l'axe de l'os
    const R = { lods: [L0, null], cur: 0, far: 0, holder, clips, lo: 'idle', up: null, fu: null, ph: -1, ph0: loopPhase(u), capeA: 0.05, capeT: 0, has: (n) => names.has(n), update, play };
    u.rig = R; apply(R, L0); injure(L0, u.injury | 0); refreshParts(mesh);
    if (u.anim && u.anim !== 'idle' && LOOP.test(u.anim) || /^(walk|limp)/.test(u.anim || '')) play(mesh, u.anim); // action posée avant l'arrivée du .glb
    return true;
  });
}
