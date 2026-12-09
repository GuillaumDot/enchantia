// www/src/anim3d.js — Rig procédural RIG_SPEC, registre d'assets, morphologies, gore, actions & sorts.
import * as THREE from '../vendor/three.module.min.js';
import { ASSET_MANIFEST, RIG_SPEC } from './data_world.js';
import { patchDarkDioramaMaterial } from './gfx_materials.js';
import { buildFallbackAsset } from './gfx_props.js';
import { createAnimState, setClip, evalPose, stepSpring, loadAnimClips, ANIM_HOOKS, hasClip } from './anim_blend.js';

const G = {}, M = {}, packs = [];
const MORPH = [[1, 1, 1], [0.85, 1.02, 0.85], [1.18, 0.95, 1.12], [1, 1.12, 1], [1.3, 0.98, 1.25], [1.08, 1.04, 1.02]];
const LIMB_POOL = [], DECALS = [], FX = [];
if (typeof fetch !== 'undefined') { // morph_presets.json (Grok) : [[sx, sy, sz], ...] ou { presets: [{ scale }] }, fallback intégré
  loadAnimClips();
  fetch('./assets/morph_presets.json').then((r) => (r.ok ? r.json() : null)).then((j) => { const a = j && (j.presets || j); if (Array.isArray(a)) a.slice(0, MORPH.length).forEach((v, i) => { const sc = Array.isArray(v) ? v : v.scale; if (Array.isArray(sc) && sc.length === 3) MORPH[i] = sc; }); }).catch(() => {});
}
let limbCursor = 0, decalCursor = 0;

function geo(k, f) { return G[k] || (G[k] = f()); }
function mat(k, c, e = 0) { return M[k] || (M[k] = patchDarkDioramaMaterial(new THREE.MeshLambertMaterial({ color: c, emissive: e }), { rimLight: true })); } // humidité, neige d'épaules, rim nocturne

export function registerAssetPack(pack) {
  if (!pack || typeof pack !== 'object') return 0;
  packs.unshift(pack);
  return Object.keys(pack.assets || {}).length;
}

export function resolveVisualAsset(key) {
  for (const p of packs) if (p.assets && p.assets[key]) return { ...p.assets[key], source: p.name || 'pack' };
  const m = ASSET_MANIFEST[key];
  return m ? { ...m, source: 'manifest' } : { kind: 'procedural', key: 'human', source: 'fallback' };
}

function part(name, g, m, x, y, z, parent) {
  const o = new THREE.Mesh(g, m); o.name = name; o.position.set(x, y, z); parent.add(o); return o;
}
function socket(name, x, y, z, parent) { const o = new THREE.Object3D(); o.name = name; o.position.set(x, y, z); parent.add(o); return o; }

function buildHuman(tint) { // silhouette lisible en plongée : capsules, torse effilé + jupe + épaules, cheveux, bottes (≈900 tris)
  const root = new THREE.Group(), body = new THREE.Group(); body.name = 'Body'; root.add(body);
  const skin = mat('skin', 0xb08a6e), cloth = mat('cloth' + tint, tint), dark = mat('dark', 0x2a2520), stump = mat('stump', 0x6a1010), wood = mat('wood', 0x6b4a2a);
  const hair = mat('hair' + (tint & 3), [0x2a1d14, 0x4a3524, 0x6b6660, 0x1a1512][tint & 3]);
  const T = (g, y) => g.translate(0, y, 0), mg = buildFallbackAsset.merge; // pièces fusionnées : même nombre de draw calls qu'avant (+3)
  const arm = geo('arm', () => new THREE.CapsuleGeometry(0.085, 0.5, 3, 7)), leg = geo('leg', () => mg([new THREE.CapsuleGeometry(0.1, 0.52, 3, 7), T(new THREE.CylinderGeometry(0.11, 0.12, 0.2, 7).scale(1, 1, 1.35), -0.3)]));
  const st = geo('stump', () => new THREE.CylinderGeometry(0.1, 0.11, 0.16, 7)), peg = geo('peg', () => new THREE.CylinderGeometry(0.05, 0.08, 0.66, 6));
  part('Mesh_Torso', geo('torso', () => mg([new THREE.CylinderGeometry(0.27, 0.2, 0.72, 8), T(new THREE.CylinderGeometry(0.21, 0.27, 0.3, 8), -0.46),
    T(new THREE.SphereGeometry(0.3, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.05, 0.5, 1), 0.32)]).scale(1, 1, 0.64)), cloth, 0, 1.24, 0, body);
  const head = part('Mesh_Head', geo('head', () => mg([new THREE.SphereGeometry(0.15, 10, 8).scale(0.95, 1.12, 1), T(new THREE.CylinderGeometry(0.07, 0.08, 0.14, 6), -0.19)])), skin, 0, 1.84, 0, body);
  part('Mesh_Hair', geo('hairc', () => new THREE.SphereGeometry(0.162, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(0.98, 1.1, 1.04)), hair, 0, 0.012, -0.012, head);
  for (const [l, x, y, g, m] of [['ArmL', 0.33, 1.2, arm, cloth], ['ArmR', -0.33, 1.2, arm, cloth], ['LegL', 0.12, 0.45, leg, dark], ['LegR', -0.12, 0.45, leg, dark]]) {
    const piv = new THREE.Group(); piv.name = 'Pivot_' + l; piv.position.set(x, y + 0.33, 0); body.add(piv);
    const mm = part('Mesh_' + l, g, m, 0, -0.33, 0, piv);
    if (l[0] === 'A') part('Hand', geo('hand', () => new THREE.SphereGeometry(0.075, 6, 5)), skin, 0, -0.36, 0.02, mm);
    part('Mesh_Stump_' + l, st, stump, 0, -0.05, 0, piv).visible = false;
    part('Mesh_Prosthetic_' + l, peg, wood, 0, -0.38, 0, piv).visible = false;
  }
  socket('Socket_HandR', 0, -0.7, 0.1, body.getObjectByName('Pivot_ArmR'));
  socket('Socket_HandL', 0, -0.7, 0.1, body.getObjectByName('Pivot_ArmL'));
  socket('Socket_Back', 0, 1.3, -0.25, body); socket('Socket_Head', 0, 2.05, 0, body); socket('Socket_Lantern', 0.35, 0.95, 0.2, body);
  return root;
}

function buildBeast(variant, stage) {
  const root = new THREE.Group(), body = new THREE.Group(); body.name = 'Body'; root.add(body);
  const fur = mat('fur' + variant, [0x4a4038, 0x3a2a20, 0x2b2420, 0x6a5440, 0x2a3a30][variant % 5]);
  part('Mesh_Torso', geo('btorso', () => new THREE.BoxGeometry(0.7, 0.6, 1.4)), fur, 0, 0.8, 0, body);
  part('Mesh_Head', geo('bhead', () => new THREE.BoxGeometry(0.45, 0.42, 0.5)), fur, 0, 1.0, 0.85, body);
  const lg = geo('bleg', () => new THREE.BoxGeometry(0.18, 0.55, 0.18));
  for (const [l, x, z] of [['ArmL', 0.25, 0.5], ['ArmR', -0.25, 0.5], ['LegL', 0.25, -0.5], ['LegR', -0.25, -0.5]]) {
    const piv = new THREE.Group(); piv.name = 'Pivot_' + l; piv.position.set(x, 0.55, z); body.add(piv);
    part('Mesh_' + l, lg, fur, 0, -0.27, 0, piv);
  }
  root.scale.setScalar([1, 1.3, 1.7][Math.min(2, stage)]);
  return root;
}

export function buildEntityMesh(npc, opts = {}) {
  const beast = !!opts.beast, asset = resolveVisualAsset(beast ? 'beast_' + (opts.kind || 'wolf') : 'human');
  const tint = opts.tint ?? [0x5a4632, 0x3d4a5a, 0x5a2e2e, 0x3e5a3a, 0x4a3a5a, 0x6a5a3a][(npc.faction | 0) % 6];
  const root = beast ? buildBeast(npc.beastVar | 0, npc.stage | 0) : buildHuman(tint);
  root.userData = { entityId: npc.entityId, faction: npc.faction | 0, beast, kind: opts.kind || 'wolf', hostile: beast || !!((npc.bitFlags | 0) & 4096), asset, anim: 'idle', t: 0, st: createAnimState(), morph: 0, effects: 0, injury: 0, tick: tickAnim };
  if (!beast) applyMorphology(root, npc.rig | 0);
  return root;
}

export function applyMorphology(mesh, morphId) {
  const m = MORPH[Math.max(0, Math.min(RIG_SPEC.morphologies - 1, morphId | 0))], b = mesh.getObjectByName('Body');
  if (b) b.scale.set(m[0], m[1], m[2]);
  mesh.userData.morph = morphId;
  return mesh;
}

export function applyWeaponPatina(weaponMesh, patina) {
  const k = Math.max(0, Math.min(255, patina | 0)) / 255;
  weaponMesh.traverse((o) => {
    if (!o.isMesh) return;
    if (!o.userData.ownMat) { o.material = o.material.clone(); o.userData.ownMat = true; }
    o.material.color.setRGB(0.75 - k * 0.35, 0.75 - k * 0.42, 0.78 - k * 0.5);
  });
  return weaponMesh;
}

function poolLimb(scene) {
  if (LIMB_POOL.length < 16) {
    const o = new THREE.Mesh(geo('limb', () => new THREE.BoxGeometry(0.22, 0.7, 0.22)), mat('skin', 0xb08a6e));
    o.visible = false; scene.add(o); LIMB_POOL.push(o); return o;
  }
  return LIMB_POOL[limbCursor++ & 15];
}

export function applyDismembermentVisual(mesh, injuryFlags, scene) {
  const prev = mesh.userData.injury | 0, pros = (injuryFlags >> 6) & 3;
  RIG_SPEC.limbs.forEach((l, i) => {
    const lost = (injuryFlags >> i) & 1, m = mesh.getObjectByName('Mesh_' + l);
    if (!m) return;
    m.visible = !lost;
    const st = mesh.getObjectByName('Mesh_Stump_' + l), pr = mesh.getObjectByName('Mesh_Prosthetic_' + l);
    if (st) st.visible = !!lost && !pros;
    if (pr) pr.visible = !!lost && pros > 0;
    if (lost && !((prev >> i) & 1) && scene) {
      const p = poolLimb(scene); p.visible = true;
      p.position.set(mesh.position.x + 0.6, 0.12, mesh.position.z + 0.3); p.rotation.set(0, i, Math.PI / 2);
    }
  });
  const head = mesh.getObjectByName('Mesh_Head');
  if (head) head.visible = !((injuryFlags >> 4) & 1);
  mesh.userData.injury = injuryFlags;
  return mesh;
}

export function spawnBloodDecal(scene, x, z, goreLevel = 1) {
  if (!goreLevel) return null;
  let d;
  if (DECALS.length < 48) {
    d = new THREE.Mesh(geo('decal', () => new THREE.CircleGeometry(0.6, 8).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ color: 0x3a0606, transparent: true, opacity: 0.8, depthWrite: false }));
    scene.add(d); DECALS.push(d);
  } else d = DECALS[decalCursor++ % 48];
  d.position.set(x, 0.52, z); d.scale.setScalar(0.6 + goreLevel * 0.4); d.visible = true;
  return d;
}

export function playWakeUp(mesh) { playAction(mesh, 'wake'); return 2.5; }

export function playAction(mesh, name, other) { // other : mesh de l'attaquant -> impacts/morts directionnels
  const u = mesh.userData; name = name || 'idle';
  let dir;
  if (other && (name === 'hit' || name === 'die')) { const a = Math.atan2(other.position.x - mesh.position.x, other.position.z - mesh.position.z) - mesh.rotation.y; dir = Math.atan2(Math.sin(a), Math.cos(a)); }
  if (name === 'walk' && ((u.injury | 0) & 12)) name = hasClip('limp_injured') ? 'limp_injured' : 'limp'; // jambe perdue : boiterie
  else if (name === 'attack' && u.weapon && hasClip('attack_' + u.weapon)) name = 'attack_' + u.weapon; // clip par arme
  else if (name === 'cast' && hasClip('cast_spell')) name = 'cast_spell';
  if (u.st) setClip(u.st, name, dir);
  u.anim = name; if (!/^(walk|limp|idle)/.test(name)) u.t = 0;
  return mesh;
}

export function playSpell(mesh, spellKey, scene) {
  if (mesh.userData.effects >= 4 || !scene) return null;
  const col = { fire: 0xff6a20, frost: 0x80c8ff, storm: 0xd0d0ff, poison: 0x70c040, blood: 0xa01010, light: 0xfff0b0 }[String(spellKey).split('_')[1]] || 0xffffff;
  let fx = FX.find((f) => !f.visible);
  if (!fx) {
    if (FX.length >= 16) return null;
    fx = new THREE.Mesh(geo('fx', () => new THREE.IcosahedronGeometry(0.35, 0)), new THREE.MeshBasicMaterial({ color: col, transparent: true }));
    scene.add(fx); FX.push(fx);
  }
  fx.material.color.setHex(col); fx.material.opacity = 1; fx.visible = true; fx.scale.setScalar(1);
  fx.position.set(mesh.position.x, 1.6, mesh.position.z); fx.userData.life = 0.8; fx.userData.owner = mesh;
  mesh.userData.effects++;
  playAction(mesh, 'cast');
  return fx;
}

function tickAnim(dt, mesh) { // pose blendée (120 ms) + layering haut/bas + ressort secondaire
  const u = mesh.userData, body = mesh.children[0];
  u.t += dt;
  const pv = u.piv || (u.piv = ['ArmL', 'ArmR', 'LegL', 'LegR'].map((l) => body.getObjectByName('Pivot_' + l)).concat([body.getObjectByName('Mesh_Head'), body.getObjectByName('Socket_Lantern')]));
  const c = evalPose(u.st, dt, u.lodNear && ANIM_HOOKS.footstep ? () => ANIM_HOOKS.footstep(mesh) : null);
  body.rotation.x = c[0]; body.rotation.z = c[1]; body.position.y = c[2];
  if (pv[0]) { pv[0].rotation.x = c[3]; pv[0].rotation.z = c[4]; } if (pv[1]) { pv[1].rotation.x = c[5]; pv[1].rotation.z = c[6]; }
  if (pv[2]) pv[2].rotation.x = c[7]; if (pv[3]) pv[3].rotation.x = c[8]; if (pv[4]) pv[4].rotation.x = c[9];
  if (pv[5]) pv[5].rotation.z = stepSpring(u.st, dt, mesh.position.x, mesh.position.z);
  for (const fx of FX) {
    if (!fx.visible || fx.userData.owner !== mesh) continue;
    fx.userData.life -= dt; fx.scale.setScalar(1 + (0.8 - fx.userData.life) * 2); fx.material.opacity = Math.max(0, fx.userData.life / 0.8);
    if (fx.userData.life <= 0) { fx.visible = false; u.effects = Math.max(0, u.effects - 1); }
  }
}
