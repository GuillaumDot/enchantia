// www/src/human_rig.js — Humains riggés (human_base_m/f + pièces hm_*) : chargement, liaison par nom d'os, teintes _region, morphs, os Cape.
// Repli : si le corps .glb manque, rien n'est construit et le procédural (gfx_human.js) reste affiché.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { clone as cloneSkinned } from '../vendor/SkeletonUtils.js';
import { createClothMaterial, clothRegions, clothStyle, clothApron, REGIONS } from './gfx_cloth.js';
import { fitSkirt } from './cloth_fit.js';
import { fitRig, unfitRig } from './gfx_layers.js';
import { signUniforms, setSigns } from './gfx_signs.js';
import { markUniforms, zoneAttr, zoneOfBone } from './gfx_marks.js';
import { handBones } from './hand_bones.js';
import { childKey, childClips } from './rig_child.js';
import { clothTexAttrs, setFace } from './gfx_cloth_tex.js';
import { eyeOf } from './face_mood.js';
import { sleepWhenHidden } from './gfx_passes.js'; import { thinPiece } from './gfx_shadow.js'; import { fuseBody } from './rig_fuse.js';
import { gearShow } from './gfx_gear_show.js'; import { gearPack } from './gear_pack.js'; // l'outil de rôle : le même modèle qu'au travail, au sol et au mur

const cache = new Map(), REG10 = new Map(), SPHERE = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.3); // sphère fixe : poses couchées comprises
let loader = null;
const HIDE_HAIR = /^(veil|hood|cowl|kettle|nasal|horned|skullcap|fur|coif|bascinet|greathelm)$/;
// Armures qui ont leur modèle à elles : pièces portées ; les autres (gambison, mailles, harnois) suivent le rang L.armor.
const OWN = { leather: ['hm_leather'], hide: ['hm_hide'], scale: ['hm_scale'], brigandine: ['hm_brigandine', 'hm_pauldrons_leather'] };
const METAL = /iron|plate|mail|blade|metal|steel/i, SOFT = /leather|strap|fittings|cloth|glass/i;

export function loadHumanGlb(key) { // { scene, clips } | null (404 : repli silencieux)
  if (cache.has(key)) return cache.get(key);
  if (!loader) loader = new GLTFLoader();
  const p = new Promise((res) => {
    if (typeof document === 'undefined') return res(null);
    loader.load(`./models/${key}.glb`, (g) => res({ scene: clothTexAttrs(key, clothRegions(key, g.scene)), clips: g.animations || [] }), undefined, () => res(null));
  });
  cache.set(key, p);
  return p;
}

export function humanPieces(L) { // champs look (npc_look.js) -> clés hm_* (table 4.2 du brief Bloc 4)
  const f = L.sex ? '_f' : '', P = [], head = L.head && L.head !== 'none' ? L.head : null, hair = L.hair && L.hair.style, a = L.armor | 0;
  if (head) P.push('hm_' + head);
  if (hair && hair !== 'bald' && !(head && HIDE_HAIR.test(head))) P.push('hm_hair_' + (/^(topknot|curly|wild)$/.test(hair) && /^(cap|bandana|biggin|chaperon|felt|tuque)$/.test(head) ? 'short' : hair));
  if (L.beard && L.beard !== 'none' && head !== 'greathelm') P.push('hm_beard_' + L.beard);
  if (L.over && L.over !== 'none') P.push('hm_' + L.over + (L.over === 'robe' ? f : ''));
  if (L.apr && L.over !== 'apron' && !a) P.push('hm_apron'); // tablier noué par-dessus la robe ou la tunique (wardrobe.js)
  if (a && OWN[L.armK]) P.push(...OWN[L.armK]); else if (a === 1) P.push('hm_gambeson' + f); else if (a === 2) P.push('hm_mail' + f, 'hm_pauldrons_leather'); else if (a >= 3) P.push('hm_plate' + f, 'hm_pauldrons_plate', 'hm_greaves');
  if (L.gloves) P.push('hm_gloves');
  if (L.cloak) P.push(L.wrap ? 'hm_' + L.wrap : L.fur ? 'hm_cloak_fur' : 'hm_cloak'); // L.wrap : châle ou mantelet au lieu de la cape
  if (L.back && L.back !== 'none') P.push('hm_' + L.back);
  if (L.tool) P.push('hm_tool_' + L.tool);
  return P;
}

export function humanTints(L) { // _region 0..13 -> teinte (couleurs linéaires) ; 11 mailles = métal, 12 matelassé et 13 fourrure = couleur propre du modèle
  const c = (h) => new THREE.Color(h), hair = (L.hair && L.hair.color) || 0x2a2a2a, T = [c(L.skin), c(L.bare ? L.skin : L.shirt), c(L.pants), c(L.boots || L.belt), c(hair), c(L.overCol || L.shirt), c(L.metal || 0x7a7e84),
    c(L.cloak || 0x3a3430), c(L.headCol || L.overCol || L.shirt), c(L.trim || 0x9a7a3a), c(0xffffff), c(L.metal || 0x7a7e84), c(0xffffff), c(0xffffff)];
  return T.slice(0, REGIONS);
}

export function humanMorphs(L) { // bodyFat / bodyFitness / âge -> influences (même valeur sur corps et pièces)
  const cl = (v) => Math.max(0, Math.min(1, v)), fat = L.fat ?? 100, fit = L.fit ?? 100;
  return { Fat: cl((fat - 110) / 120), Thin: cl((90 - fat) / 60), Athletic: cl((fit - 120) / 80), Old: L.old ? 1 : 0, Belly: cl((fat - 140) / 100) * 0.6 }; // Stocky, Shoulders, Tall : cibles cassées sur les pièces hm_* (pointes), jamais utilisées
}

const tintMaterial = (metal, tint, style, L, sg, hair) => createClothMaterial(tint, style, metal, L.mk || (L.mk = markUniforms()), sg, hair); // matières par région (gfx_cloth.js) : un seul programme partagé
const setTuck = (m, L) => { const k = L.tk || [0, 0, 0, 0, 0]; m.userData.tk.value.set(k[0], k[1], k[2], k[3]); m.userData.tk2.value.set(k[4], childKey(L) ? 0.45 : 1, handBones.glove.in(L)); }; // corps rentré sous les habits (wear.js) ; enfant : tout le bras, genou à sa taille
const humanMats = (L, tint, style, lod = 1) => { const sg = setSigns(signUniforms(), L), m = [tintMaterial(false, tint, style, L, sg), tintMaterial(true, tint, style, L, sg)]; if (!lod) m.push(tintMaterial(false, tint, style, L, sg, true)); setTuck(m[0], L); return m; }; // [étoffe et corps, métal, cheveux de près] ; signes partagés (gfx_signs.js)
const TK = [new WeakMap(), new WeakMap()];
function bareHands(o, A) { // vrais doigts (corps sculpté) : une manche s'arrête au poignet, la main ne maigrit pas avec l'avant-bras
  const B = o.skeleton && o.skeleton.bones, SI = o.geometry.attributes.skinIndex, SW = o.geometry.attributes.skinWeight; if (!B || !SI || !B.some((b) => b && b.name === 'Index1_L')) return;
  const h = B.map((b) => /^Hand/.test(zoneOfBone.host(b))); for (let i = 0; i < A.length; i++) { let w = 0; for (let c = 0; c < 4; c++) if (h[SI.getComponent(i, c)]) w += SW.getComponent(i, c); A[i] = Math.max(0.01, 1 - w); } // 0,01 : main nue ou gantée (uTk2.z), jamais une pièce
}
function tuckAttr(o, v) { // 1 : sommet du corps qui rentre sous l'étoffe ; 0 : pièce (gfx_cloth.js)
  const g = o.geometry; let a = TK[v].get(g);
  if (!a) { a = new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1); if (v) bareHands(o, a.array); TK[v].set(g, a); }
  g.setAttribute('_tuck', a);
}

function namePath(o) { let p = '', n = o; while (n) { p += n.name + ' '; n = n.parent; } return p; }
function dress(o, mats, morphs, body = 0) { // matériau teinté + morphs + ombres (mesh déjà cloné) ; body : le corps rentre sous l'étoffe
  tuckAttr(o, body);
  if (!o.geometry.getAttribute('_region')) { // pièce sans _region : couleur naturelle (10)
    let a = REG10.get(o.geometry); if (!a) { a = new THREE.BufferAttribute(new Float32Array(o.geometry.attributes.position.count).fill(10), 1); REG10.set(o.geometry, a); }
    o.geometry.setAttribute('_region', a);
  }
  const src = Array.isArray(o.material) ? o.material : [o.material], path = namePath(o);
  const pick = (m) => (mats[2] && /hm_(hair|beard)_/.test(path) ? mats[2] : !SOFT.test(path + (m && m.name)) && METAL.test((m && m.name) + ' ' + path) ? mats[1] : mats[0]);
  o.material = Array.isArray(o.material) ? src.map(pick) : pick(src[0]);
  o.castShadow = o.receiveShadow = true; zoneAttr(o); // zone du corps par os (gfx_marks.js) : où peindre sang, bandages, cicatrices
  if (o.morphTargetDictionary && o.morphTargetInfluences) for (const k in morphs) { const i = o.morphTargetDictionary[k]; if (i !== undefined) o.morphTargetInfluences[i] = morphs[k]; }
}

const _v = new THREE.Vector3(), _q = new THREE.Quaternion();
function boneFix(body, morphs) { // les morphs ne déplacent pas les os : recale les épaules (Old, Shoulders, Tall)
  body.updateMatrixWorld(true);
  for (const [n, s] of [['UpperArm_L', 1], ['UpperArm_R', -1]]) {
    const b = body.getObjectByName(n); if (!b || !b.parent) continue;
    _v.set(s * 0.06 * (morphs.Shoulders || 0), 0.06 * (morphs.Tall || 0) - 0.02 * (morphs.Old || 0), 0.06 * (morphs.Old || 0));
    if (_v.lengthSq() < 1e-8) continue;
    b.parent.getWorldQuaternion(_q); b.position.add(_v.applyQuaternion(_q.invert()));
  }
}

function bindPiece(src, body, rig, mats, morphs, cape, key) { // pièce skinnée : squelette reconstruit par nom d'os, boneInverses propres
  const out = [];
  src.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    fitSkirt(key, o.geometry, o.skeleton.bones.map((b) => b.name)); // pans de tabard et de tablier qui suivent les cuisses (cloth_fit.js)
    const gl = key === 'hm_gloves' ? handBones.glove(o, body) : null, m = o.clone(), bones = (gl ? gl.bones : o.skeleton.bones.map((b) => b.name)).map((n) => (n === 'Cape' ? cape : body.getObjectByName(n))), kh = childKey.head(o, body); if (gl) m.geometry = gl.geo; // enfant : coiffure recalée sur son crâne
    if (bones.some((b) => !b)) return;
    m.bind(new THREE.Skeleton(bones, (gl ? gl.inv : o.skeleton.boneInverses).map((x, j) => (kh && bones[j].name === 'Head' ? kh.clone().multiply(x) : x.clone()))), new THREE.Matrix4());
    m.name = o.name; dress(m, mats, morphs); m.boundingSphere = SPHERE; if (thinPiece(key)) m.castShadow = false; rig.add(m); out.push(m);
  });
  return out;
}

function capeBone(src, body) { // os Cape ajouté sous Chest (une fois par instance), piloté par le code (jamais par le mixer)
  const s = src.getObjectByName('Cape'), chest = body.getObjectByName('Chest'); if (!s || !chest) return null;
  const cape = new THREE.Bone(); cape.name = 'Cape';
  cape.position.copy(s.position); cape.quaternion.copy(s.quaternion); cape.scale.copy(s.scale);
  chest.add(cape); cape.userData.rest = cape.rotation.x;
  return cape;
}

function addPiece(p, body, rig, key, mats, morphs) { // une pièce montée : les objets à retirer si on l'ôte (rhabiller)
  if (!p) return [];
  let skinned = false; p.scene.traverse((o) => { skinned = skinned || !!o.isSkinnedMesh; });
  if (!skinned) { const t = mountTool(p.scene, body, key, mats, morphs); return t ? [t.parent] : []; }
  const cape = /^hm_cloak/.test(key) ? capeBone(p.scene, body) : null, out = bindPiece(p.scene, body, rig, mats, morphs, cape, key);
  if (cape) out.push(cape);
  return out;
}

// Prise : le manche passe devant l'avant-bras (dans le poing, pas dans le poignet), un peu en dehors, le pied du bâton écarté de la
// robe. Repère du montage = repère du monde au repos (x dehors pour la main gauche, z devant). [dehors, devant, pied en dehors (rad)]
const GRIP = { staff: [0.012, 0.05, 0.06], stick: [0.012, 0.05, 0.05], hoe: [0.012, 0.05, 0.04], hammer: [0.01, 0.03, 0], lantern: [0.035, 0.03, 0] };
function mountTool(src, body, key, mats, morphs) { // outil rigide : origine = paume ; lanterne en main gauche
  const left = key === 'hm_tool_lantern', s = body.getObjectByName(left ? 'Socket_HandL' : 'Socket_HandR'); if (!s) return null;
  const mount = new THREE.Object3D(), g = GRIP[key.slice(8)], sd = left ? 1 : -1; mount.name = 'ToolMount'; mount.position.copy(s.position); mount.quaternion.copy(s.quaternion); s.parent.add(mount);
  if (g) { mount.translateX(sd * g[0]); mount.translateZ(g[1]); mount.rotateZ(-sd * g[2]); }
  const own = gearShow.role(key.slice(8)), t = own || src.clone(true); t.name = 'Tool';
  if (!own) t.traverse((o) => { if (o.isMesh) dress(o, mats, morphs); });
  mount.add(t);
  return t;
}
const loadPiece = (k, sfx) => { const g = loadHumanGlb(k + sfx); return /^hm_tool_/.test(k) && gearShow.role.has(k.slice(8)) ? Promise.all([g, gearPack.load()]).then((r) => r[0]) : g; };

export function buildRiggedHuman(L, lod) { // Promise<Object3D | null> : corps + pièces liées, prêt pour AnimationMixer
  const kid = childKey(L), sfx = lod ? '_lod1' : '', bodyKey = (kid || (L.sex ? 'human_base_f' : 'human_base_m')) + sfx, keys = humanPieces(L);
  return Promise.all([loadHumanGlb(bodyKey), ...keys.map((k) => loadPiece(k, sfx))]).then(([b, ...pieces]) => {
    if (!b) return null;
    const tint = humanTints(L), style = clothStyle(L), mats = humanMats(L, tint, style, lod), morphs = humanMorphs(L), pm = {};
    setFace(mats, bodyKey, eyeOf(L), L); // visage selon le corps, yeux à sa couleur, traits à lui (gfx_cloth_tex.js, face_mood.js, face_id.js)
    const body = cloneSkinned(b.scene), hips = body.getObjectByName('Hips'), rig = hips ? hips.parent : body; body.userData.kid = !!kid;
    body.traverse((o) => { if (o.isMesh) { dress(o, mats, morphs, 1); if (o.isSkinnedMesh) o.boundingSphere = SPHERE; if (/^Mesh_(Stump|Prosthetic)_/.test(o.name)) o.visible = false; } });
    pieces.forEach((p, i) => { pm[keys[i]] = addPiece(p, body, rig, keys[i], mats, morphs); });
    clothApron(pm.hm_apron, L.apron); // tablier de toile ou de cuir (harmony.js)
    boneFix(body, morphs);
    body.name = 'Rig' + (lod ? 1 : 0);
    body.userData = { clips: b.clips, lod: lod ? 1 : 0, cape: body.getObjectByName('Cape'), mats, pieces: keys, pm, kid: !!kid, armOut: kid ? 0 : 0.18 * morphs.Fat }; // gros : bras écartés du ventre (human_pose.js)
    if (kid) fitRig.plain(body); else fitRig(body, L); // couches sans traversée (gfx_layers.js)
    sleepWhenHidden.oneSkeleton(body); fuseBody(body);
    return body;
  });
}

// Rhabille un modèle déjà monté (même squelette, même animation) : ôte les pièces qu'on n'a plus, monte les nouvelles, reteint,
// recale le corps sous les habits. Promise<body>. Pas de nouveau programme : mêmes matériaux, autres valeurs.
buildRiggedHuman.redress = (body, L) => {
  const u = body.userData, sfx = u.lod ? '_lod1' : '', keys = humanPieces(L), pm = u.pm || (u.pm = {}), hips = body.getObjectByName('Hips'), rig = hips ? hips.parent : body;
  const tint = humanTints(L), morphs = humanMorphs(L);
  u.mats[0].userData.tint.forEach((c, k) => c.copy(tint[k])); for (const m of u.mats) m.userData.style.copy(clothStyle(L)); setTuck(u.mats[0], L); setSigns(u.mats[0].userData.sg, L); setFace.again(u.mats, (childKey(L) || (L.sex ? 'human_base_f' : 'human_base_m')) + sfx, L);
  for (const k in pm) if (!keys.includes(k)) { for (const o of pm[k]) o.removeFromParent(); delete pm[k]; }
  const add = keys.filter((k) => !pm[k]);
  return Promise.all(add.map((k) => loadPiece(k, sfx))).then((ps) => {
    ps.forEach((p, j) => { pm[add[j]] = addPiece(p, body, rig, add[j], u.mats, morphs); });
    unfitRig(body); clothApron(pm.hm_apron, L.apron);
    u.pieces = keys; u.cape = body.getObjectByName('Cape'); if (u.kid) fitRig.plain(body); else { u.armOut = 0.18 * morphs.Fat; fitRig(body, L); }
    sleepWhenHidden.oneSkeleton(body); fuseBody(body);
    return body;
  });
};

export function humanClips(L) { // clips LOD0 (les clips du LOD0 jouent tels quels sur le LOD1)
  return loadHumanGlb(L.sex ? 'human_base_f' : 'human_base_m').then((b) => (!b ? [] : childKey(L) ? childClips(b.clips) : b.clips));
}

buildRiggedHuman.infant = (L) => loadHumanGlb('human_infant').then((b) => { // nourrisson statique, teinté par _region comme un humain
  if (!b) return null;
  const tint = humanTints(L), style = clothStyle(L), mats = humanMats(L, tint, style), m = b.scene.clone(true); setFace(mats, 'human_infant', eyeOf(L));
  m.traverse((o) => { if (o.isMesh) dress(o, mats, {}); });
  return m;
});
