// www/src/asset_manifest.js — Manifeste .glb Grok (./models/{clé}.glb), recette Dark Diorama + Vertex AO, toits escamotables, sockets RIG_SPEC.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { patchDarkDioramaMaterial } from './gfx_materials.js';
import { surfUniform } from './gfx_surface.js';
import { buildFallbackAsset } from './gfx_props.js';
import { rigBeastGlb } from './beast_quad.js';
import { dressKind } from './gfx_kind.js';
import { patchSegWave, stillDriver } from './beast_still.js';
import { placeTowns } from './gfx_town.js';
import { heightAt } from './relief.js';
import { FAUNA_KINDS } from './fauna.js';

const E = (src, cat, zone = 0, extra = {}) => Object.freeze({ src, cat, zone, ...extra });
const HM_PIECES = ('gown surcot coat doublet smock habit shawl capelet veil biggin chaperon felt tuque hood cowl kettle nasal horned skullcap fur cap straw circlet bandana hair_short hair_long hair_pony hair_bun hair_topknot hair_wild hair_crop hair_curly hair_thin hair_bob hair_braid beard_full beard_short beard_mustache beard_goatee '
  + 'tunic vest tabard apron robe rags gambeson mail pauldrons_leather plate pauldrons_plate greaves gloves cloak cloak_fur quiver pack bigpack basket satchel bedroll '
  + 'tool_staff tool_hammer tool_hoe tool_lantern tool_dagger tool_mace tool_stick gambeson_f mail_f robe_f plate_f leather hide scale brigandine coif bascinet greathelm').split(' '); // 60 pièces hm_* (+ _lod1)
const NO_FALLBACK = new Set(['beast', 'flora', 'human', 'piece']); // pas de cube gris : l'appelant garde son repli procédural
const SHARED = {}, SURF_CAT = /^(common|set|interactive|gear|armor|prosthetic|beast|ambient)$/; // atlas de feuilles partagé (GLTFLoader en crée un par .glb)
// cat : common (InstancedMesh) | set (décor) | building (* toit escamotable) | interactive | gear | armor | prosthetic | beast | ambient | flora | human | piece
export const ASSET_MANIFEST = Object.freeze({
  tree_pine: E('avramania', 'common'), rock_large: E('avramania', 'common'), prop_barrel: E('avramania', 'common'), prop_crate: E('avramania', 'common'),
  prop_well: E('avramania', 'common'), prop_cart: E('kenney', 'common'), prop_brazier: E('kaykit', 'common', 0, { light: true }), prop_lantern: E('kaykit', 'common', 0, { light: true }),
  house_z1_01: E('avramania', 'building', 1, { roof: true }), tavern_z1: E('avramania', 'building', 1, { roof: true }),
  house_z1_02: E('custom', 'building', 1, { roof: true }), house_z1_03: E('custom', 'building', 1, { roof: true }), tavern_z1_02: E('custom', 'building', 1, { roof: true }), // variantes (réserve Grok)
  tree_pine_02: E('custom', 'common'), tree_pine_03: E('custom', 'common'), tree_dead_02: E('custom', 'set', 2), prop_cart_02: E('custom', 'set', 1), prop_crate_02: E('custom', 'set', 1), prop_barrel_02: E('custom', 'set', 1), forge_anvil: E('avramania', 'set', 1),
  market_stall: E('avramania', 'set', 1), tombstone_01: E('kenney', 'set', 1), fence_wood: E('kenney', 'set', 1),
  tree_dead_01: E('kenney', 'set', 2), stump_01: E('kenney', 'set', 2), palisade_burnt: E('avramania', 'set', 2), watchtower_z2: E('avramania', 'building', 2, { roof: true }),
  tree_twisted_01: E('kenney', 'set', 3), reeds_01: E('kenney', 'set', 3), boat_row: E('kenney', 'set', 3), bridge_wood: E('kenney', 'set', 3),
  ruin_wall_01: E('kaykit', 'set', 4), pillar_broken: E('kaykit', 'set', 4), archway_stone: E('kaykit', 'set', 4), rubble_pile: E('kaykit', 'set', 4),
  castle_wall_walk: E('custom', 'set', 5), watchtower_wood: E('custom', 'building', 2, { roof: true }), rampart_plank: E('custom', 'set', 4), // chemin de ronde dallé, tour des palissades, passerelle (scripts/decor/ramparts.mjs)
  castle_wall_z5: E('kenney', 'set', 5), castle_gate_z5: E('kenney', 'set', 5), throne_z5: E('kaykit', 'set', 5), banner_z5: E('kaykit', 'set', 5, { sway: true }),
  int_table_wood: E('kaykit', 'interactive'), int_bench: E('kaykit', 'interactive'), int_bed: E('kaykit', 'interactive'), int_straw_bed: E('custom', 'interactive'), int_chest: E('kaykit', 'interactive', 0, { pivot: 'Pivot_Lid' }),
  int_hearth: E('avramania', 'interactive', 0, { light: true }), prop_door_wood: E('avramania', 'interactive', 0, { pivot: 'Pivot_Hinge' }),
  prop_portcullis: E('kaykit', 'interactive', 0, { pivot: 'Pivot_Lift' }), prop_barricade: E('kaykit', 'interactive', 0, { destructible: true }),
  prop_dummy: E('custom', 'set', 1, { pivot: 'Pivot_Body' }), prop_target: E('custom', 'set', 1, { pivot: 'Pivot_Butt' }), // de quoi s'exercer (scripts/decor/training.mjs)
  wpn_sword: E('avramania', 'gear', 0, { socket: 'Socket_HandR' }), wpn_axe: E('avramania', 'gear', 0, { socket: 'Socket_HandR' }), wpn_spear: E('avramania', 'gear', 0, { socket: 'Socket_HandR' }),
  wpn_bow: E('avramania', 'gear', 0, { socket: 'Socket_HandL' }), wpn_shield: E('avramania', 'gear', 0, { socket: 'Socket_HandL' }),
  armor_tunic: E('custom', 'armor', 0, { tier: 0 }), armor_gambeson: E('custom', 'armor', 0, { tier: 1 }), armor_mail: E('cc0', 'armor', 0, { tier: 2, metal: true }),
  armor_plate: E('cc0', 'armor', 0, { tier: 3, metal: true }), armor_robe: E('custom', 'armor', 0, { tier: 0 }),
  prost_pegleg: E('custom', 'prosthetic', 0, { limb: 'Leg' }), prost_hook: E('custom', 'prosthetic', 0, { limb: 'Arm' }), prost_art_z5: E('custom', 'prosthetic', 5, { limb: 'Any' }),
  beast_wolf: E('custom', 'beast'), beast_boar: E('custom', 'beast'), beast_bear: E('custom', 'beast'), beast_stag: E('custom', 'beast'), beast_hound: E('custom', 'beast'), beast_horse: E('custom', 'beast'),
  ambient_crow: E('custom', 'ambient'), ambient_rat: E('custom', 'ambient'),
  // Bloc 4 : décor (pied à Y = 0) ; flora = calques gfx_flora (cartes atlas veg_leaf_atlas) ; human/piece = humains riggés (SkeletonUtils, pas de repli ici)
  campfire_01: E('custom', 'set', 1, { light: true }), torch_wall: E('custom', 'set', 0, { light: true }), haystack: E('custom', 'set', 1), woodpile: E('custom', 'set', 1),
  prop_loom: E('custom', 'set', 1), prop_dye_vat: E('custom', 'set', 1), prop_tailor: E('custom', 'set', 1), // ateliers du textile
  laundry_line: E('custom', 'set', 1), signpost: E('custom', 'set', 1), notice_board: E('custom', 'set', 0), moot_stage: E('custom', 'set', 0), moot_gallows: E('custom', 'set', 0), moot_pillory: E('custom', 'set', 0), moot_stone: E('custom', 'set', 0), shrine_z1: E('custom', 'set', 1), mushroom_cluster_01: E('custom', 'set', 2), log_fallen_01: E('custom', 'set', 2),
  stilt_hut: E('custom', 'building', 3, { roof: true }), dead_tree_swamp: E('custom', 'set', 3), statue_broken: E('custom', 'set', 4), brazier_ruin: E('custom', 'set', 4, { light: true }),
  // Bloc 5 : bâtiments dédiés (toit escamotable), construction joueur, kit intérieur, cultures, filons, bétail, créatures, cadavres
  ...Object.fromEntries(['temple', 'barracks', 'stable', 'baths', 'forge'].map((k) => ['bldg_' + k, E('custom', 'building', 0, { roof: true, light: k === 'forge' || k === 'baths' })])),
  ...Object.fromEntries(['shack', 'cottage', 'manor', 'farm', 'cabin', 'workshop', 'granary', 'store', 'barn', 'shed', 'herbalist', 'black_market', 'smithy', 'inn', 'townhall', 'chapel', 'prison', 'castle'].map((k) => ['bldg_' + k, E('custom', 'building', 0, { roof: true })])), // un modèle par fonction (scripts/make_decor.mjs)
  bldg_mill: E('custom', 'building', 0, { roof: true, pivot: 'Pivot_Sails' }), bldg_dock: E('custom', 'set'), cave_entrance: E('custom', 'set'), sewer_mouth: E('custom', 'set', 0, { pivot: 'Pivot_Grate' }), sewer_shut: E('custom', 'set'), boat_barque: E('custom', 'set', 0, { pivot: 'Pivot_OarL' }),
  wall_wood: E('custom', 'interactive'), wall_stone: E('custom', 'interactive'), roof: E('custom', 'interactive'), forge_master: E('custom', 'interactive', 0, { light: true }), mill: E('custom', 'interactive', 0, { pivot: 'Pivot_Stone' }),
  int_candelabra: E('custom', 'interactive', 0, { light: true }), int_alchemy_table: E('custom', 'interactive', 0, { light: true }),
  ...Object.fromEntries(['tavern', 'tavern_l', 'tavern_r', 'tavern_sq', 'church', 'castle'].map((k) => ['hall_' + k, E('custom', 'building', 0, { roof: true })])), // grandes salles à leur vraie taille (scripts/decor/halls.mjs)
  ...Object.fromEntries(['bar', 'kegs', 'table_long', 'pew', 'altar', 'lectern', 'font', 'pillar', 'post', 'chandelier', 'screen', 'weapon_rack', 'tapestry', 'window_glass', 'window', 'bed_royal', 'stair_wood', 'stair_stone', 'ladder', 'stairwell', 'hatch', 'shelf', 'wine_rack', 'coffin', 'sacks'].map((k) => ['int_' + k, E('custom', 'interactive')])), // leurs meubles (hall_furniture.mjs), étages et caves (levels.mjs)
  ...Object.fromEntries(['int_chair_wood', 'int_bookshelf', 'int_rug', 'int_cupboard'].map((k) => [k, E('custom', 'interactive')])),
  ...Object.fromEntries(['crop_stage1', 'crop_stage2', 'crop_stage3', 'corpse_stage1', 'corpse_stage2', 'corpse_stage3', 'ore_copper', 'ore_iron', 'ore_silver', 'ore_gold', 'ore_coal', 'ore_starsteel'].map((k) => [k, E('custom', 'set')])),
  ...Object.fromEntries(['chicken', 'goat', 'sheep', 'pig', 'cow', 'wyrm', 'eel', ...FAUNA_KINDS].map((k) => ['beast_' + k, E('custom', 'beast')])), // faune : une fiche de fauna.js = un modèle (scripts/make_beings.mjs)
  ...Object.fromEntries(['tree_oak_01', 'tree_oak_02', 'tree_oak_03', 'tree_birch_01', 'tree_willow_01', 'bush_01', 'bush_02', 'bush_03', 'fern_01', 'grass_clump_01', 'grass_clump_02'].map((k) => [k, E('custom', 'flora')])),
  ...Object.fromEntries(['prop_reeds_bank', 'prop_wetland_tuft', 'prop_water_lilies', 'prop_stump_notched'].map((k) => [k, E('custom', 'flora')])), // v22.2 : calques de gfx_flora (berges, lacs, souche fraîche)
  ...Object.fromEntries(['prop_field_tilled', 'prop_field_sprouts', 'prop_ore_vein_mined', 'prop_fresh_logs_pile', 'prop_firepit_active', 'prop_firepit_embers_ash'].map((k) => [k, E('custom', 'set', 0, { light: k === 'prop_firepit_active' })])), // v22.2 : états du travail et du feu (gfx_build, gfx_fire)
  ...Object.fromEntries(['m', 'f', 'm_lod1', 'f_lod1'].map((k) => ['human_base_' + k, E('custom', 'human')])),
  ...Object.fromEntries(HM_PIECES.flatMap((k) => [['hm_' + k, E('custom', 'piece')], ['hm_' + k + '_lod1', E('custom', 'piece', 0, { lod: 1 })]]))
});
const cache = new Map(), pending = new Map();
let loader = null;

function namePath(o, root) { let p = '', n = o; while (n && n !== root) { p += n.name + ' '; n = n.parent; } return p; }

export function applyDarkDioramaRecipe(root, opts = {}) { // Vertex AO, x0.55, roughness 0.88 / metalness 0.12 hors métal
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    const path = namePath(o, root), soft = /fittings|leather|strap|cloth/i.test(path); // multi-matériaux : le nom est porté par le parent
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach((m, i) => {
      if (!m || m.userData.darkDiorama) return;
      const metal = !soft && (opts.metal || /metal|iron|steel|blade|mail|plate/i.test(m.name + ' ' + path));
      const s = m.isMeshStandardMaterial ? m : new THREE.MeshStandardMaterial({ map: m.map || null, color: m.color ? m.color.clone() : 0xffffff });
      if (o.geometry.getAttribute('color')) s.vertexColors = true;
      s.color.multiplyScalar(opts.cat === 'beast' ? 0.78 : 0.55); s.roughness = s.roughnessMap ? 1 : metal ? 0.42 : 0.88; s.metalness = s.metalnessMap ? 1 : metal ? 0.85 : 0.12; // cartes ORM lues telles quelles (refonte v22)
      if (/roof_detachable/i.test(path)) s.transparent = true;
      if (s.map && s.map.name === 'veg_leaf_atlas') s.map = SHARED.leaf || (SHARED.leaf = s.map);
      const rigged = opts.cat === 'human' || opts.cat === 'piece'; // vêtements skinnés : pas de vent d'arbre (la cape suit l'os Cape)
      const sway = !rigged && (!!opts.sway || /leaf|leaves|banner|cloth|cape/i.test(path)), surf = !sway && SURF_CAT.test(opts.cat) ? surfUniform(o, m.name, path) : null; // objets, armes, bêtes : matière lue dans le nom (gfx_surface.js)
      patchDarkDioramaMaterial(s, { sway, surf, decor: !!o.geometry.getAttribute('_surf'), rimLight: !!opts.rim || opts.cat === 'beast', build: opts.cat === 'building', dither: rigged || opts.cat === 'beast' ? false : sway ? true : 'hole' }); // bêtes = acteurs : rim discret, pas de reflet vitreux
      if (Array.isArray(o.material)) o.material[i] = s; else o.material = s;
    });
    if (o.isSkinnedMesh) root.userData.skinned = true; // Base Mesh futur : AnimationMixer branché par anim3d
  });
  return root;
}

function loadGlb(key) {
  if (pending.has(key)) return pending.get(key);
  if (!loader) loader = new GLTFLoader();
  const p = new Promise((res) => {
    if (typeof document === 'undefined') return res(null);
    const go = (left) => loader.load(`./models/${key}.glb`, res, undefined, () => (left ? setTimeout(go, left > 1 ? 1500 : 6000, left - 1) : res(null))); // fallback silencieux
    go(/^beast_/.test(key) ? 2 : 0); // une bête dont le modèle rate au réseau est redemandée deux fois : sinon des boîtes jusqu'au prochain lancement
  }).then((g) => {
    const def = ASSET_MANIFEST[key];
    if (!g) { cache.set(key, NO_FALLBACK.has(def.cat) ? null : { scene: applyDarkDioramaRecipe(buildFallbackAsset(key), def), clips: [], procedural: true }); return cache.get(key); }
    applyDarkDioramaRecipe(g.scene, def);
    cache.set(key, { scene: g.scene, clips: g.animations || [], procedural: false });
    return cache.get(key);
  });
  pending.set(key, p);
  return p;
}

export function getAssetSync(key) { // immédiat : glb si déjà chargé, sinon fallback procédural (et chargement lancé)
  const def = ASSET_MANIFEST[key]; if (!def) return null;
  const c = cache.get(key);
  if (!c && !pending.has(key)) loadGlb(key);
  const src = c ? c.scene : NO_FALLBACK.has(def.cat) ? null : applyDarkDioramaRecipe(buildFallbackAsset(key), def);
  if (!src) return null;
  const inst = src.clone(true); inst.userData = { key, def, procedural: !c || c.procedural, roofs: [], roofK: 1 };
  inst.traverse((o) => { if (o.isMesh && /roof_detachable/i.test(namePath(o, inst))) { const m0 = o.material, m = o.material = m0.clone(); m.onBeforeCompile = m0.onBeforeCompile; m.customProgramCacheKey = m0.customProgramCacheKey; m.transparent = true; m.userData = { ...m0.userData, roof: 1 }; inst.userData.roofs.push(o); } });
  return inst;
}

getAssetSync.ready = (key) => { const c = cache.get(key); return !!c && !c.procedural; }; // le vrai .glb est-il arrivé ?
applyDarkDioramaRecipe.shared = SHARED; // { leaf } : texture atlas veg_leaf_atlas une fois chargée

export function loadAsset(key) { return ASSET_MANIFEST[key] ? loadGlb(key).then(() => getAssetSync(key)) : Promise.resolve(null); }

export function preloadZone(zone) { // charge en tâche de fond les communs + la zone courante
  for (const k in ASSET_MANIFEST) { const d = ASSET_MANIFEST[k]; if (d.cat === 'common' || d.zone === zone) loadGlb(k); }
}

export function getInstancedSource(key) { // première géométrie + matériau pour InstancedMesh (communs)
  const c = cache.get(key); if (!c || c.procedural) return null;
  let found = null;
  c.scene.traverse((o) => { if (!found && o.isMesh) found = { geometry: o.geometry, material: o.material }; });
  return found;
}

export function attachGear(entityMesh, key) { // armes / boucliers aux sockets, armures en coque, prothèses sur moignon
  const def = ASSET_MANIFEST[key]; if (!def) return null;
  const a = getAssetSync(key); if (!a) return null;
  if (def.cat === 'armor') {
    const torso = entityMesh.getObjectByName('Mesh_Torso'); if (!torso) return null;
    const old = torso.getObjectByName('Armor'); if (old) torso.remove(old);
    a.name = 'Armor'; a.scale.setScalar(1.02 + def.tier * 0.03); torso.add(a); return a;
  }
  if (def.cat === 'prosthetic') {
    for (const l of ['LegL', 'LegR', 'ArmL', 'ArmR']) {
      const lost = entityMesh.getObjectByName('Mesh_' + l), piv = entityMesh.getObjectByName('Pivot_' + l);
      if (!lost || lost.visible || !piv || (def.limb !== 'Any' && !l.startsWith(def.limb))) continue;
      const pr = piv.getObjectByName('Mesh_Prosthetic_' + l); if (pr) pr.visible = false;
      a.name = 'Prosthetic_' + key; a.position.set(0, -0.05, 0); piv.add(a); return a;
    }
    return null;
  }
  const sock = entityMesh.getObjectByName(def.socket || 'Socket_HandR'); if (!sock) return null;
  for (let i = sock.children.length - 1; i >= 0; i--) sock.remove(sock.children[i]);
  a.rotation.x = def.socket === 'Socket_HandL' ? 0 : -Math.PI / 2; sock.add(a);
  if (def.cat === 'gear' && key !== 'wpn_shield') entityMesh.userData.weapon = key.slice(4); // attack_{sword|axe|spear|bow}
  return a;
}

export function upgradeBeast(mesh, kind) { // .glb Grok à la place du mesh procédural (procédural conservé en repli)
  const key = 'beast_' + kind; if (!ASSET_MANIFEST[key]) return Promise.resolve(false);
  return loadAsset(key).then((a) => upgradeBeast.mount(mesh, a, kind));
}
upgradeBeast.mount = (mesh, a, kind) => { // le modèle chargé prend la place du repli (à part : rejoué par les tests sans fichier)
  const body = mesh.getObjectByName('Body'); if (!a || !body) return false;
  const still = /^(chicken|wyrm|eel)$/.test(kind), q = still ? null : rigBeastGlb(a, kind); // .glb statique -> découpé et skinné (beast_quad.js) ; bipède / serpent : pilote rigide (beast_still.js)
  for (const c of body.children) if (c.isMesh || /^Pivot_/.test(c.name)) { c.visible = false; c.traverse((o) => { if (/^(Mesh_|Pivot_)/.test(o.name)) o.name = 'Proc' + o.name; }); } // repli retiré : caché ET renommé, comme le repli humain ; resté 'Mesh_Head', le premier coup le rallumait (anim3d.applyDismembermentVisual : tête-cube sur la bête)
  const g = q ? q.group : a; g.name = 'GlbBeast'; if (q) dressKind(g, kind); body.add(g); mesh.userData.piv = null; mesh.userData.parts = null;
  if (still) mesh.userData.rig = stillDriver(patchSegWave(g, kind), kind);
  if (q) { const old = mesh.userData.rig; mesh.userData.rig = q.driver; if (old) for (const k of ['act', 'actT', 'lie', 'sleep', 'graze', 'dead', 'side', 'ph', 'sd']) q.driver[k] = old[k]; } // reprend la pose du repli
  return true;
};

export function spawnSetPiece(ctx, key, wx, wz, rotY = 0) { // décor/bâtiment posé sur le sol (Y = hauteur de case)
  const a = getAssetSync(key); if (!a) return null;
  a.position.set(wx, 0, wz); a.rotation.y = rotY;
  (ctx.setPieces || (ctx.setPieces = [])).push(a); ctx.scene.add(a);
  if (a.userData.procedural) loadGlb(key).then((c) => { // repli posé avant l'arrivée du .glb : on remplace son contenu (sinon cube gris à vie)
    if (!c || c.procedural) return; const g = getAssetSync(key); a.clear(); for (const o of [...g.children]) a.add(o);
    Object.assign(a.userData, { procedural: false, roofs: g.userData.roofs, box: null }); });
  return a;
}

export function placeLocationSets(ctx, locations) { // bourgs complets (settlement.js -> gfx_town.js) : chaque lieu est un bâtiment de sa ville
  return placeTowns(ctx, spawnSetPiece, loadAsset);
}

const _v = new THREE.Vector3();
export function updateSetPieces(ctx, px, pz, dt, onIndoor) { // dedans / dehors (muffle audio) ; les toits ne s'effacent plus
  const list = ctx.setPieces; if (!list) return false;
  let inside = false; const vis = ((ctx.view || 36) * 0.8 + 6) ** 2; // au-delà de la dalle chargée : masqué (bourgs = centaines de décors)
  if (ctx.townTick) ctx.townTick(ctx, px, pz);
  for (let i = 0; i < list.length; i++) {
    const a = list[i], u = a.userData;
    if (a.position.y === 0 && ctx.grid) a.position.y = heightAt(ctx.grid, a.position.x / 2, a.position.z / 2) || 1e-4; // décor posé sans altitude : sur le relief (relief.js)
    const dx = px - a.position.x, dz = pz - a.position.z;
    a.visible = !u.cut && dx * dx + dz * dz < (u.vr ? u.vr * u.vr : vis); // cut : maison ouverte en coupe (gfx_interior)
    if (!u.roofs.length || !a.visible) continue;
    if (dx * dx + dz * dz > 100) { if (u.roofK < 1) setRoof(u, Math.min(1, u.roofK + dt * 3)); continue; }
    if (!u.box) { u.box = new THREE.Box3().setFromObject(a); }
    const inBox = !u.lot && u.box.containsPoint(_v.set(px, u.box.min.y + 0.5, pz)); // bâtiments visitables : pièce en coupe à la place du toit fondu
    inside = inside || inBox;
    const t = 1; // le toit reste plein (tout est opaque) : le héros dessous se voit en silhouette (gfx_passes.js)
    if (u.roofK !== t) setRoof(u, t > u.roofK ? Math.min(1, u.roofK + dt * 3) : Math.max(0, u.roofK - dt * 3));
  }
  inside = inside || !!ctx.roomIn || px < -10240; // à l'égout (drain_map.LOW) : ni oiseaux ni pluie ; la mine a ses gouttes et ses craquements (audio_amb.js)
  if (inside !== !!ctx.indoor) { ctx.indoor = inside; if (onIndoor) onIndoor(inside); }
  return inside;
}
function setRoof(u, k) { u.roofK = k; for (const r of u.roofs) { r.material.opacity = k; r.visible = k > 0.02; r.material.depthWrite = k > 0.98; } }
