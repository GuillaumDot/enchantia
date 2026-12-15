// www/src/gfx_town.js — Rendu des bourgs de settlement.js avec les modèles du manifeste : maisons tournées vers leur rue,
// bâtiments de fonction (taverne, forge, temple, caserne…), remparts + portes + tours, étals et braseros sur la place,
// fermes (maison, meule, clôture), poteaux aux portes, ponts posés à la volée là où une route coupe l'eau.
import * as THREE from '../vendor/three.module.min.js';
import { SETTLEMENTS, ROADS } from './settlement.js';
import { SITES } from './settle_sites.js';
import { getCell } from './grid.js';
import { roadMarksTick } from './gfx_road_marks.js';

const C = 2, Y0 = 0.1; // bourgs aplanis (h = 0) : dessus de dalle ≈ 0,1 m
const HOUSES = ['house_z1_01', 'house_z1_02', 'house_z1_03'];
const TIER = [[0, 0.84], [0, 0.96], [1, 1.1]]; // [variante, échelle] : masures en lisière, maisons, demeures de notables au coeur
const LOC = { // bâtiment + accessoire devant la porte : la fonction se lit de loin
  tavern: ['tavern_z1', 'prop_barrel'], tavern_port: ['tavern_z1_02', 'boat_row'], smithy: ['bldg_forge', 'forge_anvil'],
  temple: ['bldg_temple', 'shrine_z1'], barracks: ['bldg_barracks', 'banner_z5'], prison: ['house_z1_03', 'prop_barricade'],
  bathhouse: ['bldg_baths', 'prop_well'], mill: ['bldg_mill', 'prop_cart'], herbalist: ['house_z1_01', 'mushroom_cluster_01'],
  stable: ['bldg_stable', 'haystack'], black_market: ['house_z1_01', 'prop_crate_02'], cemetery: ['shrine_z1', 'tombstone_01']
};
const EXTRA = { temple: 'int_candelabra', herbalist: 'int_alchemy_table', tavern: 'int_chair_wood', tavern_port: 'int_chair_wood', black_market: 'int_rug', bathhouse: 'int_cupboard', prison: 'int_bookshelf' }; // kit intérieur Bloc 5 : de l'autre côté de la porte
const SMALL = /int_|prop_|fence|tomb|wood|laundry|hay|anvil|mushroom|boat|banner|sign/;
const WALL = { wall: ['castle_wall_z5', 2.05], gate: ['castle_gate_z5', 1.15], tower: ['watchtower_z2', 1] };
const hv = (x, y, k) => { let h = Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(k, 83492791); h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };

// Décors répétés (remparts, clôtures, étals, tonneaux…) : 1 InstancedMesh par sous-maillage et par bourg -> quelques draw calls
const BATCH = /castle_wall|fence|market_stall|prop_well|tomb|haystack|woodpile|prop_barrel|prop_crate|laundry|signpost|prop_lantern|stump|log_fallen|pillar_broken|palisade|int_bench|prop_cart/;
let curT = null;
function put(spawn, ctx, key, x, y, rot, sx = 1, sz = sx) {
  if (curT && BATCH.test(key)) { ((curT.batch || (curT.batch = {}))[key] || (curT.batch[key] = [])).push({ x, y, rot, sx, sz }); return null; }
  const a = spawn(ctx, key, x * C, y * C, rot); if (!a) return null;
  a.position.y = Y0; if (sx !== 1 || sz !== 1) a.scale.set(sx, 1, sz);
  a.userData.town = 1; if (SMALL.test(key)) a.userData.vr = 22; return a; // petits décors : visibles de plus près (draw calls)
}

export function placeTowns(ctx, spawn, load) { // une fois à l'init ; la visibilité est gérée par updateSetPieces (distance)
  for (const t of SETTLEMENTS) {
    curT = t;
    for (const l of t.lots) {
      const fx = Math.sin(l.rot), fy = Math.cos(l.rot), j = (hv(l.x, l.y, 1) - 0.5) * 0.12; // légère irrégularité d'alignement
      if (l.loc && LOC[l.loc]) {
        const [b, acc] = LOC[l.loc];
        put(spawn, ctx, b, l.x, l.y, l.rot + j);
        put(spawn, ctx, acc, l.x + fx * 1.9 + fy * 0.9, l.y + fy * 1.9 - fx * 0.9, l.rot + 0.4);
        if (EXTRA[l.loc]) put(spawn, ctx, EXTRA[l.loc], l.x + fx * 1.75 - fy * 0.95, l.y + fy * 1.75 + fx * 0.95, l.rot + Math.PI);
        if (l.loc === 'cemetery') for (let i = 0; i < 6; i++) put(spawn, ctx, 'tombstone_01', l.x - fx * (2.4 + (i >> 1) * 1.1) + fy * ((i & 1) * 1.6 - 0.8), l.y - fy * (2.4 + (i >> 1) * 1.1) - fx * ((i & 1) * 1.6 - 0.8), l.rot + (hv(i, l.x, 3) - 0.5) * 0.5);
      } else if (l.kind === 'shack') put(spawn, ctx, 'stilt_hut', l.x, l.y, l.rot + j * 2, 0.8 + hv(l.x, l.y, 4) * 0.1); // faubourg
      else {
        const [v, sc] = TIER[l.tier | 0], k = l.tier === 2 ? 'house_z1_02' : HOUSES[(hv(l.x, l.y, 2) * 3 + v) % 3 | 0];
        put(spawn, ctx, k, l.x, l.y, l.rot + j, sc + hv(l.x, l.y, 4) * 0.08);
      }
    }
    for (const w of t.walls) { const [k, sx] = WALL[w.k]; put(spawn, ctx, k, w.x, w.y, w.rot, sx, 1); }
    for (const p of t.props) put(spawn, ctx, p.k, p.x, p.y, p.rot, p.sx || 1, 1);
    for (const f of t.farms) {
      const dx = Math.cos(f.a), dy = Math.sin(f.a);
      if (f.house) put(spawn, ctx, HOUSES[(hv(f.house.x, f.house.y, 5) * 3) | 0], f.house.x, f.house.y, f.house.rot);
      put(spawn, ctx, 'haystack', f.hay[0], f.hay[1], f.a);
      for (const q of f.fence) put(spawn, ctx, 'fence_wood', q[0], q[1], Math.atan2(-dx, -dy) + (q[2] ? Math.PI / 2 : 0), 1.9, 1);
    }
  }
  for (const t of SITES) { // lieux de regroupement hors bourg (settle_sites.js)
    curT = t;
    for (const l of t.lots) put(spawn, ctx, l.key, l.x, l.y, l.rot, l.sx, l.sx);
    for (const p of t.props) put(spawn, ctx, p.k, p.x, p.y, p.rot, p.sx || 1, 1);
  }
  curT = null;
  for (const t of [...SETTLEMENTS, ...SITES]) for (const k in t.batch || {}) load(k).then((root) => root && batch(ctx, t, k, root));
  ctx.townTick = townTick; ctx.townLoad = load; ctx.bridgeScan = ROADS.map((r) => new Uint8Array(r.cells.length >> 1)); ctx.bridgeSpawn = spawn;
  return ctx.setPieces ? ctx.setPieces.length : 0;
}

const _o = new THREE.Object3D(), _m = new THREE.Matrix4();
function batch(ctx, t, key, root) {
  const list = t.batch[key], g = new THREE.Group(); root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    const im = new THREE.InstancedMesh(o.geometry, o.material, list.length); im.castShadow = im.receiveShadow = true;
    list.forEach((p, i) => { _o.position.set(p.x * C, Y0, p.y * C); _o.rotation.set(0, p.rot, 0); _o.scale.set(p.sx, 1, p.sz); _o.updateMatrix(); im.setMatrixAt(i, _m.multiplyMatrices(_o.matrix, o.matrixWorld)); });
    im.computeBoundingSphere(); g.add(im);
  });
  g.userData = { town: t.id, t, key: 'batch_' + key }; ctx.scene.add(g); (ctx.townBatches || (ctx.townBatches = [])).push(g);
}

// Ponts : la rivière dépend de la graine (biome.js) -> on lit la grille autour du joueur ; une case de route sur l'eau
// a couvert 3 (grid.genCell). Une suite de cases « pont » encadrée de terre = un tablier bridge_wood étiré.
function townTick(ctx, px, pz) {
  const g = ctx.grid; if (!g || (ctx.townT = (ctx.townT | 0) + 1) % 20) return 0;
  const cx = px / C, cy = pz / C; let n = 0;
  roadMarksTick(ctx, cx, cy); // bornes, lanternes et cairns le long des routes et sentiers
  for (const g of ctx.townBatches || []) { const t = g.userData.t; g.visible = Math.hypot(t.x - cx, t.y - cy) < t.r + 12 + (ctx.view || 36) * 0.5; }
  ROADS.forEach((r, ri) => {
    const st = ctx.bridgeScan[ri], c = r.cells;
    for (let i = 0; i < st.length; i++) {
      if (st[i] || Math.abs(c[i * 2] - cx) > 30 || Math.abs(c[i * 2 + 1] - cy) > 30) continue;
      const v = getCell(g, c[i * 2], c[i * 2 + 1]); st[i] = (v & 15) === 2 && ((v >> 10) & 3) === 3 ? 2 : 1;
    }
    for (let i = 1; i < st.length; i++) {
      if (st[i] !== 2 || st[i - 1] !== 1) continue;
      let j = i; while (j < st.length && st[j] === 2) j++;
      if (j >= st.length || st[j] !== 1) continue; // fin de pont pas encore lue
      const x0 = c[i * 2 - 2], y0 = c[i * 2 - 1], x1 = c[j * 2], y1 = c[j * 2 + 1], len = Math.hypot(x1 - x0, y1 - y0);
      const m = Math.max(1, Math.round(len * C / 4)); // tablier en travées de 4 m (pas un seul modèle étiré)
      for (let q = 0; q < m; q++) put(ctx.bridgeSpawn, ctx, 'bridge_wood', x0 + (x1 - x0) * (q + 0.5) / m, y0 + (y1 - y0) * (q + 0.5) / m, Math.atan2(x1 - x0, y1 - y0), 1, len * C / 4 / m);
      for (let k = i; k < j; k++) st[k] = 3; n++;
    }
  });
  return n;
}
