// www/src/anim3d.js — Rig procédural RIG_SPEC, registre d'assets, morphologies, gore, actions & sorts.
import * as THREE from '../vendor/three.module.min.js';
import { ASSET_MANIFEST, RIG_SPEC } from './data_world.js';
import { patchDarkDioramaMaterial } from './gfx_materials.js';
import { buildFallbackAsset } from './gfx_props.js';
import { deriveNpcLook } from './npc_look.js';
import { buildHumanModel } from './gfx_human.js';
import { rigBeastProc } from './beast_quad.js';
import { bodyRadius } from './body_col.js';
import { poseOf } from './anim_graph.js';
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

function buildBeast(variant, stage, kind, lgd) {
  const root = new THREE.Group(), body = new THREE.Group(); body.name = 'Body'; root.add(body);
  const fur = mat('fur' + variant, [0x4a4038, 0x3a2a20, 0x2b2420, 0x6a5440, 0x2a3a30][variant % 5]);
  part('Mesh_Torso', geo('btorso', () => new THREE.BoxGeometry(0.7, 0.6, 1.4)), fur, 0, 0.8, 0, body);
  part('Mesh_Head', geo('bhead', () => new THREE.BoxGeometry(0.45, 0.42, 0.5)), fur, 0, 1.0, 0.85, body);
  const lg = geo('bleg', () => new THREE.BoxGeometry(0.18, 0.55, 0.18));
  for (const [l, x, z] of [['ArmL', 0.25, 0.5], ['ArmR', -0.25, 0.5], ['LegL', 0.25, -0.5], ['LegR', -0.25, -0.5]]) {
    const piv = new THREE.Group(); piv.name = 'Pivot_' + l; piv.position.set(x, 0.55, z); body.add(piv);
    part('Mesh_' + l, lg, fur, 0, -0.27, 0, piv);
  }
  root.scale.setScalar(bodyRadius.stageK(kind, stage, lgd)); // la même taille que dans la simulation (body_col.js)
  return root;
}

export function buildEntityMesh(npc, opts = {}) {
  const beast = !!opts.beast, asset = resolveVisualAsset(beast ? 'beast_' + (opts.kind || 'wolf') : 'human');
  const look = beast ? null : opts.look || deriveNpcLook(npc, opts.ext, opts.day, opts.s); // rôle, tenue, coiffe, arme : déterministes par entityId
  if (look && opts.tint !== undefined) look.shirt = opts.tint;
  const root = beast ? buildBeast(npc.beastVar | 0, npc.stage | 0, opts.kind || 'wolf', opts.ext && opts.ext.lgd) : buildHumanModel(look);
  root.userData = { entityId: npc.entityId, faction: npc.faction | 0, beast, kind: opts.kind || 'wolf', hostile: beast || !!((npc.bitFlags | 0) & 4096) || (npc.faction | 0) === 2, asset, anim: 'idle', t: 0, st: createAnimState(), morph: 0, effects: 0, injury: 0, tick: tickAnim,
    look, role: look ? look.role : 'beast', auto: true, spd: 0, it: 0, lx: NaN, lz: 0 };
  if (!beast) applyMorphology(root, npc.rig | 0);
  else root.userData.rig = rigBeastProc(root); // quadrupède : allures + poses (beast_quad.js), remplacé par le .glb skinné
  return root;
}

export function applyMorphology(mesh, morphId) {
  const m = MORPH[Math.max(0, Math.min(RIG_SPEC.morphologies - 1, morphId | 0))], b = mesh.getObjectByName('Body');
  const lk = mesh.userData.look, h = (lk && lk.height) || 1, w = lk ? 0.5 : 1; // look : silhouette déjà sculptée -> preset adouci
  if (b) b.scale.set((1 + (m[0] - 1) * w) * h, (1 + (m[1] - 1) * w) * h, (1 + (m[2] - 1) * w) * h);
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

export function applyDismembermentVisual(mesh, injuryFlags, scene) { // pièces du corps de repli seulement (Body) : un corps riggé règle les siennes (human_anim.injure), une bête modelée garde ses pattes
  const prev = mesh.userData.injury | 0, pros = (injuryFlags >> 6) & 3, body = mesh.getObjectByName('Body'), own = body && !body.getObjectByName('GlbBeast'), find = (n) => (own ? body.getObjectByName(n) : undefined); // modèle de bête monté dans Body : rien à y chercher
  RIG_SPEC.limbs.forEach((l, i) => {
    const lost = (injuryFlags >> i) & 1, m = find('Mesh_' + l), pi = injuryFlags & 0x1000 ? (injuryFlags >> (8 + i)) & 1 : pros; // bit 12 : prothèse par membre (combat_fx.bodyLook)
    if (lost && !((prev >> i) & 1) && scene && !mesh.userData.beast) { // membre tombé : humains seulement (boîte couleur peau), une bête modelée garde ses pattes
      const p = poolLimb(scene); p.visible = true;
      p.position.set(mesh.position.x + 0.6, 0.12, mesh.position.z + 0.3); p.rotation.set(0, i, Math.PI / 2);
    }
    if (!m) return;
    m.visible = !lost;
    const st = find('Mesh_Stump_' + l), pr = find('Mesh_Prosthetic_' + l);
    if (st) st.visible = !!lost && !pi;
    if (pr) pr.visible = !!lost && pi > 0;
  });
  const head = find('Mesh_Head');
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
  if (name === 'walk' && (((u.injury | 0) & 12) || u.hurt)) name = hasClip('limp_injured') ? 'limp_injured' : 'limp'; // jambe perdue : boiterie
  else if (name === 'attack' && u.weapon && hasClip('attack_' + u.weapon)) name = 'attack_' + u.weapon; // clip par arme
  else if (name === 'cast' && hasClip('cast_spell')) name = 'cast_spell';
  if (u.st) setClip(u.st, name, dir);
  if (u.rig) u.rig.play(mesh, name, dir); // humain riggé : AnimationMixer (human_anim.js)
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
  u.t += dt; if (u.auto) autoLocomotion(dt, mesh, u);
  if (u.rig) u.rig.update(dt, mesh); else poseProcedural(dt, mesh, u, body);
  if (ANIM_HOOKS.npcPost) ANIM_HOOKS.npcPost(dt, mesh); // regard + rotation lissée (npc_life.js)
  for (const fx of FX) {
    if (!fx.visible || fx.userData.owner !== mesh) continue;
    fx.userData.life -= dt; fx.scale.setScalar(1 + (0.8 - fx.userData.life) * 2); fx.material.opacity = Math.max(0, fx.userData.life / 0.8);
    if (fx.userData.life <= 0) { fx.visible = false; u.effects = Math.max(0, u.effects - 1); }
  }
}

function poseProcedural(dt, mesh, u, body) {
  const pv = u.piv || (u.piv = ['ArmL', 'ArmR', 'LegL', 'LegR'].map((l) => body.getObjectByName('Pivot_' + l)).concat([body.getObjectByName('Mesh_Head'), body.getObjectByName('Socket_Lantern')]));
  const c = evalPose(u.st, /^(walk|limp)/.test(u.anim) ? dt * (u.rate || 1) : dt, u.lodNear && ANIM_HOOKS.footstep ? () => ANIM_HOOKS.footstep(mesh) : null);
  body.rotation.x = c[0]; body.rotation.z = c[1]; body.position.y = c[2];
  if (pv[0]) { pv[0].rotation.x = c[3]; pv[0].rotation.z = c[4]; } if (pv[1]) { pv[1].rotation.x = c[5]; pv[1].rotation.z = c[6]; }
  if (pv[2]) pv[2].rotation.x = c[7]; if (pv[3]) pv[3].rotation.x = c[8]; if (pv[4]) pv[4].rotation.x = c[9];
  if (pv[5]) pv[5].rotation.z = stepSpring(u.st, dt, mesh.position.x, mesh.position.z);
}

const LOCO = /^(idle|walk|limp|limp_injured)$/, STAY = /^(die|death_fall|prone|crouch|down)/, HURT = /^(hit|fall|slip)$/; // HURT : le recul d'un coup n'est pas une marche, on laisse le corps finir de chanceler
function autoLocomotion(dt, mesh, u) { // marche en mouvement (u.spd : loco.js) ; PNJ à l'arrêt : clip de routine (u.act : npc_life) ou idle de métier
  u.it += dt;
  const npc = u.faction !== 0, has = (n) => (u.rig ? u.rig.has(n) : hasClip(n)), walking = /^(walk|limp)/.test(u.anim);
  if (u.actOn === 'wake' && u.it < 2.4) return; // on se relève avant de repartir
  if (!LOCO.test(u.anim) && u.anim !== u.actOn) { if (STAY.test(u.anim) || u.t < (u.spd > 0.35 ? (u.rig && u.rig.busy > 0.15 && HURT.test(u.anim) ? Math.min(1.1, u.t + u.rig.busy) : 0.4) : Math.max(2.5, u.rig && u.rig.busy ? u.t + u.rig.busy : 0))) return; u.actOn = null; } // coup reçu, réveil… : la marche reprend la main (héros compris)
  if (u.spd > 0.35) { if (!walking) { playAction(mesh, 'walk'); u.it = 0; u.actOn = null; } return; }
  if (u.spd > 0.12 || u.it < (walking ? 0.15 : 0.35)) return;
  let want = u.tote || u.nap || ((npc || u.seat) && (u.act || (u.look && u.look.idle))) || 'idle'; // u.tote : la charge portée à bras (gfx_tote.js) ; u.seat : le héros en selle (cart_fx.seatRiders) ; u.nap : le héros endormi à la reprise d'une partie (intro.js)
  if (want !== 'idle' && !has(want)) want = 'idle';
  if (u.anim === want && !((u.seat || u.offU === 2) && poseOf.lost(u.rig && u.rig.flow, want))) return; // assis ou couché sur un meuble, la tenue perdue (un geste l'a fait lever) se reprend
  if (u.anim === 'sleep_curled' && has('wake')) { playAction(mesh, 'wake'); u.actOn = 'wake'; u.it = 0; return; }
  if (want === u.look?.idle && !u.act && u.anim === 'idle' && u.it < 1.2 + ((u.entityId | 0) % 7) * 0.3) return; // idle de métier après une pause
  playAction(mesh, want); u.actOn = want; u.it = 0;
}
