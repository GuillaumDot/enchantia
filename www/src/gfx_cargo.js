// www/src/gfx_cargo.js — Ce que la charrette transporte se voit (côté rendu). Chaque marchandise de c.g (economy.GOODS) a sa forme :
// sacs de grain, corbeilles de pain et de poisson, ballots de viande salée, tonneaux de bière cerclés, rondins, planches, caisses
// de minerai et d'outils, lingots, rouleaux d'étoffe, bottes d'herbes. Une pièce par lot de marchandise (UNIT), rangées sur le
// plancher derrière le banc, deux étages au plus, arrimées par des cordes nouées aux ridelles ; à vide, le plancher est nu. Le chargement change (vente, achat, braquage, sacs
// jetés dans la boue) : la pile est refaite. Couchée ou en épave : la charge est à terre (cart_wear), rien sur le plancher.
// Relais (cart_town.RELAY) : chaque baie de chargement a sa borne d'attache, ses caisses et ses sacs, pour qu'on la reconnaisse.
// Géométries fusionnées et partagées (gfx_carry_kit.bakeKit) : une clé par chargement arrondi.
import * as THREE from '../vendor/three.module.min.js';
import { BOX, CYL, SPH, KC, METAL, put, bakeKit, kitMesh } from './gfx_carry_kit.js';
import { GOODS } from './economy.js';
import { RELAY } from './cart_town.js';
import { PATHS } from './cart_road.js';

const _i = new THREE.Matrix4(), _t = new THREE.Matrix4(), _b = new THREE.Box3();
const UNIT = [5, 6, 5, 6, 4, 6, 6, 5, 4, 4, 5, 6, 5]; // unités de marchandise par pièce visible (même ordre que GOODS)
const SACK = 0x9a8a68, BARK = 0x5a4632, CRATE = 0x7a5a3a, PLANK = 0xa07a4e, ROPE = KC.rope;
const DYE = [0x7a3a2a, 0x3a4a6a, 0x968c74, 0x5a6a3a];

// Une pièce posée en (x, z), base au plancher (y = 0). v : variante (couleurs, petits décalages).
const SHAPE = {
  grain(L, x, z, v) { put(L, SPH(8, 6), SACK - (v & 1) * 0x080808, x, 0.15, z, 0.19, 0.16, 0.23, 0, v * 0.4, 0); put(L, CYL(6), ROPE, x, 0.3, z + 0.08, 0.05, 0.06, 0.05); },
  bread(L, x, z, v) { basket(L, x, z); for (let k = 0; k < 3; k++) put(L, SPH(7, 5), 0xb0783c, x + (k - 1) * 0.1, 0.2, z + ((k + v) % 2) * 0.06 - 0.03, 0.07, 0.05, 0.11, 0, 0.3 * k, 0); },
  meat(L, x, z, v) { put(L, BOX(), KC.linen, x, 0.09, z, 0.32, 0.17, 0.34, 0, v * 0.3, 0); put(L, SPH(7, 5), 0x8a4636, x, 0.2, z, 0.12, 0.08, 0.15); put(L, BOX(), ROPE, x, 0.09, z, 0.33, 0.18, 0.03); },
  fish(L, x, z, v) { basket(L, x, z); for (let k = 0; k < 4; k++) put(L, SPH(6, 4), 0xa8b0b4, x + (k % 2 - 0.5) * 0.12, 0.19, z + ((k >> 1) - 0.5) * 0.12, 0.04, 0.03, 0.11, 0, (k + v) * 0.6, 0); },
  ale(L, x, z, v) { // tonneau couché, deux cercles de fer
    put(L, CYL(10, 1, 1), 0x6e5034 + (v & 1) * 0x060402, x, 0.17, z, 0.17, 0.38, 0.17, 0, 0, Math.PI / 2);
    for (const o of [-0.12, 0.12]) put(L, CYL(10, 1, 1), METAL.iron, x + o, 0.17, z, 0.178, 0.03, 0.178, 0, 0, Math.PI / 2, 1);
  },
  wood(L, x, z, v) { for (const [a, b] of [[-0.12, 0.07], [0.12, 0.07], [0, 0.19]]) put(L, CYL(7, 1, 1), BARK + (v & 1) * 0x050403, x + a, b, z, 0.07, 0.42, 0.07, Math.PI / 2, 0, 0); },
  plank(L, x, z, v) { for (let k = 0; k < 4; k++) put(L, BOX(), k % 2 ? PLANK : PLANK - 0x0a0806, x + ((k + v) % 2) * 0.02, 0.02 + k * 0.042, z, 0.36, 0.035, 0.42); },
  ore(L, x, z, v) { crate(L, x, z); for (let k = 0; k < 3; k++) put(L, SPH(5, 4), 0x6a6460 + k * 0x050505, x + (k - 1) * 0.1, 0.27, z + ((k + v) % 2) * 0.08 - 0.04, 0.08, 0.06, 0.08); },
  iron(L, x, z) { for (let k = 0; k < 6; k++) put(L, BOX(), METAL.iron, x + ((k % 3) - 1) * 0.11, 0.03 + (k >= 3 ? 0.055 : 0), z, 0.09, 0.05, 0.3, 0, (k >= 3 ? 0.08 : 0), 0, 1); },
  tool(L, x, z, v) { crate(L, x, z); for (let k = 0; k < 3; k++) put(L, CYL(5), KC.wood, x + (k - 1) * 0.1, 0.36, z + (k % 2) * 0.06, 0.018, 0.26, 0.018, 0.2 * (k - 1), 0, 0.15 * ((k + v) % 3 - 1)); },
  cloth(L, x, z, v) { for (const [a, b, k] of [[-0.09, 0.08, 0], [0.09, 0.08, 1], [0, 0.22, 2]]) put(L, CYL(8, 1, 1), DYE[(k + v) % 4], x + a, b, z, 0.08, 0.4, 0.08, Math.PI / 2, 0, 0); },
  coal(L, x, z, v) { put(L, SPH(8, 6), SACK - 0x303028, x, 0.15, z, 0.2, 0.16, 0.24, 0, v * 0.5, 0); for (let k = 0; k < 2; k++) put(L, SPH(5, 4), 0x1c1a1a, x + (k - 0.5) * 0.12, 0.3, z + ((k + v) % 2) * 0.06, 0.07, 0.05, 0.07); }, // sac de charbon, des gaillettes au-dessus
  herb(L, x, z, v) { basket(L, x, z); for (let k = 0; k < 3; k++) put(L, CYL(6, 0.6, 1), 0x5a7040 + k * 0x040604, x + (k - 1) * 0.09, 0.28, z, 0.05, 0.2, 0.05, 0.25 * (k - 1), 0, 0.1 * v); }
};
function basket(L, x, z) { put(L, CYL(10, 1, 0.85), KC.straw, x, 0.09, z, 0.19, 0.18, 0.19); }
function crate(L, x, z) { put(L, BOX(), CRATE, x, 0.13, z, 0.36, 0.26, 0.36); for (const o of [-0.1, 0.1]) put(L, BOX(), KC.dark, x, 0.13 + o, z, 0.37, 0.025, 0.37); }

// Pièces visibles d'un chargement : [[bien, n]] trié (le plus lourd devant), au plus 12 pièces.
export function cargoOf(g) {
  const out = []; if (!g) return out;
  for (let k = 0; k < GOODS.length; k++) { const u = g[k] || 0; if (u >= 1) out.push([k, Math.min(12, Math.ceil(u / UNIT[k]))]); }
  return out;
}
const keyOf = (L) => L.map((p) => p[0] + 'x' + p[1]).join('.');

function bedOf(o) { // plancher derrière le banc, dans le repère de la charrette (une fois par modèle)
  const U = o.userData; if (U.bed) return U.bed;
  o.updateMatrixWorld(true); _i.copy(o.matrixWorld).invert(); const B = new THREE.Box3();
  o.traverse((m) => { // sommets lus un à un (positions quantifiées : la boîte rangée dans la géométrie n'est pas fiable), roues exclues
    if (!m.isMesh || m.userData.carry || m.name === 'CartWheel' || m.name === 'CartShaft' || !m.geometry.attributes.position) return;
    B.union(_b.setFromBufferAttribute(m.geometry.attributes.position).applyMatrix4(_t.multiplyMatrices(_i, m.matrixWorld)));
  });
  if (B.isEmpty()) B.set(new THREE.Vector3(-0.75, 0, -1), new THREE.Vector3(0.75, 1.09, 2.23));
  const L = B.max.z - B.min.z; // kenney : plancher à 0,70 m, caisse de -0,98 à 0,96, le meneur assis vers +0,4 : trois rangs derrière lui
  return (U.bed = { y: B.max.y * 0.64, x: B.max.x * 0.32, z0: B.min.z + 0.3, dz: L * 0.15, rail: B.max.x * 0.73, rh: B.max.y * 0.34, zb: B.min.z + 0.05 }); // rail, rh : dessus des ridelles ; zb : ridelle arrière
}

// Les pièces rangées en tas : deux colonnes, deux rangs derrière le banc, jusqu'à trois étages (une charrette pleine est chargée haut).
const _s = new THREE.Matrix4(), _v = new THREE.Vector3(), SC = 1.2;
function stack(list, bed) {
  const L = []; let slot = 0;
  for (const [k, n] of list) for (let j = 0; j < n && slot < 12; j++, slot++) {
    const lay = slot >> 2, q = slot & 3, L2 = [];
    SHAPE[GOODS[k]](L2, 0, 0, (slot * 7 + k) % 5);
    _s.makeTranslation((q & 1 ? 1 : -1) * bed.x, lay * 0.34, bed.z0 + (q >> 1) * bed.dz).scale(_v.set(SC, SC, SC)); // étage posé sur le précédent
    for (const p of L2) { p[2].premultiply(_s); L.push(p); }
  }
  return L;
}

// L'arrimage : par rang chargé, une corde nouée d'une ridelle à l'autre par-dessus la pile ; une autre en long, de la ridelle arrière
// au plancher devant la charge. Rien ne dépasse des ridelles, rien ne glisse : la pile fait corps avec la caisse.
function lash(L, bed) {
  const top = [0, 0], zr = [bed.z0, bed.z0 + bed.dz], R = [], w = bed.x + 0.14;
  for (const p of L) { // dessus de chaque rang : boîte de chaque pièce, dans le repère du plancher
    const g = p[0], e = p[2].elements, r = Math.abs(e[14] - zr[0]) <= Math.abs(e[14] - zr[1]) ? 0 : 1; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox; let y = 0;
    for (let i = 0; i < 8; i++) y = Math.max(y, e[1] * (i & 1 ? b.max.x : b.min.x) + e[5] * (i & 2 ? b.max.y : b.min.y) + e[9] * (i & 4 ? b.max.z : b.min.z) + e[13]);
    top[r] = Math.max(top[r], y);
  }
  const line = (x0, y0, z0, x1, y1, z1) => { const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0; put(R, CYL(5), ROPE, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0.013, Math.hypot(dx, dy, dz), 0.013, dz ? Math.atan2(dz, dy) : 0, 0, dz ? 0 : Math.atan2(-dx, dy)); };
  for (let r = 0; r < 2; r++) if (top[r] > 0) {
    const z = zr[r] + 0.05, t = top[r] + 0.012;
    line(-bed.rail, bed.rh, z, -w, t, z); line(-w, t, z, w, t, z); line(w, t, z, bed.rail, bed.rh, z);
    for (const sg of [-1, 1]) put(R, SPH(5, 4), ROPE, sg * bed.rail, bed.rh, z, 0.03, 0.03, 0.03); // le nœud sur la ridelle
  }
  if (top[0] > 0) { const last = top[1] > 0 ? 1 : 0, t0 = top[0] + 0.024, t1 = top[last] + 0.024; line(0.03, bed.rh, bed.zb, 0.03, t0, zr[0] - 0.12); line(0.03, t0, zr[0] - 0.12, 0.03, t1, zr[last] + 0.14); line(0.03, t1, zr[last] + 0.14, 0.03, 0.02, zr[last] + 0.42); }
  for (const p of R) L.push(p);
  return L;
}

// Une image (gfx_world, après stepCart) : la pile de la charrette c sur son modèle o, refaite quand le chargement change.
export function cargoTick(o, c, dt) {
  const U = o.userData; if ((U.cgT = (U.cgT || 0) - dt) > 0 && U.cgK !== undefined) return;
  U.cgT = 0.5;
  const show = c.st < 2 && !(c.tip > 0), list = show ? cargoOf(c.g) : [], key = keyOf(list);
  if (key === U.cgK) return; U.cgK = key;
  if (U.cgM) { o.remove(U.cgM); U.cgM = null; }
  if (!list.length) return;
  const bed = bedOf(o), m = kitMesh(bakeKit('cargo|' + key + '|' + bed.x.toFixed(2) + bed.dz.toFixed(2), lash(stack(list, bed), bed)), 'Cargo');
  m.position.y = bed.y; m.receiveShadow = true; o.add(m); U.cgM = m;
}

// Bornes des relais : poteau d'attache, caisses et sacs au bord de chaque baie de chargement à portée (une fois chacune).
let DOCK = null;
function dockGeo() {
  if (DOCK) return DOCK; const L = [];
  put(L, CYL(6), KC.dark, 0, 0.55, 0, 0.06, 1.1, 0.06); put(L, BOX(), KC.dark, 0, 0.95, 0, 0.5, 0.06, 0.06); put(L, CYL(6), ROPE, 0.18, 0.8, 0, 0.02, 0.3, 0.02, 0, 0, 0.3); // poteau et barre d'attache
  crate(L, -0.55, 0.1); crate(L, -0.55, 0.5); const T = []; crate(T, -0.55, 0.3); for (const p of T) { p[2].elements[13] += 0.27; L.push(p); }
  SHAPE.grain(L, 0.45, 0.2, 0); SHAPE.grain(L, 0.5, -0.2, 1); SHAPE.ale(L, 0.05, -0.45, 0);
  return (DOCK = bakeKit('cart_dock', L));
}
export function docksTick(ctx, s, p, G, far, groundY) {
  const D = G.docks || (G.docks = new Map()), seen = new Set();
  for (const k in RELAY) for (const b of RELAY[k].bays) {
    if (Math.abs(b[0] - p.gridX) > far || Math.abs(b[1] - p.gridY) > far) continue;
    const id = b[0] * 4096 + b[1]; seen.add(id); if (D.has(id)) continue;
    const P = PATHS[b[2]], n = P.length / 2, j = b[3] ? Math.max(0, n - 2) : 1, dx = b[0] - P[j * 2], dy = b[1] - P[j * 2 + 1], l = Math.hypot(dx, dy) || 1; // la voie arrive à la baie : la borne se tient sur le côté
    const m = kitMesh(dockGeo(), 'CartDock'); m.receiveShadow = true;
    m.position.set(b[0] * 2 - dy / l * 1.45, groundY(ctx, b[0], b[1]), b[1] * 2 + dx / l * 1.45); m.rotation.y = Math.atan2(dx, dy);
    ctx.scene.add(m); D.set(id, m);
  }
  for (const [id, m] of D) if (!seen.has(id)) { ctx.scene.remove(m); D.delete(id); }
  return D.size;
}
