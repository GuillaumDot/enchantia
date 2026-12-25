// www/src/gfx_props.js — Fallbacks procéduraux RIG_SPEC (1u = 1 m, Y-up, pivot au sol) pour chaque clé d'ASSET_MANIFEST absente.
import * as THREE from '../vendor/three.module.min.js';
import { patchDarkDioramaMaterial } from './gfx_materials.js';

const G = {}, M = {};
const geo = (k, f) => G[k] || (G[k] = f());
function mat(hex, rough = 0.88, metal = 0.12, opts) {
  const k = hex + ':' + rough + ':' + metal + (opts ? JSON.stringify(opts) : '');
  return M[k] || (M[k] = patchDarkDioramaMaterial(new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal }), opts || {}));
}
const WOOD = 0x5a4030, DARKWOOD = 0x3a2a1e, STONE = 0x6a665e, IRON = 0x5c6066, CLOTH = 0x5a3a30, LEAF = 0x1f2c1c, THATCH = 0x6a5634;

function add(parent, g, m, x, y, z, name, ry = 0) {
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true;
  if (name) o.name = name; parent.add(o); return o;
}
const box = (w, h, d) => geo(`b${w}_${h}_${d}`, () => new THREE.BoxGeometry(w, h, d));
const cyl = (r0, r1, h, s = 8) => geo(`c${r0}_${r1}_${h}_${s}`, () => new THREE.CylinderGeometry(r0, r1, h, s));
const cone = (r, h, s = 7) => geo(`k${r}_${h}_${s}`, () => new THREE.ConeGeometry(r, h, s));
const roofGeo = (w, d, h) => geo(`r${w}_${d}_${h}`, () => { const g = new THREE.CylinderGeometry(0.01, w * 0.75, h, 4, 1); g.rotateY(Math.PI / 4); g.scale(1, 1, d / w); return g; });

function house(o, w, d, h, roofCol) { // murs 3 m, toit nommé roof_detachable (escamotable)
  add(o, box(w, h, d), mat(0x6e6252), 0, h / 2, 0, 'walls');
  add(o, box(0.9, 1.9, 0.08), mat(DARKWOOD), 0, 0.95, d / 2 + 0.03, 'door');
  const roof = add(o, roofGeo(w, d, h * 0.7), mat(roofCol, 0.92, 0.02), 0, h + h * 0.35, 0, 'roof_detachable');
  roof.material = roof.material.clone(); roof.material.transparent = true;
  add(o, box(w * 0.9, 0.05, d * 0.9), mat(WOOD), 0, 0.03, 0, 'floor');
}

const B = {
  tree_pine: (o) => { add(o, cyl(0.15, 0.22, 1.2, 6), mat(DARKWOOD), 0, 0.6, 0); add(o, cone(1.1, 3), mat(LEAF, 0.95, 0, { sway: true }), 0, 2.6, 0, 'leaves'); },
  tree_dead_01: (o) => { add(o, cyl(0.08, 0.25, 3, 5), mat(0x3a3430), 0, 1.5, 0); add(o, cyl(0.04, 0.07, 1.2, 4), mat(0x3a3430), 0.35, 2.2, 0).rotation.z = -0.8; },
  tree_twisted_01: (o) => { const t = add(o, cyl(0.12, 0.3, 3.2, 6), mat(0x2e3428), 0, 1.6, 0); t.rotation.z = 0.15; add(o, geo('blob', () => new THREE.IcosahedronGeometry(1.2, 0)), mat(0x2a3a2a, 0.95, 0, { sway: true }), 0.3, 3.2, 0); },
  rock_large: (o) => { add(o, geo('rock', () => new THREE.DodecahedronGeometry(0.9, 0)), mat(STONE, 0.8, 0.05), 0, 0.5, 0).scale.set(1.2, 0.8, 1); },
  stump_01: (o) => add(o, cyl(0.35, 0.42, 0.5, 8), mat(WOOD), 0, 0.25, 0),
  prop_field_tilled: (o) => add(o, box(1.6, 0.14, 1.4), mat(0x3a2a1c, 0.95, 0), 0, 0.07, 0), prop_field_sprouts: (o) => add(o, box(1.6, 0.16, 1.4), mat(0x3e3220, 0.95, 0), 0, 0.08, 0), // replis v22.2 : parcelle, filon, bûches, foyer
  prop_ore_vein_mined: (o) => { add(o, geo('rock', () => new THREE.DodecahedronGeometry(0.9, 0)), mat(0x4a4a50, 0.8, 0.1), 0, 0.4, 0).scale.set(1.1, 0.7, 1); },
  prop_fresh_logs_pile: (o) => { for (let i = 0; i < 3; i++) add(o, cyl(0.14, 0.14, 1.3, 7), mat(WOOD), 0, 0.14 + (i === 2 ? 0.24 : 0), (i === 2 ? 0 : i - 0.5) * 0.3).rotation.z = Math.PI / 2; },
  prop_firepit_active: (o) => { for (let i = 0; i < 8; i++) add(o, geo('rock', () => new THREE.DodecahedronGeometry(0.9, 0)), mat(0x3a3836), Math.cos(i * 0.785) * 0.62, 0.08, Math.sin(i * 0.785) * 0.62).scale.setScalar(0.16); },
  prop_firepit_embers_ash: (o) => { B.prop_firepit_active(o); add(o, cyl(0.45, 0.5, 0.1, 9), mat(0x5a5856, 0.98, 0), 0, 0.06, 0); },
  reeds_01: (o) => { for (let i = 0; i < 6; i++) add(o, cyl(0.015, 0.03, 1.2, 3), mat(0x5a6a3a, 0.9, 0, { sway: true }), (i % 3 - 1) * 0.15, 0.6, ((i >> 1) % 2 - 0.5) * 0.2); },
  prop_barrel: (o) => { add(o, cyl(0.32, 0.28, 0.9, 10), mat(WOOD), 0, 0.45, 0); add(o, cyl(0.335, 0.335, 0.05, 10), mat(IRON, 0.5, 0.8), 0, 0.7, 0); },
  prop_crate: (o) => add(o, box(0.8, 0.8, 0.8), mat(WOOD), 0, 0.4, 0),
  prop_well: (o) => { add(o, cyl(0.8, 0.85, 0.8, 10), mat(STONE), 0, 0.4, 0); add(o, box(0.1, 1.6, 0.1), mat(DARKWOOD), -0.7, 1.2, 0); add(o, box(0.1, 1.6, 0.1), mat(DARKWOOD), 0.7, 1.2, 0); add(o, roofGeo(1.8, 1.4, 0.6), mat(THATCH), 0, 2.2, 0); },
  prop_cart: (o) => { add(o, box(1.2, 0.4, 2), mat(WOOD), 0, 0.7, 0); for (const s of [-1, 1]) add(o, cyl(0.45, 0.45, 0.08, 10), mat(DARKWOOD), s * 0.65, 0.45, 0).rotation.z = Math.PI / 2; },
  prop_brazier: (o) => { add(o, cyl(0.35, 0.15, 0.5, 8), mat(IRON, 0.5, 0.8), 0, 0.85, 0); add(o, cyl(0.05, 0.05, 0.6, 5), mat(IRON, 0.5, 0.8), 0, 0.3, 0); },
  notice_board: (o) => { for (const x of [-0.92, 0.92]) add(o, box(0.14, 2.4, 0.14), mat(DARKWOOD), x, 1.2, 0); add(o, box(1.8, 1.05, 0.06), mat(WOOD), 0, 1.45, 0); add(o, roofGeo(2.3, 0.7, 0.3), mat(DARKWOOD), 0, 2.45, 0); for (const [x, y, r] of [[-0.58, 1.55, 0.05], [-0.08, 1.6, -0.07], [0.52, 1.66, 0.03], [0.2, 1.2, -0.12]]) add(o, box(0.4, 0.45, 0.01), mat(0xe6d6ae, 0.95, 0), x, y, 0.04).rotation.z = r; }, // panneau d'affichage (boards.js)
  prop_lantern: (o) => { add(o, box(0.18, 0.26, 0.18), mat(0xffb060, 0.4, 0.2), 0, 0.13, 0, 'glow'); },
  prop_loom: (o) => { for (const s of [-1, 1]) add(o, box(0.12, 2.1, 0.13), mat(DARKWOOD), s * 0.86, 1.05, 0); add(o, box(1.8, 0.1, 0.12), mat(WOOD), 0, 2.05, 0); add(o, box(1.3, 1.4, 0.03), mat(CLOTH), 0, 1.15, 0.05); },
  prop_dye_vat: (o) => { add(o, cyl(0.54, 0.54, 0.86, 12), mat(WOOD), -0.45, 0.43, -0.1); add(o, cyl(0.36, 0.36, 0.56, 10), mat(WOOD), 0.62, 0.28, 0.12); add(o, box(2.2, 0.06, 0.06), mat(DARKWOOD), 0, 1.9, -0.52); },
  prop_tailor: (o) => { add(o, box(1.56, 0.06, 0.7), mat(WOOD), -0.38, 0.85, 0); add(o, cyl(0.2, 0.28, 0.85, 8), mat(CLOTH), 0.8, 1.04, 0.02); add(o, cyl(0.03, 0.03, 0.6, 6), mat(DARKWOOD), 0.8, 0.3, 0.02); },
  forge_anvil: (o) => { add(o, box(0.35, 0.5, 0.35), mat(DARKWOOD), 0, 0.25, 0); add(o, box(0.7, 0.2, 0.25), mat(IRON, 0.45, 0.9), 0, 0.6, 0); },
  market_stall: (o) => { add(o, box(2, 0.9, 1), mat(WOOD), 0, 0.45, 0); for (const x of [-0.95, 0.95]) add(o, box(0.08, 2.2, 0.08), mat(DARKWOOD), x, 1.1, 0.45); add(o, box(2.2, 0.06, 1.4), mat(CLOTH, 0.95, 0), 0, 2.2, 0.2).rotation.x = -0.2; },
  tombstone_01: (o) => add(o, box(0.5, 0.8, 0.15), mat(0x55534e), 0, 0.4, 0),
  fence_wood: (o) => { add(o, box(2, 0.08, 0.06), mat(WOOD), 0, 0.8, 0); add(o, box(2, 0.08, 0.06), mat(WOOD), 0, 0.4, 0); for (const x of [-0.95, 0.95]) add(o, box(0.1, 1, 0.1), mat(DARKWOOD), x, 0.5, 0); },
  palisade_burnt: (o) => { for (let i = 0; i < 6; i++) add(o, cyl(0.12, 0.14, 2.2 + (i % 3) * 0.3, 6), mat(0x241c18), -0.85 + i * 0.34, 1.1, 0); },
  boat_row: (o) => add(o, box(1.1, 0.4, 3), mat(WOOD), 0, 0.2, 0),
  bridge_wood: (o) => { add(o, box(2, 0.15, 4), mat(WOOD), 0, 0.3, 0); for (const x of [-0.95, 0.95]) add(o, box(0.08, 0.9, 4), mat(DARKWOOD), x, 0.75, 0); },
  ruin_wall_01: (o) => add(o, box(2, 2.2, 0.5), mat(STONE, 0.85, 0.02), 0, 1.1, 0),
  pillar_broken: (o) => add(o, cyl(0.35, 0.4, 1.8, 10), mat(STONE, 0.85, 0.02), 0, 0.9, 0),
  archway_stone: (o) => { for (const x of [-0.9, 0.9]) add(o, box(0.4, 3, 0.5), mat(STONE), x, 1.5, 0); add(o, box(2.2, 0.5, 0.5), mat(STONE), 0, 3.1, 0); },
  rubble_pile: (o) => { for (let i = 0; i < 5; i++) add(o, geo('rock', () => new THREE.DodecahedronGeometry(0.9, 0)), mat(STONE), (i % 3 - 1) * 0.4, 0.12, (i % 2 - 0.5) * 0.4).scale.setScalar(0.25 + i * 0.05); },
  castle_wall_z5: (o) => add(o, box(2, 3, 0.8), mat(0x56585e), 0, 1.5, 0),
  castle_gate_z5: (o) => { for (const x of [-1.2, 1.2]) add(o, box(0.8, 4, 1), mat(0x56585e), x, 2, 0); add(o, box(1.6, 2.8, 0.15), mat(DARKWOOD), 0, 1.4, 0, 'gate'); },
  throne_z5: (o) => { add(o, box(1, 0.5, 0.9), mat(0x2a2224), 0, 0.25, 0); add(o, box(1, 1.6, 0.15), mat(0x2a2224), 0, 1.3, -0.4); },
  banner_z5: (o) => { add(o, box(0.06, 3, 0.06), mat(IRON, 0.5, 0.8), 0, 1.5, 0); add(o, box(0.7, 1.2, 0.02), mat(0x5a1418, 0.95, 0, { sway: true }), 0.38, 2.2, 0, 'cloth'); },
  int_table_wood: (o) => { add(o, box(1.4, 0.08, 0.8), mat(WOOD), 0, 0.75, 0); for (const [x, z] of [[-0.6, -0.3], [0.6, -0.3], [-0.6, 0.3], [0.6, 0.3]]) add(o, box(0.08, 0.75, 0.08), mat(DARKWOOD), x, 0.37, z); },
  int_bench: (o) => { add(o, box(1.2, 0.06, 0.3), mat(WOOD), 0, 0.45, 0); for (const x of [-0.5, 0.5]) add(o, box(0.06, 0.45, 0.28), mat(DARKWOOD), x, 0.22, 0); },
  int_straw_bed: (o) => add(o, box(0.92, 0.17, 1.88), mat(0x8a7a52, 0.95, 0), 0, 0.085, 0),
  int_bed: (o) => { add(o, box(1, 0.35, 2), mat(DARKWOOD), 0, 0.17, 0); add(o, box(0.9, 0.12, 1.9), mat(0x8a7a64, 0.95, 0), 0, 0.4, 0); },
  int_chest: (o) => { add(o, box(0.9, 0.5, 0.55), mat(WOOD), 0, 0.25, 0); const p = new THREE.Group(); p.name = 'Pivot_Lid'; p.position.set(0, 0.5, -0.275); o.add(p); add(p, box(0.92, 0.12, 0.57), mat(DARKWOOD), 0, 0.06, 0.275, 'lid'); },
  int_hearth: (o) => { add(o, box(1.6, 1.2, 0.6), mat(STONE), 0, 0.6, 0); add(o, box(0.8, 0.5, 0.3), mat(0x1a1410), 0, 0.35, 0.2); },
  prop_door_wood: (o) => { const p = new THREE.Group(); p.name = 'Pivot_Hinge'; p.position.set(-0.45, 0, 0); o.add(p); add(p, box(0.9, 1.9, 0.08), mat(DARKWOOD), 0.45, 0.95, 0, 'door'); },
  prop_portcullis: (o) => { const p = new THREE.Group(); p.name = 'Pivot_Lift'; o.add(p); for (let i = 0; i < 5; i++) add(p, box(0.06, 2.6, 0.06), mat(IRON, 0.5, 0.8), -0.8 + i * 0.4, 1.3, 0); },
  prop_dummy: (o) => { add(o, cyl(0.06, 0.07, 0.7, 6), mat(DARKWOOD), 0, 0.35, 0); const p = new THREE.Group(); p.name = 'Pivot_Body'; p.position.set(0, 0.62, 0); o.add(p); add(p, cyl(0.2, 0.17, 0.75, 9), mat(0x8a7a52, 0.95, 0), 0, 0.42, 0); add(p, cyl(0.06, 0.08, 1.05, 7), mat(0x7a6a50, 0.95, 0), 0, 0.7, 0).rotation.z = Math.PI / 2; add(p, cyl(0.12, 0.12, 0.28, 8), mat(0x7a6a50, 0.95, 0), 0, 1, 0); },
  prop_target: (o) => { for (const s of [-1, 1]) add(o, cyl(0.035, 0.045, 1.8, 6), mat(DARKWOOD), s * 0.24, 0.9, 0.02).rotation.z = s * 0.2; const p = new THREE.Group(); p.name = 'Pivot_Butt'; p.position.set(0, 0.6, 0.08); o.add(p); add(p, cyl(0.52, 0.52, 0.16, 16), mat(0x8a7a52, 0.95, 0), 0, 0.45, 0).rotation.x = Math.PI / 2; add(p, cyl(0.12, 0.12, 0.02, 12), mat(0x7a2420, 0.9, 0), 0, 0.45, 0.09).rotation.x = Math.PI / 2; },
  prop_barricade: (o) => { for (let i = 0; i < 3; i++) add(o, box(1.8, 0.18, 0.1), mat(WOOD), 0, 0.3 + i * 0.35, 0).rotation.z = (i - 1) * 0.12; },
  wpn_sword: (o) => { add(o, box(0.05, 0.75, 0.015), mat(IRON, 0.35, 0.9), 0, 0.5, 0); add(o, box(0.22, 0.04, 0.04), mat(IRON, 0.5, 0.8), 0, 0.12, 0); },
  wpn_axe: (o) => { add(o, cyl(0.02, 0.02, 0.8, 5), mat(WOOD), 0, 0.4, 0); add(o, box(0.2, 0.16, 0.02), mat(IRON, 0.4, 0.9), 0.08, 0.72, 0); },
  wpn_spear: (o) => { add(o, cyl(0.02, 0.02, 1.8, 5), mat(WOOD), 0, 0.9, 0); add(o, cone(0.04, 0.25, 4), mat(IRON, 0.4, 0.9), 0, 1.9, 0); },
  wpn_bow: (o) => add(o, geo('bow', () => new THREE.TorusGeometry(0.5, 0.02, 4, 12, Math.PI)), mat(WOOD), 0, 0.5, 0).rotation.z = -Math.PI / 2,
  wpn_shield: (o) => add(o, cyl(0.38, 0.38, 0.05, 12), mat(WOOD), 0, 0, 0).rotation.x = Math.PI / 2,
  prost_pegleg: (o) => add(o, cyl(0.05, 0.08, 0.66, 6), mat(WOOD), 0, -0.33, 0),
  prost_hook: (o) => add(o, geo('hook', () => new THREE.TorusGeometry(0.06, 0.012, 4, 8, Math.PI * 1.4)), mat(IRON, 0.4, 0.9), 0, -0.1, 0),
  prost_art_z5: (o) => { add(o, cyl(0.05, 0.06, 0.5, 6), mat(0x8a7a50, 0.35, 0.9), 0, -0.25, 0); add(o, box(0.09, 0.09, 0.09), mat(0x8a7a50, 0.35, 0.9), 0, -0.25, 0); },
  ambient_crow: (o) => { add(o, box(0.12, 0.1, 0.25), mat(0x101014), 0, 0.08, 0); add(o, box(0.4, 0.02, 0.12), mat(0x101014), 0, 0.1, 0, 'wings'); },
  ambient_rat: (o) => add(o, box(0.1, 0.08, 0.22), mat(0x3a3028), 0, 0.04, 0)
};
const HOUSES = { house_z1_01: [4, 4, 3, THATCH], tavern_z1: [6, 5, 3.2, 0x4a3a2a], watchtower_z2: [2.4, 2.4, 6, 0x3a2e24] };
const ARMOR = { armor_tunic: 0x5a4a38, armor_gambeson: 0x7a6a50, armor_mail: 0x6a6e74, armor_plate: 0x8a8e94, armor_robe: 0x3a2a4a };

export function buildFallbackAsset(key) {
  const o = new THREE.Group(); o.name = key; o.userData.procedural = true;
  const v = key.replace(/_0[2-9]$/, ''); if (v !== key) key = B[v] || HOUSES[v] ? v : v + '_01'; // variante _02.. -> repli de la clé de base
  if (B[key]) B[key](o);
  else if (HOUSES[key]) house(o, ...HOUSES[key]);
  else if (ARMOR[key]) add(o, box(0.66, 0.8, 0.4), mat(ARMOR[key], key === 'armor_mail' || key === 'armor_plate' ? 0.45 : 0.9, key === 'armor_plate' ? 0.85 : 0.1), 0, 0, 0, 'shell');
  else add(o, box(0.8, 0.8, 0.8), mat(0x666666), 0, 0.4, 0);
  return o;
}

// Fusion minimale exposée (anim3d). La végétation / le sous-bois vivent désormais dans gfx_flora.js (biomes).
buildFallbackAsset.merge = (list) => mergeGeos(list.map((g) => (g.index ? g : g.setIndex([...Array(g.attributes.position.count).keys()]))));
function mergeGeos(list) { // fusion minimale (position/normal/index) : évite d'importer BufferGeometryUtils
  let nv = 0, ni = 0; for (const g of list) { nv += g.attributes.position.count; ni += g.index.count; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), I = new Uint16Array(ni); let v = 0, i = 0;
  for (const g of list) { P.set(g.attributes.position.array, v * 3); N.set(g.attributes.normal.array, v * 3); for (let j = 0; j < g.index.count; j++) I[i++] = g.index.array[j] + v; v += g.attributes.position.count; }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.BufferAttribute(N, 3)); o.setIndex(new THREE.BufferAttribute(I, 1));
  return o;
}
